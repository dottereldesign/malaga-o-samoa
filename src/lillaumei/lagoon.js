import {day, night, width, height, pen, sparkle} from "./pixels.js";

// Deterministic scenery can be painted once per visit, including a separate
// moonlit version. Only the water, wildlife and pet change between frames.
function palm(p,x,y,lean,scale) {
  const point = (a,b) => [x+Math.round(a*scale)*lean,y+Math.round(b*scale)];
  function shape(ink,...coords) {
    p.polygon(ink,coords.flatMap(([a,b])=>point(a,b)));
  }
  shape(0,[-17,68],[-12,49],[-7,31],[-4,17],[-2,0],[1,-1],[0,18],[-2,33],[-5,47],[-8,68]);
  shape(10,[-15,67],[-6,30],[-1,0],[0,8],[-3,32],[-10,67]);
  shape(9,[-1,6],[0,9],[-3,31],[-10,62],[-7,41]);
  for(let i=0;i<6;i++) {
    const u = -2-i*i*.39, v = 10+i*9;
    p.line(0,...point(u-1,v),...point(u+2+i/2,v+1));
  }
  const leaves=[
    [[-1,0],[-10,-7],[-22,-8],[-31,-3],[-21,-6],[-20,-3],[-16,-4],[-17,-2],[-9,-2]],
    [[0,0],[4,-11],[12,-17],[21,-18],[15,-14],[16,-12],[11,-12],[12,-9],[8,-8],[9,-6]],
    [[0,0],[10,-6],[19,-6],[28,-3],[35,5],[26,2],[25,4],[20,0],[21,3],[14,0],[12,2]],
    [[0,1],[10,0],[19,5],[24,12],[26,22],[21,15],[20,17],[17,11],[16,14],[13,9],[13,12],[8,6]],
    [[0,0],[-11,-2],[-23,3],[-29,10],[-29,19],[-23,12],[-21,14],[-18,8],[-18,11],[-12,7],[-11,9]],
    [[0,0],[-3,8],[-4,20],[-1,28],[1,19],[3,20],[3,13],[5,15],[6,6]],
  ];
  for (const [i,leaf] of leaves.entries()) {
    shape(0,...leaf.map(([a,b])=>[a,b+2]));
    shape(11,...leaf);
    shape(i%2?12:13,...leaf.slice(0,4),[leaf[2][0]*.75,leaf[2][1]+2]);
  }
  for (const [i,j] of [[-4,3],[2,3],[-1,6]]) {
    p.oval(0,...point(i,j),Math.ceil(3*scale));
    p.oval(10,...point(i,j),Math.ceil(2*scale));
    p.rect(9,...point(i,j-1),2);
  }
}
function fale(p) {
  p.oval(10,138,49,16,12);
  p.oval(9,138,49,14,11);
  p.oval(8,136,47,10,9);
  for (let i=0;i<5;i++) p.line(9,137+i,40,127+i*5,47);
  p.rect(10,121,48,34,3);
  p.rect(9,123,48,29);
  p.rect(10,122,51,32,6);
  for(let i=0;i<8;i++) p.rect(i%2?10:9,122+i*4,48,2,3+i%2);
  for(const x of [124,130,145,150]) p.rect(8,x,51,2,6);
  p.rect(1,133,51,10,6);
  p.rect(1,126,51,3,6);p.rect(1,147,51,3,6);
  p.rect(0,122,58,32);
  p.rect(8,122,57,32);
  p.rect(9,126,59,26);
}

