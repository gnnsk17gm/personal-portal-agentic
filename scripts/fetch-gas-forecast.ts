import fs from 'node:fs';
import path from 'node:path';
import { runGasForecastCollection } from '../src/lib/gasForecast';

/**
 * .env.local / .env から未設定の環境変数を読み込む（dotenv 不要の軽量ローダー）。
 */
function loadLocalEnvFiles(): void {
  const cwd = process.cwd();
  for (const filename of ['.env.local', '.env']) {
    const filePath = path.join(cwd, filename);
    if (!fs.existsSync(filePath)) continue;

    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;

      const key = trimmed.slice(0, eqIdx).trim();
      let value = trimmed.slice(eqIdx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  }
}

async function main(): Promise<void> {
  loadLocalEnvFiles();

  const result = await runGasForecastCollection();

  if (result.ok) {
    console.log(`[gas-forecast] OK: ${result.message}`);
    process.exit(0);
  }

  if (result.skippedReason === 'missing_api_key') {
    console.warn(`[gas-forecast] SKIPPED: ${result.message}`);
    process.exit(0);
  }

  console.error(`[gas-forecast] ERROR: ${result.message}`);
  process.exit(1);
}

main().catch((error) => {
  console.error('[gas-forecast] FATAL:', error);
  process.exit(1);
});
