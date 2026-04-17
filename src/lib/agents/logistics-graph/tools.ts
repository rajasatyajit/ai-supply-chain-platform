import { tool } from 'ai';
import { z } from 'zod';
import { logisticsGraph } from '@/lib/graph/graph';

export const queryGraphStats = tool({
  description: 'Get current statistics about the logistics graph including node count, edge count, and average degree.',
  inputSchema: z.object({
    includeBreakdown: z.boolean().default(false).describe('Include breakdown by node/edge type'),
  }),
  execute: async (input) => {
    const stats = logisticsGraph.getStats();

    if (!input.includeBreakdown) {
      return { ...stats, queriedAt: new Date().toISOString() };
    }

    const allNodes = logisticsGraph.getAllNodes();
    const allEdges = logisticsGraph.getAllEdges();

    const nodesByType: Record<string, number> = {};
    for (const node of allNodes) {
      nodesByType[node.type] = (nodesByType[node.type] ?? 0) + 1;
    }

    const edgesByMode: Record<string, number> = {};
    for (const edge of allEdges) {
      edgesByMode[edge.mode] = (edgesByMode[edge.mode] ?? 0) + 1;
    }

    const nodesByStatus: Record<string, number> = {};
    for (const node of allNodes) {
      nodesByStatus[node.status] = (nodesByStatus[node.status] ?? 0) + 1;
    }

    return {
      ...stats,
      nodesByType,
      edgesByMode,
      nodesByStatus,
      queriedAt: new Date().toISOString(),
    };
  },
});

export const findFacility = tool({
  description: 'Look up a facility node in the logistics graph by ID or name.',
  inputSchema: z.object({
    facilityId: z.string().optional().describe('Exact facility node ID'),
    name: z.string().optional().describe('Facility name to search for (partial match)'),
    type: z.enum(['seaport', 'airport', 'rail_terminal', 'distribution_center', 'warehouse', 'inland_port', 'border_crossing']).optional().describe('Filter by facility type'),
  }),
  execute: async (input) => {
    if (input.facilityId) {
      const node = logisticsGraph.getNode(input.facilityId);
      return node
        ? { found: true, facility: node, queriedAt: new Date().toISOString() }
        : { found: false, facility: null, message: `No facility found with ID: ${input.facilityId}`, queriedAt: new Date().toISOString() };
    }

    const allNodes = logisticsGraph.getAllNodes();
    const matches = allNodes.filter(node => {
      if (input.name && !node.name.toLowerCase().includes(input.name.toLowerCase())) return false;
      if (input.type && node.type !== input.type) return false;
      return true;
    });

    return {
      found: matches.length > 0,
      facilities: matches.slice(0, 20),
      totalMatches: matches.length,
      queriedAt: new Date().toISOString(),
    };
  },
});

export const getConnections = tool({
  description: 'Get all incoming and outgoing connections (edges) for a facility node.',
  inputSchema: z.object({
    facilityId: z.string().describe('The facility node ID to get connections for'),
    direction: z.enum(['outgoing', 'incoming', 'both']).default('both').describe('Direction of connections to retrieve'),
  }),
  execute: async (input) => {
    const node = logisticsGraph.getNode(input.facilityId);
    if (!node) {
      return { found: false, message: `No facility found with ID: ${input.facilityId}`, queriedAt: new Date().toISOString() };
    }

    const outgoing = input.direction !== 'incoming' ? logisticsGraph.getOutgoingEdges(input.facilityId) : [];
    const incoming = input.direction !== 'outgoing' ? logisticsGraph.getIncomingEdges(input.facilityId) : [];

    return {
      found: true,
      facilityId: input.facilityId,
      facilityName: node.name,
      outgoingConnections: outgoing.map(e => ({
        edgeId: e.id,
        toNodeId: e.toNodeId,
        mode: e.mode,
        distanceKm: e.distanceKm,
        currentDurationHours: e.currentDurationHours,
        riskScore: e.riskScore,
        activeDisruptions: e.activeDisruptions,
      })),
      incomingConnections: incoming.map(e => ({
        edgeId: e.id,
        fromNodeId: e.fromNodeId,
        mode: e.mode,
        distanceKm: e.distanceKm,
        currentDurationHours: e.currentDurationHours,
        riskScore: e.riskScore,
        activeDisruptions: e.activeDisruptions,
      })),
      totalConnections: outgoing.length + incoming.length,
      queriedAt: new Date().toISOString(),
    };
  },
});

