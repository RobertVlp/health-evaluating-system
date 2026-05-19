import { formatDuration, formatTimestamp } from './format';
import { minMax, summarizeRun } from './stats';
import type { Run, SensorSample } from '../types';

type CompactSample = {
  t: string;
  hr: number;
  spo2: number;
  ambientC: number;
  objectC: number;
};

function compactSample(sample: SensorSample, runStartedAt: number): CompactSample {
  return {
    t: `${Math.round((sample.receivedAt - runStartedAt) / 1000)}s`,
    hr: sample.heartRate,
    spo2: sample.spo2,
    ambientC: sample.outsideTemp,
    objectC: sample.objectTemp,
  };
}

export function buildRunPayload(run: Run) {
  const summary = summarizeRun(run);
  const heartRate = minMax(run.samples, (sample) => sample.heartRate);
  const spo2 = minMax(run.samples, (sample) => sample.spo2);
  const outsideTemp = minMax(run.samples, (sample) => sample.outsideTemp);
  const objectTemp = minMax(run.samples, (sample) => sample.objectTemp);

  return {
    id: run.id,
    startedAt: formatTimestamp(run.startedAt),
    endedAt: formatTimestamp(run.endedAt),
    duration: formatDuration(summary.durationMs),
    sampleCount: summary.sampleCount,
    averages: summary.averages,
    ranges: {
      heartRateBpm: heartRate,
      spo2Percent: spo2,
      ambientTemperatureC: outsideTemp,
      objectTemperatureC: objectTemp,
    },
    samples: run.samples.map((sample) => compactSample(sample, run.startedAt)),
  };
}

export function buildFeedbackPayload(runs: Run[]) {
  return {
    generatedAt: formatTimestamp(Date.now()),
    sessionCount: runs.length,
    sessions: runs.map(buildRunPayload),
  };
}

export async function requestHealthFeedback(runs: Run[]): Promise<string> {
  if (runs.length === 0) {
    throw new Error('Nu există sesiuni salvate disponibile pentru analiză.');
  }

  const response = await fetch('/api/health-feedback', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(buildFeedbackPayload(runs)),
  });

  const json = (await response.json().catch(() => null)) as
    | { content?: string; error?: string }
    | null;

  if (!response.ok) {
    throw new Error(json?.error ?? `Cererea către Foundry a eșuat (${response.status})`);
  }

  const content = json?.content;
  if (!content) {
    throw new Error('Foundry a returnat un răspuns gol.');
  }

  return content;
}
