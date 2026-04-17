import Link from "next/link";

function McpTool({
  name,
  title,
  description,
  params,
  example,
}: {
  name: string;
  title: string;
  description: string;
  params: { name: string; type: string; required: boolean; desc: string }[];
  example?: string;
}) {
  return (
    <div className="border border-gray-800 rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-800 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-amber-900/50 text-amber-400">
            TOOL
          </span>
          <code className="text-sm text-gray-200">{name}</code>
        </div>
        <span className="text-xs text-gray-500">{title}</span>
      </div>
      <div className="px-4 py-3 space-y-3">
        <p className="text-sm text-gray-400">{description}</p>
        {params.length > 0 && (
          <div>
            <div className="text-xs text-gray-500 uppercase tracking-wider mb-1.5">Parameters</div>
            <div className="space-y-1">
              {params.map((p) => (
                <div key={p.name} className="flex gap-3 text-xs">
                  <code className="text-cyan-400 w-36 flex-shrink-0">
                    {p.name}{p.required && <span className="text-red-400">*</span>}
                  </code>
                  <span className="text-gray-600 w-20 flex-shrink-0">{p.type}</span>
                  <span className="text-gray-400">{p.desc}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {example && (
          <div>
            <div className="text-xs text-gray-500 uppercase tracking-wider mb-1.5">Example</div>
            <pre className="text-xs bg-gray-900 rounded p-3 overflow-x-auto text-gray-300">{example}</pre>
          </div>
        )}
      </div>
    </div>
  );
}

function McpResource({ name, uri, description }: { name: string; uri: string; description: string }) {
  return (
    <div className="flex items-start gap-3 border border-gray-800 rounded-lg px-4 py-3">
      <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-teal-900/50 text-teal-400 flex-shrink-0 mt-0.5">
        RES
      </span>
      <div>
        <code className="text-sm text-gray-200">{name}</code>
        <div className="text-xs text-gray-500 mt-0.5">{uri}</div>
        <p className="text-xs text-gray-400 mt-1">{description}</p>
      </div>
    </div>
  );
}

export default function McpDocsPage() {
  return (
    <div className="max-w-4xl mx-auto px-6 py-12 space-y-12">
      {/* Header */}
      <div className="space-y-3">
        <h1 className="text-3xl font-bold">MCP Server</h1>
        <p className="text-gray-400 text-lg">
          Model Context Protocol server that lets AI assistants (Claude, Cursor, Windsurf, etc.)
          directly query routes, disruptions, and forecasts from the supply chain network.
        </p>
      </div>

      {/* Quick Start */}
      <section className="space-y-3">
        <h2 className="text-xl font-semibold border-b border-gray-800 pb-2">Quick Start</h2>
        <p className="text-sm text-gray-400">
          Add this server to your AI assistant&apos;s MCP configuration:
        </p>

        <div className="space-y-4">
          <div>
            <div className="text-xs text-gray-500 uppercase tracking-wider mb-1.5">Claude Desktop / Claude Code</div>
            <pre className="text-xs bg-gray-900 rounded p-4 overflow-x-auto text-gray-300">
{`// claude_desktop_config.json or .claude.json
{
  "mcpServers": {
    "supply-chain": {
      "type": "streamable-http",
      "url": "https://demo.halotracer.com/api/mcp"
    }
  }
}`}
            </pre>
          </div>

          <div>
            <div className="text-xs text-gray-500 uppercase tracking-wider mb-1.5">Cursor / VS Code</div>
            <pre className="text-xs bg-gray-900 rounded p-4 overflow-x-auto text-gray-300">
{`// .cursor/mcp.json or .vscode/mcp.json
{
  "servers": {
    "supply-chain": {
      "type": "streamable-http",
      "url": "https://demo.halotracer.com/api/mcp"
    }
  }
}`}
            </pre>
          </div>

          <div>
            <div className="text-xs text-gray-500 uppercase tracking-wider mb-1.5">Direct HTTP (any MCP client)</div>
            <pre className="text-xs bg-gray-900 rounded p-4 overflow-x-auto text-emerald-400">
{`# Initialize session
curl -X POST https://demo.halotracer.com/api/mcp \\
  -H "Content-Type: application/json" \\
  -d '{"jsonrpc":"2.0","method":"initialize","id":1,"params":{"capabilities":{}}}'

# Call a tool
curl -X POST https://demo.halotracer.com/api/mcp \\
  -H "Content-Type: application/json" \\
  -H "mcp-session-id: <session-id-from-init>" \\
  -d '{"jsonrpc":"2.0","method":"tools/call","id":2,"params":{"name":"graph_overview","arguments":{}}}'`}
            </pre>
          </div>
        </div>
      </section>

      {/* Tools */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold border-b border-gray-800 pb-2">Tools</h2>
        <p className="text-sm text-gray-400">
          6 tools available for AI agents to query, analyze, and simulate the supply chain network.
        </p>

        <McpTool
          name="graph_overview"
          title="Logistics Network Overview"
          description="Get an overview of the global logistics graph including node/edge counts, breakdown by type, status, and region."
          params={[]}
          example={`// Returns:
{
  "nodeCount": 13161,
  "edgeCount": 115023,
  "avgDegree": 17.5,
  "nodesByType": { "seaport": 654, "airport": 8903, ... },
  "nodesByRegion": { "East Asia": 2341, "Western Europe": 1892, ... }
}`}
        />

        <McpTool
          name="get_disruptions"
          title="Get Active Disruptions"
          description="Retrieve current supply chain disruptions, optionally filtered by region or severity."
          params={[
            { name: "region", type: "string", required: false, desc: "Filter by region name (e.g. 'East Asia')" },
            { name: "severity", type: "enum", required: false, desc: "Minimum severity: low | medium | high | critical" },
            { name: "limit", type: "number", required: false, desc: "Max results (1-100, default: 20)" },
          ]}
        />

        <McpTool
          name="compute_route"
          title="Compute Optimal Route"
          description="Find the optimal logistics route between two facilities, optionally through intermediate waypoints. Without waypoints returns k-shortest alternatives; with waypoints computes an optimal multi-stop route through each stop in order."
          params={[
            { name: "origin", type: "string", required: true, desc: "Origin facility node ID" },
            { name: "destination", type: "string", required: true, desc: "Destination facility node ID" },
            { name: "waypoints", type: "string[]", required: false, desc: "Ordered intermediate stop node IDs" },
            { name: "optimizeFor", type: "enum", required: false, desc: "Optimization: time | cost | risk | balanced (default: balanced)" },
            { name: "alternatives", type: "number", required: false, desc: "Number of alternative routes, direct mode only (1-5, default: 3)" },
          ]}
          example={`// Direct (no waypoints):
{ "type": "direct", "recommended": { "nodeIds": [...],
    "totalDurationHours": 672, "totalCostUsd": 4500 },
  "alternatives": [...] }

// Multi-stop (with waypoints):
{ "type": "multi-stop", "stopDetails": [
    { "id": "...", "name": "Port of Shanghai" },
    { "id": "...", "name": "Singapore Airport" },
    { "id": "...", "name": "Port of Rotterdam" }
  ], "segments": 2, "totalDurationHours": 720 }`}
        />

        <McpTool
          name="facility_status"
          title="Get Facility Status"
          description="Get the operational status of a logistics facility including congestion level, utilization, and all route connections."
          params={[
            { name: "facilityId", type: "string", required: true, desc: "Facility node ID" },
          ]}
        />

        <McpTool
          name="predict_disruptions"
          title="Predict Future Disruptions"
          description="Forecast potential supply chain disruptions for a given region and time horizon. Returns probability-scored predictions."
          params={[
            { name: "region", type: "string", required: false, desc: "Region to forecast" },
            { name: "timeHorizonDays", type: "number", required: false, desc: "Forecast horizon in days (1-90, default: 14)" },
            { name: "riskThreshold", type: "number", required: false, desc: "Min probability to include (0-1, default: 0.3)" },
          ]}
        />

        <McpTool
          name="simulate_disruption"
          title="Simulate Route Disruption"
          description="Simulate the impact of a disruption on routes. Temporarily applies penalties to specified edges, computes new routes, then reverts. Shows before/after comparison."
          params={[
            { name: "affectedEdgeIds", type: "string[]", required: true, desc: "Edge IDs affected by the simulated disruption" },
            { name: "penaltyMultiplier", type: "number", required: false, desc: "How much worse affected routes become (1-10, default: 2)" },
            { name: "origin", type: "string", required: true, desc: "Route origin to test" },
            { name: "destination", type: "string", required: true, desc: "Route destination to test" },
          ]}
        />
      </section>

      {/* Resources */}
      <section className="space-y-4">
        <h2 className="text-xl font-semibold border-b border-gray-800 pb-2">Resources</h2>
        <p className="text-sm text-gray-400">
          MCP resources provide read-only access to live data snapshots.
        </p>
        <div className="space-y-3">
          <McpResource
            name="logistics-graph-stats"
            uri="supply-chain://graph/stats"
            description="Current logistics graph statistics — node/edge counts, average degree."
          />
          <McpResource
            name="active-disruptions"
            uri="supply-chain://disruptions/active"
            description="Currently active disruption events with payload details."
          />
        </div>
      </section>

      {/* Use Cases */}
      <section className="space-y-3">
        <h2 className="text-xl font-semibold border-b border-gray-800 pb-2">Example Prompts</h2>
        <p className="text-sm text-gray-400">
          Once connected, ask your AI assistant questions like:
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {[
            "What's the current state of the global supply chain network?",
            "Are there any active disruptions in East Asia?",
            "Find me the fastest route from Shanghai to Rotterdam",
            "What happens if the Suez Canal routes are disrupted?",
            "Which facilities are at risk of congestion?",
            "Predict disruptions in Southeast Asia for the next 30 days",
          ].map((q) => (
            <div key={q} className="text-xs bg-gray-900 border border-gray-800 rounded px-3 py-2 text-gray-300">
              &ldquo;{q}&rdquo;
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <div className="border-t border-gray-800 pt-6 flex gap-6 text-sm text-gray-500">
        <Link href="/docs/api" className="hover:text-gray-300 transition-colors">REST & GraphQL API</Link>
        <Link href="/dashboard" className="hover:text-gray-300 transition-colors">Dashboard</Link>
        <Link href="/pricing" className="hover:text-gray-300 transition-colors">Pricing</Link>
      </div>
    </div>
  );
}
