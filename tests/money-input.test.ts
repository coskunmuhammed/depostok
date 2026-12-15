// Intent (the ask): a money box given "152,50" saves 152,50 or refuses the entry, and never saves 15250.
// This file owns which typed texts a money box takes as an amount and which it refuses.
import { describe, it, expect } from 'vitest';
import { parseMoneyInput } from '@/lib/utils/currency-parser';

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
});
