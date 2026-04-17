import { tool } from 'ai';
import { z } from 'zod';

export const prepareMapData = tool({
  description: 'Format facility locations and route geometries for map display, including status indicators and clustering at different zoom levels.',
  inputSchema: z.object({
    region: z.string().optional().describe('Filter to a specific region'),
    includeInactive: z.boolean().default(false).describe('Include inactive facilities'),
    zoomLevel: z.number().min(1).max(20).default(5).describe('Map zoom level for clustering'),
  }),
  execute: async (input) => {
    const facilities = [
      { id: 'port-shanghai', name: 'Port of Shanghai', lat: 31.23, lng: 121.47, type: 'port', status: 'operational', throughputPercent: 87 },
      { id: 'port-rotterdam', name: 'Port of Rotterdam', lat: 51.95, lng: 4.13, type: 'port', status: 'operational', throughputPercent: 72 },
      { id: 'port-la', name: 'Port of Los Angeles', lat: 33.74, lng: -118.27, type: 'port', status: 'congested', throughputPercent: 94 },
      { id: 'hub-singapore', name: 'Singapore Hub', lat: 1.26, lng: 103.84, type: 'hub', status: 'operational', throughputPercent: 65 },
      { id: 'warehouse-chicago', name: 'Chicago Distribution Center', lat: 41.88, lng: -87.63, type: 'warehouse', status: 'operational', throughputPercent: 58 },
      { id: 'port-dubai', name: 'Jebel Ali Port', lat: 25.01, lng: 55.06, type: 'port', status: 'operational', throughputPercent: 78 },
    ];

    const filtered = input.includeInactive ? facilities : facilities.filter((f) => f.status !== 'inactive');

    return {
      facilities: filtered,
      totalCount: filtered.length,
      clustered: input.zoomLevel < 4,
      region: input.region ?? 'global',
      generatedAt: new Date().toISOString(),
    };
  },
});

export const generateCongestionHeatmap = tool({
  description: 'Compute congestion intensity data for heatmap overlay on the map display.',
  inputSchema: z.object({
    resolution: z.enum(['low', 'medium', 'high']).default('medium').describe('Grid resolution for heatmap'),
    region: z.string().optional().describe('Filter to a specific region'),
    timeWindowHours: z.number().min(1).max(168).default(24).describe('Time window for congestion averaging'),
  }),
  execute: async (input) => {
    const gridSize = input.resolution === 'high' ? 50 : input.resolution === 'medium' ? 25 : 12;
    const hotspots = [
      { lat: 31.23, lng: 121.47, intensity: 0.89, name: 'Shanghai approaches' },
      { lat: 33.74, lng: -118.27, intensity: 0.95, name: 'LA/Long Beach complex' },
      { lat: 51.95, lng: 4.13, intensity: 0.62, name: 'Rotterdam channel' },
      { lat: 1.26, lng: 103.84, intensity: 0.71, name: 'Singapore strait' },
      { lat: 29.37, lng: 32.35, intensity: 0.58, name: 'Suez Canal' },
      { lat: 9.0, lng: -79.5, intensity: 0.44, name: 'Panama Canal' },
      { lat: 12.58, lng: 43.15, intensity: 0.67, name: 'Bab el-Mandeb strait' },
    ];

    const points = hotspots.map((h) => ({
      ...h,
      radiusKm: input.resolution === 'high' ? 20 : input.resolution === 'medium' ? 50 : 100,
    }));

    return {
      points,
      gridResolution: gridSize,
      maxIntensity: Math.max(...hotspots.map((h) => h.intensity)),
      avgIntensity: parseFloat((hotspots.reduce((s, h) => s + h.intensity, 0) / hotspots.length).toFixed(3)),
      timeWindowHours: input.timeWindowHours,
      generatedAt: new Date().toISOString(),
    };
  },
});

export const prepareRouteVisualization = tool({
  description: 'Format route data as map polylines with status coloring, waypoints, and estimated transit times.',
  inputSchema: z.object({
    routeIds: z.array(z.string()).optional().describe('Specific routes to visualize, or all if omitted'),
    includeAlternates: z.boolean().default(false).describe('Include alternate route options'),
    showWaypoints: z.boolean().default(true).describe('Include intermediate waypoints'),
  }),
  execute: async (input) => {
    const routes = [
      {
        id: 'route-shanghai-la',
        name: 'Shanghai to Los Angeles',
        status: 'active',
        congestionLevel: 0.78,
        color: '#e74c3c',
        points: [
          { lat: 31.23, lng: 121.47 },
          { lat: 34.05, lng: 140.0 },
          { lat: 40.0, lng: -170.0 },
          { lat: 33.74, lng: -118.27 },
        ],
        estimatedTransitDays: 14,
        vesselCount: 23,
      },
      {
        id: 'route-rotterdam-ny',
        name: 'Rotterdam to New York',
        status: 'active',
        congestionLevel: 0.45,
        color: '#2ecc71',
        points: [
          { lat: 51.95, lng: 4.13 },
          { lat: 50.0, lng: -20.0 },
          { lat: 40.71, lng: -74.01 },
        ],
        estimatedTransitDays: 9,
        vesselCount: 15,
      },
      {
        id: 'route-singapore-dubai',
        name: 'Singapore to Dubai',
        status: 'delayed',
        congestionLevel: 0.67,
        color: '#f39c12',
        points: [
          { lat: 1.26, lng: 103.84 },
          { lat: 6.0, lng: 80.0 },
          { lat: 12.58, lng: 43.15 },
          { lat: 25.01, lng: 55.06 },
        ],
        estimatedTransitDays: 11,
        vesselCount: 18,
      },
    ];

    const filtered = input.routeIds ? routes.filter((r) => input.routeIds!.includes(r.id)) : routes;

    return {
      routes: filtered,
      totalRoutes: filtered.length,
      showWaypoints: input.showWaypoints,
      includeAlternates: input.includeAlternates,
      generatedAt: new Date().toISOString(),
    };
  },
});

