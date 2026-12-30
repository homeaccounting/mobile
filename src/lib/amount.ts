// At most two decimals (all supported currencies have two), so "1,234" typed with a
// thousands separator is refused instead of being read as 1.234.
const AMOUNT = /^-?(\d+([.,]\d{0,2})?|[.,]\d{1,2})$/;

/** Reads a typed amount with a dot or a comma as the decimal separator; null if it isn't one. */
export function parseAmount(input: string): number | null {
  const compact = input.replace(/\s/g, '').replace('−', '-');
  return AMOUNT.test(compact) ? Number(compact.replace(',', '.')) : null;
}
