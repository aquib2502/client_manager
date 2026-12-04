import { z } from "zod";
import { isValidDay, todayIso } from "./dates";
import { optionalText, vehicleInputSchema } from "./schemas";

export const RENEWAL_STATUSES = ["follow_up", "promised", "renewed", "lost", "other"] as const;
export type RenewalStatus = (typeof RENEWAL_STATUSES)[number];

export const OUTCOMES = ["called", "no_answer", "promised", "renewed", "lost", "other"] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const POLICY_TYPES = ["New", "Rollover"] as const;

/** What a follow-up does to the policy status. Unspecified or neutral outcomes mean "still following up". */
export function outcomeToStatus(outcome: Outcome | undefined): RenewalStatus {
  return outcome === "promised" || outcome === "renewed" || outcome === "lost"
    ? outcome
    : "follow_up";
}

const blankToUndefined = (v: unknown) => (v === "" || v === null ? undefined : v);

const day = z.string().refine(isValidDay, { message: "Enter a valid date" });
export const optionalDay = z.preprocess(blankToUndefined, day.optional());
/** The largest amount a numeric(12,2) column can hold. */
export const MAX_MONEY = 9_999_999_999.99;

export const optionalMoney = z.preprocess(
  (v) => {
    const b = blankToUndefined(v);
    return typeof b === "string" ? Number(b) : b;
  },
  z
    .number({ message: "Enter a number" })
    .min(0, "Cannot be negative")
    .max(MAX_MONEY, "Cannot be more than 9,999,999,999.99")
    .optional(),
);
const optionalInt = (min: number, max: number) =>
  z.preprocess(
    (v) => {
      const b = blankToUndefined(v);
      return typeof b === "string" ? Number(b) : b;
    },
    z.number({ message: "Enter a number" }).int().min(min).max(max).optional(),
  );
const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess(blankToUndefined, z.enum(values).optional());

export const policyInputSchema = z.object({
  clientId: z.uuid({ message: "Choose a client" }),
  vehicle: vehicleInputSchema.nullable().optional(),
  dueDate: z.string({ message: "Due date is required" }).pipe(day),
  policyType: optionalEnum(POLICY_TYPES),
  lob: optionalText,
  insurer: optionalText,
  product: optionalText,
  subProduct: optionalText,
  policyNo: optionalText,
  proposalNo: optionalText,
  loginDate: optionalDay,
  issuanceDate: optionalDay,
  startDate: optionalDay,
  endDate: optionalDay,
  netPremium: optionalMoney,
  gstAmt: optionalMoney,
  grossPremium: optionalMoney,
  sumAssured: optionalMoney,
  odPremium: optionalMoney,
  tpPremium: optionalMoney,
  ncbPercent: optionalInt(0, 100),
  commissionBasedOn: optionalText,
  creditedPremium: optionalMoney,
  paymentMode: optionalText,
  premiumPaymentMode: optionalText,
  premiumPaymentTerm: optionalInt(0, 100),
  policyTerm: optionalInt(0, 100),
  associateCode: optionalText,
  associateName: optionalText,
  rmSaName: optionalText,
  bmName: optionalText,
  policyCopyStatus: optionalText,
  issueStatus: optionalText,
  renewalStatus: optionalEnum(RENEWAL_STATUSES),
  notes: optionalText,
  refName: optionalText,
  refMobile: optionalText,
  intermediaryName: optionalText,
});
export type PolicyInput = z.infer<typeof policyInputSchema>;

export const followUpInputSchema = z
  .object({
    date: z.preprocess(blankToUndefined, day.optional()).transform((d) => d ?? todayIso()),
    note: optionalText,
    outcome: optionalEnum(OUTCOMES),
    nextReminderDate: optionalDay,
  })
  .superRefine((value, ctx) => {
    if (value.nextReminderDate && value.nextReminderDate < value.date) {
      ctx.addIssue({
        code: "custom",
        path: ["nextReminderDate"],
        message: "Reminder cannot be before the follow-up date",
      });
    }
  });
export type FollowUpInput = z.infer<typeof followUpInputSchema>;
