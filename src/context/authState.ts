import { createContext, useContext } from 'react';
import type { AuthUser } from '../services/authService';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  pendingGeneratedPassword: string | null;
  login: (email: string, password: string) => Promise<AuthUser>;
  loginWithGoogleCode: (code: string) => Promise<AuthUser>;
  register: (input: { email: string; password: string; name: string }) => Promise<AuthUser>;
  completeProfile: (input: { name: string; birthDate: string; newPassword?: string }) => Promise<AuthUser>;
  clearPendingPassword: () => void;
  logout: () => void;
  refreshUser: () => Promise<AuthUser | null>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return ctx;
}