export const updateFacilityStatus = tool({
  description: 'Update the operational status and properties of a facility node in the logistics graph.',
  inputSchema: z.object({
    facilityId: z.string().describe('The facility node ID to update'),
    status: z.enum(['operational', 'degraded', 'congested', 'closed']).optional().describe('New operational status'),
    congestionLevel: z.number().min(0).max(1).optional().describe('New congestion level (0-1)'),
    processingTimeHours: z.number().min(0).optional().describe('Updated processing time in hours'),
    utilization: z.number().min(0).max(1).optional().describe('Updated utilization level (0-1)'),
    reason: z.string().describe('Reason for the status update'),
  }),
  execute: async (input) => {
    const node = logisticsGraph.getNode(input.facilityId);
    if (!node) {
      return { success: false, message: `No facility found with ID: ${input.facilityId}`, updatedAt: new Date().toISOString() };
    }

    const updates: Record<string, unknown> = {};
    if (input.status !== undefined) updates.status = input.status;
    if (input.congestionLevel !== undefined) updates.congestionLevel = input.congestionLevel;
    if (input.processingTimeHours !== undefined) updates.processingTimeHours = input.processingTimeHours;
    if (input.utilization !== undefined) updates.utilization = input.utilization;

    logisticsGraph.updateNode(input.facilityId, updates);

    const updatedNode = logisticsGraph.getNode(input.facilityId);

    return {
      success: true,
      facilityId: input.facilityId,
      previousStatus: node.status,
      currentStatus: updatedNode?.status ?? node.status,
      fieldsUpdated: Object.keys(updates),
      reason: input.reason,
      updatedAt: new Date().toISOString(),
    };
  },
});

export const applyDisruptionToGraph = tool({
  description: 'Apply disruption penalties to edges in the logistics graph, increasing duration, cost, and risk for affected routes.',
  inputSchema: z.object({
    disruptionId: z.string().describe('Unique identifier for the disruption event'),
    affectedEdgeIds: z.array(z.string()).describe('Edge IDs affected by the disruption'),
    penaltyMultiplier: z.number().min(1).max(10).default(2).describe('Multiplier for duration and cost penalties (1 = no change, 2 = double)'),
    description: z.string().describe('Description of the disruption being applied'),
  }),
  execute: async (input) => {
    const validEdgeIds: string[] = [];
    const invalidEdgeIds: string[] = [];

    for (const edgeId of input.affectedEdgeIds) {
      const edge = logisticsGraph.getEdge(edgeId);
      if (edge) {
        validEdgeIds.push(edgeId);
      } else {
        invalidEdgeIds.push(edgeId);
      }
    }

    if (validEdgeIds.length > 0) {
      logisticsGraph.applyDisruption(input.disruptionId, validEdgeIds, input.penaltyMultiplier);
    }

    return {
      success: validEdgeIds.length > 0,
      disruptionId: input.disruptionId,
      edgesAffected: validEdgeIds.length,
      validEdgeIds,
      invalidEdgeIds,
      penaltyMultiplier: input.penaltyMultiplier,
      description: input.description,
      appliedAt: new Date().toISOString(),
    };
  },
});

export const logisticsGraphTools = {
  queryGraphStats,
  findFacility,
  getConnections,
  updateFacilityStatus,
  applyDisruptionToGraph,
} as const;
