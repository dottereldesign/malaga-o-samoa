import {icon} from "./icons.js";
import "./map-forecast.css";

// Use the forecast symbol itself. The scene and sliders below the map are
// artistic previews and may describe completely different weather.
export function forecastSymbol({code,cloud,rain}) {
  const night=code.endsWith("_night");
  if(code.includes("thunder")) return ["thunder","Thunderstorm"];
  if(/snow|sleet/.test(code)) return ["snow","Snow"];
  if(code.includes("fog")) return ["fog","Fog"];
  if(code.includes("showers")) return [night?"moonRain":"sunRain","Passing shower"];
  if(code.includes("rain") || rain>0) return [code.includes("light")?"drizzle":"rain","Rain"];
  if(code.startsWith("clearsky")) return [night?"moon":"sun","Clear sky"];
  if(code.startsWith("cloudy") || (!code && cloud>=90)) return ["cloud","Overcast"];
  return [night?"cloudMoon":"weather","Partly cloudy"];
}

export function mapForecast(frame) {
  const reading=document.createElement("div");
  reading.className="map-forecast";
  reading.setAttribute("role","img");
  reading.innerHTML=`<span class="forecast-icon"></span>
    <strong translate="no"></strong><span class="forecast-town" translate="no"></span>
    <span class="forecast-cached" hidden>Cached</span>`;
  frame.append(reading);
  return (town,point,loading)=>{
    const [glyph,description]=point ? forecastSymbol(point)
      : loading ? ["weather","Checking island forecast…"] : ["noForecast","Forecast unavailable"];
    const degrees=point ? Math.round(point.temp)+"°" : loading ? "…" : "–";
    const label=[town.name,description,point && degrees+"C",point?.cached && "Cached","MET Norway"]
      .filter(Boolean).join(" · ");
    reading.setAttribute("aria-label",label);
    reading.title=label;
    const symbol=reading.querySelector(".forecast-icon");
    symbol.dataset.symbol=glyph;
    symbol.innerHTML=icon(glyph,25);
    reading.querySelector("strong").textContent=degrees;
    reading.querySelector(".forecast-town").textContent=town.name;
    reading.querySelector(".forecast-cached").hidden=!point?.cached;
  };
}
