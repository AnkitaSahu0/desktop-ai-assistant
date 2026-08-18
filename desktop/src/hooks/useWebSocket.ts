import { useEffect, useRef, useState, useCallback } from 'react';
import { ConnectionState, Message, WSIncomingPayload, WSOutgoingPayload } from '../types';
import { getBaseUrl } from '../services/api';

interface UseWebSocketProps {
  token: string | null;
  onMessageReceived?: (message: Message) => void;
  onStreamChunk?: (conversationId: string, chunk: string, accumulated: string) => void;
  onStreamComplete?: (conversationId: string, messageId: string, fullContent: string) => void;
  onStreamAborted?: (conversationId: string) => void;
  onRateLimited?: (message: string, retryAfter: number) => void;
  onError?: (errorText: string) => void;
  onSyncEvent?: (eventType: string, data: any) => void;
}

export const useWebSocket = ({
  token,
  onMessageReceived,
  onStreamChunk,
  onStreamComplete,
  onStreamAborted,
  onRateLimited,
  onError,
  onSyncEvent,
}: UseWebSocketProps) => {
  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [reconnectAttempt, setReconnectAttempt] = useState<number>(0);
  const [isStreaming, setIsStreaming] = useState<boolean>(false);

  const socketRef = useRef<WebSocket | null>(null);
  const outboxQueueRef = useRef<WSOutgoingPayload[]>([]);
  const pingIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isManuallyClosedRef = useRef<boolean>(false);
  const clientIdRef = useRef<string>(`electron-client-${Math.random().toString(36).substring(2, 9)}`);

  // Store callbacks in refs to prevent unnecessary reconnect render loops
  const callbacksRef = useRef({
    onMessageReceived,
    onStreamChunk,
    onStreamComplete,
    onStreamAborted,
    onRateLimited,
    onError,
    onSyncEvent,
  });

  useEffect(() => {
    callbacksRef.current = {
      onMessageReceived,
      onStreamChunk,
      onStreamComplete,
      onStreamAborted,
      onRateLimited,
      onError,
      onSyncEvent,
    };
  });

  // Compute WebSocket URL from base HTTP URL
  const getWsUrl = useCallback(() => {
    const httpUrl = getBaseUrl();
    const wsProtocol = httpUrl.startsWith('https') ? 'wss:' : 'ws:';
    const host = httpUrl.replace(/^https?:\/\//, '');
    return `${wsProtocol}//${host}/ws/chat?token=${token}&client_id=${clientIdRef.current}`;
  }, [token]);

  // Connect to WebSocket server
  const connect = useCallback(() => {
    if (!token) {
      setConnectionState('disconnected');
      return;
    }

    if (
      socketRef.current &&
      (socketRef.current.readyState === WebSocket.OPEN ||
        socketRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    isManuallyClosedRef.current = false;
    setConnectionState((prev) => (prev === 'disconnected' ? 'connecting' : 'reconnecting'));

    try {
      const url = getWsUrl();
      const ws = new WebSocket(url);
      socketRef.current = ws;

      ws.onopen = () => {
        console.log('[WebSocket] Connected successfully.');
        setConnectionState('connected');
        setReconnectAttempt(0);

        // Start ping heartbeat every 20s
        if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);

        // Flush queued offline messages
        if (outboxQueueRef.current.length > 0) {
          console.log(`[WebSocket] Flushing ${outboxQueueRef.current.length} queued messages.`);
          while (outboxQueueRef.current.length > 0) {
            const queued = outboxQueueRef.current.shift();
            if (queued) ws.send(JSON.stringify(queued));
          }
        }
      };

      ws.onmessage = (event) => {
        try {
          const payload: WSIncomingPayload = JSON.parse(event.data);

          switch (payload.event) {
            case 'connection_ack':
              console.log('[WebSocket] Connection ACK:', payload.data);
              break;

            case 'pong':
              // Heartbeat healthy
              break;

            case 'chat_start':
              setIsStreaming(true);
              break;

            case 'chat_chunk':
              callbacksRef.current.onStreamChunk?.(
                payload.data.conversation_id,
                payload.data.chunk,
                payload.data.accumulated
              );
              break;

            case 'chat_complete':
              setIsStreaming(false);
              callbacksRef.current.onStreamComplete?.(
                payload.data.conversation_id,
                payload.data.message_id,
                payload.data.content
              );
              break;

            case 'chat_aborted':
              setIsStreaming(false);
              callbacksRef.current.onStreamAborted?.(payload.data.conversation_id);
              break;

            case 'chat_error':
              setIsStreaming(false);
              callbacksRef.current.onError?.(
                payload.data.message || 'An error occurred during AI generation'
              );
              break;

            case 'rate_limited':
              setIsStreaming(false);
              callbacksRef.current.onRateLimited?.(
                payload.data.message,
                payload.data.retry_after
              );
              break;

            case 'sync_event':
              callbacksRef.current.onSyncEvent?.(payload.event_type || '', payload.data);
              break;

            default:
              break;
          }
        } catch (err) {
          console.error('[WebSocket] Failed to parse message:', err);
        }
      };

      ws.onerror = (err) => {
        console.warn('[WebSocket] Connection error:', err);
      };

      ws.onclose = (event) => {
        if (isManuallyClosedRef.current) return;
        console.log(`[WebSocket] Closed (code: ${event.code}). Scheduling reconnect...`);
        setConnectionState('reconnecting');
        setIsStreaming(false);
        if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);

        // Exponential backoff with jitter (1s, 2s, 4s, 8s up to 30s)
        setReconnectAttempt((prev) => {
          const nextAttempt = prev + 1;
          const delay = Math.min(1000 * Math.pow(1.8, Math.min(nextAttempt, 6)) + Math.random() * 500, 30000);
          if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, delay);
          return nextAttempt;
        });
      };
    } catch (err) {
      console.error('[WebSocket] Setup exception:', err);
      setConnectionState('disconnected');
    }
  }, [token, getWsUrl]);

  // Connect on token change
  useEffect(() => {
    if (token) {
      connect();
    } else {
      isManuallyClosedRef.current = true;
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
      setConnectionState('disconnected');
      setReconnectAttempt(0);
    }

    return () => {
      isManuallyClosedRef.current = true;
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
      if (socketRef.current) {
        socketRef.current.close();
        socketRef.current = null;
      }
    };
  }, [token, connect]);

  // Send message or queue if offline
  const sendMessage = useCallback((payload: WSOutgoingPayload): boolean => {
    const ws = socketRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    } else {
      console.log('[WebSocket] Offline. Queuing message in outbox.');
      outboxQueueRef.current.push(payload);
      return false;
    }
  }, []);

  // Abort / Stop Generation
  const stopGeneration = useCallback((conversationId?: string) => {
    const ws = socketRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'abort', conversation_id: conversationId }));
    }
    setIsStreaming(false);
  }, []);

  const reconnectNow = useCallback(() => {
    if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    connect();
  }, [connect]);

  return {
    connectionState,
    reconnectAttempt,
    isStreaming,
    sendMessage,
    stopGeneration,
    reconnectNow,
  };
};
