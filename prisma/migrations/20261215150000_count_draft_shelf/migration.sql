-- A count draft from the handheld count screen belongs to one count session and one shelf.
ALTER TABLE "OperationDraft" ADD COLUMN     "countSessionId" TEXT,
ADD COLUMN     "locationId" TEXT;

-- CreateIndex
CREATE INDEX "OperationDraft_countSessionId_idx" ON "OperationDraft"("countSessionId");

-- AddForeignKey
ALTER TABLE "OperationDraft" ADD CONSTRAINT "OperationDraft_countSessionId_fkey" FOREIGN KEY ("countSessionId") REFERENCES "CountSession"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperationDraft" ADD CONSTRAINT "OperationDraft_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "Location"("id") ON DELETE SET NULL ON UPDATE CASCADE;
