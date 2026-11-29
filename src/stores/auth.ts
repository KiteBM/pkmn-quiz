import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { setHighscoreScope } from '../utils/highscore';
import { syncHighscores } from '../utils/highscoreSync';

export const USERNAME_PATTERN = /^[A-Za-z0-9_.-]{3,20}$/;
export const MIN_PASSWORD_LENGTH = 8;

function translateError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'E-Mail oder Passwort ist falsch.';
  if (m.includes('already registered') || m.includes('already been registered'))
    return 'Diese E-Mail-Adresse ist bereits registriert.';
  if (m.includes('email not confirmed')) return 'Bitte bestätige zuerst deine E-Mail-Adresse.';
  if (m.includes('rate limit')) return 'Zu viele Versuche. Bitte warte einen Moment.';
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
    setHighscoreScope(nextId);
    if (next) {
      syncFailed.value = !(await syncHighscores(next.id));
    } else {
      syncFailed.value = false;
    }
  }

  async function init() {
    supabase.auth.onAuthStateChange((_event, session) => {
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

  return { user, ready, syncFailed, username, isLoggedIn, init, signUp, signIn, signOut };
});
