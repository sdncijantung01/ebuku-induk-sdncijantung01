import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  api,
  registerActivityHandler,
  registerUnauthorizedHandler,
  setCsrfToken,
} from '@/lib/api';
import { SessionPayload, User } from '@/types';
import { useToast } from './ToastContext';

interface AuthContextValue {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  idleSecondsLeft: number;
  idleTimeoutSeconds: number;
  login: (username: string, password: string) => Promise<void>;
  logout: (silent?: boolean) => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { toast } = useToast();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [idleTimeoutSeconds, setIdleTimeoutSeconds] = useState(900);
  const [idleSecondsLeft, setIdleSecondsLeft] = useState(900);

  const lastActivityRef = useRef<number>(Date.now());
  const timeoutRef = useRef<number>(900);
  const userRef = useRef<User | null>(null);
  userRef.current = user;

  const resetActivity = useCallback(() => {
    lastActivityRef.current = Date.now();
    setIdleSecondsLeft(timeoutRef.current);
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const data = await api.get<SessionPayload>('/auth/session', { skipAuthRedirect: true });
      if (data.csrf_token) setCsrfToken(data.csrf_token);
      const timeout = data.idle_timeout_seconds || 900;
      timeoutRef.current = timeout;
      setIdleTimeoutSeconds(timeout);

      if (data.authenticated && data.user) {
        setUser(data.user);
        const rem = data.remaining_seconds > 0 ? data.remaining_seconds : timeout;
        lastActivityRef.current = Date.now() - (timeout - rem) * 1000;
        setIdleSecondsLeft(rem);
      } else {
        setUser(null);
        if (data.expired) {
          toast.warning('Sesi Anda berakhir karena tidak ada aktivitas selama 15 menit.');
        }
      }
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  const logout = useCallback(
    async (silent = false) => {
      try {
        const res = await api.post<{ csrf_token?: string }>(
          '/auth/logout',
          {},
          { skipAuthRedirect: true }
        );
        if (res?.csrf_token) setCsrfToken(res.csrf_token);
      } catch {
        // abaikan error logout jika sesi sudah kedaluwarsa
      } finally {
        setUser(null);
        if (!silent) {
          toast.info('Anda telah keluar dari sistem.');
        }
      }
    },
    [toast]
  );

  const login = useCallback(
    async (username: string, password: string) => {
      const data = await api.post<{
        user: User;
        csrf_token: string;
        idle_timeout_seconds: number;
      }>('/auth/login', { username, password }, { skipAuthRedirect: true });

      if (data.csrf_token) setCsrfToken(data.csrf_token);
      const timeout = data.idle_timeout_seconds || 900;
      timeoutRef.current = timeout;
      setIdleTimeoutSeconds(timeout);
      setUser(data.user);
      lastActivityRef.current = Date.now();
      setIdleSecondsLeft(timeout);
      toast.success(`Selamat datang, ${data.user.nama_lengkap}`);
    },
    [toast]
  );

  // Inisialisasi sesi saat aplikasi dimuat
  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  // Daftarkan handler 401 dan aktivitas API
  useEffect(() => {
    registerUnauthorizedHandler((msg) => {
      if (userRef.current) {
        setUser(null);
        toast.warning(msg);
      }
    });
    registerActivityHandler(() => {
      if (userRef.current) {
        resetActivity();
      }
    });
  }, [resetActivity, toast]);

  // Pantau aktivitas browser & jalankan countdown 1 detik
  useEffect(() => {
    if (!user) return;

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    let throttleTimer: number | null = null;

    const handleUserActivity = () => {
      if (throttleTimer !== null) return;
      throttleTimer = window.setTimeout(() => {
        throttleTimer = null;
        resetActivity();
      }, 1000);
    };

    events.forEach((ev) => window.addEventListener(ev, handleUserActivity, { passive: true }));

    const interval = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - lastActivityRef.current) / 1000);
      const remaining = Math.max(0, timeoutRef.current - elapsed);
      setIdleSecondsLeft(remaining);

      if (remaining === 0) {
        window.clearInterval(interval);
        logout(true);
        toast.warning('Sesi berakhir otomatis karena tidak ada aktivitas selama 15 menit.');
      }
    }, 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, handleUserActivity));
      if (throttleTimer !== null) window.clearTimeout(throttleTimer);
      window.clearInterval(interval);
    };
  }, [user, resetActivity, logout, toast]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: user !== null,
        isLoading,
        idleSecondsLeft,
        idleTimeoutSeconds,
        login,
        logout,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
