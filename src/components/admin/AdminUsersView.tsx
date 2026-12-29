import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Loader2,
  Lock,
  MailPlus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { listAllUsersAdmin } from '../../features/admin/adminOverviewRepository';
import {
  createRoleInviteAdmin,
  deleteRoleInviteAdmin,
  demoteAdminUser,
  isPrimaryOwnerEmail,
  isValidInviteEmail,
  listAdminRecords,
  listRoleInvitesAdmin,
  normalizeInviteEmail,
  promoteUserToAdmin,
  reopenRoleInviteAdmin,
  revokeRoleInviteAdmin,
} from '../../features/admin/roleManagementRepository';
import { getFriendlyFirestoreMessage } from '../../lib/firebase';
import { InviteRole, RoleInvite, UserProfile } from '../../types/account';

interface AdminUsersViewProps {
  onOpenNotifications: () => void;
}

type ConfirmAction =
  | { kind: 'promote'; target: UserProfile }
  | { kind: 'demote'; target: UserProfile }
  | { kind: 'revoke_invite'; invite: RoleInvite }
  | { kind: 'delete_invite'; invite: RoleInvite };

function formatTimestamp(val: unknown): string {
  if (!val) return '—';
  try {
    if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
      return (val as { toDate: () => Date }).toDate().toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
    if (val instanceof Date) {
      return val.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    }
  } catch {
    // Ignore formatting issues
  }
  return '—';
}

