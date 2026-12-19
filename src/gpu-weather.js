import { cloudArt } from "./cloud-sprites.js";
import { weatherScene as sky } from "./map-weather.js";

// Geography, sprite, aspect ratio, period, phase and reflection match
// the bank anchors in map-weather.css. Units are relative to the art.
const banks=[
  [.87,.20,0,1.5,28,9,1], [.53,1.06,1,1,37,26,1],
  [.53,.34,2,3,46,20,1], [.89,.97,0,1.5,28,6,-1],
  [.63,.12,0,1.5,28,14,-1], [.10,-.05,0,1.5,39,9,-1],
  [.34,.81,2,3,42,9,1], [.09,.90,1,1,33,28,1],
];
const moods=["trade","sun","overcast","mist","shower","rainbow","storm","dusk","night","clear"];
const clamp=x=>Math.max(0,Math.min(1,x));
function alternate(t) {
  const x=1-Math.abs(t%2-1);
  return x*x*(3-2*x);
}

const vertex=`
attribute vec2 point;
uniform vec4 rect;
varying highp vec2 uv;
void main(){
  uv=point;
  vec2 p=rect.xy+point*rect.zw;
  gl_Position=vec4(p.x*2.-1.,1.-2.*p.y,0.,1.);
}`;

const common=`
uniform int mood;
vec4 rgba(vec3 rgb,float a){return vec4(rgb*a,a);}
vec4 over(vec4 top,vec4 bottom){return top+bottom*(1.-top.a);}
float ramp(float a,float b,float t){return clamp((t-a)/(b-a),0.,1.);}
`;

const fragment=`
precision highp float;
varying highp vec2 uv;
uniform sampler2D art;
uniform vec2 shadowOffset;
uniform float opacity;
${common}
float edge(vec2 p){
  return ramp(0.,.14,p.x)*ramp(1.,.86,p.x)*ramp(0.,.16,p.y)*ramp(1.,.76,p.y);
}
float alpha(vec2 p){return texture2D(art,p).a*edge(p);}
void main(){
  vec4 c=texture2D(art,uv)*edge(uv);
  float l=dot(c.rgb,vec3(.213,.715,.072));
  if(mood==2 || mood==4 || mood==6 || mood==8){
    bool moon=mood==8;
    c.rgb=mix(c.rgb,vec3(l),moon?.86:.78)*(moon?.64:.82);
    // CSS sepia + cool hue rotation, evaluated on premultiplied colours.
    vec3 sep=mat3(.393,.349,.272,.769,.686,.534,.189,.168,.131)*c.rgb;
    c.rgb=mix(c.rgb,sep,moon?.35:.13);
    vec3 grey=vec3(dot(c.rgb,vec3(.213,.715,.072)));
    c.rgb=grey+(grey-c.rgb);
  }else c.rgb=mood==7?mix(vec3(l),c.rgb,1.48):mix(vec3(l),c.rgb,.48)*1.13;
  c.rgb=clamp(c.rgb,vec3(0.),vec3(c.a));
  vec2 p=uv+vec2(6.,-11.)*shadowOffset;
  vec2 d=shadowOffset*5.;
  float a=.125*(alpha(p+d)+alpha(p-d)+alpha(p+vec2(d.x,-d.y))+alpha(p+vec2(-d.x,d.y)));
  gl_FragColor=over(c,rgba(vec3(0.,.118,.22),a))*opacity;
}
`;

