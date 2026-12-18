import fs from 'fs';
import path from 'path';
import type { NextFunction, Request as ExpressRequest, Response as ExpressResponse } from 'express';
import {
  createSupabaseContext,
  type AuthConfig,
  type SupabaseContext,
  type SupabaseEnv,
} from '@supabase/server';
import { createAdminClient } from '@supabase/server/core';

let cachedAppletConfig: { supabaseUrl?: string; supabaseAnonKey?: string } | null = null;

function readPublicAppletConfig(): { supabaseUrl?: string; supabaseAnonKey?: string } {
  if (cachedAppletConfig) return cachedAppletConfig;
  try {
    const cfgPath = path.join(process.cwd(), 'supabase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      cachedAppletConfig = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
      return cachedAppletConfig || {};
    }
  } catch {
    // Ignore optional fallback file read failure
  }
  cachedAppletConfig = {};
  return {};
}

export function resolvePublicSupabaseConfig(): {
  url: string;
  publishableKey: string;
} {
  const fileCfg = readPublicAppletConfig();
  const url = String(
    process.env.SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      fileCfg.supabaseUrl ||
      ''
  ).trim();
  const publishableKey = String(
    process.env.SUPABASE_PUBLISHABLE_KEY ||
      process.env.VITE_SUPABASE_ANON_KEY ||
      fileCfg.supabaseAnonKey ||
      ''
  ).trim();
  return { url, publishableKey };
}

function getSecretKeyFromEnv(): string {
  return String(process.env.SUPABASE_SECRET_KEY || '').trim();
}

function buildJwksUrl(supabaseUrl: string): URL | null {
  const explicit = String(process.env.SUPABASE_JWKS_URL || '').trim();
  const raw = explicit || (supabaseUrl ? `${supabaseUrl.replace(/\/+$/, '')}/auth/v1/.well-known/jwks.json` : '');
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:') return parsed;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '::1')
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function getSupabaseEnvOverrides(): Partial<SupabaseEnv> {
  const { url, publishableKey } = resolvePublicSupabaseConfig();
  const secretKey = getSecretKeyFromEnv();
  const jwks = buildJwksUrl(url);

  const overrides: Partial<SupabaseEnv> = {};
  if (url) overrides.url = url;
  if (publishableKey) overrides.publishableKeys = { default: publishableKey };
  if (secretKey) overrides.secretKeys = { default: secretKey };
  if (jwks) overrides.jwks = jwks;
  return overrides;
}

export function getSupabaseServerStatus() {
  const { url, publishableKey } = resolvePublicSupabaseConfig();
  const secretKey = getSecretKeyFromEnv();
  const jwks = buildJwksUrl(url);
  return {
    configured: Boolean(url && publishableKey),
    hasUrl: Boolean(url),
    hasPublishableKey: Boolean(publishableKey),
    hasSecretKey: Boolean(secretKey),
    hasJwksUrl: Boolean(jwks),
  };
}

export function isSupabaseServerConfigured(): boolean {
  const status = getSupabaseServerStatus();
  return status.configured;
}

export function getSupabaseAdminClient() {
  const secretKey = getSecretKeyFromEnv();
  if (!secretKey) return null;
  try {
    return createAdminClient({
      env: getSupabaseEnvOverrides(),
    });
  } catch {
    return null;
  }
}

export function toWebRequest(req: Pick<ExpressRequest, 'method' | 'headers' | 'originalUrl' | 'url' | 'protocol'>): Request {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000');
  const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const safeProto = protoHeader === 'https' ? 'https' : 'http';
  const reqPath = req.originalUrl || req.url || '/';
  const fullUrl = reqPath.startsWith('http://') || reqPath.startsWith('https://')
    ? reqPath
    : `${safeProto}://${host}${reqPath.startsWith('/') ? reqPath : `/${reqPath}`}`;

  const headers = new Headers();
  for (const [key, val] of Object.entries(req.headers || {})) {
    if (val === undefined) continue;
    if (Array.isArray(val)) {
      val.forEach((v) => headers.append(key, String(v)));
    } else {
      headers.set(key, String(val));
    }
  }

  return new Request(fullUrl, {
    method: req.method || 'GET',
    headers,
  });
}

export async function verifySupabaseRequest(
  req: Pick<ExpressRequest, 'method' | 'headers' | 'originalUrl' | 'url' | 'protocol'>,
  auth: AuthConfig = 'user'
) {
  const webReq = toWebRequest(req);
  return createSupabaseContext(webReq, {
    auth,
    env: getSupabaseEnvOverrides(),
  });
}

export interface AuthenticatedExpressRequest extends ExpressRequest {
  supabaseContext?: SupabaseContext;
}

export function requireSupabaseAuth(auth: AuthConfig = 'user') {
  return async (req: AuthenticatedExpressRequest, res: ExpressResponse, next: NextFunction) => {
    try {
      const { data: ctx, error } = await verifySupabaseRequest(req, auth);
      if (error || !ctx) {
        const status = error?.status || 401;
        return res.status(status).json({
          success: false,
          code: error?.code || 'UNAUTHORIZED',
          error: error?.message || 'Xác thực Supabase thất bại.',
        });
      }
      req.supabaseContext = ctx;
      return next();
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        error: err?.message || 'Lỗi xác thực máy chủ Supabase.',
      });
    }
  };
}

const DEVELOPER_EMAIL_ALLOWLIST = new Set(
  String(process.env.CLSEND_DEV_EMAILS || 'hducthien67@gmail.com')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
);

export function isDeveloperSupabaseUser(ctx: SupabaseContext | undefined | null): boolean {
  if (!ctx) return false;
  if (ctx.authMode === 'secret') return true;
  const email = String(ctx.userClaims?.email || '').trim().toLowerCase();
  if (email && DEVELOPER_EMAIL_ALLOWLIST.has(email)) return true;
  const role = String(ctx.userClaims?.appMetadata?.role || '').trim().toLowerCase();
  return role === 'admin' || role === 'dev' || role === 'super_admin';
}
