import Link from "next/link";
import { NetworkMap } from "./components/network-map";
import { StatsPanel } from "./components/stats-panel";
import { DisruptionFeed } from "./components/disruption-feed";
import { SwarmMonitor } from "./components/swarm-monitor";
import { ChatPanel } from "./components/chat-panel";
import { UsagePanel } from "./components/usage-panel";
import { BillingPanel } from "./components/billing-panel";

export default function DashboardPage() {
  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden">
      <header className="border-b border-gray-800 px-6 py-2 flex-shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/" className="text-lg font-semibold tracking-tight hover:text-gray-300 transition-colors">
              Supply Chain Intelligence
            </Link>
            <span className="text-xs px-2 py-0.5 bg-green-900/50 text-green-400 rounded-full">Live</span>
          </div>
          <nav className="flex items-center gap-4 text-xs">
            <Link href="/docs/api" className="text-gray-500 hover:text-gray-300 transition-colors">API Docs</Link>
            <Link href="/docs/mcp" className="text-gray-500 hover:text-gray-300 transition-colors">MCP</Link>
            <Link href="/api/graphql" className="text-gray-500 hover:text-gray-300 transition-colors">GraphQL</Link>
            <Link href="/pricing" className="text-gray-500 hover:text-gray-300 transition-colors">Pricing</Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 min-h-0 flex flex-col">
        <div className="flex-1 min-h-0 grid grid-cols-12 gap-3 p-3">
          {/* Left column: Map with integrated Route Planner overlay */}
          <div className="col-span-8 min-h-0 h-full">
            <NetworkMap />
          </div>

          {/* Right column: all operational panels */}
          <div className="col-span-4 flex flex-col gap-2 min-h-0">
            <div className="flex-shrink-0" style={{ height: '18%' }}>
              <DisruptionFeed />
            </div>
            <div className="flex-shrink-0" style={{ height: '24%' }}>
              <SwarmMonitor />
            </div>
            <div className="flex-shrink-0 grid grid-cols-2 gap-2">
              <UsagePanel />
              <BillingPanel />
            </div>
            <div className="flex-1 min-h-0">
              <ChatPanel />
            </div>
          </div>
        </div>

        {/* Bottom stats bar - full width */}
        <div className="flex-shrink-0 px-3 pb-3">
          <StatsPanel />
        </div>
      </main>
    </div>
  );
}
