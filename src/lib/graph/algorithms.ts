import type { GraphEdge, OptimizeFor, PathConstraints, PathResult, MultiStopResult } from './types';
import type { InMemoryGraph } from './graph';

interface HeapEntry {
  nodeId: string;
  cost: number;
  path: string[];
  edges: string[];
  totalDuration: number;
  totalCost: number;
  totalDistance: number;
  totalRisk: number;
}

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
        edge.currentCostUsd * 0.0001 * 0.30 +  // normalize cost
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

function isPathValid(result: Omit<PathResult, 'score'>, constraints?: PathConstraints): boolean {
  if (!constraints) return true;
  if (constraints.maxDurationHours && result.totalDurationHours > constraints.maxDurationHours) return false;
  if (constraints.maxCostUsd && result.totalCostUsd > constraints.maxCostUsd) return false;
  if (constraints.maxRiskScore && result.overallRisk > constraints.maxRiskScore) return false;
  if (constraints.requiredWaypoints) {
    for (const wp of constraints.requiredWaypoints) {
      if (!result.nodeIds.includes(wp)) return false;
    }
  }
  return true;
}

function buildPathResult(entry: HeapEntry, optimizeFor: OptimizeFor): PathResult {
  const edgeCount = entry.edges.length || 1;
  return {
    nodeIds: entry.path,
    edgeIds: entry.edges,
    totalDurationHours: entry.totalDuration,
    totalCostUsd: entry.totalCost,
    totalDistanceKm: entry.totalDistance,
    overallRisk: entry.totalRisk / edgeCount,
    reliability: 1 - (entry.totalRisk / edgeCount),
    score: entry.cost,
  };
}

// Min-heap for Dijkstra
class MinHeap {
  private data: HeapEntry[] = [];

  push(entry: HeapEntry): void {
    this.data.push(entry);
    this.bubbleUp(this.data.length - 1);
  }

