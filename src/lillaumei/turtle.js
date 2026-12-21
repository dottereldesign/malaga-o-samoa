import {icons, sparkle} from "./pixels.js";

export function drawEgg(p,x,y,frame,crack=0) {
  const {oval,rect,line}=p;
  oval(9,x,y+2,25,4);
  oval(10,x,y,17,3);
  for(const dir of [-1,1]) {
    for(let i=0;i<3;i++) {
      const u=x+dir*(19+i*4), v=y-5+(i%2)*3;
      p.polygon(11,[x+dir*11,y,u-dir*2,v-6,u,v-5,u,v,x+dir*19,y+1]);
      line(12,x+dir*16,y-1,u,v-4);
    }
  }
  const tilt=crack?Math.round(Math.sin(crack*1.4)*2):[0,1,2,1,0,-1,0][frame%46]||0;
  for (const [r,v] of [[18,0],[16,1]]) {
    // Egg outline is narrower at the top.
    for(let i=-22+v*2; i<=20-2*v; i++) {
      const d=(i+1)/(21.55-v*2);
      const w=Math.round(r*Math.sqrt(1-d*d)*(1+.12*d));
      const offset=Math.round(tilt*(1-d)*.5);
      rect(v?8:0,x-w+offset,y-20+i,w*2+1);
      if(v && i<13) rect(6,x-w+offset,y-20+i,Math.max(1,2*w-1-Math.floor((i+18)/6)));
    }
  }
  oval(7,x-6+tilt,y-33,3,2);
  oval(7,x-10+tilt,y-28,1,2);
  for (const [u,v,r] of [[5,-34,3],[-9,-18,4],[10,-12,3],[1,-8,2],[-3,-25,2],[10,-24,1]]) {
    oval(2,x+u+tilt,y+v,r,r);
    if(r>1) oval(3,x+u+tilt,y+v-1,r-1,r-1);
  }
  if (crack>0) {
    const path=[[-15,-19],[-10,-24],[-6,-18],[0,-24],[6,-17],[11,-24],[17,-20]];
    for(let i=1;i<=Math.min(6,crack);i++){
      const [a,b]=path[i-1], [c,d]=path[i];
      line(0,x+a+tilt,y+b,x+c+tilt,y+d);
    }
  }
  for(const [i,j] of [[-21,-26],[23,-16],[15,-43]]) {
    const phase=(frame+Math.abs(i)*3)%30;
    if(phase<19) sparkle(p,x+i,y+j,7,phase>6&&phase<13?3:1);
  }
}

