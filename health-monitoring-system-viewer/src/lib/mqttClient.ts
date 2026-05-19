import mqtt, { type MqttClient } from 'mqtt';
import type { ConnectionSettings, SensorPayload, SensorSample } from '../types';

export type LifecycleStatus = 'started' | 'stopped';

export type MqttHandlers = {
  onStatus: (
    status: 'connecting' | 'connected' | 'reconnecting' | 'error' | 'disconnected',
  ) => void;
  onSample: (sample: SensorSample) => void;
  onLifecycle: (status: LifecycleStatus) => void;
  onError: (message: string) => void;
};

type ParsedMessage =
  | { kind: 'sample'; sample: SensorSample }
  | { kind: 'lifecycle'; status: LifecycleStatus }
  | null;

function parseMessage(message: Uint8Array): ParsedMessage {
  let text: string;
  try {
    text = new TextDecoder().decode(message);
  } catch {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object') {
    return null;
  }

  const obj = parsed as Record<string, unknown>;

  if (typeof obj.status === 'string') {
    if (obj.status === 'started' || obj.status === 'stopped') {
      return { kind: 'lifecycle', status: obj.status };
    }
    return null;
  }

  const payload = obj as Partial<SensorPayload>;
  const heartRate = Number(payload.heart_rate_bpm);
  const spo2 = Number(payload.spo2_percent);
  const outsideTemp = Number(payload.outside_temperature_c);
  const objectTemp = Number(payload.object_temperature_c);
  const deviceTs = Number(payload.timestamp_ms);

  if (
    !Number.isFinite(heartRate) ||
    !Number.isFinite(spo2) ||
    !Number.isFinite(outsideTemp) ||
    !Number.isFinite(objectTemp)
  ) {
    return null;
  }

  return {
    kind: 'sample',
    sample: {
      receivedAt: Date.now(),
      deviceTimestampMs: Number.isFinite(deviceTs) ? deviceTs : 0,
      heartRate,
      spo2,
      outsideTemp,
      objectTemp,
    },
  };
}

export function createMqttConnection(
  settings: ConnectionSettings,
  handlers: MqttHandlers,
): MqttClient {
  handlers.onStatus('connecting');

  const client = mqtt.connect(settings.brokerUrl, {
    username: settings.username || undefined,
    password: settings.password || undefined,
    reconnectPeriod: 3000,
    connectTimeout: 8000,
    clean: true,
  });

  client.on('connect', () => {
    handlers.onStatus('connected');
    client.subscribe(settings.topic, { qos: 0 }, (err) => {
      if (err) {
        handlers.onError(`Abonarea a eșuat: ${err.message}`);
      }
    });
  });

  client.on('reconnect', () => handlers.onStatus('reconnecting'));
  client.on('close', () => handlers.onStatus('disconnected'));
  client.on('offline', () => handlers.onStatus('reconnecting'));
  client.on('error', (err) => {
    handlers.onError(err.message);
    handlers.onStatus('error');
  });

  client.on('message', (topic, payload) => {
    if (topic !== settings.topic) {
      return;
    }
    const parsed = parseMessage(payload);
    if (!parsed) {
      return;
    }
    if (parsed.kind === 'sample') {
      handlers.onSample(parsed.sample);
    } else {
      handlers.onLifecycle(parsed.status);
    }
  });

  return client;
}

export async function disconnect(client: MqttClient): Promise<void> {
  await new Promise<void>((resolve) => {
    client.end(true, {}, () => resolve());
  });
}
