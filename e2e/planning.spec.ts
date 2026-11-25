import { expect, test } from "@playwright/test";
import {
  createBothStylesItinerary,
  deleteUser,
  fillSectionNames,
  openItinerarySettings,
  planningFlags,
  signUp,
} from "./support";

let email = "";

test.beforeEach(async ({ page }) => {
  email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
  await signUp(page, email);
});

test.afterEach(async ({}, testInfo) => {
  const deleted = await deleteUser(email);

  if (testInfo.status === "passed" && deleted !== 1) {
    throw new Error("The test user was not in the test database.");
  }
});

test("requires a planning style before the itinerary can be saved", async ({ page }) => {
  const schedule = await openItinerarySettings(page, "Unset trip");
  await schedule.getByLabel("Places").fill("Kyoto,");
  await schedule.getByRole("checkbox", { name: "Include timeline" }).uncheck();

  await expect(schedule.getByRole("alert")).toHaveText("Choose at least one planning style.");
  await expect(schedule.getByRole("button", { name: "Save" })).toBeDisabled();
});

test("keeps timeline and sections and switches between them", async ({ page }) => {
  await createBothStylesItinerary(page, "Both styles");

  expect(await planningFlags(email)).toEqual({ timeline: true, sections: true });

  const plans = page.getByRole("group", { name: "Planning style" });
  await plans.getByRole("button", { name: "Sections" }).click();
  await expect(page).toHaveURL(/plan=sections/);
  await expect(page.getByRole("region", { name: "Sections" })).toBeVisible();

  await plans.getByRole("button", { name: "Timeline" }).click();
  await expect(page).not.toHaveURL(/plan=/);
  await expect(page.getByRole("region", { name: "Timeline" })).toBeVisible();
});

test("saves section names that differ only by case", async ({ page }) => {
  const schedule = await openItinerarySettings(page, "Repeated sections");
  await schedule.getByLabel("Places").fill("Kyoto,");
  await schedule.getByRole("checkbox", { name: "Include timeline" }).uncheck();
  await schedule.getByRole("button", { name: "Sections" }).click();
  await schedule.getByRole("checkbox", { name: "Include sections" }).check();
  await fillSectionNames(schedule, ["Morning", "morning"]);
  await schedule.getByRole("button", { name: "Save" }).click();
  await expect(schedule).toBeHidden();

  const board = page.getByRole("region", { name: "Sections" });
  await expect(board.getByText("Morning", { exact: true })).toBeVisible();
  await expect(board.getByText("morning", { exact: true })).toBeVisible();
  expect(await planningFlags(email)).toEqual({ timeline: false, sections: true });
});
