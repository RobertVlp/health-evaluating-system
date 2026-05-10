import type { Run, RunSummary, SensorSample } from '../types';

function average(values: number[]): number {
  if (values.length === 0) {
    return Number.NaN;
  }
  let total = 0;
  for (const value of values) {
    total += value;
  }
  return total / values.length;
}

export function summarizeRun(run: Run): RunSummary {
  const heartRates = run.samples.map((s) => s.heartRate);
  const spo2s = run.samples.map((s) => s.spo2);
  const outsideTemps = run.samples.map((s) => s.outsideTemp);
  const objectTemps = run.samples.map((s) => s.objectTemp);

  return {
    id: run.id,
    startedAt: run.startedAt,
    endedAt: run.endedAt,
    durationMs: Math.max(0, run.endedAt - run.startedAt),
    sampleCount: run.samples.length,
    averages: {
      heartRate: average(heartRates),
      spo2: average(spo2s),
      outsideTemp: average(outsideTemps),
      objectTemp: average(objectTemps),
    },
  };
}

export function minMax(
  samples: SensorSample[],
  pick: (s: SensorSample) => number,
): { min: number; max: number } {
  if (samples.length === 0) {
    return { min: Number.NaN, max: Number.NaN };
  }
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const sample of samples) {
    const value = pick(sample);
    if (value < min) min = value;
    if (value > max) max = value;
  }
  return { min, max };
}