// Screen-anchored weather can be composed straight onto the opaque
// land/sea sample. Only the geographically anchored clouds need blending.
export const skyFragment=`
uniform sampler2D art,spray;
uniform vec4 strength;
uniform vec4 phases;
${common}
vec4 colour(float r,float g,float b,float a){return rgba(vec3(r,g,b)/255.,a);}
float ray(float deg,float start,float stop){
  return ramp(start,start+1.,deg)*ramp(stop,stop-2.,deg);
}
vec4 sky(vec2 v){
  vec2 p=v*strength.xy;
  float h=clamp(v.y,0.,1.);
  vec4 top=colour(11.,36.,65.,.733);
  vec4 mid=colour(39.,69.,103.,.212);
  vec4 bot=colour(6.,25.,49.,.584);
  vec4 c=mix(mix(top,mid,ramp(0.,.62,h)),bot,ramp(.62,1.,h))*(mood<0?0.:(mood==2?.69:strength.w*.85));
  if(mood==7){
    float t=dot(v,vec2(.17,-.83))+.83;
    c=mix(colour(66.,20.,64.,.46),vec4(0.),ramp(0.,.46,t))+colour(255.,112.,62.,.68)*ramp(.46,1.,t);
  }
  if(mood==8){
    c=mix(colour(74.,151.,204.,.286),colour(5.,22.,51.,.48),ramp(0.,.41,length((v-vec2(.74,.17))/vec2(.74,.83))));
  }
  if(strength.z>0.){
    float r=length((v-vec2(1.05,-.12))/vec2(.82,.53));
    vec4 light=mix(mix(colour(255.,251.,212.,.96),colour(255.,207.,115.,.565),ramp(0.,.27,r)),vec4(0.),ramp(.27,1.,r));
    vec2 d=(v-vec2(1.04,-.004))*strength.xy;
    float deg=degrees(atan(-d.x,d.y))+184.-9.*phases.z;
    float shafts=ray(deg,184.,193.)*.46+ray(deg,196.,201.)*.60+ray(deg,205.,215.)*.52
                +ray(deg,220.,224.)*.44+ray(deg,230.,238.)*.31+ray(deg,243.,252.)*.31;
    shafts*=ramp(.67,0.,length(d)/(1.2*length(strength.xy*vec2(.95,.92))))*(.58+.42*phases.z);
    light=over(colour(255.,239.,185.,shafts),light);
    if(mood==8)light.rgb=vec3(dot(light.rgb,vec3(.213,.715,.072)));
    c=over(light*strength.z,c);
  }
  if(mood==8){
    float r=length(p-strength.xy*vec2(.74,.17));
    c=over(colour(255.,255.,232.,.88*ramp(45.,10.,r)*(.66+.34*phases.w)),c);
  }else if(mood==6){
    float flash=ramp(.38,.43,phases.w)*ramp(.52,.43,phases.w);
    c=over(colour(204.,225.,255.,.45*flash*ramp(.53,0.,length(v-vec2(.3,.2)))),c);
  }else if(mood==3){
    vec2 m=v+vec2(.16,-.065)-vec2(.34,-.13)*phases.w;
    float fog=ramp(1.,0.,length((m-vec2(.15,.38))/vec2(1.04,.35)));
    float low=ramp(1.,0.,length((m-vec2(.8,.73))/vec2(.91,.33)));
    c=over(colour(235.,253.,249.,.88*fog),over(colour(223.,254.,242.,.5*low),over(colour(207.,235.,234.,.66*ramp(.67,0.,m.y)),c)));
  }else if(mood==5){
    float r=length(p-strength.xy*vec2(.38,.76))/length(strength.xy*vec2(.62,.76));
    vec3 bow=mix(vec3(.69,.58,1.),vec3(.46,1.,.72),ramp(.46,.48,r));
    bow=mix(bow,vec3(1.,.6,.45),ramp(.48,.50,r));
    c=over(rgba(bow,.34*min(1.,1.6*strength.z)*ramp(.45,.46,r)*ramp(.51,.50,r)*ramp(.68,.25,h)),c);
  }
  if(strength.w>0.){
    vec2 q=p+vec2(.4*strength.x+.21256*(p.y-strength.y),410.);
    q/=vec2(512.,384.);
    float a=texture2D(art,fract(q-vec2(0.,phases.x))).a;
    float b=.55*texture2D(spray,fract(q-vec2(0.,phases.y))).a;
    c=over(colour(233.,248.,255.,strength.w*(a+b-a*b)),c);
  }
  return c;
}`;

