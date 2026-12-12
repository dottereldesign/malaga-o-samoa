// Run with node scripts/studio-oceans.mjs [one or more keys].
// Bake periodic, deterministic textures offline. Playwright provides Canvas
// and the WebP encoder. The app only needs the resulting image files.
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";

const destination = new URL("../public/assets/map-studio/ocean/", import.meta.url);
const keys = ["sunwake","pearl","bloom","woodblock","chart","guava","glass","drift","cloud","stars",
  "light-sparkle","light-pools","light-fire","light-ink","light-gold","light-facets","light-stars"];
const requested = process.argv.slice(2);
await mkdir(new URL("thumbs/", destination), {recursive:true});
const browser = await chromium.launch();
try {
  const tab = await browser.newPage();
  for (const key of keys) {
    if (requested.length && !requested.includes(key)) continue;
    const {encoded, thumb} = await tab.evaluate(paint, key);
    const data = Buffer.from(encoded.split(",")[1], "base64");
    await writeFile(new URL(key + ".webp", destination), data);
    if (thumb) await writeFile(new URL("thumbs/" + key + ".webp", destination), Buffer.from(thumb.split(",")[1],"base64"));
    console.log(key, Math.round(data.length/1024), "KiB");
  }
} finally {
  await browser.close();
}

function paint(key) {
  const light = key.startsWith("light-");
  const size = light ? 768 : 1536;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const c = canvas.getContext("2d");
  const tau = 2*Math.PI;
  let state = 931597;
  const random = () => (state = (Math.imul(1664525, state)+1013904223)>>>0) / 4294967296;
  const table = Float32Array.from({length:65536}, () => random()*2-1);
  const wrap = v => v-Math.floor(v);
  const clamp = v => Math.min(Math.max(v,0),1);
  const cubic = v => v*v*(3-2*v);
  const ease = v => cubic(clamp(v));
  const mix = (a,b,t) => a+(b-a)*t;
  const curve = v => Math.exp(-v*v);
  const noise = (x,y,n,m=n,s=0) => {
    x = wrap(x)*n; y = wrap(y)*m;
    const a = x|0, b = y|0;
    const u = cubic(x-a), v = cubic(y-b);
    const d = a+1===n ? 0 : a+1, e = b+1===m ? 0 : b+1;
    const r = b*463+s*967, h = e*463+s*967;
    return mix(mix(table[(a+r)&65535],table[(d+r)&65535],u),
      mix(table[(a+h)&65535],table[(d+h)&65535],u),v);
  };
  // A periodic bend lets the wind turn across the sea while preserving
  // the phase of every swell at the tile boundaries.
  const chop = (x,y,n,m,slope,s=1) => noise(x, y+Math.sin(x*tau)*slope/(m*tau), n,m,s);
  const rgb = n => [n>>16,(n>>8)&255,n&255];
  function pixels(fn) {
    const frame = c.createImageData(size,size), data = frame.data;
    let i = 0;
    for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
      const [r,g,b,a=1] = fn(x/size,y/size);
      data[i++] = r; data[i++] = g; data[i++] = b; data[i++] = 255*a;
    }
    c.putImageData(frame,0,0);
  }
  function tint(a,b,t) {
    t = clamp(t);
    return [mix(a[0],b[0],t), mix(a[1],b[1],t), mix(a[2],b[2],t)];
  }
  function spot(x,y,rx,ry,color,alpha,angle=0) {
    c.save();
    c.translate(x,y);
    c.rotate(angle);
    c.scale(rx,ry);
    c.globalAlpha = alpha;
    c.fillStyle = color;
    c.beginPath(); c.arc(0,0,1,0,tau); c.fill();
    c.restore();
  }
  function tile(x,y,margin,fn) {
    for (let i=-1;i<=1;i++) for (let j=-1;j<=1;j++) {
      const tx=x+i*size, ty=y+j*size;
      if (tx >= -margin && tx<=size+margin && ty>=-margin && ty<=size+margin) fn(tx,ty);
    }
  }
  function glow(x,y,r,hex,alpha) {
    const bloom = c.createRadialGradient(x,y,0,x,y,r);
    bloom.addColorStop(0,hex);
    bloom.addColorStop(.25,hex+"7f");
    bloom.addColorStop(1,hex+"00");
    spot(x,y,r,r,bloom,alpha);
  }
  function spark(x,y,r,hex) {
    c.fillStyle = hex;
    c.beginPath();
    c.moveTo(x,y-r);
    for (const [dx,dy] of [[.8,0],[0,1],[-.8,0],[0,-1]]) c.quadraticCurveTo(x,y,x+r*dx,y+r*dy);
    c.fill();
  }
  // An air-water interface lit by three scales of wind waves. The upper
  // tail of the crest distribution reflects the sun, the rest reflects sky.
  function sunwake() {
    const deep=rgb(0x041c4b), aqua=rgb(0x038ac0), sky=rgb(0x74c6cf), sun=rgb(0xffe5bf);
    pixels((x,y)=>{
      const a = noise(x,y,5,5,7), b = noise(x,y,12,15,8), g = noise(x,y,22,32,2);
      const u=x+.014*a+.008*b;
      const v=y+.019*a+.004*b+.002*g+.0009*noise(x,y,68);
      const swell = chop(u,v,13,48,-10,4);
      const wave = chop(x,v,55,154,29,3);
      const ripple = chop(x,v,132,440,72,8);
      const cross = chop(x,y,260,710,-84,10);
      const coast = .5 + .28*Math.cos(tau*(x-.79)) + .23*Math.cos(tau*(y+.023));
      const light = .43 + .28*a + .18*b + .10*g + .14*swell + .10*wave;
      const sea = tint(deep,aqua,.53*light+.48*coast-.15);
      const reflection = .12*swell+.38*wave+.63*ripple+.43*cross;
      const path = curve(Math.sin(Math.PI*(x-.83+.12*Math.sin(tau*(y+.028))+.015*b))/.25);
      const flank = curve(Math.sin(Math.PI*(x-.09+.05*Math.sin(tau*y)+.018*b))/.17);
      const solar = clamp(path+.54*flank);
      const glint = ease((reflection-.24)/.68);
      const lit = tint(sea,sky,(.06+.08*solar)*(.5+reflection)+.17*glint*glint+.08*solar);
      return tint(lit,sun,solar*(.055+glint*glint*.91)+.004*random());
    });
  }
  // Crossed refractive lines over a softly graded sand bed.
  function caustic(x,y) {
    const v = y+.042*noise(x,y,10,11,2)+.009*noise(x,y,27,28,5);
    const u = x+.04*noise(x,y,11,10,6)+.006*noise(x,y,27,30,9);
    const d = Math.min(Math.abs(noise(u,v,14,15,10)),Math.abs(noise(u,v,22,19,4)));
    return .45*curve(d/.24)+.55*curve(d/.075);
  }
  function pearl() {
    const lagoon=rgb(0x20aeb8), sand=rgb(0xcdf3dc), milk=rgb(0xffffee);
    pixels((x,y)=>{
      const u=x+.04*noise(x,y,11), v=y+.032*noise(x,y,8,8,5);
      const fine = noise(x,y,80);
      const bed = .51+.36*noise(u,v,4)+.14*noise(u,v,12)+.08*noise(u,v,35)+.024*fine+.018*random();
      const shimmer=caustic(x,y);
      return tint(tint(lagoon,sand,bed),milk,shimmer*(.20+.16*bed+.07*fine)+.04*chop(x,v,60,320,58));
    });
  }
  function stream(x,y) {
    const warp = .09*noise(x,y,5,4,6)+.024*noise(x,y,10,11,4)+.003*noise(x,y,23);
    return Math.sin(tau*(3*x+2*y+warp*3+.38*noise(x+warp,y,6)));
  }
  function bloom() {
    const midnight=rgb(0x070e2d), blue=rgb(0x173171), foam=rgb(0x02deeb);
    pixels((x,y)=>{
      const d=stream(x,y);
      const patch=ease(.52+.55*noise(x,y,6)+.23*noise(x,y,21));
      const wave=chop(x,y+.004*noise(x,y,24),48,180,37,8);
      const hue=tint(midnight,blue,.27+.18*noise(x,y,9)+.16*wave+.19*d);
      return tint(hue,foam,(.15*curve(d/.7)+.20*curve(d/.21)+.33*curve((d+.024*wave)/.045))*patch);
    });
    for(let i=0;i<12000;i++) {
      const x=random(), y=random(), d=stream(x,y);
      if(random()>.068+.87*curve(d/.35)) continue;
      const r=.32+Math.pow(random(),4)*2;
      tile(x*size,y*size,r*5,(u,v)=>{
        if(r>1.3)glow(u,v,5*r,"#23deff",.65);
        spot(u,v,r,r*.81,"#8afff7",.22+r*.30);
      });
    }
  }
  // Scalloped overlapping wave fans traced with alternating woodcut strokes.
  function woodblock(){
    const w=size/12, h=size/22;
    const palette=["#173f6c","#1c4874","#224f7b","#15436c","#20517b","#1e466e"];
    c.fillStyle="#153861";c.fillRect(0,0,size,size);
    c.lineCap="round";
    for(let j=-2;j<=23;j++)for(let i=-1;i<=12;i++) {
      const x=(i+(j&1)*.5)*w, y=j*h;
      const value = (noise(i/12,j/22,7,12,2)+1)/2;
      c.fillStyle=palette[Math.floor(value*palette.length)];
      c.beginPath(); c.arc(x,y,w*.68,Math.PI,tau); c.lineTo(x,y+h*.6);c.fill();
      for(let k=0;k<7;k++){
        const r=w*(.68-.084*k);
        c.strokeStyle=k===0 ? "#bbdfed99":k%2===0 ? "#80cbe95e":"#b0d6e444";
        c.lineWidth=k===0 ? 2.3 : k%2===0 ? 2.6:1.2;
        c.beginPath(); c.arc(x,y,r,Math.PI+.12,tau-.12);c.stroke();
        if (k===1 && value>.58) {
          c.strokeStyle="#bde9f3ad";c.lineWidth=2;
          c.beginPath();c.arc(x,y,r,Math.PI*1.38,Math.PI*1.65);c.stroke();
        }
      }
    }
    for(let i=0;i<30000;i++)spot(random()*size,random()*size,.3+1.5*random(),.55,"#ffe9c9",.13*random());
  }
  function chart(){
    const blue=rgb(0xaacdcc), parchment=rgb(0xf3f2dd), dye=rgb(0x446e7b);
    function depth(x,y) {
      const u=x+.07*noise(x,y,4),v=y+.05*noise(x,y,6,6,17);
      return .48+.28*noise(u,v,5,6,1)+.13*noise(u,v,11,12,5)+.019*noise(x,y,22);
    }
    pixels((x,y)=>{
      const h = depth(x,y);
      const shade=.68+.2*h+.05*noise(x,y,14)+.04*noise(x,y,180)+.08*(random()-.5);
      const contour = h*18, d=Math.abs(contour-Math.round(contour));
      const major = Math.round(contour)%4===0;
      // Divide by the local gradient so lines hold an even ink weight.
      const width=18*Math.hypot(depth(x+1/size,y)-h,depth(x,y+1/size)-h);
      const line=curve(d/(Math.max(width,.0001)*(major?1.30:.84)));
      const gridStep=t=>Math.abs(t*12-Math.round(t*12))*size/12;
      const grid=curve(Math.min(gridStep(x),gridStep(y))/.84);
      return tint(tint(blue,parchment,shade-.17),dye,line*(major?.33:.23)+.34*grid);
    });
    c.strokeStyle="#3b687566"; c.lineWidth=1.2;
    for (let i=0;i<12;i++) for(let j=0;j<12;j++){
      const x=i*size/12, y=j*size/12;
      tile(x,y,10,(u,v)=>{
        c.beginPath();c.moveTo(u-6,v);c.lineTo(u+6,v);
        c.moveTo(u,v+6);c.lineTo(u,v-6);c.stroke();
      });
    }
    for(let i=0;i<4;i++) {
      const x=(i%2+.33)*size/2, y=(Math.floor(i/2)+.33)*size/2;
      c.strokeStyle="#9d674c59";
      for(let k=0;k<16;k++){
        const angle=k*tau/16;
        c.beginPath(); c.moveTo(x,y);c.lineTo(x+Math.cos(angle)*275,y+Math.sin(angle)*275);c.stroke();
      }
      c.beginPath();c.arc(x,y,47,0,tau);c.stroke();
      c.beginPath();c.arc(x,y,43,0,tau);c.stroke();
      c.fillStyle="#8c613f6b";
      for(let k=0;k<8;k++){
        c.save(); c.translate(x,y); c.rotate(k*tau/8);
        c.beginPath(); c.moveTo(0,0); c.lineTo(k%2?31:63,0); c.lineTo(6,7); c.fill(); c.restore();
      }
    }
  }
  function guava(){
    const plum=rgb(0x90528d), ruby=rgb(0xf98074), dawn=rgb(0xffd095), fire=rgb(0xfff9d5);
    pixels((x,y)=>{
      const a=noise(x,y,5,4,3), b=noise(x,y,14,11,7);
      const v=y+.013*a+.003*b;
      const wave=chop(x,v,14,115,4), pebble=chop(x,v,53,302,3,2);
      const rise=.57+.29*Math.cos(tau*(y+.13))+.19*a+.12*b+.085*wave;
      const sea=rise<.58?tint(plum,ruby,rise/.58):tint(ruby,dawn,(rise-.58)*2.2);
      const light=.25+.75*curve(Math.sin(Math.PI*(x+.025*b+.04))/.36);
      const glint=ease((.67*wave+.47*pebble-.23)/.28);
      return tint(sea,fire,(.05+.62*glint)*light+.026*random());
    });
  }
  // Facets share vertices, with the edge columns reusing their opposite
  // neighbour's jitter so the tessellation wraps with no hard edge.
  function glass(){
    const n=22, d=size/n;
    c.fillStyle="#09625b";c.fillRect(0,0,size,size);
    const point=(i,j)=>[d*(i+.37*noise(i/n,j/n,n,n,6)),d*(j+.38*noise(i/n,j/n,n,n,7))];
    const base=rgb(0x044557), edge=rgb(0x08bd9f);
    for(let j=-1;j<=n;j++)for(let i=-1;i<=n;i++){
      const a=point(i,j), b=point(i+1,j), e=point(i+1,j+1), f=point(i,j+1);
      const triangles=noise(i/n,j/n,n,n,10)>0?[[a,b,e],[a,e,f]]:[[a,b,f],[e,f,b]];
      for(const [k,tri] of triangles.entries()) {
        const shade=.41+.23*noise(i/n,j/n,4)+.22*noise(i/n,j/n,9)+.21*noise(i/n,j/n,n,n,5*k+1);
        const gradient=c.createLinearGradient(...tri[0],...tri[1]);
        function swatch(t){return "rgb("+tint(base,edge,t).map(Math.round).join(",")+")";}
        gradient.addColorStop(0,swatch(shade));
        gradient.addColorStop(1,swatch(shade+.13));
        c.fillStyle=c.strokeStyle=gradient;c.lineWidth=1.2;
        c.beginPath();c.moveTo(...tri[0]); c.lineTo(...tri[1]); c.lineTo(...tri[2]);c.closePath();c.stroke();c.fill();
        c.lineWidth=1;c.strokeStyle="#b3ffe236";
        c.beginPath();c.moveTo(...tri[1]);c.lineTo(...tri[2]);c.stroke();
      }
    }
  }
  function drift() {
    const depth=rgb(0x082f3d), cyan=rgb(0x287b77), line=rgb(0xb0dfc5);
    pixels((x,y)=>{
      const u=x+.072*noise(x,y,5,4,9)+.021*noise(x,y,8,10,7);
      const v=y+.092*noise(x,y,4,5,2)+.013*noise(x,y,12,8,8);
      const z=(u+v)*2+.31*Math.sin(tau*(u-2*v));
      const ribbons=.5+.5*Math.cos(tau*z);
      const sea=tint(depth,cyan,.22+.63*ribbons+.21*noise(u,v,6,5));
      const hair=curve(Math.sin(tau*10*z)/.32);
      const trace=curve(Math.sin(Math.PI*(z*2+.25))/.07);
      const weave=.38*ease(.42+.65*noise(u,v,9,9,5));
      return tint(sea,line,hair*weave+.4*trace+.017*random());
    });
  }
  function cloud() {
    const deep=rgb(0x06488c), sky=rgb(0x51cbd8), shade=rgb(0x608caf), diffuse=rgb(0xfffdf5);
    function density(x,y){
      let z = noise(x,y,6,7,3);
      z += .51*noise(x,y,15,20,1)+.24*noise(x,y,30,44,4)+.14*noise(x,y,65,80,5);
      z += .082*noise(x,y,140,160,10)+.04*noise(x,y,284,360,20);
      return z;
    }
    pixels((x,y)=>{
      // Keep a patch of clear water behind the gazetteer names.
      x-=.08; y+=.09;
      const cloud = density(x,y), highlight=density(x+.009,y-.016), shadow=density(x+.044,y-.049);
      const wave=.54+.27*noise(x,y,6,5,3)+.14*noise(x,y,12,15,7)+.05*chop(x,y,70,280,12);
      const sea=tint(deep,sky,wave-.36*ease((shadow-.33)*2));
      const sun=ease(.66+.66*(cloud-highlight)+.24*(cloud-.5));
      return tint(sea,tint(shade,diffuse,sun),ease((cloud-.38)*1.8));
    });
  }
  function stars() {
    const night=rgb(0x151a33), lilac=rgb(0x563e70);
    pixels((x,y)=>{
      const reach=curve(Math.sin(Math.PI*(x+y+.09*noise(x,y,6)))/.47);
      const d=.13+.13*noise(x,y,8)+.048*noise(x,y,50)+.09*random();
      return tint(night,lilac,d+reach*(.28+.22*noise(x,y,16)));
    });
    for(let i=0;i<3300;i++){
      const r=.29+1.24*random()**4;
      spot(random()*size,random()*size,r,r,"#fff0cf",.12+.55*random());
    }
    for(let i=0;i<20;i++) {
      const chain=[[random()*size,random()*size]];
      let angle=random()*tau;
      for(let j=0;j<5;j++) {
        const [x,y]=chain.at(-1);
        angle += random()*2.8-1.4;
        const r=26+60*random();
        chain.push([x+r*Math.cos(angle),y+r*Math.sin(angle)]);
      }
      c.lineWidth=1.2;
      c.strokeStyle="#eebd805c";
      for(let j=0;j<chain.length;j++) {
        const [x,y]=chain[j];
        const r=j%3===0?6+random()*7:2.5;
        tile(wrap(x/size)*size,wrap(y/size)*size,100,(u,v)=>{
          if(j>0){
            c.beginPath();c.moveTo(u,v);c.lineTo(u+chain[j-1][0]-x,v+chain[j-1][1]-y);c.stroke();
          }
          glow(u,v,2.3*r,"#ffbd6e",.41);
          if(r>3)spark(u,v,r,"#ffe0a3");
          else spot(u,v,r,r,"#ffe5c4",.78);
        });
      }
    }
  }
  function detail(){
    if(key==="light-sparkle" || key==="light-gold"){
      const gold=key==="light-gold";
      const color=rgb(gold?0xfff4c4:0xfff7da);
      pixels((x,y)=>{
        const v=y+.012*noise(x,y,6,8,7)+.006*noise(x,y,24,24,3);
        const wave=chop(x,v,38,165,gold?2:32)+.61*chop(x,y,113,315,-12,4);
        const glint=ease((wave-.74)/.61);
        return [...color,glint*glint*ease(.56+.65*noise(x,y,7,7,4))];
      });
      return;
    }
    if(key==="light-pools"){
      pixels((x,y)=>[240,255,244,caustic(x,y)*ease(.45+noise(x,y,6,5,6))]);
      return;
    }
    if(key==="light-facets"){
      for(let i=0;i<78;i++){
        const r=2+random()*14, a=.08+.63*random();
        tile(random()*size,random()*size,r,(x,y)=>{
          c.save(); c.translate(x,y);c.rotate(i*.72);
          c.fillStyle="rgba(197,255,255,"+a+")";
          c.beginPath();c.moveTo(0,0);c.lineTo(r,0);c.lineTo(-.4*r,.92*r);c.fill();
          c.restore();
        });
      }
      return;
    }
    if(key==="light-ink"){
      for(let i=0;i<140;i++){
        const w=3+random()*19;
        c.strokeStyle="rgba(224,243,224,"+(.16+.6*random())+")";
        c.lineWidth=.8+1.6*random();c.lineCap="round";
        tile(random()*size,random()*size,w+2,(x,y)=>{
          c.beginPath();c.moveTo(x-w,y);c.quadraticCurveTo(x,y-4,x+w,y-1);c.stroke();
        });
      }
      return;
    }
    const fire=key==="light-fire";
    for(let i=0;i<(fire?1100:350);i++) {
      const r=1+random()**5*(fire?1.5:3);
      const x=random()*size, y=random()*size;
      if(fire && random()>.22+.72*noise(x/size,y/size,8,7,5))continue;
      tile(x,y,24,(u,v)=>{
        if(r>1.65)glow(u,v,r*5,fire?"#0ce7ff":"#ffc26b",.6);
        if(!fire && r>3)spark(u,v,r*1.75,"#fff2d6");
        else spot(u,v,r,r,fire?"#70fff0":"#ffe4b0",.33+r*.14);
      });
    }
  }
  if(light)detail();
  else ({sunwake,pearl,bloom,woodblock,chart,guava,glass,drift,cloud,stars})[key]();
  const encoded = canvas.toDataURL("image/webp",key==="woodblock"?.83:.90);
  if(light)return {encoded};
  // Preview the same portion of the ocean seen in the initial Upolu view.
  const preview=document.createElement("canvas");
  preview.width=preview.height=256;
  const ctx=preview.getContext("2d");
  ctx.imageSmoothingQuality="high";
  for(const x of [-480,160])for(const y of [-512,128])ctx.drawImage(canvas,x,y,640,640);
  return {encoded,thumb:preview.toDataURL("image/webp",.85)};
}
