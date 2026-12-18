import type { Provider, Session, User as SupabaseAuthUser } from '@supabase/supabase-js';
import { supabase } from './client';

export interface UserInfo {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  phoneNumber: string | null;
  providerId: string;
}

export interface AuthCompatUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
  isAnonymous: boolean;
  tenantId: string | null;
  phoneNumber: string | null;
  providerId: string;
  providerData: UserInfo[];
  metadata?: {
    creationTime?: string;
    lastSignInTime?: string;
  };
  reload?: () => Promise<void>;
}

export type User = AuthCompatUser;
export type FirebaseUser = AuthCompatUser;

export interface AuthCredential {
  providerId: string;
  signInMethod: string;
  accessToken?: string;
  idToken?: string;
  secret?: string;
}

export interface UserCredential {
  user: AuthCompatUser;
  providerId: string | null;
  operationType: 'signIn' | 'link' | 'reauthenticate';
  _tokenResponse?: {
    isNewUser?: boolean;
  };
  credential?: AuthCredential | null;
}

export interface AdditionalUserInfo {
  isNewUser: boolean;
  providerId: string | null;
  profile: Record<string, any> | null;
  username?: string | null;
}

export class OAuthProvider {
  readonly providerId: string;
  protected scopes: string[] = [];
  protected customParameters: Record<string, string> = {};

  constructor(providerId: string) {
    this.providerId = providerId;
  }

  addScope(scope: string): this {
    if (!this.scopes.includes(scope)) {
      this.scopes.push(scope);
    }
    return this;
  }

  setCustomParameters(params: Record<string, string>): this {
    this.customParameters = { ...this.customParameters, ...params };
    return this;
  }

  getScopes(): string[] {
    return [...this.scopes];
  }

  getCustomParameters(): Record<string, string> {
    return { ...this.customParameters };
  }

  static credentialFromResult(result: UserCredential | null | undefined): AuthCredential | null {
    if (!result) return null;
    if (result.credential) return result.credential;
    return {
      providerId: result.providerId || 'oauth',
      signInMethod: result.providerId || 'oauth',
    };
  }

  static credentialFromError(error: any): AuthCredential | null {
    return error?.credential || null;
  }
}

export type AuthProvider = OAuthProvider;
export type FirebaseAuthProvider = OAuthProvider;

export const SUPPORTED_OAUTH_PROVIDERS = [
  'google',
  'facebook',
  'github',
  'discord',
  'spotify',
  'twitch',
  'gitlab',
  'figma',
  'bitbucket',
] as const;

export type SupportedOAuthProvider = (typeof SUPPORTED_OAUTH_PROVIDERS)[number];

export const OAUTH_PROVIDER_LABELS: Record<SupportedOAuthProvider, string> = {
  google: 'Google',
  facebook: 'Facebook',
  github: 'GitHub',
  discord: 'Discord',
  spotify: 'Spotify',
  twitch: 'Twitch',
  gitlab: 'GitLab',
  figma: 'Figma',
  bitbucket: 'Bitbucket',
};

export function isSocialOAuthProviderId(providerId?: string | null): boolean {
  if (!providerId) return false;
  const clean = providerId.toLowerCase();
  return (
    clean === 'google.com' ||
    clean === 'facebook.com' ||
    clean === 'github.com' ||
    clean === 'google' ||
    clean === 'facebook' ||
    clean === 'github' ||
    clean === 'discord' ||
    clean === 'discord.com' ||
    clean === 'spotify' ||
    clean === 'spotify.com' ||
    clean === 'twitch' ||
    clean === 'twitch.tv' ||
    clean === 'gitlab' ||
    clean === 'gitlab.com' ||
    clean === 'figma' ||
    clean === 'figma.com' ||
    clean === 'bitbucket' ||
    clean === 'bitbucket.org'
  );
}

export class GoogleAuthProvider extends OAuthProvider {
  constructor() {
    super('google.com');
  }
}

export class FacebookAuthProvider extends OAuthProvider {
  constructor() {
    super('facebook.com');
  }
}

export class GithubAuthProvider extends OAuthProvider {
  constructor() {
    super('github.com');
  }
}

export class DiscordAuthProvider extends OAuthProvider {
  constructor() {
    super('discord');
  }
}

export class SpotifyAuthProvider extends OAuthProvider {
  constructor() {
    super('spotify');
  }
}

export class TwitchAuthProvider extends OAuthProvider {
  constructor() {
    super('twitch');
  }
}

export class GitlabAuthProvider extends OAuthProvider {
  constructor() {
    super('gitlab');
  }
}

export class FigmaAuthProvider extends OAuthProvider {
  constructor() {
    super('figma');
  }
}

