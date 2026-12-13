export const sliders=(items,prefix)=>items.map(([label,min,max,step=5],i)=>`<div class="wave-row"><label for="${prefix}-${i}">${label}</label>
  <input type="range" id="${prefix}-${i}" min="${min}" max="${max}" step="${step}"><span translate="no" aria-hidden="true"></span></div>`).join("");
export function updateSlider(input,v,text=v+"%") {
  if(input.valueAsNumber!==v) input.value=v;
  if(input.getAttribute("aria-valuetext")===text) return;
  input.style.setProperty("--filled",100*(v-input.min)/(input.max-input.min)+"%");
  input.setAttribute("aria-valuetext",text);
  input.nextElementSibling.textContent=text;
}
