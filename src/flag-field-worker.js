import {prepareField} from "./flag-field.js";

self.onmessage = ({data:{width,height}}) => {
  const field = prepareField(width, height);
  self.postMessage(field, [field.arrivals.buffer, field.offsets.buffer, field.indices.buffer]);
};
