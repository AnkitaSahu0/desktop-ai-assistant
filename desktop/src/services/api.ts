import { Conversation, LLMProviderInfo, Message, User } from '../types';
import { localAuth } from './localAuth';

const DEFAULT_BASE_URL = 'http://localhost:8000';

export function getBaseUrl(): string {
  const saved = localStorage.getItem('desktop_ai_server_url');
  return saved || DEFAULT_BASE_URL;
}

export function setBaseUrl(url: string): void {
  localStorage.setItem('desktop_ai_server_url', url.replace(/\/$/, ''));
}

export interface AuthTokens {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user: User;
}

class ApiService {
  private isRefreshing = false;
  private refreshSubscribers: ((token: string) => void)[] = [];

  private getAccessToken(): string | null {
    return localStorage.getItem('access_token');
  }

  private getRefreshToken(): string | null {
    return localStorage.getItem('refresh_token');
  }

  public setTokens(tokens: { access_token: string; refresh_token: string }): void {
    localStorage.setItem('access_token', tokens.access_token);
    localStorage.setItem('refresh_token', tokens.refresh_token);
  }

  public clearTokens(): void {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('current_user');
  }

  private onRefreshed(token: string) {
    this.refreshSubscribers.forEach((cb) => cb(token));
    this.refreshSubscribers = [];
  }

  private addRefreshSubscriber(cb: (token: string) => void) {
    this.refreshSubscribers.push(cb);
  }

  public async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${getBaseUrl()}${endpoint}`;
    const token = this.getAccessToken();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    // Abort controller with 3.5s timeout for snappy UI
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3500);

    try {
      const response = await fetch(url, { ...options, headers, signal: controller.signal });
      clearTimeout(timeoutId);

      // Handle 401 Silent Token Refresh
      if (response.status === 401 && !endpoint.includes('/auth/login') && !endpoint.includes('/auth/refresh')) {
        const refreshToken = this.getRefreshToken();
        if (!refreshToken) {
          this.clearTokens();
          throw new Error('Session expired. Please log in again.');
        }

        if (!this.isRefreshing) {
          this.isRefreshing = true;
          try {
            const newTokens = await this.refreshToken(refreshToken);
            this.setTokens(newTokens);
            this.isRefreshing = false;
            this.onRefreshed(newTokens.access_token);
          } catch (refreshErr) {
            this.isRefreshing = false;
            this.clearTokens();
            throw new Error('Session expired. Please log in again.');
          }
        }

        return new Promise<T>((resolve, reject) => {
          this.addRefreshSubscriber(async (newToken) => {
            try {
              headers['Authorization'] = `Bearer ${newToken}`;
              const retryRes = await fetch(url, { ...options, headers });
              if (!retryRes.ok) {
                const errJson = await retryRes.json().catch(() => ({}));
                return reject(new Error(errJson.detail || 'Request failed'));
              }
              if (retryRes.status === 204) {
                return resolve(null as any);
              }
              const json = await retryRes.json();
              resolve(json);
            } catch (e) {
              reject(e);
            }
          });
        });
      }

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.detail || `Request failed with status ${response.status}`);
      }

      if (response.status === 204) {
        return null as any;
      }

      return response.json();
    } catch (err: any) {
      clearTimeout(timeoutId);
      throw err;
    }
  }

  // --- Auth Endpoints (with fallback to local persistent user DB) ---
  public async register(payload: { email: string; username: string; password: string }): Promise<AuthTokens> {
    try {
      return await this.request<AuthTokens>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err: any) {
      const isNetworkIssue =
        !err.message ||
        err.message.includes('Failed to fetch') ||
        err.message.includes('NetworkError') ||
        err.message.includes('aborted') ||
        err.name === 'AbortError';

      if (isNetworkIssue) {
        // Use client-side persistent account registration
        return localAuth.register(payload.email, payload.username, payload.password);
      }
      throw err;
    }
  }

  public async login(payload: { username_or_email: string; password: string }): Promise<AuthTokens> {
    try {
      return await this.request<AuthTokens>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err: any) {
      const isNetworkIssue =
        !err.message ||
        err.message.includes('Failed to fetch') ||
        err.message.includes('NetworkError') ||
        err.message.includes('aborted') ||
        err.name === 'AbortError';

      if (isNetworkIssue) {
        // Use client-side persistent account authentication
        return localAuth.login(payload.username_or_email, payload.password);
      }
      throw err;
    }
  }

  public async refreshToken(refreshToken: string): Promise<AuthTokens> {
    return this.request<AuthTokens>('/api/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
  }

  public async getMe(): Promise<User> {
    try {
      return await this.request<User>('/api/auth/me');
    } catch (err) {
      const saved = localStorage.getItem('current_user');
      if (saved) {
        return JSON.parse(saved);
      }
      throw err;
    }
  }

  // --- Conversation Endpoints ---
  public async listConversations(): Promise<Conversation[]> {
    return this.request<Conversation[]>('/api/conversations');
  }

  public async createConversation(title?: string): Promise<Conversation> {
    return this.request<Conversation>('/api/conversations', {
      method: 'POST',
      body: JSON.stringify({ title: title || 'New Conversation' }),
    });
  }

  public async getConversation(id: string): Promise<Conversation & { messages: Message[] }> {
    return this.request<Conversation & { messages: Message[] }>(`/api/conversations/${id}`);
  }

  public async updateConversationTitle(id: string, title: string): Promise<Conversation> {
    return this.request<Conversation>(`/api/conversations/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ title }),
    });
  }

  public async deleteConversation(id: string): Promise<void> {
    return this.request<void>(`/api/conversations/${id}`, {
      method: 'DELETE',
    });
  }

  // --- Providers Endpoint ---
  public async getProviders(): Promise<{ default: string; providers: LLMProviderInfo[] }> {
    try {
      return await this.request<{ default: string; providers: LLMProviderInfo[] }>('/api/providers');
    } catch {
      return {
        default: 'mock',
        providers: [
          {
            id: 'mock',
            name: 'Offline AI Assistant (Ready)',
            models: ['mock-assistant-v1'],
            requires_api_key: false,
            configured: true,
          },
          {
            id: 'openai',
            name: 'OpenAI (GPT-4o, GPT-3.5)',
            models: ['gpt-4o', 'gpt-4o-mini', 'gpt-3.5-turbo'],
            requires_api_key: true,
          },
          {
            id: 'gemini',
            name: 'Google Gemini',
            models: ['gemini-1.5-flash', 'gemini-1.5-pro'],
            requires_api_key: true,
          },
        ],
      };
    }
  }
}

export const api = new ApiService();
