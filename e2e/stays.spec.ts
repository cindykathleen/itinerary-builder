import { expect, type Locator, type Page, test } from "@playwright/test";
import { createScheduledItinerary, deleteUser, signUp, staysFor } from "./support";

let email = "";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-24T10:00:00"));
  email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  await signUp(page, email);
  await createScheduledItinerary(page, "Kyoto weekend", {
    start: "2026-11-02",
    end: "2026-11-04",
  });
});

test.afterEach(async ({}, testInfo) => {
  const deleted = await deleteUser(email);

  if (testInfo.status === "passed" && deleted !== 1) {
    throw new Error("The test user was not in the test database.");
  }
});

async function savedPost(page: Page) {
  return page.waitForResponse((response) => response.request().method() === "POST" && response.ok());
}

async function dragStay(page: Page, source: Locator, target: Locator) {
  const saved = savedPost(page);
  await source.dragTo(target);
  await saved;
}

async function dragHandle(page: Page, handle: Locator, target: Locator) {
  const from = await handle.boundingBox();
  const to = await target.boundingBox();

  if (!from || !to) {
    throw new Error("The stay resize handle is not on screen.");
  }

  const saved = savedPost(page);
  await page.mouse.move(from.x + from.width / 2, from.y + from.height - 4);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  await saved;
}

async function stayOn(timeline: Locator, date: string) {
  const header = timeline.locator(`[data-stay-date="${date}"]`);
  const headerBox = await header.boundingBox();
  const stays = timeline.locator("article").filter({ hasText: "Hotel" });
  const count = await stays.count();

  for (let index = 0; index < count; index += 1) {
    const box = await stays.nth(index).boundingBox();

    if (
      box &&
      headerBox &&
      box.x < headerBox.x + headerBox.width / 2 &&
      box.x + box.width > headerBox.x + 4
    ) {
      return stays.nth(index);
    }
  }

  throw new Error(`No Hotel stay on ${date}.`);
}

test("saves accommodation stays, merges an overlap, and opens the stay in vacation mode", async ({
  page,
}) => {
  const logistics = page.getByRole("region", { name: "Logistics" });
  await logistics.locator("summary[aria-label='Add']").click();
  await logistics.getByRole("button", { name: "New activity" }).click();

  const dialog = page.getByRole("dialog", { name: "New activity" });
  await dialog.getByLabel("Name").fill("Hotel");
  await dialog.getByLabel("Category").click();
  await dialog.getByRole("option", { name: "Accommodations" }).click();
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog).toBeHidden();

  const timeline = page.getByRole("region", { name: "Timeline" });
  const hotel = logistics.getByRole("heading", { name: "Hotel", level: 4 });
  await dragStay(page, hotel, timeline.locator('[data-stay-date="2026-11-02"]'));
  await expect(await staysFor(email)).toEqual([
    { name: "Hotel", start: "2026-11-02", end: "2026-11-02" },
  ]);

  await dragStay(page, hotel, timeline.locator('[data-stay-date="2026-11-04"]'));
  expect(await staysFor(email)).toEqual([
    { name: "Hotel", start: "2026-11-02", end: "2026-11-02" },
    { name: "Hotel", start: "2026-11-04", end: "2026-11-04" },
  ]);

  const firstNight = await stayOn(timeline, "2026-11-02");
  await dragHandle(
    page,
    firstNight.locator("[data-resize]").last(),
    timeline.locator('[data-stay-date="2026-11-04"]'),
  );
  expect(await staysFor(email)).toEqual([
    { name: "Hotel", start: "2026-11-02", end: "2026-11-04" },
  ]);

  await page.reload();
  await expect(timeline.locator("article").filter({ hasText: "Hotel" })).toHaveCount(1);

  await page.getByRole("button", { name: "Enter vacation mode" }).click();
  const today = page.locator("[data-vacation-date]:not([aria-hidden='true'])");
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Map" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Logistics" })).toHaveCount(0);
  await expect(today.getByRole("button", { name: "Previous day" })).toBeDisabled();
  await expect(today.getByText("Monday, 11/2")).toBeVisible();

  await today.getByRole("button", { name: "Next day" }).click();
  const nextDay = page.locator("[data-vacation-date]:not([aria-hidden='true'])");
  await expect(nextDay.getByText("Tuesday, 11/3")).toBeVisible();
  await nextDay.getByRole("button", { name: "Previous day" }).click();

  await today.locator("article").filter({ hasText: "Hotel" }).click();
  const detail = page.getByRole("dialog", { name: "Hotel" });
  await expect(detail.getByText("Monday, 11/2 – Wednesday, 11/4")).toBeVisible();
  await detail.getByRole("button", { name: "Close" }).click();
  await expect(detail).toBeHidden();

  await page.getByRole("button", { name: "Exit vacation mode" }).click();
  await expect(page.getByRole("button", { name: "Edit" })).toBeVisible();

  const stay = timeline.locator("article").filter({ hasText: "Hotel" });
  await stay.hover();
  const removed = savedPost(page);
  await stay.getByRole("button", { name: "Remove Hotel" }).click();
  await removed;
  expect(await staysFor(email)).toEqual([]);

  await page.reload();
  await expect(timeline.locator("article").filter({ hasText: "Hotel" })).toHaveCount(0);
});
