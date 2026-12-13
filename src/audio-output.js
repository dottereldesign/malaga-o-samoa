// The opening click and radio each have their own gain, sharing one device.
// Keep all play() and resume() calls inside user gestures.
let device;

export function audioOutput() {
  const Context = window.AudioContext || window.webkitAudioContext;
  if (!Context) return null;
  if (!device || device.state === "closed") device = new Context();
  return device;
}

export function warmAudioOutput(enabled) {
  if (!window.requestIdleCallback) return;
  requestIdleCallback(() => {
    if (device || document.hidden || !enabled()) return;
    try {
      // No sources are connected here. A running device can stay asleep
      // until an explicit resume from the first click.
      const context = audioOutput();
      if (context?.state === "running") context.suspend().catch(()=>{});
    } catch { /* Some mobile browsers require construction on the tap. */ }
  });
}
