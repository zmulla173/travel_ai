import React, { useEffect, useRef, useState } from 'react';
import { Bell, Check, CheckCheck, Compass, Info, Loader2, ShieldAlert, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { EASE_LUXURY } from '../motion/MotionPrimitives';
import { useAuth } from '../../context/AuthContext';
import {
  deleteUserNotification,
  extractMillis,
  markAllNotificationsRead,
  markOneNotificationRead,
  subscribeNotifications,
} from '../../features/account/notificationsRepository';
import { getFriendlyFirestoreMessage } from '../../lib/firebase';
import { NotificationType, UserNotification } from '../../types/account';

interface NotificationBellProps {
  onOpenAccount: () => void;
}

function typeBadge(type: NotificationType): { label: string; icon: React.ReactNode; classes: string } {
  switch (type) {
    case 'advisory':
      return {
        label: 'Advisory',
        icon: <ShieldAlert className="w-3 h-3" />,
        classes: 'bg-amber-900/10 dark:bg-amber-300/10 text-amber-900 dark:text-amber-200 border-amber-800/30',
      };
    case 'trip':
      return {
        label: 'Trip',
        icon: <Compass className="w-3 h-3" />,
        classes: 'bg-[#C5A46D]/20 text-[#8A6D3B] dark:text-[#D6AD65] border-[#C5A46D]/40',
      };
    default:
      return {
        label: 'Info',
        icon: <Info className="w-3 h-3" />,
        classes: 'bg-[#D8C5A5]/30 dark:bg-[#11100E]/86 text-[#292722]/80 dark:text-[#F6F0E5]/80 border-[#D8C5A5] dark:border-[#D6AD65]/22',
      };
  }
}

function formatNotifDate(ts: unknown): string {
  const ms = extractMillis(ts);
  if (!ms) return 'Just now';
  try {
    return new Date(ms).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
    });
  } catch {
    return '';
  }
}

