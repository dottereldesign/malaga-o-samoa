// Regenerate the registered land overlays with node scripts/studio-lands.mjs [canopy paper ...].
// Uses the same z12 Terrarium DEM and geoBoundaries gbOpen coastline as watercolour.py.
// All shading, linework, symbols and surface materials are generated here, offline
// once the geographic data is cached. No canvas or terrain processing runs on the phone.
import { chromium } from "playwright";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const cache = join(tmpdir(), "malaga-watercolour-sources");
const out = "public/assets/map-studio/land";
const styles = ["canopy","paper","prism","etching","neon","grove","voxel","porcelain","ember","cloth"];
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await renderLands(styles);

export async function renderLands(styles, customize) {
  const selected = process.argv.slice(2);
  if (selected.some(id => !styles.includes(id))) throw Error("Choose from "+styles.join(", "));
  await mkdir(cache,{recursive:true});
  await mkdir(join(out,"thumbs"),{recursive:true});
  async function source(file, url) {
    const path = join(cache,file);
    try { return await readFile(path); }
    catch (e) { if (e.code !== "ENOENT") throw e; }
    const response = await fetch(url);
    if (!response.ok) throw Error(url + " " + response.status);
    const data = Buffer.from(await response.arrayBuffer());
    await writeFile(path,data);
    return data;
  }
  const geo = await source("gbOpen-8ce2700.geojson",
    "https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/8ce2700661a28ee944350e2b329bbabb58d2ff83/releaseData/gbOpen/WSM/ADM0/geoBoundaries-WSM-ADM0.geojson");
  const world = 256 * 2**12;
  const project = (lon,lat) => [world*(lon+180)/360, world*(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2];
  const [[s,w],[n,e]] = JSON.parse(await readFile("src/bounds.json"));
  const [x0,y0] = project(w,n).map(Math.round);
  const [x1,y1] = project(e,s).map(Math.round);
  const rings = JSON.parse(geo).features[0].geometry.coordinates.flat().map(ring => ring.map(([lon,lat]) => {
    const [x,y] = project(lon,lat);
    return [x-x0,y-y0];
  }));
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const tiles = await page.evaluate(({x0,y0,x1,y1,rings}) => {
      const mask = new OffscreenCanvas(x1-x0,y1-y0);
      const ctx = mask.getContext("2d",{willReadFrequently:true});
      const path = new Path2D();
      for (const points of rings) {
        path.moveTo(...points[0]);
        for (const point of points.slice(1)) path.lineTo(...point);
        path.closePath();
      }
      ctx.fill(path,"evenodd");
      const tiles = [];
      for (let ty=Math.floor(y0/256); ty<y1/256; ty++) {
        for (let tx=Math.floor(x0/256); tx<x1/256; tx++) {
          const x = tx*256-x0, y = ty*256-y0;
          const data = ctx.getImageData(x,y,256,256).data;
          if (new Uint32Array(data.buffer).some(v=>v)) tiles.push({tx,ty,x,y});
        }
      }
      return tiles;
    },{x0,y0,x1,y1,rings});
    for (let i=0; i<tiles.length; i+=5) {
      await Promise.all(tiles.slice(i,i+5).map(async tile => {
        const {tx,ty} = tile;
        tile.data = (await source("12-"+tx+"-"+ty+".png",
          "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/"+tx+"/"+ty+".png")).toString("base64");
      }));
    }
    await page.evaluate(prepareAtlas,{width:x1-x0,height:y1-y0,rings,tiles});
    if (customize) await customize(page,{world,x0,y0,x1,y1});
    for (const key of (selected.length ? selected : styles)) {
      const [result,thumb] = await page.evaluate(key => window.paint(key), key);
      const bytes = Buffer.from(result.split(",")[1],"base64");
      await writeFile(join(out,key+".webp"), bytes);
      await writeFile(join(out,"thumbs",key+".webp"), Buffer.from(thumb.split(",")[1],"base64"));
      console.log(key,bytes.length);
    }
  } finally { await browser.close(); }
}

