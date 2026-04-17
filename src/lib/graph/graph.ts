import type { GraphNode, GraphEdge, GraphRepository, OptimizeFor, PathConstraints, PathResult, MultiStopResult } from './types';
import { dijkstra, kShortestPaths, multiStopRoute } from './algorithms';
import { astar, bidirectionalDijkstra } from './pathfinding';
import { buildCSR, type CSRGraph } from './csr';
import {
  pageRank, betweennessCentrality, closenessCentrality, louvain, disruptionCascade,
  type PageRankResult, type BetweennessResult, type LouvainResult, type CascadeResult,
} from './analytics';

type TopologyChangeHandler = (event: { type: 'add' | 'update' | 'remove'; entity: 'node' | 'edge'; id: string }) => void;

export class InMemoryGraph implements GraphRepository {
  private nodes = new Map<string, GraphNode>();
  private edges = new Map<string, GraphEdge>();
  private outgoing = new Map<string, Set<string>>();   // nodeId -> edgeIds
  private incoming = new Map<string, Set<string>>();   // nodeId -> edgeIds

  // CSR cache — rebuilt on topology change
  private csrCache: CSRGraph | null = null;
  private csrDirty = true;

  // Topology change observers
  private changeHandlers: TopologyChangeHandler[] = [];

  getNode(id: string): GraphNode | undefined {
    return this.nodes.get(id);
  }

  getEdge(id: string): GraphEdge | undefined {
    return this.edges.get(id);
  }

  getAllNodes(): GraphNode[] {
    return Array.from(this.nodes.values());
  }

  getAllEdges(): GraphEdge[] {
    return Array.from(this.edges.values());
  }

  getOutgoingEdges(nodeId: string): GraphEdge[] {
    const edgeIds = this.outgoing.get(nodeId);
    if (!edgeIds) return [];
    return Array.from(edgeIds).map(id => this.edges.get(id)!).filter(Boolean);
  }

  getIncomingEdges(nodeId: string): GraphEdge[] {
    const edgeIds = this.incoming.get(nodeId);
    if (!edgeIds) return [];
    return Array.from(edgeIds).map(id => this.edges.get(id)!).filter(Boolean);
  }

  addNode(node: GraphNode): void {
    this.nodes.set(node.id, node);
    if (!this.outgoing.has(node.id)) this.outgoing.set(node.id, new Set());
    if (!this.incoming.has(node.id)) this.incoming.set(node.id, new Set());
    this.markDirty('add', 'node', node.id);
  }

  updateNode(id: string, updates: Partial<GraphNode>): void {
    const node = this.nodes.get(id);
    if (!node) return;
    this.nodes.set(id, { ...node, ...updates, id });
  }

  removeNode(id: string): void {
    // Remove all connected edges first
    const outEdges = this.outgoing.get(id) ?? new Set();
    const inEdges = this.incoming.get(id) ?? new Set();
    for (const edgeId of [...outEdges, ...inEdges]) {
      this.removeEdge(edgeId);
    }
    this.nodes.delete(id);
    this.outgoing.delete(id);
    this.incoming.delete(id);
  }

  addEdge(edge: GraphEdge): void {
    this.edges.set(edge.id, edge);
    if (!this.outgoing.has(edge.fromNodeId)) this.outgoing.set(edge.fromNodeId, new Set());
    if (!this.incoming.has(edge.toNodeId)) this.incoming.set(edge.toNodeId, new Set());
    this.outgoing.get(edge.fromNodeId)!.add(edge.id);
    this.incoming.get(edge.toNodeId)!.add(edge.id);
    this.markDirty('add', 'edge', edge.id);
  }

  updateEdge(id: string, updates: Partial<GraphEdge>): void {
    const edge = this.edges.get(id);
    if (!edge) return;
    this.edges.set(id, { ...edge, ...updates, id });
    this.markDirty('update', 'edge', id);
  }

  removeEdge(id: string): void {
    const edge = this.edges.get(id);
    if (!edge) return;
    this.outgoing.get(edge.fromNodeId)?.delete(id);
    this.incoming.get(edge.toNodeId)?.delete(id);
    this.edges.delete(id);
    this.markDirty('remove', 'edge', id);
  }

  getNeighbors(nodeId: string, maxHops: number): GraphNode[] {
    const visited = new Set<string>();
    const queue: Array<{ id: string; depth: number }> = [{ id: nodeId, depth: 0 }];
    const result: GraphNode[] = [];

    while (queue.length > 0) {
      const { id, depth } = queue.shift()!;
      if (visited.has(id)) continue;
      visited.add(id);

      if (id !== nodeId) {
        const node = this.nodes.get(id);
        if (node) result.push(node);
      }

      if (depth < maxHops) {
        const edges = this.getOutgoingEdges(id);
        for (const edge of edges) {
          if (!visited.has(edge.toNodeId)) {
            queue.push({ id: edge.toNodeId, depth: depth + 1 });
          }
        }
      }
    }

    return result;
  }

  findShortestPath(
    from: string,
    to: string,
    optimizeFor: OptimizeFor,
    constraints?: PathConstraints
  ): PathResult | null {
    return dijkstra(this, from, to, optimizeFor, constraints);
  }

  findKShortestPaths(
    from: string,
    to: string,
    k: number,
    optimizeFor: OptimizeFor,
    constraints?: PathConstraints
  ): PathResult[] {
    return kShortestPaths(this, from, to, k, optimizeFor, constraints);
  }

