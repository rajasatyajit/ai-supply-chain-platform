import { buildSwarmConfig } from '@/config/swarms';
import { z } from 'zod';
import {
  prepareMapData,
  generateCongestionHeatmap,
  prepareRouteVisualization,
  generateDisruptionOverlay,
  computeDashboardMetrics,
  visualizationTools,
} from './tools';

const VisualizationOutput = z.object({
  mapData: z.object({
    facilities: z.array(z.object({
      id: z.string(),
      name: z.string(),
      lat: z.number(),
      lng: z.number(),
      type: z.string(),
      status: z.string(),
    })),
    routes: z.array(z.object({
      id: z.string(),
      points: z.array(z.object({ lat: z.number(), lng: z.number() })),
      status: z.string(),
    })),
  }),
  heatmapData: z.object({
    points: z.array(z.object({
      lat: z.number(),
      lng: z.number(),
      intensity: z.number(),
    })),
    maxIntensity: z.number(),
  }),
  metrics: z.object({
    totalFacilities: z.number(),
    activeRoutes: z.number(),
    avgCongestion: z.number(),
    disruptionCount: z.number(),
    onTimeDeliveryRate: z.number(),
  }),
  timestamp: z.string().datetime(),
});

export function getVisualizationSwarmConfig() {
  return buildSwarmConfig(
    'visualization',
    'Visualization',
    'Prepares supply chain data for UI rendering including maps, heatmaps, route overlays, and dashboard KPIs.',
    VisualizationOutput,
    {
      coordinator: 'Orchestrate data preparation for visualization. Delegate map data formatting, heatmap generation, route visualization, disruption overlays, and dashboard metric computation to specialist agents.',
      research: 'Gather raw facility locations, route geometries, congestion readings, and disruption reports needed for visualization layers.',
      analysis: 'Transform raw data into visualization-ready formats. Compute heatmap intensities, aggregate KPIs, and optimize data density for rendering performance.',
      verification: 'Validate that visualization data is complete, coordinates are within valid ranges, and metrics are consistent with underlying data.',
      critic: 'Evaluate visualization data quality. Flag missing facilities, broken route geometries, stale data, or misleading metric aggregations.',
      synthesis: 'Combine all visualization layers into a unified output with consistent styling parameters and synchronized timestamps.',
      qa: 'Verify the final output conforms to VisualizationOutput schema. Ensure all coordinates are valid, intensities are normalized, and metrics are non-negative.',
    },
    {
      research: { prepareMapData, generateDisruptionOverlay },
      analysis: { generateCongestionHeatmap, computeDashboardMetrics, prepareRouteVisualization },
      verification: { prepareMapData, computeDashboardMetrics },
      synthesis: { prepareRouteVisualization, generateCongestionHeatmap },
    },
    {
      maxIterations: 3,
      qualityThreshold: 0.8,
      consensusStrategy: 'weighted-vote',
    }
  );
}
