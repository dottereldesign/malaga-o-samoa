import {expect, test} from "@playwright/test";
import {enterGuide,findPlace} from "./support/guide.js";

test.beforeEach(async ({context}) => {
  await context.addInitScript(() => {
    localStorage.setItem("sou-radio-enabled","off");
    if (!localStorage.getItem("malaga-saved")) localStorage.setItem("malaga-saved",'["saleaula","piula","lalomanu"]');
  });
});

async function open(page,name) {
  await page.goto("./");
  await enterGuide(page);
  await page.locator("#menu-button").click();
  await page.locator('#menu-sheet [data-tab="' + name + '"]').click();
  await expect(page.locator(".trip-editor")).toBeVisible();
}

const field = (page,key) => page.locator('.trip-editor [name="' + key + '"]');
const submit = page => page.locator(".trip-editor [type=submit]").click();
const edit = page => page.locator(".trip-records [data-edit]").first().click();
const remove = page => page.locator(".trip-records [data-remove]").first().click();
const status = page => page.locator(".trip-tool [role=status]");

test("two budget editors merge different fields and ask about competing changes without reviving deletions", async ({page,context}) => {
  const other = await context.newPage();
  await Promise.all([page,other].map(tab => open(tab,"Trip Budget")));
  const totals = p => p.locator(".budget-totals");
  await field(page,"title").fill("Ferry");
  await field(page,"planned").fill("200");
  await field(page,"actual").fill("40");
  await submit(page);
  await expect(totals(other)).toContainText("WST 200.00");
  await Promise.all([page,other].map(edit));
  await field(page,"planned").fill("250.25");
  await field(other,"actual").fill("80.80");
  await Promise.all([page,other].map(submit));
  for (const tab of [page,other]) {
    await expect(totals(tab)).toContainText("WST 250.25");
    await expect(totals(tab)).toContainText("WST 80.80");
    await expect(tab.locator(".budget-balance")).toContainText("WST 169.45");
    await expect(tab.locator(".trip-records article")).toHaveCount(1);
  }

  await Promise.all([page,other].map(edit));
  await field(page,"actual").fill("150");
  await field(page,"title").fill("Ferry tickets");
  await field(other,"actual").fill("280.25");
  await submit(page);
  await expect(totals(other)).toContainText("WST 150.00");
  await submit(other);
  await expect(status(other)).toContainText("changed in another tab");
  await expect(field(other,"actual")).toHaveValue("280.25");
  await status(other).getByText("Keep my changes").click();
  await expect(page.locator(".budget-balance")).toContainText("Over budget");
  await expect(page.locator(".budget-balance")).toContainText("WST 30.00");
  await expect(page.locator(".trip-records")).toContainText("Ferry tickets");

  await edit(page);
  await field(page,"title").fill("New draft");
  await remove(other);
  await expect(page.locator(".trip-records article")).toHaveCount(0);
  await submit(page);
  await expect(status(page)).toContainText("removed in another tab");
  await expect(field(page,"title")).toHaveValue("New draft");
  await expect(page.locator(".trip-records article")).toHaveCount(0);
  await other.locator(".trip-undo button").click();
  await expect(page.locator(".trip-records article")).toHaveText(/Ferry tickets/);
});

test("packing drafts survive checkbox, rename, edit, cancel, delete and undo across tabs", async ({page,context}) => {
  const other = await context.newPage();
  await Promise.all([page,other].map(tab => open(tab,"Packing List")));
  const check = p => p.locator("[data-check]").first();
  await field(page,"title").fill("Spare charger");
  await edit(other);
  await field(other,"title").fill("Sunday clothes");
  await check(page).click();
  await expect(other.locator(".trip-overview")).toContainText("1 of 6 packed");
  await submit(other);
  await expect(page.locator(".pack-check").first()).toContainText("Sunday clothes");
  await expect(check(page)).toBeChecked();
  await expect(field(page,"title")).toHaveValue("Spare charger");
  await edit(page);
  await field(page,"title").fill("Unfinished edit");
  await check(page).click();
  await expect(page.locator(".trip-overview")).toContainText("0 of 6 packed");
  await expect(field(page,"title")).toHaveValue("Unfinished edit");
  await page.locator(".trip-editor [data-cancel]").click();
  await remove(page);
  await expect(page.locator(".trip-overview")).toContainText("0 of 5 packed");
  await page.locator(".trip-undo button").click();
  await expect(page.locator(".trip-overview")).toContainText("0 of 6 packed");
  await expect(field(page,"title")).toHaveValue("Spare charger");
  await submit(page);
  await expect(other.getByRole("checkbox",{name:"Spare charger"})).toHaveCount(1);
});

