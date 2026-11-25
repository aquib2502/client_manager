const isDigit = (ch: string) => ch >= "0" && ch <= "9";
const digitsOf = (s: string) => [...s].filter(isDigit).join("");

/** Trim and drop spaces, hyphens, dots and brackets. Keeps a leading "+" and leading zeros. */
export function normalizeMobile(input: string): string {
  return [...input.trim()].filter((ch) => !" \t-.()".includes(ch)).join("");
}

/** Same number in any format gives the same key: the last 10 digits. Used for duplicate checks. */
export function mobileKey(input: string): string {
  return digitsOf(input).slice(-10);
}

function whatsappDigits(mobile: string): string | null {
  const normalized = normalizeMobile(mobile);
  let digits = digitsOf(normalized);
  if (digits.length < 7) return null;
  if (!normalized.startsWith("+")) {
    while (digits.startsWith("0")) digits = digits.slice(1);
    if (digits.length === 10) digits = `91${digits}`;
  }
  return digits;
}

export function whatsappUrl(mobile: string): string | null {
  const digits = whatsappDigits(mobile);
  return digits ? `https://wa.me/${digits}` : null;
}

export function telUrl(mobile: string): string | null {
  const normalized = normalizeMobile(mobile);
  return digitsOf(normalized).length >= 3 ? `tel:${normalized}` : null;
}

/** Vehicle registration: uppercase, no spaces or hyphens. Empty becomes null. */
export function normalizeRegNo(input: string): string | null {
  const cleaned = [...input.trim().toUpperCase()]
    .filter((ch) => ch !== " " && ch !== "-" && ch !== "\t")
    .join("");
  return cleaned === "" ? null : cleaned;
}
