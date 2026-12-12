// All ten share src/bounds.json. The selected artwork can change without
// moving the camera or recreating the places above it.
const directory = import.meta.env.BASE_URL + "assets/map-studio/land/";
export const STUDIO_LANDS = [
  ["canopy", "Sunlit canopy"],
  ["paper", "Cut paper"],
  ["prism", "Jade prism"],
  ["etching", "Copperplate"],
  ["neon", "Neon caldera"],
  ["grove", "Storybook"],
  ["voxel", "Voxel valley"],
  ["porcelain", "Porcelain"],
  ["ember", "Molten basalt"],
  ["cloth", "Woven earth"],
].map(([key, name]) => ({
  id: "land-" + key, name,
  url: directory + key + ".webp",
  thumb: directory + "thumbs/" + key + ".webp",
}));
