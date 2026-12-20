import {test, expect} from "@playwright/test";
import {enterGuide} from "./support/guide.js";

// The Linux runner's Chrome includes an AAC decoder for the two vocal tracks.
if (process.env.GITHUB_ACTIONS && process.platform === "linux") test.use({channel:"chrome"});

test("Sou Radio waits for the simultaneous warm pulse and gleam, then frames the flag with the music", async ({page}) => {
  await page.goto("./");
  const logo = page.getByRole("button",{name:"Tap to start"});
  const portrait = logo.locator(".loader-portrait");
  const gleam = logo.locator(".lens-drift");
  const pulse = logo.locator(".welcome-pulse");
  const initial = await portrait.boundingBox();
  await expect(gleam).toBeHidden();
  await expect(pulse).toHaveCount(0);
  await logo.click();
  await expect(pulse).toHaveCount(3);
  const timing = await pulse.evaluateAll(layers => layers.map(layer => {
    const [animation] = layer.getAnimations();
    const [gleam] = document.querySelector(".logo-start .lens-drift").getAnimations();
    const drift = Math.abs(animation.startTime - gleam.startTime);
    animation.pause();
    animation.currentTime = 880;
    const {duration,iterations} = animation.effect.getTiming();
    return {duration,iterations,drift};
  }));
  for (const layer of timing) {
    expect(layer.duration).toBe(1600);
    expect(layer.iterations).toBe(1);
    expect(layer.drift).toBeLessThan(1);
  }
  await page.waitForFunction(() => {
    const audio = document.querySelector(".sou-audio");
    return !audio.paused && audio.readyState >= 2;
  });
  await expect(page.locator("#portrait-loader")).not.toHaveClass(/framing-flag/);
  await expect(gleam).toBeVisible();
  await expect(gleam).toHaveCSS("animation-name","lens-travel");
  expect(await portrait.boundingBox()).toEqual(initial);
  const peak = await pulse.evaluateAll(layers => layers.map(layer => {
    const ctx = layer.getContext("2d");
    return {opacity:Number(getComputedStyle(layer).opacity),
      left:ctx.getImageData(272,212,1,1).data[3], right:ctx.getImageData(358,194,1,1).data[3]};
  }));
  expect(peak).toHaveLength(3);
  for (const layer of peak) {
    expect(layer.opacity).toBeGreaterThan(.25);
    expect(layer.left).toBe(0);
    expect(layer.right).toBe(0);
  }
  await pulse.evaluateAll(layers => layers.forEach(layer => layer.getAnimations()[0].play()));
  await expect(pulse).toHaveCount(0);
  await expect.poll(() => page.locator(".sou-audio").evaluate(a => a.currentTime)).toBeGreaterThanOrEqual(2.19);
  await expect(gleam).toBeVisible();
  await expect(gleam).toHaveCSS("animation-name","lens-travel");
  expect(await portrait.boundingBox()).toEqual(initial);
  await expect(page.locator(".loader-flag")).toBeHidden();
  await expect(page.locator("#portrait-loader")).toHaveClass(/framing-flag/);
  const bars = page.locator(".loader-letterbox");
  const count = await bars.evaluate(el => {
    const motions=el.getAnimations({subtree:true});
    motions.forEach(animation => animation.pause());
    return motions.length;
  });
  expect(count).toBe(2);
  await expect(page.locator(".loader-flag")).toBeHidden();
  await bars.evaluate(el => el.getAnimations({subtree:true})[0].finish());
  await expect(page.locator(".loader-flag")).toBeHidden();
  await bars.evaluate(el => el.getAnimations({subtree:true}).forEach(animation => animation.finish()));
  await expect(page.locator(".loader-flag")).toBeVisible();
});

async function waitForOfflineRadio(page) {
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  const health = await page.evaluate(() => new Promise(resolve => {
    const channel = new MessageChannel();
    channel.port1.onmessage = e => { channel.port1.close(); resolve(e.data); };
    navigator.serviceWorker.controller.postMessage({type:"offline-prepare"},[channel.port2]);
  }));
  expect(health.packs.radio).toMatchObject({cached:3,total:3});
}

