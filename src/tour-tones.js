// Original short instrument patches. Each partial is [frequency ratio, gain].
// Attack, decay and note spacing are in seconds.
export const originalTones = {
  "Felt keys":    {hz:330, attack:.009, decay:.17, spacing:.068, partials:[[1,1],[2,.24],[3,.07]]},
  "Palm wood":    {hz:415, attack:.004, decay:.095, spacing:.072, partials:[[1,1],[2.76,.34],[4.1,.09]]},
  "Sea glass":    {hz:510, attack:.014, decay:.23, spacing:.085, partials:[[1,1],[2.32,.22],[3.78,.09]]},
  "Nylon string": {hz:294, attack:.005, decay:.18, spacing:.055, partials:[[1,1],[2,.43],[3,.18],[4,.09]]},
  "Reed breath":  {hz:370, attack:.028, decay:.16, spacing:.08, partials:[[1,1],[3,.23],[5,.06]]},
  "Thumb piano":  {hz:392, attack:.006, decay:.21, spacing:.064, partials:[[1,1],[3.15,.32],[5.3,.09]]},
  "Muted brass":  {hz:262, attack:.022, decay:.14, spacing:.073, partials:[[1,1],[2,.55],[3,.20]]},
  "Paper drum":   {hz:208, attack:.004, decay:.08, spacing:.055, partials:[[1,1],[1.61,.51],[2.18,.22]]},
  "Porcelain":    {hz:554, attack:.006, decay:.14, spacing:.09, partials:[[1,1],[2.67,.32],[4.43,.10]]},
  "Velvet pulse": {hz:247, attack:.018, decay:.19, spacing:.095, partials:[[1,1],[1.005,.40],[2,.12]]},
};

// Get Started opens with a fifth, Next takes a small upward step,
// Back descends, and Finished resolves to the octave.
const phrases = {welcome:[1,1.5], next:[1,1.25], back:[1.25,1], finish:[1,1.5,2]};

// Each score describes one menu gesture in semitones. The oscillator glides
// independently inside each note, like a tiny synth percussion patch.
const scores = {
  tick:    {next:[0],       back:[-5],       welcome:[0,7],      finish:[0,7,12]},
  flick:   {next:[-2,0],    back:[0,-3],     welcome:[-2,5],     finish:[-2,0,7]},
  lock:    {next:[7,0],     back:[2,-5],     welcome:[0,7],      finish:[7,0,12]},
  double:  {next:[0,0],     back:[-4,-4],    welcome:[0,5],      finish:[0,0,7]},
  lift:    {next:[0,4],     back:[4,0],      welcome:[0,7],      finish:[0,4,7]},
  ripple:  {next:[-5,0,2],  back:[2,0,-5],   welcome:[0,2,7],    finish:[0,2,7,12]},
};

