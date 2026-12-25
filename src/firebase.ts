// i3-Store — login oficial com Google (mesmo projeto Firebase do Minha
// Escala: calendario-de-escala-v1). A conta é a mesma da loja no site, então
// downloads contados e avaliações são compartilhados.
//
// Aplicativo Android com.gabriel.i3store registrado no Firebase em
// 2026-12-25 e google-services.json encaixado na raiz do projeto.
// PENDENTE antes de compilar: adicionar o SHA-1 da chave de assinatura no
// Firebase e trocar pelo google-services.json final (com o cliente OAuth
// Android tipo 1). Sem isso o login com Google mostra um erro amigável
// (DEVELOPER_ERROR) em vez de quebrar.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider, User, getAuth, initializeAuth, onAuthStateChanged,
  signInWithCredential, signOut,
  // @ts-ignore — exportado na build React Native do Firebase Auth
  getReactNativePersistence,
} from 'firebase/auth';
import { GoogleSignin } from '@react-native-google-signin/google-signin';

const firebaseConfig = {
  apiKey: 'AIzaSyAyDz3VXZYp-XfvHXMTAlwSfUD3PFOmqIc',
  authDomain: 'calendario-de-escala-v1.firebaseapp.com',
  projectId: 'calendario-de-escala-v1',
  storageBucket: 'calendario-de-escala-v1.firebasestorage.app',
  messagingSenderId: '610370187971',
  appId: '1:610370187971:android:182a18be5db187e7d52876',
};
export const GOOGLE_WEB_CLIENT_ID =
  '610370187971-9gnrfakdtht5017gogvg34aeai9kmtvk.apps.googleusercontent.com';

const app = initializeApp(firebaseConfig);
let auth: ReturnType<typeof getAuth>;
try {
  auth = initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
} catch {
  auth = getAuth(app); // já inicializado (recarregamento)
}
export const firebaseAuth = auth;

try {
  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID, offlineAccess: false });
} catch {
  // módulo nativo ausente (Expo Go): o login mostra erro amigável
}

export type CloudUser = User;
export const watchAuth = (cb: (u: User | null) => void) => onAuthStateChanged(auth, cb);

export async function signInWithGoogle(): Promise<User> {
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const res = await GoogleSignin.signIn();
  if (res.type === 'cancelled') throw new Error('cancelled');
  const idToken = res.data.idToken;
  if (!idToken) throw new Error('no-id-token');
  const cred = GoogleAuthProvider.credential(idToken);
  const out = await signInWithCredential(auth, cred);
  return out.user;
}

export async function signOutAll() {
  try { await GoogleSignin.signOut(); } catch {}
  await signOut(auth);
}

/** Token para as chamadas autenticadas da loja (Bearer). */
export async function idToken(): Promise<string | null> {
  const u = auth.currentUser;
  if (!u) return null;
  try {
    return await u.getIdToken();
  } catch {
    return null;
  }
}

export function friendlyAuthError(e: any): string {
  const code = String(e?.code ?? e?.message ?? '');
  if (code.includes('cancelled') || code.includes('SIGN_IN_CANCELLED')) return 'Login cancelado.';
  if (code.includes('network-request-failed') || code.includes('unavailable'))
    return 'Sem conexão com a internet. Confira a rede e tente de novo.';
  if (code.includes('DEVELOPER_ERROR') || code.includes('10:') || code.includes('12500'))
    return 'O login com Google ainda precisa do cadastro da i3-Store no Firebase (pacote com.gabriel.i3store + SHA-1). Avise o Gabriel.';
  if (code.includes('PLAY_SERVICES_NOT_AVAILABLE'))
    return 'O Google Play Services não está disponível neste celular.';
  return 'Não consegui entrar agora. Tente de novo em instantes.';
}
