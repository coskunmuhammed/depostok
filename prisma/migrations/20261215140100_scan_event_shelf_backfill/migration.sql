-- Scans made before "DraftScanEvent"."locationId" existed carry no shelf, so undoing one would look
-- for the product's line without a shelf. Where the product has exactly one line in its draft, every
-- active scan of it was counted on that line and takes that line's shelf. Where it has lines on two
-- or more shelves the scan's shelf cannot be known and stays empty: undo then takes the piece off the
-- product's line without a shelf if the draft has one, and otherwise refuses (see undoLastScanEvent).
DO $$
BEGIN
    -- Both tables force row level security. A migration account that does not bypass it would see no
    -- rows and mark this migration applied with nothing filled in; with row_security off PostgreSQL
    -- raises an error instead.
    PERFORM set_config('row_security', 'off', true);

    UPDATE "DraftScanEvent" AS e
       SET "locationId" = i."locationId"
      FROM "OperationDraftItem" AS i
     WHERE e."isReversed" = false
       AND e."locationId" IS NULL
       AND i."draftId" = e."draftId"
       AND i."variantId" = e."variantId"
       AND (SELECT count(*) FROM "OperationDraftItem" AS other
             WHERE other."draftId" = e."draftId" AND other."variantId" = e."variantId") = 1;
END
$$;
