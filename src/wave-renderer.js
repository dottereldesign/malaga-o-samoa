// One full-screen draw. The offline poster generator also uses this exact
// renderer so the first frame and the reduced-motion view share a palette.
export async function createSea(canvas,images) {
  const gl=canvas.getContext("webgl", {
    antialias:false,alpha:false,depth:false,stencil:false,powerPreference:"low-power",
  });
  if (!gl) return null;
  const vertex=`
    attribute vec2 vertex;
    uniform vec4 frame;
    varying highp vec2 position;
    void main(){
      gl_Position=vec4(vertex,0.,1.);
      position=frame.xy+frame.zw*(.5+vertex*vec2(.5,-.5));
    }`;
  const fragment=`
    precision highp float;
    varying highp vec2 position;
    uniform sampler2D spectrum, detail, coast;
    uniform vec3 deep, water, sky, shallows, sun;
    uniform vec4 wind, foam, light, effect;
    uniform vec4 tuning; // intensity, wave density, swell size, fine detail
    uniform float time;
    uniform vec2 heading;
    uniform vec4 phases, quadrature;
    const mat2 crossWind=mat2(.52,.854,-.854,.52);
    const mat2 slant=mat2(.94,.342,-.342,.94);
    float noise(vec2 p){return (texture2D(detail,p).r-.5)*2.6;}
    float sq(float t){return t*t;}
    float bell(float t){return exp(-t*t);}
    vec2 wave(vec2 p,float c,float s){
      vec4 field=(texture2D(spectrum,p)-.5)*7.08;
      return (field.xy*c+field.zw*s)*vec2(1.,.37);
    }
    // A drop expands and decays before the next drop in the cell.
    float drops(vec2 point,float t){
      vec2 cell=floor(point);
      vec3 seed=texture2D(detail,(cell+.5)/256.).rgb;
      float life=fract(t+dot(seed,vec3(7.3,11.7,18.3)));
      vec2 dir=fract(point)-.5-(seed.xy-.5)*.48;
      float radius=length(dir);
      float ring=(radius-.34*sqrt(life))*70.;
      return sin(ring)*bell(.24*ring)*(1.-life)*smoothstep(.0,.04,life)
        *(1.-smoothstep(.28,.35,radius));
    }
    void main(){
      vec2 p=position;
      float t=time*wind.z;
      float depth=texture2D(coast,p*vec2(.8,1024./872.)+.5).r;
      float bank=noise(p*.48+3.72);
      float shelf=noise(p*1.94+bank*.081);
      float reef=noise(p*7.3+shelf*.063);
      float fleck=noise(p*19.+reef*.028);
      float beach=depth/(foam.w*(1.1+.42*bank+.21*shelf));
      float shallow=1.-smoothstep(.0,.44,beach+.049*reef+.02*fleck);

      // Map-locked wave trains. Propagate the carrier and the envelope
      // separately, bending their headings in the shallows.
      vec2 q=vec2(dot(p,heading),dot(p,vec2(-heading.y,heading.x)));
      vec2 drift=vec2(t*.0034,0.);
      float gust=noise(q*vec2(.87,2.8)-drift*.68+bank*.058);
      float weather=noise(q*.41-drift*.19)+.4*gust;
      vec2 bend=vec2(shelf,bank)*.008+vec2(reef,fleck)*.0018;
      // Size scales the whole swell. Density packs more fronts along the
      // wind direction without shortening each crest across the wind.
      vec2 w=(q+bend)/wind.y/tuning.z;
      w.x*=tuning.y;
      vec2 a=wave(w*2.03-drift*1.9,phases.x,quadrature.x);
      vec2 b=wave(slant*w*5.31-drift*3.1+vec2(.7,.2)+a*.012,phases.y,quadrature.y)*(.48+.52*tuning.w);
      vec2 c=wave(crossWind*w*3.92-drift*2.72+vec2(.42,.38)+b*.008,phases.z,quadrature.z);
      vec2 r=wave(w*12.92-drift*4.92+vec2(.22,.52)+a*.02+b*.013,phases.w,quadrature.w)*tuning.w;
      vec2 slope=.50*a+.53*b+.63*r+foam.x*vec2(.52*c.x+.854*c.y,-.854*c.x+.52*c.y);
      float capillary=texture2D(detail,w*2.2-drift*1.9+slope*.011).g-.5;
      slope+=vec2(capillary,capillary*.46)*1.7*tuning.w;
      float energy=wind.w*clamp(.94+.32*gust+.12*weather,.46,1.48)*tuning.x;
      float shadow=.5+.18*bank+.11*shelf+.16*weather;
      vec3 rgb=mix(deep,water,clamp(shadow,.02,.96));

      // Light reaching the sea floor, broken by moving refracted filaments.
      float sand=0.;
      if(effect.x>0.){
        float shoal=.36+.51*bank+.38*shelf+.27*reef+.13*fleck;
        sand=smoothstep(.24,1.,shoal)*effect.x;
        rgb=mix(rgb,shallows,clamp(sand*.80,0.,.92));
        rgb*=1.+(.08*fleck+.08*reef)*sand;
      }
      rgb=mix(rgb,shallows,shallow*.86);
      if(effect.y>0.){
        vec2 bottom=w*4.81+a*.028+b*.012;
        float beam=texture2D(detail,bottom+drift*1.38).b;
        float focus=texture2D(detail,slant*bottom*.76-drift*1.56).b;
        rgb+=vec3(.66,1.,.84)*effect.y*(.045+.17*shallow+.065*sand)
          *(beam+focus+beam*focus*2.-.42);
      }
      if(effect.z>0.){
        float rain=(drops(p*43.,time*.91)+drops(slant*p*58.,time*1.23))
          *(.24+.50*smoothstep(-.42,.68,weather));
        slope.x+=rain*1.22;
        rgb=mix(rgb,sky,(.15+.12*gust)*smoothstep(-.55,.63,weather));
        rgb+=sky*rain*.21;
      }
      // Sky and sun reflected by the local facet normal. Fine roughness
      // breaks the light path up into glints instead of a solid stripe.
      vec2 n=slope*energy;
      float facing=.84*n.x+.56*n.y;
      float fresnel=smoothstep(-.4,2.6,facing+.16*a.x*tuning.x);
      rgb*=clamp(.95+.11*facing+.047*a.x*tuning.x,.59,1.25);
      rgb=mix(rgb,sky,.32*fresnel);
      float horizon=(p.x-light.x-p.y*light.y+.035*weather)/light.z;
      float track=bell(horizon*.76);
      float reflection=bell(horizon+.95*slope.y)*smoothstep(.51,1.74,(slope.x+.28*b.x)*tuning.x);
      float glint=(.089*track+.86*reflection+.096*smoothstep(1.55,2.80,facing))*light.w;
      rgb+=sun*glint;
      rgb+=vec3(.51,.53,.59)*max(0.,glint-.56);

      // Breaking crests and irregular fronts rolling toward both islands.
      float face=.65*a.x+.65*b.x+.32*r.x+.37*foam.x*c.x;
      float peak=face*sqrt(tuning.x)+.24*gust+.09*reef;
      float cap=smoothstep(2.13-.49*foam.y,2.97-.43*foam.y,peak)*foam.y;
      float froth=texture2D(detail,9.4*w-drift*5.7).g;
      float run=depth/(.64+foam.w*.34)+.012*fleck+.021*reef+.031*shelf;
      float front=.5+.5*cos(72.*run*tuning.y+t*1.67+.27*a.x);
      float surf=smoothstep(.69,1.,front)*smoothstep(-.6,.62,reef+.64*gust+.23*b.x)
                *(1.-smoothstep(.08,.26,run));
      float breaking=foam.z*(.72*surf+.45*bell((run-.119)/.026)*smoothstep(-.3,.5,fleck));
      float wash=(cap+breaking*tuning.x)*(.37+froth+.22*r.x);
      if(effect.w>0.){
        float glow=.39*smoothstep(.95,2.65,peak)+.51*surf*tuning.x+.37*shallow;
        rgb+=vec3(.01,.81,1.)*glow*(.78+froth);
        rgb+=vec3(.33,1.,1.)*smoothstep(.68,.88,froth)*glow*2.2;
      }
      vec3 bubbles=mix(sky,vec3(.98,1.,1.),.77);
      rgb=mix(rgb,bubbles,clamp(wash,0.,.95));
      gl_FragColor=vec4(rgb,1.);
    }`;
  const parallel=gl.getExtension("KHR_parallel_shader_compile");
  const program=gl.createProgram();
  for (const [kind,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader=gl.createShader(kind);
    gl.shaderSource(shader,src);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  gl.flush();
  // The static sea is already visible. Let the driver finish linking while
  // the map stays responsive. Querying LINK_STATUS immediately can block
  // the first frame on a cold mobile GPU.
  do {
    await new Promise(requestAnimationFrame);
    if (gl.isContextLost()) return null;
  } while (parallel && gl.getProgramParameter(program,parallel.COMPLETION_STATUS_KHR) === false);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
    throw Error(gl.getAttachedShaders(program).map(s=>gl.getShaderInfoLog(s)).join("\n") + gl.getProgramInfoLog(program));
  }
  gl.useProgram(program);
  const u={};
  for(const name of ["frame","time","deep","water","sky","shallows","sun","heading","wind","foam","light","effect","phases","quadrature","tuning"]){
    u[name]=gl.getUniformLocation(program,name);
  }
  const triangle=gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER,triangle);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  const vertexId=gl.getAttribLocation(program,"vertex");
  gl.enableVertexAttribArray(vertexId);
  gl.vertexAttribPointer(vertexId,2,gl.FLOAT,false,0,0);
  gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
  for (const [index,image] of images.entries()) {
    // Keep the large coastal field upload separate from both mipmap builds.
    if (index===2) {
      await new Promise(requestAnimationFrame);
      if (gl.isContextLost()) return null;
    }
    gl.activeTexture(gl.TEXTURE0+index);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
    if(index===2){
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    } else {
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
    }
    gl.uniform1i(gl.getUniformLocation(program,["spectrum","detail","coast"][index]),index);
  }
  let previous, previousTuning;
  return function draw(look,frame,time,width,height,tuning=look.defaults ?? null){
    if(gl.isContextLost()) return false;
    if(canvas.width!==width || canvas.height!==height){
      canvas.width=width; canvas.height=height;
    }
    gl.viewport(0,0,width,height);
    if (tuning!==previousTuning) {
      if (tuning) gl.uniform4f(u.tuning,tuning.intensity/100,tuning.density/100,tuning.size/100,tuning.detail/100);
      else gl.uniform4f(u.tuning,1,1,1,1);
      previousTuning=tuning;
    }
    if(previous!==look){
      const bearing=look.wind[0]*Math.PI/180;
      gl.uniform2f(u.heading,Math.cos(bearing),Math.sin(bearing));
      gl.uniform4fv(u.wind,look.wind);
      gl.uniform4fv(u.foam,look.foam);
      gl.uniform4fv(u.light,look.track);
      gl.uniform4fv(u.effect,look.effects);
      ["deep","water","sky","shallows","sun"].forEach((name,i)=>gl.uniform3fv(u[name],look.colors[i]));
      previous=look;
    }
    const t=time*look.wind[2];
    gl.uniform1f(u.time,time);
    gl.uniform4fv(u.frame,frame);
    gl.uniform4f(u.phases,Math.cos(t*.63),Math.cos(t*1.04),Math.cos(t*.87),Math.cos(t*1.68));
    gl.uniform4f(u.quadrature,Math.sin(t*.63),Math.sin(t*1.04),Math.sin(t*.87),Math.sin(t*1.68));
    gl.drawArrays(gl.TRIANGLES,0,3);
    return true;
  };
}
