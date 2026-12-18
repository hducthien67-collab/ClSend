import {
  supabase,
  isSupabaseConfigured,
  supabaseUrl,
  supabaseAnonKey,
  db,
  OperationType,
  handleFirestoreError,
  type Firestore,
  type FirestoreErrorInfo,
} from './client';
import {
  getAuth,
  GoogleAuthProvider,
  FacebookAuthProvider,
  GithubAuthProvider,
  DiscordAuthProvider,
  SpotifyAuthProvider,
  TwitchAuthProvider,
  GitlabAuthProvider,
  FigmaAuthProvider,
  BitbucketAuthProvider,
  type SupportedOAuthProvider,
  type FirebaseUser,
  type FirebaseAuthProvider,
} from './authCompat';
import { collection, getDocs, limit, query } from './firestoreCompat';

export {
  supabase,
  isSupabaseConfigured,
  supabaseUrl,
  supabaseAnonKey,
  db,
  OperationType,
  handleFirestoreError,
  type Firestore,
  type FirestoreErrorInfo,
  type FirebaseUser,
  type FirebaseAuthProvider,
};

export const auth = getAuth();

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

export const facebookProvider = new FacebookAuthProvider();
facebookProvider.addScope('public_profile');
facebookProvider.setCustomParameters({
  display: 'popup',
});

export const githubProvider = new GithubAuthProvider();
githubProvider.addScope('read:user');
githubProvider.addScope('user:email');

export const discordProvider = new DiscordAuthProvider();
export const spotifyProvider = new SpotifyAuthProvider();
spotifyProvider.setCustomParameters({
  show_dialog: 'true',
});
export const twitchProvider = new TwitchAuthProvider();
twitchProvider.setCustomParameters({
  force_verify: 'true',
});
export const gitlabProvider = new GitlabAuthProvider();
export const figmaProvider = new FigmaAuthProvider();
export const bitbucketProvider = new BitbucketAuthProvider();

export const OAUTH_PROVIDERS_MAP: Record<SupportedOAuthProvider, FirebaseAuthProvider> = {
  google: googleProvider,
  facebook: facebookProvider,
  github: githubProvider,
  discord: discordProvider,
  spotify: spotifyProvider,
  twitch: twitchProvider,
  gitlab: gitlabProvider,
  figma: figmaProvider,
  bitbucket: bitbucketProvider,
};

export async function testConnection(): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    await getDocs(query(collection(db, 'presence'), limit(1)));
  } catch {
    // Silent catch
  }
}

void testConnection();
