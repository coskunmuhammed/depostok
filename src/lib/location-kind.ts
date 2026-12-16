import type { Prisma } from '@prisma/client';

// What a shelf is for. A quarantine shelf holds damaged or held stock: the till never sells from it and it is
// not counted as sellable stock.

export type ShelfPurpose = 'GENERAL' | 'QUARANTINE';

export const SHELF_PURPOSES: { value: ShelfPurpose; label: string }[] = [
  { value: 'GENERAL', label: 'Normal raf (satılabilir)' },
  { value: 'QUARANTINE', label: 'Karantina (satılamaz)' },
];

interface ShelfFlags {
  isQuarantine?: boolean | null;
  isSellable?: boolean | null;
  locationPurpose?: string | null;
}

// The return lookup, the overview and the stock screen already treat either column as quarantine, so either counts
// here too.
export function isQuarantineLocation(location: ShelfFlags) {
  return location.isQuarantine === true || location.locationPurpose === 'QUARANTINE';
}

/** A shelf the till may sell from and sound goods may be put on. */
export function isSaleShelf(location: ShelfFlags) {
  return location.isSellable !== false && !isQuarantineLocation(location);
}

/** Prisma filter for a warehouse's quarantine shelves, matching `isQuarantineLocation`. */
export const QUARANTINE_LOCATION_WHERE = {
  OR: [{ isQuarantine: true }, { locationPurpose: 'QUARANTINE' }],
} satisfies Prisma.LocationWhereInput;

/** Prisma filter for a shelf the till sells from, matching `isSaleShelf`: sellable and not quarantine. */
export const SALE_SHELF_WHERE = {
  isSellable: true,
  NOT: QUARANTINE_LOCATION_WHERE,
} satisfies Prisma.LocationWhereInput;

/** The columns a new shelf of `purpose` is written with. */
export function shelfPurposeColumns(purpose: ShelfPurpose) {
  return purpose === 'QUARANTINE'
    ? { locationPurpose: 'QUARANTINE', isQuarantine: true, isSellable: false }
    : { locationPurpose: 'GENERAL', isQuarantine: false, isSellable: true };
}
