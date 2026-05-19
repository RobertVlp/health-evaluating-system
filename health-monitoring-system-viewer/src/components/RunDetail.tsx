import { useMemo } from 'react';
import {
  formatClock,
  formatDuration,
  formatNumber,
  formatSampleCount,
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
    <section className="run-detail" aria-label="Detalii sesiune">
      <header className="run-detail-header">
        <div>
          <h2>Sesiune din {formatTimestamp(summary.startedAt)}</h2>
          <p>
            {formatClock(summary.startedAt)} → {formatClock(summary.endedAt)} ·{' '}
            {formatDuration(summary.durationMs)} · {formatSampleCount(summary.sampleCount)}
          </p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Închide
        </button>
      </header>

      <dl className="run-detail-stats">
        <div>
          <dt>Puls mediu</dt>
          <dd>{formatNumber(summary.averages.heartRate, 0)} bpm</dd>
        </div>
        <div>
          <dt>SpO₂ medie</dt>
          <dd>{formatNumber(summary.averages.spo2, 0)} %</dd>
        </div>
        <div>
          <dt>Temperatură ambientală medie</dt>
          <dd>{formatNumber(summary.averages.outsideTemp, 1)} °C</dd>
        </div>
        <div>
          <dt>Temperatură obiect medie</dt>
          <dd>{formatNumber(summary.averages.objectTemp, 1)} °C</dd>
        </div>
      </dl>

      <div className="chart-grid">
        <MetricChart
          title="Puls (bpm)"
          samples={run.samples}
          series={[
            { key: 'heartRate', label: 'Puls', color: COLORS.heart, unit: 'bpm', digits: 0 },
          ]}
        />
        <MetricChart
          title="SpO₂ (%)"
          samples={run.samples}
          yDomain={[80, 100]}
          series={[{ key: 'spo2', label: 'SpO₂', color: COLORS.spo2, unit: '%', digits: 0 }]}
        />
        <MetricChart
          title="Temperaturi (°C)"
          samples={run.samples}
          series={[
            { key: 'outsideTemp', label: 'Ambientală', color: COLORS.outsideTemp, unit: '°C', digits: 1 },
            { key: 'objectTemp', label: 'Obiect', color: COLORS.objectTemp, unit: '°C', digits: 1 },
          ]}
        />
      </div>
    </section>
  );
}
