"use client";

import { useEffect, useState, useCallback } from "react";

interface ToolCallSummary {
  toolName: string;
  durationMs: number;
  status: "ok" | "error";
  error?: string;
  startTime: string;
}

interface AgentExecution {
  role: string;
  iteration: number;
  durationMs: number;
  inputTokens: number;
  outputTokens: number;
  confidence: number;
  toolCalls?: ToolCallSummary[];
}

interface ActiveSwarm {
  swarmId: string;
  taskId: string;
  startTime: string;
  iterationCount: number;
  consensusScores: number[];
  agentExecutions: AgentExecution[];
  totalInputTokens: number;
  totalOutputTokens: number;
}

interface CompletedSwarm {
  swarmId: string;
  taskId: string;
  startTime: string;
  endTime: string;
  iterationCount: number;
  qualityScore: number;
  totalTokens: number;
}

interface LogEntry {
  timestamp: string;
  level: string;
  swarmId: string;
  message: string;
}

interface ObservabilityData {
  summary: {
    activeSwarms: number;
    completedSwarms: number;
    failedSwarms: number;
    totalIterations: number;
    totalTokens: number;
    totalNodesDiscovered: number;
    totalEdges: number;
    sourceBreakdown: Record<string, number>;
  };
  activeExecutions: (ActiveSwarm & {
    region?: string;
    facilityType?: string;
    source?: string;
    nodesFound?: number;
    nodesCreated?: number;
  })[];
  recentCompleted: (CompletedSwarm & {
    nodesFound?: number;
    nodesCreated?: number;
    edgesCreated?: number;
    source?: string;
    region?: string;
    facilityType?: string;
  })[];
  logs: LogEntry[];
}

const ROLE_COLORS: Record<string, string> = {
  coordinator: "text-gray-300",
  research: "text-blue-400",
  analysis: "text-cyan-400",
  verification: "text-green-400",
  critic: "text-yellow-400",
  synthesis: "text-pink-400",
  qa: "text-orange-400",
};