export class BitbucketAuthProvider extends OAuthProvider {
  constructor() {
    super('bitbucket');
  }
}

export interface Auth {
  currentUser: AuthCompatUser | null;
  app: Record<string, unknown>;
}

const authInstance: Auth = {
  currentUser: null,
  app: {},
};

export function mapProviderId(provider?: string): string {
  switch ((provider || '').toLowerCase()) {
    case 'google':
      return 'google.com';
    case 'facebook':
      return 'facebook.com';
    case 'github':
      return 'github.com';
    case 'discord':
      return 'discord';
    case 'spotify':
      return 'spotify';
    case 'twitch':
      return 'twitch';
    case 'gitlab':
      return 'gitlab';
    case 'figma':
      return 'figma';
    case 'bitbucket':
      return 'bitbucket';
    case 'email':
    default:
      return 'password';
  }
}

export function toSupabaseProvider(providerId: string): Provider {
  const clean = providerId.toLowerCase();
  if (clean.includes('facebook')) return 'facebook';
  if (clean.includes('github')) return 'github';
  if (clean.includes('discord')) return 'discord';
  if (clean.includes('spotify')) return 'spotify';
  if (clean.includes('twitch')) return 'twitch';
  if (clean.includes('gitlab')) return 'gitlab';
  if (clean.includes('figma')) return 'figma';
  if (clean.includes('bitbucket')) return 'bitbucket';
  return 'google';
}

const ACTIVE_AUTH_PROVIDER_KEY = 'clsend_active_auth_provider';

function normalizeProviderKey(raw?: string | null): string {
  const clean = String(raw || '').trim().toLowerCase();
  if (!clean) return 'email';
  if (clean === 'google.com' || clean.includes('google')) return 'google';
  if (clean === 'facebook.com' || clean.includes('facebook')) return 'facebook';
  if (clean === 'github.com' || clean.includes('github')) return 'github';
  if (clean.includes('discord')) return 'discord';
  if (clean.includes('spotify')) return 'spotify';
  if (clean.includes('twitch')) return 'twitch';
  if (clean.includes('gitlab')) return 'gitlab';
  if (clean.includes('figma')) return 'figma';
  if (clean.includes('bitbucket')) return 'bitbucket';
  if (clean === 'password' || clean === 'email') return 'email';
  if (clean === 'phone') return 'phone';
  return clean;
}

export function getActiveAuthProviderHint(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = localStorage.getItem(ACTIVE_AUTH_PROVIDER_KEY);
    return val ? normalizeProviderKey(val) : null;
  } catch {
    return null;
  }
}

