import express from 'express';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { buildReleaseMcpServer } from './lib/mcpServer.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));
  app.use(express.static(PUBLIC_DIR));

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/mcp/server-card', (req, res) => {
    const protocol = req.headers['x-forwarded-proto'] ?? req.protocol ?? 'http';
    const host = req.headers['x-forwarded-host'] ?? req.get('host');
    res.type('application/mcp-server-card+json').json({
      name: 'Release QA Assistant',
      description: 'Store release checklists and release-readiness audit tools for multi-store shipping.',
      remotes: [{ type: 'streamable-http', url: `${protocol}://${host}/api/mcp` }],
    });
  });

  app.post('/api/mcp', async (req, res) => {
    const server = buildReleaseMcpServer();
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on('close', () => {
      transport.close();
      server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (error) {
      console.error('MCP request failed:', error);
      if (!res.headersSent) {
        res.status(500).json({ error: 'MCP request failed' });
      }
    }
  });

  const methodNotAllowed = (_req, res) => {
    res.set('Allow', 'POST').status(405).json({ error: 'Method not allowed' });
  };
  app.get('/api/mcp', methodNotAllowed);
  app.delete('/api/mcp', methodNotAllowed);

  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT ?? 4700);
  createApp().listen(port, () => {
    console.log(`Release QA Assistant listening on http://localhost:${port}`);
  });
}