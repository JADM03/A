import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { RegionPrices } from '../../shared/catalog.js';
import type { IngestResult, IngestState } from './build.js';
import type { PriceHistory } from './history.js';

// Returns null only when the file does not exist; malformed JSON throws.
async function readJson<T>(path: string): Promise<T | null> {
  let raw: string;
  try {
    raw = await readFile(path, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
  try {
    return JSON.parse(raw) as T;
  } catch (err) {
    throw new Error(`Malformed JSON in ${path}: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function writeJson(path: string, value: unknown, indent?: number): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(value, null, indent), 'utf8');
}

export async function readState(dataDir: string, regions: string[]): Promise<IngestState> {
  const state: IngestState = { detailsCache: {}, history: {}, previousPrices: {} };
  state.detailsCache =
    (await readJson<IngestState['detailsCache']>(join(dataDir, 'state/details-cache.json'))) ?? {};
  for (const cc of regions) {
    const prices = await readJson<RegionPrices>(join(dataDir, 'public/prices', `${cc}.json`));
    if (prices) state.previousPrices[cc] = prices;
    const history = await readJson<PriceHistory>(join(dataDir, 'state/history', `${cc}.json`));
    if (history) state.history[cc] = history;
  }
  return state;
}

export async function writeOutputs(dataDir: string, result: IngestResult): Promise<void> {
  await mkdir(dataDir, { recursive: true });
  await writeFile(join(dataDir, '.nojekyll'), '', 'utf8');
  await writeJson(join(dataDir, 'public/catalog.json'), result.catalog);
  for (const [cc, prices] of Object.entries(result.prices)) {
    await writeJson(join(dataDir, 'public/prices', `${cc}.json`), prices);
  }
  await writeJson(join(dataDir, 'state/details-cache.json'), result.state.detailsCache, 2);
  for (const [cc, history] of Object.entries(result.state.history)) {
    await writeJson(join(dataDir, 'state/history', `${cc}.json`), history, 2);
  }
}
