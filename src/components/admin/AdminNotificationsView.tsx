import React, { useCallback, useEffect, useState } from 'react';
import { Bell, Loader2, Lock, Send, Sparkles, Trash2, Users } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  NOTIFICATION_LIMITS,
  broadcastNotificationAdmin,
  deleteUserNotification,
  extractMillis,
  listNotifications,
  listRegisteredUsersAdmin,
  sendNotificationAdmin,
} from '../../features/account/notificationsRepository';
import { getFriendlyFirestoreMessage } from '../../lib/firebase';
import { NotificationType, UserNotification, UserProfile } from '../../types/account';

const SAMPLE_TEMPLATES: Array<{
  label: string;
  type: NotificationType;
  title: string;
  message: string;
}> = [
  {
    label: 'Monsoon Advisory',
    type: 'advisory',
    title: 'Check Monsoon Road Advisories',
    message:
      'Travelling to mountain passes or coastal routes soon? Review live Open-Meteo forecasts in Planner and verify official local road updates before departing.',
  },
  {
    label: 'Safety Card Tip',
    type: 'info',
    title: 'Save Your Offline Safety Card',
    message:
      'Visit the Safety Hub to review pan-India emergency numbers, complete your pre-trip checklist, and print or export an offline emergency contact summary.',
  },
  {
    label: 'Trip Prep Reminder',
    type: 'trip',
    title: 'Verify Your Share Links & Notes',
    message:
      'Any trip share links you create expire automatically after 30 days and can be revoked anytime from your Planner workspace.',
  },
];

