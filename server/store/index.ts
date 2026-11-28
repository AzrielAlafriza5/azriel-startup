import { ServerlessTmpStore } from './serverlessStore.js';
import type { DataStore } from './types.js';

let cachedStore: DataStore | null = null;

export function isServerlessRuntime(): boolean {
  return Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);
}

export async function getStore(): Promise<DataStore> {
  if (cachedStore) return cachedStore;
  const mode = isServerlessRuntime() ? 'serverless-ephemeral' : 'memory-ephemeral';
  cachedStore = new ServerlessTmpStore(mode);
  return cachedStore;
}
