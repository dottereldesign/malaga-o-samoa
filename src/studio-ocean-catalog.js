import {waveLooks} from "./wave-looks.js";

const directory = import.meta.env.BASE_URL + "assets/map-studio/ocean/";
export const ocean = {
  id:"sea-surf", waves:waveLooks.find(look => look.key === "surf"),
  color:"#00234a", url:directory+"surf.webp", offshore:directory+"offshore-surf.webp",
};
