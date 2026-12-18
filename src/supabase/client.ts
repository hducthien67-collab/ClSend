import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import fallbackAppletConfig from '../../supabase-applet-config.json';

declare global {
  interface Window {
    __CLSEND_SUPABASE_CONFIG__?: {
      supabaseUrl?: string;
      supabaseAnonKey?: string;
    };
  }
}

const runtimeConfig =
  typeof window !== 'undefined' ? window.__CLSEND_SUPABASE_CONFIG__ : undefined;

const rawEnvUrl =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPABASE_URL) || '';
const rawEnvKey =
  (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_SUPABASE_ANON_KEY) || '';

export const supabaseUrl: string = String(
  runtimeConfig?.supabaseUrl ||
    rawEnvUrl ||
    (fallbackAppletConfig as { supabaseUrl?: string })?.supabaseUrl ||
    ''
).trim();

export const supabaseAnonKey: string = String(
  runtimeConfig?.supabaseAnonKey ||
    rawEnvKey ||
    (fallbackAppletConfig as { supabaseAnonKey?: string })?.supabaseAnonKey ||
    ''
).trim();

export const isSupabaseConfigured: boolean = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('http')
);

export function isOAuthPopupCallbackWindow(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search || '');
    if (params.has('clsend_oauth_popup')) {
      return true;
    }
    const hash = window.location.hash || '';
    const hasOAuthParams =
      params.has('code') ||
      params.has('error') ||
      hash.includes('access_token=') ||
      hash.includes('error=');
    if (window.name === 'clsend_supabase_oauth' && hasOAuthParams) {
      return true;
    }
  } catch {
    // Ignore URL parsing issues
  }
  return false;
}

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: !isOAuthPopupCallbackWindow(),
        storageKey: 'clsend-supabase-auth',
      },
      realtime: {
        params: {
          eventsPerSecond: 20,
        },
      },
    })
  : null;

export interface Firestore {
  readonly __kind: 'supabase_firestore_compat';
  readonly client: SupabaseClient | null;
}

export const db: Firestore = {
  __kind: 'supabase_firestore_compat',
  client: supabase,
};

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: null,
      email: null,
      emailVerified: null,
      isAnonymous: false,
      tenantId: null,
      providerInfo: [],
    },
    operationType,
    path,
  };
  console.error('Supabase Data Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