const TOOL_STATUS_COLORS: Record<string, string> = {
  ok: "bg-emerald-900/40 text-emerald-400 border-emerald-800/50",
  error: "bg-red-900/40 text-red-400 border-red-800/50",
};

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60_000).toFixed(1)}m`;
}

function formatTime(ts: string): string {
  const diff = Date.now() - new Date(ts).getTime();
  if (diff < 60_000) return "just now";
  if (diff < 3600_000) return `${Math.floor(diff / 60_000)}m ago`;
  return `${Math.floor(diff / 3600_000)}h ago`;
}

export function SwarmMonitor() {
  const [data, setData] = useState<ObservabilityData | null>(null);
  const [tab, setTab] = useState<"activity" | "logs">("activity");

  const fetchData = useCallback(async () => {
    try {
      const res = await fetch("/api/swarm-observability?logLimit=50");
      if (res.ok) {
        setData(await res.json());
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 3_000); // poll every 3s
    return () => clearInterval(interval);
  }, [fetchData]);

  const summary = data?.summary;

  return (
    <div className="h-full border border-gray-800 rounded-lg flex flex-col">
      <div className="px-3 py-1.5 border-b border-gray-800 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-gray-400">
            Swarm Observability
          </span>
          {summary && summary.activeSwarms > 0 && (
            <span className="text-[10px] px-1.5 py-0.5 bg-blue-900/50 text-blue-300 rounded-full animate-pulse">
              {summary.activeSwarms} active
            </span>
          )}
        </div>
        <div className="flex gap-1">
          <button
            onClick={() => setTab("activity")}
            className={`text-[10px] px-2 py-0.5 rounded ${
              tab === "activity"
                ? "bg-gray-700 text-gray-200"
                : "text-gray-500 hover:text-gray-300"
            }`}
          >
            Activity
          </button>
          <button
            onClick={() => setTab("logs")}
            className={`text-[10px] px-2 py-0.5 rounded ${
              tab === "logs"
                ? "bg-gray-700 text-gray-200"
                : "text-gray-500 hover:text-gray-300"
            }`}
          >
            Logs
          </button>
        </div>
      </div>

      {/* Summary bar */}
      {summary && (
        <div className="px-3 py-1 border-b border-gray-800/50 flex flex-wrap gap-x-4 gap-y-0.5 text-[10px] text-gray-500 flex-shrink-0">
          <span>
            Runs:{" "}
            <span className="text-green-400">{summary.completedSwarms}</span>
            {summary.failedSwarms > 0 && (
              <span className="text-red-400 ml-1">/{summary.failedSwarms} failed</span>
            )}
          </span>
          <span>
            Nodes:{" "}
            <span className="text-gray-300">
              {summary.totalNodesDiscovered.toLocaleString()}
            </span>
          </span>
          <span>
            Edges:{" "}
            <span className="text-gray-300">
              {summary.totalEdges.toLocaleString()}
            </span>
          </span>
          {summary.totalTokens > 0 && (
            <span>
              Tokens:{" "}
              <span className="text-gray-300">
                {summary.totalTokens.toLocaleString()}
              </span>
            </span>
          )}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {tab === "activity" && (
          <>
            {/* Active swarms */}
            {data?.activeExecutions.map((swarm) => (
              <div
                key={`${swarm.swarmId}:${swarm.taskId}`}
                className="border border-blue-800/50 rounded p-2 bg-blue-900/10"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-blue-300 truncate">
                    {swarm.swarmId}
                  </span>
                  <span className="text-[10px] text-gray-500 flex-shrink-0 ml-2">
                    {swarm.iterationCount > 0 && `iter ${swarm.iterationCount} · `}
                    {formatTime(swarm.startTime)}
                  </span>
                </div>
                {/* Discovery-specific details */}
                {(swarm.region || swarm.facilityType) && (
                  <div className="text-[10px] text-gray-500 mt-0.5">
                    {swarm.facilityType && <span>{swarm.facilityType}</span>}
                    {swarm.region && <span> in {swarm.region}</span>}
                    {swarm.nodesFound != null && swarm.nodesFound > 0 && (
                      <span className="text-green-400 ml-2">
                        {swarm.nodesCreated ?? 0}/{swarm.nodesFound} nodes
                      </span>
                    )}
                  </div>
                )}
                {/* Agent execution details with tool calls */}
                {swarm.agentExecutions.length > 0 && (
                  <div className="mt-1.5 space-y-1">
                    {swarm.agentExecutions.map((agent, i) => (
                      <div key={i}>
                        <div className="flex items-center gap-1">
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded bg-gray-800 ${ROLE_COLORS[agent.role] ?? "text-gray-400"}`}
                            title={`${agent.role}: ${formatDuration(agent.durationMs)}, conf=${agent.confidence.toFixed(2)}, tokens=${agent.inputTokens + agent.outputTokens}`}
                          >
                            {agent.role.slice(0, 3)}
                            <span className="ml-0.5 opacity-60">
                              {agent.confidence > 0
                                ? `${(agent.confidence * 100).toFixed(0)}%`
                                : "--"}
                            </span>
                          </span>
                          <span className="text-[8px] text-gray-600">
                            {formatDuration(agent.durationMs)}
                          </span>
                          {agent.toolCalls && agent.toolCalls.length > 0 && (
                            <span className="text-[8px] text-gray-600">
                              {agent.toolCalls.length} tool{agent.toolCalls.length !== 1 ? "s" : ""}
                            </span>
                          )}
                        </div>
                        {/* Tool call badges */}
                        {agent.toolCalls && agent.toolCalls.length > 0 && (
                          <div className="flex flex-wrap gap-0.5 ml-3 mt-0.5">
                            {agent.toolCalls.map((tc, j) => (
                              <span
                                key={j}
                                className={`text-[8px] px-1 py-px rounded border ${TOOL_STATUS_COLORS[tc.status] ?? "bg-gray-800 text-gray-400 border-gray-700"}`}
                                title={`${tc.toolName}: ${formatDuration(tc.durationMs)}${tc.error ? ` — ${tc.error}` : ""}`}
                              >
                                {tc.toolName.length > 18 ? tc.toolName.slice(0, 16) + ".." : tc.toolName}
                                <span className="ml-0.5 opacity-70">{formatDuration(tc.durationMs)}</span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {/* Consensus trend */}
                {swarm.consensusScores.length > 0 && (
                  <div className="mt-1 text-[9px] text-gray-500">
                    Consensus:{" "}
                    {swarm.consensusScores
                      .map((s) => s.toFixed(2))
                      .join(" → ")}
                  </div>
                )}
              </div>
            ))}

            {/* Recent completed */}
            {data?.recentCompleted
              .slice()
              .reverse()
              .map((swarm) => (
                <div
                  key={`${swarm.swarmId}:${swarm.taskId}`}
                  className="border border-gray-800 rounded p-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-gray-400 truncate">
                      {swarm.swarmId}
                      {swarm.region && (
                        <span className="text-gray-600 ml-1">({swarm.region})</span>
                      )}
                    </span>
                    <span className="text-[10px] text-gray-600 flex-shrink-0 ml-2">
                      {formatTime(swarm.endTime)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5 text-[10px] text-gray-500">
                    <span>
                      Quality:{" "}
                      <span
                        className={
                          swarm.qualityScore >= 0.75
                            ? "text-green-400"
                            : "text-yellow-400"
                        }
                      >
                        {(swarm.qualityScore * 100).toFixed(0)}%
                      </span>
                    </span>
                    {swarm.nodesCreated != null && (
                      <span>
                        <span className="text-green-400">{swarm.nodesCreated}</span>
                        /{swarm.nodesFound ?? 0} nodes
                      </span>
                    )}
                    {swarm.edgesCreated != null && swarm.edgesCreated > 0 && (
                      <span>{swarm.edgesCreated} edges</span>
                    )}
                    {swarm.totalTokens > 0 && (
                      <span>{swarm.totalTokens.toLocaleString()} tokens</span>
                    )}
                  </div>
                </div>
              ))}

            {!data?.activeExecutions.length &&
              !data?.recentCompleted.length && (
                <div className="text-[10px] text-gray-600 text-center py-4">
                  No swarm activity yet. Trigger a discovery to see agents work.
                </div>
              )}
          </>
        )}

        {tab === "logs" && (
          <>
            {data?.logs
              .slice()
              .reverse()
              .map((log, i) => (
                <div
                  key={i}
                  className="text-[10px] font-mono leading-tight py-0.5"
                >
                  <span className="text-gray-600">
                    {new Date(log.timestamp).toLocaleTimeString()}
                  </span>{" "}
                  <span
                    className={
                      log.level === "error"
                        ? "text-red-400"
                        : log.level === "warn"
                          ? "text-yellow-400"
                          : "text-gray-500"
                    }
                  >
                    [{log.level}]
                  </span>{" "}
                  <span className="text-cyan-400/70">{log.swarmId}</span>{" "}
                  <span className="text-gray-400">{log.message}</span>
                </div>
              ))}
            {(!data?.logs || data.logs.length === 0) && (
              <div className="text-[10px] text-gray-600 text-center py-4">
                No logs yet.
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
