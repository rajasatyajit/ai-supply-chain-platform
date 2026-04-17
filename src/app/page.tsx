import Link from "next/link";

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-gray-800 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <h1 className="text-xl font-semibold tracking-tight">Supply Chain Intelligence</h1>
          <nav className="flex gap-5 text-sm">
            <Link href="/dashboard" className="text-gray-400 hover:text-white transition-colors">
              Dashboard
            </Link>
            <Link href="/docs/api" className="text-gray-400 hover:text-white transition-colors">
              API Docs
            </Link>
            <Link href="/docs/mcp" className="text-gray-400 hover:text-white transition-colors">
              MCP Server
            </Link>
            <Link href="/api/graphql" className="text-gray-400 hover:text-white transition-colors">
              GraphQL
            </Link>
            <Link href="/pricing" className="text-gray-400 hover:text-white transition-colors">
              Pricing
            </Link>
            <Link href="/login" className="text-gray-400 hover:text-white transition-colors">
              Login
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-3xl text-center space-y-10">
          <div className="space-y-4">
            <h2 className="text-4xl font-bold tracking-tight">
              Global Supply Chain Intelligence
            </h2>
            <p className="text-lg text-gray-400 leading-relaxed max-w-2xl mx-auto">
              AI-powered platform monitoring 13,000+ logistics facilities and 115,000+ routes worldwide.
              Detect disruptions, optimize routes, and forecast supply chain risks
              using coordinated agent swarms powered by local LLMs.
            </p>
          </div>

          {/* Capabilities */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
            <div className="border border-gray-800 rounded-lg p-4 space-y-2">
              <div className="text-sm font-medium text-blue-400">10 Agent Swarms</div>
              <p className="text-xs text-gray-500">
                7-agent teams for data collection, disruption detection,
                routing optimization, and predictive intelligence
              </p>
            </div>
            <div className="border border-gray-800 rounded-lg p-4 space-y-2">
              <div className="text-sm font-medium text-green-400">Real-time Graph</div>
              <p className="text-xs text-gray-500">
                Global logistics graph with seaports, airports, rail terminals, and
                distribution centers connected by shipping lanes
              </p>
            </div>
            <div className="border border-gray-800 rounded-lg p-4 space-y-2">
              <div className="text-sm font-medium text-amber-400">MCP Server</div>
              <p className="text-xs text-gray-500">
                Connect Claude, Cursor, or any AI assistant to query routes,
                disruptions, and forecasts directly
              </p>
            </div>
          </div>

          {/* Primary CTAs */}
          <div className="flex gap-4 justify-center flex-wrap">
            <Link
              href="/dashboard"
              className="px-6 py-2.5 bg-white text-gray-950 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors"
            >
              Open Dashboard
            </Link>
            <Link
              href="/docs/api"
              className="px-6 py-2.5 border border-gray-700 rounded-lg text-sm font-medium hover:border-gray-500 transition-colors"
            >
              API Documentation
            </Link>
            <Link
              href="/docs/mcp"
              className="px-6 py-2.5 border border-amber-800/50 rounded-lg text-sm font-medium text-amber-400 hover:border-amber-600 transition-colors"
            >
              Connect via MCP
            </Link>
          </div>

          {/* Integration section */}
          <div className="border border-gray-800 rounded-lg p-6 text-left space-y-4">
            <h3 className="text-sm font-semibold text-gray-300">Quick Integration</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* REST */}
              <div className="space-y-2">
                <div className="text-xs text-gray-500 uppercase tracking-wider">REST API</div>
                <pre className="text-xs bg-gray-900 rounded p-3 overflow-x-auto text-emerald-400">
{`curl https://demo.halotracer.com/api/graph\\
  ?south=20&west=100&north=55&east=145`}
                </pre>
                <Link href="/docs/api" className="text-xs text-blue-400 hover:underline">
                  Full API reference &#8594;
                </Link>
              </div>
              {/* MCP */}
              <div className="space-y-2">
                <div className="text-xs text-gray-500 uppercase tracking-wider">MCP (for AI Assistants)</div>
                <pre className="text-xs bg-gray-900 rounded p-3 overflow-x-auto text-amber-400">
{`{
  "mcpServers": {
    "supply-chain": {
      "url": "https://demo.halotracer.com/api/mcp"
    }
  }
}`}
                </pre>
                <Link href="/docs/mcp" className="text-xs text-amber-400 hover:underline">
                  MCP setup guide &#8594;
                </Link>
              </div>
            </div>
          </div>

          {/* All endpoints */}
          <div className="text-xs text-gray-600 space-y-2">
            <p className="text-gray-500 font-medium">All Endpoints</p>
            <div className="flex gap-4 justify-center flex-wrap">
              <Link href="/docs/api" className="hover:text-gray-400 transition-colors"><code>/api/graph</code></Link>
              <Link href="/docs/api" className="hover:text-gray-400 transition-colors"><code>/api/disruptions</code></Link>
              <Link href="/docs/api" className="hover:text-gray-400 transition-colors"><code>/api/discovery</code></Link>
              <Link href="/docs/api" className="hover:text-gray-400 transition-colors"><code>/api/chat</code></Link>
              <Link href="/docs/api" className="hover:text-gray-400 transition-colors"><code>/api/events</code></Link>
              <Link href="/api/graphql" className="hover:text-gray-400 transition-colors"><code>/api/graphql</code></Link>
              <Link href="/docs/mcp" className="hover:text-gray-400 transition-colors"><code>/api/mcp</code></Link>
            </div>
          </div>
        </div>
      </main>

      <footer className="border-t border-gray-800 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between text-xs text-gray-600">
          <span>Supply Chain Intelligence Platform</span>
          <div className="flex gap-4">
            <Link href="/docs/api" className="hover:text-gray-400 transition-colors">API</Link>
            <Link href="/docs/mcp" className="hover:text-gray-400 transition-colors">MCP</Link>
            <Link href="/pricing" className="hover:text-gray-400 transition-colors">Pricing</Link>
            <Link href="/signup" className="hover:text-gray-400 transition-colors">Sign Up</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
