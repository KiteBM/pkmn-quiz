<script setup lang="ts">
import { ref, computed } from 'vue';
import { useAuthStore } from '../stores/auth';
import NewPasswordFields from './NewPasswordFields.vue';

const emit = defineEmits<{ close: [] }>();
const auth = useAuthStore();

// Change password
const currentPassword = ref('');
const newPassword = ref('');
const newRepeat = ref('');
const changeError = ref<string | null>(null);
const changeInfo = ref<string | null>(null);
const changeBusy = ref(false);

const canChange = computed(
  () => !changeBusy.value && currentPassword.value !== '' && newRepeat.value !== '' && newPassword.value === newRepeat.value
);

async function changePassword() {
  if (!canChange.value) return;
  changeBusy.value = true;
  changeError.value = null;
  changeInfo.value = null;
  try {
    const err = await auth.changePassword(currentPassword.value, newPassword.value);
    if (err) {
      changeError.value = err;
    } else {
      changeInfo.value = 'Dein Passwort wurde geändert.';
      currentPassword.value = '';
      newPassword.value = '';
      newRepeat.value = '';
    }
  } finally {
    changeBusy.value = false;
  }
}

// Delete account
const showDelete = ref(false);
const deletePassword = ref('');
const deleteError = ref<string | null>(null);
const deleteBusy = ref(false);

async function deleteAccount() {
  if (deleteBusy.value || deletePassword.value === '') return;
  deleteBusy.value = true;
  deleteError.value = null;
  try {
    const err = await auth.deleteAccount(deletePassword.value);
    if (err) deleteError.value = err;
    else emit('close');
  } finally {
    deleteBusy.value = false;
  }
}
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="card">
      <div class="head">
        <h2>Konto</h2>
        <button type="button" class="close" aria-label="Schließen" @click="emit('close')">✕</button>
      </div>
      <p class="who">
        Angemeldet als <strong>{{ auth.username }}</strong
        ><span v-if="auth.user?.email"> ({{ auth.user.email }})</span>
      </p>

      <form class="section" @submit.prevent="changePassword">
        <h3>Passwort ändern</h3>
        <label class="field">
          <span>Aktuelles Passwort</span>
          <input v-model="currentPassword" type="password" autocomplete="current-password" required />
        </label>
        <NewPasswordFields v-model:password="newPassword" v-model:repeat="newRepeat" />
        <p v-if="changeError" class="message error" role="alert">{{ changeError }}</p>
        <p v-if="changeInfo" class="message info">{{ changeInfo }}</p>
        <button type="submit" class="primary" :disabled="!canChange">
          {{ changeBusy ? 'Bitte warten…' : 'Passwort ändern' }}
        </button>
      </form>

      <div class="section danger-zone">
        <h3>Konto löschen</h3>
        <template v-if="!showDelete">
          <p class="hint">
            Dein Konto und alle deine gespeicherten Highscores werden unwiderruflich vom Server gelöscht.
          </p>
          <button type="button" class="danger" @click="showDelete = true">Konto löschen…</button>
        </template>
        <form v-else class="delete-form" @submit.prevent="deleteAccount">
          <p class="hint">
            Das kann nicht rückgängig gemacht werden. Dein Konto und <strong>alle Highscores</strong> werden gelöscht.
            Bestenliste und andere Geräte verlieren sie ebenfalls. Zur Bestätigung gib dein Passwort ein.
          </p>
          <label class="field">
            <span>Passwort</span>
            <input v-model="deletePassword" type="password" autocomplete="current-password" required />
          </label>
          <p v-if="deleteError" class="message error" role="alert">{{ deleteError }}</p>
          <div class="row">
            <button type="button" class="secondary" @click="showDelete = false; deletePassword = ''; deleteError = null">
              Abbrechen
            </button>
            <button type="submit" class="danger solid" :disabled="deleteBusy || deletePassword === ''">
              {{ deleteBusy ? 'Bitte warten…' : 'Endgültig löschen' }}
            </button>
          </div>
        </form>
      </div>
    </div>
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
  background: #fff;
  border-radius: 12px;
  padding: 1.5rem;
  width: 100%;
  max-width: 400px;
  max-height: 90vh;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 1rem;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.head h2 {
  margin: 0;
}

.close {
  border: none;
  background: none;
  font-size: 1.1rem;
  cursor: pointer;
  color: #666;
}

.who {
  margin: 0;
  font-size: 0.85rem;
  color: #666;
  overflow-wrap: anywhere;
}

.section {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding-top: 1rem;
  border-top: 1px solid #e0e0e6;
}

.section h3 {
  margin: 0;
  font-size: 1rem;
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

.hint {
  margin: 0;
  font-size: 0.85rem;
  color: #666;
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

.primary:disabled,
.danger:disabled {
  opacity: 0.6;
  cursor: default;
}

.danger {
  padding: 0.6rem 1rem;
  border-radius: 8px;
  border: 1px solid #b3261e;
  background: #fff;
  color: #b3261e;
  font-weight: 600;
  cursor: pointer;
}

.danger.solid {
  background: #b3261e;
  color: #fff;
}

.secondary {
  padding: 0.6rem 1rem;
  border-radius: 8px;
  border: 1px solid #d0d0d8;
  background: #f4f4f7;
  cursor: pointer;
}

.delete-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.row {
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
  margin-top: 0.25rem;
}
</style>
