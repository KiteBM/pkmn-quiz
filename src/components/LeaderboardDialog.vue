<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../stores/auth';
import { highscoreKey } from '../utils/highscore';
import type { Selection } from '../utils/generations';
import type { Mode } from '../types';

const props = defineProps<{
  initialSelection: Selection;
  initialMode: Mode;
  initialHardmode: boolean;
  initialFuzzy: boolean;
}>();
const emit = defineEmits<{ close: [] }>();
const auth = useAuthStore();

interface Row {
  rank: number;
  user_id: string;
  username: string;
  outcome: 'completed' | 'timedOut' | 'gaveUp' | 'finished';
  time_ms: number | null;
  solved_count: number;
  total: number;
}

const selection = ref<Selection>(props.initialSelection);
const mode = ref<Mode>(props.initialMode);
const hardmode = ref(props.initialHardmode);
const fuzzy = ref(props.initialFuzzy);

const rows = ref<Row[]>([]);
const loading = ref(false);
const error = ref<string | null>(null);

const selections: { sel: Selection; label: string }[] = [
  ...([1, 2, 3, 4, 5, 6, 7, 8, 9] as const).map((n) => ({ sel: n as Selection, label: `Gen ${n}` })),
  { sel: 'all', label: 'Alle' },
];
const modes: { value: Mode; label: string }[] = [
  { value: 'casual', label: 'Casual' },
  { value: 'timeTrial', label: 'Time Trial' },
  { value: 'training', label: 'Training' },
];

const isTraining = computed(() => mode.value === 'training');
const key = computed(() => highscoreKey(selection.value, mode.value, !isTraining.value && hardmode.value, fuzzy.value));

let requestId = 0;
async function load() {
  const current = ++requestId;
  loading.value = true;
  error.value = null;
  const { data, error: err } = await supabase
    .from('leaderboard')
    .select('rank,user_id,username,outcome,time_ms,solved_count,total')
    .eq('key', key.value)
    .order('rank', { ascending: true })
    .limit(50);
  if (current !== requestId) return;
  loading.value = false;
  if (err) {
    error.value = 'Die Bestenliste konnte nicht geladen werden.';
    rows.value = [];
  } else {
    rows.value = (data ?? []) as Row[];
  }
}

function formatResult(row: Row): string {
  if (row.outcome === 'completed') {
    if (row.time_ms === null) return 'Completed';
    const totalSeconds = Math.floor(row.time_ms / 1000);
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }
  return `${row.solved_count}/${row.total}`;
}

watch(key, load);
onMounted(load);
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="card">
      <div class="head">
        <h2>Bestenliste</h2>
        <button type="button" class="close" aria-label="Schließen" @click="emit('close')">✕</button>
      </div>

      <div class="filters">
        <select v-model="selection" aria-label="Generation">
          <option v-for="g in selections" :key="g.sel" :value="g.sel">{{ g.label }}</option>
        </select>
        <div class="segmented">
          <button
            v-for="m in modes"
            :key="m.value"
            type="button"
            class="segmented-button"
            :class="{ active: mode === m.value }"
            @click="mode = m.value"
          >{{ m.label }}</button>
        </div>
        <div class="toggles">
          <label v-if="!isTraining"><input v-model="hardmode" type="checkbox" /> Hardmode</label>
          <label><input v-model="fuzzy" type="checkbox" /> Tippfehler</label>
        </div>
      </div>

      <p v-if="loading" class="state">Lade…</p>
      <p v-else-if="error" class="state error">{{ error }}</p>
      <p v-else-if="rows.length === 0" class="state">Noch keine Einträge – sei der Erste!</p>
      <ol v-else class="rows">
        <li v-for="row in rows" :key="row.user_id" :class="{ me: row.user_id === auth.user?.id }">
          <span class="rank">{{ row.rank }}</span>
          <span class="name">{{ row.username }}</span>
          <span class="result">{{ formatResult(row) }}</span>
        </li>
      </ol>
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
  max-width: 460px;
  max-height: 90vh;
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

.filters {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  align-items: center;
}

.filters select {
  padding: 0.4rem 0.8rem;
  border-radius: 8px;
  border: 1px solid #d0d0d8;
  background: #fff;
}

.segmented {
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
  justify-content: center;
}

.segmented-button {
  padding: 0.35rem 0.8rem;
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

.toggles {
  display: flex;
  gap: 1.25rem;
  font-size: 0.85rem;
  color: #666;
}

.toggles label {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  cursor: pointer;
}

.state {
  margin: 0;
  text-align: center;
  color: #888;
  padding: 1rem 0;
}

.state.error {
  color: #b3261e;
}

.rows {
  list-style: none;
  margin: 0;
  padding: 0;
  overflow-y: auto;
  min-height: 0;
}

.rows li {
  display: grid;
  grid-template-columns: 2.5rem 1fr auto;
  gap: 0.5rem;
  padding: 0.5rem 0.5rem;
  border-bottom: 1px solid #eee;
  align-items: center;
}

.rows li.me {
  background: #e8f5e9;
  font-weight: 600;
  border-radius: 6px;
}

.rank {
  color: #888;
  font-variant-numeric: tabular-nums;
}

.name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.result {
  font-variant-numeric: tabular-nums;
}
</style>
