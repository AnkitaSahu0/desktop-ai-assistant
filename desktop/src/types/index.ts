export type ConnectionState = 'connected' | 'connecting' | 'disconnected' | 'reconnecting';

export interface User {
  id: string;
  email: string;
  username: string;
  is_active: boolean;
  created_at: string;
}

export interface Message {
  id: string;
  conversation_id: string;
  sender: 'user' | 'assistant' | 'system';
  content: string;
  status: 'sent' | 'streaming' | 'completed' | 'error' | 'cancelled';
  client_msg_id?: string;
  tokens_used?: number;
  provider?: string;
  model?: string;
  created_at: string;
}

export interface Conversation {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
  last_message?: string | null;
  message_count?: number;
}

export interface LLMProviderInfo {
  id: string;
  name: string;
  models: string[];
  requires_api_key: boolean;
  configured?: boolean;
  base_url?: string;
}

export interface AppSettings {
  serverUrl: string;
  provider: string;
  model: string;
  apiKey: string;
  systemPrompt: string;
  temperature: number;
}

export interface WSOutgoingPayload {
  type: 'chat' | 'abort' | 'ping' | 'sync_request';
  conversation_id?: string;
  content?: string;
  client_msg_id?: string;
  provider?: string;
  model?: string;
  system_prompt?: string;
  temperature?: number;
  api_key_override?: string;
}

export interface WSIncomingPayload {
  event:
    | 'connection_ack'
    | 'pong'
    | 'chat_start'
    | 'chat_chunk'
    | 'chat_complete'
    | 'chat_aborted'
    | 'chat_error'
    | 'rate_limited'
    | 'sync_event';
  data: any;
  event_type?: string;
  origin_client_id?: string;
  timestamp?: string;
}
