/**
 * Advanced graph analytics: PageRank, betweenness centrality, Louvain community detection.
 * Operates on the CSR representation for cache-friendly traversal.
 */

import type { CSRGraph } from './csr';
import { outEdges, outDegree, inEdges } from './csr';

// ── PageRank ────────────────────────────────────────────────────────────────

export interface PageRankResult {
  scores: Map<string, number>;
  iterations: number;
  converged: boolean;
}

/**
 * PageRank via power iteration.
 * @param damping - Damping factor (default 0.85)
 * @param epsilon - Convergence threshold (default 1e-6)
 * @param maxIter - Maximum iterations (default 100)
 */
export function pageRank(
  csr: CSRGraph,
  damping: number = 0.85,
  epsilon: number = 1e-6,
  maxIter: number = 100,
): PageRankResult {
  const n = csr.nodeCount;
  if (n === 0) return { scores: new Map(), iterations: 0, converged: true };

  let rank = new Float64Array(n).fill(1 / n);
  let next = new Float64Array(n);

  let iterations = 0;
  let converged = false;

  for (let iter = 0; iter < maxIter; iter++) {
    iterations++;
    next.fill((1 - damping) / n);

    // Distribute rank through outgoing edges
    for (let u = 0; u < n; u++) {
      const deg = outDegree(csr, u);
      if (deg === 0) {
        // Dangling node: distribute evenly
        const share = rank[u] / n;
        for (let v = 0; v < n; v++) next[v] += damping * share;
      } else {
        const share = rank[u] / deg;
        for (const { targetIdx } of outEdges(csr, u)) {
          next[targetIdx] += damping * share;
        }
      }
    }

    // Check convergence (L1 norm)
    let diff = 0;
    for (let i = 0; i < n; i++) diff += Math.abs(next[i] - rank[i]);

    [rank, next] = [next, rank];

    if (diff < epsilon) {
      converged = true;
      break;
    }
  }

  const scores = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    scores.set(csr.nodeIds[i], rank[i]);
  }

  return { scores, iterations, converged };
}

// ── Betweenness Centrality ──────────────────────────────────────────────────

export interface BetweennessResult {
  scores: Map<string, number>;
  sampled: boolean;
  sampleCount: number;
}

/**
 * Betweenness centrality via Brandes' algorithm.
 * For large graphs, uses sampling for approximation.
 * @param maxSources - Max source nodes to sample (0 = all, exact computation)
 */
