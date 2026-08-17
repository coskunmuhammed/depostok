-- CreateTable
CREATE TABLE "PosTestRun" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT,
    "environment" TEXT NOT NULL DEFAULT 'DEVELOPMENT',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'RUNNING',
    "total" INTEGER NOT NULL DEFAULT 0,
    "passed" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "warnings" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PosTestRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PosTestResult" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "testCode" TEXT NOT NULL,
    "testName" TEXT NOT NULL,
    "expected" TEXT,
    "actual" TEXT,
    "status" TEXT NOT NULL,
    "durationMs" INTEGER NOT NULL DEFAULT 0,
    "errorCode" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PosTestResult_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PosTestRun_tenantId_idx" ON "PosTestRun"("tenantId");

-- CreateIndex
CREATE INDEX "PosTestResult_runId_idx" ON "PosTestResult"("runId");

-- AddForeignKey
ALTER TABLE "PosTestRun" ADD CONSTRAINT "PosTestRun_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosTestRun" ADD CONSTRAINT "PosTestRun_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PosTestResult" ADD CONSTRAINT "PosTestResult_runId_fkey" FOREIGN KEY ("runId") REFERENCES "PosTestRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
