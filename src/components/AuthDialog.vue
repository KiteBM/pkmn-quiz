<script setup lang="ts">
import { ref, computed } from 'vue';
import { useAuthStore, MIN_PASSWORD_LENGTH } from '../stores/auth';

const emit = defineEmits<{ close: [] }>();
const auth = useAuthStore();

const tab = ref<'login' | 'register' | 'forgot'>('login');
const username = ref('');
const email = ref('');
const password = ref('');
const passwordRepeat = ref('');
const error = ref<string | null>(null);
const info = ref<string | null>(null);
const busy = ref(false);

const isRegister = computed(() => tab.value === 'register');
const isForgot = computed(() => tab.value === 'forgot');
const passwordMismatch = computed(
  () => isRegister.value && passwordRepeat.value !== '' && password.value !== passwordRepeat.value
);
const canSubmit = computed(
  () => !busy.value && (!isRegister.value || (passwordRepeat.value !== '' && password.value === passwordRepeat.value))
);

function switchTab(next: 'login' | 'register' | 'forgot') {
  tab.value = next;
  error.value = null;
  info.value = null;
  passwordRepeat.value = '';
}

async function submit() {
  if (busy.value) return;
  if (isRegister.value && password.value !== passwordRepeat.value) {
    error.value = 'Die Passwörter stimmen nicht überein.';
    return;
  }
  error.value = null;
  info.value = null;
  busy.value = true;
  try {
    if (isForgot.value) {
      const err = await auth.requestPasswordReset(email.value.trim());
      if (err) error.value = err;
      else info.value = 'Falls ein Konto mit dieser E-Mail-Adresse existiert, haben wir dir einen Link zum Zurücksetzen geschickt.';
    } else if (isRegister.value) {
      const res = await auth.signUp(username.value.trim(), email.value.trim(), password.value);
      if (res.error) {
        error.value = res.error;
      } else if (res.needsConfirmation) {
        info.value = 'Fast geschafft! Wir haben dir eine E-Mail geschickt – bitte bestätige deine Adresse und melde dich dann an.';
        tab.value = 'login';
      } else {
        emit('close');
      }
    } else {
      const err = await auth.signIn(email.value.trim(), password.value);
      if (err) error.value = err;
      else emit('close');
    }
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="overlay">
    <form class="card" @submit.prevent="submit">
      <button type="button" class="close" aria-label="Schließen" @click="emit('close')">✕</button>
      <div v-if="!isForgot" class="tabs">
        <button type="button" class="tab" :class="{ active: !isRegister }" @click="switchTab('login')">Anmelden</button>
        <button type="button" class="tab" :class="{ active: isRegister }" @click="switchTab('register')">Registrieren</button>
      </div>

      <h2 v-if="isForgot" class="title">Passwort zurücksetzen</h2>
      <p v-if="isForgot" class="hint">Gib deine E-Mail-Adresse ein. Wir schicken dir einen Link, mit dem du ein neues Passwort festlegen kannst.</p>

      <label v-if="isRegister" class="field">
        <span>Benutzername</span>
        <input v-model="username" type="text" autocomplete="username" maxlength="20" required />
        <small>3–20 Zeichen, wird in der Bestenliste angezeigt.</small>
      </label>

      <label class="field">
        <span>E-Mail</span>
        <input v-model="email" type="email" autocomplete="email" required />
      </label>

      <label v-if="!isForgot" class="field">
        <span>Passwort</span>
        <input
          v-model="password"
          type="password"
          :autocomplete="isRegister ? 'new-password' : 'current-password'"
          :minlength="isRegister ? MIN_PASSWORD_LENGTH : undefined"
          required
        />
        <small v-if="isRegister">Mindestens {{ MIN_PASSWORD_LENGTH }} Zeichen.</small>
      </label>

      <label v-if="isRegister" class="field">
        <span>Passwort bestätigen</span>
        <input
          v-model="passwordRepeat"
          type="password"
          autocomplete="new-password"
          :class="{ invalid: passwordMismatch }"
          required
        />
        <small v-if="passwordMismatch" class="mismatch">Die Passwörter stimmen nicht überein.</small>
      </label>

      <p v-if="error" class="message error" role="alert">{{ error }}</p>
      <p v-if="info" class="message info">{{ info }}</p>

      <button type="submit" class="primary" :disabled="!canSubmit">
        {{ busy ? 'Bitte warten…' : isForgot ? 'Link senden' : isRegister ? 'Konto erstellen' : 'Anmelden' }}
      </button>
      <button v-if="tab === 'login'" type="button" class="link" @click="switchTab('forgot')">Passwort vergessen?</button>
      <button v-if="isForgot" type="button" class="link" @click="switchTab('login')">Zurück zur Anmeldung</button>
      <button type="button" class="link" @click="emit('close')">Als Gast weiterspielen</button>
    </form>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 20;
  padding: 1rem;
}

.card {
  position: relative;
  background: #fff;
  border-radius: 12px;
  padding: 1.5rem;
  width: 100%;
  max-width: 360px;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
}

.close {
  position: absolute;
  top: 0.6rem;
  right: 0.75rem;
  border: none;
  background: none;
  font-size: 1.1rem;
  line-height: 1;
  padding: 0.25rem;
  cursor: pointer;
  color: #666;
}

.close:hover {
  color: #1a1a1a;
}

.tabs {
  display: flex;
  gap: 0.5rem;
  justify-content: center;
}

.tab {
  padding: 0.4rem 0.9rem;
  border-radius: 999px;
  border: 1px solid #d0d0d8;
  background: #fff;
  cursor: pointer;
  font-size: 0.85rem;
  color: #666;
}

.tab.active {
  background: #1a1a1a;
  border-color: #1a1a1a;
  color: #fff;
  font-weight: 600;
}

.title {
  margin: 0;
  text-align: center;
  font-size: 1.15rem;
}

.hint {
  margin: 0;
  font-size: 0.85rem;
  color: #666;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-size: 0.85rem;
  color: #666;
}

.field input {
  padding: 0.6rem 0.8rem;
  border-radius: 8px;
  border: 1px solid #d0d0d8;
  font-size: 1rem;
  color: #1a1a1a;
}

.field small {
  color: #999;
}

.field input.invalid {
  border-color: #b3261e;
}

.field small.mismatch {
  color: #b3261e;
}

.message {
  margin: 0;
  font-size: 0.85rem;
  padding: 0.5rem 0.75rem;
  border-radius: 8px;
}

.message.error {
  background: #fdecea;
  color: #b3261e;
}

.message.info {
  background: #e8f5e9;
  color: #2e7d32;
}

.primary {
  padding: 0.65rem 1rem;
  border-radius: 8px;
  border: 1px solid #1a1a1a;
  background: #1a1a1a;
  color: #fff;
  font-weight: 600;
  cursor: pointer;
}

.primary:disabled {
  opacity: 0.6;
  cursor: default;
}

.link {
  border: none;
  background: none;
  color: #666;
  cursor: pointer;
  font-size: 0.85rem;
  text-decoration: underline;
}
</style>
