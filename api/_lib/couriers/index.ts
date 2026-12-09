import type { CourierAdapter } from './types';
import { TcsAdapter } from './tcsAdapter.js';
import { PostexAdapter } from './postexAdapter.js';
import { LeopardsAdapter } from './leopardsAdapter.js';
import { ManualAdapter } from './manualAdapter.js';

export * from './types.js';
export { TcsAdapter } from './tcsAdapter.js';
export { PostexAdapter } from './postexAdapter.js';
export { LeopardsAdapter } from './leopardsAdapter.js';
export { ManualAdapter } from './manualAdapter.js';

const adapters: Record<string, CourierAdapter> = {
  tcs: new TcsAdapter(),
  postex: new PostexAdapter(),
  leopards: new LeopardsAdapter(),
  manual: new ManualAdapter(),
};

export function getCourierAdapter(nameOrId?: string): CourierAdapter {
  if (!nameOrId) return adapters.manual;
  const key = nameOrId.toLowerCase().trim();
  if (key.includes('tcs')) return adapters.tcs;
  if (key.includes('postex') || key.includes('pex')) return adapters.postex;
  if (key.includes('leopard') || key.includes('lcs')) return adapters.leopards;
  return adapters[key] || adapters.manual;
}

export function listCourierAdapters(): Array<{
  providerId: string;
  displayName: string;
  isConfigured: boolean;
}> {
  return Object.values(adapters).map(a => ({
    providerId: a.providerId,
    displayName: a.displayName,
    isConfigured: a.isConfigured()
  }));
}
