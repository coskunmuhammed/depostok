-- CreateEnum
CREATE TYPE "FiscalJobKind" AS ENUM ('SALE', 'REFUND');

-- CreateEnum
CREATE TYPE "FiscalJobStatus" AS ENUM ('PENDING', 'SENDING', 'DONE', 'FAILED', 'UNKNOWN', 'PAID', 'NEEDS_NUMBER', 'CANCELLED');

-- CreateTable
CREATE TABLE "FiscalDevice" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "registerId" TEXT NOT NULL,
    "serialNo" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FiscalDevice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FiscalJob" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "kind" "FiscalJobKind" NOT NULL,
    "status" "FiscalJobStatus" NOT NULL DEFAULT 'PENDING',
    "saleId" TEXT NOT NULL,
    "returnId" TEXT,
    "amount" DECIMAL(12,2),
    "documentId" TEXT,
    "cardPayment" JSONB,
    "lastError" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "claimedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FiscalJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FiscalDocument" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "receiptNo" TEXT NOT NULL,
    "zNo" INTEGER NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "vatTotal" DECIMAL(12,2),
    "cashTotal" DECIMAL(12,2) NOT NULL,
    "cardTotal" DECIMAL(12,2) NOT NULL,
    "cardPayment" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FiscalDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FiscalZReport" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "zNo" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "deviceTotals" JSONB NOT NULL,
    "ownTotals" JSONB NOT NULL,
    "differences" JSONB NOT NULL,
    "matched" BOOLEAN NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FiscalZReport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FiscalDevice_registerId_serialNo_key" ON "FiscalDevice"("registerId", "serialNo");
CREATE UNIQUE INDEX "FiscalDevice_one_active_per_register" ON "FiscalDevice"("registerId") WHERE "isActive";

-- CreateIndex
CREATE INDEX "FiscalDevice_tenantId_idx" ON "FiscalDevice"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "FiscalJob_returnId_key" ON "FiscalJob"("returnId");

-- CreateIndex
CREATE INDEX "FiscalJob_tenantId_status_idx" ON "FiscalJob"("tenantId", "status");

-- CreateIndex
CREATE INDEX "FiscalJob_saleId_idx" ON "FiscalJob"("saleId");

-- CreateIndex
CREATE UNIQUE INDEX "FiscalDocument_saleId_key" ON "FiscalDocument"("saleId");

-- CreateIndex
CREATE INDEX "FiscalDocument_tenantId_idx" ON "FiscalDocument"("tenantId");

-- CreateIndex
CREATE INDEX "FiscalDocument_deviceId_zNo_idx" ON "FiscalDocument"("deviceId", "zNo");

-- CreateIndex
CREATE UNIQUE INDEX "FiscalDocument_deviceId_receiptNo_key" ON "FiscalDocument"("deviceId", "receiptNo");

-- CreateIndex
CREATE INDEX "FiscalZReport_tenantId_idx" ON "FiscalZReport"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "FiscalZReport_deviceId_zNo_key" ON "FiscalZReport"("deviceId", "zNo");

-- AddForeignKey
ALTER TABLE "FiscalDevice" ADD CONSTRAINT "FiscalDevice_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiscalDevice" ADD CONSTRAINT "FiscalDevice_registerId_fkey" FOREIGN KEY ("registerId") REFERENCES "CashRegister"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiscalJob" ADD CONSTRAINT "FiscalJob_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiscalJob" ADD CONSTRAINT "FiscalJob_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "FiscalDevice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiscalJob" ADD CONSTRAINT "FiscalJob_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiscalJob" ADD CONSTRAINT "FiscalJob_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "SalesReturn"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiscalDocument" ADD CONSTRAINT "FiscalDocument_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiscalDocument" ADD CONSTRAINT "FiscalDocument_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "FiscalDevice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiscalDocument" ADD CONSTRAINT "FiscalDocument_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiscalZReport" ADD CONSTRAINT "FiscalZReport_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FiscalZReport" ADD CONSTRAINT "FiscalZReport_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "FiscalDevice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- One open device conversation per register: a second sale would need a second receipt while the first is unresolved.
CREATE UNIQUE INDEX "Sale_one_awaiting_fiscal_per_register" ON "Sale"("registerId") WHERE "status" = 'AWAITING_FISCAL';

-- A fiscal document mirrors what the device printed into its fiscal memory, which cannot be changed either.
CREATE OR REPLACE FUNCTION prevent_fiscal_document_mutation() RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Mali belge kayıtları değiştirilemez veya silinemez.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_protect_fiscal_document_mutation
    BEFORE UPDATE OR DELETE ON "FiscalDocument"
    FOR EACH ROW EXECUTE FUNCTION prevent_fiscal_document_mutation();

GRANT SELECT, INSERT, UPDATE, DELETE ON "FiscalDevice" TO "didim_app_user";
ALTER TABLE "FiscalDevice" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FiscalDevice" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy_FiscalDevice" ON "FiscalDevice"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

GRANT SELECT, INSERT, UPDATE, DELETE ON "FiscalJob" TO "didim_app_user";
ALTER TABLE "FiscalJob" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FiscalJob" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy_FiscalJob" ON "FiscalJob"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

GRANT SELECT, INSERT, UPDATE, DELETE ON "FiscalDocument" TO "didim_app_user";
ALTER TABLE "FiscalDocument" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FiscalDocument" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy_FiscalDocument" ON "FiscalDocument"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));

GRANT SELECT, INSERT, UPDATE, DELETE ON "FiscalZReport" TO "didim_app_user";
ALTER TABLE "FiscalZReport" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "FiscalZReport" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation_policy_FiscalZReport" ON "FiscalZReport"
  FOR ALL
  TO "didim_app_user"
  USING ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''))
  WITH CHECK ("tenantId" = NULLIF(current_setting('app.current_tenant_id', true), ''));
