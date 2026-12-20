import {test,expect} from "@playwright/test";
import {enterGuide,findPlace} from "./support/guide.js";

test.use({serviceWorkers:"block"});
test.beforeEach(async ({page})=>{
  await page.addInitScript(()=>localStorage.setItem("sou-radio-enabled","off"));
});

test("Map studio weather previews are local, adjustable and remember separate scenes",async ({page})=>{
  await page.addInitScript(()=>{
    const key="malaga-map-weather-v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({scene:"trade",live:false,enabled:true}));
  });
  let calls=0;
  await page.route("https://api.met.no/**",route=>{calls++;return route.abort();});
  await page.goto("./");
  await enterGuide(page);
  const sky=page.locator(".weather-layer");
  const open=page.locator(".weather-open");
  await expect(sky).toHaveCSS("pointer-events","none");
  await open.click();
  await page.getByRole("button",{name:"Conditions",exact:true}).click();
  const cover=page.locator("#weather-0");
  await expect(page.locator("#weather-4")).toBeDisabled();
  await cover.fill("85");
  const scenes=new Set();
  for(let i=0;i<10;i++){
    scenes.add(await sky.getAttribute("data-mood"));
    await page.locator(".sky-picker button").nth(1).click();
  }
  expect(scenes.size).toBe(10);
  await expect(cover).toHaveValue("85");
  await page.reload();
  await enterGuide(page);
  await open.click();
  await page.getByRole("button",{name:"Conditions",exact:true}).click();
  await expect(cover).toHaveValue("85");
  await page.locator(".sky-reset").click();
  await expect(cover).toHaveValue("55");
  // One forecast per visit for the corner display. Preview changes do not fetch.
  await expect.poll(()=>calls).toBe(2);
  await page.locator(".sky-live").click();
  await expect(page.locator(".sky-status")).toContainText("unavailable");
  await page.locator(".sky-live").click();
  await page.locator(".sky-done").click();
  await expect(page.locator(".wave-open")).toBeVisible();
});

test("Cloud zoom previews the fade interval, persists it and resets independently",async ({page})=>{
  await page.addInitScript(()=>{
    const key="malaga-map-weather-v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({scene:"trade",live:false,enabled:true}));
  });
  await page.goto("./");
  await enterGuide(page);
  await page.locator(".weather-open").click();
  await page.getByRole("button",{name:"Conditions",exact:true}).click();
  await page.locator("#weather-0").fill("85");
  const mode=page.getByRole("button",{name:"Cloud zoom"});
  await mode.click();
  const size=page.getByLabel("Max size",{exact:true});
  const start=page.getByLabel("Fade starts");
  const end=page.getByLabel("Fully gone");
  await expect(size).toBeDisabled();
  await page.emulateMedia({reducedMotion:"no-preference"});
  await size.fill("40");
  await start.fill("80");
  await end.fill("10");
  await expect(start).toHaveValue("5");
  const clouds=page.locator(".sky-clouds");
  const box=await page.locator("#atlas").boundingBox();
  await page.mouse.move(box.x+box.width/2,box.y+135);
  await page.mouse.wheel(0,-75);
  await expect(clouds).toHaveCSS("opacity","0");
  await expect.poll(()=>clouds.locator("i > span").first().evaluate(el=>getComputedStyle(el).scale)).toBe("4");
  await start.fill("80");
  await expect(end).toHaveValue("85");
  await expect(clouds).toHaveCSS("opacity","1");
  await page.reload();
  await enterGuide(page);
  await page.locator(".weather-open").click();
  await mode.click();
  await expect(size).toHaveValue("40");
  await expect(start).toHaveValue("80");
  await expect(end).toHaveValue("85");
  await page.locator(".sky-reset").click();
  await expect(size).toHaveValue("26");
  await expect(start).toHaveValue("0");
  await page.getByRole("button",{name:"Conditions",exact:true}).click();
  await expect(page.locator("#weather-0")).toHaveValue("85");
});