test("a first tap after offline takeover starts a fresh cached audio stream", async ({page,context}) => {
  await page.addInitScript(() => {
    window.loads = [];
    document.addEventListener("loadstart", event => {
      if (event.target.matches?.(".sou-audio")) window.loads.push(!!navigator.serviceWorker.controller);
    }, true);
  });
  await page.goto("./");
  await waitForOfflineRadio(page);
  await page.waitForFunction(() => document.querySelector(".sou-audio")?.readyState >= 2);
  await expect(page.locator(".sou-audio")).toHaveJSProperty("paused", true);
  await context.setOffline(true);
  await page.locator(".logo-start").click();
  await expect(page.locator("#portrait-loader")).toHaveClass(/framing-flag/);
  await expect.poll(() => page.locator(".sou-audio").evaluate(a => a.currentTime)).toBeGreaterThan(2.2);
  expect(await page.evaluate(() => window.loads)).toEqual([false,true]);
  await expect(page.locator("#radio-unlock")).toHaveJSProperty("inert", true);
});

test("a transient intro read error retries once without replaying the pulse", async ({page}) => {
  await page.goto("./");
  await page.locator(".sou-audio").evaluate(a => {
    window.attempts = 0;
    const play = a.play.bind(a);
    a.play = () => {
      window.attempts++;
      if (window.attempts === 1) {
        Object.defineProperty(a, "error", {configurable:true, value:{code:2}});
        a.dispatchEvent(new Event("error"));
        delete a.error;
        return Promise.reject(new DOMException("Interrupted stream", "AbortError"));
      }
      return play();
    };
  });
  await page.locator(".logo-start").click();
  await expect(page.locator(".welcome-pulse")).toHaveCount(3);
  await expect(page.locator("#portrait-loader")).toHaveClass(/framing-flag/);
  await expect(page.locator(".welcome-pulse")).toHaveCount(0);
  await expect(page.locator(".sou-audio")).toHaveCount(1);
  await expect(page.locator(".sou-audio")).toHaveJSProperty("paused", false);
  expect(await page.evaluate(() => window.attempts)).toBe(2);
});

test("Sou Radio plays, pauses, skips and repeats the bundled tracks after an offline reload", async ({page,context}) => {
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.goto("./");
  await waitForOfflineRadio(page);
  await context.setOffline(true);
  expect((await page.reload()).fromServiceWorker()).toBe(true);
  const gleam = page.locator(".logo-start .lens-drift");
  const hint = page.getByText("Tap to start", {exact:true});
  await expect(hint).toHaveCSS("opacity","0");
  await expect(gleam).toBeHidden();
  await expect(page.locator(".loader-flag")).toBeHidden();
  const audio = page.locator(".sou-audio");
  await expect(audio).toHaveJSProperty("paused",true);
  await expect(hint).toHaveCSS("opacity","1");
  await hint.click();
  await expect(page.locator(".welcome-pulse")).toHaveCount(0);
  await expect(hint).toHaveCSS("opacity","0");
  await expect(gleam).toBeVisible();
  await expect(page.locator(".loader-flag")).toBeVisible();
  expect(await page.locator(".loader-letterbox").evaluate(el =>
    getComputedStyle(el,"::before").transitionProperty)).toBe("none");

  const playing = (file, cue) => page.waitForFunction(([file,cue]) => {
    const a = document.querySelector(".sou-audio");
    return a.currentSrc === new URL("./assets/radio/"+file, location.href).href &&
      !a.paused && !a.seeking && a.readyState >= 2 && a.currentTime > cue && a.currentTime < cue+10;
  },[file,cue],{timeout:7000});
  const first = () => playing("o-au-na-ou-taoto.m4a",2.2);
  await first();
  await page.locator(".radio-play").click();
  await expect(audio).toHaveJSProperty("paused",true);
  const pausedAt = await audio.evaluate(a => a.currentTime);
  await page.locator(".radio-play").click();
  await playing("o-au-na-ou-taoto.m4a",pausedAt);
  await audio.evaluate(a => {a.currentTime = 129.7;});
  await first();
  const skip = page.locator(".radio-skip");
  await skip.click();
  await playing("soso-mai.m4a",.025);
  await skip.click();
  await playing("samoa-tulai.mp3",2);
  await skip.click();
  await first();
  await expect(page.locator(".radio-artist")).toHaveText("Vaniah Toloa");
  await enterGuide(page);
  await expect(audio).toHaveJSProperty("paused",false);
  await page.getByRole("button",{name:"Settings"}).click();
  const radio = page.getByRole("checkbox",{name:"Sou Radio"});
  await radio.uncheck();
  await expect(audio).toHaveJSProperty("paused",true);
  await radio.check();
  await first();
  await expect(audio).toHaveCount(1);
});

