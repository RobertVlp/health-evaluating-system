import { useMemo } from 'react';
import type { SensorSample, StreamStatus } from '../types';
import { minMax } from '../lib/stats';
import { MetricCard } from './MetricCard';
import { MetricChart } from './MetricChart';

const COLORS = {
  heart: '#f43f5e',
  spo2: '#22d3ee',
  outsideTemp: '#f59e0b',
  objectTemp: '#a855f7',
};

const HeartIcon = (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
    <path d="M12 21s-7-4.35-9.5-9A5.5 5.5 0 0 1 12 6a5.5 5.5 0 0 1 9.5 6c-2.5 4.65-9.5 9-9.5 9Z" />
  </svg>
);

const Spo2Icon = (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M12 3s6 7 6 11a6 6 0 1 1-12 0c0-4 6-11 6-11Z" />
  </svg>
);

const ThermoIcon = (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M14 14.76V4a2 2 0 0 0-4 0v10.76a4 4 0 1 0 4 0Z" />
  </svg>
);

const ObjectTempIcon = (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
  </svg>
);

type Props = {
  samples: SensorSample[];
  latest: SensorSample | null;
  streamStatus: StreamStatus;
};

function average(samples: SensorSample[], pick: (s: SensorSample) => number): number {
  if (samples.length === 0) return Number.NaN;
  let total = 0;
  for (const sample of samples) total += pick(sample);
  return total / samples.length;
}

export function Dashboard({ samples, latest, streamStatus }: Props) {
  const isFrozen = streamStatus === 'stale' || streamStatus === 'stopped';
  const isIdle = streamStatus === 'idle';
  const emptyMessage = isIdle
    ? 'Waiting for the next acquisition…'
    : 'Waiting for samples…';

  const stats = useMemo(() => {
    const hr = minMax(samples, (s) => s.heartRate);
    const sp = minMax(samples, (s) => s.spo2);
    const ot = minMax(samples, (s) => s.outsideTemp);
    const obj = minMax(samples, (s) => s.objectTemp);
    return {
      heartRate: { ...hr, avg: average(samples, (s) => s.heartRate) },
      spo2: { ...sp, avg: average(samples, (s) => s.spo2) },
      outsideTemp: { ...ot, avg: average(samples, (s) => s.outsideTemp) },
      objectTemp: { ...obj, avg: average(samples, (s) => s.objectTemp) },
    };
  }, [samples]);

  return (
    <div className="dashboard">
      <div className="metric-grid">
        <MetricCard
          label="Heart rate"
          value={latest?.heartRate ?? Number.NaN}
          unit="bpm"
          digits={0}
          accent="pink"
          icon={HeartIcon}
          trend={samples.length > 0 ? stats.heartRate : undefined}
          isStale={isFrozen}
        />
        <MetricCard
          label="SpO₂"
          value={latest?.spo2 ?? Number.NaN}
          unit="%"
          digits={0}
          accent="cyan"
          icon={Spo2Icon}
          trend={samples.length > 0 ? stats.spo2 : undefined}
          isStale={isFrozen}
        />
        <MetricCard
          label="Ambient temp."
          value={latest?.outsideTemp ?? Number.NaN}
          unit="°C"
          digits={1}
          accent="amber"
          icon={ThermoIcon}
          trend={samples.length > 0 ? stats.outsideTemp : undefined}
          isStale={isFrozen}
        />
        <MetricCard
          label="Object temp."
          value={latest?.objectTemp ?? Number.NaN}
          unit="°C"
          digits={1}
          accent="violet"
          icon={ObjectTempIcon}
          trend={samples.length > 0 ? stats.objectTemp : undefined}
          isStale={isFrozen}
        />
      </div>

      <div className="chart-grid">
        <MetricChart
          title="Heart rate (bpm)"
          samples={samples}
          isStale={isFrozen}
          emptyMessage={emptyMessage}
          series={[
            { key: 'heartRate', label: 'Heart rate', color: COLORS.heart, unit: 'bpm', digits: 0 },
          ]}
        />
        <MetricChart
          title="SpO₂ (%)"
          samples={samples}
          isStale={isFrozen}
          yDomain={[80, 100]}
          emptyMessage={emptyMessage}
          series={[
            { key: 'spo2', label: 'SpO₂', color: COLORS.spo2, unit: '%', digits: 0 },
          ]}
        />
        <MetricChart
          title="Temperatures (°C)"
          samples={samples}
          isStale={isFrozen}
          emptyMessage={emptyMessage}
          series={[
            { key: 'outsideTemp', label: 'Ambient', color: COLORS.outsideTemp, unit: '°C', digits: 1 },
            { key: 'objectTemp', label: 'Object', color: COLORS.objectTemp, unit: '°C', digits: 1 },
          ]}
        />
      </div>
    </div>
  );
}
