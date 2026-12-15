// Intent (the ask): a money box given "152,50" saves 152,50 or refuses the entry, and never saves 15250.
// This file owns which typed texts a money box takes as an amount and which it refuses.
import { describe, it, expect } from 'vitest';
import { parseMoneyInput, UNIT_PRICE_DECIMALS } from '@/lib/utils/currency-parser';

describe('parseMoneyInput', () => {
  it('reads a comma or a dot with up to two decimals as the amount typed', () => {
    expect(parseMoneyInput('152,50')).toBe(152.5);
    expect(parseMoneyInput('152.50')).toBe(152.5);
    expect(parseMoneyInput('152,5')).toBe(152.5);
    expect(parseMoneyInput('152')).toBe(152);
    expect(parseMoneyInput(' 0,05 ')).toBe(0.05);
  });

  it('refuses a grouped, negative or unfinished amount rather than reading it another way', () => {
    for (const text of ['1.234,50', '1,234.50', '15,250', '1.000', '-5', '152,', ',50', '12 50', 'abc', '']) {
      expect(parseMoneyInput(text), text).toBeNull();
    }
  });

  // The project's decision of 13 December 2026: every price on a supplier's invoice can be entered, below a kuruş too.
  it('reads a unit price below a kuruş typed after a comma, and still refuses it after a dot', () => {
    expect(parseMoneyInput('2,125', UNIT_PRICE_DECIMALS)).toBe(2.125);
    expect(parseMoneyInput('33,3355', UNIT_PRICE_DECIMALS)).toBe(33.3355);
    expect(parseMoneyInput('152,50', UNIT_PRICE_DECIMALS)).toBe(152.5);
    for (const text of ['2.125', '2,12345', '1.234,50', '1,234.50']) {
      expect(parseMoneyInput(text, UNIT_PRICE_DECIMALS), text).toBeNull();
    }
  });
});
