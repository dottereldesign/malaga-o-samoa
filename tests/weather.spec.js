import {test,expect} from "@playwright/test";
import {enterGuide} from "./support/guide.js";

test.use({serviceWorkers:"block"});
test.beforeEach(async ({page})=>{
  await page.addInitScript(()=>localStorage.setItem("sou-radio-enabled","off"));
});

test("Map studio weather previews are local, adjustable and remember separate scenes",async ({page})=>{
  await page.addInitScript(()=>{
    const key="malaga-map-weather-v1";
    if (!localStorage.getItem(key)) localStorage.setItem(key,JSON.stringify({scene:"trade",live:false}));
  });
  let calls=0;
  await page.route("https://api.met.no/**",route=>{calls++;return route.abort();});
  await page.goto("./");
  await enterGuide(page);
  const sky=page.locator(".weather-layer");
  const open=page.locator(".weather-open");
  await expect(sky).toHaveCSS("pointer-events","none");
  await open.click();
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
  await expect(cover).toHaveValue("85");
  await page.locator(".sky-reset").click();
  await expect(cover).toHaveValue("55");
  expect(calls).toBe(0);
  await page.locator(".sky-live").click();
  await expect(page.locator(".sky-status")).toContainText("unavailable");
  await page.locator(".sky-live").click();
  await page.locator(".sky-done").click();
  await expect(page.locator(".wave-open")).toBeVisible();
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
  await expect(page.locator(".sky-live")).toHaveAttribute("aria-pressed","true");
  await expect(sky).toHaveAttribute("data-mood","storm");
  expect(await page.locator("#weather-editor input").evaluateAll(inputs=>inputs.map(el=>el.valueAsNumber)))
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
