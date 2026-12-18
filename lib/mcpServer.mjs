import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

const REQUIRED_LOCALES = ['en', 'fr', 'he', 'ar', 'zh'];
const READ_ONLY = { readOnlyHint: true, openWorldHint: false };

const STORES = {
  'chrome-web-store': {
    id: 'chrome-web-store',
    name: 'Chrome Web Store',
    platform: 'Desktop Chromium (Chrome, Edge, Brave, Opera)',
    packageFormat: 'Manifest V3 .zip',
    typicalReviewTime: '1-3 business days',
    supportedLocales: REQUIRED_LOCALES,
    checklist: [
      'Verify Manifest V3 service worker lifecycle and zero remote-hosted executable code.',
      'Declare single purpose and justify every host_permissions and optional_permissions entry.',
      'Upload localized store listing copy and 1280x800 screenshots for all 5 locales.',
      'Verify privacy policy URL and Chrome Web Store data disclosure match runtime network calls.',
      'Confirm reproducible build zip matches the tagged Git commit SHA-256.',
    ],
    commonRejections: [
      'Broad host permissions without matching justification in the reviewer notes.',
      'Obfuscated build output without build verification instructions.',
    ],
  },
  'firefox-addons': {
    id: 'firefox-addons',
    name: 'Firefox Add-ons (AMO)',
    platform: 'Firefox Desktop',
    packageFormat: 'Signed .xpi / .zip + source bundle',
    typicalReviewTime: '1-5 business days',
    supportedLocales: REQUIRED_LOCALES,
    checklist: [
      'Include browser_specific_settings.gecko.id and strict_min_version in manifest.json.',
      'Attach source code archive and exact reproducible build steps for AMO reviewers.',
      'Run web-ext lint with zero errors and verify CSP compliance.',
      'Verify extension popup, permissions prompt, and Web Components connect flow in Firefox.',
      'Confirm data_collection_permissions declaration matches telemetry/network behavior.',
    ],
    commonRejections: [
      'Missing or non-reproducible build instructions when bundlers/TypeScript are used.',
      'Chrome-only APIs called without feature detection or polyfill.',
    ],
  },
  'app-store': {
    id: 'app-store',
    name: 'Apple App Store',
    platform: 'iPhone, iPad, Safari Web Extension, macOS',
    packageFormat: 'Signed .ipa / .pkg via Xcode Cloud or CI notarization',
    typicalReviewTime: '1-2 business days',
    supportedLocales: REQUIRED_LOCALES,
    checklist: [
      'Verify Safari Web Extension enablement flow and Universal Links / handoff on iOS.',
      'Update App Privacy nutrition labels and Info.plist usage descriptions in all 5 locales.',
      'Provide reviewer demo account / test instructions and verify In-App Purchase sandbox.',
      'Check RTL layouts (Hebrew & Arabic) and safe-area / visualViewport keyboard behavior.',
      'Verify code signing certificate, provisioning profile, and dSYM upload in CI.',
    ],
    commonRejections: [
      'Incomplete App Review notes or missing explanation for browser extension capabilities.',
      'Broken layout on iPad or small iPhone screens with software keyboard open.',
    ],
  },
  'google-play': {
    id: 'google-play',
    name: 'Google Play',
    platform: 'Android',
    packageFormat: 'Signed Android App Bundle (.aab)',
    typicalReviewTime: '1-4 business days',
    supportedLocales: REQUIRED_LOCALES,
    checklist: [
      'Target latest required Android API level and verify Play App Signing key.',
      'Complete Data Safety form and verify Google Play Billing subscription flows.',
      'Promote through Internal Testing track before Production rollout.',
      'Verify local encrypted connection handoff from Android Chrome 145+ and RTL rendering.',
      'Attach ProGuard/R8 mapping files for crash deobfuscation.',
    ],
    commonRejections: [
      'Data Safety declaration mismatch with installed SDKs or permissions.',
      'Missing or outdated targetSdkVersion for production releases.',
    ],
  },
};

const jsonResult = (value) => ({
  content: [{ type: 'text', text: JSON.stringify(value, null, 2) }],
});

const errorResult = (message) => ({
  isError: true,
  content: [{ type: 'text', text: message }],
});

