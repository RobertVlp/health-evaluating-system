export type SensorPayload = {
  outside_temperature_c: number;
  object_temperature_c: number;
  timestamp_ms: number;
  spo2_percent: number;
  heart_rate_bpm: number;
};

export type SensorSample = {
  receivedAt: number;
  deviceTimestampMs: number;
  heartRate: number;
  spo2: number;
  outsideTemp: number;
  objectTemp: number;
};

export type ConnectionSettings = {
  brokerUrl: string;
  topic: string;
  username?: string;
  password?: string;
};

export type ConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export type StreamStatus = 'idle' | 'live' | 'stale' | 'stopped';

export type Run = {
  id: string;
  startedAt: number;
  endedAt: number;
  samples: SensorSample[];
};

export type RunSummary = {
  id: string;
  startedAt: number;
  endedAt: number;
  durationMs: number;
  sampleCount: number;
  averages: {
    heartRate: number;
    spo2: number;
    outsideTemp: number;
    objectTemp: number;
  };
};
