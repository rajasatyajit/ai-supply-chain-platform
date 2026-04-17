/**
 * Advanced pathfinding: A* with great-circle heuristic, bidirectional Dijkstra.
 * Works with the existing InMemoryGraph and weight functions.
 */

import type { GraphEdge, OptimizeFor, PathConstraints, PathResult } from './types';
import type { InMemoryGraph } from './graph';

// ── Shared utilities ────────────────────────────────────────────────────────

const DEG = Math.PI / 180;

function edgeWeight(edge: GraphEdge, optimizeFor: OptimizeFor): number {
  switch (optimizeFor) {
    case 'time':
      return edge.currentDurationHours;
    case 'cost':
      return edge.currentCostUsd;
    case 'risk':
      return edge.riskScore * 100 + edge.currentDurationHours * 0.1;
    case 'balanced':
      return (
        edge.currentDurationHours * 0.35 +
        edge.currentCostUsd * 0.0001 * 0.30 +
        edge.riskScore * 100 * 0.20 +
        (1 - edge.reliability) * 50 * 0.15
      );
  }
}

function isEdgeAllowed(edge: GraphEdge, constraints?: PathConstraints): boolean {
  if (!constraints) return true;
  if (constraints.avoidEdges?.has(edge.id)) return false;
  if (constraints.avoidNodes?.has(edge.toNodeId)) return false;
  if (constraints.allowedModes && !constraints.allowedModes.has(edge.mode)) return false;
  return true;
}

/** Indexed min-heap with decrease-key support. */
class IndexedMinHeap {
  private heap: Array<{ id: string; cost: number }> = [];
  private index = new Map<string, number>(); // id -> position in heap

  get size(): number { return this.heap.length; }

  push(id: string, cost: number): void {
    const existing = this.index.get(id);
    if (existing !== undefined) {
      if (cost < this.heap[existing].cost) {
        this.heap[existing].cost = cost;
        this.bubbleUp(existing);
      }
      return;
    }
    this.heap.push({ id, cost });
    this.index.set(id, this.heap.length - 1);
    this.bubbleUp(this.heap.length - 1);
  }

  pop(): { id: string; cost: number } | undefined {
    if (this.heap.length === 0) return undefined;
    const top = this.heap[0];
    this.index.delete(top.id);
    const last = this.heap.pop()!;
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.index.set(last.id, 0);
      this.sinkDown(0);
    }
    return top;
  }

  has(id: string): boolean { return this.index.has(id); }

  private bubbleUp(idx: number): void {
    while (idx > 0) {
      const parent = Math.floor((idx - 1) / 2);
      if (this.heap[idx].cost >= this.heap[parent].cost) break;
      this.swap(idx, parent);
      idx = parent;
    }
  }

  private sinkDown(idx: number): void {
    const len = this.heap.length;
    while (true) {
      let smallest = idx;
      const left = 2 * idx + 1;
      const right = 2 * idx + 2;
      if (left < len && this.heap[left].cost < this.heap[smallest].cost) smallest = left;
      if (right < len && this.heap[right].cost < this.heap[smallest].cost) smallest = right;
      if (smallest === idx) break;
      this.swap(idx, smallest);
      idx = smallest;
    }
  }

  private swap(a: number, b: number): void {
    [this.heap[a], this.heap[b]] = [this.heap[b], this.heap[a]];
    this.index.set(this.heap[a].id, a);
    this.index.set(this.heap[b].id, b);
  }
}

// ── A* with great-circle heuristic ──────────────────────────────────────────

/**
 * Haversine distance in km between two geographic coordinates.
 */
function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = (lat2 - lat1) * DEG;
  const dLng = (lng2 - lng1) * DEG;
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG) * Math.cos(lat2 * DEG) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * A* shortest path with great-circle heuristic.
 * The heuristic converts geographic distance to an estimated weight
 * using the minimum observed weight-per-km ratio, ensuring admissibility.
 *
 * Falls back to standard Dijkstra if heuristic is inadmissible for the
 * selected weight function (e.g., cost optimization where $/km varies wildly).
 */
