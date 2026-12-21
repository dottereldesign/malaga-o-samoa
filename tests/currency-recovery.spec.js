import {test, expect} from "@playwright/test";
import {enterGuide} from "./support/guide.js";

test.use({serviceWorkers:"block"});

const provider = "https://open.er-api.com/v6/latest/NZD";
const quote = () => ({
  result:"success", base_code:"NZD", time_last_update_unix:Math.floor(Date.now()/1000),
  rates:{NZD:1, WST:1.5, AUD:0.9, USD:0.6, GBP:0.5, EUR:0.55},
});

async function openHandbook(page) {
  await page.addInitScript(() => localStorage.setItem("sou-radio-enabled","off"));
  await page.route("https://api.frankfurter.dev/**", route => route.fulfill({json:[
    {date:"2026-12-01", base:"NZD", quote:"WST", rate:1.48},
    {date:"2026-12-02", base:"NZD", quote:"WST", rate:1.50},
  ]}));
  await page.goto("./");
  await enterGuide(page);
  await page.locator("#nav [data-tab=Handbook]").click();
}

test("Chart glow respects reduced motion after swapping currencies", async ({page}) => {
  await page.route(provider, route => route.fulfill({json:quote()}));
  await openHandbook(page);
  await page.locator("[data-section=Currency]").click();
  await page.emulateMedia({reducedMotion:"no-preference"});
  const filament = page.locator(".fx-filament");
  await expect(filament).toHaveCSS("animation-name", "fx-flow");
  await page.locator(".fx-swap").click();
  await page.emulateMedia({reducedMotion:"reduce"});
  await expect(filament).toHaveCSS("animation-name", "none");
});

test("Currency fits a single screen with keypad, history and budget accessible", async ({page}) => {
  await page.route(provider, route => route.fulfill({json:quote()}));
  await openHandbook(page);
  await page.locator("[data-section=Currency]").click();
  await expect(page.locator(".fx-chart svg")).toBeAttached();
  const fits = async () => {
    const overflow = await page.locator("#page").evaluate(el => el.scrollHeight - el.clientHeight);
    expect(overflow, JSON.stringify(page.viewportSize())).toBe(0);
  };
  const toggle = page.locator(".fx-history");
  for (const [width,height] of [[320,568],[360,640],[390,844],[412,915],[844,390],[568,320]]) {
    await page.setViewportSize({width,height});
    await expect(page.locator('[data-fx-key="delete"]')).toBeInViewport({ratio:.99});
    await fits();
    const compact = await toggle.isVisible();
    if (compact) await toggle.click();
    await expect(page.locator(".fx-chart svg")).toBeInViewport({ratio:.99});
    await fits();
    if (compact) await toggle.click();
    await page.locator(".fx-wallet").click();
    await expect(page.locator(".fx-budget .budget-balance")).toBeVisible();
    await fits();
    await page.locator(".fx-back").click();
  }
});

test("a network interruption allows a short, deliberate retry and preserves amount and pair", async ({page}) => {
  let calls = 0;
  await page.route(provider, route => ++calls === 1 ? route.abort("connectionreset") : route.fulfill({json:quote()}));
  await openHandbook(page);
  await page.locator("[data-section=Currency]").click();
  await expect(page.locator("#fx-status")).toContainText("temporarily unavailable");
  const retry = page.getByRole("button", {name:"Retry", exact:true});
  await expect(retry).toBeDisabled();
  const amount = page.locator("#fx-amount");
  const result = page.locator("#fx-value");
  await amount.fill("25");
  await page.locator("#fx-to").selectOption("USD");
  await expect(retry).toBeEnabled({timeout:8000});
  expect(calls).toBe(1);
  await retry.click();
  await expect(result).toHaveText(/USD\s*15\.00/);
  await expect(retry).toBeHidden();
  expect(calls).toBe(2);
  for (const value of ["-5",""]) {
    await amount.fill(value);
    await expect(result).toHaveText("—");
    await expect(amount).toHaveAttribute("aria-invalid","true");
    await expect(page.locator("#fx-validation")).toBeVisible();
  }
  await amount.fill("0");
  await expect(result).toHaveText(/USD\s*0\.00/);
  await expect(page.locator("#fx-validation")).toBeHidden();
  await expect(amount).toHaveAttribute("aria-invalid","false");
});

test("the provider's longer Retry-After survives revisits and leaves a cached quote usable", async ({page}) => {
  let calls = 0;
  await page.route(provider, route => {
    calls++;
    return route.fulfill({status:429, headers:{"Retry-After":"7200", "Access-Control-Expose-Headers":"Retry-After"}});
  });
  await openHandbook(page);
  await page.evaluate(rates => localStorage.setItem("malaga-exchange-nzd-v1",JSON.stringify({
    rates, updated:Date.now()-3*86400000, retryAt:Date.now()-1,
  })), quote().rates);
  const before = await page.evaluate(() => Date.now());
  for (let i=0; i<2; i++) {
    await page.locator("[data-section=Currency]").click();
    await expect(page.locator("#fx-status")).toContainText("Cached rate");
    await expect(page.locator("#fx-retry")).toBeDisabled();
    await expect(page.locator("#fx-value")).toHaveText(/WST\s*1\.50/);
    await page.locator("[data-section=Food]").click();
  }
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("malaga-exchange-nzd-v1")));
  expect(stored.retryAt).toBeGreaterThanOrEqual(before + 7200000);
  expect(calls).toBe(1);
});

test("an offline first visit recovers on reconnect without reopening Currency", async ({page,context}) => {
  let calls = 0;
  await page.route(provider, route => { calls++; return route.fulfill({json:quote()}); });
  await openHandbook(page);
  await context.setOffline(true);
  await page.locator("[data-section=Currency]").click();
  await expect(page.locator("#fx-status")).toContainText("No exchange rate available");
  await page.locator("#fx-amount").fill("20");
  expect(calls).toBe(0);
  await context.setOffline(false);
  await expect(page.locator("#fx-value")).toHaveText(/WST\s*30\.00/);
  await expect(page.locator(".fx-chart svg")).toHaveAccessibleName(/NZD to WST/);
  expect(calls).toBe(1);
});
