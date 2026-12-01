import { expect, type Locator, type Page, test } from "@playwright/test";
import { createSectionsItinerary, deleteUser, sectionSpanFor, signUp } from "./support";

let email = "";

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-11-24T10:00:00"));
  email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  await signUp(page, email);
  await createSectionsItinerary(page, "Taipei days", ["Morning", "Afternoon"]);
});

test.afterEach(async ({}, testInfo) => {
  const deleted = await deleteUser(email);

  if (testInfo.status === "passed" && deleted !== 1) {
    throw new Error("The test user was not in the test database.");
  }
});

async function dragHandle(page: Page, handle: Locator, target: Locator) {
  const from = await handle.boundingBox();
  const to = await target.boundingBox();

  if (!from || !to) {
    throw new Error("The section resize handle is not on screen.");
  }

  const saved = page.waitForResponse((response) => response.request().method() === "POST" && response.ok());
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 12 });
  await page.mouse.up();
  await saved;
}

test("stretches an activity across sections and shows the span in vacation mode", async ({ page }) => {
  const board = page.getByRole("region", { name: "Sections" });
  const morning = board.locator('[data-section="Morning"][data-date="2026-11-02"]');
  const afternoon = board.locator('[data-section="Afternoon"][data-date="2026-11-02"]');
  await morning.click();

  const dialog = page.getByRole("dialog", { name: "New activity" });
  await expect(dialog.locator('input[type="time"]')).toHaveCount(0);
  await dialog.getByLabel("Name").fill("Temple visit");
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(dialog).toBeHidden();

  const card = board.locator("article").filter({ hasText: "Temple visit" });
  await dragHandle(page, card.locator("[data-resize]").nth(2), afternoon);

  expect(await sectionSpanFor(email, "Temple visit")).toEqual({
    section: "Morning",
    date: "2026-11-02",
    endSection: "Afternoon",
    endDate: "2026-11-02",
  });

  const coversBoth = async () => {
    const block = await board.locator("article").filter({ hasText: "Temple visit" }).boundingBox();
    const start = await morning.boundingBox();
    const end = await afternoon.boundingBox();

    expect(block).not.toBeNull();
    expect(start).not.toBeNull();
    expect(end).not.toBeNull();
    expect(block!.y).toBeLessThanOrEqual(start!.y + 4);
    expect(block!.y + block!.height).toBeGreaterThanOrEqual(end!.y + end!.height - 8);
  };

  await coversBoth();
  await page.reload();
  await coversBoth();

  await page.getByRole("button", { name: "Enter vacation mode" }).click();
  const today = page.locator("[data-vacation-date]:not([aria-hidden='true'])");
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await expect(today.getByRole("button", { name: "Previous day" })).toBeDisabled();
  await today.locator("article").filter({ hasText: "Temple visit" }).click();

  const detail = page.getByRole("dialog", { name: "Temple visit" });
  await expect(detail.getByText("Monday, 11/2, Morning – Monday, 11/2, Afternoon")).toBeVisible();
  await detail.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Exit vacation mode" }).click();
  await expect(page.getByRole("button", { name: "Edit" })).toBeVisible();
  await expect(board.locator("article").filter({ hasText: "Temple visit" })).toBeVisible();
});