export const generateDisruptionOverlay = tool({
  description: 'Format active and predicted disruptions as map markers with severity indicators and impact radius.',
  inputSchema: z.object({
    severityFilter: z.enum(['all', 'medium', 'high', 'critical']).default('all').describe('Minimum severity to show'),
    includePredicted: z.boolean().default(true).describe('Include predicted/forecasted disruptions'),
    maxAge: z.number().min(1).max(168).default(48).describe('Maximum age in hours for disruptions to show'),
  }),
  execute: async (input) => {
    const disruptions = [
      {
        id: 'dis-001',
        type: 'weather',
        severity: 'high',
        title: 'Typhoon Warning - Western Pacific',
        lat: 25.0,
        lng: 130.0,
        radiusKm: 300,
        markerColor: '#e74c3c',
        isPredicted: false,
        startedAt: new Date(Date.now() - 12 * 3600000).toISOString(),
        estimatedEndAt: new Date(Date.now() + 36 * 3600000).toISOString(),
        affectedRoutes: ['route-shanghai-la'],
      },
      {
        id: 'dis-002',
        type: 'congestion',
        severity: 'medium',
        title: 'Port Congestion - Los Angeles',
        lat: 33.74,
        lng: -118.27,
        radiusKm: 50,
        markerColor: '#f39c12',
        isPredicted: false,
        startedAt: new Date(Date.now() - 72 * 3600000).toISOString(),
        estimatedEndAt: new Date(Date.now() + 96 * 3600000).toISOString(),
        affectedRoutes: ['route-shanghai-la'],
      },
      {
        id: 'dis-003',
        type: 'geopolitical',
        severity: 'critical',
        title: 'Strait Passage Restrictions - Bab el-Mandeb',
        lat: 12.58,
        lng: 43.15,
        radiusKm: 150,
        markerColor: '#c0392b',
        isPredicted: false,
        startedAt: new Date(Date.now() - 168 * 3600000).toISOString(),
        estimatedEndAt: null,
        affectedRoutes: ['route-singapore-dubai'],
      },
      {
        id: 'dis-pred-001',
        type: 'weather',
        severity: 'medium',
        title: 'Predicted Storm System - North Atlantic',
        lat: 45.0,
        lng: -35.0,
        radiusKm: 400,
        markerColor: '#f39c12',
        isPredicted: true,
        startedAt: new Date(Date.now() + 72 * 3600000).toISOString(),
        estimatedEndAt: new Date(Date.now() + 120 * 3600000).toISOString(),
        affectedRoutes: ['route-rotterdam-ny'],
      },
    ];

    const severityOrder = ['low', 'medium', 'high', 'critical'];
    const minIndex = severityOrder.indexOf(input.severityFilter === 'all' ? 'low' : input.severityFilter);
    const filtered = disruptions
      .filter((d) => severityOrder.indexOf(d.severity) >= minIndex)
      .filter((d) => input.includePredicted || !d.isPredicted);

    return {
      disruptions: filtered,
      totalCount: filtered.length,
      criticalCount: filtered.filter((d) => d.severity === 'critical').length,
      predictedCount: filtered.filter((d) => d.isPredicted).length,
      generatedAt: new Date().toISOString(),
    };
  },
});

export const computeDashboardMetrics = tool({
  description: 'Aggregate key performance indicators for the supply chain dashboard including delivery rates, costs, and utilization.',
  inputSchema: z.object({
    timeRange: z.enum(['1h', '6h', '24h', '7d', '30d']).default('24h').describe('Time range for metric aggregation'),
    includeSparklines: z.boolean().default(false).describe('Include sparkline data arrays for trend visualization'),
  }),
  execute: async (input) => {
    const sparklinePoints = input.includeSparklines ? 12 : 0;
    const generateSparkline = () =>
      sparklinePoints > 0 ? Array.from({ length: sparklinePoints }, () => parseFloat((Math.random() * 100).toFixed(1))) : undefined;

    return {
      metrics: {
        totalFacilities: 847,
        activeFacilities: 812,
        activeRoutes: 1243,
        totalVesselsInTransit: 3891,
        avgCongestionPercent: 42.7,
        onTimeDeliveryRate: 87.3,
        avgTransitDelayHours: 8.4,
        activeDisruptions: 14,
        criticalDisruptions: 3,
        totalContainersInTransit: 284500,
        utilizationRate: 76.8,
        costPerTEUAvg: 2847,
      },
      trends: {
        congestion: { current: 42.7, previous: 38.2, changePercent: 11.8, direction: 'up' as const, sparkline: generateSparkline() },
        onTimeDelivery: { current: 87.3, previous: 89.1, changePercent: -2.0, direction: 'down' as const, sparkline: generateSparkline() },
        disruptions: { current: 14, previous: 11, changePercent: 27.3, direction: 'up' as const, sparkline: generateSparkline() },
        costPerTEU: { current: 2847, previous: 2650, changePercent: 7.4, direction: 'up' as const, sparkline: generateSparkline() },
      },
      timeRange: input.timeRange,
      generatedAt: new Date().toISOString(),
    };
  },
});

export const visualizationTools = {
  prepareMapData,
  generateCongestionHeatmap,
  prepareRouteVisualization,
  generateDisruptionOverlay,
  computeDashboardMetrics,
};
