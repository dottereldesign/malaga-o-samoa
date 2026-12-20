// node scripts/studio-swell.mjs [--fields-only | --views-only]
// Bake the spectral basis and coastal distances once. Phones sample these
// fields, rotating the wave phases in the shader without running an FFT.
import {chromium} from "playwright";
import {readFile,writeFile} from "node:fs/promises";
import {waveLooks} from "../src/wave-looks.js";
import {createSea} from "../src/wave-renderer.js";

const dir = new URL("../public/assets/map-studio/ocean/",import.meta.url);
const input = async path => "data:image/"+path.split(".").pop()+";base64,"+
  (await readFile(new URL(path,dir))).toString("base64");
const save = (path,url) => writeFile(new URL(path,dir),Buffer.from(url.split(",")[1],"base64"));
const browser=await chromium.launch({args:["--enable-unsafe-swiftshader"]});
try {
  const page=await browser.newPage();
  if (!process.argv.includes("--views-only")) {
    const fields=await page.evaluate(bake,await input("../land/canopy.webp"));
    for (const [key,url] of Object.entries(fields)) await save(key+".png",url);
  }
  if (!process.argv.includes("--fields-only")) {
    await page.addScriptTag({content:createSea.toString()});
    const fields=await Promise.all(["spectrum","water-detail","coast-distance"].map(k=>input(k+".png")));
    await page.evaluate(async urls=>{
      const imgs=await Promise.all(urls.map(async url=>{
        const img=new Image(); img.src=url; await img.decode(); return img;
      }));
      window.surface=document.createElement("canvas");
      window.draw=await createSea(surface,imgs);
    },fields);
    for(const look of waveLooks){
      const [still,preview,offshore]=await page.evaluate(preset=>{
        draw(preset,[-.75,-1.125,1.5,2.25],0,768,1152);
        const picture=surface.toDataURL("image/webp",.79);
        draw(preset,[-.55,-.27,1.10,.54],0,300,147);
        const thumb=surface.toDataURL("image/webp",.85);
        draw(preset,[-3.125,-4.6875,6.25,9.375],0,416,624);
        return [picture,thumb,surface.toDataURL("image/webp",.69)];
      },look);
      await save(look.key+".webp",still);
      await save("thumbs/"+look.key+".webp",preview);
      await save("offshore-"+look.key+".webp",offshore);
      console.log(look.name);
    }
  }
} finally { await browser.close(); }

async function bake(land){
  const {sin,cos,PI,round,sqrt,min,max,exp,log}=Math;
  let seed=30771;
  const random=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const gauss=()=>sqrt(-2*log(1-random()))*cos(2*PI*random());
  function encode(w,h,channels){
    const canvas=document.createElement("canvas"); canvas.width=w; canvas.height=h;
    const ctx=canvas.getContext("2d"), img=ctx.createImageData(w,h);
    for(let i=0;i<w*h;i++) for(let c=0;c<4;c++){
      img.data[4*i+c]=channels[c] ? channels[c][i] : 255;
    }
    ctx.putImageData(img,0,0);
    return canvas.toDataURL();
  }
  const n=256, count=n*n;
  const field=()=>new Float32Array(count);
  const unit=a=>{
    const avg=a.reduce((sum,v)=>sum+v,0)/count;
    const rms=sqrt(a.reduce((sum,v)=>sum+(v-avg)**2,0)/count);
    return a.map(v=>128+36*(v-avg)/rms);
  };
  // Sum directional Fourier modes on a torus. RG contains the slopes,
  // BA the same derivatives a quarter period later. Each wavelength band
  // moves at its own phase and group speeds at runtime.
  const slopes=[field(),field(),field(),field()];
  const pattern=field(), froth=field(), caustic=field();
  for(let j=0;j<380;j++){
    const k=13*exp(.30*gauss()), theta=.34*gauss(), phase=random()*2*PI;
    const a=max(1,round(k*cos(theta))), b=round(k*sin(theta));
    const amp=gauss()/k;
    const nx=round(gauss()*4), ny=round(gauss()*4);
    for(let y=0,i=0;y<n;y++)for(let x=0;x<n;x++,i++){
      const p=2*PI*(x*a+y*b)/n+phase;
      const u=amp*cos(p), v=amp*sin(p);
      slopes[0][i]+=a*u;slopes[1][i]+=b*u;
      slopes[2][i]+=a*v;slopes[3][i]+=b*v;
      pattern[i]+=cos(2*PI*(x*nx+y*ny)/n+phase);
    }
  }
  // Focus rays through a wavy surface onto a sandy bottom. Bilinear
  // splatting keeps the fine filaments continuous under magnification.
  const at=(x,y)=>(x&255)+(y&255)*n;
  const screen=unit(pattern);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=at(x,y);
    froth[i]=gauss()*.7+slopes[1][i]*.1;
    for(let j=0;j<64;j++){
      const u=(j%8)/8,v=(j>>3)/8;
      const grad=(a,b)=>(screen[at(a+1,b)]-screen[at(a-1,b)])*.97;
      const dy=(a,b)=>(screen[at(a,b+1)]-screen[at(a,b-1)])*.97;
      const interp=f=>(1-v)*((1-u)*f(x,y)+u*f(x+1,y))+v*((1-u)*f(x,y+1)+u*f(x+1,y+1));
      const px=x+u+interp(grad), py=y+v+interp(dy), ix=Math.floor(px), iy=Math.floor(py);
      const fx=px-ix,fy=py-iy;
      caustic[at(ix,iy)]+=(1-fx)*(1-fy);
      caustic[at(ix+1,iy)]+=fx*(1-fy);
      caustic[at(ix,iy+1)]+=(1-fx)*fy;
      caustic[at(ix+1,iy+1)]+=fx*fy;
    }
  }
  // Chamfer distance from the common registered coastline. Include open
  // water outside the land bounds so the surf never clamps at a map edge.
  const island=new Image();island.src=land;await island.decode();
  const w=1280,h=872, mask=new OffscreenCanvas(w,h).getContext("2d");
  mask.drawImage(island,128,128,1024,616);
  const pixels=mask.getImageData(0,0,w,h).data;
  const d=Float32Array.from({length:w*h},(_,i)=>pixels[i*4+3]>218?0:127.5);
  for(let dir of [1,-1])for(let i=dir>0?w+1:d.length-w-2;i>w&&i<d.length-w-1;i+=dir){
    const prev=i-dir*w;
    d[i]=min(d[i],d[i-dir]+1,d[prev]+1,d[prev-1]+Math.SQRT2,d[prev+1]+Math.SQRT2);
  }
  const distance=d.map(v=>v*2);
  return {
    spectrum:encode(n,n,slopes.map(unit)),
    "water-detail":encode(n,n,[screen,unit(froth),caustic.map(v=>v*.88)]),
    "coast-distance":encode(w,h,[distance,d.map(()=>0),d.map(()=>0)]),
  };
}
