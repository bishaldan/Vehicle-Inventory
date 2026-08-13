-- CreateEnum
CREATE TYPE "VehicleAssignmentStatus" AS ENUM ('ACTIVE', 'RELEASED');

-- CreateEnum
CREATE TYPE "AgreementStatus" AS ENUM ('PENDING_SIGNATURE', 'SIGNED');

-- CreateEnum
CREATE TYPE "InspectionType" AS ENUM ('CHECKOUT', 'RETURN');

-- CreateEnum
CREATE TYPE "LateChargeStatus" AS ENUM ('PENDING', 'PAID', 'DEDUCTED_FROM_DEPOSIT', 'WAIVED');

-- CreateEnum
CREATE TYPE "DepositStatus" AS ENUM ('HELD', 'DEDUCTION_PROPOSED', 'REFUND_PENDING', 'PARTIALLY_REFUNDED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "DepositDeductionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "vehicle_assignments" (
    "id" UUID NOT NULL,
    "bookingId" UUID NOT NULL,
    "vehicleId" UUID NOT NULL,
    "assignedById" UUID NOT NULL,
    "status" "VehicleAssignmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "reason" TEXT,
    "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "releasedAt" TIMESTAMP(3),

    CONSTRAINT "vehicle_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rental_agreements" (
    "id" UUID NOT NULL,
    "bookingId" UUID NOT NULL,
    "status" "AgreementStatus" NOT NULL DEFAULT 'PENDING_SIGNATURE',
    "termsVersion" TEXT NOT NULL,
    "termsSnapshot" TEXT NOT NULL,
    "customerSignatureName" TEXT,
    "signatureData" TEXT,
    "signedAt" TIMESTAMP(3),
    "signedIpAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rental_agreements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicle_inspections" (
    "id" UUID NOT NULL,
    "bookingId" UUID NOT NULL,
    "vehicleId" UUID NOT NULL,
    "completedById" UUID NOT NULL,
    "inspectionType" "InspectionType" NOT NULL,
    "odometerKm" DECIMAL(12,1) NOT NULL,
    "fuelPercentage" INTEGER,
    "batteryPercentage" INTEGER,
    "conditionNotes" TEXT,
    "energyExceptionReason" TEXT,
    "evidence" JSONB NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicle_inspections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "late_charges" (
    "id" UUID NOT NULL,
    "bookingId" UUID NOT NULL,
    "status" "LateChargeStatus" NOT NULL DEFAULT 'PENDING',
    "lateHours" DECIMAL(10,2) NOT NULL,
    "chargedDays" INTEGER NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" "Currency" NOT NULL,
    "waivedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "late_charges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deposit_accounts" (
    "id" UUID NOT NULL,
    "bookingId" UUID NOT NULL,
    "status" "DepositStatus" NOT NULL DEFAULT 'HELD',
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" "Currency" NOT NULL,
    "refundedAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deposit_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deposit_deductions" (
    "id" UUID NOT NULL,
    "depositAccountId" UUID NOT NULL,
    "proposedById" UUID NOT NULL,
    "reviewedById" UUID,
    "status" "DepositDeductionStatus" NOT NULL DEFAULT 'PENDING',
    "amount" DECIMAL(12,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "evidence" JSONB,
    "reviewNotes" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deposit_deductions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "vehicle_assignments_bookingId_status_idx" ON "vehicle_assignments"("bookingId", "status");

-- CreateIndex
CREATE INDEX "vehicle_assignments_vehicleId_status_idx" ON "vehicle_assignments"("vehicleId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "rental_agreements_bookingId_key" ON "rental_agreements"("bookingId");

-- CreateIndex
CREATE INDEX "vehicle_inspections_vehicleId_completedAt_idx" ON "vehicle_inspections"("vehicleId", "completedAt");

-- CreateIndex
CREATE UNIQUE INDEX "vehicle_inspections_bookingId_inspectionType_key" ON "vehicle_inspections"("bookingId", "inspectionType");

-- CreateIndex
CREATE INDEX "late_charges_bookingId_status_idx" ON "late_charges"("bookingId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "deposit_accounts_bookingId_key" ON "deposit_accounts"("bookingId");

-- CreateIndex
CREATE INDEX "deposit_accounts_status_createdAt_idx" ON "deposit_accounts"("status", "createdAt");

-- CreateIndex
CREATE INDEX "deposit_deductions_depositAccountId_status_idx" ON "deposit_deductions"("depositAccountId", "status");

-- CreateIndex
CREATE INDEX "deposit_deductions_status_createdAt_idx" ON "deposit_deductions"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "vehicle_assignments" ADD CONSTRAINT "vehicle_assignments_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_assignments" ADD CONSTRAINT "vehicle_assignments_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_assignments" ADD CONSTRAINT "vehicle_assignments_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rental_agreements" ADD CONSTRAINT "rental_agreements_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_inspections" ADD CONSTRAINT "vehicle_inspections_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_inspections" ADD CONSTRAINT "vehicle_inspections_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "vehicles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicle_inspections" ADD CONSTRAINT "vehicle_inspections_completedById_fkey" FOREIGN KEY ("completedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "late_charges" ADD CONSTRAINT "late_charges_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposit_accounts" ADD CONSTRAINT "deposit_accounts_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposit_deductions" ADD CONSTRAINT "deposit_deductions_depositAccountId_fkey" FOREIGN KEY ("depositAccountId") REFERENCES "deposit_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposit_deductions" ADD CONSTRAINT "deposit_deductions_proposedById_fkey" FOREIGN KEY ("proposedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deposit_deductions" ADD CONSTRAINT "deposit_deductions_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
