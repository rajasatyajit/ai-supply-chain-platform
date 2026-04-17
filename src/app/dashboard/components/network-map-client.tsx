"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";

// ─── Types ──────────────────────────────────────────────────────────────────

interface GeoJSONResponse {
  nodes: GeoJSON.FeatureCollection<GeoJSON.Point>;
  edges: GeoJSON.FeatureCollection<GeoJSON.LineString>;
  stats: {
    visibleNodes: number;
    visibleEdges: number;
    totalNodes: number;
    totalEdges: number;
    byType: Record<string, number>;
  };
}

interface FacilityResult {
  id: string;
  name: string;
  type: string;
  region: string;
  country: string;
  lat: number;
  lng: number;
}

interface StopDetail {
  id: string;
  name: string;
  type?: string;
  region?: string;
  country?: string;
  lat?: number;
  lng?: number;
}

interface RouteSegment {
  nodeIds: string[];
  edgeIds: string[];
  totalDurationHours: number;
  totalCostUsd: number;
  totalDistanceKm: number;
  overallRisk: number;
  reliability: number;
  score: number;
  stopDetails?: StopDetail[];
  geometry?: [number, number][];
}

interface RouteResponse {
  type: "direct" | "multi-stop";
  origin?: StopDetail;
  destination?: StopDetail;
  recommended?: RouteSegment & { stopDetails: StopDetail[] };
  alternatives?: (RouteSegment & { stopDetails: StopDetail[] })[];
  route?: {
    segments: RouteSegment[];
    stops: string[];
    stopDetails: StopDetail[];
    totalDurationHours: number;
    totalCostUsd: number;
    totalDistanceKm: number;
    overallRisk: number;
    reliability: number;
    score: number;
    nodeIds: string[];
    geometry?: [number, number][];
  };
  computeTimeMs: number;
  optimizeFor: string;
  error?: string;
  missing?: string[];
}

type OptimizeFor = "time" | "cost" | "risk" | "balanced";
type SelectionMode = "origin" | "destination" | "waypoint" | null;

// ─── Constants ──────────────────────────────────────────────────────────────

const FACILITY_COLORS: Record<string, string> = {
  seaport: "#3b82f6",
  airport: "#22d3ee",
  distribution_center: "#f59e0b",
  factory: "#a855f7",
  manufacturing_hub: "#c084fc",
  granary: "#22c55e",
  rail_terminal: "#f97316",
  warehouse: "#6b7280",
  inland_port: "#14b8a6",
  border_crossing: "#ef4444",
};

const FACILITY_ICONS: Record<string, string> = {
  seaport: "⚓", airport: "✈", distribution_center: "📦", factory: "🏭",
  manufacturing_hub: "🏭", granary: "🌾", rail_terminal: "🚂", warehouse: "🏬",
  inland_port: "🚢", border_crossing: "🛂",
};

const FACILITY_LABELS: Record<string, string> = {
  seaport: "Seaport", airport: "Airport", distribution_center: "Distribution Center",
  factory: "Factory", manufacturing_hub: "Manufacturing Hub", granary: "Granary",
  rail_terminal: "Rail Terminal", warehouse: "Warehouse", inland_port: "Inland Port",
  border_crossing: "Border Crossing",
};

const MODE_COLORS: Record<string, string> = {
  maritime: "#3b82f6", air: "#22d3ee", road: "#71717a", rail: "#f97316", pipeline: "#a855f7",
};

// ─── Helpers ────────────────────────────────────────────────────────────────

function fmt(hours: number): string {
  if (hours < 1) return `${Math.round(hours * 60)}m`;
  if (hours < 24) return `${hours.toFixed(1)}h`;
  const d = Math.floor(hours / 24);
  const h = Math.round(hours % 24);
  return h > 0 ? `${d}d ${h}h` : `${d}d`;
}
function fmtCost(usd: number): string {
  if (usd >= 1_000_000) return `$${(usd / 1_000_000).toFixed(1)}M`;
  if (usd >= 1_000) return `$${(usd / 1_000).toFixed(0)}K`;
  return `$${usd.toFixed(0)}`;
}
function fmtDist(km: number): string {
  if (km >= 1000) return `${(km / 1000).toFixed(1)}K km`;
  return `${km.toFixed(0)} km`;
}

// ─── Fetch helpers ──────────────────────────────────────────────────────────

const BATCH_SIZE = 500;

function buildBaseParams(bounds: maplibregl.LngLatBounds, zoom: number): URLSearchParams {
  const sw = bounds.getSouthWest();
  const ne = bounds.getNorthEast();
  const maxEdges = zoom >= 8 ? 4000 : zoom >= 5 ? 2000 : 800;
  return new URLSearchParams({
    format: "geojson",
    south: sw.lat.toFixed(4),
    west: sw.lng.toFixed(4),
    north: ne.lat.toFixed(4),
    east: ne.lng.toFixed(4),
    zoom: String(Math.round(zoom)),
    maxEdges: String(maxEdges),
  });
}

interface BatchResponse {
  nodes?: GeoJSON.FeatureCollection<GeoJSON.Point>;
  edges?: GeoJSON.FeatureCollection<GeoJSON.LineString>;
  stats: GeoJSONResponse["stats"];
  pagination: { offset: number; limit: number; total: number; hasMore: boolean };
}

