<script setup lang="ts">
import { useQuizStore } from './stores/quiz';
import StartView from './components/StartView.vue';
import QuizView from './components/QuizView.vue';
import ResetPasswordDialog from './components/ResetPasswordDialog.vue';
import GuestScoresDialog from './components/GuestScoresDialog.vue';
import { useAuthStore } from './stores/auth';

const store = useQuizStore();
const auth = useAuthStore();
</script>

<template>
  <StartView v-if="store.screen === 'start'" />
  <QuizView v-else />
  <ResetPasswordDialog v-if="auth.recoveryMode" />
  <GuestScoresDialog />
</template>
