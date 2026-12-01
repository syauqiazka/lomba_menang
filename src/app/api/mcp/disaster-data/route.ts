import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createDisasterDataMcpServer } from '@/lib/mcp/disaster-data-server';
import { verifyBearerServiceRequest } from '@/lib/service-auth';

function unauthorizedMcpResponse(reason?: string): Response {
  return Response.json(
    {
      error: {
        code: 'UNAUTHORIZED_MCP_CLIENT',
        message: `Akses MCP ditolak (${reason ?? 'UNAUTHORIZED'}).`,
      },
    },
    { status: 401, headers: { 'Cache-Control': 'no-store' } }
  );
}

function methodNotAllowedStatelessResponse(): Response {
  return Response.json(
    {
      jsonrpc: '2.0',
      error: {
        code: -32000,
        message: 'Method not allowed on stateless MCP server.',
      },
      id: null,
    },
    {
      status: 405,
      headers: {
        Allow: 'POST, OPTIONS',
        'Cache-Control': 'no-store',
      },
    }
  );
}

export async function POST(request: Request) {
  const auth = verifyBearerServiceRequest(
    request.headers.get('authorization'),
    'mcp:disaster-data'
  );
  if (!auth.valid) {
    return unauthorizedMcpResponse(auth.reason);
  }

  const server = createDisasterDataMcpServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}

export async function GET(request: Request) {
  const auth = verifyBearerServiceRequest(
    request.headers.get('authorization'),
    'mcp:disaster-data'
  );
  if (!auth.valid) {
    return unauthorizedMcpResponse(auth.reason);
  }
  return methodNotAllowedStatelessResponse();
}

export async function DELETE(request: Request) {
  const auth = verifyBearerServiceRequest(
    request.headers.get('authorization'),
    'mcp:disaster-data'
  );
  if (!auth.valid) {
    return unauthorizedMcpResponse(auth.reason);
  }
  return methodNotAllowedStatelessResponse();
}

export async function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: { Allow: 'POST, OPTIONS' },
  });
}
