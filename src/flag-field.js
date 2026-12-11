const {abs, floor, hypot, max, min, sin} = Math;
const bucketCount = 256;

function hash(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x, y) {
  const i = floor(x), j = floor(y);
  let u = x - i, v = y - j;
  u *= u * (3 - 2 * u);
  v *= v * (3 - 2 * v);
  const a = hash(i, j) * (1 - u) + hash(i + 1, j) * u;
  const b = hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u;
  return a + (b - a) * v;
}

function bucket(arrival) {
  return min(bucketCount - 1, floor(arrival * bucketCount));
}

// Each value is the time pigment reaches this pixel. Keep the original precision
// for alpha blending; buckets only select the part of the field that can change.
export function prepareField(width, height) {
  const arrivals = new Float32Array(width * height);
  const xCoords = Float64Array.from({length:width}, (_, col) => (col + .5 - width/2) / (height/2));
  const ribbon = xCoords.map(x => .2 * sin(x * 8));
  let peak = 0;
  for (let row = 0; row < height; row++) {
    const y = (row + .5 - height/2) / (height/2);
    for (let col = 0; col < width; col++) {
      const x = xCoords[col];
      const reach = abs(x) >= .2 || abs(y) >= .2 ? 1 : min(1, hypot(x, y)*5);
      const grain = .055 * hash(col, row) + .08 * noise(40*x, 40*y);
      const tidal = abs(x) * .45 + abs(y + ribbon[col]) * .95 + .17 * noise(x*2, y*42);
      const arrival = reach * (tidal + grain);
      arrivals[row*width+col] = arrival;
      peak = max(peak, arrival);
    }
  }

  const offsets = new Uint32Array(bucketCount + 1);
  for (let i = 0; i < arrivals.length; i++) {
    arrivals[i] /= peak;
    offsets[bucket(arrivals[i]) + 1]++;
  }
  for (let b = 1; b <= bucketCount; b++) offsets[b] += offsets[b-1];
  const cursor = offsets.slice();
  const indices = new Uint32Array(arrivals.length);
  for (let i = 0; i < arrivals.length; i++) indices[cursor[bucket(arrivals[i])]++] = i;
  return {width, height, arrivals, offsets, indices};
}

export function updateAlpha({arrivals, offsets, indices}, rgba, previous, progress) {
  // Pixels below the previous front are already transparent. Pixels beyond
  // the new front plus its feather are still fully opaque.
  const first = offsets[bucket(previous)];
  const end = offsets[bucket(progress + 255/10000) + 1];
  for (let j = first; j < end; j++) {
    const i = indices[j];
    rgba[i*4+3] = (arrivals[i] - progress) * 10000;
  }
}