async function prepareAtlas({width,height,rings,tiles}) {
  const {min,max,sqrt,pow,abs,round,floor,sin,PI,exp,tanh,hypot} = Math;
  const clamp = v => min(1,max(0,v));
  const sq = v => v*v;
  const blend = (a,b,t) => a+(b-a)*clamp(t);
  const mix = (a,b,t) => [blend(a[0],b[0],t),blend(a[1],b[1],t),blend(a[2],b[2],t)];
  const add = (a,k) => [a[0]+k,a[1]+k,a[2]+k];
  const color = c => "#" + c.map(v=>round(min(255,max(0,v))).toString(16).padStart(2,"0")).join("");
  const paint = (...inks) => {
    const colors = inks.map(c=>c.match(/../g).map(s=>parseInt(s,16)));
    return t => {
      const at = clamp(t)*(colors.length-1), i = min(colors.length-2,floor(at));
      return mix(colors[i],colors[i+1],at-i);
    };
  };
  const hash = (x,y,seed=0) => {
    let v = (Math.imul(x,374761393)+Math.imul(y,668265263)+seed*1447)|0;
    v = Math.imul(v^(v>>>13),1274126177);
    return ((v^(v>>>16))>>>0)/2147483648-1;
  };
  const noise = (x,y,size,seed=1) => {
    x/=size; y/=size;
    const i=floor(x), j=floor(y);
    let u=x-i,v=y-j; u=u*u*(3-2*u); v=v*v*(3-2*v);
    return blend(blend(hash(i,j,seed),hash(i+1,j,seed),u),
      blend(hash(i,j+1,seed),hash(i+1,j+1,seed),u),v);
  };

  // 1.25 source texels per CSS pixel at max zoom. Sample the raw numeric
  // heights before rescaling; mixing the encoded RGB channels loses peaks.
  const W=round(width*.625), H=round(height*.625), size=W*H;
  const canvas = document.createElement("canvas");
  canvas.width=W; canvas.height=H;
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  const shore = new Path2D();
  for (const ring of rings) {
    const [firstX,firstY]=ring[0];
    shore.moveTo(firstX*W/width,firstY*H/height);
    for (const [x,y] of ring.slice(1)) shore.lineTo(x*W/width,y*H/height);
    shore.closePath();
  }
  ctx.fill(shore,"evenodd");
  const coverage=ctx.getImageData(0,0,W,H).data;
  const z=new Float32Array(size), d=new Float32Array(size);
  const block=new OffscreenCanvas(256,256).getContext("2d",{willReadFrequently:true});
  for (const tile of tiles) {
    const bytes=Uint8Array.from(atob(tile.data),c=>c.charCodeAt(0));
    const dem=await createImageBitmap(new Blob([bytes],{type:"image/png"}),{colorSpaceConversion:"none"});
    block.drawImage(dem,0,0); dem.close();
    const rgb=block.getImageData(0,0,256,256).data;
    for (let y=max(0,ceilEdge(tile.y,H,height)); y<min(H,ceilEdge(tile.y+256,H,height)); y++) {
      for (let x=max(0,ceilEdge(tile.x,W,width)); x<min(W,ceilEdge(tile.x+256,W,width)); x++) {
        const at=4*((floor((y+.5)*height/H)-tile.y)*256+floor((x+.5)*width/W)-tile.x);
        z[y*W+x]=max(0,rgb[at]*256+rgb[at+1]+rgb[at+2]/256-32768);
      }
    }
  }
  function ceilEdge(pos,span,native){ return Math.ceil(pos*span/native-.5); }
  tiles=null;
  // Signed shore distance for beaches, foam, cut edges, tide rings and shadows.
  for (let i=0;i<size;i++) {
    const alpha=coverage[i*4+3];
    if (!alpha) z[i]=0;
    d[i]=alpha>0 && alpha<255 ? abs(alpha/255-.5) : 1000;
    if (i>W && ((alpha>127)!==(coverage[i*4-1]>127) || (alpha>127)!==(coverage[(i-W)*4+3]>127))) d[i]=.5;
  }
  for (let i=W+1;i<size-W-1;i++) d[i]=min(d[i],d[i-1]+1,d[i-W]+1,d[i-W-1]+1.414,d[i-W+1]+1.414);
  for (let i=size-W-2;i>W;i--) d[i]=min(d[i],d[i+1]+1,d[i+W]+1,d[i+W+1]+1.414,d[i+W-1]+1.414);
  for(let i=0;i<size;i++) if (coverage[i*4+3]<128) d[i]*=-1;

  // Separable running means approximate Gaussian smoothing at each scale.
  function blur(src,r) {
    let dst=new Float32Array(size);
    for (let step=0;step<2;step++) {
      const a=new Float32Array(size),k=1/(2*r+1);
      for(let y=0;y<H;y++){
        let sum=0;
        for(let i=y*W+r;i<(y+1)*W;i++) {
          sum+=src[i]; if(i-y*W>2*r)sum-=src[i-2*r-1];
          a[i-r]=sum*k;
        }
      }
      for(let x=0;x<W;x++){
        let sum=0;
        for(let i=x+r*W;i<size;i+=W) {
          sum+=a[i]; if(i-x>2*r*W)sum-=a[i-(2*r+1)*W];
          dst[i-r*W]=sum*k;
        }
      }
      src=dst;
    }
    return dst;
  }
  const h=blur(z,2), mid=blur(h,9), broad=blur(mid,30);
  window.terrain={W,H,size,z,d,h,mid,broad,blur,clamp,blend,mix,paint,hash,noise};
  const sun=new Float32Array(size), grain=new Float32Array(size), wash=new Float32Array(size);
  const light=(f,i,r)=>.5*(f[i-r]-f[i+r]+f[i+W*r]-f[i-W*r])/r;
  for (let i=0;i<size;i++) {
    if (d[i]<-95) continue;
    const x=i%W,y=floor(i/W);
    grain[i]=hash(x,y);
    wash[i]=noise(x,y,67)+.6*noise(x,y,18,14)+.33*noise(x,y,6,33);
    sun[i]=tanh(.101*light(h,i,2)+.138*light(mid,i,7)+.16*light(broad,i,13));
  }
  const moss=paint("063f34","096749","168d4b","49a836","accf41","ffd866");
  const lava=paint("fc5421","ff972a","fff1a7");
  const sea=paint("006b83","009c9b","3edcbd","c7ffe2");
  const tile=paint("67b05c","42896f","207577","1b4a68","615080","c08d65","ffd375");
  const paper=paint("ffda82","ffa761","f27652","d84451","ae3255","712450","46294e","251d3c");
  const electric=paint("0efbea","5ea9ff","b28bff","ff45c7","ff8e4c","fff979");
  const grove=paint("e1d765","94b547","4f9841","226543","3d4c3c","65513f");
  const blue=paint("fcf1c8","a3c7ca","527fbd","25488d","112454");
  const patch=paint("fff0ac","bada62","82bc4f","51a65c","2a9468","15705d","28584e","475046","956048","f2ab72");
  const textile=[[240,205,140],[186,87,43],[59,31,28],[251,223,156],[117,51,33]];
  const level = i=>floor(sqrt(max(0,mid[i]))/5.08);

  function water(key,i,x,y,t) {
    const v=wash[i], g=grain[i];
    const wave=noise(x,y,8,71)+g*.32;
    if (key==="canopy"||key==="ember") {
      const shoal=clamp(1-t/(52+20*v)+wave*.13);
      const crest=exp(-sq((t-12-6*v-2*wave)/2.25));
      const foam=clamp(crest*(.7+.6*wave+.3*v)+exp(-sq((t-1)/2.65))*.92);
      const c=key==="ember"?mix([39,50,84],[144,158,206],shoal):sea(shoal*.83+.08*v);
      return [mix(c,[250,255,242],foam),clamp(.92*shoal*shoal+.72*foam+exp(-t/16)*.35)];
    }
    if (key==="neon") return [[41,255,246],min(1,exp(-t/12)*.75+exp(-sq((t-12)/1.35))*.7)];
    if (key==="etching"||key==="cloth") {
      const c=key==="cloth"?[255,226,169]:[255,245,201];
      const ring=sin((t+v*1.4)*.72);
      return [c,clamp((ring-.5)*3)*clamp(1-t/40)*.78+max(0,.8-t/6)];
    }
    if (key==="grove"||key==="porcelain") {
      const gap=t+v*2;
      const a=exp(-sq((gap-13)/1.55))*.9+exp(-sq((gap-22)/1))*.55;
      return [mix(key==="grove"?[72,209,197]:[106,167,218],[255,255,240],a),exp(-t/12)*.7+a];
    }
    const lift=d[i-7*W+5];
    if(key==="paper")return [lift>0?[127,64,54]:[55,27,43],lift>0?1:.65*exp(-max(0,-lift)/11)];
    return [[9,30,47],.68*exp(-max(0,-lift)/10)];
  }

  const stripe=(v,span)=>abs(v/span-round(v/span))*span;
  function land(key,x,y,i) {
    const v=wash[i], g=grain[i], l=sun[i], k=h[i], edge=d[i], t=sqrt(max(0,mid[i])/1660);
    const sparks=hash(x>>1,y>>1,39)*.6+g*.4;
    if (key==="canopy") {
      const curvature=.216*tanh((k-mid[i])*.017)+.083*tanh((mid[i]-broad[i])*.009);
      const lightField=tanh(.066*light(h,i,2)+.047*light(mid,i,5)+.035*light(broad,i,13));
      const detail=.082*tanh((z[i]-k)*.17);
      const exposure=clamp(.428+lightField*.28+curvature+detail+.082*v+.078*sparks);
      const warm=clamp((k-950)/590+v*.13);
      let c=moss(clamp(exposure+.25*exp(-k/115)));
      c=mix(c,mix([106,41,14],[255,194,58],exposure),warm*.98);
      // A low sun leaves deep, cool valley shadows and warm grassy ridge crests.
      c=mix(c,[4,39,43],clamp(-.48*lightField-curvature+.05*v)*.67);
      c=mix(c,[255,233,115],clamp((exposure-.76)*3.8)*.5);
      c=mix(add(c,sparks*9+v*4),[253,224,153],clamp((6+3*v+2*sparks-edge)/4));
      return mix(c,[255,250,208],clamp((2.2-edge)/2));
    }
    if (key==="paper") {
      const here=level(i);
      let c=paper(here/8);
      const shift=[1,3,6,10,16,24];
      // A paper step casts a directional shadow on the lower sheet.
      let shadow=0;
      for(const r of shift) {
        const p=i-r*W+round(.72*r);
        if (level(p)>here) shadow=max(shadow,exp(-r/10));
      }
      if (level(i+2*W-1)<here) c=mix(c,[255,244,206],.6);
      c=mix(c,[67,15,43],shadow*.58);
      return add(mix(c,[255,236,179],clamp((5-edge)/3)),g*4+v*4);
    }
    if (key==="prism") return tile(t);
    if (key==="etching") {
      const terrain=h[i]*.095+v*2.5;
      const line=stripe(terrain+y*.88+x*.45+g*.18,5.6);
      const cross=stripe(-terrain*.72+y*.44-x*.8,5.1);
      const dark=clamp(.29-.39*l+.4*t-.1*v);
      const engraving=clamp((dark*2.15-line)*2+.75)+clamp((dark*2.5-1.16-cross)*2+.65);
      let c=mix([255,234,176],[135,73,46],dark*.56);
      c=mix(c,[65,35,23],engraving*.93);
      if (stripe(mid[i],175)<2.7 && t>.22) c=mix(c,[100,52,30],.66);
      return add(mix(c,[82,41,29],clamp((2.5-edge)/1.5)),v*7+g*14);
    }
    if (key==="neon") {
      const elev=sqrt(max(0,mid[i]))*11.5;
      const gradient=max(1,hypot(mid[i+1]-mid[i-1],mid[i+W]-mid[i-W])*2.875/max(1,sqrt(mid[i])));
      const line=min(stripe(elev,37)/gradient,edge*.54);
      const glow=.68*exp(-sq(line/3.3))+.34*exp(-line/11);
      const grid=min(stripe(x,67),stripe(y,67));
      const wire=clamp(1.8-line);
      const tint=electric(t);
      let c=mix([14,9,56],tint,.10+.12*l+glow*.52);
      c=mix(c,tint,wire);
      c=mix(c,[239,247,242],clamp(.58-line)*.64);
      return add(c,max(0,1-grid)*12+v*2);
    }
    if (key==="grove") {
      let c=grove(t+.055*v-.055*l);
      c=mix(c,[255,223,142],clamp((16+4*v-edge)*.37));
      return add(c,g*6+v*7+l*24);
    }
    if (key==="voxel") return patch(t);
    if (key==="porcelain") {
      const contour=stripe(sqrt(max(0,broad[i]))*9,45);
      let c=blue(.1+.57*t+v*.08-l*.2);
      if(contour<1.6) c=mix(c,[46,71,135],.48);
      c=mix(c,[20,42,90],clamp((13-edge)/4));
      if(edge<4 || abs(edge-10)<1.3)c=[232,175,82];
      return add(c,g*3);
    }
    if (key==="ember") {
      const fault=abs(k-mid[i]);
      const crater=clamp((broad[i]-790)/540);
      const crack=pow(clamp(1-fault/6),3);
      const heat=clamp((mid[i]-380)/830+.31*v+crack*.39);
      const magma=pow(clamp(heat*.85+.25*crater),2);
      const shell=clamp(.35+l*.37+.31*tanh((h[i]-broad[i])*.03)+v*.06);
      let c=mix([15,12,28],[106,95,128],shell);
      c=mix(c,[200,50,12],magma);
      c=mix(c,lava(magma*.61+crack*.34+.15*g),clamp(crack*(.14+1.6*heat)+magma*.54));
      return add(mix(c,[255,186,108],exp(-edge/3)),g*7+v*5);
    }
    // Printed geometric units, warped just enough for a hand-worked cloth edge.
    let u=x+v*3+g*.46, q=y+noise(x,y,41,3)*3;
    const row=floor(q/85);
    const dx=stripe(u+row*43,86)/43,dy=stripe(q,85)/42.5;
    const diamond=dx+dy;
    const motif=(row+floor((u+row*43)/86))%3;
    const colors=motif===2?[2,3,1,0]:motif===1?[1,0,2,3]:[3,2,1,2];
    let idx=colors[0];
    if(diamond<.21)idx=colors[2];
    else if(diamond<.38)idx=colors[1];
    else if(diamond<.48||diamond>1.85)idx=colors[3];
    else if(diamond<.83)idx=colors[2];
    else if(diamond<1.03)idx=colors[1];
    else if(diamond<1.22)idx=colors[2];
    else if(abs(dx-dy)<.1||min(dx,dy)<.15)idx=colors[1];
    if(stripe(u+row*43+q,12)<1.8&&diamond>=.5&&diamond<.77) idx=colors[0];
    if (min(dx,dy)<.024)idx=2;
    if (abs(edge-11)<3)idx=1;
    if (edge<5)idx=2;
    return add(textile[idx],7*v+g*12+l*21-t*10);
  }

  function line(path,ink,width) {
    ctx.lineWidth=width;ctx.strokeStyle=ink;ctx.stroke(path);
  }
  function polygon(points,ink,stroke,width=1) {
    const path=new Path2D();
    path.moveTo(...points[0]);
    for (const p of points.slice(1)) path.lineTo(...p);
    path.closePath();
    ctx.fillStyle=ink;ctx.fill(path);
    if(stroke)line(path,stroke,width);
  }
  function facets() {
    const grid=54;
    const point=(x,y)=>[round(grid*(x+.33*hash(x,y,70))),round(grid*(y+.32*hash(x,y,7)))];
    function triangle(a,b,c) {
      const x=round((a[0]+b[0]+c[0])/3), y=round((a[1]+b[1]+c[1])/3), i=y*W+x;
      if (x<0||x>=W||y<0||y>=H||d[i]<-100) return;
      const value=sqrt(h[i]/1600);
      const tilt=hash(x,y,11)*.16;
      const elevation=clamp(value+.08*wash[i]+.09*sun[i]);
      const base=tile(clamp(elevation+.34*tilt));
      const tint=add(base,tilt*166+sun[i]*32);
      const ink=color(value<.09?mix(tint,[238,215,101],.56+tilt):tint);
      polygon([a,b,c],ink,ink,1.7);
    }
    for(let x=0;x*grid<W;x++)for(let y=0;y*grid<H;y++){
      const a=point(x,y),b=point(x+1,y),c=point(x+1,y+1),d=point(x,y+1);
      if(hash(x,y,15)>0) {triangle(a,b,c);triangle(a,c,d);}
      else {triangle(a,b,d);triangle(b,c,d);}
    }
    line(shore,"#f8ebac",9);
    line(shore,"#fffef2",3);
  }

  function blocks() {
    // Back to front. Every column is anchored to the same DEM sample, with
    // a flat top, two side faces and a thin sunlit bevel on the right rim.
    const a=24,b=13;
    ctx.lineJoin="round";
    for(let y=0,row=0;y<H;y+=b,row++)for(let x=row%2*a;x<W;x+=a*2) {
      const i=y*W+x;
      if (d[i]<-75) continue;
      const jitter=hash(x,y,41);
      const band=round(9*clamp(sqrt(max(0,mid[i])/1580)+.058*jitter));
      const height=8+floor(band*.68)*6+(jitter>.53?7:0);
      const top=y-height;
      const c=add(patch(band/9),jitter*8+sun[i]*19);
      const left=[x-a,top],front=[x,top+b],right=[x+a,top];
      polygon([left,front,[x,y+b],[x-a,y]],color(add(c,-51)),"#21433e",1.25);
      polygon([front,right,[x+a,y],[x,y+b]],color(add(c,-26)),"#225347",1.25);
      polygon([left,[x,top-b],right,front],color(c),color(add(c,-31)),1.2);
      const rim=new Path2D();
      rim.moveTo(x,top-b+1);rim.lineTo(x+a-1,top);rim.lineTo(x,top+b-1);
      line(rim,color(add(c,39)),1.5);
    }
    line(shore,"#ffe590",11);
    line(shore,"#fff6cf",3);
  }

  function dot(x,y,w,h,ink) {
    ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,2*PI);ctx.fillStyle=ink;ctx.fill();
  }
  function garden() {
    ctx.lineJoin="round";ctx.lineCap="round";
    const hill=new Path2D("M-36 0 Q-17 -14 -9 -36 Q-3 -54 6 -38 Q17 -16 38 0 Q0 13 -36 0Z");
    const sunny=new Path2D("M-1 -43 Q7 -51 15 -27 L38 0 Q22 -2 6 -8 L3 -23 L-2 -27Z");
    const trunk=new Path2D("M-2 2 Q-9 -11 -2 -24");
    const palm=new Path2D("M-2 -24 Q-21 -30 -22 -12 Q-11 -20 -2 -24 Q-12 -39 -27 -28 Q-11 -28 -2 -24 Q-2 -40 12 -35 L-2 -24 Q15 -34 22 -16 Q10 -25 -2 -24 Q8 -21 5 -10Z");
    const tree=new Path2D("M-12 -10 Q-21 -19 -10 -24 Q-6 -40 4 -31 Q12 -35 12 -23 Q23 -17 13 -8 Q4 -1 -12 -10Z");
    const leaves=new Path2D("M-5 -27 Q6 -36 9 -23 Q19 -16 11 -13 Q2 -9 -6 -12 Q-2 -15 -5 -19 Q2 -25 -5 -27Z");
    function fill(shape,c) {ctx.fillStyle=c;ctx.fill(shape);}
    function outline(shape,c){ fill(shape,c);line(shape,"#264735",2); }
    for(let row=0;row<H;row+=28) for(let col=0;col<W;col+=32) {
      const x=round(col+hash(col,row,5)*13+((row/28)%2)*14), y=round(row+hash(col,row,9)*9);
      const i=y*W+x;
      if (d[i]<18||d[i]===undefined) continue;
      const chance=hash(col,row,17);
      const peak=mid[i]>540 && mid[i]>broad[i]+5;
      const coastal=d[i]<57;
      if (chance<-.25 && !peak || coastal && chance<.47 || peak && chance<.03)continue;
      ctx.save();
      ctx.translate(x,y);ctx.rotate(hash(col,row,23)*.14);
      const scale=(peak?1.21:.94)+hash(col,row,33)*.22;
      ctx.scale(scale,scale);
      dot(-5,1,peak?34:18,6,"#223d325f");
      if(peak) {
        outline(hill,"#734f38");
        fill(sunny,"#db9852");
        line(new Path2D("M-18 -8 L-4 -31 M12 -28 L23 -11 M-6 -6 L-2 -15"),"#4a4632",2.1);
        dot(-9,-5,10,4,"#416b39");dot(16,-5,13,6,"#548743");
      } else if(coastal) {
        line(trunk,"#473120",5);line(trunk,"#ad7948",2);
        outline(palm,"#699e34");
      } else {
        line(trunk,"#3a3622",5);
        outline(tree,"#226435");
        fill(leaves,chance>.6?"#e3bb37":chance>.1?"#90bd38":"#65a946");
        dot(5,-24,3,1.7,"#f3ed87");
      }
      ctx.restore();
    }
    line(shore,"#724d2a",7); line(shore,"#fff4c0",3.5);
  }

  function porcelain() {
    // Enamel floral repeats. Mirror the brushwork between successive sprays.
    const petal=new Path2D("M0 0 C-16 -13 -15 -36 0 -34 Q15 -33 10 -17 Q9 -10 0 0Z");
    const leaf=new Path2D("M0 0 Q-21 -22 -1 -46 Q19 -23 0 0Z");
    const vein=new Path2D("M0 -3 Q-2 -25 -1 -37 M0 -12 L6 -23 M-1 -20 L-6 -27");
    const vine=new Path2D("M0 0 C29 -42 56 -13 71 -42 Q76 -58 59 -55 Q44 -54 53 -45");
    ctx.lineCap="round";
    for(let y=0, row=0;y<H+100;y+=119,row++) for(let x=(row%2)*67;x<W+110;x+=134) {
      const i=y*W+x;
      if(d[i]<-85)continue;
      const dark=broad[i]>330||hash(x,y,4)>.45;
      const ink=dark?"#fff6d6":"#102e67";
      const pale=dark?"#437cb7":"#accfdb";
      const accent=dark?"#183365":"#fff1bd";
      ctx.save();
      ctx.translate(x,y);
      ctx.scale(row%2?-1:1,1);
      ctx.rotate(hash(x,y,2)*.37);
      for(let j=0;j<3;j++){
        ctx.rotate(2*PI/3);
        line(vine,ink,2.7);
        ctx.save();
        ctx.translate(22,-29);
        ctx.rotate(.42);
        ctx.fillStyle=pale;ctx.fill(leaf);
        line(leaf,ink,2);line(vein,ink,1.5);
        ctx.restore();
      }
      dot(0,0,43,43,accent);
      for(let j=0;j<6;j++){
        ctx.rotate(PI/3);
        ctx.fillStyle=ink;ctx.fill(petal);line(petal,"#d1a65e",2);
        line(new Path2D("M0 -6 Q-5 -18 2 -26"),pale,3);
        dot(19,-32,3.4,3.4,"#e5b756");
      }
      dot(0,0,9,9,"#d8a049"); dot(0,0,4,4,"#fff7c3");
      ctx.restore();
    }
    line(shore,"#113770",19);line(shore,"#efe5c5",13);line(shore,"#cf8e35",8);
  }
  window.paint=(key,quality=.85)=>{
    const frame=ctx.createImageData(W,H);
    const pixels=frame.data;
    for(let y=0;y<H;y++){
      for(let x=0;x<W;x++){
        const i=y*W+x;
        if(d[i]<-84)continue;
        let c,alpha=1;
        if (window.naturalLand) [c,alpha]=window.naturalLand(key,x,y,i);
        else if (d[i]>=0) c=land(key,x,y,i);
        else [c,alpha]=water(key,i,x,y,-d[i]);
        pixels[i*4]=c[0];pixels[i*4+1]=c[1];pixels[i*4+2]=c[2];pixels[i*4+3]=alpha>=1 ? 255 : 8*round(alpha*31.875);
      }
    }
    ctx.putImageData(frame,0,0);
    ctx.save();
    ctx.clip(shore,"evenodd");
    if(key==="prism")facets();
    if(key==="voxel")blocks();
    if(key==="grove")garden();
    if(key==="porcelain")porcelain();
    ctx.restore();
    const thumb=document.createElement("canvas");
    thumb.width=420; thumb.height=251;
    const pen=thumb.getContext("2d");
    pen.imageSmoothingQuality="high";
    pen.drawImage(canvas,0,0,420,251);
    return [canvas.toDataURL("image/webp",quality),thumb.toDataURL("image/webp",.89)];
  };
}
