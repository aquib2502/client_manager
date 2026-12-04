import { describe, expect, it } from "vitest";
import { tenDigitMobile } from "./normalize";
import { clientInputSchema } from "./schemas";

describe("tenDigitMobile", () => {
  it("accepts 10 digits however they are written", () => {
    for (const v of ["9000012345", "90000 12345", "+91 90000-12345", "919000012345", "09000012345"]) {
      expect(tenDigitMobile(v), v).toBe("9000012345");
    }
  });
  it("rejects anything that is not a 10 digit mobile", () => {
    for (const v of ["900001234", "90000123450", "abc", "90000abc45", "", "+1 415 555 0100 9"]) {
      expect(tenDigitMobile(v), v).toBeNull();
    }
  });
});

describe("forms", () => {
  it("require a 10 digit mobile and store it without the prefix", () => {
    expect(clientInputSchema.parse({ name: "A", mobile: "+91 90000 12345" }).mobile).toBe("9000012345");
    const bad = clientInputSchema.safeParse({ name: "A", mobile: "900001234" });
    expect(bad.success).toBe(false);
    if (!bad.success) expect(bad.error.issues[0]!.message).toBe("Enter a 10 digit mobile number");
  });
});