test("Map studio uses island forecasts, caches the current hour and keeps map taps working",async ({page})=>{
  const requests=[];
  await page.route("https://api.met.no/**",route=>{
    const lat=new URL(route.request().url()).searchParams.get("lat");
    requests.push(lat);
    const rain=lat==="-13.83"?4:0;
    const data={instant:{details:{cloud_area_fraction:rain?95:10,air_temperature:27,wind_speed:6}},
      next_1_hours:{details:{precipitation_amount:rain},summary:{symbol_code:rain?"heavyrain":"clearsky_day"}}};
    return route.fulfill({json:{properties:{timeseries:[{time:new Date(Date.now()-1000).toISOString(),data}]}}});
  });
  await page.goto("./");
  await enterGuide(page);
  const sky=page.locator(".weather-layer");
  await page.locator(".weather-open").click();
  await expect(page.locator("#weather-enabled")).not.toBeChecked();
  await expect.poll(()=>requests).toEqual(["-13.83"]);
  await expect(page.locator(".map-forecast")).toHaveAttribute("aria-label",/Apia .*27°C/);
  await page.locator("#weather-enabled").check();
  await page.getByRole("button",{name:"Conditions",exact:true}).click();
  await expect(page.locator(".sky-live")).toHaveAttribute("aria-pressed","true");
  await expect(sky).toHaveAttribute("data-mood","storm");
  expect(await page.locator("#sky-effects input[type=range]").evaluateAll(inputs=>inputs.map(el=>el.valueAsNumber)))
    .toEqual([5,75,0,20,75]);
  await page.locator(".sky-reset").click();
  await expect(page.locator("#weather-0")).toHaveValue("95");
  await expect(page.locator(".sky-rain")).toBeVisible();
  await page.locator(".sky-done").click();
  await page.locator("#islands button").first().click();
  await expect(sky).toHaveAttribute("data-mood","sun");
  await page.locator("#islands button").last().click();
  await expect(sky).toHaveAttribute("data-mood","storm");
  expect(requests).toEqual(["-13.83","-13.735"]);
  await page.context().setOffline(true);
  await page.locator(".weather-open").click();
  await expect(page.locator(".sky-status")).toContainText("Cached");
});

