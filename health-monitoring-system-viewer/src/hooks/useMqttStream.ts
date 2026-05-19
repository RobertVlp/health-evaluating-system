import { useCallback, useEffect, useRef, useState } from 'react';
import type { MqttClient } from 'mqtt';
import {
  createMqttConnection,
  disconnect,
  type LifecycleStatus,
  type MqttHandlers,
} from '../lib/mqttClient';
import { generateRunId } from '../lib/history';
import type {
  ConnectionSettings,
  ConnectionStatus,
  Run,
  SensorSample,
  StreamStatus,
} from '../types';

const STALE_TIMEOUT_MS = 5000;
const STALE_CHECK_INTERVAL_MS = 500;
const MAX_LIVE_SAMPLES = 240;

export type UseMqttStreamOptions = {
  onRunFinalized?: (run: Run) => void;
};

export type UseMqttStreamResult = {
  connect: (settings: ConnectionSettings) => void;
  disconnect: () => void;
  connectionStatus: ConnectionStatus;
  streamStatus: StreamStatus;
  samples: SensorSample[];
  latest: SensorSample | null;
  totalSamplesReceived: number;
  errorMessage: string | null;
  staleTimeoutMs: number;
};

export function useMqttStream({
  onRunFinalized,
}: UseMqttStreamOptions = {}): UseMqttStreamResult {
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>('disconnected');
  const [streamStatus, setStreamStatus] = useState<StreamStatus>('idle');
  const [samples, setSamples] = useState<SensorSample[]>([]);
  const [latest, setLatest] = useState<SensorSample | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [totalSamplesReceived, setTotalSamplesReceived] = useState(0);

  const clientRef = useRef<MqttClient | null>(null);
  const currentRunRef = useRef<Run | null>(null);
  const lastSampleAtRef = useRef<number | null>(null);
  const onRunFinalizedRef = useRef(onRunFinalized);

  useEffect(() => {
    onRunFinalizedRef.current = onRunFinalized;
  }, [onRunFinalized]);

  const finalizeRun = useCallback(() => {
    const run = currentRunRef.current;
    currentRunRef.current = null;
    if (!run || run.samples.length === 0) {
      return;
    }
    const finalized: Run = {
      ...run,
      endedAt: lastSampleAtRef.current ?? run.startedAt,
    };
    onRunFinalizedRef.current?.(finalized);
  }, []);

  const handleSample = useCallback((sample: SensorSample) => {
    const now = sample.receivedAt;
    lastSampleAtRef.current = now;

    let run = currentRunRef.current;
    if (!run) {
      // Defensive: data arrived without an explicit "started". Open a run on the fly.
      run = {
        id: generateRunId(now),
        startedAt: now,
        endedAt: now,
        samples: [],
      };
      currentRunRef.current = run;
      setSamples([]);
    }
    run.samples.push(sample);
    // eslint-disable-next-line react-hooks/immutability -- ref-owned run object is meant to be mutable
    run.endedAt = now;

    setSamples((previousSamples) => {
      const next = previousSamples.concat(sample);
      if (next.length > MAX_LIVE_SAMPLES) {
        return next.slice(next.length - MAX_LIVE_SAMPLES);
      }
      return next;
    });

    setLatest(sample);
    setTotalSamplesReceived((count) => count + 1);
    setStreamStatus('live');
  }, []);

  const handleLifecycle = useCallback(
    (status: LifecycleStatus) => {
      if (status === 'started') {
        finalizeRun();
        const now = Date.now();
        currentRunRef.current = {
          id: generateRunId(now),
          startedAt: now,
          endedAt: now,
          samples: [],
        };
        lastSampleAtRef.current = null;
        setSamples([]);
        setLatest(null);
        setStreamStatus('live');
      } else {
        finalizeRun();
        lastSampleAtRef.current = null;
        setStreamStatus('stopped');
      }
    },
    [finalizeRun],
  );

  const connect = useCallback(
    (settings: ConnectionSettings) => {
      if (clientRef.current) {
        return;
      }
      setErrorMessage(null);
      const handlers: MqttHandlers = {
        onStatus: (status) => setConnectionStatus(status),
        onSample: handleSample,
        onLifecycle: handleLifecycle,
        onError: (message) => setErrorMessage(message),
      };
      try {
        clientRef.current = createMqttConnection(settings, handlers);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Eroare de conexiune necunoscută';
        setErrorMessage(message);
        setConnectionStatus('error');
      }
    },
    [handleSample, handleLifecycle],
  );

  const disconnectClient = useCallback(() => {
    const client = clientRef.current;
    clientRef.current = null;
    if (client) {
      void disconnect(client);
    }
    finalizeRun();
    lastSampleAtRef.current = null;
    setConnectionStatus('disconnected');
    setStreamStatus('idle');
  }, [finalizeRun]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const last = lastSampleAtRef.current;
      if (last === null) {
        return;
      }
      const elapsed = Date.now() - last;
      if (elapsed > STALE_TIMEOUT_MS) {
        // Safety net: device went silent without sending a "stopped" marker.
        finalizeRun();
        lastSampleAtRef.current = null;
        setStreamStatus((current) => (current === 'stale' ? current : 'stale'));
      }
    }, STALE_CHECK_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [finalizeRun]);

  useEffect(() => {
    return () => {
      const client = clientRef.current;
      clientRef.current = null;
      if (client) {
        void disconnect(client);
      }
    };
  }, []);

  return {
    connect,
    disconnect: disconnectClient,
    connectionStatus,
    streamStatus,
    samples,
    latest,
    totalSamplesReceived,
    errorMessage,
    staleTimeoutMs: STALE_TIMEOUT_MS,
  };
}
