CREATE TYPE "EInvoiceStatus" AS ENUM ('PENDING', 'ISSUED', 'CANCELLED');

CREATE TABLE "EInvoice" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "status" "EInvoiceStatus" NOT NULL DEFAULT 'PENDING',
    "provider" TEXT NOT NULL,
    "customer" JSONB NOT NULL,
    "number" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "EInvoice_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "EInvoice_saleId_key" ON "EInvoice"("saleId");
CREATE INDEX "EInvoice_tenantId_idx" ON "EInvoice"("tenantId");
ALTER TABLE "EInvoice" ADD CONSTRAINT "EInvoice_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EInvoice" ADD CONSTRAINT "EInvoice_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;

GRANT SELECT, INSERT, UPDATE, DELETE ON "EInvoice" TO "didim_app_user";
ALTER TABLE "EInvoice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "EInvoice" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy_EInvoice" ON "EInvoice"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

-- A business buyer documents a return with their own invoice.
ALTER TABLE "SalesReturn" ADD COLUMN "buyerInvoiceNo" TEXT;
