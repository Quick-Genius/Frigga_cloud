import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth as useClerkAuth, useUser as useClerkUser } from '@clerk/clerk-react';
import { api, setTokenGetter, TOKEN_STORAGE_KEY } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { isLoaded, isSignedIn, getToken, signOut } = useClerkAuth();
  const { user: clerkUser } = useClerkUser();

  const [user, setUser] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);

  useEffect(() => {
    setTokenGetter(() => getToken());
    return () => setTokenGetter(null);
  }, [getToken]);

  const refreshUser = useCallback(async () => {
    if (!isLoaded) {
      return null;
    }
    if (!isSignedIn) {
      setUser(null);
      setProfileLoading(false);
      return null;
    }

    setProfileLoading(true);
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.user);
      return res.data.user;
    } catch {
      const fallbackEmail = clerkUser?.primaryEmailAddress?.emailAddress || '';
      if (fallbackEmail) {
        const fallbackUser = { email: fallbackEmail, role: 'member' };
        setUser(fallbackUser);
        return fallbackUser;
      }
      setUser(null);
      return null;
    } finally {
      setProfileLoading(false);
    }
  }, [isLoaded, isSignedIn, clerkUser]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const logout = useCallback(async () => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setUser(null);
    await signOut();
  }, [signOut]);

  const updateProfile = useCallback(async (updates) => {
    const res = await api.patch('/auth/me', updates);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const effectiveUser =
    user ||
    (isSignedIn && clerkUser
      ? {
          email: clerkUser.primaryEmailAddress?.emailAddress || '',
          role: 'member',
        }
      : null);

  return (
    <AuthContext.Provider
      value={{
        user: effectiveUser,
        loading: !isLoaded || (isSignedIn && profileLoading && !effectiveUser),
        isAuthenticated: Boolean(isLoaded && isSignedIn),
        logout,
        refreshUser,
        updateProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
