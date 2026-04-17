-- CreateTable
CREATE TABLE "FacilityNode" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "region" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'operational',
    "congestionLevel" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "processingTimeHours" DOUBLE PRECISION NOT NULL DEFAULT 24,
    "capacity" INTEGER NOT NULL DEFAULT 0,
    "utilization" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "source" TEXT NOT NULL DEFAULT 'manual',
    "sourceId" TEXT,
    "discoveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastVerified" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FacilityNode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LogisticsEdge" (
    "id" TEXT NOT NULL,
    "fromNodeId" TEXT NOT NULL,
    "toNodeId" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "distanceKm" DOUBLE PRECISION NOT NULL,
    "baseDurationHours" DOUBLE PRECISION NOT NULL,
    "currentDurationHours" DOUBLE PRECISION NOT NULL,
    "baseCostUsd" DOUBLE PRECISION NOT NULL,
    "currentCostUsd" DOUBLE PRECISION NOT NULL,
    "reliability" DOUBLE PRECISION NOT NULL DEFAULT 0.9,
    "congestionLevel" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "riskScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "capacity" INTEGER NOT NULL DEFAULT 0,
    "activeDisruptions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "source" TEXT NOT NULL DEFAULT 'manual',
    "discoveredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LogisticsEdge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DiscoveryRun" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'running',
    "region" TEXT,
    "facilityType" TEXT,
    "nodesFound" INTEGER NOT NULL DEFAULT 0,
    "nodesCreated" INTEGER NOT NULL DEFAULT 0,
    "edgesCreated" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "DiscoveryRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FacilityNode_type_idx" ON "FacilityNode"("type");

-- CreateIndex
CREATE INDEX "FacilityNode_country_idx" ON "FacilityNode"("country");

-- CreateIndex
CREATE INDEX "FacilityNode_region_idx" ON "FacilityNode"("region");

-- CreateIndex
CREATE INDEX "FacilityNode_source_idx" ON "FacilityNode"("source");

-- CreateIndex
CREATE INDEX "FacilityNode_sourceId_idx" ON "FacilityNode"("sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "FacilityNode_source_sourceId_key" ON "FacilityNode"("source", "sourceId");

-- CreateIndex
CREATE INDEX "LogisticsEdge_fromNodeId_idx" ON "LogisticsEdge"("fromNodeId");

-- CreateIndex
CREATE INDEX "LogisticsEdge_toNodeId_idx" ON "LogisticsEdge"("toNodeId");

-- CreateIndex
CREATE INDEX "LogisticsEdge_mode_idx" ON "LogisticsEdge"("mode");

-- CreateIndex
CREATE UNIQUE INDEX "LogisticsEdge_fromNodeId_toNodeId_mode_key" ON "LogisticsEdge"("fromNodeId", "toNodeId", "mode");

-- CreateIndex
CREATE INDEX "DiscoveryRun_source_idx" ON "DiscoveryRun"("source");

-- CreateIndex
CREATE INDEX "DiscoveryRun_status_idx" ON "DiscoveryRun"("status");

-- AddForeignKey
ALTER TABLE "LogisticsEdge" ADD CONSTRAINT "LogisticsEdge_fromNodeId_fkey" FOREIGN KEY ("fromNodeId") REFERENCES "FacilityNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LogisticsEdge" ADD CONSTRAINT "LogisticsEdge_toNodeId_fkey" FOREIGN KEY ("toNodeId") REFERENCES "FacilityNode"("id") ON DELETE CASCADE ON UPDATE CASCADE;
