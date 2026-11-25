import { describe, expect, it } from "vitest";
import { mobileKey, normalizeMobile, normalizeRegNo, telUrl, whatsappUrl } from "./normalize";

describe("normalizeMobile", () => {
  it("strips spaces, hyphens, dots and brackets but keeps + and leading zeros", () => {
    expect(normalizeMobile("98207 32667")).toBe("9820732667");
    expect(normalizeMobile("+91 98207-32667")).toBe("+919820732667");
    expect(normalizeMobile("(022) 2345.6789")).toBe("02223456789");
    expect(normalizeMobile("09820732667")).toBe("09820732667");
    expect(normalizeMobile("  ")).toBe("");
  });
});

describe("mobileKey", () => {
  it("is the last 10 digits, the same for every format of one number", () => {
    const formats = ["9820732667", "98207 32667", "+919820732667", "09820732667"];
    for (const f of formats) expect(mobileKey(f)).toBe("9820732667");
  });
  it("keeps short numbers as they are and is empty for no digits", () => {
    expect(mobileKey("32667")).toBe("32667");
    expect(mobileKey("abc")).toBe("");
  });
});

describe("contact links", () => {
  it("builds WhatsApp links, adding 91 to bare 10-digit numbers", () => {
    expect(whatsappUrl("9820732667")).toBe("https://wa.me/919820732667");
    expect(whatsappUrl("+919820732667")).toBe("https://wa.me/919820732667");
    expect(whatsappUrl("09820732667")).toBe("https://wa.me/919820732667");
  });
  it("returns null when there is no usable number", () => {
    expect(whatsappUrl("")).toBeNull();
    expect(telUrl("abc")).toBeNull();
  });
  it("builds tel links from the normalized number", () => {
    expect(telUrl("98207 32667")).toBe("tel:9820732667");
    expect(telUrl("+91 98207 32667")).toBe("tel:+919820732667");
  });
});

describe("normalizeRegNo", () => {
  it("uppercases and removes spaces and hyphens", () => {
    expect(normalizeRegNo(" mh 04 kd-6738 ")).toBe("MH04KD6738");
    expect(normalizeRegNo("MH04KD6738")).toBe("MH04KD6738");
  });
  it("returns null for empty input", () => {
    expect(normalizeRegNo("  ")).toBeNull();
    expect(normalizeRegNo("")).toBeNull();
  });
});
