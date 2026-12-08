// Small repro for the two Windows problems in ../../ISSUE_DRAFTS.md.
// It reuses the demo server (../../server.mjs) and one tiny test.
//
// From the project root, in Git Bash:
//   REPRO_EXE=npm      node node_modules/e2e/dist/cli/bin.js run --config repro/windows/e2e.config.ts   # spawn npm ENOENT
//   REPRO_EXE=npm.cmd  node node_modules/e2e/dist/cli/bin.js run --config repro/windows/e2e.config.ts   # spawn EINVAL
//   REPRO_EXE=node     node node_modules/e2e/dist/cli/bin.js run --config repro/windows/e2e.config.ts   # passes
//   REPRO_SANDBOX=on   node node_modules/e2e/dist/cli/bin.js run --config repro/windows/e2e.config.ts   # Target crashed (on my machine)
// In PowerShell: $env:REPRO_EXE='npm'; node node_modules/e2e/dist/cli/bin.js run --config repro/windows/e2e.config.ts
// (This sets REPRO_EXE for the whole PowerShell window. Afterwards run: Remove-Item Env:REPRO_EXE)
import type { E2EConfig } from 'e2e';
import { web } from '@e2e-dev/web';

const exe = process.env.REPRO_EXE ?? 'node';
// `npm run start` and `node server.mjs` start the same server.
const args = exe === 'node' ? ['server.mjs'] : ['run', 'start'];

export default {
  tests: 'tests/**/*.e2e.ts',
  targets: [
    {
      engine: web({ chromiumSandbox: process.env.REPRO_SANDBOX === 'on' }),
      app: {
        url: 'http://127.0.0.1:0',
        command: {
          executable: exe,
          args,
          cwd: '../..',
          env: { PORT: '{port}' },
          log: '.e2e/logs/app.log',
          startupTimeout: 20_000,
        },
      },
    },
  ],
} satisfies E2EConfig;
