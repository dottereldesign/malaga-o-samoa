export function setupNavSounds() {
  const toggle = document.querySelector("#nav-sound");
  const key = "malaga-nav-sound";
  const Context = window.AudioContext || window.webkitAudioContext;
  let context, buffer, gain;
  try { toggle.checked = localStorage.getItem(key) !== "off"; } catch {}

  async function play() {
    if (!toggle.checked || !Context) return;
    try {
      context ??= new Context();
      if (context.state !== "running") await context.resume();
      gain ??= context.createGain();
      gain.connect(context.destination);
      gain.gain.value = 0.3;
      buffer ??= fetch(import.meta.env.BASE_URL + "sounds/popper-empty.mp3")
        .then(response => {
          if (!response.ok) throw new Error("Sound unavailable");
          return response.arrayBuffer();
        })
        .then(bytes => context.decodeAudioData(bytes))
        .catch(error => { buffer = undefined; throw error; });
      const recording = await buffer;
      if (!toggle.checked) return;
      // The sprite has five recordings, one per second, each with a release at +200 ms.
      const sample = 1 + Math.floor(Math.random() * 5);
      const now = context.currentTime;
      for (const [delay, offset, duration] of [[0, sample, .19], [.065, sample + .2, .79]]) {
        const source = context.createBufferSource();
        source.buffer = recording;
        source.connect(gain);
        source.start(now + delay, offset, duration);
      }
    } catch { /* Navigation also works when audio playback is unavailable. */ }
  }

  document.querySelector("#nav").addEventListener("click", event => {
    if (event.target.closest("button")) void play();
  });
  toggle.onchange = () => {
    if (gain && !toggle.checked) gain.gain.value = 0;
    try { localStorage.setItem(key, toggle.checked ? "on" : "off"); } catch {}
  };
}
