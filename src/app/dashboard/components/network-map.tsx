"use client";

import dynamic from "next/dynamic";

const NetworkMapClient = dynamic(() => import("./network-map-client"), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full flex items-center justify-center bg-gray-950 border border-gray-800 rounded-lg">
      <div className="text-gray-500 text-sm animate-pulse">
        Initializing WebGL map...
      </div>
    </div>
  ),
});

export function NetworkMap() {
  return <NetworkMapClient />;
}

export default NetworkMap;