const colors = {
  "":[11,12,13], bloom:[10,14,8], sun:[10,9,15], moon:[1,2,5],
};
function shell(p,x,y,r,h,form,elder) {
  const [shade,mid,light]=colors[form];
  const {oval,rect,line}=p;
  p.ctx.save();
  p.ctx.beginPath();
  p.ctx.rect(x-r-2,y-h-1,r*2+5,h+6);
  p.ctx.clip();
  oval(0,x,y,r,h);
  oval(shade,x,y,r-2,h-2);
  oval(mid,x-1,y-2,r-3,h-4);
  oval(light,x-3,y-4,r-6,h-7);
  // Five scutes. The outlines follow the dome as it grows.
  const cx=x-3,cy=y-Math.floor(h*.48);
  const w=Math.round(r*.43), v=Math.round(h*.34);
  const points=[[-w,0],[-3,-v],[3,-v],[w,0],[w-3,v+1],[-w+3,v+1],[-w,0]];
  p.polygon(mid,points.flatMap(([a,b])=>[cx+a,cy+b]));
  for(let i=0;i<points.length-1;i++){
    const [a,b]=points[i], [c,d]=points[i+1];
    line(shade,cx+a,cy+b,cx+c,cy+d);
    if(i===2||i===0) line(6,cx+a,cy+b+1,cx+c,cy+d+1);
  }
  line(shade,cx-w,cy,x-r+3,y-2); line(shade,cx+w,cy,x+r-2,y-3);
  line(shade,cx-w+3,cy+v+1,cx-w,y+4); line(shade,cx+w-3,cy+v+1,cx+w,y+4);
  if(form==="bloom") p.stamp(icons.flower,cx-4,cy-3);
  if(form==="sun") {sparkle(p,cx,cy,15,4);oval(15,cx,cy,2);rect(7,cx-1,cy-1,2);}
  if(form==="moon") {oval(6,cx,cy,4);oval(mid,cx+2,cy-2,3);sparkle(p,cx+4,cy-1,7,1);}
  if(elder) for(const dir of [-1,1]) sparkle(p,x+dir*(r-7),y-4,6,2);
  p.ctx.restore();
  // Raised shell rim, with a light-catching lip.
  oval(0,x,y+3,r+1,5);oval(shade,x,y+3,r-1,3);
  oval(light,x-1,y+2,r-2,2);rect(6,x-r+6,y+1,r,1);
  for(let i=x-r+5;i<x+r-3;i+=7) rect(shade,i,y+3,2,2);
}
// Long, gold-rimmed fins and a row of pearl-like scutes distinguish the
// guardian even when motion is disabled or the turtle is asleep.
function guardianFins(p,x,y,form,frame) {
  const lift=Math.round(1.5*Math.sin(frame/5));
  const [dark,mid,light]=colors[form];
  for (let i=0;i<3;i++) {
    const u=x-21+i*6,v=y-5-i*6;
    const tip=u-16+i*3, end=v-11-i*2-lift;
    p.polygon(0,[u+6,v+5,u-4,v+6,tip+2,end+9,tip,end,tip+7,end+2,u+7,v-3]);
    p.polygon(8,[u+4,v+3,u-3,v+4,tip+4,end+8,tip+2,end+2,tip+6,end+4,u+6,v-2]);
    p.polygon(mid,[u+4,v+4,tip+6,end+9,tip+4,end+4,tip+7,end+5,u+4,v-2]);
    p.line(light,tip+5,end+6,u+1,v+1);
    p.rect(dark,u-3,v,2,2);
  }
}
function flipper(p,x,y,dir,raised) {
  const pts=coords=>coords.map((n,i)=>i%2 ? y+n : x+n*dir);
  p.polygon(0,pts([-4,-2,1,-5,7,-3,14,3-raised,15,8-raised,10,10-raised,3,8,-3,4]));
  p.polygon(12,pts([-2,-2,1,-3,5,-2,12,4-raised,13,7-raised,10,8-raised,4,6,-2,3]));
  p.line(13,x+2*dir,y-2,x+11*dir,y+4-raised);
  p.rect(11,x+6*dir,y+3-raised,2,2);
}
function face(p,x,y,r,pet,frame,happy,eating) {
  const {oval,rect,line}=p;
  const tired=pet.rest>0 || pet.energy<30;
  const wantsCare=!tired && (pet.food<40 || pet.joy<40 || pet.shell<35);
  oval(0,x,y,r+1,r);
  oval(12,x,y,r-1,r-2);
  oval(13,x+1,y-2,r-3,r-4);
  rect(6,x-2,y-r+3,4);rect(6,x-4,y-r+4,2);
  oval(6,x+2,y+5,r-4,r-7);
  oval(12,x+1,y+1,r-2,Math.max(4,r-7));
  for(const [u,v] of [[-7,-6],[-4,-8],[-8,-3]]) rect(11,x+u,y+v,2,2);
  for(const side of [-1,1]) {
    const u=x+2+side*(r-7), v=y-1;
    oval(14,u+side,v+4,2,1);
    if (tired || frame%49<2 || happy) {
      const dy=happy ? -2 : 1;
      line(0,u-2,v,u,v+dy);line(0,u,v+dy,u+2,v);
    } else {
      oval(0,u,v,3,4);rect(7,u-1,v-3,2,2);rect(4,u+1,v+1);rect(1,u,v+2,2);
    }
  }
  if(eating || happy) {
    oval(0,x+2,y+4,3,2);rect(14,x+1,y+5,3);
  } else if(wantsCare) {
    if (pet.food<14) oval(0,x+2,y+4,2,2);
    else { rect(0,x,y+3,5);rect(0,x-1,y+4);rect(0,x+5,y+4); }
  } else {
    rect(0,x,y+4,5);rect(0,x-1,y+3);rect(0,x+5,y+3);
  }
  if(pet.stage>=2) {
    const a=x-8,b=y-r+1;
    if (pet.form==="sun") {
      p.polygon(0,[a-3,b,a-4,b-8,a,b-5,a+3,b-11,a+6,b-5,a+11,b-8,a+8,b+1]);
      p.polygon(15,[a-2,b-1,a-3,b-6,a,b-3,a+3,b-8,a+6,b-3,a+9,b-6,a+7,b]);
      rect(14,a+2,b-3,3,2);
    } else if(pet.form==="moon") {
      oval(1,a+1,b,5);sparkle(p,a+1,b,15,4);oval(6,a+1,b,1);
    } else {
      p.stamp(icons.flower,a-4,b-4);
      if(pet.form==="bloom") {
        p.stamp(icons.flower,a+3,b-7);p.stamp(icons.flower,a-8,b+1);
      }
    }
  }
}
export function turtle(p,x,base,pet,frame,effect="",tick=0) {
  const {oval,rect}=p;
  const r=16+pet.stage*3;
  const h=13+pet.stage*3;
  const asleep=pet.rest>0;
  const hop=["win","grow","hatch","pet","wear"].includes(effect) && tick<15;
  const lift=hop?Math.round(7*Math.abs(Math.sin(tick*Math.PI/7))):0;
  const y=base-14-lift+Math.round(Math.sin(frame*.24))+(asleep?3:0);
  const cx=x-7;
  oval(9,x,base, r+9,4);oval(10,x-4,base-1,r,2);
  oval(0,cx+r-1,y+9,8,4);oval(11,cx+r,y+9,6,2);
  p.polygon(0,[cx-r+6,y+4,cx-r-7,y+3,cx-r-3,y+8,cx-r+8,y+10]);
  oval(0,cx+2,y+5,r,8);oval(8,cx+2,y+5,r-2,6);oval(6,cx+3,y+6,r-5,4);
  if (pet.stage===4) guardianFins(p,cx,y,pet.form,frame);
  shell(p,cx,y-3,r,h,pet.form,pet.stage===4);
  if (pet.stage===4) {
    for(let i=-2;i<=2;i++) {
      oval(0,cx+i*8,y+1,2);
      oval(i===0?15:6,cx+i*8,y+1,1);
    }
  }
  flipper(p,cx-r+8,y+5,-1,asleep?0:Math.round(1+Math.sin(frame/4)));
  const eating=effect==="feed"&&tick%5<3;
  const fx=cx+r+6,fy=y-(asleep?0:7)+Math.round(Math.sin(frame/5))+(eating?2:0);
  face(p,fx,fy,14+Math.floor(pet.stage/2),pet,frame,hop,eating);
  flipper(p,cx+6,y+5,1,hop?9:asleep?0:Math.round(1.6+Math.cos(frame/3)));
  if(pet.shell<36) {
    for(const [dx,dy] of [[-11,-7],[-3,-12],[9,-9],[4,-7]]) oval(10,cx+dx,y+dy,2,1);
  }
  if(asleep) {
    for(let i=0;i<3;i++) {
      const t=(frame+12*i)%36, u=fx+9+Math.floor(t/3), v=fy-15-Math.floor(t*.7);
      rect(7,u,v,5);p.line(7,u+4,v,u,v+4);rect(7,u,v+4,5);
    }
  } else if(effect==="feed") {
    p.stamp(icons.food,fx+9+Math.round(10*(1-tick/19)),fy-5+(tick%5));
  } else if(effect==="clean") {
    for(let i=0;i<12;i++) {
      const u=x-28+i*37%59,v=y+8-(tick*2+i*13)%47;
      oval(4,u,v,i%3+2);oval(3,u,v,i%3+1);rect(7,u-1,v-1,2);
    }
  } else if(["hatch","grow","win","wear"].includes(effect)) {
    for (let i=0;i<10;i++) {
      const a=2*Math.PI*i/10;
      sparkle(p,x+Math.round(Math.cos(a)*(25+tick*1.8)),y-9+Math.round(Math.sin(a)*(6+tick*1.25)),i%2?7:15,2+i%2);
    }
  } else if(effect==="pet") p.stamp(icons.heart,fx-4,fy-22-Math.floor(tick*.8));
  if (effect==="grow") {
    // A slowly rising pair of spirals, with the new shell at their centre.
    for(let i=0;i<14;i++) {
      const angle=tick*.31+i*Math.PI/7, u=x+Math.cos(angle)*(r+14+tick*.45);
      const v=base-3-tick*3+Math.sin(angle)*8;
      if(i%3) rect(i%2?15:7,u,v,2,2);
      else sparkle(p,u,v,7,2);
    }
  }
  if(pet.stage===4 && !asleep) {
    for(let i=0;i<3;i++) sparkle(p,cx-13+12*i,y-h-8-(i%2)*4,15,1+(i+Math.floor(frame/4))%3);
  }
}