export function createAtmosphere(gl,stats) {
  const program=gl.createProgram(),buffer=gl.createBuffer();
  const textures=[];
  const u={},screen={};
  let pos,ready=false,loading=false,disposed=false,elapsed=0,last,sheets,time=0;
  function bind(terrain){
    for(const name of ["strength","phases","mood","art","spray"])
      screen[name]=gl.getUniformLocation(terrain,name);
  }
  const wake=()=>window.dispatchEvent(new Event("malaga:weather-frame"));
  const loaded=sky.layer;
  function dispose(){
    if(disposed) return;
    disposed=true;
    loaded?.removeAttribute("data-composited");
    stats.weatherBytes=0;
    textures.forEach(tex=>gl.deleteTexture(tex));
    gl.deleteProgram(program);
    gl.deleteBuffer(buffer);
  }
  function upload(index,image){
    if(!textures[index]) stats.weatherBytes+=image.width*image.height*4;
    stats.weatherUploads++;
    const tex=textures[index]??=gl.createTexture();
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.BROWSER_DEFAULT_WEBGL);
    try {
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    } finally {
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
      gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
      gl.activeTexture(gl.TEXTURE0);
    }
  }

  try {
    for(const [kind,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
      const shader=gl.createShader(kind);
      gl.shaderSource(shader,src);
      gl.compileShader(shader);
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error("shader");
    pos=gl.getAttribLocation(program,"point");
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,0,1,0,0,1,1,1]),gl.STATIC_DRAW);
    for(const name of ["rect","mood","opacity","art","shadowOffset"])
      u[name]=gl.getUniformLocation(program,name);
  } catch(error){
    dispose();
    throw error;
  }

  // The atmosphere is an optional offline pack. Keep the CSS view available
  // until all three transparent images have been uploaded successfully.
  function loadClouds(){
    loading=true;
    Promise.all(cloudArt.map(async url=>{
      const image=new Image();
      image.src=url;
      await image.decode();
      return image;
    })).then(images=>{
      if(disposed || gl.isContextLost()) return;
      images.forEach((image,i)=>upload(i,image));
      if(gl.getError()!==gl.NO_ERROR) throw Error("texture");
      ready=true;
      wake();
    }).catch(dispose);
  }

  function prepare(frame,now,{mapWidth:w,mapHeight:h}){
    if(disposed || !sky.enabled || sky.layer!==loaded) return false;
    if(sky.cloud && !ready){
      if(!loading) loadClouds();
      loaded.removeAttribute("data-composited");
      return false;
    }
    const {rain,sun,mood,speed,reduced,rainSheets}=sky;
    if(rainSheets && sheets!==rainSheets){
      upload(3,rainSheets[0]);
      upload(4,rainSheets[1]);
      sheets=rainSheets;
    }
    if(!loaded.hasAttribute("data-composited")){
      // Sample once at handover. CSS timing is paused during GPU ownership.
      const drift=loaded.querySelector(".sky-clouds i")?.getAnimations()[0];
      elapsed=(drift?.currentTime??0)*.001;
      loaded.setAttribute("data-composited","");
    }
    if(last!=null && speed && !reduced) elapsed+=Math.max(0,Math.min(now-last,100))*.001;
    last=now;
    time=reduced?0:elapsed*(Math.max(speed,1)/100);
    if(!sky.screen) return false;
    gl.uniform1i(screen.mood,sky.atmosphere ? moods.indexOf(mood) : -1);
    // The samplers still need a complete texture with the rain switch off.
    // Reuse unit 0 so a sun-only scene never needs a cloud or rain texture.
    if(rain && sheets){
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D,textures[4]);
      gl.activeTexture(gl.TEXTURE6);
      gl.bindTexture(gl.TEXTURE_2D,textures[3]);
      gl.activeTexture(gl.TEXTURE0);
    }
    gl.uniform1i(screen.spray,rain && sheets ? 7 : 0);
    gl.uniform1i(screen.art,rain && sheets ? 6 : 0);
    gl.uniform4f(screen.strength,w,h,sun*.01,rain*.01);
    const light=Math.floor(time*12)/12;
    const wet=Math.floor(time*30)/30;
    gl.uniform4f(screen.phases,(wet/.94)%1,(wet/1.58)%1,alternate(light/12),
      mood==="storm"?(light/15)%1:alternate(light/(mood==="night"?9:14)));
    return true;
  }

  function draw(frame,now,{mapWidth:w,mapHeight:h,zoom}){
    if(disposed || !ready || !sky.enabled || sky.layer!==loaded || !sky.cloud) return;
    const {cloud,mood,size,speed,reduced}=sky;
    const rate=Math.max(speed,1)/100;
    const depth=Number.isFinite(sky.islandZoom) && sky.range>0
      ? 100*(zoom-sky.islandZoom)/sky.range : sky.depth;
    const fade=clamp((depth-sky.start)/(sky.end-sky.start));
    const visibility=1-fade*fade*(3-2*fade);
    if(!visibility) return;
    const width=w/frame[2],height=width*1818/3040;
    const cx=-frame[0]*width,cy=-frame[1]*width;
    const diameter=Math.min(640,.26*width*size*.01);
    const growth=reduced?1:1+(1-visibility)*sky.growth;
    const sw=diameter*growth;
    const drift=Math.floor(time*20)/20;
    let drawing=false;
    for(let i=0;i<banks.length;i++){
      const [x,y,sprite,ratio,period,delay,mirror]=banks[i];
      const extra=i===4?Math.min(.82,clamp((cloud*.01-.56)*2)):1;
      if(!extra) continue;
      const t=reduced?0:alternate((drift+delay*rate)/period);
      const sh=sw/ratio;
      const left=cx+(x-.5)*width+(reduced?0:(t*.26-.12)*diameter*mirror)-sw/2;
      const top=cy+(y-.5)*height+(reduced?0:(.05-t*.1)*diameter/ratio)-sh/2;
      if(left>w || top>h || left+sw<0 || top+sh<0) continue;
      if(!drawing){
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
        gl.enableVertexAttribArray(pos);
        gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        gl.uniform1i(u.mood,moods.indexOf(mood));
        gl.activeTexture(gl.TEXTURE6);
        gl.uniform1i(u.art,6);
        drawing=true;
      }
      gl.bindTexture(gl.TEXTURE_2D,textures[sprite]);
      gl.uniform1f(u.opacity,extra*visibility*Math.min(1,.24+cloud*.01));
      gl.uniform2f(u.shadowOffset,1/sw,1/sh);
      gl.uniform4f(u.rect,(left+(mirror<0?sw:0))/w,top/h,sw*mirror/w,sh/h);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
    }
    if(drawing){
      gl.disable(gl.BLEND);
      gl.activeTexture(gl.TEXTURE0);
    }
  }
  function active(){
    return (ready || !sky.cloud) && !disposed && sky.enabled && !sky.reduced && sky.speed>0 &&
      (sky.sun || sky.rain || (sky.cloud && sky.depth<sky.end) || (sky.atmosphere && ["mist","storm","night"].includes(sky.mood)));
  }
  return {bind,prepare,draw,dispose,active};
}
