import {DomUtil} from "leaflet";
import {zoomTarget} from "./projected-image.js";
import {weatherScene} from "./map-weather.js";
import {createAtmosphere,skyFragment} from "./gpu-weather.js";

// Source sea frame and destination screen frame are both in island widths.
// The FBO origin is bottom left. The artwork's first row is its north edge.
const vertex=`
  attribute vec2 corner;
  varying highp vec2 uv,seaUV,landUV;
  uniform vec4 source,view;
  uniform float aspect;
  void main(){
    gl_Position=vec4(corner,0.,1.);
    uv=corner*vec2(.5,-.5)+.5;
    vec2 p=view.xy+uv*view.zw;
    vec2 st=(p-source.xy)/source.zw;
    seaUV=vec2(st.x,1.-st.y);
    landUV=p*vec2(1.,aspect)+.5;
  }`;
const fragment=`
  precision highp float;
  ${skyFragment}
  varying highp vec2 uv,seaUV,landUV;
  uniform sampler2D water,land;
  uniform bool hasSky;
  void main(){
    vec3 sea=texture2D(water,seaUV).rgb;
    vec4 island=texture2D(land,landUV);
    vec3 base=island.rgb+sea*(1.-island.a);
    if(hasSky){
      vec4 air=sky(uv);
      base=air.rgb+base*(1.-air.a);
    }
    gl_FragColor=vec4(base,1.);
  }`;

// Leaflet animates CSS zoom independently of move events. Mirror the
// actual transition progress, with the same cubic-bezier as a fallback.
function zoomProgress(flight,now) {
  const elapsed=flight.animation?.currentTime ?? now-flight.start;
  const x=Math.min(1,Math.max(0,elapsed/250));
  let lo=0,hi=1;
  for(let i=0;i<15;i++){
    const t=(lo+hi)/2;
    if(t*t*(.75+.25*t)<x) lo=t;
    else hi=t;
  }
  return hi*hi*(3-2*hi);
}

