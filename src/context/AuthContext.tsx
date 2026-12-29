import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { auth, getFriendlyFirestoreMessage } from '../lib/firebase';
import {
  checkIsAdmin,
  ensureUserProfile,
  getUserProfile,
} from '../features/account/profileRepository';
import {
  claimPendingRoleInviteIfAny,
  isPrimaryOwnerUser,
} from '../features/admin/roleManagementRepository';
import {
  logout as authLogout,
  refreshCurrentUser,
} from '../features/auth/authService';
import { UserProfile } from '../types/account';

interface AuthContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  profileLoading: boolean;
  profileError: string | null;
  isGuest: boolean;
  isVerified: boolean;
  isAdmin: boolean;
  isOwnerAdmin: boolean;
  refreshProfile: () => Promise<void>;
  refreshAuthAndProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const loadProfileForUser = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setProfile(null);
      setIsAdmin(false);
      setProfileError(null);
      setProfileLoading(false);
      return;
    }

    setProfileLoading(true);
    setProfileError(null);
    try {
      let loadedProfile = await ensureUserProfile(firebaseUser);
      if (!firebaseUser.isAnonymous && firebaseUser.emailVerified && loadedProfile) {
        const inviteResult = await claimPendingRoleInviteIfAny(firebaseUser);
        if (inviteResult.claimed && inviteResult.role === 'admin') {
          const refreshed = await getUserProfile(firebaseUser.uid).catch(() => null);
          if (refreshed) loadedProfile = refreshed;
        }
      }
      const adminFlag = await checkIsAdmin(firebaseUser);
      setProfile(loadedProfile);
      setIsAdmin(adminFlag);
    } catch (error) {
      setProfileError(getFriendlyFirestoreMessage(error));
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      void loadProfileForUser(firebaseUser);
    });
    return unsubscribe;
  }, [loadProfileForUser]);

  const refreshProfile = useCallback(async () => {
    await loadProfileForUser(auth.currentUser);
  }, [loadProfileForUser]);

  const refreshAuthAndProfile = useCallback(async () => {
    const updated = await refreshCurrentUser();
    setUser(updated);
    await loadProfileForUser(updated);
  }, [loadProfileForUser]);

  const signOut = useCallback(async () => {
    await authLogout();
    setProfile(null);
    setIsAdmin(false);
    setProfileError(null);
  }, []);

  const isGuest = Boolean(user?.isAnonymous);
  const isVerified = Boolean(user && !user.isAnonymous && user.emailVerified);
  const isOwnerAdmin = isPrimaryOwnerUser(user);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        user,
        profile,
        profileLoading,
        profileError,
        isGuest,
        isVerified,
        isAdmin,
        isOwnerAdmin,
        refreshProfile,
        refreshAuthAndProfile,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
