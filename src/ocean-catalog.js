export const DEFAULT_OCEAN = "lagoon";
export const GOLDEN_OCEAN = "gold";
const darkInk = "#062f36";
const lightInk = "#fff8e9";
export const OCEANS = [
  { id: "lagoon", name: "Lagoon wash", color: "#289a9c", ink: darkInk },
  { id: "trades", name: "Trade winds", color: "#246e76", ink: lightInk },
  { id: "reef", name: "Opal shallows", color: "#78c8ae", ink: darkInk },
  { id: "cobalt", name: "Cobalt swell", color: "#164675", ink: lightInk },
  { id: "glass", name: "Sea glass", color: "#74b5ad", ink: darkInk },
  { id: "silver", name: "Silver passage", color: "#426d80", ink: lightInk },
  { id: "indigo", name: "Blue hour", color: "#25385e", ink: lightInk },
  { id: "jade", name: "Jade currents", color: "#297d78", ink: lightInk },
  { id: "gold", name: "Amber glitter", color: "#173f55", ink: lightInk },
  { id: "moon", name: "Moonlit Pacific", color: "#142c49", ink: lightInk },
];

export const directory = import.meta.env.BASE_URL + "assets/watercolour/ocean/";
export function oceanUrl(id) {
  return directory + (OCEANS.find(ocean => ocean.id === id)?.id || DEFAULT_OCEAN) + ".webp";
}