  findMultiStopRoute(
    origin: string,
    destination: string,
    waypoints: string[],
    optimizeFor: OptimizeFor,
    constraints?: PathConstraints
  ): MultiStopResult | null {
    return multiStopRoute(this, origin, destination, waypoints, optimizeFor, constraints);
  }

  // Bulk operations for graph construction
  loadNodes(nodes: GraphNode[]): void {
    for (const node of nodes) this.addNode(node);
  }

  loadEdges(edges: GraphEdge[]): void {
    for (const edge of edges) this.addEdge(edge);
  }

  getStats(): { nodeCount: number; edgeCount: number; avgDegree: number } {
    const nodeCount = this.nodes.size;
    const edgeCount = this.edges.size;
    return {
      nodeCount,
      edgeCount,
      avgDegree: nodeCount > 0 ? (edgeCount * 2) / nodeCount : 0,
    };
  }

  applyDisruption(disruptionId: string, affectedEdgeIds: string[], penaltyMultiplier: number): void {
    for (const edgeId of affectedEdgeIds) {
      const edge = this.edges.get(edgeId);
      if (!edge) continue;
      this.updateEdge(edgeId, {
        currentDurationHours: edge.baseDurationHours * penaltyMultiplier,
        currentCostUsd: edge.baseCostUsd * penaltyMultiplier,
        riskScore: Math.min(1, edge.riskScore + 0.3),
        reliability: Math.max(0, edge.reliability - 0.2),
        activeDisruptions: [...edge.activeDisruptions, disruptionId],
      });
    }
  }

  resolveDisruption(disruptionId: string): void {
    for (const edge of this.edges.values()) {
      if (edge.activeDisruptions.includes(disruptionId)) {
        const remaining = edge.activeDisruptions.filter(d => d !== disruptionId);
        const penalty = remaining.length > 0 ? 1.2 : 1.0;
        this.updateEdge(edge.id, {
          currentDurationHours: edge.baseDurationHours * penalty,
          currentCostUsd: edge.baseCostUsd * penalty,
          riskScore: remaining.length > 0 ? Math.min(1, 0.3 * remaining.length) : 0.1,
          reliability: remaining.length > 0 ? 0.7 : 0.9,
          activeDisruptions: remaining,
        });
      }
    }
  }
  // ── Topology change tracking ────────────────────────────────────────────

  private markDirty(type: 'add' | 'update' | 'remove', entity: 'node' | 'edge', id: string): void {
    if (entity === 'node' || type !== 'update') this.csrDirty = true;
    for (const handler of this.changeHandlers) {
      try { handler({ type, entity, id }); } catch { /* observer errors don't propagate */ }
    }
  }

  onTopologyChange(handler: TopologyChangeHandler): () => void {
    this.changeHandlers.push(handler);
    return () => {
      const idx = this.changeHandlers.indexOf(handler);
      if (idx >= 0) this.changeHandlers.splice(idx, 1);
    };
  }

  // ── CSR access ────────────────────────────────────────────────────────────

  /** Get or rebuild the CSR representation. Cached until topology changes. */
  getCSR(): CSRGraph {
    if (!this.csrCache || this.csrDirty) {
      const nodeIds = Array.from(this.nodes.keys());
      const edges = Array.from(this.edges.values()).map(e => ({
        id: e.id,
        fromNodeId: e.fromNodeId,
        toNodeId: e.toNodeId,
      }));
      this.csrCache = buildCSR(nodeIds, edges);
      this.csrDirty = false;
    }
    return this.csrCache;
  }

  // ── Advanced pathfinding ──────────────────────────────────────────────────

  /** A* shortest path with great-circle heuristic. */
  findShortestPathAStar(
    from: string,
    to: string,
    optimizeFor: OptimizeFor,
    constraints?: PathConstraints,
  ): PathResult | null {
    return astar(this, from, to, optimizeFor, constraints);
  }

  /** Bidirectional Dijkstra — early termination on frontier meeting. */
  findShortestPathBidirectional(
    from: string,
    to: string,
    optimizeFor: OptimizeFor,
    constraints?: PathConstraints,
  ): PathResult | null {
    return bidirectionalDijkstra(this, from, to, optimizeFor, constraints);
  }

  // ── Analytics (operate on CSR for cache-friendly traversal) ───────────────

  computePageRank(damping?: number, epsilon?: number): PageRankResult {
    return pageRank(this.getCSR(), damping, epsilon);
  }

  computeBetweennessCentrality(maxSources?: number): BetweennessResult {
    return betweennessCentrality(this.getCSR(), maxSources);
  }

  computeClosenessCentrality(): Map<string, number> {
    return closenessCentrality(this.getCSR());
  }

  computeLouvain(): LouvainResult {
    return louvain(this.getCSR());
  }

  computeDisruptionCascade(disruptedNodeIds: string[], decayRate?: number): CascadeResult {
    const csr = this.getCSR();
    // Build reliability array from edge data
    const reliability = new Float64Array(csr.edgeCount);
    for (let i = 0; i < csr.edgeIds.length; i++) {
      const edge = this.edges.get(csr.edgeIds[i]);
      reliability[i] = edge?.reliability ?? 0.5;
    }
    return disruptionCascade(csr, disruptedNodeIds, reliability, decayRate);
  }
}

// Singleton graph instance
export const logisticsGraph = new InMemoryGraph();
