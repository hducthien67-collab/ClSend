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

export interface Auth {
  currentUser: AuthCompatUser | null;
  app: Record<string, unknown>;
}

const authInstance: Auth = {
  currentUser: null,
  app: {},
};

function mapProviderId(provider?: string): string {
  switch (provider) {
    case 'google':
      return 'google.com';
    case 'facebook':
      return 'facebook.com';
    case 'github':
      return 'github.com';
    case 'email':
    default:
      return 'password';
  }
}

function toSupabaseProvider(providerId: string): Provider {
  if (providerId.includes('facebook')) return 'facebook';
  if (providerId.includes('github')) return 'github';
  return 'google';
}

export function mapSupabaseUser(supaUser: SupabaseAuthUser | null): AuthCompatUser | null {
  if (!supaUser) return null;
  const meta = (supaUser.user_metadata || {}) as Record<string, any>;
  const appMeta = (supaUser.app_metadata || {}) as Record<string, any>;
  const rawIdentities = Array.isArray(supaUser.identities) ? supaUser.identities : [];

  const providerData: UserInfo[] = rawIdentities.map((idn) => {
    const idnData = (idn.identity_data || {}) as Record<string, any>;
    return {
      uid: idn.id || supaUser.id,
      displayName: idnData.full_name || idnData.name || meta.full_name || meta.name || null,
      email: idnData.email || supaUser.email || null,
      photoURL: idnData.avatar_url || idnData.picture || meta.avatar_url || meta.picture || null,
      phoneNumber: supaUser.phone || null,
      providerId: mapProviderId(idn.provider),
    };
  });

  if (providerData.length === 0) {
    providerData.push({
      uid: supaUser.id,
      displayName: meta.full_name || meta.name || null,
      email: supaUser.email || null,
      photoURL: meta.avatar_url || meta.picture || null,
      phoneNumber: supaUser.phone || null,
      providerId: mapProviderId(appMeta.provider),
    });
  }

  const mapped: AuthCompatUser = {
    uid: supaUser.id,
    email: supaUser.email || null,
    displayName: meta.full_name || meta.name || meta.user_name || meta.preferred_username || null,
    photoURL: meta.avatar_url || meta.picture || null,
    emailVerified: Boolean(supaUser.email_confirmed_at || meta.email_verified),
    isAnonymous: Boolean((supaUser as any).is_anonymous),
    tenantId: null,
    phoneNumber: supaUser.phone || null,
    providerId: providerData[0]?.providerId || 'supabase',
    providerData,
    metadata: {
      creationTime: supaUser.created_at,
      lastSignInTime: supaUser.last_sign_in_at,
    },
    reload: async () => {
      if (!supabase) return;
      const { data } = await supabase.auth.getUser();
      if (data?.user) {
        const refreshed = mapSupabaseUser(data.user);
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

function getRedirectUrl(): string {
  if (typeof window === 'undefined') return 'https://clsend.vercel.app';
  const cleanPath = window.location.pathname || '/';
  return `${window.location.origin}${cleanPath}`;
}

export async function signInWithRedirect(
  _auth: Auth,
  provider: OAuthProvider
): Promise<void> {
  if (!supabase) {
    throw new Error('Supabase Auth chưa được cấu hình.');
  }
  const supaProvider = toSupabaseProvider(provider.providerId);
  const scopes = provider.getScopes();
  const queryParams = provider.getCustomParameters();

  const { error } = await supabase.auth.signInWithOAuth({
    provider: supaProvider,
    options: {
      redirectTo: getRedirectUrl(),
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

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: supaProvider,
    options: {
      redirectTo: getRedirectUrl(),
      skipBrowserRedirect: true,
      scopes: scopes.length > 0 ? scopes.join(' ') : undefined,
      queryParams: Object.keys(queryParams).length > 0 ? queryParams : undefined,
    },
  });
  if (error) throw error;
  if (!data?.url) {
    throw new Error('Không nhận được liên kết đăng nhập OAuth từ Supabase.');
  }

  // Navigate directly when running inside sandboxed/Tauri environment or fallback to popup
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

  return new Promise<UserCredential>((resolve, reject) => {
    let settled = false;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let closedCheckTimer: ReturnType<typeof setInterval> | null = null;
    let unsub: { data: { subscription: { unsubscribe: () => void } } } | null = null;

    const cleanup = () => {
      if (pollTimer) clearInterval(pollTimer);
      if (closedCheckTimer) clearInterval(closedCheckTimer);
      unsub?.data?.subscription?.unsubscribe();
    };

    const finishWithSession = (session: Session | null) => {
      if (settled || !session?.user) return;
      settled = true;
      cleanup();
      try {
        if (!popup.closed) popup.close();
      } catch {
        // Ignore cross-origin close error
      }
      const mapped = mapSupabaseUser(session.user)!;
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

    const client = supabase;
    if (!client) {
      reject(new Error('Supabase Auth chưa được cấu hình.'));
      return;
    }

    unsub = client.auth.onAuthStateChange((_evt, session) => {
      if (session?.user) {
        finishWithSession(session);
      }
    });

    pollTimer = setInterval(async () => {
      if (settled) return;
      try {
        const { data: sessData } = await client.auth.getSession();
        if (sessData?.session?.user) {
          finishWithSession(sessData.session);
        }
      } catch {
        // Ignore transient poll error
      }
    }, 900);

    closedCheckTimer = setInterval(async () => {
      if (settled) return;
      try {
        if (popup.closed) {
          // Give Supabase a brief moment to sync localStorage session after popup closes
          setTimeout(async () => {
            if (settled) return;
            const { data: sessData } = await client.auth.getSession();
            if (sessData?.session?.user) {
              finishWithSession(sessData.session);
            } else {
              settled = true;
              cleanup();
              const cancelErr: any = new Error('Người dùng đã đóng cửa sổ đăng nhập.');
              cancelErr.code = 'auth/popup-closed-by-user';
              reject(cancelErr);
            }
          }, 500);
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
    const { data } = await supabase.auth.getSession();
    if (data?.session?.user && typeof window !== 'undefined' && window.location.hash.includes('access_token')) {
      const mapped = mapSupabaseUser(data.session.user)!;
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
  notifyAuthListeners(null);
  if (!supabase) return;
  await supabase.auth.signOut().catch(() => {});
}