test("an immediate Back from a planner pin does not skip the itinerary",async ({page})=>{
  await open(page,"Trip Planner");
  await field(page,"date").fill("2028-01-22");
  await field(page,"place").selectOption("piula");
  await submit(page);
  const stop=page.locator("[data-planner-stop]").first();
  await expect(stop).toBeVisible();
  await stop.evaluate(button=>{
    // Deliberately beat any timers left by the click handler.
    button.click();
    history.back();
  });
  await expect(stop).toBeVisible();
  await page.goForward();
  await expect(page.locator("#card h2")).toBeVisible();
  await expect(page.locator("#card h2")).toHaveText("Piula Cave Pool");
  await page.goBack();
  await expect(stop).toBeVisible();
  await edit(page);
  await expect(page.locator(".trip-editor [data-cancel]")).toBeVisible();
});

test("planner keeps Saved order, checks repeated visits and restores the date after a map visit", async ({page}) => {
  await open(page,"Trip Planner");
  const stops = page.locator("[data-planner-stop]");
  const place = field(page,"place"), date = field(page,"date");
  await expect(place.locator("option")).toHaveText(["Saleaula Lava Field","Piula Cave Pool","Lalomanu"]);
  await date.fill("2028-01-22");
  await place.selectOption("piula");
  await submit(page);
  await expect(stops).toHaveCount(1);
  await expect(date).toHaveValue("2028-01-22");
  await place.selectOption("piula");
  await submit(page);
  await expect(status(page)).toContainText("already on this day");
  await expect(stops).toHaveCount(1);
  await status(page).getByText("Add anyway").click();
  await expect(stops).toHaveCount(2);
  await date.fill("2028-01-23");
  await place.selectOption("lalomanu");
  await stops.first().click();
  await expect(page.locator("#card")).toContainText("Piula Cave Pool");
  await page.goBack();
  await expect(stops).toHaveCount(2);
  await expect(date).toHaveValue("2028-01-23");
  await expect(place).toHaveValue("lalomanu");
  await expect(stops.first()).toBeVisible();
  await page.goForward();
  await expect(page.locator("#card h2")).toBeVisible();
  await expect(page.locator("#card h2")).toHaveText("Piula Cave Pool");
  await page.goBack();
  await expect(stops.first()).toBeVisible();
  await expect(stops).toHaveCount(2);
  await expect(date).toHaveValue("2028-01-23");
  await expect(place).toHaveValue("lalomanu");

  await edit(page);
  await date.fill("2028-01-24");
  await place.selectOption("saleaula");
  await page.getByRole("button",{name:"Find a place"}).click();
  await page.getByRole("searchbox").fill("Aga Reef Resort");
  await page.locator("#results [data-stay]").first().click();
  await expect(page.locator(".leaflet-popup-content h3")).toHaveText("Aga Reef Resort");
  await page.goBack();
  await expect(date).toHaveValue("2028-01-24");
  await expect(place).toHaveValue("saleaula");
  await page.locator(".trip-editor [data-cancel]").click();
  await expect(date).toHaveValue("2028-01-23");
  await expect(place).toHaveValue("lalomanu");
  await page.goForward();
  await expect(page.locator("#map")).toBeVisible();
  await page.goBack();
  await expect(page.locator(".trip-editor [data-cancel]")).toHaveCount(0);
  await expect(date).toHaveValue("2028-01-23");
  await expect(place).toHaveValue("lalomanu");
});

test("budget drafts and the original conflict baseline survive a search and Back", async ({page,context}) => {
  const other = await context.newPage();
  await Promise.all([page,other].map(tab => open(tab,"Trip Budget")));
  const title = field(page,"title"), planned = field(page,"planned");
  await title.fill("Ferry");
  await planned.fill("200");
  await submit(page);
  await expect(other.locator(".trip-records")).toContainText("Ferry");
  await title.fill("Unfinished lunch");
  await edit(page);
  await title.fill("Ferry tickets");
  await planned.fill("440");
  await findPlace(page,"Lalomanu");
  await expect(page.locator("#card h2")).toHaveText("Lalomanu");
  expect(await page.evaluate(() => JSON.stringify(history.state))).not.toContain("Ferry tickets");
  await edit(other);
  await field(other,"planned").fill("280");
  await field(other,"actual").fill("70");
  await submit(other);
  await expect(other.locator(".budget-totals")).toContainText("WST 280.00");
  await page.goBack();
  await expect(title).toHaveValue("Ferry tickets");
  await expect(planned).toHaveValue("440");
  await expect(page.locator(".budget-totals")).toContainText("WST 280.00");
  await submit(page);
  await expect(status(page)).toContainText("changed in another tab");
  await status(page).getByText("Keep my changes").click();
  await expect(page.locator(".budget-balance")).toContainText("WST 370.00");
  await expect(title).toHaveValue("Unfinished lunch");
  await page.goForward();
  await expect(page.locator("#map")).toBeVisible();
  await page.goBack();
  await expect(title).toHaveValue("Unfinished lunch");
  await expect(page.locator(".trip-editor [data-cancel]")).toHaveCount(0);
  await submit(page);
  await expect(page.locator(".trip-records article")).toHaveCount(2);
  await page.goForward();
  await expect(page.locator("#map")).toBeVisible();
  await page.goBack();
  await expect(title).toHaveValue("");
});

