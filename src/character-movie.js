export function mountMovie(parent, url, study, {initialFrame = 0, onError, onFrame} = {}) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.loop = true;
  video.preload = "auto";
  video.setAttribute("aria-hidden","true");
  parent.append(video);
  let playing = false, target = initialFrame;
  let frameCallback;

  function display(time) {
    const index = Math.min(study.frameCount - 1, Math.floor(time * study.fps + .0001));
    onFrame(index);
  }
  function reportFrame(time, {mediaTime}) {
    if (!playing) return;
    display(mediaTime);
    frameCallback = video.requestVideoFrameCallback(reportFrame);
  }
  function seek(frame) {
    target = frame;
    // Seek into the middle of the exposure, clear of rounding at frame edges.
    if (video.readyState >= 1) video.currentTime = (frame + .5) / study.fps;
    onFrame?.(frame);
  }
  function play(enabled) {
    playing = enabled;
    if (frameCallback != null) video.cancelVideoFrameCallback(frameCallback);
    if (!enabled) {
      video.pause();
      return;
    }
    if (video.readyState < 1) return;
    if (onFrame && video.requestVideoFrameCallback) {
      frameCallback = video.requestVideoFrameCallback(reportFrame);
    }
    video.play().catch(error => {
      if (playing && error.name !== "AbortError") onError?.();
    });
  }
  video.onloadedmetadata = () => {
    seek(target);
    play(playing);
  };
  if (onFrame && !video.requestVideoFrameCallback) {
    video.ontimeupdate = () => { if (playing) display(video.currentTime); };
  }
  video.onerror = onError;
  video.src = url;

  function dispose() {
    play(false);
    video.onerror = video.onloadedmetadata = video.ontimeupdate = null;
    video.removeAttribute("src");
    video.load();
    video.remove();
  }
  return {play, seek, dispose};
}
