/**
 * Graph analytics API — PageRank, centrality, community detection, disruption cascade.
 * Results are computed on-demand from the in-memory graph.
 */

import { NextRequest } from 'next/server';
import { logisticsGraph } from '@/lib/graph/graph';
import { loadGraphFromDb } from '@/lib/graph/db-repository';
import { httpRequestsTotal, httpRequestDuration, graphAnalyticsComputeTime, graphQueryTotal } from '@/lib/metrics/registry';

let initialized = false;

async function ensureLoaded() {
  if (initialized) return;
  try {
    const { nodes } = await loadGraphFromDb();
    if (nodes > 0) initialized = true;
  } catch { /* graph may already be loaded */ }
  initialized = true;
}

export async function GET(req: NextRequest) {
  const reqStart = performance.now();
  await ensureLoaded();
  graphQueryTotal.inc({ type: 'analytics' });

  const algo = req.nextUrl.searchParams.get('algorithm');
  const startTime = Date.now();

  switch (algo) {
    case 'pagerank': {
      const damping = parseFloat(req.nextUrl.searchParams.get('damping') ?? '0.85');
      const result = logisticsGraph.computePageRank(damping);
      // Return top 50 nodes by score
      const sorted = Array.from(result.scores.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 50)
        .map(([id, score]) => {
          const node = logisticsGraph.getNode(id);
          return { id, name: node?.name, type: node?.type, score };
        });
      const computeMs = Date.now() - startTime;
      graphAnalyticsComputeTime.observe({ algorithm: 'pagerank' }, computeMs / 1000);
      httpRequestDuration.observe({ route: '/api/graph-analytics', method: 'GET' }, (performance.now() - reqStart) / 1000);
      httpRequestsTotal.inc({ route: '/api/graph-analytics', method: 'GET', status: '200' });
      return Response.json({
        algorithm: 'pagerank',
        iterations: result.iterations,
        converged: result.converged,
        top50: sorted,
        computeTimeMs: computeMs,
      });
    }

    case 'betweenness': {
      const maxSources = parseInt(req.nextUrl.searchParams.get('maxSources') ?? '200');
      const result = logisticsGraph.computeBetweennessCentrality(maxSources);
      const sorted = Array.from(result.scores.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 50)
        .map(([id, score]) => {
          const node = logisticsGraph.getNode(id);
          return { id, name: node?.name, type: node?.type, score };
        });
      const computeMs = Date.now() - startTime;
      graphAnalyticsComputeTime.observe({ algorithm: 'betweenness' }, computeMs / 1000);
      httpRequestDuration.observe({ route: '/api/graph-analytics', method: 'GET' }, (performance.now() - reqStart) / 1000);
      httpRequestsTotal.inc({ route: '/api/graph-analytics', method: 'GET', status: '200' });
      return Response.json({
        algorithm: 'betweenness',
        sampled: result.sampled,
        sampleCount: result.sampleCount,
        top50: sorted,
        computeTimeMs: computeMs,
      });
    }

    case 'louvain': {
      const result = logisticsGraph.computeLouvain();
      // Group nodes by community
      const commGroups = new Map<number, Array<{ id: string; name?: string; type?: string }>>();
      for (const [id, com] of result.communities) {
        if (!commGroups.has(com)) commGroups.set(com, []);
        const node = logisticsGraph.getNode(id);
        commGroups.get(com)!.push({ id, name: node?.name, type: node?.type });
      }
      // Sort communities by size descending, show top 20
      const communities = Array.from(commGroups.entries())
        .sort((a, b) => b[1].length - a[1].length)
        .slice(0, 20)
        .map(([id, members]) => ({ communityId: id, memberCount: members.length, members: members.slice(0, 20) }));
      const computeMsL = Date.now() - startTime;
      graphAnalyticsComputeTime.observe({ algorithm: 'louvain' }, computeMsL / 1000);
      httpRequestDuration.observe({ route: '/api/graph-analytics', method: 'GET' }, (performance.now() - reqStart) / 1000);
      httpRequestsTotal.inc({ route: '/api/graph-analytics', method: 'GET', status: '200' });
      return Response.json({
        algorithm: 'louvain',
        communityCount: result.communityCount,
        modularity: result.modularity,
        communities,
        computeTimeMs: computeMsL,
      });
    }

    case 'cascade': {
      const nodeIds = req.nextUrl.searchParams.get('nodes')?.split(',').filter(Boolean) ?? [];
      if (nodeIds.length === 0) {
        httpRequestsTotal.inc({ route: '/api/graph-analytics', method: 'GET', status: '400' });
        return Response.json({ error: 'Provide ?nodes=id1,id2 for disruption cascade' }, { status: 400 });
      }
      const result = logisticsGraph.computeDisruptionCascade(nodeIds);
      const impacted = Array.from(result.impactScores.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 100)
        .map(([id, score]) => {
          const node = logisticsGraph.getNode(id);
          const timeStep = result.wavefront.get(id);
          return { id, name: node?.name, type: node?.type, impact: score, timeStep };
        });
      const computeMsC = Date.now() - startTime;
      graphAnalyticsComputeTime.observe({ algorithm: 'cascade' }, computeMsC / 1000);
      httpRequestDuration.observe({ route: '/api/graph-analytics', method: 'GET' }, (performance.now() - reqStart) / 1000);
      httpRequestsTotal.inc({ route: '/api/graph-analytics', method: 'GET', status: '200' });
      return Response.json({
        algorithm: 'disruption-cascade',
        disruptedNodes: nodeIds,
        affectedCount: result.affectedNodes,
        impacted,
        computeTimeMs: computeMsC,
      });
    }

    default:
      httpRequestsTotal.inc({ route: '/api/graph-analytics', method: 'GET', status: '200' });
      return Response.json({
        available: ['pagerank', 'betweenness', 'louvain', 'cascade'],
        usage: 'GET /api/graph-analytics?algorithm=pagerank',
      });
  }
}
