<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useQuizStore } from '../stores/quiz';
import type { Selection } from '../utils/generations';
import type { Mode, DisplayMode, LayoutDirection } from '../types';
import { highscoreKey, getHighscore } from '../utils/highscore';
import { loadSettings, saveSettings } from '../utils/settings';
import IconButton from './IconButton.vue';
import AuthDialog from './AuthDialog.vue';
import LeaderboardDialog from './LeaderboardDialog.vue';
import AccountDialog from './AccountDialog.vue';
import { useAuthStore } from '../stores/auth';

const store = useQuizStore();
const auth = useAuthStore();
const showAuth = ref(false);
const showLeaderboard = ref(false);
const showAccount = ref(false);

const saved = loadSettings();
const mode = ref<Mode>(saved.mode);
const hardmode = ref(saved.hardmode);
const displayMode = ref<DisplayMode>(saved.displayMode);
const layoutDirection = ref<LayoutDirection>(saved.layoutDirection);
const soundEnabled = ref(saved.soundEnabled);
const hintsEnabled = ref(saved.hintsEnabled);
const fuzzyEnabled = ref(saved.fuzzyEnabled);

watch([mode, hardmode, displayMode, layoutDirection, soundEnabled, hintsEnabled, fuzzyEnabled], () => {
  saveSettings({
    mode: mode.value,
    hardmode: hardmode.value,
    displayMode: displayMode.value,
    layoutDirection: layoutDirection.value,
    soundEnabled: soundEnabled.value,
    hintsEnabled: hintsEnabled.value,
    fuzzyEnabled: fuzzyEnabled.value,
  });
});

const modes: { value: Mode; label: string }[] = [
  { value: 'casual', label: 'Casual' },
  { value: 'timeTrial', label: 'Time Trial' },
  { value: 'training', label: 'Training' },
];

const isTraining = computed(() => mode.value === 'training');
const effectiveHardmode = computed(() => !isTraining.value && hardmode.value);
const effectiveSound = computed(() => !isTraining.value && soundEnabled.value);
const effectiveHints = computed(() => !isTraining.value && hintsEnabled.value);
const effectiveDisplayMode = computed<DisplayMode>(() => (isTraining.value ? 'both' : displayMode.value));

const displayModes: { value: DisplayMode; label: string }[] = [
  { value: 'both', label: 'Bild + Name' },
  { value: 'name', label: 'Nur Name' },
  { value: 'image', label: 'Nur Bild' },
];

const generations: { sel: Selection; label: string }[] = [
  { sel: 1, label: 'Gen 1' },
  { sel: 2, label: 'Gen 2' },
  { sel: 3, label: 'Gen 3' },
  { sel: 4, label: 'Gen 4' },
  { sel: 5, label: 'Gen 5' },
  { sel: 6, label: 'Gen 6' },
  { sel: 7, label: 'Gen 7' },
  { sel: 8, label: 'Gen 8' },
  { sel: 9, label: 'Gen 9' },
  { sel: 'all', label: 'Alle' },
];

function bestFor(sel: Selection) {
  return getHighscore(highscoreKey(sel, mode.value, effectiveHardmode.value, fuzzyEnabled.value));
}

function formatBest(sel: Selection): string | null {
  const best = bestFor(sel);
  if (!best) return null;
  if (best.outcome === 'completed' && best.timeMs === undefined) return 'Completed';
  if (best.outcome === 'completed' && best.timeMs !== undefined) {
    const totalSeconds = Math.floor(best.timeMs / 1000);
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `Beste Zeit: ${m}:${String(s).padStart(2, '0')}`;
  }
  return `Beste: ${best.solvedCount}/${best.total}`;
}

const selections = computed(() => generations);

function start(sel: Selection) {
  store.selectAndStart(
    sel,
    mode.value,
    effectiveHardmode.value,
    effectiveDisplayMode.value,
    layoutDirection.value,
    effectiveSound.value,
    effectiveHints.value,
    fuzzyEnabled.value
  );
}
</script>

