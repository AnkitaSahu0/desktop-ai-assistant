import { Conversation, LLMProviderInfo, Message, User } from '../types';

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

    let response = await fetch(url, { ...options, headers });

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

      // Wait for refresh to complete then retry original request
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
  }

  // --- Auth Endpoints ---
  public async register(payload: { email: string; username: string; password: string }): Promise<AuthTokens> {
    return this.request<AuthTokens>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public async login(payload: { username_or_email: string; password: string }): Promise<AuthTokens> {
    return this.request<AuthTokens>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  public async refreshToken(refreshToken: string): Promise<AuthTokens> {
    return this.request<AuthTokens>('/api/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
  }

  public async getMe(): Promise<User> {
    return this.request<User>('/api/auth/me');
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
    return this.request<{ default: string; providers: LLMProviderInfo[] }>('/api/providers');
  }
}

export const api = new ApiService();
