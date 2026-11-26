import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import pool from "./db";
import { accessCodeMatches, signupAccessHeader } from "./signup-access";

export const auth = betterAuth({
  database: pool,

  emailAndPassword: {
    enabled: true,
  },

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-up/email") {
        return;
      }

      const code = ctx.headers?.get(signupAccessHeader) ?? "";

      if (!accessCodeMatches(code)) {
        throw new APIError("FORBIDDEN", {
          message: "Access denied.",
        });
      }
    }),
  },

  // Updating tables to plural since "user" has a special meaning in SQL/PostgreSQL contexts
  user: {
    modelName: "users",
  },
  session: {
    modelName: "sessions",
  },
  account: {
    modelName: "accounts",
  },
  verification: {
    modelName: "verifications",
  },

  advanced: {
    database: {
      generateId: "uuid",
    },
  },
});
