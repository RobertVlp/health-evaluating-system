import { useId, useState } from 'react';
import { DEFAULT_SETTINGS } from '../lib/history';
import type { ConnectionSettings, ConnectionStatus } from '../types';

type Props = {
  initialSettings: ConnectionSettings;
  status: ConnectionStatus;
  errorMessage: string | null;
  onConnect: (settings: ConnectionSettings) => void;
  onDisconnect: () => void;
};

export function ConnectionBar({
  initialSettings,
  status,
  errorMessage,
  onConnect,
  onDisconnect,
}: Props) {
  const [settings, setSettings] = useState<ConnectionSettings>(initialSettings);
  const brokerInputId = useId();
  const topicInputId = useId();

  const isBusy = status === 'connecting' || status === 'reconnecting';
  const isConnected = status === 'connected' || isBusy;

  function update<K extends keyof ConnectionSettings>(key: K, value: ConnectionSettings[K]) {
    setSettings((previous) => ({ ...previous, [key]: value }));
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isConnected) {
      onDisconnect();
    } else {
      onConnect(settings);
    }
  }

  function handleReset() {
    setSettings(DEFAULT_SETTINGS);
  }

  return (
    <form className="connection-bar" onSubmit={handleSubmit}>
      <div className="connection-fields">
        <label className="field" htmlFor={brokerInputId}>
          <span>Broker MQTT</span>
          <input
            id={brokerInputId}
            type="text"
            value={settings.brokerUrl}
            placeholder="ws://host:9001/mqtt"
            disabled={isConnected}
            onChange={(event) => update('brokerUrl', event.target.value)}
            required
            spellCheck={false}
            autoComplete="off"
          />
        </label>
        <label className="field" htmlFor={topicInputId}>
          <span>Topic MQTT</span>
          <input
            id={topicInputId}
            type="text"
            value={settings.topic}
            placeholder="health/sensors"
            disabled={isConnected}
            onChange={(event) => update('topic', event.target.value)}
            required
            spellCheck={false}
            autoComplete="off"
          />
        </label>
      </div>

      <div className="connection-actions">
        <button
          type="button"
          className="link-button"
          onClick={handleReset}
          disabled={isConnected}
        >
          Resetează
        </button>
        <button type="submit" className={isConnected ? 'btn btn-danger' : 'btn btn-primary'}>
          {isConnected ? 'Deconectează' : 'Conectează'}
        </button>
      </div>

      {errorMessage ? (
        <p className="connection-error" role="alert">
          {errorMessage}
        </p>
      ) : null}
    </form>
  );
}
