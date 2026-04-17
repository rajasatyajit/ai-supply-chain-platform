-- AlterTable
ALTER TABLE "FacilityNode" ADD COLUMN     "altNames" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "canonicalHash" TEXT,
ADD COLUMN     "confidence" DOUBLE PRECISION NOT NULL DEFAULT 0.5;

-- CreateTable
CREATE TABLE "RouteGeometry" (
    "id" TEXT NOT NULL,
    "edgeId" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "polyline" JSONB NOT NULL,
    "simplifiedZ5" JSONB,
    "simplifiedZ9" JSONB,
    "source" TEXT NOT NULL,
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RouteGeometry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RouteGeometry_edgeId_key" ON "RouteGeometry"("edgeId");

-- CreateIndex
CREATE INDEX "RouteGeometry_mode_idx" ON "RouteGeometry"("mode");

-- CreateIndex
CREATE INDEX "FacilityNode_canonicalHash_idx" ON "FacilityNode"("canonicalHash");
