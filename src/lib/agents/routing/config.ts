import { buildSwarmConfig } from '@/config/swarms';
import { RouteResponse } from '@/lib/models/route';
import { routingTools } from './tools';

const agentInstructions: Partial<Record<string, string>> = {
  coordinator: `You coordinate route optimization tasks. Receive routing requests with origin, destination, and constraints, then delegate to research agents for path computation and analysis agents for risk/cost evaluation. Ensure alternative routes are always provided.`,
  research: `You compute optimal and alternative routes using the logistics graph. Use computeRoute for the primary path, computeAlternativeRoutes for alternatives, and gather route metrics. Consider all transport modes and waypoints.`,
  analysis: `You analyze computed routes for risk, cost, and reliability. Use evaluateRouteRisk and estimateRouteCost to produce detailed breakdowns. Compare alternatives on multiple dimensions and rank them.`,
  verification: `You verify route feasibility. Check that all nodes and edges in computed routes exist and are operational. Verify that constraints (max duration, cost limits, avoided nodes) are respected.`,
  critic: `You challenge routing recommendations. Is the shortest path really the best? Are we underestimating risks on certain legs? Would a longer but more reliable route be preferable? Run disruption simulations to stress-test recommendations.`,
  synthesis: `You synthesize route analysis into the final RouteResponse. Select the recommended route, order alternatives by quality, compile active disruption warnings, and generate any relevant warnings.`,
  qa: `You validate the RouteResponse output. Verify totals (distance, duration, cost) match the sum of legs, risk scores are consistent, and all required fields are populated.`,
};

const agentTools: Partial<Record<string, Record<string, unknown>>> = {
  research: routingTools,
  analysis: routingTools,
  verification: routingTools,
  critic: routingTools,
};

export function getRoutingSwarmConfig() {
  return buildSwarmConfig(
    'routing-optimization',
    'Routing Optimization',
    'Computes optimal and alternative routes through the logistics network considering time, cost, risk, and active disruptions',
    RouteResponse,
    agentInstructions,
    agentTools,
    { maxIterations: 3, qualityThreshold: 0.8 }
  );
}
