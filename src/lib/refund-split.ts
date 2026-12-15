/** One way a sale was paid: cash, another payment type such as a card, one gift card, or points. */
export interface PaidPart {
  key: string;
  amount: number;
}

export interface RefundShare {
  key: string;
  /** What this part gets back from the last refund. */
  amount: number;
  /** What this part got back from the sale's earlier refunds. */
  before: number;
}

/**
 * Splits the last of a sale's refunds over what paid for the sale, in proportion and in whole kuruş.
 *
 * The earlier refunds are split first, in the order they were taken, each on the sale's running refund
 * total. So returns taken in any number of steps add up to exactly what each part paid, and no part
 * gets back more than it paid. A kuruş that does not divide goes to the part furthest behind its
 * proportional share. A refund beyond what the sale was paid goes to `overflowKey`.
 */
export function splitLastRefund(parts: PaidPart[], refunds: number[], overflowKey: string): RefundShare[] {
  // A part paid below zero counts as nothing: with every part at zero or above, the parts' room adds up
  // to what is left to refund, which is what lets the kuruş loops below end.
  const paid = parts.map((p) => Math.max(0, Math.round(p.amount * 100)));
  const total = paid.reduce((sum, p) => sum + p, 0);
  const overflow = parts.findIndex((p) => p.key === overflowKey);
  const given = paid.map(() => 0);
  let before = [...given];
  let shares = paid.map(() => 0);
  let refunded = 0;

  for (const refund of refunds) {
    before = [...given];
    const asked = Math.round(refund * 100);
    const within = Math.max(0, Math.min(asked, total - refunded));
    refunded += within;
    // A part is owed paid × refunded / total in all; `owed` is what it is still owed, in kuruş × total,
    // so the arithmetic stays in whole numbers.
    const owed = paid.map((p, i) => p * refunded - given[i] * total);
    const room = paid.map((p, i) => p - given[i]);
    shares = owed.map((o, i) => Math.min(room[i], Math.max(0, Math.floor(o / total))));

    const behind = (i: number) => owed[i] - shares[i] * total;
    const order = paid.map((_, i) => i).sort((a, b) => behind(b) - behind(a) || a - b);
    // The parts' room adds up to at least `within`, so a kuruş short always has a part to go to. A pass
    // that moves no kuruş would loop forever inside the return's transaction, so it stops with an error.
    let left = within - shares.reduce((sum, s) => sum + s, 0);
    while (left > 0) {
      const was = left;
      for (const i of order) {
        if (left > 0 && shares[i] < room[i]) {
          shares[i] += 1;
          left -= 1;
        }
      }
      if (left === was) throw new Error('Refund split: no part has room for the rest of the refund');
    }
    while (left < 0) {
      const was = left;
      for (const i of [...order].reverse()) {
        if (left < 0 && shares[i] > 0) {
          shares[i] -= 1;
          left += 1;
        }
      }
      if (left === was) throw new Error('Refund split: no share to take the extra kuruş back from');
    }
    shares.forEach((s, i) => (given[i] += s));
    if (asked > within && overflow >= 0) shares[overflow] += asked - within;
  }

  return parts.map((p, i) => ({ key: p.key, amount: shares[i] / 100, before: before[i] / 100 }));
}
