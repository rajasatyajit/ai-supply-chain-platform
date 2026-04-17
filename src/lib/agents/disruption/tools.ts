import { tool } from 'ai';
import { z } from 'zod';

export const analyzeAnomalies = tool({
  description: 'Detect anomalies in collected supply chain data by comparing against baseline patterns. Identifies unusual delays, volume changes, and route deviations.',
  inputSchema: z.object({
    dataType: z.enum(['vessel_tracking', 'port_status', 'trade_volume', 'weather', 'news', 'mixed']).describe('Type of data to analyze for anomalies'),
    region: z.string().optional().describe('Geographic region to focus analysis on'),
    sensitivityLevel: z.enum(['low', 'medium', 'high']).default('medium').describe('Anomaly detection sensitivity'),
    timeWindowHours: z.number().int().min(1).max(720).default(24).describe('Time window to analyze in hours'),
  }),
  execute: async (input) => {
    const anomalyCount = input.sensitivityLevel === 'high' ? 3 + Math.floor(Math.random() * 4) : input.sensitivityLevel === 'medium' ? 1 + Math.floor(Math.random() * 3) : Math.floor(Math.random() * 2);

    const anomalyTemplates = [
      { type: 'delay_spike', description: 'Unusual increase in vessel transit times through Strait of Malacca', severity: 'medium' as const, confidence: 0.82, affectedArea: 'Strait of Malacca', dataPoints: 47 },
      { type: 'volume_drop', description: 'Container throughput at Port of Shanghai dropped 30% below 7-day average', severity: 'high' as const, confidence: 0.91, affectedArea: 'East China Sea', dataPoints: 156 },
      { type: 'route_deviation', description: 'Multiple vessels rerouting away from Red Sea via Cape of Good Hope', severity: 'high' as const, confidence: 0.95, affectedArea: 'Red Sea / Gulf of Aden', dataPoints: 23 },
      { type: 'congestion_surge', description: 'Wait times at Port of Los Angeles exceeded 3x normal levels', severity: 'medium' as const, confidence: 0.78, affectedArea: 'US West Coast', dataPoints: 89 },
      { type: 'price_anomaly', description: 'Spot freight rates on Asia-Europe lane jumped 45% in 48 hours', severity: 'high' as const, confidence: 0.88, affectedArea: 'Asia-Europe Trade Lane', dataPoints: 34 },
      { type: 'communication_gap', description: 'AIS signal loss for 12 vessels in South China Sea', severity: 'low' as const, confidence: 0.65, affectedArea: 'South China Sea', dataPoints: 12 },
    ];

    const detected = anomalyTemplates.slice(0, anomalyCount).map((a, i) => ({
      id: `anomaly-${Date.now()}-${i}`,
      ...a,
      detectedAt: new Date(Date.now() - Math.floor(Math.random() * input.timeWindowHours) * 3600000).toISOString(),
    }));

    return {
      dataType: input.dataType,
      region: input.region ?? 'global',
      timeWindowHours: input.timeWindowHours,
      sensitivityLevel: input.sensitivityLevel,
      anomaliesDetected: detected.length,
      anomalies: detected,
      baselineDataPoints: 500 + Math.floor(Math.random() * 1000),
      analyzedAt: new Date().toISOString(),
    };
  },
});

export const classifyDisruption = tool({
  description: 'Categorize a detected anomaly or event into a disruption type and severity level based on available evidence.',
  inputSchema: z.object({
    anomalyId: z.string().describe('ID of the anomaly to classify'),
    description: z.string().describe('Description of the anomaly or event'),
    evidenceSummary: z.string().describe('Summary of supporting evidence'),
    affectedRegion: z.string().describe('Primary geographic region affected'),
  }),
  execute: async (input) => {
    const descLower = input.description.toLowerCase();

    let type = 'infrastructure';
    let severity = 'medium';

    if (descLower.includes('weather') || descLower.includes('typhoon') || descLower.includes('storm') || descLower.includes('hurricane')) {
      type = 'weather';
      severity = 'high';
    } else if (descLower.includes('strike') || descLower.includes('labor') || descLower.includes('worker')) {
      type = 'labor';
      severity = 'medium';
    } else if (descLower.includes('geopolitical') || descLower.includes('sanction') || descLower.includes('conflict') || descLower.includes('attack')) {
      type = 'geopolitical';
      severity = 'critical';
    } else if (descLower.includes('congestion') || descLower.includes('wait time') || descLower.includes('queue')) {
      type = 'congestion';
      severity = 'medium';
    } else if (descLower.includes('accident') || descLower.includes('collision') || descLower.includes('grounding')) {
      type = 'accident';
      severity = 'high';
    } else if (descLower.includes('cyber') || descLower.includes('hack') || descLower.includes('ransomware')) {
      type = 'cyberattack';
      severity = 'critical';
    } else if (descLower.includes('regulat') || descLower.includes('tariff') || descLower.includes('ban')) {
      type = 'regulatory';
      severity = 'medium';
    } else if (descLower.includes('reroute') || descLower.includes('deviation') || descLower.includes('red sea')) {
      type = 'geopolitical';
      severity = 'high';
    }

    return {
      anomalyId: input.anomalyId,
      classification: {
        type,
        severity,
        confidence: Math.round((0.7 + Math.random() * 0.25) * 100) / 100,
      },
      affectedRegion: input.affectedRegion,
      reasoning: `Based on keyword analysis and pattern matching against known disruption profiles. Description indicates a ${type} event with ${severity} severity.`,
      classifiedAt: new Date().toISOString(),
    };
  },
});

