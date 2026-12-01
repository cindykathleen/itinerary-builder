import { expect, type Locator, type Page } from "@playwright/test";
import { Client } from "pg";
import { loadLocalEnv, testDatabaseUrl } from "./env";

export const password = "e2e-password";

export async function signUp(page: Page, email: string) {
  const accessCode = loadLocalEnv().SIGNUP_ACCESS_SECRET;

  if (!accessCode) {
    throw new Error("SIGNUP_ACCESS_SECRET is missing from .env.local");
  }

  await page.goto("/sign-up");
  await page.getByLabel("Access code").fill(accessCode);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Create a New Account" })).toBeVisible();
  await page.getByLabel("Name").fill("E2E Tester");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password *", { exact: true }).fill(password);
  await page.getByLabel("Confirm your password").fill(password);
  await page.getByRole("button", { name: "Sign Up" }).click();
  await expect(page.getByRole("heading", { name: "My Itineraries" })).toBeVisible();
}

const defaultDates = { start: "2026-11-02", end: "2026-11-03" };

export async function createItinerary(
  page: Page,
  name: string,
  dates: { start: string; end: string } = defaultDates,
) {
  const trip = dates ?? defaultDates;
  await page.getByRole("button", { name: "+ New" }).first().click();
  const dialog = page.getByRole("dialog", { name: "New itinerary" });
  await dialog.getByLabel("Name").fill(name);
  await dialog.getByLabel("Start date").fill(trip.start);
  await dialog.getByLabel("End date").fill(trip.end);
  await dialog.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
}

export async function openItinerarySettings(
  page: Page,
  name: string,
  dates?: { start: string; end: string },
) {
  await createItinerary(page, name, dates);
  await page.getByRole("link", { name, exact: true }).click();
  const schedule = page.getByRole("dialog", { name: "Settings" });
  await expect(schedule).toBeVisible();
  return schedule;
}

export async function fillSectionNames(schedule: Locator, names: string[]) {
  await schedule.getByRole("textbox", { name: "Section 1", exact: true }).fill(names[0] ?? "");

  for (let index = 1; index < names.length; index += 1) {
    await schedule.getByRole("button", { name: "Add section" }).click();
    await schedule.getByRole("textbox", { name: `Section ${index + 1}`, exact: true }).fill(names[index]);
  }
}

export async function createSectionsItinerary(page: Page, name: string, sections = ["Morning"]) {
  const schedule = await openItinerarySettings(page, name);
  await schedule.getByLabel("Places").fill("Taipei,Kyoto,");
  await schedule.getByRole("checkbox", { name: "Include timeline" }).uncheck();
  await schedule.getByRole("button", { name: "Sections" }).click();
  await schedule.getByRole("checkbox", { name: "Include sections" }).check();
  await fillSectionNames(schedule, sections);
  await schedule.getByRole("button", { name: "Save" }).click();
  await expect(schedule).toBeHidden();
  await expect(page.getByRole("region", { name: "Sections" })).toBeVisible();
}

export async function createScheduledItinerary(
  page: Page,
  name: string,
  dates?: { start: string; end: string },
) {
  const schedule = await openItinerarySettings(page, name, dates);
  await schedule.getByLabel("Places").fill("Kyoto,");
  await schedule.getByLabel("Day start").fill("08:00");
  await schedule.getByLabel("Day end").fill("20:00");
  await schedule.getByRole("radio", { name: "30m" }).check();
  await schedule.getByRole("button", { name: "Save" }).click();
  await expect(schedule).toBeHidden();
  await expect(page.getByRole("region", { name: "Timeline" })).toBeVisible();
}

