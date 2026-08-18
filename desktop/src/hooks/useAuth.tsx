import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User } from '../types';
import { api, AuthTokens } from '../services/api';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isDemoMode: boolean;
  login: (usernameOrEmail: string, password: string) => Promise<void>;
  register: (email: string, username: string, password: string) => Promise<void>;
  loginAsGuest: (username?: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);

  // Restore user session on startup
  useEffect(() => {
    const restoreSession = async () => {
      const savedUserStr = localStorage.getItem('current_user');
      const token = localStorage.getItem('access_token');

      if (savedUserStr) {
        try {
          const parsedUser = JSON.parse(savedUserStr);
          setUser(parsedUser);
          if (parsedUser.id.startsWith('demo-')) {
            setIsDemoMode(true);
          }
        } catch {
          // ignore parse error
        }
      }

      if (!token) {
        setIsLoading(false);
        return;
      }

      try {
        const currentUser = await api.getMe();
        setUser(currentUser);
        localStorage.setItem('current_user', JSON.stringify(currentUser));
      } catch (err) {
        console.warn('Session check failed, retaining local user if present:', err);
      } finally {
        setIsLoading(false);
      }
    };

    restoreSession();
  }, []);

  const handleAuthSuccess = (data: AuthTokens) => {
    api.setTokens(data);
    setUser(data.user);
    setIsDemoMode(false);
    localStorage.setItem('current_user', JSON.stringify(data.user));
  };

  const login = async (usernameOrEmail: string, password: string) => {
    try {
      const data = await api.login({ username_or_email: usernameOrEmail, password });
      handleAuthSuccess(data);
    } catch (err: any) {
      if (err.message && (err.message.includes('Failed to fetch') || err.message.includes('NetworkError') || err.message.includes('status 404'))) {
        throw new Error('Backend server is not reachable. You can use "Continue in Demo Mode" below to explore without running a backend.');
      }
      throw err;
    }
  };

  const register = async (email: string, username: string, password: string) => {
    try {
      const data = await api.register({ email, username, password });
      handleAuthSuccess(data);
    } catch (err: any) {
      if (err.message && (err.message.includes('Failed to fetch') || err.message.includes('NetworkError') || err.message.includes('status 404'))) {
        throw new Error('Backend server is not reachable. You can use "Continue in Demo Mode" below to explore without running a backend.');
      }
      throw err;
    }
  };

  const loginAsGuest = (guestName = 'demo_user') => {
    const mockUser: User = {
      id: `demo-${Date.now()}`,
      email: `${guestName.toLowerCase()}@assistant.ai`,
      username: guestName,
      is_active: true,
      created_at: new Date().toISOString(),
    };
    setUser(mockUser);
    setIsDemoMode(true);
    localStorage.setItem('current_user', JSON.stringify(mockUser));
    localStorage.setItem('access_token', 'demo-guest-token');
    localStorage.setItem('refresh_token', 'demo-guest-refresh');
  };

  const logout = () => {
    api.clearTokens();
    setUser(null);
    setIsDemoMode(false);
    localStorage.removeItem('current_user');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        isDemoMode,
        login,
        register,
        loginAsGuest,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
