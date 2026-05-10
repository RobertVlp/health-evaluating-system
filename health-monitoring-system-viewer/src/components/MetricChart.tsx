import { useMemo } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatClock, formatNumber } from '../lib/format';
import type { SensorSample } from '../types';

export type ChartSeries = {
  key: 'heartRate' | 'spo2' | 'outsideTemp' | 'objectTemp';
  label: string;
  color: string;
  unit: string;
  digits?: number;
};

type Props = {
  title: string;
  samples: SensorSample[];
  series: ChartSeries[];
  yDomain?: [number | 'auto', number | 'auto'];
  height?: number;
  isStale?: boolean;
  emptyMessage?: string;
};

type ChartDatum = {
  receivedAt: number;
  heartRate: number;
  spo2: number;
  outsideTemp: number;
  objectTemp: number;
};

function toChartData(samples: SensorSample[]): ChartDatum[] {
  return samples.map((sample) => ({
    receivedAt: sample.receivedAt,
    heartRate: sample.heartRate,
    spo2: sample.spo2,
    outsideTemp: sample.outsideTemp,
    objectTemp: sample.objectTemp,
  }));
}

type TooltipPayloadEntry = { dataKey?: string | number; value?: number | string };

function ChartTooltip({
  active,
  payload,
  label,
  series,
}: {
  active?: boolean;
  payload?: ReadonlyArray<TooltipPayloadEntry>;
  label?: number | string;
  series: ChartSeries[];
}) {
  if (!active || !payload || payload.length === 0 || typeof label !== 'number') {
    return null;
  }
  return (
    <div className="chart-tooltip">
      <p className="chart-tooltip-time">{formatClock(label)}</p>
      <ul>
        {payload.map((entry) => {
          const datum = series.find((item) => item.key === entry.dataKey);
          const value = typeof entry.value === 'number' ? entry.value : Number(entry.value);
          if (!datum || !Number.isFinite(value)) return null;
          return (
            <li key={datum.key} style={{ color: datum.color }}>
              <span>{datum.label}</span>
              <span>
                {formatNumber(value, datum.digits ?? 1)} {datum.unit}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function MetricChart({
  title,
  samples,
  series,
  yDomain,
  height = 220,
  isStale,
  emptyMessage = 'Waiting for data…',
}: Props) {
  const data = useMemo(() => toChartData(samples), [samples]);
  const hasData = data.length > 0;

  return (
    <section className="chart-card" data-stale={isStale ? 'true' : 'false'}>
      <header className="chart-card-header">
        <h3>{title}</h3>
        <div className="chart-legend">
          {series.map((item) => (
            <span key={item.key} className="chart-legend-item">
              <span
                className="chart-legend-swatch"
                style={{ background: item.color }}
                aria-hidden="true"
              />
              {item.label}
            </span>
          ))}
        </div>
      </header>
      {hasData ? (
        <ResponsiveContainer width="100%" height={height}>
          <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
            <XAxis
              dataKey="receivedAt"
              type="number"
              domain={['dataMin', 'dataMax']}
              tickFormatter={(value: number) => formatClock(value)}
              stroke="var(--chart-axis)"
              fontSize={12}
              minTickGap={32}
            />
            <YAxis
              domain={yDomain ?? ['auto', 'auto']}
              stroke="var(--chart-axis)"
              fontSize={12}
              width={48}
            />
            <Tooltip
              cursor={{ stroke: 'var(--chart-cursor)', strokeDasharray: '3 3' }}
              content={
                ((props: unknown) => (
                  <ChartTooltip
                    {...(props as { active?: boolean; label?: number | string })}
                    payload={(props as { payload?: ReadonlyArray<TooltipPayloadEntry> }).payload}
                    series={series}
                  />
                )) as never
              }
            />
            {series.map((item) => (
              <Line
                key={item.key}
                type="monotone"
                dataKey={item.key}
                stroke={item.color}
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <div className="chart-empty" style={{ height }}>
          {emptyMessage}
        </div>
      )}
    </section>
  );
}
