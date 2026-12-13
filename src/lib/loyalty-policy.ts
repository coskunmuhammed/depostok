/** Shared with the till screen, so it has no server imports. */
export interface LoyaltyPolicyConfig {
  earnRate: number; // 0.01 = 1 point per 100 TRY paid
  redeemRate: number; // TRY one point pays for
}

export const DEFAULT_LOYALTY_POLICY: LoyaltyPolicyConfig = {
  earnRate: 0.01,
  redeemRate: 1.0,
};
