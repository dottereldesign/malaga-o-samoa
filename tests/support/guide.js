export async function tapPortrait(page) {
  // The flag is already up when returning from Language. Older releases
  // in the upgrade check also bypassed the tap when music was off.
  const portrait = page.locator(".logo-start.awaiting-tap:enabled");
  if (await portrait.count()) await portrait.click();
}

export async function startWelcome(page, advanceToOverview = true) {
  await tapPortrait(page);
  await page.locator("#intro-next").click();
  await page.locator("#portrait-loader").waitFor({ state: "detached" });
  if (advanceToOverview) await page.locator("#intro-next").click();
}

export async function enterGuide(page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  if (await page.locator("#portrait-loader").count()) await startWelcome(page);
  for (let step = 1; step < 4; step++) {
    if (step === 2) await page.getByRole("button", {name: "Use my location"}).click();
    await page.getByRole("button", {name: "Next", exact: true}).click();
  }
  await page.getByRole("button", {name: "Finished", exact: true}).click();
}

export async function findPlace(page, name) {
  await page.getByRole("button", {name: "Find a place"}).click();
  await page.getByRole("searchbox").fill(name);
  await page.locator("#results [data-place]").first().click();
}

export async function chooseLanguage(page, code) {
  const trigger = page.locator(".language-trigger");
  if (await trigger.isVisible()) {
    await trigger.click();
    await page.locator(`.language-popup button[lang="${code}"]`).click();
  } else {
    await page.locator("#preferred-language").selectOption(code);
  }
}