export function betweennessCentrality(
  csr: CSRGraph,
  maxSources: number = 0,
): BetweennessResult {
  const n = csr.nodeCount;
  const cb = new Float64Array(n); // centrality accumulator

  // Determine source set
  let sources: number[];
  let sampled = false;

  if (maxSources > 0 && maxSources < n) {
    // Uniform random sample via Fisher-Yates partial shuffle
    const indices = Array.from({ length: n }, (_, i) => i);
    for (let i = 0; i < maxSources; i++) {
      const j = i + Math.floor(Math.random() * (n - i));
      [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    sources = indices.slice(0, maxSources);
    sampled = true;
  } else {
    sources = Array.from({ length: n }, (_, i) => i);
  }

  // Brandes' algorithm for each source
  for (const s of sources) {
    const stack: number[] = [];
    const pred: number[][] = Array.from({ length: n }, () => []);
    const sigma = new Float64Array(n); // number of shortest paths
    sigma[s] = 1;
    const dist = new Int32Array(n).fill(-1);
    dist[s] = 0;

    // BFS
    const queue: number[] = [s];
    let qHead = 0;

    while (qHead < queue.length) {
      const v = queue[qHead++];
      stack.push(v);

      for (const { targetIdx: w } of outEdges(csr, v)) {
        // First visit?
        if (dist[w] < 0) {
          dist[w] = dist[v] + 1;
          queue.push(w);
        }
        // Shortest path through v?
        if (dist[w] === dist[v] + 1) {
          sigma[w] += sigma[v];
          pred[w].push(v);
        }
      }
    }

    // Back-propagation
    const delta = new Float64Array(n);
    while (stack.length > 0) {
      const w = stack.pop()!;
      for (const v of pred[w]) {
        delta[v] += (sigma[v] / sigma[w]) * (1 + delta[w]);
      }
      if (w !== s) {
        cb[w] += delta[w];
      }
    }
  }

  // Normalize: if sampled, scale by n/sampleCount
  const scale = sampled ? n / sources.length : 1;

  const scores = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    scores.set(csr.nodeIds[i], cb[i] * scale);
  }

  return { scores, sampled, sampleCount: sources.length };
}

// ── Closeness Centrality ────────────────────────────────────────────────────

/**
 * Closeness centrality: 1 / sum_of_shortest_path_distances.
 * Normalized by connected component size.
 */
export function closenessCentrality(csr: CSRGraph): Map<string, number> {
  const n = csr.nodeCount;
  const scores = new Map<string, number>();

  for (let s = 0; s < n; s++) {
    // BFS to find distances
    const dist = new Int32Array(n).fill(-1);
    dist[s] = 0;
    const queue: number[] = [s];
    let qHead = 0;
    let totalDist = 0;
    let reachable = 0;

    while (qHead < queue.length) {
      const v = queue[qHead++];
      for (const { targetIdx: w } of outEdges(csr, v)) {
        if (dist[w] < 0) {
          dist[w] = dist[v] + 1;
          totalDist += dist[w];
          reachable++;
          queue.push(w);
        }
      }
    }

    // Normalize by component size
    if (reachable > 0 && totalDist > 0) {
      scores.set(csr.nodeIds[s], (reachable / (n - 1)) * (reachable / totalDist));
    } else {
      scores.set(csr.nodeIds[s], 0);
    }
  }

  return scores;
}

// ── Louvain Community Detection ─────────────────────────────────────────────

export interface LouvainResult {
  communities: Map<string, number>;  // nodeId -> community index
  modularity: number;
  communityCount: number;
}

/**
 * Louvain modularity-based community detection.
 * Treats the graph as undirected for community structure.
 */
export function louvain(csr: CSRGraph): LouvainResult {
  const n = csr.nodeCount;
  if (n === 0) return { communities: new Map(), modularity: 0, communityCount: 0 };

  // Build undirected weighted adjacency (weight = edge count between pair)
  // Using a simpler representation for the Louvain algorithm
  const m2 = csr.edgeCount; // total edges (will use as 2m for directed graph treated as undirected)

  if (m2 === 0) {
    const communities = new Map<string, number>();
    for (let i = 0; i < n; i++) communities.set(csr.nodeIds[i], i);
    return { communities, modularity: 0, communityCount: n };
  }

  // Node degree (out + in for directed treated as undirected weight)
  const degree = new Float64Array(n);
  for (let u = 0; u < n; u++) {
    degree[u] = outDegree(csr, u);
    for (const {} of inEdges(csr, u)) {
      degree[u]++;
    }
  }

  // Community assignment
  const community = new Int32Array(n);
  for (let i = 0; i < n; i++) community[i] = i;

  // Sum of weights inside each community, and total degree of each community
  const sigmaIn = new Float64Array(n); // internal edges (self-loops in community graph)
  const sigmaTot = new Float64Array(n); // total degree of community
  for (let i = 0; i < n; i++) {
    sigmaTot[i] = degree[i];
  }

  const totalWeight = m2; // treating each directed edge as weight 1

  let improved = true;
  let iterations = 0;
  const maxIterations = 20;

  while (improved && iterations < maxIterations) {
    improved = false;
    iterations++;

    for (let u = 0; u < n; u++) {
      const currentCom = community[u];
      const ki = degree[u];

      // Count edges from u to each neighboring community
      const neighborComs = new Map<number, number>(); // communityId -> edge count
      for (const { targetIdx: v } of outEdges(csr, u)) {
        const vc = community[v];
        neighborComs.set(vc, (neighborComs.get(vc) ?? 0) + 1);
      }
      // Also count incoming edges (undirected treatment)
      for (const { sourceIdx: v } of inEdges(csr, u)) {
        const vc = community[v];
        neighborComs.set(vc, (neighborComs.get(vc) ?? 0) + 1);
      }

      // Remove u from its current community
      const kiIn = neighborComs.get(currentCom) ?? 0;
      sigmaIn[currentCom] -= kiIn;
      sigmaTot[currentCom] -= ki;

      // Find best community
      let bestCom = currentCom;
      let bestDeltaQ = 0;

      for (const [com, edgesToCom] of neighborComs) {
        // Modularity gain from moving u to com
        const deltaQ = edgesToCom / totalWeight - (sigmaTot[com] * ki) / (totalWeight * totalWeight);
        if (deltaQ > bestDeltaQ) {
          bestDeltaQ = deltaQ;
          bestCom = com;
        }
      }

      // Move u to best community
      community[u] = bestCom;
      sigmaIn[bestCom] += neighborComs.get(bestCom) ?? 0;
      sigmaTot[bestCom] += ki;

      if (bestCom !== currentCom) improved = true;
    }
  }

  // Compute modularity
  let modularity = 0;
  for (let u = 0; u < n; u++) {
    for (const { targetIdx: v } of outEdges(csr, u)) {
      if (community[u] === community[v]) {
        modularity += 1 - (degree[u] * degree[v]) / totalWeight;
      }
    }
  }
  modularity /= totalWeight;

  // Compact community IDs
  const comRemap = new Map<number, number>();
  let nextComId = 0;
  const communities = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    let mapped = comRemap.get(community[i]);
    if (mapped === undefined) {
      mapped = nextComId++;
      comRemap.set(community[i], mapped);
    }
    communities.set(csr.nodeIds[i], mapped);
  }

  return { communities, modularity, communityCount: nextComId };
}

