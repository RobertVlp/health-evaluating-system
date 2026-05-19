import type { ReactNode } from 'react';
import { formatNumber } from '../lib/format';

type Props = {
  label: string;
  value: number;
  unit: string;
  digits?: number;
  accent: 'pink' | 'cyan' | 'amber' | 'violet';
  icon: ReactNode;
  trend?: { min: number; max: number; avg: number };
  isStale?: boolean;
};

export function MetricCard({
  label,
  value,
  unit,
  digits = 0,
  accent,
  icon,
  trend,
  isStale,
}: Props) {
  return (
    <article className="metric-card" data-accent={accent} data-stale={isStale ? 'true' : 'false'}>
      <header className="metric-card-header">
        <span className="metric-card-icon" aria-hidden="true">
          {icon}
        </span>
        <h3>{label}</h3>
      </header>
      <p className="metric-card-value">
        <span className="metric-card-number">{formatNumber(value, digits)}</span>
        <span className="metric-card-unit">{unit}</span>
      </p>
      {trend ? (
        <dl className="metric-card-trend">
          <div>
            <dt>min</dt>
            <dd>{formatNumber(trend.min, digits)}</dd>
          </div>
          <div>
            <dt>medie</dt>
            <dd>{formatNumber(trend.avg, digits)}</dd>
          </div>
          <div>
            <dt>max</dt>
            <dd>{formatNumber(trend.max, digits)}</dd>
          </div>
        </dl>
      ) : null}
    </article>
  );
}