export function astar(
  graph: InMemoryGraph,
  from: string,
  to: string,
  optimizeFor: OptimizeFor,
  constraints?: PathConstraints,
): PathResult | null {
  const destNode = graph.getNode(to);
  const srcNode = graph.getNode(from);
  if (!destNode || !srcNode) return null;

  // Compute minimum weight-per-km for admissible heuristic
  let minWeightPerKm = Infinity;
  for (const edge of graph.getAllEdges()) {
    if (edge.distanceKm > 0) {
      const w = edgeWeight(edge, optimizeFor);
      const ratio = w / edge.distanceKm;
      if (ratio < minWeightPerKm) minWeightPerKm = ratio;
    }
  }
  // If we can't compute a meaningful heuristic, degrade to 0 (pure Dijkstra)
  if (!isFinite(minWeightPerKm) || minWeightPerKm <= 0) minWeightPerKm = 0;

  const open = new IndexedMinHeap();
  const gScore = new Map<string, number>();
  const prev = new Map<string, { nodeId: string; edgeId: string }>();
  const closed = new Set<string>();

  // Track cumulative metrics for path result
  const metrics = new Map<string, {
    duration: number; cost: number; distance: number; risk: number;
  }>();

  gScore.set(from, 0);
  metrics.set(from, { duration: 0, cost: 0, distance: 0, risk: 0 });

  const h = (nodeId: string) => {
    const node = graph.getNode(nodeId);
    if (!node) return 0;
    return haversineKm(node.lat, node.lng, destNode.lat, destNode.lng) * minWeightPerKm;
  };

  open.push(from, h(from));

  while (open.size > 0) {
    const current = open.pop()!;

    if (current.id === to) {
      // Reconstruct path
      const path: string[] = [];
      const edges: string[] = [];
      let node: string | undefined = to;
      while (node) {
        path.unshift(node);
        const p = prev.get(node);
        if (p) {
          edges.unshift(p.edgeId);
          node = p.nodeId;
        } else {
          node = undefined;
        }
      }

      const m = metrics.get(to)!;
      const edgeCount = edges.length || 1;
      return {
        nodeIds: path,
        edgeIds: edges,
        totalDurationHours: m.duration,
        totalCostUsd: m.cost,
        totalDistanceKm: m.distance,
        overallRisk: m.risk / edgeCount,
        reliability: 1 - (m.risk / edgeCount),
        score: gScore.get(to)!,
      };
    }

    if (closed.has(current.id)) continue;
    closed.add(current.id);

    const currentG = gScore.get(current.id)!;
    const currentM = metrics.get(current.id)!;

    for (const edge of graph.getOutgoingEdges(current.id)) {
      if (closed.has(edge.toNodeId)) continue;
      if (!isEdgeAllowed(edge, constraints)) continue;

      const targetNode = graph.getNode(edge.toNodeId);
      if (!targetNode || targetNode.status === 'closed') continue;

      const w = edgeWeight(edge, optimizeFor);
      const processingTime = targetNode.processingTimeHours;
      const tentativeG = currentG + w + processingTime * 0.5;

      const existingG = gScore.get(edge.toNodeId);
      if (existingG !== undefined && tentativeG >= existingG) continue;

      gScore.set(edge.toNodeId, tentativeG);
      prev.set(edge.toNodeId, { nodeId: current.id, edgeId: edge.id });
      metrics.set(edge.toNodeId, {
        duration: currentM.duration + edge.currentDurationHours + processingTime,
        cost: currentM.cost + edge.currentCostUsd,
        distance: currentM.distance + edge.distanceKm,
        risk: currentM.risk + edge.riskScore,
      });

      open.push(edge.toNodeId, tentativeG + h(edge.toNodeId));
    }
  }

  return null;
}

// ── Bidirectional Dijkstra ──────────────────────────────────────────────────

/**
 * Bidirectional Dijkstra for point-to-point queries.
 * Expands from both source and target simultaneously.
 * Terminates early when the two search frontiers meet.
 */