export function setActiveAuthProviderHint(provider?: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (provider && provider.trim()) {
      localStorage.setItem(ACTIVE_AUTH_PROVIDER_KEY, normalizeProviderKey(provider));
    } else {
      localStorage.removeItem(ACTIVE_AUTH_PROVIDER_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function mapSupabaseUser(
  supaUser: SupabaseAuthUser | null,
  preferredProvider?: string | null
): AuthCompatUser | null {
  if (!supaUser) return null;
  const meta = (supaUser.user_metadata || {}) as Record<string, any>;
  const appMeta = (supaUser.app_metadata || {}) as Record<string, any>;
  const rawIdentities = Array.isArray(supaUser.identities) ? supaUser.identities : [];

  // Sort identities chronologically so the original account-creating identity always stays first
  const sortedIdentities = [...rawIdentities].sort((a, b) => {
    const ta = a?.created_at ? Date.parse(a.created_at) : Number.MAX_SAFE_INTEGER;
    const tb = b?.created_at ? Date.parse(b.created_at) : Number.MAX_SAFE_INTEGER;
    return ta - tb;
  });

  const earliestIdentity = sortedIdentities[0];
  const appMetaProviders = Array.isArray(appMeta.providers) ? appMeta.providers : [];
  const primaryProviderKey = normalizeProviderKey(
    earliestIdentity?.provider || appMetaProviders[0] || appMeta.provider || 'email'
  );
  const activeProviderKey = normalizeProviderKey(
    preferredProvider || getActiveAuthProviderHint() || appMeta.provider || primaryProviderKey
  );
  const isPrimaryProviderSession = activeProviderKey === primaryProviderKey;

  const activeIdentity =
    sortedIdentities.find((idn) => normalizeProviderKey(idn?.provider) === activeProviderKey) ||
    earliestIdentity ||
    null;
  const activeIdnData = (activeIdentity?.identity_data || {}) as Record<string, any>;

  const providerLabel =
    OAUTH_PROVIDER_LABELS[activeProviderKey as SupportedOAuthProvider] ||
    (activeProviderKey === 'email' ? 'Email' : activeProviderKey);

  // Isolate non-primary OAuth providers into their own ClSend account UID
  // so another provider sharing an email during login never overwrites or merges into the primary account.
  const scopedUid = isPrimaryProviderSession
    ? supaUser.id
    : `oauth_${activeProviderKey}_${supaUser.id}`;

  const scopedDisplayName = isPrimaryProviderSession
    ? activeIdnData.full_name ||
      activeIdnData.name ||
      activeIdnData.user_name ||
      activeIdnData.preferred_username ||
      meta.full_name ||
      meta.name ||
      meta.user_name ||
      meta.preferred_username ||
      null
    : activeIdnData.full_name ||
      activeIdnData.name ||
      activeIdnData.user_name ||
      activeIdnData.preferred_username ||
      activeIdnData.nickname ||
      (typeof activeIdnData.email === 'string' && activeIdnData.email.includes('@')
        ? activeIdnData.email.split('@')[0]
        : null) ||
      `${providerLabel} User`;

  const scopedPhotoURL = isPrimaryProviderSession
    ? activeIdnData.avatar_url ||
      activeIdnData.picture ||
      activeIdnData.avatar ||
      activeIdnData.img_url ||
      meta.avatar_url ||
      meta.picture ||
      null
    : activeIdnData.avatar_url ||
      activeIdnData.picture ||
      activeIdnData.avatar ||
      activeIdnData.img_url ||
      null;

  const scopedEmail = isPrimaryProviderSession
    ? activeIdnData.email || supaUser.email || null
    : activeIdnData.email || null;

  const mappedPrimaryProviderId = mapProviderId(activeIdentity?.provider || activeProviderKey);

  const primaryProviderInfo: UserInfo = {
    uid: activeIdentity?.id || scopedUid,
    displayName: scopedDisplayName,
    email: scopedEmail,
    photoURL: scopedPhotoURL,
    phoneNumber: isPrimaryProviderSession ? supaUser.phone || null : null,
    providerId: mappedPrimaryProviderId,
  };

  const extraProviderData: UserInfo[] = isPrimaryProviderSession
    ? sortedIdentities
        .filter((idn) => idn !== activeIdentity)
        .map((idn) => {
          const idnData = (idn.identity_data || {}) as Record<string, any>;
          return {
            uid: idn.id || supaUser.id,
            displayName: idnData.full_name || idnData.name || idnData.user_name || null,
            email: idnData.email || null,
            photoURL: idnData.avatar_url || idnData.picture || null,
            phoneNumber: supaUser.phone || null,
            providerId: mapProviderId(idn.provider),
          };
        })
    : [];

  const providerData: UserInfo[] = [primaryProviderInfo, ...extraProviderData];

  const mapped: AuthCompatUser = {
    uid: scopedUid,
    email: scopedEmail,
    displayName: scopedDisplayName,
    photoURL: scopedPhotoURL,
    emailVerified: Boolean(
      isPrimaryProviderSession
        ? supaUser.email_confirmed_at || meta.email_verified
        : activeIdnData.email_verified || (scopedEmail && supaUser.email_confirmed_at)
    ),
    isAnonymous: Boolean((supaUser as any).is_anonymous),
    tenantId: null,
    phoneNumber: isPrimaryProviderSession ? supaUser.phone || null : null,
    providerId: mappedPrimaryProviderId || 'supabase',
    providerData,
    metadata: {
      creationTime: isPrimaryProviderSession
        ? supaUser.created_at
        : activeIdentity?.created_at || supaUser.created_at,
      lastSignInTime: supaUser.last_sign_in_at,
    },
    reload: async () => {
      if (!supabase) return;
      const { data } = await supabase.auth.getUser();
      if (data?.user) {
        const refreshed = mapSupabaseUser(data.user, activeProviderKey);
        if (refreshed) {
          Object.assign(mapped, refreshed);
          authInstance.currentUser = mapped;
        }
      }
    },
  };

  return mapped;
}

export function getAuth(_app?: unknown): Auth {
  return authInstance;
}

const authListeners = new Set<(user: AuthCompatUser | null) => void>();

function notifyAuthListeners(user: AuthCompatUser | null) {
  authInstance.currentUser = user;
  authListeners.forEach((cb) => {
    try {
      cb(user);
    } catch (err) {
      console.error('Auth listener error:', err);
    }
  });
}

let authSubscriptionInitialized = false;
function ensureAuthSubscription() {
  if (authSubscriptionInitialized || !supabase) return;
  authSubscriptionInitialized = true;

  supabase.auth
    .getSession()
    .then(({ data }) => {
      const mapped = mapSupabaseUser(data?.session?.user || null);
      notifyAuthListeners(mapped);
    })
    .catch(() => {
      notifyAuthListeners(null);
    });

  supabase.auth.onAuthStateChange((_event, session: Session | null) => {
    const mapped = mapSupabaseUser(session?.user || null);
    notifyAuthListeners(mapped);
  });
}

export function onAuthStateChanged(
  _auth: Auth,
  callback: (user: AuthCompatUser | null) => void
): () => void {
  authListeners.add(callback);
  ensureAuthSubscription();

  if (supabase) {
    supabase.auth
      .getSession()
      .then(({ data }) => {
        callback(mapSupabaseUser(data?.session?.user || null));
      })
      .catch(() => callback(null));
  } else {
    queueMicrotask(() => callback(null));
  }

  return () => {
    authListeners.delete(callback);
  };
}

const OAUTH_BROADCAST_CHANNEL = 'clsend_oauth_bridge_v1';
const OAUTH_MESSAGE_TYPE = 'CLSEND_OAUTH_BRIDGE_RESULT';

function generateOAuthNonce(): string {
  const bytes =
    typeof crypto !== 'undefined' && crypto.getRandomValues
      ? crypto.getRandomValues(new Uint8Array(18))
      : Array.from({ length: 18 }, () => Math.floor(Math.random() * 256));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function getRedirectUrl(popupNonce?: string, providerKey?: string): string {
  if (typeof window === 'undefined') return 'https://clsend.vercel.app';
  const cleanPath = window.location.pathname || '/';
  const base = `${window.location.origin}${cleanPath}`;
  if (!popupNonce) return base;
  const url = new URL(base);
  url.searchParams.set('clsend_oauth_popup', '1');
  url.searchParams.set('clsend_oauth_nonce', popupNonce);
  if (providerKey) {
    url.searchParams.set('clsend_oauth_provider', providerKey);
  }
  return url.toString();
}

export interface OAuthPopupRelayResult {
  hasError: boolean;
  errorMessage?: string;
}

export async function relayOAuthPopupCallback(): Promise<OAuthPopupRelayResult> {
  if (typeof window === 'undefined') {
    return { hasError: true, errorMessage: 'Missing window context' };
  }

  const qParams = new URLSearchParams(window.location.search || '');
  const hParams = new URLSearchParams((window.location.hash || '').replace(/^#/, ''));

  const nonce = (qParams.get('clsend_oauth_nonce') || '').trim();
  const provider = (qParams.get('clsend_oauth_provider') || '').trim();
  const oauthErr = qParams.get('error') || hParams.get('error') || '';
  const oauthDesc = qParams.get('error_description') || hParams.get('error_description') || '';
  let accessToken = hParams.get('access_token') || qParams.get('access_token') || '';
  let refreshToken = hParams.get('refresh_token') || qParams.get('refresh_token') || '';
  const code = qParams.get('code') || '';

  if (provider) {
    setActiveAuthProviderHint(provider);
  }

  // If Supabase returned PKCE ?code=..., try exchanging in the popup first so tokens relay reliably
  if (!accessToken && code && supabase && !oauthErr && !oauthDesc) {
    try {
      const { data } = await supabase.auth.exchangeCodeForSession(code);
      if (data?.session?.access_token) {
        accessToken = data.session.access_token;
        refreshToken = data.session.refresh_token || '';
      }
    } catch {
      // Fallback: pass raw code back to opener to exchange
    }
  }

  const payload = {
    type: OAUTH_MESSAGE_TYPE,
    nonce,
    provider,
    access_token: accessToken || undefined,
    refresh_token: refreshToken || undefined,
    code: !accessToken && code ? code : undefined,
    error: oauthErr || undefined,
    error_description: oauthDesc || undefined,
  };

  try {
    if (window.opener && !window.opener.closed) {
      window.opener.postMessage(payload, window.location.origin);
    }
  } catch {
    // Ignore opener cross-origin/sandbox restriction
  }

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(OAUTH_BROADCAST_CHANNEL);
      bc.postMessage(payload);
      setTimeout(() => bc.close(), 300);
    }
  } catch {
    // Ignore BroadcastChannel unavailability
  }

  if (nonce && (accessToken || code || oauthErr || oauthDesc)) {
    try {
      await fetch('/api/auth/oauth-bridge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nonce,
          provider,
          access_token: accessToken || undefined,
          refresh_token: refreshToken || undefined,
          code: !accessToken && code ? code : undefined,
          error: oauthErr || undefined,
          error_description: oauthDesc || undefined,
        }),
      });
    } catch {
      // Ignore bridge relay network failure; postMessage/BroadcastChannel still works
    }
  }

  if (oauthErr || oauthDesc) {
    const cleanMsg = decodeURIComponent(String(oauthDesc || oauthErr).replace(/\+/g, ' '));
    return { hasError: true, errorMessage: cleanMsg };
  }
  return { hasError: false };
}

export async function signInWithRedirect(
  _auth: Auth,
  provider: OAuthProvider
): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase Auth chưa được cấu hình.');
  }
  const supaProvider = toSupabaseProvider(provider.providerId);
  setActiveAuthProviderHint(supaProvider);
  const scopes = provider.getScopes();
  const queryParams = provider.getCustomParameters();

  const { error } = await supabase.auth.signInWithOAuth({
    provider: supaProvider,
    options: {
      redirectTo: getRedirectUrl(undefined, supaProvider),
      scopes: scopes.length > 0 ? scopes.join(' ') : undefined,
      queryParams: Object.keys(queryParams).length > 0 ? queryParams : undefined,
    },
  });
  if (error) throw error;
}