  pop(): HeapEntry | undefined {
    if (this.data.length === 0) return undefined;
    const top = this.data[0];
    const last = this.data.pop()!;
    if (this.data.length > 0) {
      this.data[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  get size(): number {
    return this.data.length;
  }

  private bubbleUp(idx: number): void {
    while (idx > 0) {
      const parent = Math.floor((idx - 1) / 2);
      if (this.data[idx].cost >= this.data[parent].cost) break;
      [this.data[idx], this.data[parent]] = [this.data[parent], this.data[idx]];
      idx = parent;
    }
  }

  private sinkDown(idx: number): void {
    const length = this.data.length;
    while (true) {
      let smallest = idx;
      const left = 2 * idx + 1;
      const right = 2 * idx + 2;
      if (left < length && this.data[left].cost < this.data[smallest].cost) smallest = left;
      if (right < length && this.data[right].cost < this.data[smallest].cost) smallest = right;
      if (smallest === idx) break;
      [this.data[idx], this.data[smallest]] = [this.data[smallest], this.data[idx]];
      idx = smallest;
    }
  }
}

export function dijkstra(
  graph: InMemoryGraph,
  from: string,
  to: string,
  optimizeFor: OptimizeFor,
  constraints?: PathConstraints
): PathResult | null {
  const heap = new MinHeap();
  const visited = new Set<string>();

  heap.push({
    nodeId: from,
    cost: 0,
    path: [from],
    edges: [],
    totalDuration: 0,
    totalCost: 0,
    totalDistance: 0,
    totalRisk: 0,
  });

  while (heap.size > 0) {
    const current = heap.pop()!;

    if (current.nodeId === to) {
      const result = buildPathResult(current, optimizeFor);
      if (isPathValid(result, constraints)) return result;
      continue;
    }

    if (visited.has(current.nodeId)) continue;
    visited.add(current.nodeId);

    const edges = graph.getOutgoingEdges(current.nodeId);
    for (const edge of edges) {
      if (visited.has(edge.toNodeId)) continue;
      if (!isEdgeAllowed(edge, constraints)) continue;

      const node = graph.getNode(edge.toNodeId);
      if (!node || node.status === 'closed') continue;

      const weight = edgeWeight(edge, optimizeFor);
      const processingTime = node.processingTimeHours;

      heap.push({
        nodeId: edge.toNodeId,
        cost: current.cost + weight + processingTime * 0.5,
        path: [...current.path, edge.toNodeId],
        edges: [...current.edges, edge.id],
        totalDuration: current.totalDuration + edge.currentDurationHours + processingTime,
        totalCost: current.totalCost + edge.currentCostUsd,
        totalDistance: current.totalDistance + edge.distanceKm,
        totalRisk: current.totalRisk + edge.riskScore,
      });
    }
  }

  return null;
}

export function kShortestPaths(
  graph: InMemoryGraph,
  from: string,
  to: string,
  k: number,
  optimizeFor: OptimizeFor,
  constraints?: PathConstraints
): PathResult[] {
  // Yen's K-shortest paths algorithm
  const results: PathResult[] = [];
  const candidates: PathResult[] = [];

  // Find first shortest path
  const first = dijkstra(graph, from, to, optimizeFor, constraints);
  if (!first) return [];
  results.push(first);

  for (let i = 1; i < k; i++) {
    const prevPath = results[i - 1];

    for (let j = 0; j < prevPath.nodeIds.length - 1; j++) {
      const spurNode = prevPath.nodeIds[j];
      const rootPath = prevPath.nodeIds.slice(0, j + 1);
      const rootEdges = prevPath.edgeIds.slice(0, j);

      // Temporarily block edges from spur node that are in existing results
      const blockedEdges = new Set(constraints?.avoidEdges ?? []);
      for (const result of results) {
        if (result.nodeIds.length > j + 1) {
          const prefix = result.nodeIds.slice(0, j + 1);
          if (prefix.every((n, idx) => n === rootPath[idx])) {
            const edge = graph.getOutgoingEdges(spurNode)
              .find(e => e.toNodeId === result.nodeIds[j + 1]);
            if (edge) blockedEdges.add(edge.id);
          }
        }
      }

      // Block root path nodes except spur
      const blockedNodes = new Set(constraints?.avoidNodes ?? []);
      for (let n = 0; n < j; n++) {
        blockedNodes.add(rootPath[n]);
      }

      const spurConstraints: PathConstraints = {
        ...constraints,
        avoidEdges: blockedEdges,
        avoidNodes: blockedNodes,
      };

      const spurPath = dijkstra(graph, spurNode, to, optimizeFor, spurConstraints);
      if (!spurPath) continue;

      // Combine root + spur
      const combined: PathResult = {
        nodeIds: [...rootPath.slice(0, -1), ...spurPath.nodeIds],
        edgeIds: [...rootEdges, ...spurPath.edgeIds],
        totalDurationHours: spurPath.totalDurationHours, // approximate
        totalCostUsd: spurPath.totalCostUsd,
        totalDistanceKm: spurPath.totalDistanceKm,
        overallRisk: spurPath.overallRisk,
        reliability: spurPath.reliability,
        score: spurPath.score,
      };

      const isDuplicate = candidates.some(c =>
        c.nodeIds.length === combined.nodeIds.length &&
        c.nodeIds.every((n, idx) => n === combined.nodeIds[idx])
      );
      if (!isDuplicate) candidates.push(combined);
    }

    if (candidates.length === 0) break;

    // Pick the best candidate
    candidates.sort((a, b) => a.score - b.score);
    results.push(candidates.shift()!);
  }

  return results;
}

/**
 * Multi-stop routing: computes optimal path from origin through ordered waypoints to destination.
 * Each segment is independently optimized using Dijkstra, then segments are stitched together.
 * Returns null if any segment is unroutable.
 */
export function multiStopRoute(
  graph: InMemoryGraph,
  origin: string,
  destination: string,
  waypoints: string[],
  optimizeFor: OptimizeFor,
  constraints?: PathConstraints
): MultiStopResult | null {
  // Build ordered stop list: origin → waypoint1 → waypoint2 → ... → destination
  const stops = [origin, ...waypoints, destination];
  const segments: PathResult[] = [];

  for (let i = 0; i < stops.length - 1; i++) {
    const from = stops[i];
    const to = stops[i + 1];

    const segment = dijkstra(graph, from, to, optimizeFor, constraints);
    if (!segment) return null; // unroutable segment

    segments.push(segment);
  }

  // Stitch segments: deduplicate junction nodes (last node of seg N = first node of seg N+1)
  const allNodeIds: string[] = [];
  const allEdgeIds: string[] = [];

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (i === 0) {
      allNodeIds.push(...seg.nodeIds);
    } else {
      // Skip first node of this segment (it's the last node of the previous)
      allNodeIds.push(...seg.nodeIds.slice(1));
    }
    allEdgeIds.push(...seg.edgeIds);
  }

  const totalDurationHours = segments.reduce((s, seg) => s + seg.totalDurationHours, 0);
  const totalCostUsd = segments.reduce((s, seg) => s + seg.totalCostUsd, 0);
  const totalDistanceKm = segments.reduce((s, seg) => s + seg.totalDistanceKm, 0);
  const totalRisk = segments.reduce((s, seg) => s + seg.overallRisk * seg.edgeIds.length, 0);
  const totalEdges = allEdgeIds.length || 1;

  return {
    segments,
    stops,
    totalDurationHours,
    totalCostUsd,
    totalDistanceKm,
    overallRisk: totalRisk / totalEdges,
    reliability: 1 - (totalRisk / totalEdges),
    score: segments.reduce((s, seg) => s + seg.score, 0),
    nodeIds: allNodeIds,
    edgeIds: allEdgeIds,
  };
}
