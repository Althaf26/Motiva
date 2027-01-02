import { prefix } from './routes';

export const garage = prefix + '/garasi';
export const lifecycleActions = ['arsip', 'pengganti', 'pulihkan'] as const;
export type LifecycleAction = typeof lifecycleActions[number];

export function lifecyclePath(id: string, action: LifecycleAction, params: URLSearchParams) {
  return garage + '/' + encodeURIComponent(id) + '/' + action + (params.size ? '?' + params : '');
}