export async function signInWithPopup(
  _auth: Auth,
  provider: OAuthProvider
): Promise<UserCredential> {
  if (!supabase) {
    throw new Error('Supabase Auth chưa được cấu hình.');
  }
  const supaProvider = toSupabaseProvider(provider.providerId);
  const scopes = provider.getScopes();
  const queryParams = provider.getCustomParameters();
  const popupNonce = generateOAuthNonce();

  const normalizeOAuthError = (err: any): Error => {
    const rawMsg = String(err?.message || err?.error_description || err || '');
    const lower = rawMsg.toLowerCase();
    if (lower.includes('not enabled') || lower.includes('unsupported provider')) {
      const e: any = new Error(rawMsg);
      e.code = 'auth/operation-not-allowed';
      return e;
    }
    if (lower.includes('redirect_uri') || lower.includes('unauthorized') || lower.includes('not allowed')) {
      const e: any = new Error(rawMsg);
      e.code = 'auth/unauthorized-domain';
      return e;
    }
    if (err instanceof Error) return err;
    return new Error(rawMsg || 'Đăng nhập OAuth thất bại.');
  };

  // Capture existing access token so a stale cached session or background TOKEN_REFRESHED can never hijack this popup
  let initialAccessToken: string | null = null;
  try {
    const { data: existingSessData } = await supabase.auth.getSession();
    initialAccessToken = existingSessData?.session?.access_token || null;
  } catch {
    initialAccessToken = null;
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: supaProvider,
    options: {
      redirectTo: getRedirectUrl(popupNonce, supaProvider),
      skipBrowserRedirect: true,
      scopes: scopes.length > 0 ? scopes.join(' ') : undefined,
      queryParams: Object.keys(queryParams).length > 0 ? queryParams : undefined,
    },
  });
  if (error) throw normalizeOAuthError(error);
  if (!data?.url) {
    throw new Error('Không nhận được liên kết đăng nhập OAuth từ Supabase.');
  }

  const popup =
    typeof window !== 'undefined'
      ? window.open(
          data.url,
          'clsend_supabase_oauth',
          'width=520,height=660,menubar=no,toolbar=no,location=yes,status=no'
        )
      : null;

  if (!popup || popup.closed || typeof popup.closed === 'undefined') {
    const err: any = new Error('Trình duyệt đã chặn cửa sổ bật lên.');
    err.code = 'auth/popup-blocked';
    throw err;
  }

  const client = supabase;

  return new Promise<UserCredential>((resolve, reject) => {
    let settled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let closedCheckTimer: ReturnType<typeof setInterval> | null = null;
    let unsub: { data: { subscription: { unsubscribe: () => void } } } | null = null;
    let bc: BroadcastChannel | null = null;
    let isApplyingBridge = false;

    const cleanup = () => {
      if (pollTimer) clearInterval(pollTimer);
      if (closedCheckTimer) clearInterval(closedCheckTimer);
      unsub?.data?.subscription?.unsubscribe();
      if (typeof window !== 'undefined') {
        window.removeEventListener('message', handleWindowMessage);
      }
      if (bc) {
        try {
          bc.close();
        } catch {}
        bc = null;
      }
    };

    const finishWithSession = (session: Session | null) => {
      if (settled || !session?.user) return;
      settled = true;
      setActiveAuthProviderHint(supaProvider);
      cleanup();
      try {
        if (!popup.closed) popup.close();
      } catch {
        // Ignore cross-origin close error
      }
      const mapped = mapSupabaseUser(session.user, supaProvider)!;
      notifyAuthListeners(mapped);
      resolve({
        user: mapped,
        providerId: provider.providerId,
        operationType: 'signIn',
        credential: {
          providerId: provider.providerId,
          signInMethod: provider.providerId,
          accessToken: session.provider_token || session.access_token,
        },
        _tokenResponse: {
          isNewUser: false,
        },
      });
    };

    const rejectWithPopupError = (err: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        if (!popup.closed) popup.close();
      } catch {
        // Ignore cross-origin close error
      }
      reject(err);
    };

    const applyBridgePayload = async (payload: {
      access_token?: string;
      refresh_token?: string;
      code?: string;
      error?: string;
      error_description?: string;
    }) => {
      if (settled || isApplyingBridge) return;
      isApplyingBridge = true;
      try {
        if (payload.error || payload.error_description) {
          const errMsg = decodeURIComponent(String(payload.error_description || payload.error).replace(/\+/g, ' '));
          const e: any = new Error(errMsg);
          e.code = payload.error === 'access_denied' ? 'auth/access-denied' : 'auth/oauth-error';
          rejectWithPopupError(e);
          return;
        }

        if (payload.access_token) {
          const { data: setSessData, error: setSessErr } = await client.auth.setSession({
            access_token: payload.access_token,
            refresh_token: payload.refresh_token || '',
          });
          if (setSessErr) {
            rejectWithPopupError(normalizeOAuthError(setSessErr));
            return;
          }
          if (setSessData?.session?.user) {
            finishWithSession(setSessData.session);
            return;
          }
        }

        if (payload.code) {
          const { data: exchData, error: exchErr } = await client.auth.exchangeCodeForSession(payload.code);
          if (exchErr) {
            rejectWithPopupError(normalizeOAuthError(exchErr));
            return;
          }
          if (exchData?.session?.user) {
            finishWithSession(exchData.session);
            return;
          }
        }

        const { data: fallbackSess } = await client.auth.getSession();
        if (
          fallbackSess?.session?.user &&
          (!initialAccessToken || fallbackSess.session.access_token !== initialAccessToken)
        ) {
          finishWithSession(fallbackSess.session);
        }
      } catch (err) {
        rejectWithPopupError(normalizeOAuthError(err));
      } finally {
        isApplyingBridge = false;
      }
    };

    const handleWindowMessage = (event: MessageEvent) => {
      if (settled) return;
      if (typeof window !== 'undefined' && event.origin !== window.location.origin) return;
      const msg = event.data;
      if (!msg || msg.type !== OAUTH_MESSAGE_TYPE) return;
      if (msg.nonce && msg.nonce !== popupNonce) return;
      void applyBridgePayload(msg);
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('message', handleWindowMessage);
    }

    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel(OAUTH_BROADCAST_CHANNEL);
        bc.onmessage = (event) => {
          if (settled) return;
          const msg = event.data;
          if (!msg || msg.type !== OAUTH_MESSAGE_TYPE) return;
          if (msg.nonce && msg.nonce !== popupNonce) return;
          void applyBridgePayload(msg);
        };
      }
    } catch {
      // BroadcastChannel optional
    }

    unsub = client.auth.onAuthStateChange((evt, session) => {
      if (!session?.user) return;
      if (evt !== 'SIGNED_IN') return;
      if (initialAccessToken && session.access_token === initialAccessToken) return;
      finishWithSession(session);
    });

    const checkBridgeEndpoint = async (): Promise<boolean> => {
      try {
        const res = await fetch(`/api/auth/oauth-bridge/${encodeURIComponent(popupNonce)}`, {
          cache: 'no-store',
        });
        if (!res.ok) return false;
        const json = await res.json().catch(() => null);
        if (json?.ready) {
          await applyBridgePayload(json);
          return true;
        }
      } catch {
        // Ignore transient network poll error
      }
      return false;
    };

    pollTimer = setInterval(async () => {
      if (settled) return;
      try {
        try {
          if (!popup.closed && popup.location?.origin === window.location.origin) {
            const qParams = new URLSearchParams(popup.location.search || '');
            const hParams = new URLSearchParams((popup.location.hash || '').replace(/^#/, ''));
            const oauthErr = qParams.get('error') || hParams.get('error');
            const oauthDesc = qParams.get('error_description') || hParams.get('error_description');
            if (oauthErr || oauthDesc) {
              const errMsg = decodeURIComponent(String(oauthDesc || oauthErr).replace(/\+/g, ' '));
              const e: any = new Error(errMsg);
              e.code = oauthErr === 'access_denied' ? 'auth/access-denied' : 'auth/oauth-error';
              rejectWithPopupError(e);
              return;
            }
          }
        } catch {
          // Cross-origin while on provider domain — expected
        }

        const gotBridge = await checkBridgeEndpoint();
        if (gotBridge || settled) return;

        // Only inspect shared localStorage session when no prior session existed
        if (!initialAccessToken) {
          const { data: sessData } = await client.auth.getSession();
          if (sessData?.session?.user) {
            finishWithSession(sessData.session);
          }
        }
      } catch {
        // Ignore transient poll error
      }
    }, 900);

    closedCheckTimer = setInterval(() => {
      if (settled) return;
      try {
        if (popup.closed) {
          setTimeout(async () => {
            if (settled) return;
            const gotBridge = await checkBridgeEndpoint();
            if (gotBridge || settled) return;
            const { data: sessData } = await client.auth.getSession();
            if (
              sessData?.session?.user &&
              (!initialAccessToken || sessData.session.access_token !== initialAccessToken)
            ) {
              finishWithSession(sessData.session);
            } else {
              settled = true;
              cleanup();
              const cancelErr: any = new Error('Người dùng đã đóng cửa sổ đăng nhập.');
              cancelErr.code = 'auth/popup-closed-by-user';
              reject(cancelErr);
            }
          }, 600);
        }
      } catch {
        // Ignore
      }
    }, 450);
  });
}

