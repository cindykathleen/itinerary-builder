import { afterEach, describe, expect, it } from "vitest";
import { accessCodeMatches } from "./signup-access";

describe("accessCodeMatches", () => {
  const previous = process.env.SIGNUP_ACCESS_SECRET;

  afterEach(() => {
    process.env.SIGNUP_ACCESS_SECRET = previous;
  });

  it("accepts the configured access code", () => {
    process.env.SIGNUP_ACCESS_SECRET = "ckp-ib-access";

    expect(accessCodeMatches("ckp-ib-access")).toBe(true);
    expect(accessCodeMatches("  ckp-ib-access  ")).toBe(true);
  });

  it("rejects a different code", () => {
    process.env.SIGNUP_ACCESS_SECRET = "ckp-ib-access";

    expect(accessCodeMatches("ckp-3n-access")).toBe(false);
    expect(accessCodeMatches("")).toBe(false);
  });

  it("rejects every code when the secret is missing", () => {
    delete process.env.SIGNUP_ACCESS_SECRET;

    expect(accessCodeMatches("ckp-ib-access")).toBe(false);
  });
});
