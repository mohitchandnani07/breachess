import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import type { User } from '../types';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  googleOAuthEnabled: boolean;
  smtpEnabled: boolean;
  refreshUser: () => Promise<void>;
  setUser: (user: User | null) => void;
  login: (email: string, password: string) => Promise<User>;
  register: (name: string, email: string, password: string) => Promise<{ user: User; devNote?: string; emailVerificationSent?: boolean }>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [googleOAuthEnabled, setGoogleOAuthEnabled] = useState(false);
  const [smtpEnabled, setSmtpEnabled] = useState(false);

  const refreshUser = useCallback(async () => {
    try {
      const res = await apiRequest<{ success: boolean; user: User }>('/auth/me');
      setUser(res.user);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [cfg, me] = await Promise.allSettled([
          apiRequest<{ googleOAuthEnabled: boolean; smtpEnabled: boolean }>('/auth/config'),
          apiRequest<{ user: User }>('/auth/me'),
        ]);
        if (!active) return;
        if (cfg.status === 'fulfilled') {
          setGoogleOAuthEnabled(cfg.value.googleOAuthEnabled);
          setSmtpEnabled(cfg.value.smtpEnabled);
        }
        if (me.status === 'fulfilled') {
          setUser(me.value.user);
        } else {
          setUser(null);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = async (email: string, password: string) => {
    const res = await apiRequest<{ success: boolean; user: User }>('/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    setUser(res.user);
    return res.user;
  };

  const register = async (name: string, email: string, password: string) => {
    const res = await apiRequest<{
      success: boolean;
      user: User;
      devNote?: string;
      emailVerificationSent?: boolean;
    }>('/auth/register', {
      method: 'POST',
      body: { name, email, password },
    });
    setUser(res.user);
    return res;
  };

  const logout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, googleOAuthEnabled, smtpEnabled, refreshUser, setUser, login, register, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
