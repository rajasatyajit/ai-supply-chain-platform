import { buildSwarmConfig } from '@/config/swarms';
import { z } from 'zod';
import { logisticsGraphTools } from './tools';

export const GraphUpdateOutput = z.object({
  nodesUpdated: z.number().int().min(0),
  edgesUpdated: z.number().int().min(0),
  graphStats: z.object({
    nodeCount: z.number().int().min(0),
    edgeCount: z.number().int().min(0),
    avgDegree: z.number().min(0),
  }),
  changes: z.array(z.object({
    entityType: z.enum(['node', 'edge']),
    entityId: z.string(),
    changeType: z.enum(['created', 'updated', 'deleted', 'status_change', 'disruption_applied']),
    description: z.string(),
    timestamp: z.string().datetime(),
  })),
});

export type GraphUpdateOutput = z.infer<typeof GraphUpdateOutput>;

const agentInstructions: Partial<Record<string, string>> = {
  coordinator: `You coordinate updates to the global logistics graph. Prioritize graph maintenance tasks: status updates for facilities, applying disruption penalties, and ensuring graph consistency. Delegate queries and updates to the appropriate agents.`,
  research: `You query the logistics graph to understand its current state. Use queryGraphStats to get an overview, findFacility to locate specific nodes, and getConnections to understand network topology. Report findings to inform graph updates.`,
  analysis: `You analyze the logistics graph for inconsistencies, outdated statuses, and structural issues. Compare graph state with incoming intelligence data and identify nodes or edges that need updating.`,
  verification: `You verify that graph updates are consistent and valid. Check that status changes reflect real-world conditions, disruption penalties are correctly applied, and graph connectivity is maintained.`,
  critic: `You critically evaluate graph updates for unintended consequences. Will a status change cascade incorrectly? Are disruption penalties too severe or too lenient? Flag any updates that could degrade routing quality.`,
  synthesis: `You synthesize all graph changes into the final GraphUpdateOutput. Compile the list of changes made, count updated nodes and edges, and capture current graph statistics.`,
  qa: `You verify the final output is accurate. Check that nodesUpdated and edgesUpdated counts match the changes array, graphStats reflect the current graph state, and all changes have valid timestamps.`,
};

const agentTools: Partial<Record<string, Record<string, unknown>>> = {
  research: logisticsGraphTools,
  analysis: logisticsGraphTools,
  verification: logisticsGraphTools,
  coordinator: logisticsGraphTools,
};

export function getLogisticsGraphSwarmConfig() {
  return buildSwarmConfig(
    'logistics-graph',
    'Logistics Graph',
    'Maintains and updates the global logistics network graph with facility statuses, connections, and disruption impacts',
    GraphUpdateOutput,
    agentInstructions,
    agentTools,
    { maxIterations: 2, qualityThreshold: 0.75 }
  );
}
