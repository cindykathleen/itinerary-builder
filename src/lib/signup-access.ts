import { createHash, timingSafeEqual } from "node:crypto";

export { signupAccessHeader } from "./signup-access-header";

export function accessCodeMatches(accessCode: string) {
  const secret = process.env.SIGNUP_ACCESS_SECRET?.trim() ?? "";

  if (secret === "") {
    return false;
  }

  const provided = createHash("sha256").update(accessCode.trim()).digest();
  const expected = createHash("sha256").update(secret).digest();

  return timingSafeEqual(provided, expected);
}