export function bidirectionalDijkstra(
  graph: InMemoryGraph,
  from: string,
  to: string,
  optimizeFor: OptimizeFor,
  constraints?: PathConstraints,
): PathResult | null {
  if (from === to) {
    return {
      nodeIds: [from], edgeIds: [],
      totalDurationHours: 0, totalCostUsd: 0, totalDistanceKm: 0,
      overallRisk: 0, reliability: 1, score: 0,
    };
  }

  // Forward search state
  const fOpen = new IndexedMinHeap();
  const fDist = new Map<string, number>();
  const fPrev = new Map<string, { nodeId: string; edgeId: string }>();
  const fMetrics = new Map<string, { d: number; c: number; km: number; r: number }>();
  const fClosed = new Set<string>();

  // Backward search state
  const bOpen = new IndexedMinHeap();
  const bDist = new Map<string, number>();
  const bPrev = new Map<string, { nodeId: string; edgeId: string }>();
  const bMetrics = new Map<string, { d: number; c: number; km: number; r: number }>();
  const bClosed = new Set<string>();

  fDist.set(from, 0);
  fMetrics.set(from, { d: 0, c: 0, km: 0, r: 0 });
  fOpen.push(from, 0);

  bDist.set(to, 0);
  bMetrics.set(to, { d: 0, c: 0, km: 0, r: 0 });
  bOpen.push(to, 0);

  let bestCost = Infinity;
  let meetNode: string | null = null;

  while (fOpen.size > 0 || bOpen.size > 0) {
    // Termination: both frontiers have minimum > best found
    const fMin = fOpen.size > 0 ? fDist.get(fOpen['heap']?.[0]?.id ?? '') ?? Infinity : Infinity;
    const bMin = bOpen.size > 0 ? bDist.get(bOpen['heap']?.[0]?.id ?? '') ?? Infinity : Infinity;
    if (fMin + bMin >= bestCost) break;

    // Expand forward
    if (fOpen.size > 0 && (fMin <= bMin || bOpen.size === 0)) {
      const current = fOpen.pop()!;
      if (fClosed.has(current.id)) continue;
      fClosed.add(current.id);

      const currentDist = fDist.get(current.id)!;
      const currentM = fMetrics.get(current.id)!;

      // Check if backward search already reached this node
      if (bClosed.has(current.id)) {
        const totalCost = currentDist + (bDist.get(current.id) ?? Infinity);
        if (totalCost < bestCost) {
          bestCost = totalCost;
          meetNode = current.id;
        }
      }

      for (const edge of graph.getOutgoingEdges(current.id)) {
        if (fClosed.has(edge.toNodeId)) continue;
        if (!isEdgeAllowed(edge, constraints)) continue;
        const targetNode = graph.getNode(edge.toNodeId);
        if (!targetNode || targetNode.status === 'closed') continue;

        const w = edgeWeight(edge, optimizeFor) + targetNode.processingTimeHours * 0.5;
        const newDist = currentDist + w;
        if (newDist < (fDist.get(edge.toNodeId) ?? Infinity)) {
          fDist.set(edge.toNodeId, newDist);
          fPrev.set(edge.toNodeId, { nodeId: current.id, edgeId: edge.id });
          fMetrics.set(edge.toNodeId, {
            d: currentM.d + edge.currentDurationHours + targetNode.processingTimeHours,
            c: currentM.c + edge.currentCostUsd,
            km: currentM.km + edge.distanceKm,
            r: currentM.r + edge.riskScore,
          });
          fOpen.push(edge.toNodeId, newDist);

          // Check meeting
          if (bDist.has(edge.toNodeId)) {
            const total = newDist + bDist.get(edge.toNodeId)!;
            if (total < bestCost) {
              bestCost = total;
              meetNode = edge.toNodeId;
            }
          }
        }
      }
    } else if (bOpen.size > 0) {
      // Expand backward (using incoming edges)
      const current = bOpen.pop()!;
      if (bClosed.has(current.id)) continue;
      bClosed.add(current.id);

      const currentDist = bDist.get(current.id)!;
      const currentM = bMetrics.get(current.id)!;

      if (fClosed.has(current.id)) {
        const totalCost = (fDist.get(current.id) ?? Infinity) + currentDist;
        if (totalCost < bestCost) {
          bestCost = totalCost;
          meetNode = current.id;
        }
      }

      for (const edge of graph.getIncomingEdges(current.id)) {
        if (bClosed.has(edge.fromNodeId)) continue;
        if (!isEdgeAllowed(edge, constraints)) continue;
        const sourceNode = graph.getNode(edge.fromNodeId);
        if (!sourceNode || sourceNode.status === 'closed') continue;

        const w = edgeWeight(edge, optimizeFor) + sourceNode.processingTimeHours * 0.5;
        const newDist = currentDist + w;
        if (newDist < (bDist.get(edge.fromNodeId) ?? Infinity)) {
          bDist.set(edge.fromNodeId, newDist);
          bPrev.set(edge.fromNodeId, { nodeId: current.id, edgeId: edge.id });
          bMetrics.set(edge.fromNodeId, {
            d: currentM.d + edge.currentDurationHours + sourceNode.processingTimeHours,
            c: currentM.c + edge.currentCostUsd,
            km: currentM.km + edge.distanceKm,
            r: currentM.r + edge.riskScore,
          });
          bOpen.push(edge.fromNodeId, newDist);

          if (fDist.has(edge.fromNodeId)) {
            const total = fDist.get(edge.fromNodeId)! + newDist;
            if (total < bestCost) {
              bestCost = total;
              meetNode = edge.fromNodeId;
            }
          }
        }
      }
    }
  }

  if (!meetNode) return null;

  // Reconstruct path: forward from source to meet, backward from meet to target
  const forwardPath: string[] = [];
  const forwardEdges: string[] = [];
  let node: string | undefined = meetNode;
  while (node) {
    forwardPath.unshift(node);
    const p = fPrev.get(node);
    if (p) {
      forwardEdges.unshift(p.edgeId);
      node = p.nodeId;
    } else {
      node = undefined;
    }
  }

  const backwardEdges: string[] = [];
  node = meetNode;
  const bStep = bPrev.get(node);
  if (bStep) {
    node = bStep.nodeId;
    backwardEdges.push(bStep.edgeId);
    while (node && node !== to) {
      forwardPath.push(node);
      const p = bPrev.get(node);
      if (p) {
        backwardEdges.push(p.edgeId);
        node = p.nodeId;
      } else {
        break;
      }
    }
    if (node === to) forwardPath.push(to);
  }

  // Compute totals from forward + backward metrics
  const fm = fMetrics.get(meetNode) ?? { d: 0, c: 0, km: 0, r: 0 };
  const bm = bMetrics.get(meetNode) ?? { d: 0, c: 0, km: 0, r: 0 };
  const totalEdges = forwardEdges.length + backwardEdges.length || 1;

  return {
    nodeIds: forwardPath,
    edgeIds: [...forwardEdges, ...backwardEdges],
    totalDurationHours: fm.d + bm.d,
    totalCostUsd: fm.c + bm.c,
    totalDistanceKm: fm.km + bm.km,
    overallRisk: (fm.r + bm.r) / totalEdges,
    reliability: 1 - ((fm.r + bm.r) / totalEdges),
    score: bestCost,
  };
}
