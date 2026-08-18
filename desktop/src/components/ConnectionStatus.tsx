import React from 'react';
import { ConnectionState } from '../types';
import { Wifi, WifiOff, RefreshCw } from 'lucide-react';

interface ConnectionStatusProps {
  status: ConnectionState;
  reconnectAttempt: number;
  onReconnect: () => void;
}

export const ConnectionStatus: React.FC<ConnectionStatusProps> = ({
  status,
  reconnectAttempt,
  onReconnect,
}) => {
  if (status === 'connected') {
    return (
      <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-emerald-950/60 border border-emerald-500/30 text-emerald-400 text-xs font-medium shadow-sm transition-all duration-300">
        <span className="relative flex h-2 w-2">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
        </span>
        <Wifi className="w-3.5 h-3.5" />
        <span>Connected</span>
      </div>
    );
  }

  if (status === 'reconnecting' || status === 'connecting') {
    return (
      <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-amber-950/60 border border-amber-500/30 text-amber-300 text-xs font-medium shadow-sm animate-pulse">
        <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-400" />
        <span>
          {status === 'reconnecting'
            ? `Reconnecting (${reconnectAttempt})...`
            : 'Connecting...'}
        </span>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-rose-950/60 border border-rose-500/30 text-rose-300 text-xs font-medium shadow-sm">
      <span className="relative flex h-2 w-2">
        <span className="relative inline-flex rounded-full h-2 w-2 bg-rose-500"></span>
      </span>
      <WifiOff className="w-3.5 h-3.5 text-rose-400" />
      <span>Offline</span>
      <button
        onClick={onReconnect}
        className="ml-1 px-1.5 py-0.5 rounded bg-rose-900/60 hover:bg-rose-800/80 text-[10px] text-rose-200 uppercase tracking-wider font-semibold transition-colors"
      >
        Retry
      </button>
    </div>
  );
};
