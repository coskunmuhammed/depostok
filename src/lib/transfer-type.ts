/**
 * The movement type of a transfer between two warehouses, by their types. The desktop transfer wizard
 * and the handheld shelf transfer both use it, so the same move is booked under the same type from either.
 */
export function transferMovementType(sourceType: string, targetType: string) {
  if (sourceType !== 'STORE' && targetType === 'STORE') return 'DEPO_TO_MAGAZA' as const;
  if (sourceType === 'STORE' && targetType !== 'STORE') return 'MAGAZA_TO_DEPO' as const;
  return 'INTER_LOCATION_TRANSFER' as const;
}