async function fetchBatch(
  bounds: maplibregl.LngLatBounds,
  zoom: number,
  layer: "nodes" | "edges",
  offset: number,
  signal?: AbortSignal,
): Promise<BatchResponse> {
  const params = buildBaseParams(bounds, zoom);
  params.set("layer", layer);
  params.set("offset", String(offset));
  params.set("limit", String(BATCH_SIZE));
  const res = await fetch(`/api/graph?${params}`, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function searchFacilities(query: string): Promise<FacilityResult[]> {
  if (query.length < 2) return [];
  const res = await fetch(`/api/route-planner?search=${encodeURIComponent(query)}&limit=10`);
  const data = await res.json();
  return data.results ?? [];
}

// ─── FacilitySearch sub-component ───────────────────────────────────────────

function FacilitySearchInput({
  placeholder,
  value,
  onChange,
  onClear,
  onPickFromMap,
  selectionActive,
}: {
  placeholder: string;
  value: FacilityResult | null;
  onChange: (f: FacilityResult) => void;
  onClear: () => void;
  onPickFromMap?: () => void;
  selectionActive?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<FacilityResult[]>([]);
  const [open, setOpen] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const doSearch = useCallback((q: string) => {
    clearTimeout(debounceRef.current);
    if (q.length < 2) { setResults([]); setOpen(false); return; }
    debounceRef.current = setTimeout(async () => {
      const r = await searchFacilities(q);
      setResults(r);
      setOpen(r.length > 0);
    }, 180);
  }, []);

  if (value) {
    return (
      <div className="flex items-center gap-1.5 bg-gray-800/80 rounded-lg px-2.5 py-1.5 group min-w-0">
        <span className="text-xs flex-shrink-0">{FACILITY_ICONS[value.type] ?? "📍"}</span>
        <span className="text-xs text-gray-200 truncate flex-1 font-medium">{value.name}</span>
        <span className="text-[10px] text-gray-500 flex-shrink-0">{value.country}</span>
        <button onClick={onClear} className="text-gray-600 hover:text-gray-300 ml-0.5 text-[10px] opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">✕</button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center gap-1">
        <input
          className="flex-1 min-w-0 bg-gray-800/80 border border-gray-700/50 rounded-lg px-2.5 py-1.5 text-xs text-gray-200 placeholder-gray-600 focus:border-blue-500/50 focus:outline-none focus:ring-1 focus:ring-blue-500/20 transition-all"
          placeholder={placeholder}
          value={query}
          onChange={(e) => { setQuery(e.target.value); doSearch(e.target.value); }}
          onFocus={() => { if (results.length > 0) setOpen(true); }}
        />
        {onPickFromMap && (
          <button
            onClick={onPickFromMap}
            className={`p-1.5 rounded-lg text-[11px] transition-all flex-shrink-0 ${
              selectionActive
                ? "bg-blue-600 text-white shadow-lg shadow-blue-500/30"
                : "bg-gray-800/80 text-gray-500 hover:text-gray-300 hover:bg-gray-700/80"
            }`}
            title="Pick from map"
          >📌</button>
        )}
      </div>
      {open && results.length > 0 && (
        <div className="absolute z-[2000] left-0 right-0 mt-1 bg-gray-900/98 border border-gray-700 rounded-lg shadow-2xl max-h-52 overflow-y-auto backdrop-blur-sm">
          {results.map((r) => (
            <button
              key={r.id}
              className="w-full text-left px-2.5 py-2 hover:bg-gray-800 text-xs flex items-center gap-2 transition-colors border-b border-gray-800/50 last:border-0"
              onClick={() => { onChange(r); setQuery(""); setOpen(false); setResults([]); }}
            >
              <span className="text-[11px] flex-shrink-0">{FACILITY_ICONS[r.type] ?? "📍"}</span>
              <span className="text-gray-200 truncate flex-1">{r.name}</span>
              <span className="text-[10px] text-gray-600 flex-shrink-0">{FACILITY_LABELS[r.type] ?? r.type}</span>
              <span className="text-[10px] text-gray-600 flex-shrink-0">{r.country}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── Main Component ─────────────────────────────────────────────────────────

export default function NetworkMapClient() {
  const mapContainer = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const loadTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const dataLoadedRef = useRef(false);

  // Stats
  const [stats, setStats] = useState<GeoJSONResponse["stats"] | null>(null);

  // Route planner state
  const [origin, setOrigin] = useState<FacilityResult | null>(null);
  const [destination, setDestination] = useState<FacilityResult | null>(null);
  const [waypoints, setWaypoints] = useState<(FacilityResult | null)[]>([]);
  const [optimizeFor, setOptimizeFor] = useState<OptimizeFor>("balanced");
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeResult, setRouteResult] = useState<RouteResponse | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [selectionMode, setSelectionMode] = useState<SelectionMode>(null);
  const [selectedAlt, setSelectedAlt] = useState(0);
  const [plannerCollapsed, setPlannerCollapsed] = useState(false);

  // Vessel tracking state
  const [vesselCount, setVesselCount] = useState(0);
  const [vesselsVisible, setVesselsVisible] = useState(true);
  const vesselSourceRef = useRef<EventSource | null>(null);

  // Refs for selection mode callback
  const selectionModeRef = useRef<SelectionMode>(null);
  const originRef = useRef(origin);
  const destinationRef = useRef(destination);
  const waypointsRef = useRef(waypoints);
  useEffect(() => { selectionModeRef.current = selectionMode; }, [selectionMode]);
  useEffect(() => { originRef.current = origin; }, [origin]);
  useEffect(() => { destinationRef.current = destination; }, [destination]);
  useEffect(() => { waypointsRef.current = waypoints; }, [waypoints]);

  // ─── Abort controller for cancelling in-flight batch loads ─────────────
  const abortRef = useRef<AbortController | null>(null);

  // ─── Load graph data for current viewport in batches ──────────────────
  const loadViewportData = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    clearTimeout(loadTimerRef.current);
    loadTimerRef.current = setTimeout(() => {
      // Cancel any previous in-flight batch sequence
      if (abortRef.current) abortRef.current.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      const bounds = map.getBounds();
      const zoom = map.getZoom();

      // Load nodes and edges in PARALLEL — each stream loads its own batches
      const loadLayer = async (
        layerType: "nodes" | "edges",
        sourceName: string,
        featureKey: "nodes" | "edges",
      ) => {
        const accumulated: GeoJSON.Feature[] = [];
        let offset = 0;
        let hasMore = true;
        while (hasMore) {
          if (controller.signal.aborted) return;
          const batch = await fetchBatch(bounds, zoom, layerType, offset, controller.signal);
          if (controller.signal.aborted) return;

          if (layerType === "nodes") setStats(batch.stats);

          const features = (batch[featureKey] as GeoJSON.FeatureCollection | undefined)?.features ?? [];
          accumulated.push(...features);

          const src = map.getSource(sourceName) as maplibregl.GeoJSONSource | undefined;
          if (src) {
            src.setData({ type: "FeatureCollection", features: [...accumulated] });
          }

          hasMore = batch.pagination.hasMore;
          offset += BATCH_SIZE;
        }
      };

      Promise.all([
        loadLayer("nodes", "nodes", "nodes"),
        loadLayer("edges", "edges", "edges"),
      ]).then(() => {
        dataLoadedRef.current = true;
      }).catch((e) => {
        if (e instanceof DOMException && e.name === "AbortError") return;
      });
    }, 150);
  }, []);

  // ─── Track when container is ready ─────────────────────────────────────
  const [containerReady, setContainerReady] = useState(false);

  useEffect(() => {
    const el = mapContainer.current;
    if (!el) return;
    // If already has dimensions, mark ready immediately
    if (el.clientWidth > 0 && el.clientHeight > 0) {
      setContainerReady(true);
      return;
    }
    // Wait for layout via ResizeObserver
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0 && entry.contentRect.height > 0) {
          setContainerReady(true);
          ro.disconnect();
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // ─── Initialize MapLibre ──────────────────────────────────────────────
  useEffect(() => {
    if (!mapContainer.current || mapRef.current || !containerReady) return;

    // Dark style with full geographic context but ZERO political boundaries.
    // Whitelists every OpenMapTiles source-layer EXCEPT "boundary".
    // This avoids rendering admin-0/1/2 lines that may not comply with
    // Indian territorial law (or any other jurisdiction's boundary disputes).
    const darkNoBordersStyle: maplibregl.StyleSpecification = {
      version: 8,
      name: "Dark-NoBorders",
      sources: {
        openmaptiles: {
          type: "vector",
          url: "https://tiles.openfreemap.org/planet",
          attribution: "&copy; <a href='https://openfreemap.org'>OpenFreeMap</a> &copy; <a href='https://www.openstreetmap.org/copyright'>OSM</a>",
        },
      },
      glyphs: "https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf",
      layers: [
        // ── Background ───────────────────────────────────────────────
        { id: "background", type: "background", paint: { "background-color": "#0d1117" } },

        // ── Water ────────────────────────────────────────────────────
        {
          id: "water",
          type: "fill",
          source: "openmaptiles",
          "source-layer": "water",
          paint: { "fill-color": "#0a1628" },
        },
        {
          id: "waterway",
          type: "line",
          source: "openmaptiles",
          "source-layer": "waterway",
          minzoom: 6,
          paint: {
            "line-color": "#0e1a30",
            "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.4, 10, 1, 14, 2.5],
          },
        },

        // ── Landcover (forests, grass, ice) ──────────────────────────
        {
          id: "landcover-forest",
          type: "fill",
          source: "openmaptiles",
          "source-layer": "landcover",
          filter: ["==", ["get", "class"], "wood"],
          paint: { "fill-color": "#0f1d15", "fill-opacity": 0.5 },
        },
        {
          id: "landcover-grass",
          type: "fill",
          source: "openmaptiles",
          "source-layer": "landcover",
          filter: ["==", ["get", "class"], "grass"],
          paint: { "fill-color": "#111a12", "fill-opacity": 0.4 },
        },
        {
          id: "landcover-other",
          type: "fill",
          source: "openmaptiles",
          "source-layer": "landcover",
          filter: ["all", ["!=", ["get", "class"], "wood"], ["!=", ["get", "class"], "grass"]],
          paint: { "fill-color": "#101820", "fill-opacity": 0.3 },
        },

        // ── Landuse ──────────────────────────────────────────────────
        {
          id: "landuse-residential",
          type: "fill",
          source: "openmaptiles",
          "source-layer": "landuse",
          minzoom: 4,
          filter: ["==", ["get", "class"], "residential"],
          paint: { "fill-color": "#12161e", "fill-opacity": ["interpolate", ["linear"], ["zoom"], 4, 0.1, 8, 0.4] },
        },
        {
          id: "landuse-industrial",
          type: "fill",
          source: "openmaptiles",
          "source-layer": "landuse",
          minzoom: 5,
          filter: ["in", ["get", "class"], ["literal", ["industrial", "commercial", "retail"]]],
          paint: { "fill-color": "#161820", "fill-opacity": 0.5 },
        },

        // ── Parks ────────────────────────────────────────────────────
        {
          id: "park",
          type: "fill",
          source: "openmaptiles",
          "source-layer": "park",
          minzoom: 6,
          paint: { "fill-color": "#0f1d15", "fill-opacity": 0.35 },
        },

        // ── Roads (motorway → tertiary) ──────────────────────────────
        {
          id: "roads-motorway-casing",
          type: "line",
          source: "openmaptiles",
          "source-layer": "transportation",
          minzoom: 4,
          filter: ["all", ["==", ["get", "class"], "motorway"], ["!=", ["get", "brunnel"], "tunnel"]],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#1a2540",
            "line-width": ["interpolate", ["linear"], ["zoom"], 4, 0.8, 8, 2, 12, 5, 16, 12],
            "line-opacity": ["interpolate", ["linear"], ["zoom"], 4, 0.3, 8, 0.6],
          },
        },
        {
          id: "roads-motorway",
          type: "line",
          source: "openmaptiles",
          "source-layer": "transportation",
          minzoom: 4,
          filter: ["all", ["==", ["get", "class"], "motorway"], ["!=", ["get", "brunnel"], "tunnel"]],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#1e2a3a",
            "line-width": ["interpolate", ["linear"], ["zoom"], 4, 0.5, 8, 1.5, 12, 3.5, 16, 8],
          },
        },
        {
          id: "roads-trunk",
          type: "line",
          source: "openmaptiles",
          "source-layer": "transportation",
          minzoom: 5,
          filter: ["==", ["get", "class"], "trunk"],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#1a2535",
            "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.4, 8, 1, 12, 2.5, 16, 6],
          },
        },
        {
          id: "roads-primary",
          type: "line",
          source: "openmaptiles",
          "source-layer": "transportation",
          minzoom: 6,
          filter: ["==", ["get", "class"], "primary"],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#182030",
            "line-width": ["interpolate", ["linear"], ["zoom"], 6, 0.3, 10, 1, 14, 2.5],
          },
        },
        {
          id: "roads-secondary",
          type: "line",
          source: "openmaptiles",
          "source-layer": "transportation",
          minzoom: 8,
          filter: ["==", ["get", "class"], "secondary"],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#151c28",
            "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.2, 12, 0.8, 16, 2],
          },
        },
        {
          id: "roads-tertiary",
          type: "line",
          source: "openmaptiles",
          "source-layer": "transportation",
          minzoom: 10,
          filter: ["==", ["get", "class"], "tertiary"],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#131a24",
            "line-width": ["interpolate", ["linear"], ["zoom"], 10, 0.2, 14, 0.6, 16, 1.5],
          },
        },

        // ── Rail lines ───────────────────────────────────────────────
        {
          id: "rail",
          type: "line",
          source: "openmaptiles",
          "source-layer": "transportation",
          minzoom: 5,
          filter: ["==", ["get", "class"], "rail"],
          paint: {
            "line-color": "#2a1e3a",
            "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.4, 10, 1, 14, 2],
            "line-dasharray": [3, 3],
          },
        },

        // ── Aeroways (runways, taxiways) ─────────────────────────────
        {
          id: "aeroway-runway",
          type: "line",
          source: "openmaptiles",
          "source-layer": "aeroway",
          minzoom: 10,
          filter: ["==", ["get", "class"], "runway"],
          paint: {
            "line-color": "#1e2230",
            "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1, 14, 6],
          },
        },
        {
          id: "aeroway-taxiway",
          type: "line",
          source: "openmaptiles",
          "source-layer": "aeroway",
          minzoom: 12,
          filter: ["==", ["get", "class"], "taxiway"],
          paint: {
            "line-color": "#1a1e28",
            "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.5, 14, 2],
          },
        },

        // ── Place labels (country names, cities) ─────────────────────
        {
          id: "place-country",
          type: "symbol",
          source: "openmaptiles",
          "source-layer": "place",
          minzoom: 2,
          maxzoom: 7,
          filter: ["==", ["get", "class"], "country"],
          layout: {
            "text-field": ["get", "name:en"],
            "text-size": ["interpolate", ["linear"], ["zoom"], 2, 10, 5, 14],
            "text-font": ["Open Sans Regular"],
            "text-transform": "uppercase",
            "text-letter-spacing": 0.15,
            "text-max-width": 8,
          },
          paint: {
            "text-color": "#3d4555",
            "text-halo-color": "#0d1117",
            "text-halo-width": 1.5,
          },
        },
        {
          id: "place-city",
          type: "symbol",
          source: "openmaptiles",
          "source-layer": "place",
          minzoom: 5,
          filter: ["==", ["get", "class"], "city"],
          layout: {
            "text-field": ["get", "name:en"],
            "text-size": ["interpolate", ["linear"], ["zoom"], 5, 9, 10, 13],
            "text-font": ["Open Sans Regular"],
            "text-max-width": 8,
          },
          paint: {
            "text-color": "#4b5563",
            "text-halo-color": "#0d1117",
            "text-halo-width": 1.2,
          },
        },
        {
          id: "place-town",
          type: "symbol",
          source: "openmaptiles",
          "source-layer": "place",
          minzoom: 8,
          filter: ["in", ["get", "class"], ["literal", ["town", "village"]]],
          layout: {
            "text-field": ["get", "name:en"],
            "text-size": ["interpolate", ["linear"], ["zoom"], 8, 8, 12, 11],
            "text-font": ["Open Sans Regular"],
            "text-max-width": 7,
          },
          paint: {
            "text-color": "#3d4555",
            "text-halo-color": "#0d1117",
            "text-halo-width": 1,
          },
        },

        // ── Road labels ──────────────────────────────────────────────
        {
          id: "road-labels",
          type: "symbol",
          source: "openmaptiles",
          "source-layer": "transportation_name",
          minzoom: 10,
          filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary"]]],
          layout: {
            "text-field": ["get", "name:en"],
            "text-size": 9,
            "text-font": ["Open Sans Regular"],
            "symbol-placement": "line",
            "text-rotation-alignment": "map",
            "text-max-angle": 30,
          },
          paint: {
            "text-color": "#3a4050",
            "text-halo-color": "#0d1117",
            "text-halo-width": 1,
          },
        },

        // ── Water labels ─────────────────────────────────────────────
        {
          id: "water-labels",
          type: "symbol",
          source: "openmaptiles",
          "source-layer": "water_name",
          minzoom: 4,
          layout: {
            "text-field": ["get", "name:en"],
            "text-size": ["interpolate", ["linear"], ["zoom"], 4, 10, 8, 14],
            "text-font": ["Open Sans Regular"],
            "text-letter-spacing": 0.2,
            "text-max-width": 8,
          },
          paint: {
            "text-color": "#1a3050",
            "text-halo-color": "#0a1628",
            "text-halo-width": 1,
          },
        },

        // ── INTENTIONALLY EXCLUDED: "boundary" source-layer ──────────
        // No admin-0, admin-1, or admin-2 boundary lines are rendered.
        // This avoids political border disputes across all jurisdictions.
      ],
    };

    const map = new maplibregl.Map({
      container: mapContainer.current,
      style: darkNoBordersStyle,
      center: [20, 25],
      zoom: 2.5,
      minZoom: 1.5,
      maxZoom: 14,
      attributionControl: false,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: true }), "bottom-right");
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-right");

    map.on("load", () => {
      // ── Edge source + layers ──────────────────────────────────────
      map.addSource("edges", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      // One layer per transport mode for distinct styling
      for (const [mode, color] of Object.entries(MODE_COLORS)) {
        map.addLayer({
          id: `edges-${mode}`,
          type: "line",
          source: "edges",
          filter: ["==", ["get", "mode"], mode],
          paint: {
            "line-color": color,
            "line-opacity": mode === "maritime" ? 0.35 : mode === "air" ? 0.2 : 0.15,
            "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.5, 6, 1.2, 10, 2],
          },
          layout: {
            "line-cap": "round",
            "line-join": "round",
          },
        });
        if (mode === "air") {
          map.setPaintProperty(`edges-${mode}`, "line-dasharray", [4, 4]);
        }
      }

      // ── Node source + layers ──────────────────────────────────────
      map.addSource("nodes", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      // Build match expression for facility type -> color
      const colorMatch: (string | string[])[] = ["match", ["get", "type"]];
      for (const [type, color] of Object.entries(FACILITY_COLORS)) {
        (colorMatch as unknown[]).push(type, color);
      }
      (colorMatch as unknown[]).push("#6b7280"); // fallback

      map.addLayer({
        id: "nodes-circle",
        type: "circle",
        source: "nodes",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 2, 2, 5, 3.5, 8, 5, 12, 8],
          "circle-color": colorMatch as unknown as maplibregl.ExpressionSpecification,
          "circle-opacity": 0.85,
          "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 2, 0.3, 8, 1],
          "circle-stroke-color": colorMatch as unknown as maplibregl.ExpressionSpecification,
          "circle-stroke-opacity": 0.5,
        },
      });

      // Node labels at higher zoom
      map.addLayer({
        id: "nodes-labels",
        type: "symbol",
        source: "nodes",
        minzoom: 7,
        layout: {
          "text-field": ["get", "name"],
          "text-size": 10,
          "text-offset": [0, 1.3],
          "text-anchor": "top",
          "text-max-width": 8,
          "text-font": ["Open Sans Regular"],
        },
        paint: {
          "text-color": "#d1d5db",
          "text-halo-color": "#111827",
          "text-halo-width": 1.5,
        },
      });

      // ── Route layers (initially empty) ────────────────────────────
      map.addSource("route", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      // Route glow
      map.addLayer({
        id: "route-glow",
        type: "line",
        source: "route",
        paint: {
          "line-color": "#f59e0b",
          "line-opacity": 0.3,
          "line-width": 10,
          "line-blur": 4,
        },
        layout: { "line-cap": "round", "line-join": "round" },
      });

      // Route main line
      map.addLayer({
        id: "route-line",
        type: "line",
        source: "route",
        paint: {
          "line-color": "#fbbf24",
          "line-opacity": 0.9,
          "line-width": 3,
        },
        layout: { "line-cap": "round", "line-join": "round" },
      });

      // Route direction arrows
      map.addLayer({
        id: "route-arrows",
        type: "line",
        source: "route",
        paint: {
          "line-color": "#ffffff",
          "line-opacity": 0.6,
          "line-width": 1.5,
          "line-dasharray": [0.5, 4],
        },
        layout: { "line-cap": "round" },
      });

      // Route stop markers source
      map.addSource("route-stops", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "route-stops-circle",
        type: "circle",
        source: "route-stops",
        paint: {
          "circle-radius": 7,
          "circle-color": [
            "match", ["get", "stopType"],
            "origin", "#22c55e",
            "destination", "#ef4444",
            "waypoint", "#3b82f6",
            "#f59e0b",
          ] as unknown as maplibregl.ExpressionSpecification,
          "circle-stroke-width": 2.5,
          "circle-stroke-color": "#ffffff",
        },
      });

      map.addLayer({
        id: "route-stops-label",
        type: "symbol",
        source: "route-stops",
        layout: {
          "text-field": ["get", "name"],
          "text-size": 11,
          "text-offset": [0, 1.5],
          "text-anchor": "top",
          "text-font": ["Open Sans Regular"],
        },
        paint: {
          "text-color": "#fbbf24",
          "text-halo-color": "#111827",
          "text-halo-width": 2,
        },
      });

      // ── Vessel tracking layer ──────────────────────────────────────
      map.addSource("vessels", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });

      map.addLayer({
        id: "vessel-markers",
        type: "circle",
        source: "vessels",
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 2, 3, 6, 5, 10, 8],
          "circle-color": [
            "match", ["get", "vesselType"],
            "container", "#3b82f6",
            "bulk", "#f59e0b",
            "tanker", "#ef4444",
            "#6b7280",
          ] as unknown as maplibregl.ExpressionSpecification,
          "circle-stroke-width": 1.5,
          "circle-stroke-color": "#ffffff",
          "circle-opacity": 0.9,
        },
      });

      map.addLayer({
        id: "vessel-labels",
        type: "symbol",
        source: "vessels",
        minzoom: 6,
        layout: {
          "text-field": ["get", "name"],
          "text-size": 10,
          "text-offset": [0, 1.4],
          "text-anchor": "top",
          "text-font": ["Open Sans Regular"],
        },
        paint: {
          "text-color": "#9ca3af",
          "text-halo-color": "#111827",
          "text-halo-width": 1.5,
        },
      });

      // ── Interaction ───────────────────────────────────────────────

      // Hover cursor
      map.on("mouseenter", "nodes-circle", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "nodes-circle", () => {
        map.getCanvas().style.cursor = selectionModeRef.current ? "crosshair" : "";
      });

      // Click node
      map.on("click", "nodes-circle", (e) => {
        const feature = e.features?.[0];
        if (!feature || feature.geometry.type !== "Point") return;
        const props = feature.properties;
        const coords = feature.geometry.coordinates as [number, number];

        // If in selection mode, set origin/destination/waypoint
        if (selectionModeRef.current) {
          const facility: FacilityResult = {
            id: props.id,
            name: props.name,
            type: props.type,
            region: props.region,
            country: props.country,
            lat: coords[1],
            lng: coords[0],
          };

          // Dispatch a custom event so React state can be updated
          window.dispatchEvent(new CustomEvent("map-select-facility", { detail: { mode: selectionModeRef.current, facility } }));
          return;
        }

        // Normal click — show popup
        if (popupRef.current) popupRef.current.remove();

        const statusColor = props.status === "operational" ? "#22c55e" : props.status === "degraded" ? "#eab308" : "#ef4444";

        popupRef.current = new maplibregl.Popup({ offset: 12, closeButton: true, maxWidth: "280px" })
          .setLngLat(coords)
          .setHTML(`
            <div style="font-family: system-ui; color: #e5e7eb; font-size: 12px;">
              <div style="font-weight: 700; font-size: 13px; margin-bottom: 6px; display: flex; align-items: center; gap: 4px;">
                <span>${FACILITY_ICONS[props.type] ?? ""}</span>
                <span>${props.name}</span>
              </div>
              <div style="display: grid; grid-template-columns: 70px 1fr; gap: 2px 8px; font-size: 11px;">
                <span style="color: #9ca3af;">Type</span><span>${FACILITY_LABELS[props.type] ?? props.type}</span>
                <span style="color: #9ca3af;">Country</span><span>${props.country}</span>
                <span style="color: #9ca3af;">Region</span><span>${props.region}</span>
                <span style="color: #9ca3af;">Status</span><span style="color: ${statusColor};">${props.status}</span>
                ${props.congestionLevel > 0 ? `<span style="color: #9ca3af;">Congestion</span><span>${(props.congestionLevel * 100).toFixed(0)}%</span>` : ""}
              </div>
              <div style="margin-top: 6px; font-size: 9px; color: #6b7280; font-family: monospace;">${props.id}</div>
            </div>
          `)
          .addTo(map);
      });

      // Vessel hover cursor
      map.on("mouseenter", "vessel-markers", () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", "vessel-markers", () => {
        map.getCanvas().style.cursor = selectionModeRef.current ? "crosshair" : "";
      });

      // Click vessel
      map.on("click", "vessel-markers", (e) => {
        const feature = e.features?.[0];
        if (!feature || feature.geometry.type !== "Point") return;
        const p = feature.properties;
        const coords = feature.geometry.coordinates as [number, number];

        if (popupRef.current) popupRef.current.remove();

        const typeColor = p.vesselType === "container" ? "#3b82f6" : p.vesselType === "bulk" ? "#f59e0b" : "#ef4444";

        popupRef.current = new maplibregl.Popup({ offset: 12, closeButton: true, maxWidth: "260px" })
          .setLngLat(coords)
          .setHTML(`
            <div style="font-family: system-ui; color: #e5e7eb; font-size: 12px;">
              <div style="font-weight: 700; font-size: 13px; margin-bottom: 6px;">
                ${p.name}
              </div>
              <div style="display: grid; grid-template-columns: 60px 1fr; gap: 2px 8px; font-size: 11px;">
                <span style="color: #9ca3af;">Type</span><span style="color: ${typeColor}; text-transform: capitalize;">${p.vesselType}</span>
                <span style="color: #9ca3af;">MMSI</span><span style="font-family: monospace;">${p.mmsi}</span>
                <span style="color: #9ca3af;">Speed</span><span>${Number(p.sog).toFixed(1)} kn</span>
                <span style="color: #9ca3af;">Course</span><span>${Number(p.cog).toFixed(0)}&deg;</span>
                <span style="color: #9ca3af;">Progress</span><span>${(Number(p.progress) * 100).toFixed(1)}%</span>
                <span style="color: #9ca3af;">From</span><span style="font-size:10px;">${p.fromPort}</span>
                <span style="color: #9ca3af;">To</span><span style="font-size:10px;">${p.toPort}</span>
              </div>
            </div>
          `)
          .addTo(map);
      });

      // Load data
      loadViewportData();
    });

    // Reload on move/zoom
    map.on("moveend", loadViewportData);

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [loadViewportData, containerReady]);

  // ─── Live polling: auto-refresh data every 30s to show new discoveries ──
  useEffect(() => {
    const interval = setInterval(() => {
      if (mapRef.current && dataLoadedRef.current) {
        loadViewportData();
      }
    }, 30_000);
    return () => clearInterval(interval);
  }, [loadViewportData]);

  // ─── Vessel tracking SSE connection ────────────────────────────────────
  useEffect(() => {
    if (!vesselsVisible) {
      // Close SSE if vessels are hidden
      if (vesselSourceRef.current) {
        vesselSourceRef.current.close();
        vesselSourceRef.current = null;
      }
      // Clear vessel markers from map
      const map = mapRef.current;
      if (map) {
        const src = map.getSource("vessels") as maplibregl.GeoJSONSource | undefined;
        if (src) src.setData({ type: "FeatureCollection", features: [] });
      }
      setVesselCount(0);
      return;
    }

    // Wait for map to be ready
    const map = mapRef.current;
    if (!map) return;

    const es = new EventSource("/api/tracking/stream?interval=5");
    vesselSourceRef.current = es;

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type !== "positions" || !Array.isArray(data.vessels)) return;

        const features = data.vessels.map((v: {
          mmsi: string; name: string; lat: number; lng: number;
          sog: number; cog: number; heading: number; vesselType: string;
          fromPort: string; toPort: string; progress: number;
        }) => ({
          type: "Feature" as const,
          geometry: { type: "Point" as const, coordinates: [v.lng, v.lat] },
          properties: {
            mmsi: v.mmsi,
            name: v.name,
            sog: v.sog,
            cog: v.cog,
            heading: v.heading,
            vesselType: v.vesselType,
            fromPort: v.fromPort,
            toPort: v.toPort,
            progress: v.progress,
          },
        }));

        const src = map.getSource("vessels") as maplibregl.GeoJSONSource | undefined;
        if (src) {
          src.setData({ type: "FeatureCollection", features });
          setVesselCount(features.length);
        }
      } catch { /* ignore parse errors */ }
    };

    es.onerror = () => {
      // EventSource auto-reconnects; nothing to do
    };

    return () => {
      es.close();
      vesselSourceRef.current = null;
    };
  }, [vesselsVisible, containerReady]);

  // ─── Listen for map facility selection events ─────────────────────────
  useEffect(() => {
    function handler(e: Event) {
      const { mode, facility } = (e as CustomEvent).detail as { mode: SelectionMode; facility: FacilityResult };
      if (mode === "origin") setOrigin(facility);
      else if (mode === "destination") setDestination(facility);
      else if (mode === "waypoint") {
        setWaypoints(prev => {
          const idx = prev.findIndex(w => w === null);
          if (idx >= 0) return prev.map((v, i) => i === idx ? facility : v);
          return prev;
        });
      }
      setSelectionMode(null);
    }
    window.addEventListener("map-select-facility", handler);
    return () => window.removeEventListener("map-select-facility", handler);
  }, []);

  // ─── Update cursor when selection mode changes ────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = selectionMode ? "crosshair" : "";
  }, [selectionMode]);

  // ─── Draw route on map when result changes ────────────────────────────
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    const routeSource = map.getSource("route") as maplibregl.GeoJSONSource | undefined;
    const stopsSource = map.getSource("route-stops") as maplibregl.GeoJSONSource | undefined;
    if (!routeSource || !stopsSource) return;

    if (!routeResult) {
      routeSource.setData({ type: "FeatureCollection", features: [] });
      stopsSource.setData({ type: "FeatureCollection", features: [] });
      return;
    }

    // Get the active route's stop details (with coords)
    let stops: StopDetail[] = [];
    if (routeResult.type === "multi-stop" && routeResult.route) {
      stops = routeResult.route.stopDetails;
    } else if (routeResult.type === "direct") {
      const active = selectedAlt === 0 ? routeResult.recommended : routeResult.alternatives?.[selectedAlt - 1];
      if (active) stops = active.stopDetails;
    }

    // Filter stops with valid coordinates
    const coordStops = stops.filter(s => s.lat != null && s.lng != null);
    if (coordStops.length < 2) {
      routeSource.setData({ type: "FeatureCollection", features: [] });
      stopsSource.setData({ type: "FeatureCollection", features: [] });
      return;
    }

    // Route line — use API-provided polyline geometry if available
    let routeGeometry: [number, number][] | undefined;
    if (routeResult.type === "multi-stop" && routeResult.route?.geometry) {
      routeGeometry = routeResult.route.geometry;
    } else if (routeResult.type === "direct") {
      const active = selectedAlt === 0 ? routeResult.recommended : routeResult.alternatives?.[selectedAlt - 1];
      routeGeometry = active?.geometry;
    }

    const lineCoords = routeGeometry && routeGeometry.length >= 2
      ? routeGeometry
      : coordStops.map(s => [s.lng!, s.lat!]);

    routeSource.setData({
      type: "FeatureCollection",
      features: [{
        type: "Feature",
        geometry: { type: "LineString", coordinates: lineCoords },
        properties: {},
      }],
    });

    // Route stop markers
    const stopFeatures = coordStops.map((s, i) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [s.lng!, s.lat!] },
      properties: {
        id: s.id,
        name: s.name,
        stopType: i === 0 ? "origin" : i === coordStops.length - 1 ? "destination" : "waypoint",
      },
    }));
    stopsSource.setData({ type: "FeatureCollection", features: stopFeatures });

    // Fit bounds to route
    const lngs = coordStops.map(s => s.lng!);
    const lats = coordStops.map(s => s.lat!);
    map.fitBounds(
      [[Math.min(...lngs) - 5, Math.min(...lats) - 5], [Math.max(...lngs) + 5, Math.max(...lats) + 5]],
      { padding: { top: 60, bottom: 40, left: 340, right: 60 }, maxZoom: 8, duration: 1200 }
    );
  }, [routeResult, selectedAlt]);

  // ─── Compute route ────────────────────────────────────────────────────
  const computeRoute = useCallback(async () => {
    if (!origin || !destination) return;
    setRouteLoading(true);
    setRouteError(null);
    setRouteResult(null);
    setSelectedAlt(0);
    try {
      const body: Record<string, unknown> = {
        origin: origin.id,
        destination: destination.id,
        optimizeFor,
        alternatives: 3,
      };
      const wp = waypoints.filter(Boolean).map(w => w!.id);
      if (wp.length > 0) body.waypoints = wp;
      const res = await fetch("/api/route-planner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data: RouteResponse = await res.json();
      if (!res.ok) setRouteError(data.error ?? `Error ${res.status}`);
      else setRouteResult(data);
    } catch (e) {
      setRouteError(e instanceof Error ? e.message : "Network error");
    } finally {
      setRouteLoading(false);
    }
  }, [origin, destination, waypoints, optimizeFor]);

  const clearRoute = useCallback(() => {
    setRouteResult(null);
    setRouteError(null);
    setSelectedAlt(0);
  }, []);

  const clearAll = useCallback(() => {
    setOrigin(null);
    setDestination(null);
    setWaypoints([]);
    clearRoute();
  }, [clearRoute]);

  // ─── Derived data for results display ─────────────────────────────────
  const routeData = routeResult?.type === "multi-stop" ? routeResult.route : routeResult?.recommended;
  const hasRoute = routeResult && !routeError && routeData;

  const optimizeOptions: { value: OptimizeFor; label: string; icon: string }[] = [
    { value: "balanced", label: "Balanced", icon: "⚖" },
    { value: "time", label: "Fastest", icon: "⚡" },
    { value: "cost", label: "Cheapest", icon: "💰" },
    { value: "risk", label: "Safest", icon: "🛡" },
  ];

  // ─── Render ───────────────────────────────────────────────────────────
  return (
    <div className="h-full w-full relative rounded-lg overflow-hidden border border-gray-800">
      {/* MapLibre container — inline styles ensure dimensions exist before CSS loads */}
      <div ref={mapContainer} className="absolute inset-0" style={{ width: "100%", height: "100%" }} />

      {/* ── Popup styling ── */}
      <style>{`
        .maplibregl-popup-content { background: #1f2937 !important; border-radius: 10px !important; padding: 12px !important; box-shadow: 0 8px 32px rgba(0,0,0,0.6) !important; border: 1px solid rgba(55,65,81,0.6) !important; }
        .maplibregl-popup-tip { border-top-color: #1f2937 !important; }
        .maplibregl-popup-close-button { color: #9ca3af !important; font-size: 16px !important; padding: 2px 6px !important; }
        .maplibregl-popup-close-button:hover { color: #e5e7eb !important; background: transparent !important; }
        .maplibregl-ctrl-group { background: rgba(17,24,39,0.9) !important; border: 1px solid rgba(55,65,81,0.5) !important; backdrop-filter: blur(8px); }
        .maplibregl-ctrl-group button { color: #e5e7eb !important; }
        .maplibregl-ctrl-group button + button { border-top: 1px solid rgba(55,65,81,0.5) !important; }
        .maplibregl-ctrl-group button:hover { background-color: #374151 !important; }
        .maplibregl-ctrl-attrib { background: rgba(8,8,16,0.85) !important; color: #4b5563 !important; font-size: 9px !important; }
        .maplibregl-ctrl-attrib a { color: #6b7280 !important; }
        .maplibregl-compact-show { background: rgba(17,24,39,0.9) !important; }
      `}</style>

      {/* ── Route Planner Overlay ── */}
      {plannerCollapsed ? (
        <button
          onClick={() => setPlannerCollapsed(false)}
          className="absolute top-3 left-3 z-10 w-10 h-10 bg-gray-900/95 backdrop-blur-md border border-gray-700/50 rounded-xl flex items-center justify-center text-gray-400 hover:text-white hover:bg-gray-800 transition-all shadow-2xl"
          title="Open route planner"
        >🧭</button>
      ) : (
        <div className="absolute top-3 left-3 z-10 w-[320px] bg-gray-900/95 backdrop-blur-md border border-gray-700/50 rounded-xl shadow-2xl overflow-hidden max-h-[calc(100%-24px)] flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-gray-800/50 flex-shrink-0">
            <div className="flex items-center gap-2">
              <span className="text-sm">🧭</span>
              <span className="text-xs font-semibold text-gray-200 tracking-wide">Route Planner</span>
            </div>
            <div className="flex items-center gap-1">
              {hasRoute && (
                <button onClick={clearAll} className="text-[10px] text-gray-500 hover:text-gray-300 px-1.5 py-0.5 rounded hover:bg-gray-800 transition-colors">Clear</button>
              )}
              <button onClick={() => setPlannerCollapsed(true)} className="text-gray-600 hover:text-gray-300 p-1 transition-colors" title="Minimize">
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none"><path d="M3 7h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>
              </button>
            </div>
          </div>

          {/* Scrollable content */}
          <div className="overflow-y-auto flex-1">
            {/* Stops */}
            <div className="p-3 space-y-2">
              {/* Origin */}
              <div className="flex items-start gap-2">
                <div className="flex flex-col items-center pt-2">
                  <div className="w-3 h-3 rounded-full bg-emerald-500 border-2 border-emerald-400 shadow-sm shadow-emerald-500/50 flex-shrink-0" />
                  {(waypoints.length > 0 || true) && <div className="w-px flex-1 bg-gray-700 mt-1 min-h-[8px]" />}
                </div>
                <div className="flex-1 min-w-0">
                  <FacilitySearchInput
                    placeholder="Origin facility..."
                    value={origin}
                    onChange={(f) => { setOrigin(f); setSelectionMode(null); }}
                    onClear={() => { setOrigin(null); clearRoute(); }}
                    onPickFromMap={() => setSelectionMode(selectionMode === "origin" ? null : "origin")}
                    selectionActive={selectionMode === "origin"}
                  />
                </div>
              </div>

              {/* Waypoints */}
              {waypoints.map((wp, idx) => (
                <div key={idx} className="flex items-start gap-2">
                  <div className="flex flex-col items-center pt-2">
                    <div className="w-2.5 h-2.5 rounded-full bg-blue-500 border-2 border-blue-400 flex-shrink-0" />
                    <div className="w-px flex-1 bg-gray-700 mt-1 min-h-[8px]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    {wp ? (
                      <div className="flex items-center gap-1.5 bg-gray-800/80 rounded-lg px-2.5 py-1.5 group">
                        <span className="text-xs flex-shrink-0">{FACILITY_ICONS[wp.type] ?? "📍"}</span>
                        <span className="text-xs text-gray-200 truncate flex-1 font-medium">{wp.name}</span>
                        <button onClick={() => { setWaypoints(w => w.filter((_, i) => i !== idx)); clearRoute(); }} className="text-gray-600 hover:text-red-400 text-[10px] opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0">✕</button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        <FacilitySearchInput
                          placeholder={`Stop ${idx + 1}...`}
                          value={null}
                          onChange={(f) => { setWaypoints(w => w.map((v, i) => i === idx ? f : v)); setSelectionMode(null); }}
                          onClear={() => { setWaypoints(w => w.filter((_, i) => i !== idx)); clearRoute(); }}
                          onPickFromMap={() => setSelectionMode(selectionMode === "waypoint" ? null : "waypoint")}
                          selectionActive={selectionMode === "waypoint"}
                        />
                        <button onClick={() => setWaypoints(w => w.filter((_, i) => i !== idx))} className="text-gray-600 hover:text-red-400 p-1 text-[10px] flex-shrink-0">✕</button>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {/* Destination */}
              <div className="flex items-start gap-2">
                <div className="flex flex-col items-center pt-2">
                  <div className="w-3 h-3 rounded-full bg-red-500 border-2 border-red-400 shadow-sm shadow-red-500/50 flex-shrink-0" />
                </div>
                <div className="flex-1 min-w-0">
                  <FacilitySearchInput
                    placeholder="Destination facility..."
                    value={destination}
                    onChange={(f) => { setDestination(f); setSelectionMode(null); }}
                    onClear={() => { setDestination(null); clearRoute(); }}
                    onPickFromMap={() => setSelectionMode(selectionMode === "destination" ? null : "destination")}
                    selectionActive={selectionMode === "destination"}
                  />
                </div>
              </div>

              {/* Add stop */}
              <button
                onClick={() => setWaypoints(w => [...w, null])}
                className="ml-5 text-[10px] text-gray-500 hover:text-blue-400 flex items-center gap-1 transition-colors py-0.5"
              >
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>
                Add stop
              </button>
            </div>

            {/* Selection mode banner */}
            {selectionMode && (
              <div className="mx-3 mb-2 px-2.5 py-1.5 bg-blue-900/40 border border-blue-500/30 rounded-lg flex items-center gap-2">
                <div className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
                <span className="text-[10px] text-blue-300">Click a facility on the map to set as {selectionMode}</span>
                <button onClick={() => setSelectionMode(null)} className="ml-auto text-[10px] text-blue-400 hover:text-blue-200">Cancel</button>
              </div>
            )}

            {/* Optimize mode */}
            <div className="px-3 pb-2">
              <div className="grid grid-cols-4 gap-1">
                {optimizeOptions.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setOptimizeFor(opt.value)}
                    className={`flex flex-col items-center gap-0.5 py-1.5 rounded-lg text-[10px] transition-all ${
                      optimizeFor === opt.value
                        ? "bg-gray-800 text-white ring-1 ring-gray-600"
                        : "text-gray-500 hover:text-gray-300 hover:bg-gray-800/50"
                    }`}
                  >
                    <span className="text-sm leading-none">{opt.icon}</span>
                    <span className="font-medium">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Compute button */}
            <div className="px-3 pb-3">
              <button
                onClick={computeRoute}
                disabled={!origin || !destination || routeLoading}
                className="w-full py-2 rounded-lg text-xs font-semibold transition-all disabled:bg-gray-800 disabled:text-gray-600 bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-500/20 active:scale-[0.98]"
              >
                {routeLoading ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg className="w-3.5 h-3.5 animate-spin" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/></svg>
                    Computing...
                  </span>
                ) : "Compute Route"}
              </button>
            </div>

            {/* Error */}
            {routeError && (
              <div className="mx-3 mb-3 px-2.5 py-2 bg-red-950/50 border border-red-800/50 rounded-lg text-[11px] text-red-400">
                {routeError}
              </div>
            )}

            {/* Results */}
            {hasRoute && routeData && (
              <div className="border-t border-gray-800/50">
                {/* Metrics */}
                <div className="grid grid-cols-4 divide-x divide-gray-800/50 text-center">
                  {[
                    { label: "Duration", value: fmt(routeData.totalDurationHours), color: "text-gray-100" },
                    { label: "Cost", value: fmtCost(routeData.totalCostUsd), color: "text-gray-100" },
                    { label: "Distance", value: fmtDist(routeData.totalDistanceKm), color: "text-gray-100" },
                    { label: "Risk", value: `${(routeData.overallRisk * 100).toFixed(0)}%`,
                      color: routeData.overallRisk < 0.3 ? "text-emerald-400" : routeData.overallRisk < 0.6 ? "text-yellow-400" : "text-red-400" },
                  ].map((m) => (
                    <div key={m.label} className="py-2.5 px-1">
                      <div className="text-[9px] text-gray-500 uppercase tracking-widest">{m.label}</div>
                      <div className={`text-sm font-bold ${m.color} mt-0.5`}>{m.value}</div>
                    </div>
                  ))}
                </div>

                {/* Multi-stop details */}
                {routeResult!.type === "multi-stop" && routeResult!.route && (
                  <div className="px-3 py-2 border-t border-gray-800/50 space-y-1">
                    <div className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">
                      {routeResult!.route!.stopDetails.length} Stops · {routeResult!.route!.segments.length} Segments
                    </div>
                    {routeResult!.route!.stopDetails.map((stop, i) => (
                      <div key={stop.id} className="flex items-center gap-2 py-0.5">
                        <div className={`w-2 h-2 rounded-full flex-shrink-0 ${
                          i === 0 ? "bg-emerald-500" : i === routeResult!.route!.stopDetails.length - 1 ? "bg-red-500" : "bg-blue-500"
                        }`} />
                        <span className="text-[11px] text-gray-300 truncate flex-1">{stop.name}</span>
                        <span className="text-[10px] text-gray-600 flex-shrink-0">{FACILITY_LABELS[stop.type ?? ""] ?? stop.type}</span>
                        {i < routeResult!.route!.segments.length && (
                          <span className="text-[10px] text-gray-500 tabular-nums flex-shrink-0">{fmt(routeResult!.route!.segments[i].totalDurationHours)}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Direct route + alternatives */}
                {routeResult!.type === "direct" && routeResult!.recommended && (
                  <div className="px-3 py-2 border-t border-gray-800/50">
                    <div className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">
                      Recommended · {routeResult!.recommended.stopDetails.length} hops
                    </div>
                    <div className="flex flex-wrap gap-x-1 gap-y-0.5 mb-2">
                      {routeResult!.recommended.stopDetails.map((stop, i) => (
                        <span key={stop.id} className="flex items-center gap-0.5">
                          <span className="text-[10px] text-gray-400" title={stop.name}>{stop.name}</span>
                          {i < routeResult!.recommended!.stopDetails.length - 1 && (
                            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" className="text-gray-600 flex-shrink-0"><path d="M3 5h4M5.5 3L7.5 5l-2 2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round"/></svg>
                          )}
                        </span>
                      ))}
                    </div>

                    {routeResult!.alternatives && routeResult!.alternatives.length > 0 && (
                      <div className="space-y-0.5 pt-1.5 border-t border-gray-800/30">
                        <div className="text-[9px] text-gray-500 uppercase tracking-widest mb-1">Alternatives</div>
                        {routeResult!.alternatives!.map((alt, i) => (
                          <button
                            key={i}
                            onClick={() => setSelectedAlt(i + 1)}
                            className={`w-full flex items-center gap-2 text-[10px] py-1 px-1.5 rounded transition-colors ${
                              selectedAlt === i + 1
                                ? "bg-gray-800 text-gray-200"
                                : "text-gray-500 hover:bg-gray-800/50 hover:text-gray-300"
                            }`}
                          >
                            <span className="text-gray-600 w-4 flex-shrink-0">#{i + 2}</span>
                            <span className="tabular-nums">{fmt(alt.totalDurationHours)}</span>
                            <span className="tabular-nums">{fmtCost(alt.totalCostUsd)}</span>
                            <span className="tabular-nums">{fmtDist(alt.totalDistanceKm)}</span>
                            <span className={`ml-auto tabular-nums flex-shrink-0 ${
                              alt.overallRisk < 0.3 ? "text-emerald-500" : alt.overallRisk < 0.6 ? "text-yellow-500" : "text-red-500"
                            }`}>
                              {(alt.overallRisk * 100).toFixed(0)}%
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Footer */}
                <div className="px-3 py-1.5 border-t border-gray-800/30 flex items-center justify-between text-[9px] text-gray-600">
                  <span>Computed in {routeResult!.computeTimeMs}ms</span>
                  <span className="uppercase">{routeResult!.optimizeFor}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Stats overlay (top right) ── */}
      <div className="absolute top-3 right-3 z-10 bg-gray-900/90 backdrop-blur-md border border-gray-700/50 rounded-xl px-3 py-2 text-xs text-gray-300 shadow-xl">
        {stats ? (
          <>
            <div><span className="text-gray-500">Visible:</span> {stats.visibleNodes.toLocaleString()} nodes · {stats.visibleEdges.toLocaleString()} edges</div>
            <div><span className="text-gray-500">Total:</span> {stats.totalNodes.toLocaleString()} nodes · {stats.totalEdges.toLocaleString()} edges</div>
          </>
        ) : (
          <div className="animate-pulse text-gray-500">Loading network...</div>
        )}
      </div>

      {/* ── Legend (bottom left) ── */}
      <div className="absolute bottom-3 left-3 z-10 bg-gray-900/90 backdrop-blur-md border border-gray-700/50 rounded-xl px-3 py-2 shadow-xl">
        <div className="flex flex-wrap gap-x-3 gap-y-0.5 max-w-xs">
          {Object.entries(FACILITY_COLORS).slice(0, 8).map(([type, color]) => (
            <div key={type} className="flex items-center gap-1">
              <span className="inline-block w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
              <span className="text-[9px] text-gray-500">{FACILITY_LABELS[type] ?? type}{stats?.byType[type] ? ` (${stats.byType[type].toLocaleString()})` : ""}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ── Vessel tracking toggle (bottom right, above mode legend) ── */}
      <div className="absolute bottom-[160px] right-3 z-10 bg-gray-900/90 backdrop-blur-md border border-gray-700/50 rounded-xl px-2.5 py-2 shadow-xl">
        <button
          onClick={() => setVesselsVisible(v => !v)}
          className="flex items-center gap-2 text-[10px] w-full"
        >
          <div className={`w-2 h-2 rounded-full ${vesselsVisible ? "bg-emerald-400 shadow-sm shadow-emerald-400/50" : "bg-gray-600"}`} />
          <span className={`font-medium ${vesselsVisible ? "text-gray-200" : "text-gray-500"}`}>
            Vessels {vesselCount > 0 ? `(${vesselCount})` : ""}
          </span>
        </button>
        {vesselsVisible && vesselCount > 0 && (
          <div className="flex flex-col gap-0.5 mt-1.5 pt-1.5 border-t border-gray-800/50">
            {([["container", "#3b82f6"], ["bulk", "#f59e0b"], ["tanker", "#ef4444"]] as const).map(([type, color]) => (
              <div key={type} className="flex items-center gap-1.5">
                <span className="inline-block w-2 h-2 rounded-full" style={{ backgroundColor: color }} />
                <span className="text-[9px] text-gray-500 capitalize">{type}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── Mode legend (bottom right, above nav controls) ── */}
      <div className="absolute bottom-[90px] right-3 z-10 bg-gray-900/90 backdrop-blur-md border border-gray-700/50 rounded-xl px-2.5 py-1.5 shadow-xl">
        <div className="flex flex-col gap-0.5">
          {Object.entries(MODE_COLORS).map(([mode, color]) => (
            <div key={mode} className="flex items-center gap-1.5">
              <span className="inline-block w-3 h-[2px] rounded-full" style={{ backgroundColor: color }} />
              <span className="text-[9px] text-gray-500 capitalize">{mode}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
