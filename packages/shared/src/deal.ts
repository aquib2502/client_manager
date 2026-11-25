import { z } from "zod";
import { MAX_MONEY, optionalDay, optionalMoney } from "./policy";
import { optionalMobile, optionalText, vehicleInputSchema } from "./schemas";

export const DEAL_STATUSES = ["in_stock", "sold"] as const;
export type DealStatus = (typeof DEAL_STATUSES)[number];

export const EXPENSE_CATEGORIES = ["Repair", "Paint", "Papers", "Transport", "Other"] as const;

const dealStatus = z.preprocess(
  (v) => (v === "" || v === null ? undefined : v),
  z.enum(DEAL_STATUSES).optional(),
);

/** The deal fields; the vehicle is optional here so edits can send only what changed. */
export const dealBaseSchema = z.object({
  vehicle: vehicleInputSchema.optional(),
  status: dealStatus,
  buyDate: optionalDay,
  buyPrice: optionalMoney,
  sellDate: optionalDay,
  sellPrice: optionalMoney,
  notes: optionalText,
  sellerClientId: z.preprocess(
    (v) => (v === "" || v === null ? undefined : v),
    z.uuid().optional(),
  ),
  sellerName: optionalText,
  sellerMobile: optionalMobile,
  buyerClientId: z.preprocess((v) => (v === "" || v === null ? undefined : v), z.uuid().optional()),
  buyerName: optionalText,
  buyerMobile: optionalMobile,
});

/** A new deal must say which vehicle it is about: registration number or make/model. */
export const dealInputSchema = dealBaseSchema.superRefine((deal, ctx) => {
  const v = deal.vehicle;
  if (!v || !(v.regNo || v.regNote || v.makeModel)) {
    ctx.addIssue({
      code: "custom",
      path: ["vehicle"],
      message: "Enter the registration number or make/model",
    });
  }
});
export type DealInput = z.infer<typeof dealInputSchema>;

const expenseAmount = z.preprocess(
  (v) => (typeof v === "string" && v.trim() !== "" ? Number(v) : v),
  z
    .number({ message: "Enter an amount" })
    .min(0, "Cannot be negative")
    .max(MAX_MONEY, "Cannot be more than 9,999,999,999.99"),
);

export const expenseInputSchema = z.object({
  amount: expenseAmount,
  date: optionalDay,
  category: optionalText,
  note: optionalText,
});
export type ExpenseInput = z.infer<typeof expenseInputSchema>;
