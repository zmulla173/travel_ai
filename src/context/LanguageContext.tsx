import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { updateUserLanguage } from '../features/account/profileRepository';
import { UI_TRANSLATIONS, UIStrings } from '../i18n/translations';
import { LANGUAGE_OPTIONS, SupportedLanguage } from '../types/account';

const STORAGE_KEY = 'taverse_language_v1';
const SUPPORTED_SET = new Set<SupportedLanguage>(LANGUAGE_OPTIONS.map((opt) => opt.code));

function readStoredLanguage(): SupportedLanguage {
  if (typeof window === 'undefined') return 'en';
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) as SupportedLanguage | null;
    if (raw && SUPPORTED_SET.has(raw)) return raw;
  } catch {
    // Ignore storage read errors in restricted modes
  }
  return 'en';
}

interface LanguageContextValue {
  language: SupportedLanguage;
  setLanguage: (next: SupportedLanguage) => void;
  t: UIStrings;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const { user, profile, isVerified, isGuest } = useAuth();
  const canPersistToProfile = Boolean(user && isVerified && !isGuest && profile);

  const [language, setLanguageState] = useState<SupportedLanguage>(() => readStoredLanguage());

  // Sync from verified user profile once loaded (if local preference wasn't explicitly changed yet in this session)
  useEffect(() => {
    if (profile?.language && SUPPORTED_SET.has(profile.language)) {
      setLanguageState(profile.language);
      try {
        window.localStorage.setItem(STORAGE_KEY, profile.language);
      } catch {
        // Ignore storage write errors
      }
    }
  }, [profile?.language]);

  // Keep <html lang="..."> synced for proper Indic script rendering, font shaping, and accessibility
  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = language;
    }
  }, [language]);

  const setLanguage = useCallback(
    (next: SupportedLanguage) => {
      if (!SUPPORTED_SET.has(next)) return;
      setLanguageState(next);
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Ignore storage write errors
      }
      if (canPersistToProfile && user) {
        void updateUserLanguage(user.uid, next).catch(() => {
          // Silently fail if offline or quota limited; localStorage retains user choice
        });
      }
    },
    [canPersistToProfile, user],
  );

  return (
    <LanguageContext.Provider
      value={{
        language,
        setLanguage,
        t: UI_TRANSLATIONS[language] || UI_TRANSLATIONS.en,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