// Rows give the root Hz, note gap and tail in ms, initial pitch offset in
// cents, and score. Tight gaps fuse into a chord, wider gaps read as steps.
const consoleBanks = [
  {
    group:"Ceramic switches", attack:.0035, partials:[[1,1],[2.67,.30],[4.43,.09]],
    rows:[
      ["Glaze click",622,36,110,68,"tick"],
      ["Rice bowl",494,59,145,-24,"lift"],
      ["Ivory detent",740,19,61,170,"double"],
      ["Kiln key",370,31,92,320,"lock"],
      ["Teacup rim",830,47,162,-36,"flick"],
      ["Slip cast",466,22,82,-240,"tick"],
      ["Bisque switch",587,45,53,110,"double"],
      ["Pearl latch",659,26,124,-52,"lock"],
      ["Celadon",554,58,138,-110,"lift"],
      ["Saucer roll",440,31,90,92,"ripple"],
    ],
  },
  {
    group:"Pocket synths", attack:.004, partials:[[1,1],[3,.28],[5,.12],[7,.045]],
    rows:[
      ["Pocket cursor",392,29,65,-125,"flick"],
      ["Pixel key",659,26,44,0,"tick"],
      ["Tiny cartridge",330,46,85,60,"double"],
      ["Soft reset",349,39,110,240,"lock"],
      ["Dot matrix",523,26,59,0,"ripple"],
      ["Little joystick",440,40,77,-310,"lift"],
      ["Bit skip",698,21,50,50,"double"],
      ["Battery light",587,64,101,-40,"lift"],
      ["Pocket dial",415,34,80,500,"tick"],
      ["Save slot",494,49,95,-80,"lock"],
    ],
  },
  {
    group:"Glass keys", attack:.007, partials:[[1,1],[1.505,.29],[3.81,.16],[5.12,.055]],
    rows:[
      ["Crystal cursor",698,38,145,-30,"tick"],
      ["Prism step",523,47,145,35,"lift"],
      ["Frost key",740,22,77,120,"double"],
      ["Lens focus",466,31,107,-420,"flick"],
      ["Halo confirm",587,10,191,-20,"lift"],
      ["Dewdrop",830,42,133,390,"tick"],
      ["Cut glass",622,39,88,0,"lock"],
      ["Satin lens",392,67,180,-65,"double"],
      ["Ice ripple",554,31,102,55,"ripple"],
      ["Sea mist",415,74,164,-130,"lift"],
    ],
  },
  {
    group:"Soft circuitry", attack:.009, partials:[[1,1],[1.009,.33],[2,.17],[3,.05]],
    rows:[
      ["Standby light",330,44,145,-110,"tick"],
      ["Relay tap",415,27,60,260,"double"],
      ["Magnetic key",370,34,98,-400,"lock"],
      ["Quiet boot",294,60,164,-45,"lift"],
      ["Rubber dome",440,32,82,520,"tick"],
      ["Dial tone",523,9,131,0,"lift"],
      ["Soft contact",466,55,75,-85,"flick"],
      ["Warm circuit",349,40,128,45,"ripple"],
      ["Pilot light",587,66,91,0,"double"],
      ["Capacitor",392,38,117,-540,"tick"],
    ],
  },
  {
    group:"Arcade confirms", attack:.0045, partials:[[1,1],[2,.39],[3,.16],[4,.07]],
    rows:[
      ["Coin return",523,33,87,175,"lock"],
      ["Start lamp",440,58,113,-55,"lift"],
      ["Button bank",349,42,68,130,"double"],
      ["Level select",587,38,92,-70,"ripple"],
      ["Chrome gate",466,17,119,95,"lock"],
      ["High score",659,48,104,0,"lift"],
      ["Quiet token",392,25,80,285,"flick"],
      ["Cabinet key",330,31,73,365,"tick"],
      ["Neon confirm",554,12,149,-90,"lift"],
      ["Last credit",415,64,121,35,"ripple"],
    ],
  },
];

export const consoleTones = consoleBanks.flatMap(({group, attack, partials, rows}) =>
  rows.map(([name, hz, gapMs, tailMs, bend, score]) => ({
    name, group, hz, attack, partials, bend, score:scores[score],
    spacing:gapMs / 1000, decay:tailMs / 1000,
  }))
);
export const tourTones = {...originalTones, ...Object.fromEntries(consoleTones.map(tone => [tone.name, tone]))};

export function playTourTone(context, output, name, action) {
  const {hz,attack,decay,spacing,partials,bend,score} = tourTones[name];
  const start = context.currentTime;
  const total = partials.reduce((sum,[,gain]) => sum + gain, 0);
  const pitches = score ? score[action].map(semitones => 2 ** (semitones / 12)) : phrases[action];
  pitches.forEach((pitch, index) => {
    const when = start + index * spacing;
    partials.forEach(([ratio, gain]) => {
      const voice = context.createOscillator();
      const envelope = context.createGain();
      voice.frequency.value = hz * pitch * ratio;
      if (bend) {
        voice.detune.setValueAtTime(bend, when);
        voice.detune.linearRampToValueAtTime(0, when + Math.min(.05, decay * .44));
      }
      // Upper harmonics fade first. Normalize each patch to a quiet peak.
      const end = when + attack + decay / Math.sqrt(ratio);
      envelope.gain.setValueAtTime(0,when);
      envelope.gain.linearRampToValueAtTime(.055 * gain / total,when + attack);
      envelope.gain.exponentialRampToValueAtTime(.00001,end);
      voice.connect(envelope);
      envelope.connect(output);
      voice.onended = () => { voice.disconnect(); envelope.disconnect(); };
      voice.start(when);
      voice.stop(end);
    });
  });
}