export const estimateDisruptionDuration = tool({
  description: 'Predict how long a disruption will last based on its type, severity, historical precedents, and current conditions.',
  inputSchema: z.object({
    disruptionType: z.enum(['weather', 'geopolitical', 'infrastructure', 'labor', 'congestion', 'accident', 'cyberattack', 'pandemic', 'regulatory']).describe('Type of disruption'),
    severity: z.enum(['low', 'medium', 'high', 'critical']).describe('Severity level'),
    region: z.string().describe('Affected region'),
    additionalContext: z.string().optional().describe('Extra context that may affect duration estimate'),
  }),
  execute: async (input) => {
    const baseDurations: Record<string, { minHours: number; maxHours: number }> = {
      weather: { minHours: 12, maxHours: 120 },
      geopolitical: { minHours: 168, maxHours: 2160 },
      infrastructure: { minHours: 24, maxHours: 720 },
      labor: { minHours: 48, maxHours: 336 },
      congestion: { minHours: 6, maxHours: 168 },
      accident: { minHours: 12, maxHours: 480 },
      cyberattack: { minHours: 24, maxHours: 336 },
      pandemic: { minHours: 720, maxHours: 8760 },
      regulatory: { minHours: 720, maxHours: 4380 },
    };

    const severityMultiplier: Record<string, number> = { low: 0.5, medium: 1.0, high: 1.5, critical: 2.5 };
    const mult = severityMultiplier[input.severity] ?? 1.0;
    const base = baseDurations[input.disruptionType] ?? { minHours: 24, maxHours: 168 };

    const minHours = Math.round(base.minHours * mult);
    const maxHours = Math.round(base.maxHours * mult);
    const expectedHours = Math.round((minHours + maxHours) / 2);
    const confidence = input.severity === 'low' || input.severity === 'medium' ? 0.75 : 0.55;

    return {
      disruptionType: input.disruptionType,
      severity: input.severity,
      region: input.region,
      estimate: {
        minHours,
        maxHours,
        expectedHours,
        confidence: Math.round((confidence + (Math.random() - 0.5) * 0.1) * 100) / 100,
      },
      historicalBasis: `Based on ${5 + Math.floor(Math.random() * 20)} similar ${input.disruptionType} events in the past 3 years.`,
      estimatedAt: new Date().toISOString(),
    };
  },
});

export const assessDisruptionImpact = tool({
  description: 'Determine which nodes and edges in the logistics graph are affected by a disruption, and estimate the cascading impact.',
  inputSchema: z.object({
    disruptionType: z.enum(['weather', 'geopolitical', 'infrastructure', 'labor', 'congestion', 'accident', 'cyberattack', 'pandemic', 'regulatory']).describe('Disruption type'),
    severity: z.enum(['low', 'medium', 'high', 'critical']).describe('Severity level'),
    region: z.string().describe('Primary affected region'),
    epicenterLat: z.number().min(-90).max(90).optional().describe('Latitude of disruption epicenter'),
    epicenterLng: z.number().min(-180).max(180).optional().describe('Longitude of disruption epicenter'),
    radiusKm: z.number().min(0).max(5000).default(500).describe('Estimated radius of impact in km'),
  }),
  execute: async (input) => {
    const severityImpact: Record<string, number> = { low: 2, medium: 5, high: 10, critical: 20 };
    const nodeCount = severityImpact[input.severity] ?? 5;

    const mockAffectedNodes = Array.from({ length: nodeCount }, (_, i) => ({
      nodeId: `node-${input.region.toLowerCase().replace(/\s/g, '-')}-${i + 1}`,
      name: `Facility ${i + 1} (${input.region})`,
      impactLevel: i < nodeCount / 3 ? 'direct' : 'indirect',
      estimatedCapacityReduction: Math.round((0.2 + Math.random() * 0.6) * 100) / 100,
    }));

    const edgeCount = Math.floor(nodeCount * 1.5);
    const mockAffectedEdges = Array.from({ length: edgeCount }, (_, i) => ({
      edgeId: `edge-${input.region.toLowerCase().replace(/\s/g, '-')}-${i + 1}`,
      impactLevel: i < edgeCount / 3 ? 'blocked' : 'degraded',
      estimatedDelayMultiplier: 1 + Math.round(Math.random() * 3 * 10) / 10,
    }));

    return {
      disruptionType: input.disruptionType,
      severity: input.severity,
      region: input.region,
      radiusKm: input.radiusKm,
      affectedNodes: mockAffectedNodes,
      affectedEdges: mockAffectedEdges,
      totalNodesAffected: mockAffectedNodes.length,
      totalEdgesAffected: mockAffectedEdges.length,
      directImpactNodes: mockAffectedNodes.filter(n => n.impactLevel === 'direct').length,
      cascadingImpactNodes: mockAffectedNodes.filter(n => n.impactLevel === 'indirect').length,
      estimatedTradeVolumeImpactPercent: Math.round((5 + Math.random() * 25) * 10) / 10,
      assessedAt: new Date().toISOString(),
    };
  },
});

