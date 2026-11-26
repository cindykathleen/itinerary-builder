import { expect, test } from "@playwright/test";
import { deleteUser, password, signUp } from "./support";

let email = "";

test.beforeEach(() => {
  email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
});

test("keeps sign-up locked until the access code is accepted", async ({ page }) => {
  await page.goto("/sign-up");
  await expect(page.getByRole("heading", { name: "Enter the Access Code" })).toBeVisible();
  await page.getByLabel("Access code").fill("not-the-code");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Access denied.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Create a New Account" })).toHaveCount(0);

  const denied = await page.request.post("/api/auth/sign-up/email", {
    headers: { origin: new URL(page.url()).origin },
    data: {
      name: "E2E Tester",
      email,
      password,
    },
  });
  expect(denied.status()).toBe(403);
  expect(await denied.json()).toMatchObject({ message: "Access denied." });
  expect(await deleteUser(email)).toBe(0);
});

test.describe("account session", () => {
  test.afterEach(async ({}, testInfo) => {
    const deleted = await deleteUser(email);

    if (testInfo.status === "passed" && deleted !== 1) {
      throw new Error("The test user was not in the test database.");
    }
  });

  test("signs up, lands on My Itineraries, and returns to sign-in after signing out", async ({
    page,
  }) => {
    await signUp(page, email);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByRole("heading", { name: "Welcome Back" })).toBeVisible();

    await page.goto("/itineraries");
    await expect(page.getByRole("heading", { name: "Welcome Back" })).toBeVisible();
  });
});
