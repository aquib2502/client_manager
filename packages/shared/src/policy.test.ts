import { describe, expect, it } from "vitest";
import { followUpInputSchema, outcomeToStatus, policyInputSchema } from "./policy";

const CLIENT = "11111111-1111-4111-8111-111111111111";

describe("outcomeToStatus", () => {
  it("maps outcomes to the policy status", () => {
    expect(outcomeToStatus("promised")).toBe("promised");
    expect(outcomeToStatus("renewed")).toBe("renewed");
    expect(outcomeToStatus("lost")).toBe("lost");
    expect(outcomeToStatus("called")).toBe("follow_up");
    expect(outcomeToStatus("no_answer")).toBe("follow_up");
    expect(outcomeToStatus("other")).toBe("follow_up");
    expect(outcomeToStatus(undefined)).toBe("follow_up");
  });
});

describe("policyInputSchema", () => {
  it("accepts a client and a due date only", () => {
    expect(policyInputSchema.safeParse({ clientId: CLIENT, dueDate: "2026-12-01" }).success).toBe(
      true,
    );
  });
  it("requires clientId and dueDate", () => {
    expect(policyInputSchema.safeParse({ dueDate: "2026-12-01" }).success).toBe(false);
    expect(policyInputSchema.safeParse({ clientId: CLIENT }).success).toBe(false);
    expect(policyInputSchema.safeParse({ clientId: "nope", dueDate: "2026-12-01" }).success).toBe(
      false,
    );
  });
  it("rejects impossible or badly formatted dates with a field error", () => {
    const r = policyInputSchema.safeParse({ clientId: CLIENT, dueDate: "2026-02-30" });
    expect(r.success).toBe(false);
    expect(policyInputSchema.safeParse({ clientId: CLIENT, dueDate: "01/12/2026" }).success).toBe(
      false,
    );
    expect(
      policyInputSchema.safeParse({
        clientId: CLIENT,
        dueDate: "2026-12-01",
        startDate: "2026-13-01",
      }).success,
    ).toBe(false);
  });
  it("rejects negative money and NCB outside 0-100", () => {
    const base = { clientId: CLIENT, dueDate: "2026-12-01" };
    expect(policyInputSchema.safeParse({ ...base, grossPremium: -1 }).success).toBe(false);
    expect(policyInputSchema.safeParse({ ...base, ncbPercent: 101 }).success).toBe(false);
    expect(policyInputSchema.safeParse({ ...base, ncbPercent: 0, grossPremium: 0 }).success).toBe(
      true,
    );
  });
  it("treats empty optional strings as not given and normalizes the vehicle reg no", () => {
    const r = policyInputSchema.parse({
      clientId: CLIENT,
      dueDate: "2026-12-01",
      insurer: "",
      vehicle: { regNo: "mh 04 kd-6738" },
    });
    expect(r.insurer).toBeUndefined();
    expect(r.vehicle?.regNo).toBe("MH04KD6738");
  });
  it("accepts only known status and policy type values", () => {
    const base = { clientId: CLIENT, dueDate: "2026-12-01" };
    expect(policyInputSchema.safeParse({ ...base, renewalStatus: "promised" }).success).toBe(true);
    expect(policyInputSchema.safeParse({ ...base, renewalStatus: "maybe" }).success).toBe(false);
    expect(policyInputSchema.safeParse({ ...base, policyType: "Rollover" }).success).toBe(true);
    expect(policyInputSchema.safeParse({ ...base, policyType: "Other" }).success).toBe(false);
  });
});

describe("policyInputSchema vehicle", () => {
  it("accepts vehicle: null (meaning: no vehicle)", () => {
    const r = policyInputSchema.safeParse({
      clientId: CLIENT,
      dueDate: "2026-12-01",
      vehicle: null,
    });
    expect(r.success).toBe(true);
  });
});

describe("policyInputSchema money limits", () => {
  const base = { clientId: CLIENT, dueDate: "2026-12-01" };
  it("accepts the largest amount the database can hold and rejects anything bigger", () => {
    expect(policyInputSchema.safeParse({ ...base, sumAssured: 9999999999.99 }).success).toBe(true);
    for (const field of [
      "netPremium",
      "gstAmt",
      "grossPremium",
      "sumAssured",
      "odPremium",
      "tpPremium",
      "creditedPremium",
    ]) {
      const r = policyInputSchema.safeParse({ ...base, [field]: 10000000000 });
      expect(r.success, field).toBe(false);
    }
    expect(policyInputSchema.safeParse({ ...base, grossPremium: 1e15 }).success).toBe(false);
  });
});

describe("followUpInputSchema", () => {
  it("accepts an empty object and fills the date with today", () => {
    const r = followUpInputSchema.parse({});
    expect(r.date).toMatch(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/);
  });
  it("accepts a note only", () => {
    expect(followUpInputSchema.safeParse({ note: "Will renew next week" }).success).toBe(true);
  });
  it("rejects a next reminder before the follow-up date", () => {
    const r = followUpInputSchema.safeParse({ date: "2026-12-05", nextReminderDate: "2026-12-04" });
    expect(r.success).toBe(false);
  });
  it("accepts a reminder on or after the date", () => {
    expect(
      followUpInputSchema.safeParse({ date: "2026-12-05", nextReminderDate: "2026-12-05" }).success,
    ).toBe(true);
  });
  it("rejects an unknown outcome", () => {
    expect(followUpInputSchema.safeParse({ outcome: "ghosted" }).success).toBe(false);
  });
});
