import { z } from "zod";
import { normalizeMobile, normalizeRegNo, tenDigitMobile } from "./normalize";

/** Optional text: trimmed, and an empty string counts as "not given". */
export const optionalText = z
  .string()
  .nullish() // null means "clear it", like an empty string
  .transform((v) => {
    const t = v?.trim();
    return t ? t : undefined;
  });

export const optionalMobile = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (!v || normalizeMobile(v) === "") return undefined;
    const ten = tenDigitMobile(v);
    if (!ten) {
      ctx.addIssue({ code: "custom", message: "Enter a 10 digit mobile number" });
      return z.NEVER;
    }
    return ten;
  });

const optionalEmail = optionalText.refine(
  (v) => v === undefined || z.email().safeParse(v).success,
  {
    message: "Enter a valid email address",
  },
);

export const clientInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(200, "Name is too long (max 200)"),
  mobile: optionalMobile,
  altMobile: optionalMobile,
  email: optionalEmail,
  address: optionalText,
  notes: optionalText,
});
export type ClientInput = z.infer<typeof clientInputSchema>;

export const vehicleInputSchema = z
  .object({
    regNo: z.string().optional(),
    makeModel: optionalText,
    make: optionalText,
    model: optionalText,
    variant: optionalText,
    regDate: z.string().optional(),
    regYear: z.number().int().min(1900).max(2100).optional(),
    fuel: optionalText,
    ccGvw: optionalText,
    seating: z.number().int().min(1).max(100).optional(),
    engineNo: optionalText,
    chassisNo: optionalText,
    kind: optionalText,
  })
  .transform(({ regNo, ...rest }) => {
    const out: typeof rest & { regNo?: string; regNote?: string } = { ...rest };
    const raw = regNo?.trim() ?? "";
    // "NEW MUMBAI MH 47" means "not registered yet": keep the text, never match vehicles on it.
    if (raw.toLowerCase().startsWith("new ")) out.regNote = raw;
    else {
      const normalized = raw ? normalizeRegNo(raw) : null;
      if (normalized) out.regNo = normalized;
    }
    return out;
  });
export type VehicleInput = z.infer<typeof vehicleInputSchema>;
