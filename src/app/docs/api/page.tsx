import Link from "next/link";

function Endpoint({
  method,
  path,
  description,
  params,
  body,
  response,
  example,
}: {
  method: string;
  path: string;
  description: string;
  params?: { name: string; type: string; desc: string }[];
  body?: string;
  response: string;
  example?: string;
}) {
  return (
    <div className="border border-gray-800 rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-800 flex items-center gap-3">
        <span
          className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
            method === "GET"
              ? "bg-green-900/50 text-green-400"
              : method === "POST"
                ? "bg-blue-900/50 text-blue-400"
                : method === "DELETE"
                  ? "bg-red-900/50 text-red-400"
                  : "bg-gray-800 text-gray-400"
          }`}
        >
          {method}
        </span>
        <code className="text-sm text-gray-200">{path}</code>
      </div>
      <div className="px-4 py-3 space-y-3">
        <p className="text-sm text-gray-400">{description}</p>
        {params && params.length > 0 && (
          <div>
            <div className="text-xs text-gray-500 uppercase tracking-wider mb-1.5">Parameters</div>
            <div className="space-y-1">
              {params.map((p) => (
                <div key={p.name} className="flex gap-3 text-xs">
                  <code className="text-cyan-400 w-32 flex-shrink-0">{p.name}</code>
                  <span className="text-gray-600 w-16 flex-shrink-0">{p.type}</span>
                  <span className="text-gray-400">{p.desc}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {body && (
          <div>
            <div className="text-xs text-gray-500 uppercase tracking-wider mb-1.5">Request Body</div>
            <pre className="text-xs bg-gray-900 rounded p-3 overflow-x-auto text-gray-300">{body}</pre>
          </div>
        )}
        <div>
          <div className="text-xs text-gray-500 uppercase tracking-wider mb-1.5">Response</div>
          <pre className="text-xs bg-gray-900 rounded p-3 overflow-x-auto text-gray-300">{response}</pre>
        </div>
        {example && (
          <div>
            <div className="text-xs text-gray-500 uppercase tracking-wider mb-1.5">Example</div>
            <pre className="text-xs bg-gray-900 rounded p-3 overflow-x-auto text-emerald-400">{example}</pre>
          </div>
        )}
      </div>
    </div>
  );
}

function GqlField({ field, args, returns, desc }: { field: string; args?: string; returns: string; desc: string }) {
  return (
    <div className="border-b border-gray-800/50 py-2.5">
      <div className="flex items-baseline gap-2">
        <code className="text-sm text-purple-400">{field}</code>
        {args && <code className="text-xs text-gray-500">({args})</code>}
        <span className="text-xs text-gray-600">-&gt;</span>
        <code className="text-xs text-cyan-400">{returns}</code>
      </div>
      <p className="text-xs text-gray-500 mt-0.5">{desc}</p>
    </div>
  );
}

export default function ApiDocsPage() {
  return (
    <div className="max-w-4xl mx-auto px-6 py-12 space-y-12">
      {/* Header */}
      <div className="space-y-3">
        <h1 className="text-3xl font-bold">API Reference</h1>
        <p className="text-gray-400 text-lg">
          REST endpoints and GraphQL API for querying the global supply chain network.
        </p>
        <div className="flex gap-3 text-sm">
          <span className="text-gray-500">Base URL:</span>
          <code className="text-gray-300 bg-gray-900 px-2 py-0.5 rounded">https://demo.halotracer.com</code>
        </div>
      </div>

      {/* Auth */}
      <section className="space-y-3">
        <h2 className="text-xl font-semibold border-b border-gray-800 pb-2">Authentication</h2>
        <p className="text-sm text-gray-400">
          All API endpoints accept an optional <code className="text-cyan-400">x-user-id</code> header for usage tracking.
          Authenticated users get higher rate limits. Public endpoints work without authentication for evaluation.
        </p>
        <pre className="text-xs bg-gray-900 rounded p-3 text-gray-300">
{`# Unauthenticated (rate limited)
curl https://demo.halotracer.com/api/graph

# Authenticated
curl -H "x-user-id: your-user-id" \\
     -H "Authorization: Bearer <token>" \\
     https://demo.halotracer.com/api/graph`}
        </pre>
      </section>

      {/* REST Endpoints */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold border-b border-gray-800 pb-2">REST Endpoints</h2>

        <Endpoint
          method="GET"
          path="/api/graph"
          description="Query the logistics network graph. Returns facilities (nodes) and routes (edges) within a geographic bounding box. Supports viewport-based filtering for map rendering."
          params={[
            { name: "south", type: "number", desc: "Southern latitude bound" },
            { name: "west", type: "number", desc: "Western longitude bound" },
            { name: "north", type: "number", desc: "Northern latitude bound" },
            { name: "east", type: "number", desc: "Eastern longitude bound" },
            { name: "zoom", type: "number", desc: "Map zoom level (2-12). Controls node thinning and edge limits" },
            { name: "maxEdges", type: "number", desc: "Maximum edges to return (default: 2000, max: 5000)" },
          ]}
          response={`{
  "nodes": [{ "id": "...", "type": "seaport", "name": "Port of Shanghai",
              "lat": 31.23, "lng": 121.47, "region": "East Asia",
              "country": "CN", "status": "operational",
              "congestionLevel": 0.0, "utilization": 0.0 }],
  "edges": [{ "id": "...", "fromNodeId": "...", "toNodeId": "...",
              "mode": "maritime", "distanceKm": 1234.5 }],
  "stats": { "visibleNodes": 208, "visibleEdges": 500,
             "totalNodes": 13161, "totalEdges": 115023,
             "byType": { "seaport": 654, "airport": 8903, ... } }
}`}
          example={`curl "https://demo.halotracer.com/api/graph?south=20&west=100&north=55&east=145&zoom=5&maxEdges=1000"`}
        />

        <Endpoint
          method="GET"
          path="/api/disruptions"
          description="Get real-time disruption analysis of the supply chain network. Detects coverage gaps, isolated facilities, congestion risks, transport mode concentration, and active disruptions."
          response={`{
  "disruptions": [
    { "id": "coverage-gap-East Asia", "title": "Low connectivity: East Asia",
      "description": "2341 nodes but only 1200 edges...",
      "severity": "high", "type": "coverage_gap",
      "region": "East Asia", "affectedNodes": 2341,
      "affectedEdges": 1200, "detectedAt": "..." }
  ],
  "count": 5,
  "bySeverity": { "critical": 0, "high": 2, "medium": 2, "low": 1 }
}`}
          example={`curl "https://demo.halotracer.com/api/disruptions"`}
        />

        <Endpoint
          method="POST"
          path="/api/route-planner"
          description="Compute optimal routes between facilities with optional intermediate stops. Without waypoints, returns k-shortest alternative routes. With waypoints, computes an optimal multi-stop route through each stop in order using Dijkstra segment stitching."
          body={`{
  "origin": "seaport-shanghai",       // Facility ID or name
  "destination": "seaport-rotterdam", // Facility ID or name
  "waypoints": ["airport-singapore"], // Optional ordered intermediate stops
  "optimizeFor": "balanced",          // "time" | "cost" | "risk" | "balanced"
  "alternatives": 3,                  // 1-5, for direct routes only
  "constraints": {                    // Optional
    "maxDurationHours": 720,
    "maxCostUsd": 50000,
    "maxRiskScore": 0.5,
    "allowedModes": ["maritime", "air"]
  }
}`}
          response={`// Direct route (no waypoints):
{
  "type": "direct",
  "origin": { "id": "...", "name": "Port of Shanghai", "type": "seaport" },
  "destination": { "id": "...", "name": "Port of Rotterdam", "type": "seaport" },
  "recommended": {
    "nodeIds": ["..."], "edgeIds": ["..."],
    "totalDurationHours": 624, "totalCostUsd": 12500,
    "totalDistanceKm": 19800, "overallRisk": 0.15,
    "stopDetails": [{ "id": "...", "name": "...", "type": "seaport" }]
  },
  "alternatives": [...],
  "computeTimeMs": 12, "optimizeFor": "balanced"
}

// Multi-stop route (with waypoints):
{
  "type": "multi-stop",
  "route": {
    "stops": ["origin", "waypoint1", "destination"],
    "stopDetails": [...], "segments": [...],
    "totalDurationHours": 720, "totalCostUsd": 18000,
    "totalDistanceKm": 22400, "overallRisk": 0.18
  },
  "computeTimeMs": 8, "optimizeFor": "balanced"
}`}
          example={`# Direct route
curl -X POST https://demo.halotracer.com/api/route-planner \\
  -H "Content-Type: application/json" \\
  -d '{"origin":"seaport-shanghai","destination":"seaport-rotterdam","optimizeFor":"time"}'

# Multi-stop route
curl -X POST https://demo.halotracer.com/api/route-planner \\
  -H "Content-Type: application/json" \\
  -d '{"origin":"seaport-shanghai","destination":"seaport-rotterdam","waypoints":["airport-singapore","seaport-mumbai"]}'`}
        />

        <Endpoint
          method="GET"
          path="/api/route-planner"
          description="Search for logistics facilities by name, region, or type. Use this to find facility IDs for the route planner."
          params={[
            { name: "search", type: "string", desc: "Search by facility name, ID, or country" },
            { name: "region", type: "string", desc: "Filter by region" },
            { name: "type", type: "string", desc: "Filter by facility type (seaport, airport, etc.)" },
            { name: "limit", type: "number", desc: "Max results (default: 20, max: 100)" },
          ]}
          response={`{
  "results": [
    { "id": "seaport-shanghai", "name": "Port of Shanghai",
      "type": "seaport", "region": "East Asia",
      "country": "CN", "lat": 31.23, "lng": 121.47 }
  ],
  "total": 42
}`}
          example={`curl "https://demo.halotracer.com/api/route-planner?search=shanghai&type=seaport"`}
        />

        <Endpoint
          method="POST"
          path="/api/discovery"
          description="Trigger AI-powered discovery of real-world logistics facilities. Launches a 7-agent swarm (gemma4) alongside direct ingestion from OpenStreetMap Overpass and OurAirports. Runs in background."
          body={`{
  "source": "overpass",            // "overpass" | "ourairports" | "all"
  "facilityType": "seaport",      // "seaport" | "airport" | "rail_terminal" | "warehouse" | "factory" | "all"
  "region": {
    "name": "East Asia",
    "bbox": { "south": 20, "west": 100, "north": 55, "east": 145 }
  },
  "limit": 5000
}`}
          response={`{
  "runId": "cm...",
  "status": "started",
  "message": "Discovery run started for seaport facilities via overpass"
}`}
          example={`curl -X POST https://demo.halotracer.com/api/discovery \\
  -H "Content-Type: application/json" \\
  -d '{"source":"overpass","facilityType":"seaport"}'`}
        />

        <Endpoint
          method="GET"
          path="/api/discovery"
          description="Check discovery run status or list recent runs."
          params={[
            { name: "runId", type: "string", desc: "Specific run ID to check (optional, lists recent runs if omitted)" },
          ]}
          response={`{
  "runs": [
    { "id": "cm...", "source": "overpass", "status": "completed",
      "region": "East Asia", "facilityType": "seaport",
      "nodesFound": 654, "nodesCreated": 654, "edgesCreated": 0,
      "startedAt": "...", "completedAt": "..." }
  ]
}`}
          example={`curl "https://demo.halotracer.com/api/discovery?runId=cm123..."`}
        />

        <Endpoint
          method="POST"
          path="/api/chat"
          description="Conversational AI interface. Interact with the supply chain network using natural language. The AI agent can query facilities, compute routes, trigger discovery, check disruptions, and more."
          body={`// Uses AI SDK UIMessage format
{
  "messages": [
    { "id": "1", "role": "user",
      "parts": [{ "type": "text", "text": "Show me all seaports in East Asia" }] }
  ]
}`}
          response={`// Server-Sent Events stream (AI SDK protocol)
data: {"type":"text","text":"Found 654 seaports in East Asia..."}`}
          example={`curl -X POST https://demo.halotracer.com/api/chat \\
  -H "Content-Type: application/json" \\
  -H "x-user-id: demo-user" \\
  -d '{"messages":[{"id":"1","role":"user","parts":[{"type":"text","text":"What disruptions are active?"}]}]}'`}
        />

        <Endpoint
          method="GET"
          path="/api/events"
          description="Real-time event stream. Returns recent platform events including discovery completions, node creation, swarm activity, and disruption detections."
          params={[
            { name: "limit", type: "number", desc: "Max events to return (default: 50, max: 200)" },
          ]}
          response={`{
  "events": [
    { "id": "dr-cm...", "type": "discovery.completed",
      "timestamp": "...", "source": "overpass",
      "payload": { "nodesFound": 654, "nodesCreated": 654 } }
  ]
}`}
          example={`curl "https://demo.halotracer.com/api/events?limit=20"`}
        />

        <Endpoint
          method="GET"
          path="/api/swarm-observability"
          description="Swarm execution metrics, agent traces, and operational logs. Monitor AI agent swarm activity in real time."
          params={[
            { name: "swarmId", type: "string", desc: "Filter by swarm ID (optional)" },
            { name: "logLimit", type: "number", desc: "Max log entries (default: 100, max: 500)" },
          ]}
          response={`{
  "summary": { "activeSwarms": 0, "completedSwarms": 3,
               "totalNodesDiscovered": 13161, "totalEdges": 115023 },
  "activeExecutions": [],
  "recentCompleted": [
    { "swarmId": "discovery-overpass", "qualityScore": 0.95,
      "nodesCreated": 654, "edgesCreated": 0 }
  ],
  "logs": [
    { "timestamp": "...", "level": "info", "swarmId": "discovery",
      "message": "[overpass] Completed: 654 found, 654 created" }
  ]
}`}
          example={`curl "https://demo.halotracer.com/api/swarm-observability?logLimit=50"`}
        />
      </section>

      {/* GraphQL */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold border-b border-gray-800 pb-2">GraphQL API</h2>
        <p className="text-sm text-gray-400">
          Full GraphQL endpoint with interactive playground at{" "}
          <Link href="/api/graphql" className="text-blue-400 hover:underline">/api/graphql</Link>.
        </p>

        <div className="border border-gray-800 rounded-lg p-4 space-y-1">
          <div className="text-xs text-gray-500 uppercase tracking-wider mb-2">Query Fields</div>
          <GqlField field="facilities" args="region: String, type: String" returns="[Facility!]!" desc="List facilities filtered by region and/or type" />
          <GqlField field="facility" args="id: String!" returns="Facility" desc="Get a single facility with its route connections" />
          <GqlField field="route" args="origin: String!, destination: String!, waypoints: [String!], optimizeFor: OptimizeFor" returns="RouteResult" desc="Compute optimal route between facilities, optionally through waypoints. Returns direct alternatives or multi-stop route." />
          <GqlField field="disruptions" args="limit: Int" returns="[DisruptionEvent!]!" desc="Get active disruption events" />
          <GqlField field="graphStats" returns="GraphStats!" desc="Network statistics: node/edge counts and average degree" />
          <GqlField field="systemHealth" returns="SystemHealth!" desc="System health: swarm metrics, event counts, graph size" />
        </div>

        <div>
          <div className="text-xs text-gray-500 uppercase tracking-wider mb-1.5">Example Query</div>
          <pre className="text-xs bg-gray-900 rounded p-3 text-gray-300">
{`curl -X POST https://demo.halotracer.com/api/graphql \\
  -H "Content-Type: application/json" \\
  -d '{
    "query": "{ facilities(region: \\"East Asia\\", type: \\"seaport\\") { id name country status congestionLevel connections { toNodeName mode distanceKm } } }"
  }'`}
          </pre>
        </div>
      </section>

      {/* Rate Limits */}
      <section className="space-y-3">
        <h2 className="text-xl font-semibold border-b border-gray-800 pb-2">Rate Limits</h2>
        <div className="border border-gray-800 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800 text-left text-gray-500">
                <th className="px-4 py-2 font-medium">Plan</th>
                <th className="px-4 py-2 font-medium">API Calls/mo</th>
                <th className="px-4 py-2 font-medium">Requests/min</th>
                <th className="px-4 py-2 font-medium">MCP Calls/mo</th>
                <th className="px-4 py-2 font-medium">Price</th>
              </tr>
            </thead>
            <tbody className="text-gray-300">
              <tr className="border-b border-gray-800/50">
                <td className="px-4 py-2">Free</td><td className="px-4 py-2">100</td><td className="px-4 py-2">5</td><td className="px-4 py-2">20</td>
                <td className="px-4 py-2 text-gray-500">$0</td>
              </tr>
              <tr className="border-b border-gray-800/50">
                <td className="px-4 py-2 text-blue-400">Pro</td><td className="px-4 py-2">5,000</td><td className="px-4 py-2">30</td><td className="px-4 py-2">1,000</td>
                <td className="px-4 py-2">$49/mo</td>
              </tr>
              <tr>
                <td className="px-4 py-2 text-purple-400">Enterprise</td><td className="px-4 py-2">50,000</td><td className="px-4 py-2">100</td><td className="px-4 py-2">10,000</td>
                <td className="px-4 py-2">$199/mo</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-gray-500">
          See <Link href="/pricing" className="text-blue-400 hover:underline">pricing</Link> for full plan comparison.
        </p>
      </section>
    </div>
  );
}
