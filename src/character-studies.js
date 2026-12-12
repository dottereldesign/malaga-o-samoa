// Atlas order is always left to right, then down. The same acting study is
// exposed four ways so timing can be compared without changing the drawing.
export const collections = [
  ["Head studies", [
    ["sunrise","First light"], ["laughter","A laugh breaks through"], ["resolve","The decision"],
    ["breeze","Trade wind"], ["recognition","Across the room"], ["listen","All ears"],
    ["toast","A quiet salute"], ["steady","One deep breath"], ["beat","On the offbeat"],
    ["wink","Over the rim"], ["lookout","Sail on the horizon"], ["gratitude","Thank you"],
    ["curious","Is that so?"], ["determined","Set for the climb"], ["whistle","Two-note whistle"],
    ["thinking","Turning it over"], ["hum","Humming along"], ["rain","First raindrop"],
    ["star","Stars in the lenses"], ["surprise","A familiar face"],
  ]],
  ["Photo studies", [
    ["welcome-wave","Come on over"], ["cuff","Sunday best"], ["coast-map","Show the way"],
    ["dance","Out on the floor"], ["build","Measure twice"], ["portrait-bow","A small bow"],
    ["portrait-beanie","Eyes on the job"], ["portrait-smile","The unguarded smile"],
    ["portrait-side","A friend calls"], ["portrait-pride","Home again"],
  ]],
  ["Print & alternative marks", [
    ["ink-wash","Ink gathering"], ["woodcut","Carved in wood"], ["paper-cut","Paper profile"],
    ["tide","Reef reflection"], ["linelight","The golden edge"], ["night-sail","Last sail home"],
    ["charcoal","Charcoal study"], ["postage","Postmark"], ["ribbon","Ribbon sail"], ["wayfinder","Outrigger & stars"],
  ]],
  ["Expression & gesture", [
    ["head-welcome","Welcome smile"], ["head-squint","One raised brow"], ["head-laugh","Full-hearted laugh"],
    ["head-bravery","Chin up"], ["head-listen","Listening closely"], ["pose-welcome","An open hand"],
    ["pose-heart","Hand to heart"], ["pose-groove","Lean into the beat"], ["pose-cuff","Straighten the cuff"],
    ["pose-map","Unfold the map"],
  ]],
];

// Each index is a drawing exposed for one tick. Holds, anticipations and
// delayed returns are authored into the cycle rather than restarting a GIF.
export const cuts = [
  {name:"Studio timing", fps:12, frames:[0,0,1,2,3,4,5,6,7,8,8,8,7,6,5,4,3,2,1,0]},
  {name:"Long hold", fps:8, frames:[0,0,0,1,2,3,5,7,8,8,8,8,7,6,5,4,3,2,1,0]},
  {name:"Double take", fps:16, frames:[0,0,1,2,4,5,5,4,3,3,4,5,6,7,8,8,8,8,7,6,4,3,2,1]},
  {name:"Soft settle", fps:24, frames:[0,0,0,0,1,1,2,2,3,4,5,6,7,7,8,8,8,8,8,7,7,6,6,5,5,4,4,3,3,2,2,1,1,0]},
];

export const studies = cuts.flatMap((cut, take) => collections.flatMap(([collection, entries]) =>
  entries.map(([id, title]) => {
    const inbetween = id === "breeze" && take === 3;
    return {id, title, collection, cut:cut.name, fps:cut.fps,
      asset:inbetween ? "breeze-24" : id, cols:inbetween ? 6 : 3, rows:inbetween ? 4 : 3,
      frames:inbetween ? Array.from({length:24},(_,i) => i) : cut.frames};
  })
));
