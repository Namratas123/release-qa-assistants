import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { createApp } from '../server.mjs';

let server;
let baseUrl;

async function mcpPost(payload) {
  const response = await fetch(`${baseUrl}/api/mcp`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify(payload),
  });
  return { status: response.status, body: await response.json() };
}

describe('Release QA MCP server contract', () => {
  before(async () => {
    server = createApp().listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('serves /health and /mcp/server-card discovery document', async () => {
    const health = await fetch(`${baseUrl}/health`);
    assert.equal(health.status, 200);
    assert.deepEqual(await health.json(), { ok: true });

    const cardRes = await fetch(`${baseUrl}/mcp/server-card`);
    assert.equal(cardRes.status, 200);
    const card = await cardRes.json();
    assert.equal(card.remotes[0].type, 'streamable-http');
    assert.match(card.remotes[0].url, /\/api\/mcp$/);
  });

  it('returns 405 Method Not Allowed for GET and DELETE on /api/mcp', async () => {
    for (const method of ['GET', 'DELETE']) {
      const res = await fetch(`${baseUrl}/api/mcp`, { method });
      assert.equal(res.status, 405);
      assert.equal(res.headers.get('allow'), 'POST');
    }
  });

  it('lists all three read-only release QA tools', async () => {
    const { status, body } = await mcpPost({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/list',
      params: {},
    });
    assert.equal(status, 200);
    const names = body.result.tools.map((t) => t.name);
    assert.deepEqual(names, ['list_stores', 'get_store_checklist', 'audit_release_readiness']);
    for (const tool of body.result.tools) {
      assert.equal(tool.annotations?.readOnlyHint, true);
    }
  });

  it('returns store checklist for valid store and isError for unknown store', async () => {
    const ok = await mcpPost({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/call',
      params: { name: 'get_store_checklist', arguments: { store: 'firefox-addons' } },
    });
    assert.equal(ok.status, 200);
    assert.notEqual(ok.body.result.isError, true);
    const parsed = JSON.parse(ok.body.result.content[0].text);
    assert.equal(parsed.id, 'firefox-addons');
    assert.ok(parsed.checklist.length >= 4);

    const bad = await mcpPost({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: { name: 'get_store_checklist', arguments: { store: 'unknown-store' } },
    });
    assert.equal(bad.status, 200);
    assert.equal(bad.body.result.isError, true);
  });

  it('audits release readiness and flags missing RTL locales, reproducibility, or Firefox E2E', async () => {
    const blocked = await mcpPost({
      jsonrpc: '2.0',
      id: 4,
      method: 'tools/call',
      params: {
        name: 'audit_release_readiness',
        arguments: {
          version: '0.2.2',
          stores: ['chrome-web-store', 'firefox-addons'],
          locales: ['en', 'fr'],
          reproducibleBuild: false,
          signedArtifacts: true,
          e2eBrowsers: ['chromium'],
        },
      },
    });
    const blockedReport = JSON.parse(blocked.body.result.content[0].text);
    assert.equal(blockedReport.ready, false);
    assert.ok(blockedReport.blockers.length >= 3);

    const ready = await mcpPost({
      jsonrpc: '2.0',
      id: 5,
      method: 'tools/call',
      params: {
        name: 'audit_release_readiness',
        arguments: {
          version: '0.2.2',
          stores: ['chrome-web-store', 'firefox-addons', 'app-store', 'google-play'],
          locales: ['en', 'fr', 'he', 'ar', 'zh'],
          reproducibleBuild: true,
          signedArtifacts: true,
          e2eBrowsers: ['chromium', 'firefox'],
        },
      },
    });
    const readyReport = JSON.parse(ready.body.result.content[0].text);
    assert.equal(readyReport.ready, true);
    assert.equal(readyReport.blockers.length, 0);
  });
});