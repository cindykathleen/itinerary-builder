"use server";

import { accessCodeMatches } from "@/lib/signup-access";

export async function checkAccessCode(accessCode: string) {
  if (accessCodeMatches(accessCode)) {
    return { success: true };
  }

  return { error: "Access denied." };
}