// ── Disruption Cascade (BFS with weighted decay) ────────────────────────────

export interface CascadeResult {
  impactScores: Map<string, number>;  // nodeId -> impact (0-1)
  affectedNodes: number;
  wavefront: Map<string, number>;     // nodeId -> estimated time steps to impact
}

/**
 * Weighted disruption cascade: propagates from disrupted nodes
 * with decay proportional to edge reliability.
 */
export function disruptionCascade(
  csr: CSRGraph,
  disruptedNodeIds: string[],
  edgeReliability: Float64Array,  // indexed by edge internal index
  decayRate: number = 0.3,
): CascadeResult {
  const n = csr.nodeCount;
  const impact = new Float64Array(n);
  const wavefront = new Map<string, number>();

  // Initialize disrupted nodes
  const queue: Array<{ nodeIdx: number; severity: number; timeStep: number }> = [];
  for (const id of disruptedNodeIds) {
    const idx = csr.nodeIdToIdx.get(id);
    if (idx === undefined) continue;
    impact[idx] = 1.0;
    wavefront.set(id, 0);
    queue.push({ nodeIdx: idx, severity: 1.0, timeStep: 0 });
  }

  let qHead = 0;
  while (qHead < queue.length) {
    const { nodeIdx, severity, timeStep } = queue[qHead++];

    for (const { targetIdx, edgeIdx } of outEdges(csr, nodeIdx)) {
      const reliability = edgeReliability[edgeIdx];
      const propagated = severity * (1 - reliability) * (1 - decayRate);

      if (propagated > 0.01 && propagated > impact[targetIdx]) {
        impact[targetIdx] = propagated;
        wavefront.set(csr.nodeIds[targetIdx], timeStep + 1);
        queue.push({ nodeIdx: targetIdx, severity: propagated, timeStep: timeStep + 1 });
      }
    }
  }

  const impactScores = new Map<string, number>();
  let affectedNodes = 0;
  for (let i = 0; i < n; i++) {
    if (impact[i] > 0) {
      impactScores.set(csr.nodeIds[i], impact[i]);
      affectedNodes++;
    }
  }

  return { impactScores, affectedNodes, wavefront };
}
