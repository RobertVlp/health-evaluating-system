import { useCallback, useMemo, useState } from 'react';
import { ConnectionBar } from './components/ConnectionBar';
import { Dashboard } from './components/Dashboard';
import { HistoryModal } from './components/HistoryModal';
import { RunDetail } from './components/RunDetail';
import { StatusPill } from './components/StatusPill';
import { ThemeToggle } from './components/ThemeToggle';
import { useMqttStream } from './hooks/useMqttStream';
import { useRunHistory } from './hooks/useRunHistory';
import { useTheme } from './hooks/useTheme';
import { loadSettings, saveSettings } from './lib/history';
import { formatSampleCount, formatSavedRunCount } from './lib/format';
import type { ConnectionSettings, Run } from './types';

export default function App() {
  const [settings, setSettings] = useState<ConnectionSettings>(() => loadSettings());
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const { runs, addRun, removeRun, clear } = useRunHistory();
  const { theme, toggleTheme } = useTheme();

  const handleRunFinalized = useCallback(
    (run: Run) => {
      addRun(run);
    },
    [addRun],
  );

  const {
    connect,
    disconnect,
    connectionStatus,
    streamStatus,
    samples,
    latest,
    totalSamplesReceived,
    errorMessage,
  } = useMqttStream({ onRunFinalized: handleRunFinalized });

  const handleConnect = useCallback(
    (next: ConnectionSettings) => {
      setSettings(next);
      saveSettings(next);
      connect(next);
    },
    [connect],
  );

  const handleDelete = useCallback(
    (id: string) => {
      removeRun(id);
      setSelectedRunId((current) => (current === id ? null : current));
    },
    [removeRun],
  );

  const handleClear = useCallback(() => {
    clear();
    setSelectedRunId(null);
  }, [clear]);

  const handleSelectRun = useCallback((id: string) => {
    setSelectedRunId(id);
    setHistoryOpen(false);
  }, []);

  const selectedRun = useMemo(
    () => runs.find((run) => run.id === selectedRunId) ?? null,
    [runs, selectedRunId],
  );

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="app-title">
          <h1>Monitorizare parametrii medicali</h1>
          <p>Colectează date în timp real de la ESP32</p>
          <span className="app-counter" aria-live="polite">
            {formatSampleCount(totalSamplesReceived)} · {formatSavedRunCount(runs.length)}
          </span>
        </div>
        <div className="app-toolbar">
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setHistoryOpen(true)}
          >
            Afișează istoricul
            {runs.length > 0 ? <span className="badge">{runs.length}</span> : null}
          </button>
          <StatusPill connection={connectionStatus} stream={streamStatus} />
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </div>
      </header>

      <ConnectionBar
        initialSettings={settings}
        status={connectionStatus}
        errorMessage={errorMessage}
        onConnect={handleConnect}
        onDisconnect={disconnect}
      />

      <main className="app-main">
        {selectedRun ? (
          <RunDetail run={selectedRun} onClose={() => setSelectedRunId(null)} />
        ) : (
          <Dashboard samples={samples} latest={latest} streamStatus={streamStatus} />
        )}
      </main>

      <HistoryModal
        open={historyOpen}
        runs={runs}
        selectedRunId={selectedRunId}
        onSelect={handleSelectRun}
        onDelete={handleDelete}
        onClear={handleClear}
        onClose={() => setHistoryOpen(false)}
      />

      <footer className="app-footer">
        <span>
          Abonat la <code>{settings.topic}</code> pe <code>{settings.brokerUrl}</code>
        </span>
        <span>&copy; ESR - Sistem de monitorizare a parametrilor medicali</span>
      </footer>
    </div>
  );
}