export function createMapPass(map,layer,context,art) {
  const {canvas}=context;
  const gl=canvas.getContext("webgl");
  const max=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const limits=gl.getParameter(gl.MAX_VIEWPORT_DIMS);
  if(!art.naturalWidth || Math.max(art.naturalWidth,art.naturalHeight)>max) throw Error("texture");
  const wrapper=document.createElement("div");
  wrapper.className="studio-motion gpu-surface";
  wrapper.style.cssText="position:absolute;inset:0;pointer-events:none";
  wrapper.setAttribute("aria-hidden","true");
  const program=gl.createProgram();
  const target=gl.createFramebuffer();
  const triangle=gl.createBuffer();
  const terrain=gl.createTexture(),sea=gl.createTexture();
  let weather,flight,source,lastTune,lastWave,pw,ph,disposed=false;
  let settled=false;
  const view=[0,0,1,1],sample=[0,0,1,1];
  const screen={canvas,originX:0,originY:0,zoom:0};
  const stats={seaDraws:0,cacheHits:0,composites:0,uploads:1,allocations:0,textureBytes:0,weatherBytes:0,weatherUploads:0};
  Object.defineProperty(canvas,"__mapStats",{value:stats,configurable:true});
  function zoom(event){
    const from=DomUtil.getPosition(layer);
    flight={from,...zoomTarget(map,event),zoom:map.getZoom(),
      start:performance.now(),animation:layer.getAnimations().find(a=>a.transitionProperty==="transform")};
  }
  function finish(){
    flight=null;
    settled=true;
  }
  function dispose(){
    if(disposed) return;
    disposed=true;
    map.off("zoomanim",zoom);
    map.off("zoomend moveend",finish);
    delete canvas.__mapStats;
    wrapper.remove();
    weather?.dispose();
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    gl.deleteFramebuffer(target);
    gl.deleteBuffer(triangle);
    gl.deleteTexture(terrain);
    gl.deleteTexture(sea);
    gl.deleteProgram(program);
  }
  function texture(resource){
    gl.bindTexture(gl.TEXTURE_2D,resource);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  }
  const u={};
  let pos;
  try {
    for(const [type,code] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,code);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error("shader");
    for(const key of ["water","land","source","view","aspect","hasSky"]) u[key]=gl.getUniformLocation(program,key);
    pos=gl.getAttribLocation(program,"corner");
    gl.bindBuffer(gl.ARRAY_BUFFER,triangle);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    gl.activeTexture(gl.TEXTURE0);
    texture(terrain);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.BROWSER_DEFAULT_WEBGL);
    try {
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,art);
    } finally {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    }
    texture(sea);
    if(gl.getError()!==gl.NO_ERROR) throw Error("texture");
    map.on("zoomanim",zoom);
    map.on("zoomend moveend",finish);
  } catch(error){
    dispose();
    throw error;
  }

  function draw(look,frame,time,width,height,tuning,now,covered,quality=1) {
    if(disposed || gl.isContextLost()) return false;
    const size=map.getSize();
    if(!size.x || !size.y) return true;
    // A 3x phone can otherwise shade over 3 million pixels per frame.
    // Keep UI, pins and labels at native resolution above the map surface.
    // Follow the wave pixel budget after sustained stalls. Never thin an
    // otherwise full-size viewport below one sample per CSS pixel.
    const full=Math.min(devicePixelRatio||1,2,Math.sqrt(1600000/(size.x*size.y)));
    const dpr=Math.min(full,Math.max(1,full*Math.sqrt(quality)));
    const w=Math.round(size.x*dpr),h=Math.round(size.y*dpr);
    if(w>limits[0] || h>limits[1] || w*h>5000000) throw Error("viewport");
    if(canvas.width!==w) canvas.width=w;
    if(canvas.height!==h) canvas.height=h;
    if(canvas.parentElement!==wrapper) {
      canvas.style.cssText="inset:0;width:100%;height:100%;mask-image:none";
      wrapper.append(canvas);
      map.getContainer().prepend(wrapper);
    }
    screen.width=w;
    screen.height=h;
    screen.mapWidth=screen.cssWidth=size.x;
    screen.mapHeight=screen.cssHeight=size.y;
    const origin=map.containerPointToLayerPoint([0,0]);
    const anchor=DomUtil.getPosition(layer);
    let x=anchor.x-origin.x,y=anchor.y-origin.y,scale=1;
    screen.zoom=map.getZoom();
    if(flight && map._animatingZoom){
      const t=zoomProgress(flight,now);
      x+=(flight.to.x-flight.from.x)*t;
      y+=(flight.to.y-flight.from.y)*t;
      scale=1+(flight.scale-1)*t;
      screen.zoom=flight.zoom+Math.log2(scale);
    }
    const landW=parseFloat(layer.style.width)*scale,landH=parseFloat(layer.style.height)*scale;
    view[0]=-x/landW-.5;
    view[1]=(-y-landH*.5)/landW;
    view[2]=size.x/landW;
    view[3]=size.y/landW;
    // Classic overscans by 84px for its moving CSS layer. Our screen pass
    // checks coverage on every move, so retain only a small reuse margin.
    // Trim whole texels from the same grid, preserving wave density/phase.
    const padded=frame[2]*landW/scale;
    const margin=(padded-size.x)/2;
    const extent=frame[3]*landW/scale;
    const dx=padded/width,dy=extent/height;
    // Prevent sub-ulp differences in the zoom projection toggling the
    // allocation by one pixel as the same grid moves beneath the camera.
    const trimX=Math.max(0,Math.floor((margin-20)/dx+1e-6));
    const trimY=Math.max(0,Math.floor((margin-20)/dy+1e-6));
    // During the sheet transition covered stays zero. Keep another 32px
    // for its rounded corners once it settles, just like the colour pass.
    const visibleHeight=size.y-Math.max(0,covered-32);
    const bottom=Math.max(0,Math.floor((extent-margin-visibleHeight-20)/dy+1e-6));
    width-=2*trimX;
    height-=trimY+bottom;
    sample[0]=view[0]-(margin-trimX*dx)/landW;
    sample[1]=view[1]-(margin-trimY*dy)/landW;
    sample[2]=width*dx/landW;
    sample[3]=height*dy/landW;
    const resized=pw!==width || ph!==height;
    if(resized){
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,sea);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,target);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,sea,0);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE) throw Error("texture");
      pw=width; ph=height;
      stats.allocations++;
      stats.textureBytes=4*(art.naturalWidth*art.naturalHeight+pw*ph);
    }
    const guard=4/landW;
    const unsafe=!source || Math.abs(source[2]/sample[2]-1)>.05 ||
      view[0]-guard<source[0] || view[1]-guard<source[1] ||
      view[0]+view[2]+guard>source[0]+source[2] ||
      view[1]+visibleHeight/landW+guard>source[1]+source[3];
    if(unsafe || resized || settled || tuning!==lastTune || (time!==lastWave.time && now-lastWave.now>=1000/30-1)){
      if(!context.draw(look,sample,time,width,height,tuning,target)) return false;
      stats.seaDraws++;
      source=sample.slice();
      lastTune=tuning;
      lastWave={now,time};
      settled=false;
    } else stats.cacheHits++;
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    if (weatherScene.enabled && !weather) {
      weather=createAtmosphere(gl,stats);
      weather.bind(program);
    } else if (!weatherScene.enabled && weather) {
      weather.dispose();
      weather=null;
    }
    gl.viewport(0,0,w,h);
    gl.disable(gl.BLEND);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,triangle);
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,sea);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D,terrain);
    gl.uniform1i(u.water,0);
    gl.uniform1i(u.land,1);
    gl.uniform4fv(u.source,source);
    gl.uniform4fv(u.view,view);
    gl.uniform1f(u.aspect,landW/landH);
    gl.uniform1i(u.hasSky,weather?.prepare(view,now,screen)?1:0);
    // The colour pass covers the visible map. Reuse the same settled sheet
    // coverage as the sea, leaving a guard around both rounded corners.
    // Keep full viewport coordinates for geographic and screen effects.
    const skip=Math.floor(Math.max(0,covered-32)*h/size.y);
    if(skip){
      gl.enable(gl.SCISSOR_TEST);
      gl.scissor(0,skip,w,h-skip);
    }
    try {
      gl.drawArrays(gl.TRIANGLES,0,3);
      weather?.draw(view,now,screen);
    } finally {
      if(skip) gl.disable(gl.SCISSOR_TEST);
    }
    stats.composites++;
    return !gl.isContextLost();
  }
  return {draw,dispose,zooming:()=>!!flight,active:()=>weather?.active() || false};
}
