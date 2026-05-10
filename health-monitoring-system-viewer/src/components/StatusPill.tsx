import type { ConnectionStatus, StreamStatus } from '../types';

type Props = {
  connection: ConnectionStatus;
  stream: StreamStatus;
};

const CONNECTION_LABEL: Record<ConnectionStatus, string> = {
  disconnected: 'Disconnected',
  connecting: 'Connecting…',
  connected: 'Connected',
  reconnecting: 'Reconnecting…',
  error: 'Error',
};

const STREAM_LABEL: Record<StreamStatus, string> = {
  idle: 'Waiting for data',
  live: 'Live',
  stale: 'Stream paused',
  stopped: 'Acquisition stopped',
};

export function StatusPill({ connection, stream }: Props) {
  const showStream = connection === 'connected';
  return (
    <div className="status-pill" data-connection={connection} data-stream={showStream ? stream : 'none'}>
      <span className="status-dot" aria-hidden="true" />
      <span className="status-text">
        {CONNECTION_LABEL[connection]}
        {showStream ? ` · ${STREAM_LABEL[stream]}` : ''}
      </span>
    </div>
  );
}
