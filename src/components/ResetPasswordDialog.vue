<script setup lang="ts">
import { ref, computed } from 'vue';
import { useAuthStore } from '../stores/auth';
import NewPasswordFields from './NewPasswordFields.vue';

const auth = useAuthStore();
const password = ref('');
const repeat = ref('');
const error = ref<string | null>(null);
const busy = ref(false);

const canSubmit = computed(() => !busy.value && repeat.value !== '' && password.value === repeat.value);

async function submit() {
  if (!canSubmit.value) return;
  busy.value = true;
  error.value = null;
  try {
    error.value = await auth.completeRecovery(password.value);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="overlay">
    <form class="card" @submit.prevent="submit">
      <h2>Neues Passwort festlegen</h2>
      <NewPasswordFields v-model:password="password" v-model:repeat="repeat" />
      <p v-if="error" class="message error" role="alert">{{ error }}</p>
      <button type="submit" class="primary" :disabled="!canSubmit">
        {{ busy ? 'Bitte warten…' : 'Passwort speichern' }}
      </button>
      <button type="button" class="link" @click="auth.dismissRecovery()">Abbrechen</button>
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
  z-index: 30;
  padding: 1rem;
}

.card {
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

h2 {
  margin: 0;
  text-align: center;
  font-size: 1.15rem;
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
