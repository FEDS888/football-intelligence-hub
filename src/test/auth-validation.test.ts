import { describe, expect, it } from "vitest";
import { MIN_PASSWORD_LENGTH, normalizeEmail, validateLogin, validateSignup } from "@/lib/auth-validation";

describe("auth validation", () => {
  it("normalizes email case and whitespace", () => {
    expect(normalizeEmail("  Fan@Example.COM ")).toBe("fan@example.com");
  });

  it("rejects malformed emails on login and signup", () => {
    for (const bad of ["", "plain", "a@b", "a b@c.com", "@c.com", "a@.com "]) {
      expect(validateLogin(bad, "secret")).toBe("emailInvalid");
      expect(validateSignup(bad, "longenough1", "longenough1")).toBe("emailInvalid");
    }
  });

  it("accepts a normal email on login with any non-empty password", () => {
    expect(validateLogin("fan@example.com", "x")).toBeNull();
  });

  it("requires a password on login", () => {
    expect(validateLogin("fan@example.com", "")).toBe("passwordShort");
  });

  it("enforces the minimum password length on signup", () => {
    const short = "a".repeat(MIN_PASSWORD_LENGTH - 1);
    expect(validateSignup("fan@example.com", short, short)).toBe("passwordShort");
    const ok = "a".repeat(MIN_PASSWORD_LENGTH);
    expect(validateSignup("fan@example.com", ok, ok)).toBeNull();
  });

  it("requires the confirmation to match on signup", () => {
    expect(validateSignup("fan@example.com", "longenough1", "longenough2")).toBe("passwordMismatch");
  });
});

describe("sign-up consent", () => {
  it("requires the privacy consent box when the form asks for it", () => {
    expect(validateSignup("fan@example.com", "longenough1", "longenough1", false)).toBe("consentRequired");
    expect(validateSignup("fan@example.com", "longenough1", "longenough1", true)).toBeNull();
    // Other problems are reported first.
    expect(validateSignup("bad", "longenough1", "longenough1", false)).toBe("emailInvalid");
  });
});
