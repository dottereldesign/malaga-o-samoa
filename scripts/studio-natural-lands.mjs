// node scripts/studio-natural-lands.mjs [rainforest reef ...]
// Only this offline build script reads satellite measurements. A clean build
// without the local WorldCover cache also needs geotiff (npm install --no-save
// --package-lock=false geotiff@2). Nothing is fetched by the app at runtime.
//
// © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data
// (2021) processed by ESA WorldCover consortium. CC BY 4.0.
// https://esa-worldcover.org/en/data-access
// Same gbOpen coast and Terrarium elevations as the first ten studio maps.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { renderLands } from "./studio-lands.mjs";

const styles = ["rainforest","reef","savanna","ridges","canopyview","mist","shadow","sunrise","summits","twilight"];
const cache = join(tmpdir(),"malaga-map-inputs");
await mkdir(cache,{recursive:true});

// Read the same north-up numeric arrays used in the original terrain study.
// Each covers a whole degree or a three-degree cell at 1,000 samples/degree.
function cachedPixels(zip) {
  for (let dir=zip.indexOf("PK\x01\x02","binary"); dir>=0; dir=zip.indexOf("PK\x01\x02",dir+4,"binary")) {
    if (zip.toString("ascii",dir+46,dir+56)!=="pixels.npy") continue;
    const head=zip.readUInt32LE(dir+42);
    const begin=head+30+zip.readUInt16LE(head+26)+zip.readUInt16LE(head+28);
    const compressed=zip.subarray(begin,begin+zip.readUInt32LE(dir+20));
    const npy=zip.readUInt16LE(dir+10)===8 ? inflateRawSync(compressed) : compressed;
    if(npy[0]!==147 || npy[6]!==1) throw Error("Expected NPY v1");
    return npy.subarray(10+npy.readUInt16LE(8));
  }
  throw Error("WorldCover pixels missing");
}
async function measurements(cell, cover=false) {
  const sampleCount=cover ? 3000 : 1000;
  const layer=cover?"Map":"S2RGBNIR";
  const file="ESA_WorldCover_10m_2021_v200_"+cell+"_"+layer+".tif";
  const path=join(cache,file+"-"+sampleCount);
  let bytes;
  try { bytes=cachedPixels(await readFile(path+".npz")); }
  catch (error) {
    if(error.code!=="ENOENT") throw error;
    try { bytes=await readFile(path+".bin"); }
    catch (missing) {
      if(missing.code!=="ENOENT") throw missing;
      const {fromUrl}=await import("geotiff");
      const url=cover ? "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/" :
        "https://esa-worldcover-s2.s3.eu-central-1.amazonaws.com/rgbnir/2021/"+cell.slice(0,3)+"/";
      const tif=await fromUrl(url+file);
      const bands=await tif.readRasters({width:sampleCount,height:sampleCount,
        resampleMethod:cover?"nearest":"bilinear"});
      bytes=Buffer.concat(bands.map(arr=>Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength)));
      await writeFile(path+".bin",bytes);
    }
  }
  if (bytes.length!==sampleCount**2*(cover?1:8)) throw Error("Invalid WorldCover tile "+file);
  return cover ? bytes : new Uint16Array(bytes.buffer,bytes.byteOffset,bytes.length/2);
}

