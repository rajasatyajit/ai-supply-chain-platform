"use client";

import { useEffect, useState, useCallback } from "react";

interface GraphStats {
  visibleNodes: number;
  visibleEdges: number;
  totalNodes: number;
  totalEdges: number;
  byType: Record<string, number>;
}

interface DiscoveryRun {
  id: string;
  status: string;
  nodesFound: number;
  nodesCreated: number;
}

interface DisruptionSummary {
  critical: number;
  high: number;
  medium: number;
  low: number;
}

export function StatsPanel() {
  const [stats, setStats] = useState<GraphStats | null>(null);
  const [lastDiscovery, setLastDiscovery] = useState<DiscoveryRun | null>(null);
  const [disruptionSev, setDisruptionSev] = useState<DisruptionSummary | null>(null);

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch("/api/graph?south=-90&west=-180&north=90&east=180&zoom=2&maxEdges=0");
      if (res.ok) {
        const data = await res.json();
        setStats(data.stats);
      }
    } catch {
      // ignore
    }

    try {
      const res = await fetch("/api/discovery");
      if (res.ok) {
        const data = await res.json();
        if (data.runs?.length > 0) {
          setLastDiscovery(data.runs[0]);
        }
      }
    } catch {
      // ignore
    }

    try {
      const res = await fetch("/api/disruptions");
      if (res.ok) {
        const data = await res.json();
        setDisruptionSev(data.bySeverity);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchStats();
    const interval = setInterval(fetchStats, 10_000);
    return () => clearInterval(interval);
  }, [fetchStats]);

  const nodeCount = stats?.totalNodes ?? 0;
  const edgeCount = stats?.totalEdges ?? 0;
  const typeCount = stats ? Object.keys(stats.byType).length : 0;
  const disruptionCount = disruptionSev
    ? disruptionSev.critical + disruptionSev.high + disruptionSev.medium + disruptionSev.low
    : 0;
  const discoveryStatus = lastDiscovery?.status ?? "idle";

  const items = [
    {
      label: "Active Nodes",
      value: nodeCount.toLocaleString(),
      color: nodeCount > 0 ? "text-green-400" : "text-gray-400",
    },
    {
      label: "Active Edges",
      value: edgeCount.toLocaleString(),
      color: edgeCount > 0 ? "text-blue-400" : "text-gray-400",
    },
    {
      label: "Facility Types",
      value: String(typeCount),
      color: "text-cyan-400",
    },
    {
      label: "Disruptions",
      value: String(disruptionCount),
      color: disruptionCount > 0 ? "text-red-400" : "text-green-400",
    },
    {
      label: "Last Discovery",
      value: discoveryStatus,
      color:
        discoveryStatus === "completed"
          ? "text-green-400"
          : discoveryStatus === "running"
            ? "text-blue-400 animate-pulse"
            : discoveryStatus === "failed"
              ? "text-red-400"
              : "text-gray-500",
    },
    {
      label: "Discovered",
      value: lastDiscovery
        ? `${lastDiscovery.nodesCreated}/${lastDiscovery.nodesFound}`
        : "--",
      color: "text-purple-400",
    },
  ];

  return (
    <div className="h-full border border-gray-800 rounded-lg px-4 py-2">
      <div className="grid grid-cols-6 gap-4 h-full items-center">
        {items.map((item) => (
          <div key={item.label} className="space-y-0.5">
            <div className="text-[10px] text-gray-500 uppercase tracking-wider">
              {item.label}
            </div>
            <div className={`text-lg font-semibold ${item.color}`}>
              {item.value}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