export async function getRedirectResult(_auth: Auth): Promise<UserCredential | null> {
  if (!supabase) return null;
  try {
    const hasAuthCallback =
      typeof window !== 'undefined' &&
      (window.location.hash.includes('access_token') || window.location.search.includes('code='));
    if (!hasAuthCallback) return null;

    const urlProvider =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search || '').get('clsend_oauth_provider')
        : null;
    if (urlProvider) {
      setActiveAuthProviderHint(urlProvider);
    }

    const { data } = await supabase.auth.getSession();
    if (data?.session?.user) {
      const mapped = mapSupabaseUser(data.session.user, urlProvider || getActiveAuthProviderHint())!;
      notifyAuthListeners(mapped);
      return {
        user: mapped,
        providerId: mapped.providerId,
        operationType: 'signIn',
        credential: {
          providerId: mapped.providerId,
          signInMethod: mapped.providerId,
          accessToken: data.session.provider_token || data.session.access_token,
        },
      };
    }
  } catch {
    // Silent
  }
  return null;
}

export function getAdditionalUserInfo(result: UserCredential | null | undefined): AdditionalUserInfo | null {
  if (!result || !result.user) return null;
  const createdAt = result.user.metadata?.creationTime ? Date.parse(result.user.metadata.creationTime) : 0;
  const lastSignIn = result.user.metadata?.lastSignInTime ? Date.parse(result.user.metadata.lastSignInTime) : 0;
  const isNewUser =
    typeof result._tokenResponse?.isNewUser === 'boolean'
      ? result._tokenResponse.isNewUser
      : Boolean(createdAt && lastSignIn && Math.abs(lastSignIn - createdAt) < 15000);
  return {
    isNewUser,
    providerId: result.providerId || result.user.providerId || null,
    profile: {
      name: result.user.displayName,
      email: result.user.email,
      picture: result.user.photoURL,
    },
  };
}