test.describe("small touch screens", () => {
  test.use({hasTouch:true,viewport:{width:360,height:580}});

  test("Edit keeps the mobile keyboard closed until a field is tapped and supports keyboard entry", async ({page}) => {
    await open(page,"Trip Budget");
    await field(page,"title").fill("Boat");
    await submit(page);
    const button = page.locator(".trip-records [data-edit]");
    await button.tap();
    const editor = page.locator(".trip-editor form");
    await expect(editor).toBeFocused();
    await expect(editor).toBeInViewport({ratio:1});
    await field(page,"actual").tap();
    await expect(field(page,"actual")).toBeFocused();
    await expect(page.locator(".trip-editor [data-cancel]")).toBeVisible();
    await page.locator(".trip-editor [data-cancel]").tap();
    await button.focus();
    await button.press("Enter");
    await expect(field(page,"title")).toBeFocused();
  });
});

test("planner holds before dragging, moves between days and shares the persisted order", async ({page,browserName,context}) => {
  test.skip(browserName !== "chromium", "Touch events use Chromium's input protocol");
  await context.grantPermissions(["clipboard-read","clipboard-write"]);
  await open(page,"Trip Planner");
  const copy = page.locator("[data-copy]"), pdf = page.locator("[data-pdf]");
  await expect(pdf).toBeDisabled();
  await expect(copy).toBeDisabled();
  for (const [i,id] of ["saleaula","piula","lalomanu"].entries()) {
    await field(page,"date").fill(i===2?"2028-01-02":"2028-01-01");
    await field(page,"place").selectOption(id);
    await submit(page);
    await expect(page.locator("[data-stop]")).toHaveCount(i+1);
  }
  const cdp = await page.context().newCDPSession(page);
  const rows = page.locator("[data-day]");
  const stops = page.locator("[data-stop]");
  async function drag(from,to,delay) {
    const origin = await stops.nth(from).locator("[data-grip]").boundingBox();
    const target = await to.boundingBox();
    const x = Math.round(origin.x + 16), y = Math.round(origin.y + 18);
    const touch = (type,points) => cdp.send("Input.dispatchTouchEvent",{type,touchPoints:points});
    await touch("touchStart",[{x,y}]);
    await page.waitForTimeout(delay);
    for(let n=1;n<=12;n++) {
      await touch("touchMove",[{x:x+n*3,y:Math.round(y+(target.y+target.height-8-y)*n/12)}]);
    }
    await page.waitForTimeout(220);
    await touch("touchEnd",[]);
    await page.waitForTimeout(200);
  }

  const places = () => rows.evaluateAll(groups=>groups.map(g=>[...g.querySelectorAll("[data-place]")].map(p=>p.dataset.place)));
  await drag(0,stops.last(),30);
  expect(await places()).toEqual([["saleaula","piula"],["lalomanu"]]);
  await drag(0,stops.last(),205);
  await expect.poll(places).toEqual([["piula"],["lalomanu","saleaula"]]);
  await drag(0,stops.last(),205);
  await expect.poll(places).toEqual([[],["lalomanu","saleaula","piula"]]);
  await drag(0,rows.first(),205);
  await expect.poll(places).toEqual([["lalomanu"],["saleaula","piula"]]);
  await drag(1,stops.last(),205);
  await expect.poll(places).toEqual([["lalomanu"],["piula","saleaula"]]);
  await open(page,"Trip Planner");
  await expect.poll(places).toEqual([["lalomanu"],["piula","saleaula"]]);
  await copy.click();
  await expect(page.locator(".share-result")).toContainText("Itinerary copied");
  const text = await page.evaluate(()=>navigator.clipboard.readText());
  expect(text.replaceAll("\r","")).toContain("1. Piula Cave Pool — Lufilufi · Upolu\n2. Saleaula Lava Field");
  const download = page.waitForEvent("download");
  await pdf.click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("Malaga-o-Samoa.pdf");
  expect(await file.failure()).toBeNull();
});
