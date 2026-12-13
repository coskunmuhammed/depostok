ALTER TABLE "User" ADD COLUMN "pinHash" TEXT;

ALTER TABLE "ManagerApproval" ADD COLUMN "requestedById" TEXT,
ADD COLUMN "consumedAt" TIMESTAMP(3);
