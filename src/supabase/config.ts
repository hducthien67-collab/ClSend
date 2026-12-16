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

export async function testConnection(): Promise<void> {
  if (!isSupabaseConfigured) return;
  try {
    await getDocs(query(collection(db, 'presence'), limit(1)));
  } catch {
    // Silent catch
  }
}

void testConnection();
