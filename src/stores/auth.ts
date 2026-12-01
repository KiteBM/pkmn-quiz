import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { setHighscoreScope, clearLocalScores } from '../utils/highscore';
import {
  syncHighscores,
  findGuestCandidates,
  wasDeclined,
  rememberDeclined,
  applyGuestCandidates,
  type GuestCandidate,
} from '../utils/highscoreSync';

export const USERNAME_PATTERN = /^[A-Za-z0-9_.-]{3,20}$/;
export const MIN_PASSWORD_LENGTH = 8;

function translateError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-Mail oder Passwort ist falsch.';
  if (m.includes('already registered') || m.includes('already been registered'))
    return 'Diese E-Mail-Adresse ist bereits registriert.';
  if (m.includes('email not confirmed')) return 'Bitte bestätige zuerst deine E-Mail-Adresse.';
  if (m.includes('rate limit')) return 'Zu viele Versuche. Bitte warte einen Moment.';
  if (m.includes('different from the old password')) return 'Das neue Passwort muss sich vom alten unterscheiden.';
  if (m.includes('password')) return `Das Passwort muss mindestens ${MIN_PASSWORD_LENGTH} Zeichen lang sein.`;
  if (m.includes('valid email') || m.includes('invalid email')) return 'Bitte gib eine gültige E-Mail-Adresse ein.';
  if (m.includes('database error')) return 'Der Benutzername ist ungültig oder bereits vergeben.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'Keine Verbindung zum Server.';
  return message;
}

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null);
  const ready = ref(false);
  const syncFailed = ref(false);
  // True after the user followed a password-reset link from an e-mail.
  const recoveryMode = ref(false);
  // Guest highscores found after login that the user still has to accept or decline.
  const pendingGuestScores = ref<GuestCandidate[] | null>(null);

  const username = computed<string | null>(() => {
    const name = user.value?.user_metadata?.username;
    return typeof name === 'string' ? name : (user.value?.email ?? null);
  });
  const isLoggedIn = computed(() => user.value !== null);

  // undefined = nothing applied yet; avoids double syncs (INITIAL_SESSION + getSession)
  // and token refreshes of the same user.
  let appliedId: string | null | undefined = undefined;

  async function applyUser(next: User | null) {
    const nextId = next?.id ?? null;
    user.value = next;
    if (nextId === appliedId) return;
    appliedId = nextId;
    pendingGuestScores.value = null;
    setHighscoreScope(nextId);
    if (next) {
      const ok = await syncHighscores(next.id);
      syncFailed.value = !ok;
      // Only ask once the account's data is known and the user is still the same.
      if (ok && appliedId === next.id) {
        const candidates = findGuestCandidates(next.id);
        if (candidates.length > 0 && !wasDeclined(next.id, candidates)) {
          pendingGuestScores.value = candidates;
        }
      }
    } else {
      syncFailed.value = false;
    }
  }

  async function acceptGuestScores() {
    const id = user.value?.id;
    const candidates = pendingGuestScores.value;
    pendingGuestScores.value = null;
    if (!id || !candidates) return;
    const ok = await applyGuestCandidates(id, candidates);
    syncFailed.value = !ok;
  }

  function declineGuestScores() {
    const id = user.value?.id;
    const candidates = pendingGuestScores.value;
    pendingGuestScores.value = null;
    if (id && candidates) rememberDeclined(id, candidates);
  }

  async function init() {
    supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') recoveryMode.value = true;
      // Never call supabase methods inside this callback synchronously (deadlock risk).
      setTimeout(() => void applyUser(session?.user ?? null), 0);
    });
    const { data } = await supabase.auth.getSession();
    await applyUser(data.session?.user ?? null);
    ready.value = true;
  }

  async function isUsernameTaken(name: string): Promise<boolean> {
    // ilike treats % and _ as wildcards — escape them so the match is literal.
    const pattern = name.replace(/[\\%_]/g, '\\$&');
    const { data, error } = await supabase.from('profiles').select('id').ilike('username', pattern).limit(1);
    if (error) return false;
    return (data?.length ?? 0) > 0;
  }

  /** Returns an error message, or null on success. `needsConfirmation` is set when a mail must be confirmed first. */
  async function signUp(
    name: string,
    email: string,
    password: string
  ): Promise<{ error: string | null; needsConfirmation: boolean }> {
    if (!USERNAME_PATTERN.test(name)) {
      return {
        error: 'Der Benutzername muss 3–20 Zeichen lang sein (Buchstaben, Zahlen, _ . -).',
        needsConfirmation: false,
      };
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      return {
        error: `Das Passwort muss mindestens ${MIN_PASSWORD_LENGTH} Zeichen lang sein.`,
        needsConfirmation: false,
      };
    }
    if (await isUsernameTaken(name)) {
      return { error: 'Dieser Benutzername ist bereits vergeben.', needsConfirmation: false };
    }
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { username: name } },
    });
    if (error) return { error: translateError(error.message), needsConfirmation: false };
    return { error: null, needsConfirmation: data.session === null };
  }

  async function signIn(email: string, password: string): Promise<string | null> {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? translateError(error.message) : null;
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  function validateNewPassword(password: string): string | null {
    return password.length < MIN_PASSWORD_LENGTH
      ? `Das Passwort muss mindestens ${MIN_PASSWORD_LENGTH} Zeichen lang sein.`
      : null;
  }

  /** Sends a reset link. Always reports success for unknown addresses so nobody can probe which e-mails are registered. */
  async function requestPasswordReset(email: string): Promise<string | null> {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: window.location.origin,
    });
    return error ? translateError(error.message) : null;
  }

  /** Sets a new password after the user came back via the reset link. */
  async function completeRecovery(newPassword: string): Promise<string | null> {
    const invalid = validateNewPassword(newPassword);
    if (invalid) return invalid;
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return translateError(error.message);
    recoveryMode.value = false;
    return null;
  }

  function dismissRecovery() {
    recoveryMode.value = false;
  }

  async function verifyCurrentPassword(password: string): Promise<string | null> {
    const email = user.value?.email;
    if (!email) return 'Nicht angemeldet.';
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return error ? 'Das aktuelle Passwort ist falsch.' : null;
  }

  async function changePassword(currentPassword: string, newPassword: string): Promise<string | null> {
    const invalid = validateNewPassword(newPassword);
    if (invalid) return invalid;
    const wrong = await verifyCurrentPassword(currentPassword);
    if (wrong) return wrong;
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    return error ? translateError(error.message) : null;
  }

  /** Deletes the account including all highscores on the server and the local cache. */
  async function deleteAccount(currentPassword: string): Promise<string | null> {
    const id = user.value?.id;
    if (!id) return 'Nicht angemeldet.';
    const wrong = await verifyCurrentPassword(currentPassword);
    if (wrong) return wrong;
    const { error } = await supabase.rpc('delete_my_account');
    if (error) return 'Das Konto konnte nicht gelöscht werden. Bitte versuche es später erneut.';
    clearLocalScores(id);
    // The server session is gone with the user, so only clear the local session.
    await supabase.auth.signOut({ scope: 'local' });
    return null;
  }

  return {
    user,
    ready,
    syncFailed,
    recoveryMode,
    pendingGuestScores,
    acceptGuestScores,
    declineGuestScores,
    username,
    isLoggedIn,
    init,
    signUp,
    signIn,
    signOut,
    requestPasswordReset,
    completeRecovery,
    dismissRecovery,
    changePassword,
    deleteAccount,
  };
});
