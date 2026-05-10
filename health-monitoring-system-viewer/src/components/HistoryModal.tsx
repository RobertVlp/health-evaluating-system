import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { formatDuration, formatNumber, formatTimestamp } from '../lib/format';
import { requestHealthFeedback } from '../lib/foundry';
import { summarizeRun } from '../lib/stats';
import type { Run } from '../types';

type Props = {
  open: boolean;
  runs: Run[];
  selectedRunId: string | null;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
  onClose: () => void;
};

export function HistoryModal({
  open,
  runs,
  selectedRunId,
  onSelect,
  onDelete,
  onClear,
  onClose,
}: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const summaries = useMemo(() => runs.map((run) => summarizeRun(run)), [runs]);
  const [feedbackMarkdown, setFeedbackMarkdown] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [isFeedbackLoading, setIsFeedbackLoading] = useState(false);

  const handleRequestFeedback = useCallback(async () => {
    setFeedbackError(null);
    setIsFeedbackLoading(true);
    try {
      const response = await requestHealthFeedback(runs);
      setFeedbackMarkdown(response);
    } catch (error) {
      setFeedbackError(
        error instanceof Error ? error.message : 'Unable to generate health feedback.',
      );
    } finally {
      setIsFeedbackLoading(false);
    }
  }, [runs]);

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    dialogRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-modal-title"
        tabIndex={-1}
        ref={dialogRef}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="modal-header">
          <div>
            <h2 id="history-modal-title">Run history</h2>
            <p className="modal-subtitle">
              {runs.length} saved run{runs.length === 1 ? '' : 's'} · stored locally in this browser
            </p>
          </div>
          <div className="modal-header-actions">
            <button
              type="button"
              className="btn btn-foundry"
              onClick={handleRequestFeedback}
              disabled={runs.length === 0 || isFeedbackLoading}
            >
              <span className="foundry-logo" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="18" height="18">
                  <path
                    d="M12 2.75 20.01 7.38v9.24L12 21.25l-8.01-4.63V7.38L12 2.75Z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  />
                  <path
                    d="M12 7.25 16.1 9.62v4.76L12 16.75l-4.1-2.37V9.62L12 7.25Z"
                    fill="currentColor"
                    opacity="0.22"
                  />
                  <path
                    d="M12 7.25v9.5M7.9 9.62l8.2 4.76M16.1 9.62l-8.2 4.76"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              {isFeedbackLoading ? 'Reading sessions…' : 'Ask Foundry for Insights'}
            </button>
            <button
              type="button"
              className="link-button danger"
              onClick={onClear}
              disabled={runs.length === 0}
            >
              Clear all
            </button>
            <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>
              ×
            </button>
          </div>
        </header>

        <div className="modal-body">
          {runs.length === 0 ? (
            <p className="history-empty">
              No runs yet. Start recording your medical data by connecting to the MQTT stream.
            </p>
          ) : (
            <>
              <section className="ai-feedback-card" aria-live="polite">
                <div className="ai-feedback-header">
                  <span className="foundry-logo large" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="22" height="22">
                      <path
                        d="M12 2.75 20.01 7.38v9.24L12 21.25l-8.01-4.63V7.38L12 2.75Z"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                      />
                      <path
                        d="M12 7.25 16.1 9.62v4.76L12 16.75l-4.1-2.37V9.62L12 7.25Z"
                        fill="currentColor"
                        opacity="0.22"
                      />
                      <path
                        d="M12 7.25v9.5M7.9 9.62l8.2 4.76M16.1 9.62l-8.2 4.76"
                        stroke="currentColor"
                        strokeWidth="1.4"
                        strokeLinecap="round"
                      />
                    </svg>
                  </span>
                  <div>
                    <h3>AI health notes</h3>
                    <p>Uses all saved sessions in this browser.</p>
                  </div>
                </div>

                {isFeedbackLoading ? (
                  <p className="ai-feedback-muted">Analyzing recorded parameters…</p>
                ) : null}

                {feedbackError ? (
                  <p className="ai-feedback-error" role="alert">
                    {feedbackError}
                  </p>
                ) : null}

                {feedbackMarkdown ? (
                  <div className="markdown-response">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {feedbackMarkdown}
                    </ReactMarkdown>
                  </div>
                ) : (
                  <p className="ai-feedback-muted">
                    Select the button above to generate an easy-to-read explanation of
                    the recorded heart rate, SpO₂, and temperature trends.
                  </p>
                )}
              </section>

              <ul className="history-list">
                {summaries.map((summary) => {
                  const isActive = summary.id === selectedRunId;
                  return (
                    <li key={summary.id}>
                      <button
                        type="button"
                        className={`history-item${isActive ? ' active' : ''}`}
                        onClick={() => onSelect(summary.id)}
                      >
                        <div className="history-item-row">
                          <span className="history-item-time">
                            {formatTimestamp(summary.startedAt)}
                          </span>
                          <span className="history-item-duration">
                            {formatDuration(summary.durationMs)}
                          </span>
                        </div>
                        <div className="history-item-meta">
                          <span>{summary.sampleCount} samples</span>
                          <span>HR {formatNumber(summary.averages.heartRate, 0)} bpm</span>
                          <span>SpO₂ {formatNumber(summary.averages.spo2, 0)}%</span>
                          <span>Amb {formatNumber(summary.averages.outsideTemp, 1)}°C</span>
                        </div>
                      </button>
                      <button
                        type="button"
                        className="history-delete"
                        aria-label="Delete run"
                        onClick={() => onDelete(summary.id)}
                      >
                        ×
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
