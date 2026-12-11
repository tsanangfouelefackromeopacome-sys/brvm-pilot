import { describe, expect, it } from "vitest";
import { passwordSchema } from "@/lib/validation/auth";
import { generateTemporaryPassword } from "./temporary-password";

describe("generateTemporaryPassword", () => {
  it("respecte les règles de mot de passe du site et ne se répète pas", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const p = generateTemporaryPassword();
      expect(p).toHaveLength(12);
      expect(passwordSchema.safeParse(p).success).toBe(true);
      expect(p).not.toMatch(/[01OIl]/);
      seen.add(p);
    }
    expect(seen.size).toBe(500);
  });
});
