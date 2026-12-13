// Each row describes a sea state in map space. Wind runs clockwise from
// east. Wavelengths, shelf widths and the sun track scale with geography.
// deep / sunlit water / sky / shoals / sun, then
// heading, wavelength, speed, chop / cross swell, whitecaps, shore break, shelf /
// glint centre, tilt, width, intensity / sand, caustics, rain, bioluminescence.
export const waveLooks = [
  ["swell", "Pacific swell", "021936 006089 7dbfdd 1bd2ca fff7db",
    [112,.92,.80,.70], [.23,.37,.70,1], [.49,-.31,.23,.55], [0,0,0,0]],
  ["glassbay", "Lagoon glass", "006684 0bb2ba b8f2f6 9af6ce ffffe9",
    [65,.56,.58,.32], [.34,0,.20,1.75], [-.36,.24,.32,.51], [.68,1,0,0]],
  ["surf", "Reef break", "00234a 006b98 96d6da 21e4cb fffae4",
    [147,1.08,1.12,.86], [.17,.58,1.8,1.68], [.01,-.6,.15,.24], [.13,.16,0,0]],
  ["crossing", "Cross seas", "08253c 0f6473 abc8cf 3bbaa9 fbf8ef",
    [39,.78,1.02,1.15], [1.08,.99,.82,.72], [.42,.66,.23,.40], [0,0,0,0]],
  ["sundown", "Sun road", "101d38 325269 b58a7e 42b9ad ffb453",
    [96,.85,.72,.73], [.24,.12,.28,1], [.36,-.20,.125,1.56], [0,0,0,0]],
  ["shower", "Rain bands", "112636 356271 afc9cc 5ca9a6 e3fbff",
    [-62,.69,1.0,.63], [.59,.17,.37,.84], [-.17,.49,.35,.22], [0,0,1,0]],
  ["gale", "Wind lanes", "00184c 00569f 82b4d9 00bddd f4feff",
    [67,.72,1.25,1.0], [.12,1.06,1.1,.57], [-.35,-.49,.085,1.17], [0,0,0,0]],
  ["shoal", "Low tide", "014353 009b98 7be5d6 b2f3c5 fff6bd",
    [-139,.77,.61,.46], [.14,.08,.45,2.44], [.24,.4,.25,.30], [1.27,.63,0,0]],
  ["silver", "Moonrise", "030e23 0c294c 477799 168994 c2e8ff",
    [79,1.02,.68,.68], [.36,.13,.45,.85], [-.035,.38,.087,1.68], [0,0,0,0]],
  ["plankton", "Sea sparkle", "020922 072344 284875 087e98 86dcff",
    [126,1.18,.93,.89], [.54,.40,1.26,1.33], [.31,-.63,.33,.23], [0,0,0,1]],
].map(([key,name,palette,wind,foam,track,effects]) => ({
  key,name,wind,foam,track,effects,
  defaults:key==="surf" ? {intensity:20,density:95,size:90,detail:200,speed:50} : undefined,
  colors:palette.split(" ").map(color => color.match(/../g).map(c => parseInt(c,16)/255)),
  color:"#"+palette.slice(0,6),
}));
