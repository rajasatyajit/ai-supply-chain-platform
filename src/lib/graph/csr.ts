/**
 * Compressed Sparse Row (CSR) graph storage.
 * Cache-friendly adjacency representation for high-performance graph traversal.
 *
 * Layout:
 *   offsets[i] .. offsets[i+1] gives the range of indices into targets[] and edgeIndices[]
 *   that represent the outgoing edges from node i (by internal index).
 *
 * All lookups by string ID go through nodeIndex / edgeIndex maps.
 */

export interface CSRGraph {
  // Core CSR arrays
  offsets: Uint32Array;      // length = nodeCount + 1
  targets: Uint32Array;      // length = edgeCount (target node internal index)
  edgeIndices: Uint32Array;  // length = edgeCount (edge internal index)

  // Reverse CSR (for incoming edges)
  revOffsets: Uint32Array;
  revTargets: Uint32Array;   // source node internal index
  revEdgeIndices: Uint32Array;

  // Index maps
  nodeIdToIdx: Map<string, number>;
  edgeIdToIdx: Map<string, number>;
  nodeIds: string[];          // internal index -> string ID
  edgeIds: string[];          // internal index -> string ID

  nodeCount: number;
  edgeCount: number;
}

interface RawEdge {
  id: string;
  fromIdx: number;
  toIdx: number;
}

/**
 * Build CSR from node IDs and edges.
 * Edges are provided as (id, fromNodeId, toNodeId) triples.
 */
export function buildCSR(
  nodeIds: string[],
  edges: Array<{ id: string; fromNodeId: string; toNodeId: string }>,
): CSRGraph {
  const nodeCount = nodeIds.length;
  const edgeCount = edges.length;

  // Build node index
  const nodeIdToIdx = new Map<string, number>();
  for (let i = 0; i < nodeCount; i++) {
    nodeIdToIdx.set(nodeIds[i], i);
  }

  // Build edge index and resolve node references
  const edgeIdToIdx = new Map<string, number>();
  const edgeIdArr: string[] = [];
  const rawEdges: RawEdge[] = [];

  for (let i = 0; i < edgeCount; i++) {
    const e = edges[i];
    const fromIdx = nodeIdToIdx.get(e.fromNodeId);
    const toIdx = nodeIdToIdx.get(e.toNodeId);
    if (fromIdx === undefined || toIdx === undefined) continue;

    edgeIdToIdx.set(e.id, rawEdges.length);
    edgeIdArr.push(e.id);
    rawEdges.push({ id: e.id, fromIdx, toIdx });
  }

  const actualEdgeCount = rawEdges.length;

  // Forward CSR: sort edges by source node
  const forwardSorted = rawEdges.map((e, i) => ({ ...e, origIdx: i }));
  forwardSorted.sort((a, b) => a.fromIdx - b.fromIdx || a.toIdx - b.toIdx);

  const offsets = new Uint32Array(nodeCount + 1);
  const targets = new Uint32Array(actualEdgeCount);
  const edgeIndices = new Uint32Array(actualEdgeCount);

  for (let i = 0; i < actualEdgeCount; i++) {
    const e = forwardSorted[i];
    targets[i] = e.toIdx;
    edgeIndices[i] = e.origIdx;
    offsets[e.fromIdx + 1]++;
  }
  // Prefix sum
  for (let i = 1; i <= nodeCount; i++) {
    offsets[i] += offsets[i - 1];
  }

  // Reverse CSR: sort edges by target node
  const reverseSorted = rawEdges.map((e, i) => ({ ...e, origIdx: i }));
  reverseSorted.sort((a, b) => a.toIdx - b.toIdx || a.fromIdx - b.fromIdx);

  const revOffsets = new Uint32Array(nodeCount + 1);
  const revTargets = new Uint32Array(actualEdgeCount);
  const revEdgeIndices = new Uint32Array(actualEdgeCount);

  for (let i = 0; i < actualEdgeCount; i++) {
    const e = reverseSorted[i];
    revTargets[i] = e.fromIdx;
    revEdgeIndices[i] = e.origIdx;
    revOffsets[e.toIdx + 1]++;
  }
  for (let i = 1; i <= nodeCount; i++) {
    revOffsets[i] += revOffsets[i - 1];
  }

  return {
    offsets,
    targets,
    edgeIndices,
    revOffsets,
    revTargets,
    revEdgeIndices,
    nodeIdToIdx,
    edgeIdToIdx,
    nodeIds: [...nodeIds],
    edgeIds: edgeIdArr,
    nodeCount,
    edgeCount: actualEdgeCount,
  };
}

/** Iterate outgoing edges of a node by internal index. */
export function* outEdges(csr: CSRGraph, nodeIdx: number): Generator<{ targetIdx: number; edgeIdx: number }> {
  const start = csr.offsets[nodeIdx];
  const end = csr.offsets[nodeIdx + 1];
  for (let i = start; i < end; i++) {
    yield { targetIdx: csr.targets[i], edgeIdx: csr.edgeIndices[i] };
  }
}

/** Iterate incoming edges of a node by internal index. */
export function* inEdges(csr: CSRGraph, nodeIdx: number): Generator<{ sourceIdx: number; edgeIdx: number }> {
  const start = csr.revOffsets[nodeIdx];
  const end = csr.revOffsets[nodeIdx + 1];
  for (let i = start; i < end; i++) {
    yield { sourceIdx: csr.revTargets[i], edgeIdx: csr.revEdgeIndices[i] };
  }
}

/** Count outgoing edges for a node. */
export function outDegree(csr: CSRGraph, nodeIdx: number): number {
  return csr.offsets[nodeIdx + 1] - csr.offsets[nodeIdx];
}

/** Count incoming edges for a node. */
export function inDegree(csr: CSRGraph, nodeIdx: number): number {
  return csr.revOffsets[nodeIdx + 1] - csr.revOffsets[nodeIdx];
}
