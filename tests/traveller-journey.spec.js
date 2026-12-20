import {expect,test} from "@playwright/test";
import {enterGuide} from "./support/guide.js";

async function tabTo(page, locator) {
  for (let count=0; count<150; count++) {
    if (await locator.evaluate(el=>el===document.activeElement)) return;
    await page.keyboard.press("Tab");
  }
  throw Error("Control could not be reached with the Tab key");
}

test("keyboard traveller can search, save, reorder and return to a place at large text size",async({page})=>{
  await page.addInitScript(()=>localStorage.setItem("sou-radio-enabled","off"));
  await page.goto("./");
  await enterGuide(page);
  await page.addStyleTag({content:"html {font-size:200% !important}"});
  for (const place of ["Lalomanu","Piula Cave Pool"]) {
    const search = page.getByRole("button",{name:"Find a place"});
    await tabTo(page,search);
    await page.keyboard.press("Enter");
    const box=page.getByRole("searchbox");
    await tabTo(page,box);
    await page.keyboard.type(place);
    const result=page.locator("#results").getByRole("button").first();
    await expect(result).toHaveAccessibleName(new RegExp("^"+place));
    await expect(result).toHaveAttribute("data-place", /.+/);
    await tabTo(page,result);
    await page.keyboard.press("Enter");
    const save=page.locator("#card").getByRole("button",{name:"Save",exact:true});
    await tabTo(page,save);
    await page.keyboard.press("Space");
    await expect(page.locator("#card").getByRole("button",{name:"Saved",exact:true})).toHaveAttribute("aria-pressed","true");
  }
  await tabTo(page,page.locator("#nav").getByRole("button",{name:"Saved"}));
  await page.keyboard.press("Enter");
  const saved=page.getByRole("list",{name:"Saved places"});
  const grip=saved.getByRole("button",{name:"Reorder Piula Cave Pool"});
  await tabTo(page,grip);
  await page.keyboard.press("Enter");
  await tabTo(page,saved.getByRole("button",{name:"Move up"}));
  await page.keyboard.press("Enter");
  await expect(grip).toBeFocused();
  await expect(page.getByRole("status").filter({hasText:"position 1 of 2"})).toBeVisible();
  await expect(saved.locator("li").first()).toContainText("Piula Cave Pool");
  const place=saved.locator("[data-place=piula]");
  await tabTo(page,place);
  await page.keyboard.press("Enter");
  await expect(page.locator("#card").getByRole("heading",{name:"Piula Cave Pool"})).toBeVisible();
  expect(await page.locator("#nav").ariaSnapshot()).toContain('button "Handbook"');
});

test("a failed radio track can be retried and timed out without trapping onboarding",async({page})=>{
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    window.radioPlays = 0;
    HTMLMediaElement.prototype.play = function() {
      if (!this.matches(".sou-audio")) return play.call(this);
      if (++window.radioPlays === 1) return Promise.reject(new DOMException("Invalid audio","NotSupportedError"));
      return new Promise(() => {});
    };
  });
  await page.clock.install();
  await page.goto("./");
  await page.locator(".logo-start").click();
  await page.getByRole("button",{name:"Retry"}).click();
  await expect.poll(() => page.evaluate(() => window.radioPlays)).toBe(2);
  await page.clock.fastForward(13000);
  await expect(page.locator(".sou-audio")).toHaveJSProperty("paused",true);
  await page.getByRole("button",{name:"Continue without music"}).click();
  await expect(page.locator("#intro-next")).toBeVisible();
});

test.describe("camera interruption",()=>{
  test.use({hasTouch:true});
  test("pinching during a location flight gives the traveller control and records the cancellation",async({page,context})=>{
    await page.addInitScript(()=>localStorage.setItem("sou-radio-enabled","off"));
    const events=[];
    await context.route("**/__diagnostics/v1/events",route=>{
      events.push(...route.request().postDataJSON().events);
      return route.continue();
    });
    await page.goto("./");
    await enterGuide(page);
    await page.emulateMedia({reducedMotion:"no-preference"});
    // Prepare the gesture before starting the flight. A layout read and a
    // new debugging session can outlast the flight on software WebGL.
    const box=await page.locator("#atlas").boundingBox();
    const cx=box.x+box.width/2,cy=box.y+box.height/2;
    const cdp=await context.newCDPSession(page);
    await page.getByRole("button",{name:/Preview Apia/}).tap();
    await page.waitForTimeout(200);
    for (const radius of [20,35,50,65]){
      await cdp.send("Input.dispatchTouchEvent",{
        type:radius===20 ? "touchStart" : "touchMove",
        touchPoints:[{x:cx-radius,y:cy,id:0},{x:cx+radius,y:cy,id:1}],
      });
    }
    await cdp.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await expect.poll(()=>events.some(e=>e.action==="camera-touch"&&e.result==="cancelled"),{timeout:12000}).toBe(true);
    await expect(page.locator(".leaflet-popup")).toHaveCount(0);
    await page.getByRole("button",{name:"Savaiʻi",exact:true}).tap();
    await expect(page.getByRole("button",{name:"Savaiʻi",exact:true})).toHaveAttribute("aria-pressed","true");
  });
});
