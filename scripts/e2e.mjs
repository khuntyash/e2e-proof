// Runs the e2e CLI with telemetry turned off, on Windows, macOS and Linux.
//   npm run test:e2e              -> e2e run
//   npm run e2e -- doctor         -> e2e doctor
// (On e2e 0.27.0+ you can use `telemetry: false` in e2e.config.ts instead.)
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../node_modules/e2e/dist/cli/bin.js', import.meta.url));

const result = spawnSync(process.execPath, [cli, ...process.argv.slice(2)], {
  stdio: 'inherit',
  env: { ...process.env, E2E_TELEMETRY_DISABLED: '1' },
});
process.exit(result.status ?? 1);