export async function createBothStylesItinerary(page: Page, name: string) {
  const schedule = await openItinerarySettings(page, name);
  await schedule.getByLabel("Places").fill("Kyoto,");
  await schedule.getByLabel("Day start").fill("08:00");
  await schedule.getByLabel("Day end").fill("20:00");
  await schedule.getByRole("radio", { name: "30m" }).check();
  await schedule.getByRole("button", { name: "Sections" }).click();
  await schedule.getByRole("checkbox", { name: "Include sections" }).check();
  await fillSectionNames(schedule, ["Morning"]);
  await schedule.getByRole("button", { name: "Save" }).click();
  await expect(schedule).toBeHidden();
  await expect(page.getByRole("region", { name: "Timeline" })).toBeVisible();
}

async function queryTestDatabase<T extends Record<string, unknown>>(
  email: string,
  sql: string,
  params: unknown[],
) {
  if (!email) {
    return [] as T[];
  }

  const databaseUrl = loadLocalEnv().DATABASE_URL;

  if (!databaseUrl) {
    return [] as T[];
  }

  const database = new Client({ connectionString: testDatabaseUrl(databaseUrl) });
  await database.connect();

  try {
    const result = await database.query<T>(sql, params);
    return result.rows;
  } finally {
    await database.end();
  }
}

export async function planningFlags(email: string) {
  const rows = await queryTestDatabase<{ timeline_enabled: boolean; sections_enabled: boolean }>(
    email,
    `SELECT itineraries.timeline_enabled, itineraries.sections_enabled
     FROM itineraries
     JOIN users ON users.id = itineraries.owner_id
     WHERE users.email = $1`,
    [email],
  );

  const row = rows[0];

  return row
    ? { timeline: row.timeline_enabled, sections: row.sections_enabled }
    : null;
}

export async function staysFor(email: string) {
  const rows = await queryTestDatabase<{ name: string; start_date: string; end_date: string }>(
    email,
    `SELECT activities.name,
            activity_stays.start_date::text AS start_date,
            activity_stays.end_date::text AS end_date
     FROM activity_stays
     JOIN activities ON activities.id = activity_stays.activity_id
     JOIN itineraries ON itineraries.id = activities.itinerary_id
     JOIN users ON users.id = itineraries.owner_id
     WHERE users.email = $1
     ORDER BY activity_stays.start_date, activity_stays.id`,
    [email],
  );

  return rows.map((row) => ({
    name: row.name,
    start: row.start_date.slice(0, 10),
    end: row.end_date.slice(0, 10),
  }));
}

export async function sectionSpanFor(email: string, name: string) {
  const rows = await queryTestDatabase<{
    section_name: string | null;
    section_date: string | null;
    end_section_name: string | null;
    section_end_date: string | null;
  }>(
    email,
    `SELECT start_section.name AS section_name,
            activities.section_date::text AS section_date,
            end_section.name AS end_section_name,
            activities.section_end_date::text AS section_end_date
     FROM activities
     JOIN itineraries ON itineraries.id = activities.itinerary_id
     JOIN users ON users.id = itineraries.owner_id
     LEFT JOIN itinerary_sections AS start_section ON start_section.id = activities.section_id
     LEFT JOIN itinerary_sections AS end_section ON end_section.id = activities.section_end_id
     WHERE users.email = $1 AND activities.name = $2`,
    [email, name],
  );
  const row = rows[0];

  if (!row) {
    return null;
  }

  return {
    section: row.section_name,
    date: row.section_date?.slice(0, 10) ?? null,
    endSection: row.end_section_name,
    endDate: row.section_end_date?.slice(0, 10) ?? null,
  };
}

export async function deleteUser(email: string) {
  if (!email) {
    return 0;
  }

  const databaseUrl = loadLocalEnv().DATABASE_URL;

  if (!databaseUrl) {
    return 0;
  }

  const database = new Client({ connectionString: testDatabaseUrl(databaseUrl) });
  await database.connect();

  try {
    await database.query(
      `DELETE FROM itineraries
       WHERE owner_id IN (SELECT id FROM users WHERE email = $1)`,
      [email],
    );
    const deleted = await database.query(`DELETE FROM users WHERE email = $1`, [email]);
    return deleted.rowCount ?? 0;
  } finally {
    await database.end();
  }
}
