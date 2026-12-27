import { create } from 'zustand';
import type { SystemSnapshot } from '../types/metrics';
import { useSettingsStore } from './settingsStore';

/** How many samples charts keep in memory (5 minutes at one a second). */
export const HISTORY_CAPACITY = 300;

interface MetricsState {
  latest: SystemSnapshot | null;
  cpuHistory: number[];
  ramHistory: number[];
  rxHistory: number[];
  txHistory: number[];
  diskReadHistory: number[];
  diskWriteHistory: number[];
  push: (snapshot: SystemSnapshot) => void;
}

function append(history: number[], value: number): number[] {
  const next = [...history, value];
  return next.length > HISTORY_CAPACITY ? next.slice(next.length - HISTORY_CAPACITY) : next;
}

export const useMetricsStore = create<MetricsState>((set) => ({
  latest: null,
  cpuHistory: [],
  ramHistory: [],
  rxHistory: [],
  txHistory: [],
  diskReadHistory: [],
  diskWriteHistory: [],
  push: (snapshot) =>
    set((state) => ({
      latest: snapshot,
      cpuHistory: append(state.cpuHistory, snapshot.cpu.usagePercent),
      ramHistory: append(state.ramHistory, snapshot.memory.usagePercent),
      rxHistory: append(state.rxHistory, snapshot.network.rxBytesPerSec),
      txHistory: append(state.txHistory, snapshot.network.txBytesPerSec),
      diskReadHistory: append(state.diskReadHistory, snapshot.disk?.readBytesPerSec ?? 0),
      diskWriteHistory: append(state.diskWriteHistory, snapshot.disk?.writeBytesPerSec ?? 0),
    })),
}));

/** Milliseconds between two samples, to say how much time a chart covers. */
export function useMetricsInterval(): number {
  return useSettingsStore((s) => s.settings?.metricsIntervalMs ?? 1000);
}