function evaluateReadiness(input) {
  const passed = [];
  const blockers = [];

  if (/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(input.version)) {
    passed.push(`Valid SemVer tag format (${input.version}).`);
  } else {
    blockers.push(`Version "${input.version}" is not valid SemVer (expected e.g. 0.2.2).`);
  }

  const invalidStores = input.stores.filter((store) => !STORES[store]);
  if (invalidStores.length > 0) {
    blockers.push(`Unknown store IDs: ${invalidStores.join(', ')}. Call list_stores for accepted values.`);
  } else {
    passed.push(`Target stores validated: ${input.stores.join(', ')}.`);
  }

  const missingLocales = REQUIRED_LOCALES.filter((loc) => !input.locales.includes(loc));
  if (missingLocales.length === 0) {
    passed.push('All 5 required locales verified (en, fr, he, ar, zh) including RTL.');
  } else {
    blockers.push(`Missing required locale verification: ${missingLocales.join(', ')}.`);
  }

  if (input.reproducibleBuild) {
    passed.push('Reproducible build from Git tag verified.');
  } else {
    blockers.push('Reproducible build verification is missing (required for store review and trust).');
  }

  if (input.signedArtifacts) {
    passed.push('Signed CI build artifacts and provenance verified.');
  } else {
    blockers.push('Build artifacts are not signed in CI.');
  }

  const normalizedBrowsers = input.e2eBrowsers.map((b) => b.toLowerCase());
  const needsCrossBrowser = input.stores.includes('chrome-web-store') || input.stores.includes('firefox-addons');
  if (!needsCrossBrowser || (normalizedBrowsers.includes('chromium') && normalizedBrowsers.includes('firefox'))) {
    passed.push(`End-to-end browser matrix covered (${input.e2eBrowsers.join(', ')}).`);
  } else {
    blockers.push('Browser extension release requires Playwright E2E coverage on both chromium and firefox.');
  }

  const totalChecks = passed.length + blockers.length;
  return {
    version: input.version,
    ready: blockers.length === 0,
    score: `${passed.length}/${totalChecks}`,
    passed,
    blockers,
    nextSteps: blockers.length === 0
      ? ['Tag release commit, publish signed artifacts, and submit to target stores.']
      : ['Resolve all blockers listed above, re-run CI E2E matrix, and re-audit before tagging.'],
  };
}

export function buildReleaseMcpServer() {
  const server = new McpServer({
    name: 'release-qa-assistant',
    version: '1.0.0',
  });

  server.registerTool(
    'list_stores',
    {
      title: 'List supported release stores',
      description:
        'Returns the supported store IDs, platforms, package formats, review timelines, and required locales. '
        + 'Call this first to learn accepted store IDs before calling get_store_checklist or audit_release_readiness.',
      inputSchema: {},
      annotations: READ_ONLY,
    },
    async () =>
      jsonResult({
        requiredLocales: REQUIRED_LOCALES,
        stores: Object.values(STORES).map(({ id, name, platform, packageFormat, typicalReviewTime }) => ({
          id,
          name,
          platform,
          packageFormat,
          typicalReviewTime,
        })),
      }),
  );

  server.registerTool(
    'get_store_checklist',
    {
      title: 'Get store submission checklist',
      description:
        'Returns the release checklist and common reviewer rejection causes for one store. '
        + 'Pass a store ID from list_stores: chrome-web-store, firefox-addons, app-store, or google-play.',
      inputSchema: {
        store: z.string().max(40).describe('Store ID from list_stores, e.g. chrome-web-store or firefox-addons'),
      },
      annotations: READ_ONLY,
    },
    async ({ store }) => {
      const entry = STORES[store];
      if (!entry) {
        return errorResult(`Unknown store "${store}". Call list_stores for valid store IDs.`);
      }
      return jsonResult(entry);
    },
  );

  server.registerTool(
    'audit_release_readiness',
    {
      title: 'Audit release candidate readiness',
      description:
        'Evaluates whether a release candidate meets store, localization (5 locales including RTL), '
        + 'reproducible build, CI signing, and cross-browser E2E gates.',
      inputSchema: {
        version: z.string().max(32).describe('SemVer release version, e.g. 0.2.2'),
        stores: z.array(z.string().max(40)).min(1).max(6).describe('Target store IDs from list_stores'),
        locales: z.array(z.string().max(16)).max(10).describe('Verified locale codes, e.g. ["en","fr","he","ar","zh"]'),
        reproducibleBuild: z.boolean().describe('True if build reproducibility from a Git tag was verified'),
        signedArtifacts: z.boolean().describe('True if CI signs and verifies release artifacts'),
        e2eBrowsers: z.array(z.string().max(24)).max(6).describe('Browsers verified in E2E, e.g. ["chromium","firefox"]'),
      },
      annotations: READ_ONLY,
    },
    async (input) => jsonResult(evaluateReadiness(input)),
  );

  return server;
}