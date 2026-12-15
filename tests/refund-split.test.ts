// Intent (the task's ask): a return of a sale paid with a gift card or points puts the share they paid
// back on the card and the points account. Each way of paying gets back its share, never more than it paid.
import { describe, it, expect } from 'vitest';
import { splitLastRefund } from '@/lib/refund-split';

const parts = [
  { key: 'CASH', amount: 200 },
  { key: 'GIFT_CARD:kart', amount: 300 },
];

describe('splitting a refund over the ways a sale was paid', () => {
  it('gives a refund beyond what the sale was paid to the money, never to the gift card', () => {
    // A 500,00 sale whose return was priced at 600,00 (a cart discount the return price did not carry).
    expect(splitLastRefund(parts, [600], 'CASH')).toEqual([
      { key: 'CASH', amount: 300, before: 0 },
      { key: 'GIFT_CARD:kart', amount: 300, before: 0 },
    ]);
    // The second return of the same sale finds the gift card already paid back in full.
    expect(splitLastRefund(parts, [250, 350], 'CASH')).toEqual([
      { key: 'CASH', amount: 200, before: 100 },
      { key: 'GIFT_CARD:kart', amount: 150, before: 150 },
    ]);
  });
});
