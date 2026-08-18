import { User } from '../types';
import { AuthTokens } from './api';

interface StoredUserAccount {
  id: string;
  email: string;
  username: string;
  passwordHash: string;
  is_active: boolean;
  created_at: string;
}

const USERS_STORAGE_KEY = 'desktop_ai_registered_users';

function getStoredUsers(): StoredUserAccount[] {
  try {
    const raw = localStorage.getItem(USERS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveStoredUsers(users: StoredUserAccount[]): void {
  localStorage.setItem(USERS_STORAGE_KEY, JSON.stringify(users));
}

// Simple hash simulation for client-side storage
function hashPassword(password: string): string {
  let hash = 0;
  for (let i = 0; i < password.length; i++) {
    const char = password.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0;
  }
  return `hash_${Math.abs(hash)}_${password.length}`;
}

export const localAuth = {
  register(email: string, username: string, password: string): AuthTokens {
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedUsername = username.trim();
    const users = getStoredUsers();

    // Check duplicate
    const existing = users.find(
      (u) =>
        u.email.toLowerCase() === trimmedEmail ||
        u.username.toLowerCase() === trimmedUsername.toLowerCase()
    );

    if (existing) {
      if (existing.email.toLowerCase() === trimmedEmail) {
        throw new Error('An account with this email address already exists.');
      } else {
        throw new Error('This username is already taken. Please choose another.');
      }
    }

    const newUser: StoredUserAccount = {
      id: `usr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      email: trimmedEmail,
      username: trimmedUsername,
      passwordHash: hashPassword(password),
      is_active: true,
      created_at: new Date().toISOString(),
    };

    users.push(newUser);
    saveStoredUsers(users);

    const userObj: User = {
      id: newUser.id,
      email: newUser.email,
      username: newUser.username,
      is_active: newUser.is_active,
      created_at: newUser.created_at,
    };

    return {
      access_token: `token_${newUser.id}_${Date.now()}`,
      refresh_token: `refresh_${newUser.id}_${Date.now()}`,
      expires_in: 3600,
      user: userObj,
    };
  },

  login(usernameOrEmail: string, password: string): AuthTokens {
    const query = usernameOrEmail.trim().toLowerCase();
    const users = getStoredUsers();

    // Support demo account auto-creation if requested
    if (query === 'demo_user' || query === 'demo@assistant.ai') {
      const demoAccount: User = {
        id: 'demo_user_id',
        email: 'demo@assistant.ai',
        username: 'demo_user',
        is_active: true,
        created_at: new Date().toISOString(),
      };
      return {
        access_token: `token_demo_${Date.now()}`,
        refresh_token: `refresh_demo_${Date.now()}`,
        expires_in: 3600,
        user: demoAccount,
      };
    }

    const found = users.find(
      (u) =>
        u.email.toLowerCase() === query ||
        u.username.toLowerCase() === query
    );

    if (!found) {
      throw new Error('User not found. Please register an account first or check your credentials.');
    }

    if (found.passwordHash !== hashPassword(password)) {
      throw new Error('Incorrect password. Please try again.');
    }

    const userObj: User = {
      id: found.id,
      email: found.email,
      username: found.username,
      is_active: found.is_active,
      created_at: found.created_at,
    };

    return {
      access_token: `token_${found.id}_${Date.now()}`,
      refresh_token: `refresh_${found.id}_${Date.now()}`,
      expires_in: 3600,
      user: userObj,
    };
  },
};
