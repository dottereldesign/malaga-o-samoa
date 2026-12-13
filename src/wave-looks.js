// Each row describes a sea state in map space. Wind runs clockwise from
// east. Wavelengths, shelf widths and the sun track scale with geography.
// deep / sunlit water / sky / shoals / sun, then
// heading, wavelength, speed, chop / cross swell, whitecaps, shore break, shelf /
// glint centre, tilt, width, intensity / sand, caustics, rain, bioluminescence.
export const waveLooks = [
  ["surf", "Reef break", "00234a 006b98 96d6da 21e4cb fffae4",
    [147,1.08,1.12,.86], [.17,.58,1.8,1.68], [.01,-.6,.15,.24], [.13,.16,0,0]],
].map(([key,name,palette,wind,foam,track,effects]) => ({
  key,name,wind,foam,track,effects,
  defaults:{intensity:20,density:95,size:90,detail:200,speed:50},
  colors:palette.split(" ").map(color => color.match(/../g).map(c => parseInt(c,16)/255)),
  color:"#"+palette.slice(0,6),
}));
