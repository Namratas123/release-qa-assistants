export default function handler(req, res) {
  const protocol = req.headers['x-forwarded-proto'] ?? 'https';
  const host = req.headers['x-forwarded-host'] ?? req.headers.host;
  res.setHeader('Content-Type', 'application/mcp-server-card+json');
  res.status(200).json({
    name: 'Release QA Assistant',
    description: 'Store release checklists and release-readiness audit tools for multi-store shipping.',
    remotes: [{ type: 'streamable-http', url: `${protocol}://${host}/api/mcp` }],
  });
}