function landscape(canvas, sleeping) {
  const p = pen(canvas,sleeping ? night : day);
  const {oval,rect,line,polygon} = p;
  rect(5,0,0,width,height);
  if (sleeping) {
    for (let i=1;i<34;i++) rect(i%2?7:4,i*71%157,3+i*17%43);
    oval(7,114,19,10);
    oval(5,110,15,10);
  } else {
    rect(4,0,36,width,15);
    rect(6,0,48,width,3);
    for(let i=0;i<38;i++) rect(i%2?5:4,(i*23)%157,35+i%4,i%6+1);
    oval(6,114,21,13);
    oval(15,114,21,11);
    rect(6,88,25,19,1);
    rect(6,118,28,11);
  }
  function cloud(x,y) {
    const base=sleeping?1:4;
    oval(base,x-11,y,8,3);oval(base,x-3,y-2,8,5);oval(base,x+7,y-1,7,4);
    rect(base,x-16,y,34,3);
    if(sleeping) return;
    rect(7,x-20,y,36);
    oval(7,x-11,y-1,7,3);oval(7,x-4,y-4,7,6);oval(7,x+6,y-3,7,4);
    rect(7,x-13,y-3,23,4);
    rect(7,x+14,y-1,8); rect(7,x+8,y+3,12);
  }
  cloud(5,26);cloud(62,19);cloud(86,37);cloud(151,23);
  polygon(2,[0,29,15,23,26,32,36,30,46,36,53,33,63,41,74,42,84,49,94,50,105,53,0,53]);
  polygon(11,[0,31,24,28,27,35,36,33,45,41,50,42,61,48,66,46,79,52,0,54]);
  polygon(12,[0,31,24,28,15,44,29,37,42,40,30,44,46,43,52,48,27,46,0,49]);
  polygon(1,[0,42,11,39,21,44,32,41,44,50,65,49,66,53,0,53]);
  rect(2,0,52,width,35);
  rect(3,0,60,width,28);
  rect(4,0,74,width,14);
  for(let i=0;i<88;i++) rect(i%3?2:4,i*71%160,52+i*9%17,i%6+1);
  for(let i=0;i<12;i++) rect(sleeping?4:6,104+i*19%14,52+2*i,i%7+3);
  oval(8,12,54,40,3);
  for(let i=0;i<12;i++) oval(i%2?11:12,i*4,51-i%4,6,i%5+3);
  rect(1,128,55,32,8);
  oval(8,144,59,31,3);
  for(let i=0;i<9;i++) oval(i%2?11:12,123+i*5,54-i%2,5,4+i%5);
  palm(p,154,33,-1,.38);
  fale(p);
  oval(8,86,101,109,25);
  rect(8,0,89,160,24);
  for(let i=0;i<104;i++) {
    const x = (i*83)%160, y = 80+((i*i*17+i*19)%31);
    if(y<85 && (x<37 || x>136)) continue;
    rect(i%4 ? 6 : 9,x,y,1+i%3);
  }
  palm(p,21,20,1,1.15);
  for (const [x,y] of [[0,82],[7,87],[154,98],[153,103],[12,110],[28,117],[130,118]]) {
    oval(11,x,y,15,5);
    for(let i=0;i<6;i++) {
      const tip = x-12+5*i, top = y-8-(i*7)%9;
      polygon(11,[x-4,y,tip-1,top,tip+4,top+2,x+5,y]);
      line(12,x,y-2,tip,top);
    }
    oval(12,x-5,y-4,4,2);
    oval(13,x-11,y-2,4,1);
  }
  for (const [x,y] of [[7,78],[15,82],[145,97],[13,105],[20,109],[157,89]]) {
    for (const [u,v] of [[-2,0],[2,0],[0,-2],[1,2],[-1,2]]) oval(x%2 ? 7 : 14,x+u,y+v,1);
    rect(15,x-1,y-1,3,3);
  }
  for(const [x,y] of [[31,90],[135,84],[45,104],[112,109]]) {
    rect(9,x-2,y+1,6);
    oval(6,x,y,2,1);line(14,x-1,y-2,x+1,y);
  }
  return canvas;
}

export function makeLagoon() {
  const cache=[];
  return function lagoon(canvas, sleeping, frame) {
    const key = Number(sleeping);
    if(!cache[key]) {
      const backdrop=document.createElement("canvas");
      backdrop.width=width;
      backdrop.height=height;
      cache[key]=landscape(backdrop,sleeping);
    }
    const p=pen(canvas,sleeping?night:day);
    p.ctx.drawImage(cache[key],0,0);
    for(let i=0; i<22; i++) {
      const x=24+(i*43+Math.floor(frame/3))%133, y=63+i*7%13;
      p.rect(i%2?4:7,x,y,1+(i+Math.floor(frame/7))%6);
    }
    for(let x=17;x<160;x++){
      const y=74+Math.round(1.1*Math.sin(frame/8+x/10)+.00112*(x-84)**2);
      p.rect(7,x,y,1,1+(x%11<4));
    }
    for(let i=0;i<5;i++){
      const x=44+(i*33)%85, y=sleeping?6+(i*23)%30:55+(i*7)%16;
      if((frame+14*i)%48<13) sparkle(p,x,y,7,(frame+i)%12<6?1:2);
    }
    if(!sleeping) {
      const x=49+Math.floor(frame/9)%120, y=29+Math.round(Math.sin(frame/12)*2);
      for(const [u,v] of [[x,y],[x+11,y-4],[x+17,y+1]]) {
        const end=v+((frame>>2)%2 ? 0 : -1);
        p.line(1,u-3,end,u,v+1); p.line(1,u,v+1,u+3,end);
      }
    }
    return p;
  };
}