<template>
  <div class="start">
    <div class="account-bar">
      <button type="button" class="bar-button" @click="showLeaderboard = true">🏆 Bestenliste</button>
      <template v-if="auth.isLoggedIn">
        <span class="user-name" :title="auth.syncFailed ? 'Synchronisierung fehlgeschlagen – Punkte sind nur lokal gespeichert' : ''">
          {{ auth.username }}<span v-if="auth.syncFailed" class="sync-warning"> ⚠</span>
        </span>
        <button type="button" class="bar-button" @click="showAccount = true">Konto</button>
        <button type="button" class="bar-button" @click="auth.signOut()">Abmelden</button>
      </template>
      <button v-else type="button" class="bar-button" @click="showAuth = true">Anmelden</button>
    </div>

    <h1>Pokémon Quiz</h1>

    <div class="generations">
      <button
        v-for="g in selections"
        :key="g.sel"
        type="button"
        class="gen-button"
        @click="start(g.sel)"
      >
        <span class="gen-label">{{ g.label }}</span>
        <span v-if="formatBest(g.sel)" class="gen-best">{{ formatBest(g.sel) }}</span>
      </button>
    </div>

    <div class="settings">
      <h2>Einstellungen</h2>

      <div class="segmented">
        <button
          v-for="m in modes"
          :key="m.value"
          type="button"
          class="segmented-button"
          :class="{ active: mode === m.value }"
          @click="mode = m.value"
        >
          {{ m.label }}
        </button>
      </div>

      <div class="options">
        <label v-if="!isTraining" class="checkbox-option">
          <input type="checkbox" v-model="hardmode" />
          <span class="switch" aria-hidden="true"></span>
          Hardmode
        </label>

        <label v-if="!isTraining" class="checkbox-option">
          <input type="checkbox" v-model="soundEnabled" />
          <span class="switch" aria-hidden="true"></span>
          Sound
        </label>

        <label v-if="!isTraining" class="checkbox-option">
          <input type="checkbox" v-model="hintsEnabled" />
          <span class="switch" aria-hidden="true"></span>
          Hints
        </label>

        <label class="checkbox-option">
          <input type="checkbox" v-model="fuzzyEnabled" />
          <span class="switch" aria-hidden="true"></span>
          Tippfehler
        </label>
      </div>

      <div v-if="!isTraining" class="segmented">
        <button
          v-for="dm in displayModes"
          :key="dm.value"
          type="button"
          class="segmented-button"
          :class="{ active: displayMode === dm.value }"
          @click="displayMode = dm.value"
        >
          {{ dm.label }}
        </button>
      </div>

      <div class="layout-toggle">
        <span>Reihenfolge:</span>
        <IconButton
          :label="layoutDirection === 'row' ? 'Links nach rechts (zu Oben nach unten wechseln)' : 'Oben nach unten (zu Links nach rechts wechseln)'"
          @click="layoutDirection = layoutDirection === 'row' ? 'column' : 'row'"
        >{{ layoutDirection === 'row' ? '→' : '↓' }}</IconButton>
      </div>
    </div>

    <AuthDialog v-if="showAuth" @close="showAuth = false" />
    <AccountDialog v-if="showAccount && auth.isLoggedIn" @close="showAccount = false" />
    <LeaderboardDialog
      v-if="showLeaderboard"
      :initial-selection="1"
      :initial-mode="mode"
      :initial-hardmode="effectiveHardmode"
      :initial-fuzzy="fuzzyEnabled"
      @close="showLeaderboard = false"
    />
  </div>
</template>

<style scoped>
.start {
  max-width: 640px;
  margin: 0 auto;
  padding: 2rem 1.5rem;
  display: flex;
  flex-direction: column;
  gap: 2rem;
}

h1 {
  text-align: center;
}

.account-bar {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
  margin-bottom: -1rem;
}

.bar-button {
  padding: 0.35rem 0.8rem;
  border-radius: 999px;
  border: 1px solid #d0d0d8;
  background: #fff;
  cursor: pointer;
  font-size: 0.85rem;
  color: #444;
}

.bar-button:hover {
  background: #eee;
}

.user-name {
  font-size: 0.85rem;
  font-weight: 600;
  color: #444;
}

.sync-warning {
  color: #c77700;
}

.settings {
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
  padding-top: 1.5rem;
  border-top: 1px solid #e0e0e6;
}

.settings h2 {
  margin: 0;
  text-align: center;
  font-size: 1rem;
  color: #666;
  font-weight: 600;
}

.options {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 2rem;
  flex-wrap: wrap;
}

.checkbox-option {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  cursor: pointer;
  user-select: none;
}

.checkbox-option input {
  position: absolute;
  opacity: 0;
  width: 1px;
  height: 1px;
  margin: 0;
}

.switch {
  position: relative;
  width: 40px;
  height: 24px;
  flex-shrink: 0;
  border-radius: 999px;
  background: #d0d0d8;
  transition: background 0.15s;
}

.switch::after {
  content: '';
  position: absolute;
  top: 2px;
  left: 2px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
  transition: transform 0.15s;
}

.checkbox-option input:checked + .switch {
  background: #3fa35c;
}

.checkbox-option input:checked + .switch::after {
  transform: translateX(16px);
}

.checkbox-option input:focus-visible + .switch {
  outline: 2px solid #1a1a1a;
  outline-offset: 2px;
}

.segmented {
  display: flex;
  justify-content: center;
  gap: 0.5rem;
}

.segmented-button {
  padding: 0.4rem 0.9rem;
  border-radius: 999px;
  border: 1px solid #d0d0d8;
  background: #fff;
  cursor: pointer;
  font-size: 0.85rem;
  color: #666;
}

.segmented-button.active {
  background: #1a1a1a;
  border-color: #1a1a1a;
  color: #fff;
  font-weight: 600;
}

.layout-toggle {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 0.5rem;
  color: #666;
  font-size: 0.85rem;
}

.generations {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 0.75rem;
}

.gen-button {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  padding: 1rem;
  border-radius: 10px;
  border: 1px solid #d0d0d8;
  background: #fff;
  cursor: pointer;
}

.gen-button:hover {
  background: #eee;
}

.gen-label {
  font-weight: 600;
}

.gen-best {
  font-size: 0.75rem;
  color: #888;
}
</style>
