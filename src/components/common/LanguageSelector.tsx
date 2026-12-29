import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useLanguage } from '../../context/LanguageContext';
import { LANGUAGE_OPTIONS, SupportedLanguage } from '../../types/account';
import { EASE_LUXURY } from '../motion/MotionPrimitives';

interface LanguageSelectorProps {
  compact?: boolean;
  align?: 'left' | 'right';
  placement?: 'top' | 'bottom';
}

export function LanguageSelector({
  compact = false,
  align = 'right',
  placement = 'bottom',
}: LanguageSelectorProps) {
  const { language, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeOption =
    LANGUAGE_OPTIONS.find((opt) => opt.code === language) || LANGUAGE_OPTIONS[0];

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node) &&
        window.innerWidth >= 640
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [open]);

  const handleSelect = (code: SupportedLanguage) => {
    setLanguage(code);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t.common.language}: ${activeOption.nativeLabel}`}
        className={`min-h-[40px] rounded-lg border border-[#18181B]/10 dark:border-[#D6AD65]/18 bg-[#FCFCFA] dark:bg-[#11100E]/86 hover:border-[#9A6D2E]/60 text-xs font-medium text-[#18181B] dark:text-[#F3EFE8] inline-flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9A6D2E] ${
          compact ? 'px-2.5 h-10' : 'px-3 h-10'
        }`}
      >
        <Globe className="w-3.5 h-3.5 text-[#9A6D2E] dark:text-[#D6AD65] shrink-0" />
        <span className="truncate max-w-[92px]">{activeOption.nativeLabel}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#71717A] shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* Desktop Dropdown */}
      <AnimatePresence>
        {open && (
          <motion.div
            role="listbox"
            aria-label={t.common.chooseLanguage}
            initial={{ opacity: 0, y: placement === 'top' ? -6 : 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: placement === 'top' ? -4 : 4, scale: 0.98 }}
            transition={{ duration: 0.16, ease: EASE_LUXURY }}
            className={`hidden sm:block absolute ${
              placement === 'top' ? 'bottom-full mb-2' : 'top-full mt-2'
            } w-56 rounded-2xl bg-white dark:bg-[#11100E]/86 border border-[#18181B]/10 dark:border-[#D6AD65]/18 shadow-xl py-1.5 z-50 ${
              align === 'right' ? 'right-0' : 'left-0'
            }`}
          >
            <div className="px-3.5 py-2 border-b border-[#18181B]/8 dark:border-[#D6AD65]/14">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9A6D2E] dark:text-[#D6AD65]">
                {t.common.chooseLanguage}
              </div>
            </div>
            <div className="py-1">
              {LANGUAGE_OPTIONS.map((opt) => {
                const selected = opt.code === language;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => handleSelect(opt.code)}
                    className={`w-full px-3.5 py-2.5 text-left text-xs flex items-center justify-between gap-2 transition-colors focus-visible:outline-none focus-visible:bg-[#F4F3EF] dark:focus-visible:bg-[#232329] ${
                      selected
                        ? 'bg-[#F4F3EF] dark:bg-[#161411] text-[#18181B] dark:text-[#F3EFE8] font-semibold'
                        : 'text-[#52525B] dark:text-[#A6A19A] hover:bg-[#F4F3EF]/70 dark:hover:bg-[#232329]/70 hover:text-[#18181B] dark:hover:text-[#F3EFE8]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-sm leading-none text-[#18181B] dark:text-[#F3EFE8]">
                        {opt.nativeLabel}
                      </span>
                      {opt.label !== opt.nativeLabel && (
                        <span className="text-[11px] text-[#71717A] truncate">
                          {opt.label}
                        </span>
                      )}
                    </span>
                    {selected && (
                      <Check className="w-3.5 h-3.5 text-[#9A6D2E] dark:text-[#D6AD65] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Mobile Bottom Sheet */}
      <AnimatePresence>
        {open && (
          <div className="sm:hidden fixed inset-0 z-50 flex items-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setOpen(false)}
              aria-hidden="true"
              className="fixed inset-0 bg-black/50 backdrop-blur-[2px]"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={t.common.chooseLanguage}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.24, ease: EASE_LUXURY }}
              className="relative z-10 w-full rounded-t-3xl bg-white dark:bg-[#11100E]/86 border-t border-[#18181B]/10 dark:border-[#D6AD65]/18 shadow-2xl pb-6 pt-2 px-4 max-h-[82vh] overflow-y-auto"
            >
              <div
                aria-hidden="true"
                className="w-10 h-1.5 rounded-full bg-[#18181B]/15 dark:bg-white/20 mx-auto my-2"
              />
              <div className="flex items-center justify-between gap-3 py-2 px-1 border-b border-[#18181B]/8 dark:border-[#D6AD65]/14">
                <div>
                  <h2 className="text-base font-semibold text-[#18181B] dark:text-[#F3EFE8]">
                    {t.common.chooseLanguage}
                  </h2>
                  <p className="text-[11px] text-[#71717A] mt-0.5">{t.common.languageSyncNote}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={t.common.close}
                  className="min-h-[44px] min-w-[44px] rounded-xl inline-flex items-center justify-center text-[#52525B] dark:text-[#A6A19A] hover:bg-[#F4F3EF] dark:hover:bg-[#1D1A15]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div role="listbox" aria-label={t.common.chooseLanguage} className="mt-2 space-y-1">
                {LANGUAGE_OPTIONS.map((opt) => {
                  const selected = opt.code === language;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => handleSelect(opt.code)}
                      className={`w-full min-h-[48px] px-4 py-3 rounded-2xl flex items-center justify-between gap-3 text-left transition-colors ${
                        selected
                          ? 'bg-[#F4F3EF] dark:bg-[#161411] border border-[#C5A46D]/60 text-[#18181B] dark:text-[#F3EFE8] font-semibold'
                          : 'border border-transparent text-[#52525B] dark:text-[#A6A19A] active:bg-[#F4F3EF]/80 dark:active:bg-[#232329]/80'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-base text-[#18181B] dark:text-[#F3EFE8]">
                          {opt.nativeLabel}
                        </span>
                        {opt.label !== opt.nativeLabel && (
                          <span className="text-xs text-[#71717A]">{opt.label}</span>
                        )}
                      </div>
                      {selected && (
                        <Check className="w-4 h-4 text-[#9A6D2E] dark:text-[#D6AD65] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