export function NotificationBell({ onOpenAccount }: NotificationBellProps) {
  const { authReady, user, profile, isVerified } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<UserNotification[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busyAll, setBusyAll] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);

  const uid = authReady && user && isVerified && profile ? user.uid : null;

  useEffect(() => {
    if (!uid) {
      setItems([]);
      setError(null);
      setOpen(false);
      return;
    }
    setLoading(true);
    setError(null);
    const unsub = subscribeNotifications(
      uid,
      (list) => {
        setItems(list);
        setLoading(false);
      },
      (err) => {
        setError(getFriendlyFirestoreMessage(err));
        setLoading(false);
      },
    );
    return () => unsub();
  }, [uid]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClick);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClick);
    };
  }, [open]);

  if (!uid) {
    return null;
  }

  const unreadIds = items.filter((n) => !n.read).map((n) => n.id);
  const unreadCount = unreadIds.length;

  const handleMarkRead = async (notificationId: string) => {
    setError(null);
    try {
      await markOneNotificationRead(uid, notificationId);
    } catch (err) {
      setError(getFriendlyFirestoreMessage(err));
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadIds.length === 0) return;
    setBusyAll(true);
    setError(null);
    try {
      await markAllNotificationsRead(uid, unreadIds);
    } catch (err) {
      setError(getFriendlyFirestoreMessage(err));
    } finally {
      setBusyAll(false);
    }
  };

  const handleDelete = async (notificationId: string) => {
    setError(null);
    try {
      await deleteUserNotification(uid, notificationId);
    } catch (err) {
      setError(getFriendlyFirestoreMessage(err));
    }
  };

  return (
    <div className="relative" ref={panelRef}>
      <motion.button
        type="button"
        whileTap={{ scale: 0.92 }}
        whileHover={{ rotate: [0, -8, 8, 0] }}
        transition={{ duration: 0.35 }}
        onClick={() => setOpen((prev) => !prev)}
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
        aria-expanded={open}
        className="relative p-2.5 rounded-full border border-[#D8C5A5] dark:border-[#24221D] hover:bg-[#D8C5A5]/20 dark:hover:bg-[#1D1A15] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C5A46D]"
      >
        <Bell className="w-4 h-4 text-[#292722] dark:text-[#F3EFE8]" />
        <AnimatePresence>
          {unreadCount > 0 && (
            <motion.span
              key={unreadCount}
              initial={{ scale: 0.5, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 450, damping: 22 }}
              className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#C5A46D] text-[#171612] text-[10px] font-bold flex items-center justify-center shadow-sm tabular-nums"
            >
              {unreadCount > 9 ? '9+' : unreadCount}
            </motion.span>
          )}
        </AnimatePresence>
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="In-app notifications"
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97 }}
            transition={{ duration: 0.18, ease: EASE_LUXURY }}
            className="fixed sm:absolute left-4 right-4 sm:left-auto sm:right-0 top-20 sm:top-full sm:mt-3 sm:w-96 bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl shadow-2xl z-50 overflow-hidden origin-top-right"
          >
          <div className="px-4 py-3 border-b border-[#D8C5A5]/60 dark:border-[#D6AD65]/22 flex items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-lg font-bold">Notifications</h2>
              <p className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
                {unreadCount > 0 ? `${unreadCount} unread alert${unreadCount === 1 ? '' : 's'}` : 'All caught up'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  disabled={busyAll}
                  onClick={() => void handleMarkAllRead()}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[#F6F0E5] dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D] disabled:opacity-60"
                >
                  {busyAll ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCheck className="w-3 h-3" />}
                  <span>Mark all read</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="p-1.5 rounded-lg text-[#292722]/60 dark:text-[#F6F0E5]/60 hover:text-[#292722] dark:hover:text-[#F3EFE8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#D8C5A5]/50 dark:divide-[#3A352C]">
            {error && (
              <div role="alert" className="p-4 text-xs text-red-800 dark:text-red-300">
                {error}
              </div>
            )}

            {loading ? (
              <div className="p-6 flex items-center justify-center gap-2 text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading alerts...</span>
              </div>
            ) : items.length === 0 ? (
              <div className="p-6 text-center space-y-1">
                <p className="text-sm font-medium">No notifications yet</p>
                <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
                  Travel reminders and editorial advisories sent to your account appear here.
                </p>
              </div>
            ) : (
              items.map((notif) => {
                const badge = typeBadge(notif.type);
                return (
                  <div
                    key={notif.id}
                    className={`p-4 space-y-2 ${
                      notif.read ? 'opacity-75' : 'bg-[#F6F0E5]/45 dark:bg-[#161411]/65'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${badge.classes}`}
                        >
                          {badge.icon}
                          <span>{badge.label}</span>
                        </span>
                        <span className="text-[11px] text-[#292722]/55 dark:text-[#F6F0E5]/55">
                          {formatNotifDate(notif.createdAt)}
                        </span>
                        {!notif.read && (
                          <span
                            aria-label="Unread"
                            className="w-2 h-2 rounded-full bg-[#C5A46D] inline-block"
                          />
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {!notif.read && (
                          <button
                            type="button"
                            onClick={() => void handleMarkRead(notif.id)}
                            aria-label={`Mark ${notif.title} as read`}
                            className="p-1.5 rounded-lg text-[#292722]/70 dark:text-[#F6F0E5]/70 hover:text-[#292722] dark:hover:text-[#F6D18A]"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDelete(notif.id)}
                          aria-label={`Delete ${notif.title}`}
                          className="p-1.5 rounded-lg text-[#292722]/55 dark:text-[#F6F0E5]/55 hover:text-red-700 dark:hover:text-red-300"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-semibold">{notif.title}</div>
                      <p className="text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75 mt-0.5 leading-relaxed">
                        {notif.message}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-[#D8C5A5]/60 dark:border-[#D6AD65]/22 bg-[#F6F0E5]/50 dark:bg-[#11100E]/72 flex items-center justify-between">
            <span className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
              In-app alerts only
            </span>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenAccount();
              }}
              className="text-xs font-semibold text-[#8A6D3B] dark:text-[#D6AD65] hover:underline"
            >
              Manage in Account
            </button>
          </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
