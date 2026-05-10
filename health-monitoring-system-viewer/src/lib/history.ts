import type { ConnectionSettings, Run } from '../types';

const HISTORY_KEY = 'hms.history.v1';
const SETTINGS_KEY = 'hms.settings.v1';
const MAX_RUNS = 50;

export const DEFAULT_SETTINGS: ConnectionSettings = {
  brokerUrl: 'ws://192.168.0.142:9001/mqtt',
  topic: 'health/sensors',
};

export function loadSettings(): ConnectionSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      return DEFAULT_SETTINGS;
    }
    const parsed = JSON.parse(raw) as Partial<ConnectionSettings>;
    return {
      brokerUrl: parsed.brokerUrl ?? DEFAULT_SETTINGS.brokerUrl,
      topic: parsed.topic ?? DEFAULT_SETTINGS.topic,
      username: parsed.username ?? '',
      password: parsed.password ?? '',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: ConnectionSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage may be unavailable */
  }
}

export function loadRuns(): Run[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as Run[];
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter((run) => run && Array.isArray(run.samples));
  } catch {
    return [];
  }
}

export function saveRuns(runs: Run[]): void {
  try {
    const trimmed = runs.slice(0, MAX_RUNS);
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    /* storage may be full or unavailable */
  }
}

export function generateRunId(startedAt: number): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `run-${startedAt}-${random}`;
}