export function AdminNotificationsView() {
  const { authReady, user, isVerified, isAdmin } = useAuth();
  const allowed = Boolean(authReady && user && isVerified && isAdmin);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Compose form
  const [audienceMode, setAudienceMode] = useState<'single' | 'all'>('single');
  const [targetUid, setTargetUid] = useState('');
  const [notifType, setNotifType] = useState<NotificationType>('advisory');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Inspector for selected user's notifications
  const [inspectedNotifications, setInspectedNotifications] = useState<UserNotification[]>([]);
  const [loadingInbox, setLoadingInbox] = useState(false);
  const [inboxError, setInboxError] = useState<string | null>(null);

  const refreshUsers = useCallback(async () => {
    if (!allowed) return;
    setLoadingUsers(true);
    setLoadError(null);
    try {
      const list = await listRegisteredUsersAdmin();
      setUsers(list);
      setTargetUid((prev) => {
        if (prev && list.some((u) => u.uid === prev)) return prev;
        if (user && list.some((u) => u.uid === user.uid)) return user.uid;
        return list[0]?.uid ?? '';
      });
    } catch (err) {
      setLoadError(getFriendlyFirestoreMessage(err));
    } finally {
      setLoadingUsers(false);
    }
  }, [allowed, user]);

  useEffect(() => {
    void refreshUsers();
  }, [refreshUsers]);

  const loadSelectedInbox = useCallback(async () => {
    if (!allowed || !targetUid) {
      setInspectedNotifications([]);
      return;
    }
    setLoadingInbox(true);
    setInboxError(null);
    try {
      const list = await listNotifications(targetUid);
      setInspectedNotifications(list);
    } catch (err) {
      setInboxError(getFriendlyFirestoreMessage(err));
    } finally {
      setLoadingInbox(false);
    }
  }, [allowed, targetUid]);

  useEffect(() => {
    void loadSelectedInbox();
  }, [loadSelectedInbox]);

  if (!allowed) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24 text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-[#D8C5A5]/30 dark:bg-[#161411] text-[#8A6D3B] dark:text-[#D6AD65] flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="font-serif text-3xl font-bold">Admin Access Required</h1>
        <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75">
          Only verified Taverse AI administrators can send user notifications or inspect account alerts.
        </p>
      </div>
    );
  }

  const handleSend = async (event: React.FormEvent) => {
    event.preventDefault();
    setSendFeedback(null);

    if (audienceMode === 'single' && !targetUid) {
      setSendFeedback({ type: 'err', text: 'Select a verified user first.' });
      return;
    }

    setSending(true);
    try {
      if (audienceMode === 'all') {
        const count = await broadcastNotificationAdmin({
          targetUids: users.map((u) => u.uid),
          title,
          message,
          type: notifType,
        });
        setSendFeedback({
          type: 'ok',
          text: `Sent in-app alert to ${count} verified registered account${count === 1 ? '' : 's'}.`,
        });
      } else {
        await sendNotificationAdmin({
          targetUid,
          title,
          message,
          type: notifType,
        });
        setSendFeedback({
          type: 'ok',
          text: 'In-app notification delivered to user inbox.',
        });
      }
      setTitle('');
      setMessage('');
      await loadSelectedInbox();
    } catch (err) {
      setSendFeedback({ type: 'err', text: getFriendlyFirestoreMessage(err) });
    } finally {
      setSending(false);
    }
  };

  const handleDeleteSent = async (notificationId: string) => {
    if (!targetUid) return;
    setInboxError(null);
    try {
      await deleteUserNotification(targetUid, notificationId);
      setInspectedNotifications((prev) => prev.filter((item) => item.id !== notificationId));
    } catch (err) {
      setInboxError(getFriendlyFirestoreMessage(err));
    }
  };

  const applyTemplate = (tpl: (typeof SAMPLE_TEMPLATES)[number]) => {
    setNotifType(tpl.type);
    setTitle(tpl.title);
    setMessage(tpl.message);
    setSendFeedback(null);
  };

  const selectedUser = users.find((u) => u.uid === targetUid);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D8C5A5] dark:border-[#D6AD65]/22 pb-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#C5A46D]">
            <Bell className="w-4 h-4" />
            <span>Admin · In-App Alerts</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold">Notifications Studio</h1>
          <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 max-w-2xl">
            Send free in-app advisories, trip reminders, or account notices stored in Firestore. Guests cannot receive persistent alerts; only verified registered accounts appear below.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshUsers()}
          disabled={loadingUsers}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-medium bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D] disabled:opacity-60 self-start sm:self-auto"
        >
          {loadingUsers ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Users className="w-3.5 h-3.5" />}
          <span>Refresh Users ({users.length})</span>
        </button>
      </div>

      {loadError && (
        <div role="alert" className="p-4 rounded-xl bg-white dark:bg-[#161411] border border-red-700/30 text-xs text-red-900 dark:text-red-200">
          {loadError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Compose Advisory */}
        <section className="lg:col-span-7 bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-serif text-2xl font-bold">Send In-App Notification</h2>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[#F6F0E5] dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D]"
                >
                  <Sparkles className="w-3 h-3 text-[#C5A46D]" />
                  <span>{tpl.label}</span>
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSend} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1.5">Audience</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setAudienceMode('single')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                      audienceMode === 'single'
                        ? 'bg-[#292722] text-[#F6F0E5] border-[#292722] dark:bg-[#D6AD65] dark:text-[#080807] dark:border-[#D6AD65]'
                        : 'bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border-[#D8C5A5] dark:border-[#D6AD65]/22'
                    }`}
                  >
                    Single User
                  </button>
                  <button
                    type="button"
                    onClick={() => setAudienceMode('all')}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors ${
                      audienceMode === 'all'
                        ? 'bg-[#292722] text-[#F6F0E5] border-[#292722] dark:bg-[#D6AD65] dark:text-[#080807] dark:border-[#D6AD65]'
                        : 'bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border-[#D8C5A5] dark:border-[#D6AD65]/22'
                    }`}
                  >
                    All Verified ({users.length})
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="admin-notif-type" className="block text-xs font-medium mb-1.5">
                  Classification
                </label>
                <select
                  id="admin-notif-type"
                  value={notifType}
                  onChange={(e) => setNotifType(e.target.value as NotificationType)}
                  className="w-full px-3.5 py-2 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
                >
                  <option value="advisory">Advisory (Safety / Travel update)</option>
                  <option value="trip">Trip Reminder</option>
                  <option value="info">General Info</option>
                </select>
              </div>
            </div>

            {audienceMode === 'single' && (
              <div>
                <label htmlFor="admin-notif-recipient" className="block text-xs font-medium mb-1.5">
                  Recipient
                </label>
                <select
                  id="admin-notif-recipient"
                  value={targetUid}
                  onChange={(e) => setTargetUid(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
                >
                  {users.length === 0 ? (
                    <option value="">No verified registered users found</option>
                  ) : (
                    users.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.displayName} ({u.email || u.uid}){user?.uid === u.uid ? ' — You' : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="admin-notif-title" className="block text-xs font-medium">
                  Title
                </label>
                <span className="text-[11px] text-[#292722]/55 dark:text-[#F6F0E5]/55">
                  {title.length}/{NOTIFICATION_LIMITS.titleMax}
                </span>
              </div>
              <input
                id="admin-notif-title"
                type="text"
                maxLength={NOTIFICATION_LIMITS.titleMax}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Check monsoon updates before road trips"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="admin-notif-message" className="block text-xs font-medium">
                  Message
                </label>
                <span className="text-[11px] text-[#292722]/55 dark:text-[#F6F0E5]/55">
                  {message.length}/{NOTIFICATION_LIMITS.messageMax}
                </span>
              </div>
              <textarea
                id="admin-notif-message"
                rows={4}
                maxLength={NOTIFICATION_LIMITS.messageMax}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a clear, helpful message. Never include fake prices or live guarantee claims."
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={sending || users.length === 0}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#C5A46D] text-[#292722] text-xs font-semibold hover:bg-[#b08f5a] disabled:opacity-60 transition-colors"
              >
                {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>{audienceMode === 'all' ? 'Send to All Verified Users' : 'Send Notification'}</span>
              </button>

              {sendFeedback && (
                <span
                  role={sendFeedback.type === 'err' ? 'alert' : 'status'}
                  className={`text-xs ${
                    sendFeedback.type === 'err'
                      ? 'text-red-800 dark:text-red-300'
                      : 'text-[#292722]/75 dark:text-[#F6F0E5]/75'
                  }`}
                >
                  {sendFeedback.text}
                </span>
              )}
            </div>
          </form>
        </section>

        {/* Inspect Selected User's Alerts */}
        <section className="lg:col-span-5 bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl p-6 space-y-4">
          <div>
            <h2 className="font-serif text-2xl font-bold">Recipient Inbox</h2>
            <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 mt-0.5">
              {selectedUser
                ? `Active alerts for ${selectedUser.displayName}`
                : 'Select a verified user to inspect or revoke alerts.'}
            </p>
          </div>

          {inboxError && (
            <p role="alert" className="text-xs text-red-800 dark:text-red-300">
              {inboxError}
            </p>
          )}

          {loadingInbox ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading notifications...</span>
            </div>
          ) : inspectedNotifications.length === 0 ? (
            <p className="text-sm text-[#292722]/65 dark:text-[#F6F0E5]/65 py-4">
              No active notifications stored for this user.
            </p>
          ) : (
            <ul className="divide-y divide-[#D8C5A5]/50 dark:divide-[#3A352C] max-h-96 overflow-y-auto pr-1">
              {inspectedNotifications.map((item) => {
                const ms = extractMillis(item.createdAt);
                return (
                  <li key={item.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[11px] text-[#8A6D3B] dark:text-[#D6AD65]">
                        <span className="uppercase font-semibold">{item.type}</span>
                        <span>·</span>
                        <span>{item.read ? 'Read' : 'Unread'}</span>
                        {ms > 0 && (
                          <>
                            <span>·</span>
                            <span>{new Date(ms).toLocaleDateString('en-IN')}</span>
                          </>
                        )}
                      </div>
                      <div className="text-xs font-semibold">{item.title}</div>
                      <p className="text-xs text-[#292722]/75 dark:text-[#F6F0E5]/75 leading-relaxed">
                        {item.message}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSent(item.id)}
                      aria-label={`Remove alert ${item.title}`}
                      className="p-1.5 rounded-lg text-[#292722]/55 dark:text-[#F6F0E5]/55 hover:text-red-700 dark:hover:text-red-300 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
