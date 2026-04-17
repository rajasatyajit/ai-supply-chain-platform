import { createSupplyChainMcpServer } from '@/lib/mcp/server';
import { seedGraph } from '@/lib/graph/seed';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';

// Ensure graph is seeded
seedGraph();

// Create a single MCP server instance
const mcpServer = createSupplyChainMcpServer();

// Transport map for session management
const transports = new Map<string, WebStandardStreamableHTTPServerTransport>();

function getOrCreateTransport(sessionId: string | null): WebStandardStreamableHTTPServerTransport {
  if (sessionId && transports.has(sessionId)) {
    return transports.get(sessionId)!;
  }

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: () => crypto.randomUUID(),
    onsessioninitialized: (id) => {
      transports.set(id, transport);
    },
  });

  mcpServer.connect(transport);
  return transport;
}

export async function POST(request: Request): Promise<Response> {
  const sessionId = request.headers.get('mcp-session-id');
  const transport = getOrCreateTransport(sessionId);
  return transport.handleRequest(request);
}

export async function GET(request: Request): Promise<Response> {
  const sessionId = request.headers.get('mcp-session-id');
  if (!sessionId || !transports.has(sessionId)) {
    return new Response('No active session', { status: 400 });
  }
  const transport = transports.get(sessionId)!;
  return transport.handleRequest(request);
}

export async function DELETE(request: Request): Promise<Response> {
  const sessionId = request.headers.get('mcp-session-id');
  if (sessionId && transports.has(sessionId)) {
    const transport = transports.get(sessionId)!;
    await transport.close();
    transports.delete(sessionId);
  }
  return new Response(null, { status: 204 });
}