test("Map studio starts with no animated weather work and preserves old tuning until opt-in",async ({page})=>{
  await page.addInitScript(()=>{
    const key="malaga-map-weather-v1";
    if(!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({
      scene:"shower",live:false,edits:{shower:[65,110,35,45,50]},cloudZoom:[30,10,80],
    }));
  });
  const requests=[];
  page.on("request",r=>{
    if(/\/assets\/atmosphere\//.test(r.url())) requests.push(r.url());
  });
  await page.goto("./");
  await enterGuide(page);
  const sky=page.locator(".weather-layer");
  const open=page.locator(".weather-open");
  const toggle=page.getByRole("switch",{name:"Weather effects"});
  await open.click();
  await expect(toggle).not.toBeChecked();
  await expect(sky).toBeHidden();
  await expect(sky).toHaveAttribute("data-mood","off");
  await expect(page.locator("#weather-settings")).toBeHidden();
  expect(requests).toEqual([]);
  await toggle.check();
  await expect(sky).toBeVisible();
  await expect(page.locator(".sky-clouds")).toHaveAttribute("data-sprites","");
  const cloud=page.getByRole("switch",{name:"Clouds"});
  const rain=page.getByRole("switch",{name:"Rain",exact:true});
  const sun=page.getByRole("switch",{name:"Sun rays"});
  const tone=page.getByRole("switch",{name:"Atmosphere"});
  for(const [control,selector] of [[tone,".sky-tone"],[rain,".sky-rain"],[sun,".sky-rays"],[cloud,".sky-clouds"]]){
    // Uncheck tone before rain, whose intensity also contributes to the tint.
    await expect(control).toBeChecked();
    await expect(page.locator(selector)).toBeVisible();
    await control.uncheck();
    await expect(page.locator(selector)).toBeHidden();
  }
  await expect(sky).toBeHidden();
  await expect(page.locator("#weather-tuning")).toBeHidden();
  await expect(page.locator(".sky-clouds")).not.toHaveAttribute("data-sprites","");
  await rain.check();
  await expect(page.locator(".sky-rain")).toBeVisible();
  await expect(page.locator(".sky-tone")).toBeHidden();
  await page.getByRole("button",{name:"Conditions",exact:true}).click();
  await expect(page.locator("#weather-3")).toHaveValue("45");
  await expect(page.locator("#weather-0")).toBeDisabled();
  await page.reload();
  await enterGuide(page);
  await open.click();
  await expect(toggle).toBeChecked();
  await expect(cloud).not.toBeChecked();
  await expect(rain).toBeChecked();
  await cloud.check();
  await page.getByRole("button",{name:"Conditions",exact:true}).click();
  await expect(page.locator("#weather-0")).toHaveValue("65");
  await page.getByRole("button",{name:"Cloud zoom"}).click();
  await expect(page.locator("#cloud-zoom-1")).toHaveValue("10");
  await toggle.uncheck();
  await page.reload();
  await enterGuide(page);
  await expect(sky).toBeHidden();
  await open.click();
  await expect(toggle).not.toBeChecked();
});

test("Map studio ignores a late live forecast after weather is switched off",async ({page})=>{
  let pending;
  await page.route("https://api.met.no/**",route=>{ pending=route; });
  await page.goto("./");
  await enterGuide(page);
  await page.locator(".weather-open").click();
  await page.locator("#weather-enabled").check();
  await expect.poll(()=>!!pending).toBe(true);
  await page.locator("#weather-enabled").uncheck();
  await page.route("https://api.met.no/**",route=>route.abort());
  await pending.fulfill({json:{properties:{timeseries:[{
    time:new Date(Date.now()-1000).toISOString(),
    data:{instant:{details:{cloud_area_fraction:95,air_temperature:26,wind_speed:8}},
      next_1_hours:{details:{precipitation_amount:5},summary:{symbol_code:"heavyrain"}}},
  }]}}});
  await page.locator(".sky-done").click();
  await page.locator("#islands button").first().click();
  await expect(page.locator(".weather-layer")).toHaveAttribute("data-mood","off");
  await expect(page.locator(".leaflet-atmosphere-pane")).toBeHidden();
  await expect(page.locator(".sky-clouds")).not.toHaveAttribute("data-sprites","");
});

test("Map studio keeps weather switches reachable over the place card and reuses prepared clouds", async ({page})=>{
  await page.setViewportSize({width:360,height:605});
  await page.addInitScript(()=>localStorage.setItem("malaga-map-weather-v1",JSON.stringify({
    enabled:true,scene:"overcast",live:false,
  })));
  await page.goto("./");
  await enterGuide(page);
  const banks=page.locator(".sky-clouds");
  await expect(banks).toHaveAttribute("data-sprites","");
  const sprite=()=>banks.evaluate(el=>el.style.getPropertyValue("--sprite-0"));
  const prepared=await sprite();
  expect(prepared).toContain("blob:");
  await page.locator('#nav [data-tab="Saved"]').click();
  await expect(page.locator(".weather-layer")).toBeHidden();
  await page.locator('#nav [data-tab="Map"]').click();
  await expect(banks).toBeVisible();
  expect(await sprite()).toBe(prepared);
  await findPlace(page,"Lalomanu");
  await page.locator(".weather-open").click();
  const editor=page.locator("#weather-editor");
  await expect(editor.getByRole("switch")).toHaveCount(5);
  await expect(editor.getByRole("button",{name:"Effects",exact:true})).toHaveAttribute("aria-pressed","true");
  await expect(editor.locator("#sky-effects")).toBeHidden();
  await expect(editor.locator("#sky-choices")).toBeVisible();
  await page.setViewportSize({width:568,height:320});
  expect(await editor.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await page.locator("#weather-atmosphere").uncheck();
  await expect(page.locator(".sky-tone")).toBeHidden();
  await page.locator(".sky-done").click();
  await expect(page.locator("#card h2")).toHaveText("Lalomanu");
});

test("corner weather follows the island without enabling animations or showing style controls",async ({page})=>{
  let calls=0;
  await page.route("https://api.met.no/**",route=>{
    calls++;
    const apia=new URL(route.request().url()).searchParams.get("lat")==="-13.83";
    const data={instant:{details:{cloud_area_fraction:apia?25:90,wind_speed:3,air_temperature:apia?27:24}},
      next_1_hours:{details:{precipitation_amount:apia?0:1.2},summary:{symbol_code:apia?"fair_day":"rain"}}};
    return route.fulfill({json:{properties:{timeseries:[{time:new Date(Date.now()-1000).toISOString(),data}]}}});
  });
  await page.setViewportSize({width:320,height:568});
  await page.goto("./");
  await enterGuide(page);
  const badge=page.locator(".map-forecast");
  await expect(badge).toHaveAttribute("aria-label",/Apia .*27°C/);
  await expect(badge.locator(".forecast-icon")).toHaveAttribute("data-symbol","weather");
  await expect(badge).toHaveCSS("background-color","rgba(8, 37, 53, 0.96)");
  await expect(badge.locator(".forecast-icon")).toHaveCSS("color","rgb(255, 223, 147)");
  await expect(badge).toHaveCSS("pointer-events","none");
  await expect(page.locator(".forecast-picker, .map-forecast button")).toHaveCount(0);
  await expect(page.locator(".leaflet-atmosphere-pane")).toBeHidden();
  expect(calls).toBe(1);
  await page.locator("#toggle-map-tools").click();
  await expect(badge.locator("strong")).toBeVisible();
  const clearOfForecast=async label=>{
    await expect(label).toBeInViewport();
    await expect.poll(async()=>{
      const b=await badge.boundingBox(), box=await label.boundingBox();
      return b.x+b.width < box.x || b.y+b.height < box.y;
    }).toBe(true);
  };
  // Opening a visible pin keeps the island in frame with the compact badge.
  await page.locator('.placepin[title="Piula Cave Pool"]').click();
  await expect(page.locator("#card h2")).toHaveText("Piula Cave Pool");
  await clearOfForecast(page.locator(".island-name span").filter({hasText:"Upolu"}));
  // Search zooms in to the place. Its label replaces the off-screen island.
  await findPlace(page,"Lalomanu");
  await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  await clearOfForecast(page.locator(".map-label").filter({hasText:"Lalomanu"}));
  await page.locator("#islands button").first().click();
  await expect(badge).toHaveAttribute("aria-label",/Salelologa .*24°C/);
  await expect(badge.locator(".forecast-icon")).toHaveAttribute("data-symbol","rain");
  await clearOfForecast(page.locator(".island-name span").filter({hasText:"Savaiʻi"}));
  await page.reload();
  await enterGuide(page);
  await expect(badge.locator("strong")).toHaveText("27°");
  expect(calls).toBe(2);
});

test("a missing forecast never substitutes the animated weather preview",async ({page})=>{
  await page.route("https://api.met.no/**",route=>route.abort());
  await page.goto("./");
  await enterGuide(page);
  await expect(page.locator(".forecast-icon")).toHaveAttribute("data-symbol","noForecast");
  await expect(page.locator(".map-forecast strong")).toHaveText("–");
  await expect(page.locator(".map-forecast")).toHaveAttribute("aria-label",/Forecast unavailable/);
});
