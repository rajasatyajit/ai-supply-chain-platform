/**
 * Route geometry dispatcher.
 * Maps edge transport mode to the appropriate routing engine
 * and returns a polyline of [lng, lat] coordinates.
 */

import type { GraphEdge, GraphNode } from '@/lib/graph/types';
import { greatCircleArc } from './engines/air';
import { maritimeRoute } from './engines/maritime';
import { roadRoute } from './engines/road';
import { railRoute } from './engines/rail';
import { simplifyForZoomLevels } from './simplify';

type Coord = [number, number]; // [lng, lat]

export interface RouteGeometryResult {
  polyline: Coord[];
  simplifiedZ5: Coord[];
  simplifiedZ9: Coord[];
  source: string; // engine that produced the geometry
}

/**
 * Compute route geometry for an edge between two facility nodes.
 * Dispatches to the appropriate engine based on the edge's transport mode.
 */
export async function getRouteGeometry(
  edge: GraphEdge,
  fromNode: GraphNode,
  toNode: GraphNode,
): Promise<RouteGeometryResult> {
  const from: Coord = [fromNode.lng, fromNode.lat];
  const to: Coord = [toNode.lng, toNode.lat];

  let polyline: Coord[];
  let source: string;

  switch (edge.mode) {
    case 'maritime':
      polyline = maritimeRoute(from, to);
      source = 'maritime-waypoints';
      break;

    case 'road':
      polyline = await roadRoute(from, to);
      source = polyline.length > 2 ? 'osrm' : 'great-circle';
      break;

    case 'rail':
      polyline = await railRoute(from, to);
      source = polyline.length > 2 ? 'osrm-rail-proxy' : 'great-circle';
      break;

    case 'air':
      polyline = greatCircleArc(from, to);
      source = 'great-circle';
      break;

    case 'pipeline':
      // Pipelines rendered as straight lines (no public routing data)
      polyline = greatCircleArc(from, to);
      source = 'great-circle';
      break;

    default:
      polyline = [from, to];
      source = 'straight-line';
  }

  const simplified = simplifyForZoomLevels(polyline);

  return {
    polyline: simplified.full,
    simplifiedZ5: simplified.z5,
    simplifiedZ9: simplified.z9,
    source,
  };
}