export async function linkWithPopup(
  user: AuthCompatUser,
  provider: OAuthProvider
): Promise<UserCredential> {
  if (!supabase) {
    throw new Error('Supabase Auth chưa được cấu hình.');
  }
  const supaProvider = toSupabaseProvider(provider.providerId);
  if (typeof (supabase.auth as any).linkIdentity === 'function') {
    try {
      const { error } = await (supabase.auth as any).linkIdentity({
        provider: supaProvider,
        options: {
          redirectTo: getRedirectUrl(),
        },
      });
      if (error) throw error;
    } catch (err) {
      // Fallback to popup OAuth if manual linking is disabled
      return signInWithPopup(authInstance, provider);
    }
  }
  return {
    user,
    providerId: provider.providerId,
    operationType: 'link',
    credential: {
      providerId: provider.providerId,
      signInMethod: provider.providerId,
    },
  };
}

export async function linkWithCredential(
  user: AuthCompatUser,
  credential: AuthCredential
): Promise<UserCredential> {
  return {
    user,
    providerId: credential.providerId,
    operationType: 'link',
    credential,
  };
}

export async function fetchSignInMethodsForEmail(_auth: Auth, _email: string): Promise<string[]> {
  return ['google.com', 'password'];
}

export async function sendSignInLinkToEmail(
  _auth: Auth,
  email: string,
  actionCodeSettings?: { url?: string }
): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase Auth chưa được cấu hình.');
  }
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: actionCodeSettings?.url || getRedirectUrl(),
    },
  });
  if (error) throw error;
}

