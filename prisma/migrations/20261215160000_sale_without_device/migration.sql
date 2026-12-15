-- A sale saved on a register with a fiscal device without being sent to it, and the number of the document
-- written elsewhere for it, when there is one.
ALTER TABLE "Sale"
    ADD COLUMN "withoutDevice" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "externalDocumentNo" TEXT;
