<script setup lang="ts">
import { computed } from 'vue';
import { MIN_PASSWORD_LENGTH } from '../stores/auth';

const password = defineModel<string>('password', { required: true });
const repeat = defineModel<string>('repeat', { required: true });

const mismatch = computed(() => repeat.value !== '' && password.value !== repeat.value);
</script>

<template>
  <label class="field">
    <span>Neues Passwort</span>
    <input v-model="password" type="password" autocomplete="new-password" :minlength="MIN_PASSWORD_LENGTH" required />
    <small>Mindestens {{ MIN_PASSWORD_LENGTH }} Zeichen.</small>
  </label>

  <label class="field">
    <span>Neues Passwort bestätigen</span>
    <input v-model="repeat" type="password" autocomplete="new-password" :class="{ invalid: mismatch }" required />
    <small v-if="mismatch" class="mismatch">Die Passwörter stimmen nicht überein.</small>
  </label>
</template>

<style scoped>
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

.field input.invalid {
  border-color: #b3261e;
}

.field small {
  color: #999;
}

.field small.mismatch {
  color: #b3261e;
}
</style>
