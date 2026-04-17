"use client";

import { useEffect, useState, useCallback } from "react";

interface Disruption {
  id: string;
  title: string;
  description: string;
  severity: "low" | "medium" | "high" | "critical";
  type: string;
  region: string;
  affectedNodes: number;
  affectedEdges: number;
  detectedAt: string;
}

interface DisruptionData {
  disruptions: Disruption[];
  count: number;
  bySeverity: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
}

const severityColors = {
  low: "bg-gray-800/50 text-gray-300 border-gray-700",
  medium: "bg-yellow-900/30 text-yellow-400 border-yellow-800",
  high: "bg-orange-900/30 text-orange-400 border-orange-800",
  critical: "bg-red-900/50 text-red-300 border-red-700",
};

const severityDots = {
  low: "bg-gray-400",
  medium: "bg-yellow-400",
  high: "bg-orange-400",
  critical: "bg-red-400 animate-pulse",
};

const typeIcons: Record<string, string> = {
  congestion: "C",
  capacity: "P",
  connectivity: "X",
  coverage_gap: "G",
  risk: "R",
};

function formatTime(ts: string): string {
  const diff = Date.now() - new Date(ts).getTime();
  if (diff < 60_000) return "just now";
  if (diff < 3600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86400_000) return `${Math.floor(diff / 3600_000)}h ago`;
  return `${Math.floor(diff / 86400_000)}d ago`;
}

export function DisruptionFeed() {
  const [data, setData] = useState<DisruptionData | null>(null);

  const fetchDisruptions = useCallback(async () => {
    try {
      const res = await fetch("/api/disruptions");
      if (res.ok) {
        setData(await res.json());
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchDisruptions();
    const interval = setInterval(fetchDisruptions, 10_000); // poll every 10s
    return () => clearInterval(interval);
  }, [fetchDisruptions]);

  const disruptions = data?.disruptions ?? [];
  const sev = data?.bySeverity;

  return (
    <div className="h-full border border-gray-800 rounded-lg flex flex-col">
      <div className="px-3 py-1.5 border-b border-gray-800 flex items-center justify-between flex-shrink-0">
        <span className="text-xs font-medium text-gray-400">
          Disruption Feed
        </span>
        {sev && (
          <div className="flex items-center gap-2 text-[10px]">
            {sev.critical > 0 && (
              <span className="text-red-400 font-medium">{sev.critical} crit</span>
            )}
            {sev.high > 0 && (
              <span className="text-orange-400">{sev.high} high</span>
            )}
            {sev.medium > 0 && (
              <span className="text-yellow-400">{sev.medium} med</span>
            )}
            {(sev.critical === 0 && sev.high === 0 && sev.medium === 0) && (
              <span className="text-green-400">all clear</span>
            )}
          </div>
        )}
      </div>
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {!data && (
          <div className="text-[10px] text-gray-600 text-center py-4 animate-pulse">
            Analyzing network...
          </div>
        )}
        {data && disruptions.length === 0 && (
          <div className="text-[10px] text-green-500/70 text-center py-4">
            No disruptions detected. Network is healthy.
          </div>
        )}
        {disruptions.map((d) => (
          <div
            key={d.id}
            className={`text-[11px] border rounded px-2 py-1.5 ${severityColors[d.severity]}`}
          >
            <div className="flex items-start gap-1.5">
              <span
                className={`w-1.5 h-1.5 rounded-full mt-1 flex-shrink-0 ${severityDots[d.severity]}`}
              />
              <div className="min-w-0 flex-1">
                <div className="font-medium truncate">{d.title}</div>
                <div className="text-[10px] opacity-80 mt-0.5 line-clamp-2">
                  {d.description}
                </div>
                <div className="flex items-center gap-2 text-[9px] opacity-60 mt-0.5">
                  <span className="uppercase font-mono px-1 py-px bg-black/20 rounded">
                    {typeIcons[d.type] ?? d.type.charAt(0).toUpperCase()}
                  </span>
                  <span>{d.region}</span>
                  {d.affectedNodes > 0 && (
                    <span>{d.affectedNodes} nodes</span>
                  )}
                  {d.affectedEdges > 0 && (
                    <span>{d.affectedEdges} edges</span>
                  )}
                  <span>{formatTime(d.detectedAt)}</span>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