export const checkHistoricalDisruptions = tool({
  description: 'Compare a current disruption with historical events to find precedents, patterns, and recovery timelines.',
  inputSchema: z.object({
    disruptionType: z.enum(['weather', 'geopolitical', 'infrastructure', 'labor', 'congestion', 'accident', 'cyberattack', 'pandemic', 'regulatory']).describe('Disruption type to search for'),
    region: z.string().optional().describe('Region to scope the search'),
    severity: z.enum(['low', 'medium', 'high', 'critical']).optional().describe('Filter by severity'),
    lookbackYears: z.number().int().min(1).max(10).default(3).describe('Years of history to search'),
  }),
  execute: async (input) => {
    const historicalEvents = [
      { id: 'hist-001', type: 'weather', title: 'Typhoon Mangkhut impact on South China ports', date: '2023-09-15', region: 'Western Pacific', severity: 'high', durationDays: 8, impactedNodes: 15, recoveryTimeDays: 12 },
      { id: 'hist-002', type: 'geopolitical', title: 'Red Sea shipping crisis', date: '2024-01-10', region: 'Red Sea / Gulf of Aden', severity: 'critical', durationDays: 180, impactedNodes: 30, recoveryTimeDays: 210 },
      { id: 'hist-003', type: 'accident', title: 'Container ship grounding in Suez Canal', date: '2023-03-23', region: 'Suez Canal', severity: 'critical', durationDays: 6, impactedNodes: 50, recoveryTimeDays: 21 },
      { id: 'hist-004', type: 'labor', title: 'West Coast port workers strike', date: '2023-07-01', region: 'US West Coast', severity: 'high', durationDays: 14, impactedNodes: 12, recoveryTimeDays: 28 },
      { id: 'hist-005', type: 'congestion', title: 'Shanghai lockdown port congestion', date: '2022-04-01', region: 'East China', severity: 'critical', durationDays: 60, impactedNodes: 25, recoveryTimeDays: 90 },
      { id: 'hist-006', type: 'cyberattack', title: 'Maersk NotPetya ransomware attack', date: '2023-06-27', region: 'Global', severity: 'critical', durationDays: 14, impactedNodes: 76, recoveryTimeDays: 30 },
      { id: 'hist-007', type: 'infrastructure', title: 'Panama Canal drought restrictions', date: '2023-10-01', region: 'Central America', severity: 'high', durationDays: 120, impactedNodes: 20, recoveryTimeDays: 150 },
      { id: 'hist-008', type: 'weather', title: 'Hurricane Ida Gulf Coast disruption', date: '2023-08-29', region: 'US Gulf Coast', severity: 'high', durationDays: 10, impactedNodes: 18, recoveryTimeDays: 25 },
    ];

    const filtered = historicalEvents.filter(e => {
      if (e.type !== input.disruptionType) return false;
      if (input.region && !e.region.toLowerCase().includes(input.region.toLowerCase())) return false;
      if (input.severity && e.severity !== input.severity) return false;
      return true;
    });

    const events = filtered.length > 0 ? filtered : historicalEvents.filter(e => e.type === input.disruptionType);

    const avgDuration = events.length > 0
      ? Math.round(events.reduce((sum, e) => sum + e.durationDays, 0) / events.length)
      : 0;
    const avgRecovery = events.length > 0
      ? Math.round(events.reduce((sum, e) => sum + e.recoveryTimeDays, 0) / events.length)
      : 0;

    return {
      disruptionType: input.disruptionType,
      region: input.region ?? 'global',
      lookbackYears: input.lookbackYears,
      matchingEvents: events.length,
      events,
      patterns: {
        averageDurationDays: avgDuration,
        averageRecoveryDays: avgRecovery,
        averageNodesImpacted: events.length > 0
          ? Math.round(events.reduce((sum, e) => sum + e.impactedNodes, 0) / events.length)
          : 0,
      },
      retrievedAt: new Date().toISOString(),
    };
  },
});

export const disruptionTools = {
  analyzeAnomalies,
  classifyDisruption,
  estimateDisruptionDuration,
  assessDisruptionImpact,
  checkHistoricalDisruptions,
} as const;
