// Bake the second set of ocean paintings with node scripts/studio-natural-oceans.mjs.
// Optional arguments restrict rendering to a few keys, e.g. pacific reef.
// All computation here happens at authoring time, never on a traveller's phone.
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";

const target = new URL("../public/assets/map-studio/ocean/", import.meta.url);
const keys = ["pacific","lagoon","reef","trades","azure","mist","emerald","copper","twilight","midnight","light-spindrift"];
const offshoreOnly = process.argv.includes("--offshore");
const requested = process.argv.slice(2).filter(arg => arg !== "--offshore");
await mkdir(new URL("thumbs/",target), {recursive:true});
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  for (const key of keys) {
    if (requested.length && !requested.includes(key)) continue;
    for (const offshore of [false,true]) {
      if ((!offshore && offshoreOnly) || (offshore && key === "light-spindrift")) continue;
      const name = (offshore ? "offshore-" : "") + key;
      const {image, thumbnail} = await page.evaluate(render, {key, offshore, seed:158631 + 293131*keys.indexOf(key)});
      const bytes = Buffer.from(image.split(",")[1],"base64");
      await writeFile(new URL(name+".webp",target),bytes);
      if (thumbnail) {
        const thumb = Buffer.from(thumbnail.split(",")[1],"base64");
        await writeFile(new URL("thumbs/"+key+".webp",target),thumb);
      }
      console.log(name, Math.round(bytes.length / 1024), "KiB");
    }
  }
} finally { await browser.close(); }

