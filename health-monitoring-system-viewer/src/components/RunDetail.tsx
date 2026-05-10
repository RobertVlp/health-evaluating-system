import { useMemo } from 'react';
import {
  formatClock,
  formatDuration,
  formatNumber,
  formatTimestamp,
} from '../lib/format';
import { summarizeRun } from '../lib/stats';
import type { Run } from '../types';
import { MetricChart } from './MetricChart';

type Props = {
  run: Run;
  onClose: () => void;
};

const COLORS = {
  heart: '#f43f5e',
  spo2: '#22d3ee',
  outsideTemp: '#f59e0b',
  objectTemp: '#a855f7',
};

export function RunDetail({ run, onClose }: Props) {
  const summary = useMemo(() => summarizeRun(run), [run]);

  return (
    <section className="run-detail" aria-label="Run detail">
      <header className="run-detail-header">
        <div>
          <h2>Run from {formatTimestamp(summary.startedAt)}</h2>
          <p>
            {formatClock(summary.startedAt)} → {formatClock(summary.endedAt)} ·{' '}
            {formatDuration(summary.durationMs)} · {summary.sampleCount} samples
          </p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Close
        </button>
      </header>

      <dl className="run-detail-stats">
        <div>
          <dt>Avg. heart rate</dt>
          <dd>{formatNumber(summary.averages.heartRate, 0)} bpm</dd>
        </div>
        <div>
          <dt>Avg. SpO₂</dt>
          <dd>{formatNumber(summary.averages.spo2, 0)} %</dd>
        </div>
        <div>
          <dt>Avg. ambient</dt>
          <dd>{formatNumber(summary.averages.outsideTemp, 1)} °C</dd>
        </div>
        <div>
          <dt>Avg. object</dt>
          <dd>{formatNumber(summary.averages.objectTemp, 1)} °C</dd>
        </div>
      </dl>

      <div className="chart-grid">
        <MetricChart
          title="Heart rate (bpm)"
          samples={run.samples}
          series={[
            { key: 'heartRate', label: 'Heart rate', color: COLORS.heart, unit: 'bpm', digits: 0 },
          ]}
        />
        <MetricChart
          title="SpO₂ (%)"
          samples={run.samples}
          yDomain={[80, 100]}
          series={[{ key: 'spo2', label: 'SpO₂', color: COLORS.spo2, unit: '%', digits: 0 }]}
        />
        <MetricChart
          title="Temperatures (°C)"
          samples={run.samples}
          series={[
            { key: 'outsideTemp', label: 'Ambient', color: COLORS.outsideTemp, unit: '°C', digits: 1 },
            { key: 'objectTemp', label: 'Object', color: COLORS.objectTemp, unit: '°C', digits: 1 },
          ]}
        />
      </div>
    </section>
  );
}
