import {portraitPaths,welcomeMasks} from "./portrait-light.js";

self.onmessage = ({data}) => {
  const layers = welcomeMasks(portraitPaths(data));
  for (const key of Object.keys(layers)) layers[key] = layers[key].transferToImageBitmap();
  self.postMessage(layers,Object.values(layers));
};
