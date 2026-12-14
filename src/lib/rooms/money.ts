// Money is stored as integer paise (spec §7). These helpers only format and parse; they never use floats.

const ZERO = BigInt(0);
const HUNDRED = BigInt(100);

const rupeeFormat = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });

/** 650000 → "₹6,500"; 650050 → "₹6,500.50"; 12500000 → "₹1,25,000". */
export function formatInr(minor: number | bigint): string {
  const total = BigInt(minor);
  const negative = total < ZERO;
  const abs = negative ? -total : total;
  const rupees = abs / HUNDRED;
  const paise = abs % HUNDRED;
  const text = rupeeFormat.format(rupees) + (paise === ZERO ? "" : `.${paise.toString().padStart(2, "0")}`);
  return `${negative ? "-" : ""}₹${text}`;
}

const RUPEES = /^(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.(\d{1,2}))?$/;

/** "7,500.01" → 750001. Returns null for anything that is not a non-negative rupee amount with at most 2 decimals. */
export function rupeesToMinor(input: string): number | null {
  const s = input.trim();
  const m = RUPEES.exec(s);
  if (!m) return null;
  const [whole] = s.split(".");
  const paise = (m[1] ?? "").padEnd(2, "0");
  const value = Number(whole.replaceAll(",", "")) * 100 + Number(paise || "0");
  return Number.isSafeInteger(value) ? value : null;
}
