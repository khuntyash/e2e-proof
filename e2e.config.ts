import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';
import { gateway } from 'ai';

export default {
  // Telemetry: `telemetry: false` only exists from e2e 0.27.0 (0.26.1 says `unknown config key "telemetry"`),
  // so `npm run test:e2e` sets E2E_TELEMETRY_DISABLED=1 instead (see scripts/e2e.mjs).

  // Only used by the two agent tests. They are skipped unless AI_GATEWAY_API_KEY is set,
  // so the deterministic tests run with no model and no key.
  agents: { default: { model: gateway('openai/gpt-6-luna-fast') } },

  targets: [
    {
      engine: web({
        // On my Windows 10 machine every test crashed with
        // "ENGINE_FAILURE: navigation failed: browserContext.newPage: Target crashed"
        // while the Chromium sandbox was on. See ISSUE_DRAFTS.md. Keep the sandbox on elsewhere.
        chromiumSandbox: process.platform !== 'win32',
      }),
      app: {
        // Port 0: the runner picks a free port and gives it to the server as {port}.
        url: 'http://127.0.0.1:0',
        // `executable: 'npm'` (the pattern from the docs and `e2e init`) fails on Windows with
        // "spawn npm ENOENT", so we start the server with node directly. See ISSUE_DRAFTS.md.
        command: {
          executable: 'node',
          args: ['server.mjs'],
          env: { PORT: '{port}' },
          log: '.e2e/logs/app.log',
          startupTimeout: 20_000,
        },
      },
    },
  ],
} satisfies E2EConfig;
