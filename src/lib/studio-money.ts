/** Studio forms use decimal rupees; API and database values remain integer paise. */
export const MAX_STUDIO_PAISE = 1_000_000_000_000;

export function rupeesToPaise(value: string, min = 0, max = MAX_STUDIO_PAISE): number {
  const match = /^(-?)(?:(\d+)(?:\.(\d{0,2}))?|\.(\d{1,2}))$/.exec(value.trim());
  if (!match) throw new Error('Enter a rupee amount with at most two decimal places.');
  const whole = Number(match[2] ?? '0');
  const fraction = Number((match[3] ?? match[4] ?? '').padEnd(2, '0'));
  const amount = (match[1] === '-' ? -1 : 1) * (whole * 100 + fraction);
  if (!Number.isSafeInteger(amount) || amount < min || amount > max)
    throw new Error('Enter an amount within the permitted range.');
  return amount === 0 ? 0 : amount;
}

export function paiseToRupeesInput(value: unknown): string {
  if (value == null || value === '') return '';
  const paise = Number(value);
  if (!Number.isSafeInteger(paise)) return '';
  return (paise / 100).toFixed(2);
}

/** Reject totals that cannot be represented exactly in the existing numeric API. */
export function quotationTotalPaise(items: { quantity: number; unit_price: number }[]): number {
  let total = 0;
  for (const item of items) {
    const amount = item.quantity * item.unit_price;
    if (
      !Number.isSafeInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 10000 ||
      !Number.isSafeInteger(item.unit_price) ||
      item.unit_price < 0 ||
      item.unit_price > MAX_STUDIO_PAISE ||
      !Number.isSafeInteger(amount) ||
      !Number.isSafeInteger(total + amount)
    )
      throw new Error('Enter valid quantities and a smaller quotation total.');
    total += amount;
  }
  return total;
}