export async function signInWithSupabaseEmailPassword(
  email: string,
  password: string
): Promise<UserCredential> {
  if (!supabase) {
    throw new Error('Supabase Auth chưa được cấu hình.');
  }
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) {
    const msg = String(error.message || '').toLowerCase();
    const err: any = new Error(error.message);
    if (msg.includes('invalid login credentials')) {
      err.code = 'auth/invalid-credential';
    } else if (msg.includes('email not confirmed')) {
      err.code = 'auth/email-not-confirmed';
    }
    throw err;
  }
  if (!data?.user) {
    throw new Error('Không thể xác thực tài khoản Email.');
  }
  setActiveAuthProviderHint('email');
  const mapped = mapSupabaseUser(data.user, 'email')!;
  notifyAuthListeners(mapped);
  return {
    user: mapped,
    providerId: 'password',
    operationType: 'signIn',
    credential: {
      providerId: 'password',
      signInMethod: 'password',
      accessToken: data.session?.access_token,
    },
  };
}

export async function signUpWithSupabaseEmailPassword(
  email: string,
  password: string,
  metadata?: Record<string, any>
): Promise<{ user: AuthCompatUser | null; needsEmailConfirmation: boolean }> {
  if (!supabase) {
    throw new Error('Supabase Auth chưa được cấu hình.');
  }
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: getRedirectUrl(),
      data: metadata,
    },
  });
  if (error) {
    const msg = String(error.message || '').toLowerCase();
    const err: any = new Error(error.message);
    if (msg.includes('already registered') || msg.includes('already exists')) {
      err.code = 'auth/email-already-in-use';
    }
    throw err;
  }
  if (data?.session?.user) {
    setActiveAuthProviderHint('email');
    const mapped = mapSupabaseUser(data.session.user, 'email')!;
    notifyAuthListeners(mapped);
    return { user: mapped, needsEmailConfirmation: false };
  }
  return {
    user: mapSupabaseUser(data?.user || null, 'email'),
    needsEmailConfirmation: true,
  };
}

