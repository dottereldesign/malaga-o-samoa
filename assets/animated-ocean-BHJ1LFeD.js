import{f as Ne,l as U,z as qe}from"./projected-image-DquS8wcM.js";import{k as Be}from"./main-CMaK4e7j.js";import{m as se,l as Oe,a as we,i as Xe}from"./index-mw0f7OVV.js";async function We(n,o){const e=n.getContext("webgl",{antialias:!1,alpha:!1,depth:!1,stencil:!1,powerPreference:"low-power"});if(!e)return null;const f=`
    attribute vec2 vertex;
    uniform vec4 frame;
    varying highp vec2 position;
    void main(){
      gl_Position=vec4(vertex,0.,1.);
      position=frame.xy+frame.zw*(.5+vertex*vec2(.5,-.5));
    }`,w=`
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
    }`,A=e.getExtension("KHR_parallel_shader_compile"),l=e.createProgram();for(const[p,u]of[[e.VERTEX_SHADER,f],[e.FRAGMENT_SHADER,w]]){const d=e.createShader(p);e.shaderSource(d,u),e.compileShader(d),e.attachShader(l,d),e.deleteShader(d)}e.linkProgram(l),e.flush();do if(await new Promise(requestAnimationFrame),e.isContextLost())return null;while(A&&e.getProgramParameter(l,A.COMPLETION_STATUS_KHR)===!1);if(!e.getProgramParameter(l,e.LINK_STATUS))throw Error(e.getAttachedShaders(l).map(p=>e.getShaderInfoLog(p)).join(`
`)+e.getProgramInfoLog(l));e.useProgram(l);const g={};for(const p of["frame","time","deep","water","sky","shallows","sun","heading","wind","foam","light","effect","phases","quadrature","tuning"])g[p]=e.getUniformLocation(l,p);const R=e.createBuffer();e.bindBuffer(e.ARRAY_BUFFER,R),e.bufferData(e.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),e.STATIC_DRAW);const y=e.getAttribLocation(l,"vertex");e.enableVertexAttribArray(y),e.vertexAttribPointer(y,2,e.FLOAT,!1,0,0),e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,e.NONE);for(const[p,u]of o.entries()){if(p===2&&(await new Promise(requestAnimationFrame),e.isContextLost()))return null;e.activeTexture(e.TEXTURE0+p),e.bindTexture(e.TEXTURE_2D,e.createTexture()),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,u),p===2?(e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR)):(e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR_MIPMAP_LINEAR),e.generateMipmap(e.TEXTURE_2D)),e.uniform1i(e.getUniformLocation(l,["spectrum","detail","coast"][p]),p)}let q,B;return function(u,d,L,E,v,m=u.defaults??null){if(e.isContextLost())return!1;if((n.width!==E||n.height!==v)&&(n.width=E,n.height=v),e.viewport(0,0,E,v),m!==B&&(m?e.uniform4f(g.tuning,m.intensity/100,m.density/100,m.size/100,m.detail/100):e.uniform4f(g.tuning,1,1,1,1),B=m),q!==u){const M=u.wind[0]*Math.PI/180;e.uniform2f(g.heading,Math.cos(M),Math.sin(M)),e.uniform4fv(g.wind,u.wind),e.uniform4fv(g.foam,u.foam),e.uniform4fv(g.light,u.track),e.uniform4fv(g.effect,u.effects),["deep","water","sky","shallows","sun"].forEach((P,Y)=>e.uniform3fv(g[P],u.colors[Y])),q=u}const b=L*u.wind[2];return e.uniform1f(g.time,L),e.uniform4fv(g.frame,d),e.uniform4f(g.phases,Math.cos(b*.63),Math.cos(b*1.04),Math.cos(b*.87),Math.cos(b*1.68)),e.uniform4f(g.quadrature,Math.sin(b*.63),Math.sin(b*1.04),Math.sin(b*.87),Math.sin(b*1.68)),e.drawArrays(e.TRIANGLES,0,3),!0}}let x,_,be;async function He(n){const o="/malaga-o-samoa/assets/map-studio/ocean/"+n+".png";if(typeof createImageBitmap=="function"){const f=await fetch(o);if(!f.ok)throw Error("texture");const w=await f.blob();try{return await createImageBitmap(w,{premultiplyAlpha:"none",colorSpaceConversion:"none"})}catch{}}const e=new Image;return e.src=o,await e.decode(),e}async function Ue(n){var w;const o=await Promise.all(["spectrum","water-detail","coast-distance"].map(He)).catch(()=>{throw Error("texture")}),e=document.createElement("canvas");e.setAttribute("aria-hidden","true");let f;try{f=await We(e,o)}finally{for(const A of o)(w=A.close)==null||w.call(A)}return f?(e.addEventListener("webglcontextlost",()=>{e.remove(),x===n&&(x=null)},{once:!0}),{canvas:e,draw:f}):null}async function Ye(){if(x||document.hidden||matchMedia("(prefers-reduced-motion: reduce)").matches)return;const n=x={},o=await(n.pending=Ue(n)).catch(()=>null);if(!(x!==n||_)){if(!o){x=null;return}be=setTimeout(()=>{var e,f;x!==n||_||(x=null,(f=(e=o.canvas.getContext("webgl"))==null?void 0:e.getExtension("WEBGL_lose_context"))==null||f.loseContext())},45e3)}}function Ze(n,o,e){const f=Be(e),w=matchMedia("(prefers-reduced-motion: reduce)"),A=document.getElementById("app"),l=document.getElementById("explore"),g=document.getElementById("atlas"),R=document.getElementById("card"),y={},q=1e3/30,B=1e3/15,p=n.getPane("mapPane"),u={seaDraws:0,cacheHits:0,allocations:0},d=[0,0,0,0],L={x:0,y:0};let E=!1,v=!1,m=!0,b=!1,M,P,Y=0,Z,V,r,J=0,S=!1,le=!1,xe,Q,$,ce,fe,O;const ze=51e4,ue=15e4;let X=ze,W=0,z=0;const I=()=>Oe&&A.dataset.ocean==="sea-"+e.key,F=[];let ye=5e3,ee,te=!1;function de(){I()&&F.length>=5&&Ne("wave-frames",F),F.length=0,ee=void 0}let D=0;function Ie(t){const a=parseFloat(o.style.width),i=parseFloat(o.style.height);if(!a||!i)return!1;const s=84,h=n.containerPointToLayerPoint([-s,-s]).subtract(U.DomUtil.getPosition(o)),c=n.getSize().add([s*2,s*2]);ce=c.x-s*2,fe=c.y-s*2-Math.max(0,D-22);const k=Math.min(devicePixelRatio||1,1.5,Math.sqrt(X/(c.x*c.y))),T=Math.round(k*c.x),De=Math.round(k*c.y),ve=c.x/T,ie=c.y/De,ke=D?Math.floor((s-40)/ve):0,Se=D?Math.floor((s-40)/ie):0;Z=T-2*ke,V=De-Se-Math.floor(D/ie),h.x+=ke*ve,h.y+=Se*ie,c.x=Z*ve,c.y=V*ie,S=!1;const j=t&&D?40:0;h.x-=j,h.y-=j,c.x+=2*j,c.y+=j;const{canvas:N}=r;N.__mapStats!==u&&Object.defineProperty(N,"__mapStats",{value:u,configurable:!0}),(N.width!==Z||N.height!==V)&&u.allocations++;const{style:K}=N;return K.left=K.top="0",K.transformOrigin="0 0",K.width=c.x+"px",K.height=c.y+"px",U.DomUtil.setTransform(N,h),xe=Q=a,$=i,S=j>0,d[0]=h.x/a-.5,d[1]=(h.y-i*.5)/a,d[2]=c.x/a,d[3]=c.y/a,m=!1,O&&_e(),!0}function Fe(){const t=parseFloat(o.style.width),a=parseFloat(o.style.height),i=t/xe;if(!t||!a||!i||i>1.15)return!1;const s=U.DomUtil.getPosition(o),h=U.DomUtil.getPosition(p);L.x=(d[0]+.5)*t,L.y=d[1]*t+a*.5;const c=L.x+s.x+h.x,k=L.y+s.y+h.y,T=36*i+1;return c>-T||k>-T||c+d[2]*t<ce+T||k+d[3]*t<fe+T?!1:((t!==Q||a!==$)&&(U.DomUtil.setTransform(r.canvas,L,i),Q=t,$=a),S=!0,u.cacheHits++,!0)}function C(){M==null&&(M=requestAnimationFrame(Ce))}function Ee(){cancelAnimationFrame(M),M=null}function Ce(){var t;if(M=null,(t=n._panAnim)!=null&&t._inProgress){C();return}Te(performance.now())}function Te(t){if(!v||E||_!==y)return;const a=t<J||!!n._animatingZoom,i=w.matches?0:f.values.speed/100,s=P==null?q:t-P;if(m||b||s>=(a?B:q)-1){const h=a||le;if(le=a,s>(h?100:52)?W++:W=Math.max(0,W-1),z=s>100?z+1:0,(z>=3||W>9)&&X>ue&&(X=z>=3?ue:Math.max(ue,X*.67),I()&&we("map","wave-scale","ok",{metric:"pixels",value:Math.round(X)}),m=!0,W=0,z=0),!m&&!S||Ie(a)){if(!h&&Xe()&&i&&P!=null&&s>0&&(ee??(ee=t),F.push(s),(t-ee>=ye||F.length>=1800)&&(de(),ye=3e4)),P=i?t:null,b=!1,Y+=Math.min(s,100)*i/1e3,!r.draw(e,d,Y,Z,V,f.values)){H();return}u.seaDraws++,r.canvas.parentNode!==o&&o.append(r.canvas),!te&&I()&&(te=!0,se({renderer:i?"webgl":"paused"}),we("map","wave-ready","ok",{ms:Math.round(performance.now()-Re)}))}}(i||a&&S)&&C()}function _e(){const t=U.DomUtil.getPosition(p);function a(i,s){const h=Q*s,c=$*s,k=i.x+t.x+(.5+d[0])*h,T=i.y+t.y+c*.5+d[1]*h;return k<=-3&&T<=-3&&k+d[2]*h>=ce+3&&T+d[3]*h>=fe+3}o.toggleAttribute("data-sea-safe",v&&!m&&a(U.DomUtil.getPosition(o),1)&&a(O.to,O.scale))}function Ae(t){!v||!r||(O=qe(n,t),_e())}function me(){O=null,o.removeAttribute("data-sea-safe")}function ae(){de(),I()&&r&&se({renderer:w.matches||!f.values.speed?"paused":"webgl"}),b=!0,(!v||w.matches)&&G(),!(!v||!r||_!==y)&&C()}function ne(t){var a;if(v&&r&&_===y&&!E){const i=performance.now();if((t==null?void 0:t.type)==="move"&&(J=i+140,!(((a=n._panAnim)==null?void 0:a._inProgress)&&P!=null&&i-P>=B-1)&&!m&&!b&&Fe())){C();return}if((t==null?void 0:t.type)==="move"&&t.originalEvent){m=!0,C();return}m=!0,Ee(),Te(i)}else m=!0}function Pe(){J=0,(S||m)&&ne()}function he(){de(),v=!1,z=0,J=0,le=S=!1,me(),Ee(),P=null}function re(){if(l.hidden)return;const t=l.hasAttribute("data-card-open")&&!l.hasAttribute("data-tuning")&&!R.getAnimations().some(a=>a.transitionProperty==="transform")?Math.max(0,l.clientHeight-g.clientHeight):0;D!==t&&(D=t,ne())}function H(t){_===y&&(he(),I()&&(se({renderer:"fallback"}),we("map",(t==null?void 0:t.type)==="webglcontextlost"||te?"wave-context":"wave-ready","failed",{fault:(t==null?void 0:t.message)==="texture"?"texture":t instanceof Error?"shader":"webgl"})),r=null,f.setUnavailable(!0))}let Re;async function G(){if(E)return;const t=w.matches&&!f.customized;if(t||document.hidden||l.hidden||l.hasAttribute("data-filters-open")||A.hasAttribute("data-intro")||document.querySelector("dialog[open]")){he(),t&&(r==null?void 0:r.canvas.parentNode)===o&&r.canvas.remove();return}if(v)return;D&&!l.hasAttribute("data-card-open")&&re(),v=!0,Re=performance.now(),!te&&I()&&se({renderer:"loading"}),clearTimeout(be),_=y;const a=x??(x={});try{r=await(a.pending??(a.pending=Ue(a)))}catch(i){x===a&&(x=null),E||H(i);return}if(!(E||!v||_!==y)){if(f.setUnavailable(!r),!r){H();return}r.canvas.addEventListener("webglcontextlost",H,{once:!0}),m=!0,C()}}n.on("zoomanim",Ae),n.on("zoomend",me);const ge=new MutationObserver(G);ge.observe(document.body,{subtree:!0,attributes:!0,attributeFilter:["open","data-intro"]}),ge.observe(l,{attributes:!0,attributeFilter:["hidden","data-filters-open"]});const pe=new ResizeObserver(re);pe.observe(g),pe.observe(l);const Le=new MutationObserver(re);Le.observe(l,{attributes:!0,attributeFilter:["data-tuning"]});function oe(t){t.target===R&&t.propertyName==="transform"&&re()}R.addEventListener("transitionend",oe),R.addEventListener("transitioncancel",oe),document.addEventListener("visibilitychange",G),w.addEventListener("change",ae),f.addEventListener("input",ae);function Me(){F.length=0,ee=void 0}return window.addEventListener("malaga:diagnostic-preference",Me),n.on("move resize",ne),n.on("moveend",Pe),G(),()=>{E=!0,he(),n.off("zoomanim",Ae),n.off("zoomend",me),ge.disconnect(),pe.disconnect(),Le.disconnect(),R.removeEventListener("transitionend",oe),R.removeEventListener("transitioncancel",oe),n.off("move resize",ne),n.off("moveend",Pe),document.removeEventListener("visibilitychange",G),w.removeEventListener("change",ae),f.removeEventListener("input",ae),window.removeEventListener("malaga:diagnostic-preference",Me),r==null||r.canvas.removeEventListener("webglcontextlost",H),(r==null?void 0:r.canvas.parentNode)===o&&r.canvas.remove(),_===y&&(_=null,be=setTimeout(()=>{var t,a;x=null,(a=(t=r==null?void 0:r.canvas.getContext("webgl"))==null?void 0:t.getExtension("WEBGL_lose_context"))==null||a.loseContext()},2500))}}export{Ze as animateSea,Ye as warmSea};
