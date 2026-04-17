export interface GraphNode {
  id: string;
  type: 'seaport' | 'airport' | 'rail_terminal' | 'distribution_center' | 'warehouse' | 'inland_port' | 'border_crossing' | 'factory' | 'granary' | 'manufacturing_hub';
  name: string;
  lat: number;
  lng: number;
  region: string;
  country: string;
  status: 'operational' | 'degraded' | 'congested' | 'closed';
  congestionLevel: number;  // 0-1
  processingTimeHours: number;
  capacity: number;
  utilization: number;      // 0-1
  metadata: Record<string, unknown>;
}

export interface GraphEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  mode: 'maritime' | 'air' | 'rail' | 'road' | 'pipeline';
  distanceKm: number;
  baseDurationHours: number;
  currentDurationHours: number;
  baseCostUsd: number;
  currentCostUsd: number;
  reliability: number;       // 0-1
  congestionLevel: number;   // 0-1
  riskScore: number;         // 0-1
  capacity: number;
  activeDisruptions: string[];
  metadata: Record<string, unknown>;
}

export type OptimizeFor = 'time' | 'cost' | 'risk' | 'balanced';

export interface PathConstraints {
  maxDurationHours?: number;
  maxCostUsd?: number;
  maxRiskScore?: number;
  requiredWaypoints?: string[];
  avoidNodes?: Set<string>;
  avoidEdges?: Set<string>;
  allowedModes?: Set<string>;
}

export interface PathResult {
  nodeIds: string[];
  edgeIds: string[];
  totalDurationHours: number;
  totalCostUsd: number;
  totalDistanceKm: number;
  overallRisk: number;
  reliability: number;
  score: number;  // Combined weighted score used for comparison
}

export interface MultiStopResult {
  segments: PathResult[];
  stops: string[];             // ordered: [origin, ...waypoints, destination]
  totalDurationHours: number;
  totalCostUsd: number;
  totalDistanceKm: number;
  overallRisk: number;
  reliability: number;
  score: number;
  nodeIds: string[];           // full ordered node list (deduplicated at junctions)
  edgeIds: string[];           // full ordered edge list
}

export interface GraphRepository {
  getNode(id: string): GraphNode | undefined;
  getEdge(id: string): GraphEdge | undefined;
  getAllNodes(): GraphNode[];
  getAllEdges(): GraphEdge[];
  getOutgoingEdges(nodeId: string): GraphEdge[];
  getIncomingEdges(nodeId: string): GraphEdge[];
  addNode(node: GraphNode): void;
  updateNode(id: string, updates: Partial<GraphNode>): void;
  removeNode(id: string): void;
  addEdge(edge: GraphEdge): void;
  updateEdge(id: string, updates: Partial<GraphEdge>): void;
  removeEdge(id: string): void;
  getNeighbors(nodeId: string, maxHops: number): GraphNode[];
  findShortestPath(from: string, to: string, optimizeFor: OptimizeFor, constraints?: PathConstraints): PathResult | null;
  findKShortestPaths(from: string, to: string, k: number, optimizeFor: OptimizeFor, constraints?: PathConstraints): PathResult[];
}
