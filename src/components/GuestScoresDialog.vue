<script setup lang="ts">
import { ref } from 'vue';
import { useAuthStore } from '../stores/auth';
import { describeKey, formatEntry } from '../utils/highscoreFormat';

const auth = useAuthStore();
const busy = ref(false);

async function accept() {
  busy.value = true;
  try {
    await auth.acceptGuestScores();
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div v-if="auth.pendingGuestScores" class="overlay">
    <div class="card" role="dialog" aria-labelledby="guest-scores-title">
      <h2 id="guest-scores-title">Gast-Highscores gefunden</h2>
      <p class="text">
        Es wurden Highscores in den Gastdaten gefunden. Sollen diese in dein Konto übernommen werden?
      </p>

      <ul class="rows">
        <li v-for="c in auth.pendingGuestScores" :key="c.key">
          <span class="config">{{ describeKey(c.key) }}</span>
          <span class="values">
            <span class="old">{{ c.current ? formatEntry(c.current) : '–' }}</span>
            <span class="arrow">→</span>
            <strong>{{ formatEntry(c.guest) }}</strong>
          </span>
        </li>
      </ul>
      <p class="legend">Links: aktueller Stand im Konto · rechts: Gast-Highscore</p>

      <div class="actions">
        <button type="button" class="secondary" :disabled="busy" @click="auth.declineGuestScores()">
          Nicht übernehmen
        </button>
        <button type="button" class="primary" :disabled="busy" @click="accept">Übernehmen</button>
      </div>
      <p class="note">Deine Gastdaten bleiben auf diesem Gerät in jedem Fall unverändert.</p>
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
  z-index: 40;
  padding: 1rem;
}

.card {
  background: #fff;
  border-radius: 12px;
  padding: 1.5rem;
  width: 100%;
  max-width: 440px;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  box-shadow: 0 10px 40px rgba(0, 0, 0, 0.2);
}

h2 {
  margin: 0;
  font-size: 1.15rem;
}

.text {
  margin: 0;
  color: #444;
}

.rows {
  list-style: none;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  min-height: 0;
  border: 1px solid #e0e0e6;
  border-radius: 8px;
}

.rows li {
  display: flex;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.5rem 0.75rem;
  border-bottom: 1px solid #eee;
  font-size: 0.9rem;
}

.rows li:last-child {
  border-bottom: none;
}

.values {
  display: flex;
  gap: 0.4rem;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.old {
  color: #888;
}

.arrow {
  color: #aaa;
}

.legend,
.note {
  margin: 0;
  font-size: 0.8rem;
  color: #888;
}

.actions {
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
  margin-top: 0.25rem;
}

.primary,
.secondary {
  padding: 0.6rem 1rem;
  border-radius: 8px;
  cursor: pointer;
  border: 1px solid #1a1a1a;
}

.primary {
  background: #1a1a1a;
  color: #fff;
  font-weight: 600;
}

.secondary {
  background: #f4f4f7;
  border-color: #d0d0d8;
}

button:disabled {
  opacity: 0.6;
  cursor: default;
}
</style>
