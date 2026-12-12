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

export function playTourTone(context, output, name, action) {
  const {hz,attack,decay,spacing,partials} = originalTones[name];
  const start = context.currentTime;
  const total = partials.reduce((sum,[,gain]) => sum + gain, 0);
  phrases[action].forEach((pitch, index) => {
    const when = start + index * spacing;
    partials.forEach(([ratio, gain]) => {
      const voice = context.createOscillator();
      const envelope = context.createGain();
      voice.frequency.value = hz * pitch * ratio;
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