for (const viewport of [{width:390,height:844}, {width:568,height:320}]) {
  test(`Sou Radio frames the flag on playback at ${viewport.width}×${viewport.height}`, async ({page}) => {
    await page.setViewportSize(viewport);
    await page.goto("./");
    await page.getByRole("button",{name:"Tap to start"}).click();
    const frame = page.locator(".loader-letterbox");
    const offsets = () => frame.evaluate(el => ["::before","::after"].map(side =>
      new DOMMatrixReadOnly(getComputedStyle(el,side).transform).m42));
    const open = await offsets();
    expect(open[0]).toBeLessThan(0);
    expect(open[1]).toBeGreaterThan(0);
    await expect.poll(offsets, {intervals:[50]}).toEqual([0,0]);
    const aperture = await frame.boundingBox();
    const flag = page.locator(".loader-flag");
    await expect(flag).toBeVisible();
    expect(await flag.boundingBox()).toEqual(aperture);
    const start = page.getByRole("button",{name:"Get Started"});
    await expect(start).toBeVisible({timeout:10000});
    expect(await offsets()).toEqual([0,0]);
    await expect(start).toHaveCSS("background-color","rgb(255, 255, 255)");
    await start.click();
    await expect(frame).toHaveCount(0);
  });
}

test("Sou Radio fits the welcome screen and remembers the Settings preference", async ({ page }) => {
  await page.route("**/assets/radio/o-au-na-ou-taoto.m4a", route => route.abort());
  await page.goto("./");
  await page.locator(".logo-start").click();
  await expect(page.getByRole("button", {name:"Retry"})).toBeVisible();
  await expect(page.locator(".loader-flag")).toBeHidden();
  await page.getByRole("button", {name:"Continue without music"}).click();
  const radio = page.locator(".sou-radio");
  await expect(radio).toBeVisible({timeout: 8000});
  for (const [width, height] of [[320,568], [568,320], [390,844]]) {
    await page.setViewportSize({width, height});
    const box = await radio.boundingBox();
    const start = page.locator("#intro-next");
    await expect(start).toBeVisible();
    expect(box.y + box.height).toBeLessThanOrEqual((await start.boundingBox()).y);
  }
  await expect(radio.getByRole("button")).toHaveCount(2);
  await expect(radio.locator(".radio-wordmark")).toHaveCSS("font-variant-caps", "normal");
  await expect(radio.locator(".radio-face")).toHaveCSS("border-top-width", "2px");
  await enterGuide(page);
  await page.getByRole("button", {name:"Settings"}).click();
  const preference = page.getByRole("checkbox", {name:"Sou Radio"});
  await preference.check();
  await preference.uncheck();
  await page.reload();
  await expect(page.locator(".logo-start-hint")).toHaveCSS("opacity","1");
  await expect(radio).toBeHidden();
  await page.locator(".logo-start").click();
  await expect(radio.getByRole("status").first()).toHaveText("Radio off");
  await expect(page.locator(".sou-audio")).toHaveJSProperty("paused",true);
});