// Encode vegetation, canopy brightness, cover type and reef reflectance into
// a compact measurement grid. The red/near infrared ratio separates forest
// from towns and pasture even when shaded by clouds or steep terrain.
async function satelliteGrid() {
  const cover=await measurements("S15W174",true);
  const data=Buffer.alloc(4*2000*2000);
  for(const row of [0,1])for(const col of [0,1]) {
    const bands=await measurements("S"+(14+row)+"W"+(173-col));
    for(let y=0;y<1000;y++)for(let x=0;x<1000;x++){
      const i=y*1000+x, u=x+col*1000, v=y+row*1000;
      const r=bands[i],g=bands[i+1000000],b=bands[i+2000000],nir=bands[i+3000000];
      const ndvi=(nir-r)/(nir+r+1);
      const type=cover[(v+1000)*3000+u+1000], index=(v*2000+u)*4;
      const byte=v=>Math.round(Math.max(0,Math.min(255,v)));
      data[index]=byte(ndvi*255);
      data[index+1]=byte((g*.8+r*.2)*.222);
      data[index+2]=type;
      // Bright reef flats can exceed the open-ocean signal tenfold. Roll
      // these highlights off gradually so the channels stay visible.
      const opticalDepth=g+b*.3-420+Math.max(0,g-nir-100)*.82;
      data[index+3]=byte(255*(1-Math.exp(-opticalDepth/825)));
    }
  }
  return data.toString("base64");
}
await renderLands(styles, async (page,projection)=>{
  await page.evaluate(prepareNatural,{...projection,grid:await satelliteGrid()});
});