function render({key,seed,offshore}) {
  // Dark water, transmitted light, sky reflection, sun, wind heading, wave scale,
  // roughness and the horizontal position, slope and spread of the light path.
  const settings = {
    pacific:  [0x021640,0x016995,0x74bed5,0xffe5bb, 15,1.05,.74,.86,-.46,.115],
    lagoon:   [0x008fa8,0x78eacb,0xc4ffed,0xfffdda,-23, .73,.32,.23, .26,.280],
    reef:     [0x002b5b,0x009fc2,0x7ee4da,0xfffbe4, 33,1.01,.54,.12, .16,.210],
    trades:   [0x022745,0x0c7486,0x75c7ca,0xe2f5e9,-32, .62,.88,.33, .47,.150],
    azure:    [0x064d98,0x02c5dd,0x6edfff,0xe2ffff, -7,1.32,.55,.19, .24,.140],
    mist:     [0x4c7792,0x95bac9,0xdde8e2,0xfff6d8,  5, .68,.51,.54, .17,.085],
    emerald:  [0x112e3e,0x0d756d,0x76a8a1,0xdfeee5,-12,1.07,.94,.88,-.28,.210],
    copper:   [0x131e34,0x4f4851,0xd17950,0xffdc88,-11, .91,.81,.71, .16,.115],
    twilight: [0x202755,0x716498,0xff93a5,0xffd7c1, 10, .52,.80,.20, .46,.230],
    midnight: [0x020d23,0x0a355e,0x416da3,0xdef4ff, 21,1.23,.70,.31, .24,.076],
    "light-spindrift": [0,0,0,0,4,1,.5,0,0,0],
  };
  const [deep,transmit,sky,sun,wind,scale,rough,cx,dx,span] = settings[key];
  const detail = key==="light-spindrift";
  const width=detail ? 704 : offshore ? 960 : 1152, height=width*1.5;
  const canvas=document.createElement("canvas");
  canvas.width=width;
  canvas.height=height;
  const ctx=canvas.getContext("2d");
  const frame=ctx.createImageData(width,height);
  const pixels=frame.data;
  const random=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  const clamp=v=>Math.max(0,Math.min(1,v));
  const blend=(a,b,f)=>a+(b-a)*f;
  const step=v=>{v=clamp(v);return v*v*(3-2*v);};
  const bell=t=>Math.exp(-t*t);
  const angle=wind*Math.PI/180;
  const sin=Math.sin(angle), cos=Math.cos(angle);

  // Radial kernels on a triangular lattice. Independent seeded gradient
  // vectors repel the square-grid artefacts of interpolated random pixels.
  const gx=new Float32Array(65536), gy=new Float32Array(65536);
  for(let i=0;i<gx.length;i++) {
    const theta=2*Math.PI*random();
    gx[i]=Math.cos(theta);gy[i]=Math.sin(theta);
  }
  function lobe(u,v,h) {
    const r=.5-u*u-v*v;
    if(r<=0)return 0;
    const a=r*r;
    return a*a*(gx[h&65535]*u+gy[h&65535]*v);
  }
  function noise(x,y) {
    const p=(x+y)*.36602540378444;
    const i=Math.floor(x+p), j=Math.floor(y+p);
    const q=(i+j)*.21132486540519;
    const u=x-i+q,v=y-j+q;
    const a=u>v?1:0,b=1-a;
    const h=i+463*j;
    return 90*(lobe(u,v,h) +
      lobe(u-a+.21132486540519,v-b+.21132486540519,h+a+b*463) +
      lobe(u-.57735026918963,v-.57735026918963,h+464));
  }

  // Project a sloping surface onto the sand below it. Where the refracted
  // rays converge the sand receives narrow, intense seams of sunlight.
  function caustics() {
    const map = new Float32Array(width*height);
    for(let j=-12;j<height+12;j+=.5) for(let i=-12;i<width+12;i+=.5) {
      const x=i+5.4*noise(i*.013,j*.015)+2.2*noise(i*.038,j*.031);
      const y=j+6.1*noise(i*.014+31,j*.021)+1.9*noise(i*.032+84,j*.049);
      if(x<0||x>=width-1||y<0||y>=height-1)continue;
      const u=x|0, v=y|0, fx=x-u, fy=y-v, k=u+v*width;
      map[k]+=(1-fx)*(1-fy)*.25; map[k+1]+=fx*(1-fy)*.25;
      map[k+width]+=(1-fx)*fy*.25; map[k+width+1]+=fx*fy*.25;
    }
    return map;
  }
  const lagoon = key==="lagoon" ? caustics() : undefined;
  let r,g,b;
  function water(a,b2,t) {
    t=clamp(t);
    r=blend(a>>16,b2>>16,t);
    g=blend((a>>8)&255,(b2>>8)&255,t);
    b=blend(a&255,b2&255,t);
  }
  function tint(rgb,t) {
    t=clamp(t);
    r=blend(r,rgb>>16,t);
    g=blend(g,(rgb>>8)&255,t);
    b=blend(b,rgb&255,t);
  }
  function paint(x,y,index) {
    // A different state of the sea in every frame. Coordinates never wrap.
    const s=x*cos+y*sin;
    const t=y*cos-x*sin;
    const a=noise(x*2.3,y*2.3);
    const b1=noise(x*6.2+72,y*6.2);
    const c=noise(x*16,y*16+93);
    const gust=noise(s*3.8,t*12);
    const weather=.5+.34*a+.18*b1+.11*c;
    const strength=clamp(.56+.35*gust+.18*b1+.1*c);
    const along=(s+.017*a+.005*b1)*scale;
    const across=(t+.013*a+.004*b1+.0013*c+.00045*noise(x*45,y*45))*scale;
    // Wind turns across the swell. The shortest waves cross the main train
    // and break up long ridges into isolated specular facets.
    const swell=noise(along*9,across*37);
    const sea=noise(along*21+43,across*84);
    const chop=noise(along*43,across*173);
    const ripple=noise(along*102+145,across*332);
    const cross=noise((along+across*.47)*239,(across-along*.18)*593);
    const spray=noise(x*480,y*615);
    const crest=.38*swell+.38*sea+.35*chop+.24*ripple;
    const face=.27*sea+.44*chop+.62*ripple+.55*cross+.28*spray;
    const glitter=step((face-.27)/.69);
    const sparkle=glitter*glitter;
    if(detail){
      pixels[index]=243;pixels[index+1]=252;pixels[index+2]=255;
      pixels[index+3]=32*Math.round(8*step((face-.78)/.42)*step(.39+.55*gust+.25*c));
      return;
    }
    const distance=(x-cx-dx*(y-.61)+.046*gust+.016*c)/(span*(.84+.18*y+.17*b1));
    const path=bell(distance);
    const glow=bell(distance*.46);
    const cloud=clamp(.70+.24*a+.21*gust+.13*c);
    const glitterBand=cloud*(.55+.45*strength);
    const whitecap=step((crest+.14*cross+.22*spray-.47)/.36);
    const base=.4+.23*weather+.15*gust+(.24*crest+.12*face)*rough;
    const gloss=.075+.13*face+.08*swell+.13*chop;
    const shaft=.09*glow+.16*path;
    const line=.13*glitter+.87*sparkle;
    switch(key) {
      case "pacific": {
        const horizon=.57+.32*Math.cos(3.2*x+2.4*y-2.9);
        water(deep, transmit, .58*base+.46*horizon-.06);
        tint(sky, (.29+.68*strength)*(gloss*.41+.084*glitter)+shaft*.52);
        tint(sun, glitterBand*(.038*whitecap+.019*sparkle+.25*glow*line+path*(.082+1.45*line)));
        break;
      }
      case "lagoon": {
        const sand=noise(x*10+.26*c,y*14+.38*a);
        const bottom=clamp(.38+.27*weather+.12*b1+.073*sand+.038*spray);
        water(deep, transmit, bottom+.04*crest);
        tint(0xf2f6d6, step((bottom-.46)*1.34)*(.37+.13*noise(x*4,y*2)));
        const light=Math.log(.40+lagoon[index/4]);
        tint(0x028797, -.11*light);
        tint(0xf7ffed, (.084+.15*bottom)*light);
        tint(sky,gloss*.38+path*.02);
        tint(sun, line*(.38+.65*path)*(.25+.80*glitterBand));
        break;
      }
      case "reef": {
        const fine=noise(x*49+.87*a,y*52+.62*b1);
        const reefBand=.58*Math.sin(4.3*x+2.5*y+.25)+.22*Math.sin(5.3*y-6.1*x);
        // The coastal shelf gives way to deeper water away from the islands.
        const openSea=offshore ? step((Math.hypot(x-.5,y-.75)-.85)/.52) : 0;
        const shelf=blend(reefBand,-.56,openSea)+.26*a+.087*b1+.048*c+.035*fine+.015*spray;
        const shallows=step((shelf+.13)*2.1);
        water(deep,transmit,.17+.58*shallows+.24*base+.12*a);
        tint(0x49e5ce,.75*step((shelf-.14)*2.44));
        tint(0xcbeeda,.7*step((shelf-.49)*3.3));
        const coral=step((b1*.31+fine*.58+spray*.21+.23*c+.1)*2);
        tint(0x076a73,coral*step((shelf-.02)*3.5)*.42);
        tint(0xbdf5ec,bell((shelf-.12)/.026)*(.23+.21*fine+.09*spray));
        tint(sky,.34*gloss);
        tint(sun,glitterBand*line*(.065+.49*path));
        break;
      }
      case "trades": {
        const train=noise(along*10,across*71+1.4*gust);
        water(deep, transmit, .91*base+.17*train+.072*chop);
        tint(sky,gloss*.51+.05*glitter+.12*glow);
        const foam=step((.41*train+.46*crest+.19*spray+.21*cross+.16*gust-.46)/.26);
        tint(sun,glitterBand*(.26*whitecap+.54*foam+(.12+.54*path)*line));
        break;
      }
      case "azure": {
        const haze=.39+.23*noise(x*3.2,y*1.8)+.20*noise(s,t*4.2)+.13*b1;
        const calm=step((gust+.8)*.74);
        water(deep,transmit,.57*haze+.38*base+.12*Math.sin(6.9*y+.45*a)+.14);
        tint(sky, .42*gloss*calm+.045*c+.084*path+.094*face*calm);
        tint(sun,glitterBand*line*(.11+path*.94)*calm);
        break;
      }
      case "mist": {
        water(deep,transmit,base+.18-.18*y+.16*glow);
        tint(sky, .32+.16*gust+.47*gloss+.34*glow+.10*swell);
        tint(sun, .13*glow+path*(.27+.37*crest+1.19*line)+glitterBand*.18*line);
        break;
      }
      case "emerald": {
        const lane=noise(along*1.7,across*13+.72*a);
        const shadow=step((.58*gust+.31*a+.21*b1+.12*c+.36)*1.4);
        water(deep, transmit, .38*base+.37*shadow+.22*lane+.086*crest);
        tint(0x7abaa5, .21*step((lane-.22)*1.5)*shadow);
        tint(sky, gloss*.63+glow*.08);
        const breaker=noise(along*11,across*62+.36*gust);
        const spindrift=step((.50*breaker+.35*crest+.24*spray+.15*cross+.25*lane-.55)/.25);
        tint(sun,glitterBand*(whitecap*.25+line*(.13+path*.72))*(.22+.78*shadow)+
          spindrift*(.30+.16*shadow)*step(.67+.33*gust+.19*lane));
        break;
      }
      case "copper": {
        const lowSun=step(.88-.68*y+.11*a);
        water(deep, transmit, .65*base+.49*lowSun);
        tint(sky,lowSun*(.24+.34*gloss+.12*swell)+.29*glow+.28*path+.19*gloss);
        tint(0xff9e4a, glow*(.15+.28*glitter+.21*crest)+.41*path);
        tint(sun, line*(.08+.36*glow)+path*(.08+.23*face+1.57*line));
        break;
      }
      case "twilight": {
        const ribbon=step(.48+.34*noise(along*2,across*9)+.31*noise(along*2,across*18)+.2*b1);
        const haze=step(.88-.59*y+.22*a);
        water(deep,transmit,.6*base+.48*haze+.17*glow);
        tint(sky,(.13+.41*ribbon+.23*crest+.13*face)*haze+.14*path+.055*gloss);
        tint(sun,haze*glow*(.08+.13*glitter+.22*crest+.10*ripple)+glitterBand*line*(.18+.8*path));
        break;
      }
      case "midnight": {
        water(deep,transmit,.65*base+.1*glow);
        tint(sky, .46*gloss+glow*(.14+.17*face)+.41*path);
        tint(0x20b6db, .28*whitecap*step(.6*a-.12+.7*gust));
        tint(sun,glitterBand*(.031*sparkle+glow*.22*line+path*(.064+.093*face+1.71*line)));
        break;
      }
    }
    const grain=(random()-.5)*3;
    pixels[index]=r+grain;
    pixels[index+1]=g+grain;
    pixels[index+2]=b+grain;
    pixels[index+3]=255;
  }
  // Continue the same wave field five times farther at lower resolution.
  // A soft opening in the middle reveals the sharp near-shore image.
  for(let j=0,k=0;j<height;j++)for(let i=0;i<width;i++,k+=4) {
    if (!offshore) { paint(i/width,j/width,k); continue; }
    const x=((i+.5)/width-.5)*5+.5, y=((j+.5)/width-.75)*5+.75;
    const edge=((2*x-1)**4+((y-.75)/.75)**4)**.25;
    if (edge < .6) continue;
    // Resolve fine crests into distant light instead of isolated bright
    // pixels. Only the offline generator pays for the extra samples.
    let red=0,green=0,blue=0;
    for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
      paint(x+u*5/(3*width),y+v*5/(3*width),k);
      red+=pixels[k];green+=pixels[k+1];blue+=pixels[k+2];
    }
    pixels[k]=red/9;pixels[k+1]=green/9;pixels[k+2]=blue/9;
    pixels[k+3]=Math.round(255*step((edge-.6)/.38));
  }
  ctx.putImageData(frame,0,0);
  if(offshore)return {image:canvas.toDataURL("image/webp",.68)};
  // Let highly textured wind fields spend more of the byte budget on
  // directional wave shapes than on individual grains.
  let image=canvas.toDataURL("image/webp",.77);
  if(image.length>546000)image=canvas.toDataURL("image/webp",.65);
  if(image.length>546000)image=canvas.toDataURL("image/webp",.53);
  if(detail)return {image};
  const preview=document.createElement("canvas");
  preview.width=preview.height=256;
  const c=preview.getContext("2d");
  c.imageSmoothingQuality="high";
  c.drawImage(canvas,0,(height-width)/2,width,width,0,0,256,256);
  return {image,thumbnail:preview.toDataURL("image/webp",.85)};
}
