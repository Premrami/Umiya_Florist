import { describe, expect, it } from 'vitest';
import { paiseToRupeesInput, quotationTotalPaise, rupeesToPaise } from '../src/lib/studio-money';
import { specs } from '../src/lib/modules';

describe('Studio rupee inputs', () => {
  it.each([
    ['15000', 1500000],
    ['15000.25', 1500025],
    ['0.29', 29],
    ['.5', 50],
    ['0', 0],
    ['10000000000', 1000000000000],
  ])('converts %s to exact integer paise', (input, expected) => {
    expect(rupeesToPaise(input)).toBe(expected);
    expect(rupeesToPaise(paiseToRupeesInput(expected))).toBe(expected);
  });
  it.each(['', ' ', '1.001', '1e3', '15,000', '-1', '10000000000.01', 'Infinity'])(
    'rejects invalid amount %s',
    (input) => expect(() => rupeesToPaise(input)).toThrow(),
  );
  it('supports signed adjustments and preserves blank prices', () => {
    expect(rupeesToPaise('-25.75', -1e12)).toBe(-2575);
    expect(paiseToRupeesInput(null)).toBe('');
    expect(paiseToRupeesInput(1500025)).toBe('15000.25');
    expect(paiseToRupeesInput(0)).toBe('0.00');
  });
  it('computes exact quotation totals and rejects unsafe amounts or invalid quantities', () => {
    expect(
      quotationTotalPaise([
        { quantity: 3, unit_price: 29 },
        { quantity: 2, unit_price: 1500000 },
      ]),
    ).toBe(3000087);
    expect(() => quotationTotalPaise([{ quantity: 10000, unit_price: 1e12 }])).toThrow();
    expect(() => quotationTotalPaise([{ quantity: 0, unit_price: 100 }])).toThrow();
  });
  it('marks admin money fields without changing integer API validation', () => {
    for (const [module, key] of [
      ['events', 'agreed_amount'],
      ['subscriptions', 'daily_amount'],
      ['deliveries', 'amount'],
      ['catalog', 'price'],
      ['inventory', 'unit_cost'],
      ['settings', 'private.default_delivery_charge'],
    ]) {
      const field = specs[module].fields.find((f) => f.key === key);
      expect(field?.type).toBe('money');
      expect(field?.label).toContain('₹');
    }
  });
});
