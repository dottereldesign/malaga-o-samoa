// The lagoon is an indexed 160 × 112 display. Every pixel uses one of
// sixteen inks. Integer spans keep diagonals crisp at any screen density.
export const width = 160, height = 112;
export const day = [
  "#132e3c", "#17516a", "#1b898f", "#2bc2be",
  "#aaeee1", "#80d6f5", "#fff0c8", "#ffffff",
  "#ffcf7c", "#d5864f", "#8c5041", "#25734b",
  "#61bc61", "#b0e669", "#ff8b72", "#ffdf43",
];
export const night = [
  "#0d1e39", "#1c3761", "#285387", "#3c82aa",
  "#5b9eca", "#163361", "#c2def0", "#fffbce",
  "#797ea1", "#575880", "#37345a", "#235565",
  "#3c9892", "#85c5a1", "#d68f93", "#ffda72",
];

export function pen(canvas, palette = day) {
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  function rect(ink,x,y,w=1,h=1) {
    ctx.fillStyle = palette[ink];
    ctx.fillRect(Math.round(x),Math.round(y),Math.round(w),Math.round(h));
  }
  function oval(ink,x,y,rx,ry=rx) {
    for (let i=-ry; i<=ry; i++) {
      const span = Math.floor((rx+.36)*Math.sqrt(1-(i/(ry+.3))**2));
      rect(ink,x-span,y+i,span*2+1);
    }
  }
  function line(ink,x,y,u,v) {
    const n = Math.max(1,Math.abs(u-x),Math.abs(v-y));
    for (let i=0;i<=n;i++) rect(ink,x+(u-x)*i/n,y+(v-y)*i/n);
  }
  function polygon(ink, points) {
    const ys = points.filter((_,i)=>i%2);
    for (let y=Math.min(...ys); y<Math.max(...ys); y++) {
      const hits=[];
      for (let i=0, j=points.length-2; i<points.length; j=i,i+=2) {
        const a=points[i+1], b=points[j+1];
        if ((a>y) !== (b>y)) hits.push(points[i]+(y-a)*(points[j]-points[i])/(b-a));
      }
      hits.sort((a,b)=>a-b);
      for (let i=1;i<hits.length;i+=2) {
        const x=Math.round(hits[i-1]);
        rect(ink,x,y,Math.round(hits[i])-x+1);
      }
    }
  }
  function stamp(rows, x, y) {
    rows.forEach((row,j) => {
      for(let i=0;i<row.length;i++) if(row[i]!==".") rect(parseInt(row[i],16),x+i,y+j);
    });
  }
  return {ctx, rect, oval, line, polygon, stamp};
}

export const icons = {
  food: [
    "...........000..",".......0000dd0..",".....00ddddd0...","....0ddc0ddd0...",
    "....0dcc0dc0....","...0dccb0cc0.00.","...0dcc0cc000d0.","...0dcc0b0dddc0.",
    "...0dcc00d00c0..","...0dc00ccc0c0..","....0b0cccbb0...","....00cbbb00....",
    "...0b00000......","..0c0...........","..00............",
  ],
  joy: [
    "......0000......","....00777700....","...07eee77770...","..07eeeee77730..",
    ".07ee7700e73330.",".077e7066033330.","07777e0660777330","07777ee007777730",
    "07773e77ff777770","07333e77ffff7760",".033e777fffff60.",".03ee7776ffff60.",
    "..0e666666ff80..","...0666666880...","....00888800....","......0000......",
  ],
  shell: [
    ".........00.....","........0770....","...00...0430....","..0770...00..00.",
    "..0430......070.",".0000000000..0..","07666666666000..","0eeeeeeeeee6600.",
    "0e77777eeeee880.","0e77777eeeee880.","0eeeeeeeeee9880.",".09eeeeeee9980..",
    "..09999999990...","...000000000....",
  ],
  energy: [
    "......00000.....","....00fff0......","...0f7ff0.......","..0f7ff0....0...",
    ".0f7ff0....0f0..",".0ffff0...0fff0.","0fffff0....0f0..","0fffff0.....0...",
    "0ffffff0........",".0ffffff00....0.",".0ffffffff000f0.","..08ffffffff80..",
    "...088ffff880...","....00888800....","......0000......",
  ],
  star: [
    ".......00.......","......0ff0......","......0ff0......",".....0f7ff0.....",
    ".0000ff7fff0000.","0ff7777777fffff0","0ffff7fffffff880",".0fffffffffff80.",
    "..0fffffffff80..","...0fffffff80...","...0fffffff80...","..0ffff88fff80..",
    "..0ff80..08f80..","..0f80....0880..","..000......000..",
  ],
  fish: [
    "................","........000.....","......00ee0.....",".....0eee0......",
    "...00000000...00","..0ee77ee77000e0",".0e7e77ee770eee0","0e00e77ee770ee90",
    "0e00e77ee770eee0",".0eee776e66000e0","..0996699660..00","...00000000.....",
    "......0e90......",".......00.......",
  ],
  scallop: [
    "......0000......","...0007777000...","..0e760ee067e0..","..0ee70ee07ee0..",
    ".00ee70ee07ee00.","0ee0ee0ee0ee0ee0","0eee0e0ee0e0eee0","0eee0e0ee0e0eee0",
    ".09ee0e00e0ee90.","..09e0e00e0e90..","...099eeee990...","....099ee990....",
    ".....0eeee0.....","....0ee99ee0....","....00000000....",
  ],
  heart: ["..00...00..",".0ee0.0ee0.","0e7ee0eeee0","0eeeeeeeee0","0eeeeeeee90",".0eeeeee90.","..0eeee90..","...0ee90...","....090....",".....0....."],
  flower: ["...000...","..07f70..",".00fff00.","07ffeff70","0f7fff7f0",".00fff00.","..0f7f0..","...000..."],
};

export function drawIcon(canvas, key) {
  const p=pen(canvas);
  p.ctx.clearRect(0,0,16,16);
  p.stamp(icons[key],0,0);
}

export function sparkle(p,x,y,ink=7,r=2) {
  p.rect(ink,x-r,y,r*2+1);
  p.rect(ink,x,y-r,1,r*2+1);
}
