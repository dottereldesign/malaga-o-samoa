// Continue from the populated guide with the accommodation search dialog open.
export async function auditGuideScreens(page, snapshot) {
  const button = name => page.getByRole("button",{name,exact:true});
  const open = async name => {
    await button("Menu").click();
    await page.locator("#menu-sheet").getByRole("button",{name,exact:true}).click();
  };
  await page.getByRole("searchbox",{name:"Search stays by name"}).fill("");
  await page.locator(".stay-detail").first().waitFor();
  await snapshot("Accommodation listings");
  await button("Close").click();
  await snapshot("Travel directory");
  for (const name of ["Car Hire","Getting Around","Trip Planner","Trip Budget","Packing List"]) {
    await open(name);
    if (name === "Trip Planner") { await button("Add stop").click(); await page.locator(".trip-records article").first().waitFor(); }
    if (name === "Trip Budget") await page.getByLabel("Expense",{exact:true}).waitFor();
    if (name === "Packing List") await page.getByRole("checkbox").first().waitFor();
    await snapshot(name);
  }
  await open("Flight Status Membership Required");
  await page.locator("#membership-preview").waitFor();
  await snapshot("Membership required");
  await page.locator("[data-settings-back]").click();
  await page.locator(".settings-panel").waitFor({state:"hidden"});
  await button("Handbook").click();
  await button("Language").click();
  await page.getByLabel("Find a phrase").fill("faafetai");
  await page.getByText("Thank you",{exact:true}).waitFor();
  await snapshot("Phrase search");
  // First use with no cached rate and the provider unavailable.
  await page.route("https://open.er-api.com/**", route => route.fulfill({status:503,body:""}));
  await page.route("https://api.frankfurter.dev/**", route => route.fulfill({status:503,body:""}));
  await button("Currency").click();
  await page.locator("#fx-status").filter({hasText:"Rate temporarily unavailable"}).waitFor();
  await button("Retry").waitFor();
  await snapshot("Currency unavailable");
  await button("Language").click();
  await page.evaluate(() => {
    const now=Date.now(), day=86400000, iso=ms=>new Date(ms).toISOString().slice(0,10);
    const rates={NZD:1,WST:1.5,AUD:.9,USD:.6,GBP:.5,EUR:.55};
    localStorage.setItem("malaga-exchange-nzd-v1",JSON.stringify({rates,updated:now-day,retryAt:now+2*day}));
    localStorage.setItem("malaga-fx-history-v1",JSON.stringify({day:iso(now),days:[[iso(now-day),{NZD:1,WST:1.48}],[iso(now),rates]]}));
  });
  await page.context().setOffline(true);
  try {
    await button("Currency").click();
    await page.locator("#fx-status").filter({hasText:"Cached rate"}).waitFor();
    await page.locator(".fx-chart svg").waitFor();
    await snapshot("Offline cached currency");
  } finally {
    await page.context().setOffline(false);
  }
  await button("Find a place").click();
  const search=page.getByRole("searchbox");
  await search.fill("Lalomanu");
  const result=page.locator("#results [data-place]").first();
  await result.waitFor();
  await snapshot("Guide search");
  await result.click();
  for(const name of ["Story","Info"]) {
    await page.getByRole("tab",{name}).click();
    await page.getByRole("tabpanel").waitFor();
    await snapshot(name);
  }
  await button("Settings").click();
  await button("Command centre").click();
  await page.locator("[data-queue]").filter({hasText:"Local recording paused"}).waitFor();
  await snapshot("Command centre");
}
