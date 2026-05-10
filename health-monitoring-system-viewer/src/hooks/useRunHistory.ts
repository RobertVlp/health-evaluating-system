import { useCallback, useEffect, useState } from 'react';
import { loadRuns, saveRuns } from '../lib/history';
import type { Run } from '../types';

export type UseRunHistoryResult = {
  runs: Run[];
  addRun: (run: Run) => void;
  removeRun: (id: string) => void;
  clear: () => void;
};

function sortRuns(runs: Run[]): Run[] {
  return [...runs].sort((a, b) => b.startedAt - a.startedAt);
}

export function useRunHistory(): UseRunHistoryResult {
  const [runs, setRuns] = useState<Run[]>(() => sortRuns(loadRuns()));

  useEffect(() => {
    saveRuns(runs);
  }, [runs]);

  const addRun = useCallback((run: Run) => {
    setRuns((previous) => sortRuns([run, ...previous.filter((r) => r.id !== run.id)]));
  }, []);

  const removeRun = useCallback((id: string) => {
    setRuns((previous) => previous.filter((run) => run.id !== id));
  }, []);

  const clear = useCallback(() => {
    setRuns([]);
  }, []);

  return { runs, addRun, removeRun, clear };
}
