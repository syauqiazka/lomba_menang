import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { createDisasterDataMcpServer } from '@/lib/mcp/disaster-data-server';
import { verifyBearerServiceRequest } from '@/lib/service-auth';

async function handleMcpRequest(request: Request): Promise<Response> {
  const auth = verifyBearerServiceRequest(
    request.headers.get('authorization'),
    'mcp:disaster-data'
  );
  if (!auth.valid) {
    return Response.json(
      {
        error: {
          code: 'UNAUTHORIZED_MCP_CLIENT',
          message: `Akses MCP ditolak (${auth.reason ?? 'UNAUTHORIZED'}).`,
        },
      },
      { status: 401, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  const server = createDisasterDataMcpServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    await server.close();
  }
}

export async function GET(request: Request) {
  return handleMcpRequest(request);
}

export async function POST(request: Request) {
  return handleMcpRequest(request);
}

export async function DELETE(request: Request) {
  return handleMcpRequest(request);
}

export async function OPTIONS() {
  return new Response(null, { status: 204 });
}
