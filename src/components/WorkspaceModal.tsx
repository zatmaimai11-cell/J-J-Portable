import React, { useEffect, useState } from 'react';
import { Check, Copy, LogOut, Plus, RefreshCw, Share2, Users, X } from 'lucide-react';
import { LIMITS, type UserWorkspaceRef, type Workspace, type WorkspaceMember } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  activeWorkspace: Workspace | null;
  workspaces: UserWorkspaceRef[];
  members: WorkspaceMember[];
  currentUserId: string;
  userDisplayName: string;
  initialJoinCode?: string;
  onSwitchWorkspace: (workspaceId: string) => Promise<void>;
  onCreateWorkspace: (name: string) => Promise<void>;
  onJoinWorkspace: (code: string) => Promise<void>;
  onRotateCode: () => Promise<void>;
  onSyncNow?: () => Promise<'synced' | 'offline'>;
  onSignOut: () => Promise<void>;
}

export const WorkspaceModal: React.FC<Props> = ({
  open,
  onClose,
  activeWorkspace,
  workspaces,
  members,
  currentUserId,
  userDisplayName,
  initialJoinCode = '',
  onSwitchWorkspace,
  onCreateWorkspace,
  onJoinWorkspace,
  onRotateCode,
  onSyncNow,
  onSignOut,
}) => {
  const [newName, setNewName] = useState('');
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [message, setMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (open && initialJoinCode) {
      setJoinCode(initialJoinCode);
    }
  }, [open, initialJoinCode]);

  if (!open) return null;

  const isOwner = activeWorkspace?.ownerId === currentUserId;
  const shareUrl = activeWorkspace
    ? `${window.location.origin}/?join=${activeWorkspace.inviteCode}`
    : '';

  const copyText = async (text: string, kind: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setMessage({ type: 'err', text: 'Copy failed. Select and copy manually.' });
    }
  };

  const handleShare = async () => {
    if (!activeWorkspace) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Join ${activeWorkspace.name} on Lendlog`,
          text: `Use invite code ${activeWorkspace.inviteCode} to sync our shared inventory on Lendlog.`,
          url: shareUrl,
        });
      } catch {
        // User dismissed share sheet
      }
    } else {
      await copyText(shareUrl, 'link');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      await onCreateWorkspace(newName);
      setNewName('');
      setMessage({ type: 'ok', text: 'Workspace created and switched.' });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Failed to create workspace.' });
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      await onJoinWorkspace(joinCode);
      setJoinCode('');
      setMessage({ type: 'ok', text: 'Joined shared workspace.' });
    } catch (err) {
      setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Failed to join workspace.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs">
      <div className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131920] border border-[#E4E7EC] dark:border-[#242E3A] overflow-hidden">
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-[#D0D5DD] dark:bg-[#334155]" />
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EAECF0] dark:border-[#242E3A]">
          <div>
            <h2 className="text-lg font-semibold text-[#111827] dark:text-[#F3F4F6]">Workspaces & Devices</h2>
            <p className="text-xs text-[#6B7280] dark:text-[#9CA3AF] mt-0.5">Signed in as {userDisplayName}</p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-xl text-[#525866] dark:text-[#9CA3AF] hover:bg-[#F3F4F6] dark:hover:bg-[#1E2733] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-6 pb-safe">
          {/* Active Workspace Invite Code */}
          {activeWorkspace && (
            <div>
              <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">Sync another phone or teammate</h3>
              <p className="text-xs text-[#525866] dark:text-[#9CA3AF] mt-1 leading-relaxed">
                Share this code so another phone can access <strong>{activeWorkspace.name}</strong> in real time.
              </p>

              <div className="mt-3 flex items-center justify-between gap-3 p-3.5 rounded-xl bg-[#F6F7F8] dark:bg-[#0F1722] border border-[#E4E7EC] dark:border-[#242E3A]">
                <span className="font-mono text-xl font-medium tracking-[0.18em] text-[#111827] dark:text-[#F3F4F6] tabular-nums">
                  {activeWorkspace.inviteCode}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => void copyText(activeWorkspace.inviteCode, 'code')}
                    className="min-h-[40px] px-3 rounded-lg border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-xs font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied === 'code' ? (
                      <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    {copied === 'code' ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    onClick={() => void handleShare()}
                    className="min-h-[40px] px-3 rounded-lg bg-[#134E4A] dark:bg-[#0F766E] text-white text-xs font-medium hover:bg-[#0F3F3C] dark:hover:bg-[#0D9488] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    Share
                  </button>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs text-[#6B7280] dark:text-[#9CA3AF]">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  {members.length} {members.length === 1 ? 'member' : 'members'} connected
                </span>
                {isOwner && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setMessage(null);
                      try {
                        await onRotateCode();
                        setMessage({ type: 'ok', text: 'New invite code generated.' });
                      } catch (err) {
                        setMessage({ type: 'err', text: err instanceof Error ? err.message : 'Failed to reset code.' });
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-1 text-[#525866] dark:text-[#9CA3AF] hover:text-[#111827] dark:hover:text-[#F3F4F6] cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    Reset code
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Switcher */}
          {workspaces.length > 0 && (
            <div className="pt-4 border-t border-[#EAECF0] dark:border-[#242E3A]">
              <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F3F4F6] mb-2.5">Your workspaces</h3>
              <div className="divide-y divide-[#EAECF0] dark:divide-[#242E3A] border border-[#E4E7EC] dark:border-[#242E3A] rounded-xl overflow-hidden">
                {workspaces.map((ws) => {
                  const active = ws.workspaceId === activeWorkspace?.id;
                  return (
                    <button
                      key={ws.workspaceId}
                      onClick={() => void onSwitchWorkspace(ws.workspaceId)}
                      className={`w-full min-h-[48px] px-4 flex items-center justify-between text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#EEF2F1] dark:bg-[#1A2E2B]'
                          : 'bg-white dark:bg-[#131920] hover:bg-[#F9FAFB] dark:hover:bg-[#1E2733]'
                      }`}
                    >
                      <span className="text-sm font-medium text-[#111827] dark:text-[#F3F4F6] truncate pr-3">{ws.name}</span>
                      <span className="text-xs text-[#525866] dark:text-[#9CA3AF] whitespace-nowrap shrink-0">
                        {ws.role === 'owner' ? 'Owner' : 'Member'}
                        {active ? ' · Active' : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Join by Invite Code */}
          <form onSubmit={handleJoin} className="pt-4 border-t border-[#EAECF0] dark:border-[#242E3A]">
            <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">Join with an invite code</h3>
            <div className="mt-2.5 flex gap-2">
              <input
                type="text"
                maxLength={8}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder="ABCD1234"
                className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F1722] font-mono text-sm tracking-widest uppercase text-[#111827] dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#134E4A]/25 focus:border-[#134E4A] dark:focus:border-[#2DD4BF]"
              />
              <button
                type="submit"
                disabled={busy || joinCode.trim().length !== 8}
                className="min-h-[44px] px-4 rounded-xl bg-[#111827] dark:bg-[#F3F4F6] text-white dark:text-[#0B0F14] text-sm font-medium hover:bg-[#1F2937] dark:hover:bg-white disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                Join
              </button>
            </div>
          </form>

          {/* Create Workspace */}
          <form onSubmit={handleCreate} className="pt-4 border-t border-[#EAECF0] dark:border-[#242E3A]">
            <h3 className="text-sm font-semibold text-[#111827] dark:text-[#F3F4F6]">Create a new workspace</h3>
            <div className="mt-2.5 flex gap-2">
              <input
                type="text"
                maxLength={LIMITS.WORKSPACE_NAME_MAX}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Film Crew Gear"
                className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#0F1722] text-sm text-[#111827] dark:text-[#F3F4F6] placeholder:text-[#9CA3AF] dark:placeholder:text-[#6B7280] focus:outline-none focus:ring-2 focus:ring-[#134E4A]/25 focus:border-[#134E4A] dark:focus:border-[#2DD4BF]"
              />
              <button
                type="submit"
                disabled={busy || !newName.trim()}
                className="min-h-[44px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-[#111827] dark:text-[#F3F4F6] text-sm font-medium hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create
              </button>
            </div>
          </form>

          {message && (
            <p
              className={`text-sm ${
                message.type === 'ok'
                  ? 'text-[#15803D] dark:text-[#4ADE80]'
                  : 'text-[#B91C1C] dark:text-[#F87171]'
              }`}
              role="status"
            >
              {message.text}
            </p>
          )}

          <div className="pt-4 border-t border-[#EAECF0] dark:border-[#242E3A] flex flex-wrap items-center justify-between gap-2">
            {onSyncNow ? (
              <button
                type="button"
                disabled={syncing}
                onClick={async () => {
                  setSyncing(true);
                  setMessage(null);
                  try {
                    const status = await onSyncNow();
                    setMessage({
                      type: 'ok',
                      text:
                        status === 'synced'
                          ? 'All changes synced across connected devices.'
                          : 'Offline — changes are saved on this device and will sync when reconnected.',
                    });
                  } catch {
                    setMessage({ type: 'err', text: 'Could not sync right now. Try again shortly.' });
                  } finally {
                    setSyncing(false);
                  }
                }}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-[#D0D5DD] dark:border-[#334155] bg-white dark:bg-[#1A222D] text-sm font-medium text-[#111827] dark:text-[#F3F4F6] hover:bg-[#F9FAFB] dark:hover:bg-[#242E3A] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 text-[#134E4A] dark:text-[#2DD4BF] ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Syncing...' : 'Sync now'}
              </button>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl text-sm font-medium text-[#B91C1C] dark:text-[#F87171] hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
