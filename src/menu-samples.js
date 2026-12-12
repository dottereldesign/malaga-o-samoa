import banks from "./tour-samples.json";

const framesPerSecond = 48000;
export const menuSamples = banks.flatMap(({group, bank, clips}) =>
  clips.map(([file, start, frames]) => ({
    name: file.replace(/^Click_/, "").replaceAll("_", " ").replace(/^./, c => c.toUpperCase()),
    group, bank, offset: start / framesPerSecond, duration: frames / framesPerSecond,
  }))
);

const decoded = new Map();
export function loadMenuBank(context, bank) {
  if (!decoded.has(bank)) {
    const url = import.meta.env.BASE_URL + "assets/menu-audio/" + bank + ".wav";
    const loading = fetch(url).then(response => {
      if (!response.ok) throw new Error("Unable to load menu audio");
      return response.arrayBuffer();
    }).then(bytes => context.decodeAudioData(bytes)).catch(error => {
      decoded.delete(bank);
      throw error;
    });
    decoded.set(bank, loading);
  }
  return decoded.get(bank);
}

const rate = {welcome:1.12, next:1, back:.84, finish:1.26};
export function playMenuSample(context, output, buffer, clip, action) {
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate[action];
  source.connect(output);
  source.onended = () => source.disconnect();
  source.start(0, clip.offset, clip.duration);
}