export async function sendSupabaseEmailOtp(
  email: string,
  options?: { shouldCreateUser?: boolean }
): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase Auth chưa được cấu hình.');
  }
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: getRedirectUrl(),
      shouldCreateUser: options?.shouldCreateUser ?? true,
    },
  });
  if (error) throw error;
}

export async function verifySupabaseEmailOtp(
  email: string,
  token: string
): Promise<UserCredential> {
  if (!supabase) {
    throw new Error('Supabase Auth chưa được cấu hình.');
  }
  const cleanEmail = email.trim().toLowerCase();
  const cleanToken = token.trim();

  let res = await supabase.auth.verifyOtp({
    email: cleanEmail,
    token: cleanToken,
    type: 'email',
  });

  if (res.error) {
    const signupRes = await supabase.auth.verifyOtp({
      email: cleanEmail,
      token: cleanToken,
      type: 'signup',
    });
    if (!signupRes.error && signupRes.data?.user) {
      res = signupRes;
    } else {
      const magicRes = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: cleanToken,
        type: 'magiclink',
      });
      if (!magicRes.error && magicRes.data?.user) {
        res = magicRes;
      }
    }
  }

  if (res.error) {
    throw res.error;
  }
  if (!res.data?.user) {
    throw new Error('Mã OTP không hợp lệ hoặc đã hết hạn.');
  }

  setActiveAuthProviderHint('email');
  const mapped = mapSupabaseUser(res.data.user, 'email')!;
  notifyAuthListeners(mapped);
  return {
    user: mapped,
    providerId: 'password',
    operationType: 'signIn',
    credential: {
      providerId: 'password',
      signInMethod: 'email',
      accessToken: res.data.session?.access_token,
    },
  };
}

export async function updateProfile(
  user: AuthCompatUser,
  profile: { displayName?: string | null; photoURL?: string | null }
): Promise<void> {
  if (profile.displayName !== undefined) {
    user.displayName = profile.displayName;
  }
  if (profile.photoURL !== undefined) {
    user.photoURL = profile.photoURL;
  }
  if (authInstance.currentUser && authInstance.currentUser.uid === user.uid) {
    authInstance.currentUser = { ...user };
  }
  if (!supabase) return;
  const payload: Record<string, any> = {};
  if (profile.displayName !== undefined) {
    payload.full_name = profile.displayName;
    payload.name = profile.displayName;
  }
  if (profile.photoURL !== undefined) {
    payload.avatar_url = profile.photoURL;
    payload.picture = profile.photoURL;
  }
  if (Object.keys(payload).length > 0) {
    await supabase.auth.updateUser({ data: payload }).catch(() => {});
  }
}

export async function signOut(_auth: Auth): Promise<void> {
  setActiveAuthProviderHint(null);
  notifyAuthListeners(null);
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem('clsend-supabase-auth');
      localStorage.removeItem(ACTIVE_AUTH_PROVIDER_KEY);
    } catch {}
  }
  if (!supabase) return;
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
}