export function AdminUsersView({ onOpenNotifications }: AdminUsersViewProps) {
  const { authReady, user, isVerified, isAdmin, isOwnerAdmin } = useAuth();
  const allowed = Boolean(authReady && user && isVerified && isAdmin);

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [adminUids, setAdminUids] = useState<Set<string>>(new Set());
  const [invites, setInvites] = useState<RoleInvite[]>([]);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);

  const [filterType, setFilterType] = useState<'all' | 'registered' | 'guest'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Invite modal state
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<InviteRole>('admin');
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSubmitting, setInviteSubmitting] = useState(false);

  // Confirm dialog state
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  useEffect(() => {
    if (!inviteModalOpen && !confirmAction) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !inviteSubmitting && !actionBusy) {
        setInviteModalOpen(false);
        setConfirmAction(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [inviteModalOpen, confirmAction, inviteSubmitting, actionBusy]);

  const refreshData = useCallback(async () => {
    if (!allowed) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const [userList, adminList, inviteList] = await Promise.all([
        listAllUsersAdmin(),
        listAdminRecords().catch(() => []),
        isOwnerAdmin ? listRoleInvitesAdmin() : Promise.resolve([]),
      ]);
      setUsers(userList);
      setAdminUids(new Set(adminList.map((a) => a.uid)));
      setInvites(inviteList);
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
    } finally {
      setLoading(false);
    }
  }, [allowed, isOwnerAdmin]);

  useEffect(() => {
    if (allowed) {
      void refreshData();
    }
  }, [allowed, refreshData]);

  const effectiveIsAdmin = useCallback(
    (u: UserProfile) => isPrimaryOwnerEmail(u.email) || adminUids.has(u.uid) || u.role === 'admin',
    [adminUids],
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredUsers = useMemo(
    () =>
      users.filter((u) => {
        if (filterType !== 'all' && u.accountType !== filterType) return false;
        if (!normalizedQuery) return true;
        return (
          u.displayName.toLowerCase().includes(normalizedQuery) ||
          u.email.toLowerCase().includes(normalizedQuery) ||
          u.uid.toLowerCase().includes(normalizedQuery)
        );
      }),
    [users, filterType, normalizedQuery],
  );

  const pendingInviteCount = useMemo(
    () => invites.filter((i) => i.status === 'pending').length,
    [invites],
  );

  const openInviteModal = () => {
    setInviteName('');
    setInviteEmail('');
    setInviteRole('admin');
    setInviteError(null);
    setInviteModalOpen(true);
  };

  const handleSubmitInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isOwnerAdmin) return;
    setInviteError(null);

    const cleanEmail = normalizeInviteEmail(inviteEmail);
    if (!inviteName.trim()) {
      setInviteError('Please enter a display name.');
      return;
    }
    if (!isValidInviteEmail(cleanEmail)) {
      setInviteError('Please enter a valid email address (for example, name@example.com).');
      return;
    }
    if (isPrimaryOwnerEmail(cleanEmail)) {
      setInviteError('The primary owner account already has permanent admin access.');
      return;
    }

    setInviteSubmitting(true);
    try {
      await createRoleInviteAdmin(user, {
        displayName: inviteName.trim(),
        email: cleanEmail,
        role: inviteRole,
      });
      setInviteModalOpen(false);
      setNoticeMessage(
        `Invite saved for ${cleanEmail} (${inviteRole === 'admin' ? 'Admin' : 'Registered User'}). Ask them to sign in with Google using this email to activate their access.`,
      );
      await refreshData();
    } catch (err) {
      setInviteError(err instanceof Error ? err.message : getFriendlyFirestoreMessage(err));
    } finally {
      setInviteSubmitting(false);
    }
  };

  const handleReopenInvite = async (invite: RoleInvite) => {
    if (!user || !isOwnerAdmin) return;
    setErrorMessage(null);
    setNoticeMessage(null);
    setActionBusy(true);
    try {
      await reopenRoleInviteAdmin(user, invite.email);
      setNoticeMessage(
        `Re-opened invite for ${invite.email}. Ask them to sign in with Google using this email to claim access.`,
      );
      await refreshData();
    } catch (err) {
      setErrorMessage(getFriendlyFirestoreMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmAction = async () => {
    if (!user || !isOwnerAdmin || !confirmAction) return;
    setErrorMessage(null);
    setNoticeMessage(null);
    setActionBusy(true);
    try {
      if (confirmAction.kind === 'promote') {
        await promoteUserToAdmin(user, confirmAction.target);
        setNoticeMessage(
          `${confirmAction.target.displayName} is now an admin. Admin Studio unlocks on their next refresh.`,
        );
      } else if (confirmAction.kind === 'demote') {
        await demoteAdminUser(user, confirmAction.target);
        setNoticeMessage(
          `Removed admin access from ${confirmAction.target.displayName}. Their account is now a registered user.`,
        );
      } else if (confirmAction.kind === 'revoke_invite') {
        await revokeRoleInviteAdmin(user, confirmAction.invite.email);
        setNoticeMessage(`Revoked pending invite for ${confirmAction.invite.email}.`);
      } else if (confirmAction.kind === 'delete_invite') {
        await deleteRoleInviteAdmin(confirmAction.invite.email);
        setNoticeMessage(`Deleted invite record for ${confirmAction.invite.email}.`);
      }
      setConfirmAction(null);
      await refreshData();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : getFriendlyFirestoreMessage(err));
      setConfirmAction(null);
    } finally {
      setActionBusy(false);
    }
  };

  if (!allowed) {
    return (
      <div className="max-w-xl mx-auto px-6 py-24 text-center space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-[#D8C5A5]/30 dark:bg-[#161411] text-[#8A6D3B] dark:text-[#D6AD65] flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="font-serif text-3xl font-bold">Admin Access Required</h1>
        <p className="text-sm text-[#292722]/75 dark:text-[#F6F0E5]/75">
          Only verified Taverse AI administrators can view the user directory.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-10 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#D8C5A5] dark:border-[#D6AD65]/22 pb-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#8A6D3B] dark:text-[#D6AD65]">
            <Users className="w-4 h-4" />
            <span>Admin · Access &amp; Directory</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold">Users &amp; Roles</h1>
          <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 max-w-2xl">
            Manage verified user roles and email invitations. Private travel notes, groups, and unshared chats remain strictly hidden from all admins.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isOwnerAdmin && (
            <button
              type="button"
              onClick={openInviteModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold bg-[#292722] dark:bg-[#F3EFE8] text-[#F6F0E5] dark:text-[#080807] hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              <MailPlus className="w-3.5 h-3.5" />
              <span>Invite Admin / User</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenNotifications}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold bg-[#C5A46D] text-[#171612] hover:bg-[#b08f5a] transition-colors whitespace-nowrap"
          >
            <Bell className="w-3.5 h-3.5" />
            <span>Send Alert</span>
          </button>
          <button
            type="button"
            onClick={() => void refreshData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs font-medium bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D] disabled:opacity-60 whitespace-nowrap"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Role Scope Notice for Secondary Admins */}
      {!isOwnerAdmin && (
        <div className="p-4 rounded-xl bg-[#F6F0E5]/80 dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs text-[#292722]/80 dark:text-[#F6F0E5]/80 flex items-start gap-2.5">
          <Lock className="w-4 h-4 text-[#8A6D3B] dark:text-[#D6AD65] shrink-0 mt-0.5" />
          <span>
            You have full editorial admin access. Only the primary owner can promote or demote admin roles and manage email invites.
          </span>
        </div>
      )}

      {/* Status Notices */}
      {noticeMessage && (
        <div
          role="status"
          className="p-4 rounded-xl bg-white dark:bg-[#161411] border border-[#C5A46D] text-xs text-[#292722] dark:text-[#F3EFE8] flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#8A6D3B] dark:text-[#D6AD65] shrink-0 mt-0.5" />
            <span>{noticeMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setNoticeMessage(null)}
            aria-label="Dismiss notice"
            className="p-1 hover:opacity-70"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-900 dark:text-red-200 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Owner-Only Role Invites Section */}
      {isOwnerAdmin && (
        <section aria-labelledby="invites-heading" className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="invites-heading" className="font-serif text-2xl font-bold">
                Role Invites
              </h2>
              <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65 tabular-nums">
                {pendingInviteCount} pending · {invites.length} total invite{invites.length === 1 ? '' : 's'}. Invited people activate their role automatically on verified Google Sign-In.
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl overflow-hidden">
            {loading && invites.length === 0 ? (
              <div className="p-8 flex items-center justify-center gap-2 text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading role invites...</span>
              </div>
            ) : invites.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <UserPlus className="w-6 h-6 text-[#C5A46D] mx-auto" />
                <div className="text-sm font-medium">No invitations yet</div>
                <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65 max-w-md mx-auto">
                  Invite a teammate by Google email to grant Admin Studio access or pre-list them as a registered user. No billing or passwords required.
                </p>
                <button
                  type="button"
                  onClick={openInviteModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#F6F0E5] dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs font-semibold hover:border-[#C5A46D]"
                >
                  <MailPlus className="w-3.5 h-3.5" />
                  <span>Send First Invite</span>
                </button>
              </div>
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border-b border-[#D8C5A5] dark:border-[#D6AD65]/22 text-[#292722]/75 dark:text-[#F6F0E5]/75">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Invitee</th>
                        <th className="py-3 px-4 font-semibold">Role</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                        <th className="py-3 px-4 font-semibold">Updated</th>
                        <th className="py-3 px-4 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D8C5A5]/50 dark:divide-[#3A352C]">
                      {invites.map((inv) => (
                        <tr key={inv.email}>
                          <td className="py-3 px-4">
                            <div className="font-semibold text-sm">{inv.displayName}</div>
                            <div className="text-[#292722]/65 dark:text-[#F6F0E5]/65">{inv.email}</div>
                          </td>
                          <td className="py-3 px-4">
                            <span className="inline-flex items-center gap-1 font-medium">
                              {inv.role === 'admin' && <ShieldCheck className="w-3.5 h-3.5 text-[#8A6D3B] dark:text-[#D6AD65]" />}
                              <span>{inv.role === 'admin' ? 'Admin' : 'Registered User'}</span>
                            </span>
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`font-medium capitalize ${
                                inv.status === 'pending'
                                  ? 'text-[#8A6D3B] dark:text-[#D6AD65]'
                                  : inv.status === 'accepted'
                                  ? 'text-emerald-800 dark:text-emerald-300'
                                  : 'text-[#292722]/55 dark:text-[#F6F0E5]/55'
                              }`}
                            >
                              {inv.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-[#292722]/65 dark:text-[#F6F0E5]/65 tabular-nums">
                            {formatTimestamp(inv.updatedAt || inv.createdAt)}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-2">
                              {inv.status === 'pending' && (
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => setConfirmAction({ kind: 'revoke_invite', invite: inv })}
                                  className="px-3 py-1.5 min-h-[36px] rounded-lg border border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D] font-medium"
                                >
                                  Revoke
                                </button>
                              )}
                              {inv.status === 'revoked' && (
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => void handleReopenInvite(inv)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[36px] rounded-lg border border-[#D8C5A5] dark:border-[#D6AD65]/22 hover:border-[#C5A46D] font-medium"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Re-open</span>
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() => setConfirmAction({ kind: 'delete_invite', invite: inv })}
                                aria-label={`Delete invite for ${inv.email}`}
                                className="p-2 min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/30"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile cards */}
                <div className="md:hidden divide-y divide-[#D8C5A5]/50 dark:divide-[#3A352C]">
                  {invites.map((inv) => (
                    <div key={inv.email} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm truncate">{inv.displayName}</div>
                          <div className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65 truncate">
                            {inv.email}
                          </div>
                        </div>
                        <span
                          className={`text-xs font-semibold capitalize shrink-0 ${
                            inv.status === 'pending'
                              ? 'text-[#8A6D3B] dark:text-[#D6AD65]'
                              : inv.status === 'accepted'
                              ? 'text-emerald-800 dark:text-emerald-300'
                              : 'text-[#292722]/55 dark:text-[#F6F0E5]/55'
                          }`}
                        >
                          {inv.status}
                        </span>
                      </div>
                      <div className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70 tabular-nums">
                        {inv.role === 'admin' ? 'Admin' : 'Registered User'} · {formatTimestamp(inv.updatedAt || inv.createdAt)}
                      </div>
                      <div className="flex items-center gap-2">
                        {inv.status === 'pending' && (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => setConfirmAction({ kind: 'revoke_invite', invite: inv })}
                            className="flex-1 py-2 min-h-[44px] rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs font-semibold"
                          >
                            Revoke
                          </button>
                        )}
                        {inv.status === 'revoked' && (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void handleReopenInvite(inv)}
                            className="flex-1 py-2 min-h-[44px] rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs font-semibold inline-flex items-center justify-center gap-1"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Re-open</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => setConfirmAction({ kind: 'delete_invite', invite: inv })}
                          className="px-4 py-2 min-h-[44px] rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs font-semibold text-red-700 dark:text-red-300"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* User Directory Section */}
      <section aria-labelledby="directory-heading" className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 id="directory-heading" className="font-serif text-2xl font-bold">
              User Accounts
            </h2>
            <p className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65 tabular-nums">
              {users.length} account{users.length === 1 ? '' : 's'} · {users.filter((u) => effectiveIsAdmin(u)).length} admin{users.filter((u) => effectiveIsAdmin(u)).length === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 bg-white dark:bg-[#161411] p-1 self-start">
            {(
              [
                { id: 'all', label: `All (${users.length})` },
                { id: 'registered', label: `Registered (${users.filter((u) => u.accountType === 'registered').length})` },
                { id: 'guest', label: `Guest (${users.filter((u) => u.accountType === 'guest').length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                className={`px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-semibold transition-colors tabular-nums ${
                  filterType === tab.id
                    ? 'bg-[#C5A46D] text-[#171612]'
                    : 'text-[#292722]/70 dark:text-[#F6F0E5]/70'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#292722]/45 dark:text-[#F6F0E5]/45 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, email, or UID..."
              className="w-full pl-9 pr-3 py-2.5 min-h-[44px] rounded-xl bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
            />
          </div>
        </div>

        {/* Table / Cards */}
        <div className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl overflow-hidden">
          {loading ? (
            <div className="p-8 flex items-center justify-center gap-2 text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Loading user profiles...</span>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#292722]/65 dark:text-[#F6F0E5]/65">
              No user profiles match the current filter.
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F6F0E5]/70 dark:bg-[#11100E]/86 border-b border-[#D8C5A5] dark:border-[#D6AD65]/22 text-[#292722]/75 dark:text-[#F6F0E5]/75">
                    <tr>
                      <th className="py-3 px-4 font-semibold">User</th>
                      <th className="py-3 px-4 font-semibold">Role &amp; Status</th>
                      <th className="py-3 px-4 font-semibold">Preferences</th>
                      {isOwnerAdmin && <th className="py-3 px-4 font-semibold text-right">Role Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#D8C5A5]/50 dark:divide-[#3A352C]">
                    {filteredUsers.map((u) => {
                      const isRowOwner = isPrimaryOwnerEmail(u.email);
                      const isRowAdmin = effectiveIsAdmin(u);
                      const canPromote = u.accountType === 'registered' && u.emailVerified;

                      return (
                        <tr key={u.uid}>
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-sm">{u.displayName}</div>
                            <div className="text-[#292722]/65 dark:text-[#F6F0E5]/65">
                              {u.email || 'Anonymous guest'}
                            </div>
                            <div className="text-[11px] text-[#292722]/45 dark:text-[#F6F0E5]/45 font-mono">
                              {u.uid}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="inline-flex items-center gap-1.5 font-semibold capitalize">
                              {isRowAdmin && <ShieldCheck className="w-3.5 h-3.5 text-[#8A6D3B] dark:text-[#D6AD65]" />}
                              <span>{isRowOwner ? 'Primary Owner' : isRowAdmin ? 'Admin' : u.role}</span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
                              {u.emailVerified
                                ? 'Verified email'
                                : u.accountType === 'guest'
                                ? 'Guest session'
                                : 'Unverified'}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-[#292722]/75 dark:text-[#F6F0E5]/75">
                            <span className="uppercase">{u.language}</span>
                            {' · '}
                            <span>{u.currency}</span>
                            {' · '}
                            <span>Memory {u.memoryEnabled ? 'on' : 'off'}</span>
                          </td>
                          {isOwnerAdmin && (
                            <td className="py-3.5 px-4 text-right">
                              {isRowOwner ? (
                                <span className="text-[11px] text-[#292722]/50 dark:text-[#F6F0E5]/50 font-medium">
                                  Protected
                                </span>
                              ) : isRowAdmin ? (
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => setConfirmAction({ kind: 'demote', target: u })}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-red-800 dark:text-red-300 font-semibold hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                                >
                                  <ShieldOff className="w-3.5 h-3.5" />
                                  <span>Remove Admin</span>
                                </button>
                              ) : canPromote ? (
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => setConfirmAction({ kind: 'promote', target: u })}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl bg-[#F6F0E5] dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 font-semibold hover:border-[#C5A46D] transition-colors"
                                >
                                  <ShieldCheck className="w-3.5 h-3.5 text-[#8A6D3B] dark:text-[#D6AD65]" />
                                  <span>Promote to Admin</span>
                                </button>
                              ) : (
                                <span className="text-[11px] text-[#292722]/45 dark:text-[#F6F0E5]/45">
                                  Verify email first
                                </span>
                              )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile stacked cards */}
              <div className="md:hidden divide-y divide-[#D8C5A5]/50 dark:divide-[#3A352C]">
                {filteredUsers.map((u) => {
                  const isRowOwner = isPrimaryOwnerEmail(u.email);
                  const isRowAdmin = effectiveIsAdmin(u);
                  const canPromote = u.accountType === 'registered' && u.emailVerified;

                  return (
                    <div key={u.uid} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-sm truncate">{u.displayName}</div>
                          <div className="text-xs text-[#292722]/65 dark:text-[#F6F0E5]/65 truncate">
                            {u.email || 'Anonymous guest'}
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 text-xs font-semibold capitalize shrink-0">
                          {isRowAdmin && <ShieldCheck className="w-3.5 h-3.5 text-[#8A6D3B] dark:text-[#D6AD65]" />}
                          <span>{isRowOwner ? 'Owner' : isRowAdmin ? 'Admin' : u.role}</span>
                        </span>
                      </div>
                      <div className="text-[11px] text-[#292722]/65 dark:text-[#F6F0E5]/65">
                        {u.emailVerified ? 'Verified email' : u.accountType === 'guest' ? 'Guest session' : 'Unverified'}
                        {' · '}
                        <span className="uppercase">{u.language}</span>
                        {' · '}
                        <span>{u.currency}</span>
                      </div>
                      {isOwnerAdmin && !isRowOwner && (
                        isRowAdmin ? (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => setConfirmAction({ kind: 'demote', target: u })}
                            className="w-full py-2 min-h-[44px] rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs font-semibold text-red-800 dark:text-red-300 inline-flex items-center justify-center gap-1.5"
                          >
                            <ShieldOff className="w-3.5 h-3.5" />
                            <span>Remove Admin</span>
                          </button>
                        ) : canPromote ? (
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => setConfirmAction({ kind: 'promote', target: u })}
                            className="w-full py-2 min-h-[44px] rounded-xl bg-[#F6F0E5] dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                          >
                            <ShieldCheck className="w-3.5 h-3.5 text-[#8A6D3B] dark:text-[#D6AD65]" />
                            <span>Promote to Admin</span>
                          </button>
                        ) : null
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </section>

      {/* Invite Admin / User Modal */}
      {inviteModalOpen && isOwnerAdmin && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="invite-modal-title"
          onClick={() => !inviteSubmitting && setInviteModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 id="invite-modal-title" className="font-serif text-2xl font-bold">
                  Invite Admin or User
                </h2>
                <p className="text-xs text-[#292722]/70 dark:text-[#F6F0E5]/70">
                  Access activates automatically when they sign in with Google using this exact email.
                </p>
              </div>
              <button
                type="button"
                disabled={inviteSubmitting}
                onClick={() => setInviteModalOpen(false)}
                aria-label="Close invite dialog"
                className="p-1.5 rounded-lg hover:bg-[#D8C5A5]/25"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {inviteError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-900 dark:text-red-200"
              >
                {inviteError}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmitInvite(e)} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="invite-display-name" className="text-xs font-semibold block">
                  Display Name
                </label>
                <input
                  id="invite-display-name"
                  type="text"
                  maxLength={80}
                  required
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="e.g. Priya Rao"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="invite-email" className="text-xs font-semibold block">
                  Google Email Address
                </label>
                <input
                  id="invite-email"
                  type="email"
                  maxLength={254}
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@gmail.com"
                  className="w-full px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#F6F0E5]/60 dark:bg-[#11100E]/86 border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-sm focus:outline-none focus:ring-2 focus:ring-[#C5A46D]"
                />
              </div>

              <fieldset className="space-y-2">
                <legend className="text-xs font-semibold">Role</legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setInviteRole('admin')}
                    className={`p-3 rounded-xl border text-left transition-colors min-h-[64px] ${
                      inviteRole === 'admin'
                        ? 'border-[#C5A46D] bg-[#C5A46D]/15'
                        : 'border-[#D8C5A5] dark:border-[#D6AD65]/22 bg-[#F6F0E5]/40 dark:bg-[#11100E]/86'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#8A6D3B] dark:text-[#D6AD65]" />
                      <span>Admin</span>
                    </div>
                    <p className="text-[11px] text-[#292722]/65 dark:text-[#F6F0E5]/65 mt-0.5">
                      Destinations, FAQs, KB, token usage
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInviteRole('registered')}
                    className={`p-3 rounded-xl border text-left transition-colors min-h-[64px] ${
                      inviteRole === 'registered'
                        ? 'border-[#C5A46D] bg-[#C5A46D]/15'
                        : 'border-[#D8C5A5] dark:border-[#D6AD65]/22 bg-[#F6F0E5]/40 dark:bg-[#11100E]/86'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-semibold">
                      <Users className="w-3.5 h-3.5 text-[#8A6D3B] dark:text-[#D6AD65]" />
                      <span>Registered User</span>
                    </div>
                    <p className="text-[11px] text-[#292722]/65 dark:text-[#F6F0E5]/65 mt-0.5">
                      Save trips, vibes &amp; travel notes
                    </p>
                  </button>
                </div>
              </fieldset>

              <p className="text-[11px] text-[#292722]/60 dark:text-[#F6F0E5]/60">
                No email is sent automatically on the free Starter Tier—share the app link with them after saving this invite.
              </p>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={inviteSubmitting}
                  onClick={() => setInviteModalOpen(false)}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={inviteSubmitting}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[44px] rounded-xl bg-[#C5A46D] text-[#171612] text-xs font-semibold hover:bg-[#b08f5a] disabled:opacity-60"
                >
                  {inviteSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Save Invite</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Promote / Demote / Revoke / Delete */}
      {confirmAction && isOwnerAdmin && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-role-title"
          onClick={() => !actionBusy && setConfirmAction(null)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-[#161411] border border-[#D8C5A5] dark:border-[#D6AD65]/22 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <h2 id="confirm-role-title" className="font-serif text-2xl font-bold">
              {confirmAction.kind === 'promote' && 'Promote to Admin?'}
              {confirmAction.kind === 'demote' && 'Remove Admin Access?'}
              {confirmAction.kind === 'revoke_invite' && 'Revoke Pending Invite?'}
              {confirmAction.kind === 'delete_invite' && 'Delete Invite Record?'}
            </h2>

            <p className="text-xs leading-relaxed text-[#292722]/75 dark:text-[#F6F0E5]/75">
              {confirmAction.kind === 'promote' &&
                `${confirmAction.target.displayName} (${confirmAction.target.email}) will gain access to manage destinations, FAQs, knowledge base, photo search, token usage, and the user directory. Private travel notes, groups, and unshared chats remain hidden.`}
              {confirmAction.kind === 'demote' &&
                `${confirmAction.target.displayName} (${confirmAction.target.email}) will lose Admin Studio and admin API access immediately and return to a registered user account.`}
              {confirmAction.kind === 'revoke_invite' &&
                `${confirmAction.invite.email} will no longer be able to claim this pending invite when signing in with Google. You can re-open it later if needed.`}
              {confirmAction.kind === 'delete_invite' &&
                `This permanently deletes the invite record for ${confirmAction.invite.email}. Existing account access (if already accepted) is unaffected.`}
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2.5 min-h-[44px] rounded-xl border border-[#D8C5A5] dark:border-[#D6AD65]/22 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => void handleConfirmAction()}
                className={`inline-flex items-center gap-1.5 px-5 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold disabled:opacity-60 ${
                  confirmAction.kind === 'promote'
                    ? 'bg-[#C5A46D] text-[#171612] hover:bg-[#b08f5a]'
                    : 'bg-red-700 text-white hover:bg-red-800'
                }`}
              >
                {actionBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {confirmAction.kind === 'promote' && 'Confirm Promotion'}
                  {confirmAction.kind === 'demote' && 'Remove Admin'}
                  {confirmAction.kind === 'revoke_invite' && 'Revoke Invite'}
                  {confirmAction.kind === 'delete_invite' && 'Delete Invite'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