function prepareNatural({grid,x0,y0,x1,y1,world}) {
  const {W,H,size,z,d,h,mid,broad,blur,clamp,blend,mix,paint,hash,noise}=window.terrain;
  const {min,max,exp,tanh,round,floor,sin,cos,PI,abs}=Math;
  const sat=Uint8Array.from(atob(grid),c=>c.charCodeAt(0));
  const field=()=>new Float32Array(size);
  const vegetation=field(),leaf=field(),reef=field(),cover=new Uint8Array(size);
  function sample(k,fx,fy) {
    return blend(blend(sat[k],sat[k+4],fx),blend(sat[k+8000],sat[k+8004],fx),fy)/255;
  }
  // Reproject Sentinel cells from geographical coordinates onto the atlas's
  // Web Mercator grid. Interpolate reflectance, but preserve discrete classes.
  for(let y=0;y<H;y++){
    const north=(y0+(y+.5)*(y1-y0)/H)/world;
    const lat=Math.atan(Math.sinh(PI*(1-2*north)))*180/PI;
    const v=(-13-lat)*1000-.5;
    for(let x=0;x<W;x++){
      const i=y*W+x;
      if(d[i]<-88) continue;
      const u=((x0+(x+.5)*(x1-x0)/W)*360/world-7)*1000-.5;
      const k=4*(floor(v)*2000+floor(u));
      const a=u-floor(u),b=v-floor(v);
      vegetation[i]=sample(k,a,b);
      leaf[i]=sample(k+1,a,b);
      cover[i]=sat[4*(round(v)*2000+round(u))+2];
      reef[i]=sample(k+3,a,b);
    }
  }
  const density=blur(vegetation,6), shade=blur(leaf,9), lagoon=blur(reef,3);

  // Work at three terrain frequencies. Relative ridge height highlights the
  // narrow radial spurs on Upolu; the horizon samples shelter by the wider
  // slopes running down Savaiʻi. No copied or repeated texture tiles.
  const ridge=field(),crag=field(),occlusion=field(),mottle=field(),crown=field();
  const fog=field(),stratus=field();
  const vectors=Array.from({length:8},(_,j)=>[cos(j*PI/4),sin(j*PI/4)]);
  const offsets=vectors.map(([dx,dy])=>[4,10,24,56].map(r=>[round(dx*r)+W*round(dy*r),r]));
  for(let i=0;i<size;i++) {
    if(d[i]<-88) continue;
    const x=i%W,y=floor(i/W);
    const s=noise(x,y,31,18), f=noise(x,y,9,38);
    mottle[i]=.68*s+.42*f+.23*noise(x,y,3,72);
    const xx=x+19*mottle[i]+23*noise(x,y,115,93),yy=y+15*s+9*f;
    stratus[i]=.56*noise(xx+yy*.42,yy-xx*.42,172,27)+.28*noise(xx,yy,68,66)+.12*s+.08*f;
    fog[i]=.62*noise(xx-yy*.6,yy+xx*.6,61,30)+.28*noise(xx,yy,18,37)+.1*f;
    if(d[i]<0)continue;
    crown[i]=noise(x,y,2.5,30)*.56+hash(x,y,22)*.44;
    ridge[i]=tanh((h[i]-mid[i])/19)*.59+tanh((mid[i]-broad[i])/42)*.41;
    crag[i]=tanh((z[i]-h[i])/5.2);
    let blocked=0;
    for (const rays of offsets) {
      let slope=0;
      for (const [j,r] of rays)slope=max(slope,(h[i+j]-h[i])/r);
      blocked+=tanh(slope*.134);
    }
    occlusion[i]=blocked/8;
  }
  const direction={
    rainforest:[-.56,-.83,13],reef:[.74,-.67,18],savanna:[.86,.51,8],
    ridges:[-.92,-.39,7],canopyview:[.64,-.77,15],mist:[-.31,-.95,10],
    shadow:[.2,-.98,8],sunrise:[.98,-.2,3.1],summits:[-.66,.75,9],twilight:[-.98,-.2,2.8],
  };
  function lighting(key) {
    const [dx,dy,angle]=direction[key];
    const steps=[4,9,17,29,45,70,105,155,227].map(r=>[round(dx*r)+W*round(dy*r),r]);
    const slope=(f,i,r)=>((f[i-r]-f[i+r])*dx+(f[i-r*W]-f[i+r*W])*dy)/(r*2);
    const sun=field(),shadow=field();
    for(let i=0;i<size;i++) {
      if(d[i]<0)continue;
      let horizon=0;
      for (const [offset,r] of steps) {
        if(i+offset>=size||i+offset<0||abs(i%W-(i+offset)%W)>r+1)continue;
        horizon=max(horizon,(h[i+offset]-h[i])/r);
      }
      shadow[i]=clamp(.48+(horizon-angle)/max(2,angle*.94));
      sun[i]=tanh(.105*slope(h,i,3)+.085*slope(mid,i,9)+.048*slope(broad,i,17));
    }
    return {sun,shadow};
  }
  let illum;
  const smooth=(low,high,v)=>{ const a=clamp((v-low)/(high-low));return a*a*(3-2*a); };
  const plus=(c,k)=>[c[0]+k,c[1]+k,c[2]+k];
  const through=(c,tint,t)=>[c[0]*(1+t*tint[0]),c[1]*(1+t*tint[1]),c[2]*(1+t*tint[2])];
  const earth=paint("202e26","304931","506d37","799345","a1aa59","d9c187");
  const rainforest=paint("102c26","1f482c","346531","4c8338","789e42","b1c05f");
  const crownLight=paint("0c3127","165133","28753c","499d3f","85b944","d5d965");
  const arid=paint("344128","56582b","8c7938","bd964c","d1ad63","f8dc97");
  const lichen=paint("1d342e","4a5743","716749","947648","b8925c","dec88d");
  const granite=paint("162b33","354445","545750","7d7363","a7977e","e4cea6");
  const rock=paint("222c34","41443c","6f654f","8d7957","c6a26b","f3d890");
  const wet=paint("08272c","103b35","19533b","327447","599644","a6b653");
  const detailScale={rainforest:.49,reef:.31,savanna:.46,ridges:.68,canopyview:.56,mist:.43,
    shadow:.52,sunrise:.65,summits:.57,twilight:.73};

  function vegetationColor(key,i,x,y) {
    const {sun,shadow}=illum;
    const s=sun[i],shadeFactor=shadow[i],r=ridge[i],a=occlusion[i],t=clamp(mid[i]/1550);
    const dist=d[i],patch=mottle[i],g=crown[i],fine=crag[i];
    const raw=vegetation[i],coverClass=cover[i];
    const upper=clamp((density[i]-.5)*2.66);
    const clear=clamp((.88-raw)*2.9);
    const grass=clamp((coverClass===30?.38:coverClass===20?.2:0)+.42*clear+.27*(1-upper));
    const crownCover=1-grass;
    const brightness=clamp(.54+(leaf[i]-.436)*1.17+(leaf[i]-shade[i])*.5);
    const diffuse=brightness*.44+grass*.16+.095*patch+.12*g;
    const shape=clamp(.49+detailScale[key]*(.44*s+.34*r+.14*fine+.26*(.28-a)-.39*shadeFactor));
    let c;
    const forestry=clamp(.09+diffuse+shape*.46);
    const base=clamp(1.24*shape-.14+diffuse*.35);
    switch(key){
      case "rainforest": {
        // Broadleaf forest reflectance with natural breaks in the canopy.
        c=mix(rainforest(forestry),earth(forestry+.02),grass);
        c=through(c,[.34,.23,.11],s*.6+r*.45-.7*a);
        c=mix(c,[18,46,43],shadeFactor*.57);
        c=plus(c,6*fine+4*g+5*patch);
        break;
      }
      case "reef": {
        c=mix(crownLight(.18+diffuse*.95+shape*.42),arid(brightness+.1),grass*.69);
        c=through(c,[.31,.21,.05],r+.37*s);
        c=mix(c,[53,110,64],.16*t);
        c=mix(c,[238,226,156],.44*exp(-dist/21));
        break;
      }
      case "savanna": {
        const exposure=clamp(.53+.27*patch+.53*r+.29*s-.57*a+grass*.55-.35*t);
        const drought=smooth(.05,.96,exposure);
        c=mix(rainforest(.1+diffuse*.67+shape*.51),arid(base*.82+patch*.09),drought);
        c=mix(c,[51,44,34],shadeFactor*.54);
        break;
      }
      case "ridges": {
        const altitude=clamp(t*.9+grass*.42+patch*.12+.25*r);
        const value=clamp(shape*.92+.12*diffuse);
        c=mix(rainforest(value+.055),lichen(value+.06),altitude);
        c=through(c,[.29,.15,.04],r*.69+fine*.46);
        c=mix(c,[22,40,46],clamp(.31*shadeFactor+.42*a));
        c=plus(c,6*g+5*patch);
        break;
      }
      case "canopyview": {
        // Clusters of crowns respond to highlights and cast small shadows.
        const glint=clamp((g+.35*patch+.29*s)*1.85);
        const dapples=clamp(.72+stratus[i]*.94+fog[i]*.29);
        c=mix(crownLight(.03+diffuse+shape*.49),earth(forestry),grass*.84);
        c=mix(c,[11,46,40],clamp(.62*(1-dapples)+.47*shadeFactor+.16*a));
        c=mix(c,[220,228,103],glint*crownCover*dapples*.47);
        break;
      }
      case "mist": {
        const bank=clamp(.13+.77*t+.53*stratus[i]+.42*fog[i]);
        const mist=smooth(.3,.89,bank);
        c=mix(wet(forestry),earth(forestry),grass);
        c=mix(c,[27,53,63],shadeFactor*.46);
        const haze=mix([128,166,186],[253,249,235],clamp(.43+.38*s+.26*r+.34*fog[i]));
        c=mix(c,haze,.08+.62*mist+.06*a);
        break;
      }
      case "shadow": {
        const opening=smooth(-.08,.39,stratus[i]+fog[i]*.18);
        const sheen=clamp(.63*s+.4*r+.25*fine+.22*g);
        c=wet(clamp(.11+diffuse*.6+shape*.51));
        c=mix(c,[15,35,54],.41*(1-opening)+.23*shadeFactor);
        c=through(c,[.96,.54,.18],opening*clamp(.54+.24*patch+.22*s));
        c=mix(c,[183,221,223],sheen*(.21+.19*opening));
        break;
      }
      case "sunrise": {
        const direct=(1-shadeFactor)*clamp(.62+.45*s+.21*r);
        c=mix(rainforest(forestry),earth(forestry),grass);
        c=mix(c,[40,35,54],.47*shadeFactor+.22*a);
        c=through(c,[.87,.29,-.04],direct);
        c=mix(c,[255,160,53],direct*.27);
        c=plus(c,7*g+8*r+8*patch);
        break;
      }
      case "summits": {
        const top=smooth(.2,.83,t+.12*r+.11*patch);
        const mountain=mix(rock(shape+.1*diffuse),granite(shape+.05),clamp(.24+.61*t-.36*patch));
        c=mix(earth(shape+.22*diffuse),mountain,top);
        c=mix(c,[41,58,65],clamp(.46*shadeFactor+.27*a));
        c=plus(c,10*r+8*fine+7*g);
        break;
      }
      case "twilight": {
        const light=(1-shadeFactor)*clamp(.48+.43*s+.24*r+.2*t);
        const dark=mix([19,34,62],[47,127,115],clamp(.16+.68*shape+.23*r+.31*diffuse-.35*a));
        const gold=mix([192,92,45],[255,197,104],clamp(.2+shape*.8+.1*patch));
        c=mix(dark,gold,.87*smooth(.21,1.1,light+.08*patch));
        c=mix(c,[141,84,166],.08+.1*t+.05*fog[i]);
        c=plus(c,11*g+12*fine+7*patch);
        break;
      }
    }
    // Retain the developed coastal strip and the real breaks in the forest.
    const town=clamp((.72-raw)*2.9+.24*(coverClass===50));
    const built=town*clamp((leaf[i]-.49)*2.55)*smooth(1,5,dist);
    const warm=key==="twilight"||key==="sunrise";
    c=mix(c,warm?[215,166,108]:[195,183,145],built*(warm?.52:.78));
    const sand=clamp(.23+.72*reef[i]+.18*patch-.18*a);
    const tide=exp(-dist/(1.45+2.1*sand));
    const beach=warm?[248,183,113]:[243,230,192];
    return mix(c,beach,tide*(.54+.52*sand));
  }

  const water=paint("0a5270","037e98","0ab4b5","46d6be","9fe8d2","fcf7cb");
  const duskWater=paint("173153","275472","487d96","659297","bfa698","ffdab9");
  const stormWater=paint("144150","245965","448889","679e9a","bfd0bb","f0f0dc");
  function shore(key,x,y,i) {
    const t=-d[i], fine=hash(x,y,90), patch=mottle[i];
    const broadReef=key==="reef";
    const evening=key==="twilight";
    const wet=key==="mist"||key==="shadow";
    const glisten=key==="sunrise"||evening;
    const shoal=clamp(.66*reef[i]+.34*lagoon[i]);
    const edge=clamp((reef[i]-lagoon[i])*2.25);
    const proximity=exp(-t/(8.6+4*patch));
    const ripples=clamp(.43+fine*.47+patch*.48+fog[i]*.37);
    const surf=exp(-((t-1.5-.61*patch)**2)/2.4)*(.46+.52*ripples);
    const foam=clamp((edge-.08)*1.76)*(.38+.61*ripples);
    const shelf=(broadReef?1.18:wet?.75:1)*shoal+proximity*.21;
    const tone=clamp(.09+.57*shelf+.15*ripples);
    const ramp=evening?duskWater:wet?stormWater:water;
    let c=ramp(tone);
    if(key==="sunrise")c=mix(c,[255,201,151],clamp(.12+.22*shelf));
    c=mix(c,glisten?[255,228,196]:[255,255,248],clamp(surf+foam));
    const alpha=clamp((.75*shelf+.38*proximity+foam*.47+surf*.42+patch*.02)*smooth(80,50,t));
    return [c,alpha];
  }
  const render=window.paint;
  window.paint=key=>{
    illum=lighting(key);
    const quality=key==="canopyview"?.77:key==="reef"?.82:.83;
    return render(key,quality);
  };
  window.naturalLand=(key,x,y,i)=>d[i]<0 ? shore(key,x,y,i)
    : [vegetationColor(key,i,x,y),1];
}
