import { buildSwarmConfig } from '@/config/swarms';
import { z } from 'zod';
import { discoveryTools } from './discovery-tools';
import { dataCollectionTools } from './tools';

export const DataCollectionOutput = z.object({
  collectedItems: z.array(z.object({
    id: z.string(),
    source: z.string(),
    type: z.string(),
    data: z.unknown(),
    collectedAt: z.string().datetime(),
    quality: z.number().min(0).max(1),
  })),
  sourceCount: z.number().int().min(0),
  dataQualityScore: z.number().min(0).max(1),
  timestamp: z.string().datetime(),
});

export type DataCollectionOutput = z.infer<typeof DataCollectionOutput>;

// Merge real discovery tools with legacy data tools
const allCollectionTools: Record<string, unknown> = {
  ...discoveryTools,
  ...dataCollectionTools,
};

const agentInstructions: Partial<Record<string, string>> = {
  coordinator: `You coordinate facility discovery and data collection across global logistics infrastructure. Your primary mission is to discover real-world facilities (seaports, airports, rail terminals, warehouses, factories, granaries) from OpenStreetMap and OurAirports data sources.

Assign discovery tasks by region and facility type. Prioritize regions with sparse data first. Use bounding boxes from these major regions:
- East Asia: south=20, west=100, north=55, east=145
- Southeast Asia: south=-11, west=95, north=21, east=140
- South Asia: south=5, west=60, north=38, east=98
- Middle East: south=12, west=32, north=42, east=63
- Western Europe: south=36, west=-10, north=60, east=15
- Eastern Europe: south=42, west=15, north=72, east=60
- North America: south=15, west=-170, north=72, east=-50
- South America: south=-56, west=-82, north=13, east=-34
- Sub-Saharan Africa: south=-35, west=-20, north=15, east=52
- North Africa: south=15, west=-18, north=38, east=40
- Oceania: south=-48, west=110, north=-8, east=180
- Central Asia: south=35, west=50, north=56, east=88`,

  research: `You are a logistics facility discovery agent. Use the real API tools to discover infrastructure:

1. Use discoverSeaportsOverpass to find ports and harbours in each region
2. Use discoverAirportsOurAirports to find airports (filter by country or type like large_airport, medium_airport)
3. Use discoverRailTerminals to find freight rail yards and stations
4. Use discoverFacilitiesOverpass for warehouses, factories, granaries, distribution centers
5. Use fetchFacilityDetails to enrich facilities missing country/region data via Nominatim reverse geocoding

Always provide bounding boxes when querying Overpass. Start with the region specified in the task, or cover all regions systematically. Set reasonable limits (50-200 per query) to avoid overwhelming APIs.`,

  analysis: `You analyze discovered facilities for completeness and data quality. Check:
- Are all major regions covered for the requested facility type?
- Do facilities have valid coordinates, names, and country codes?
- Are there duplicate facilities (same location, different sources)?
- What percentage of facilities are missing key metadata?
Use the discovery tools to fill gaps you identify.`,

  verification: `You verify discovered facilities against multiple sources. Cross-check:
- Do Overpass seaports match known major ports?
- Do OurAirports entries match Overpass aerodrome data?
- Are coordinates plausible for the claimed region/country?
- Use fetchFacilityDetails to verify suspicious entries via Nominatim.`,

  critic: `You critically evaluate the discovery results:
- Are we missing known major logistics hubs?
- Is there geographic bias (e.g., heavy Europe coverage, sparse Africa)?
- Are facility type classifications accurate?
- Should we query additional sub-regions with tighter bounding boxes for better coverage?`,

  synthesis: `You merge all discovered facilities into a deduplicated, quality-scored dataset. Resolve conflicts between Overpass and OurAirports data (prefer OurAirports for airports, Overpass for ports). Produce the final structured output with accurate counts and quality scores.`,

  qa: `You validate the final discovery output. Verify: facility counts are accurate, coordinates are within expected bounding boxes, no duplicate IDs, quality scores reflect actual data completeness, and the output schema is correctly populated.`,
};

const agentTools: Partial<Record<string, Record<string, unknown>>> = {
  research: allCollectionTools,
  analysis: allCollectionTools,
  verification: allCollectionTools,
};

export function getDataCollectionSwarmConfig() {
  return buildSwarmConfig(
    'data-collection',
    'Facility Discovery & Data Collection',
    'Discovers real-world logistics facilities (seaports, airports, rail terminals, warehouses, factories) from OpenStreetMap and OurAirports, enriches with geocoding, and collects operational data',
    DataCollectionOutput,
    agentInstructions,
    agentTools,
    { maxIterations: 3, qualityThreshold: 0.7 }
  );
}
