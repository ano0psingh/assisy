import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { hasLocalData, resetCloudData, downloadCloudData } from '../../store/cloudStore';
import { SyncStatusDetail } from '../common/SyncStatus';
import { getLocalDateString } from '../../lib/dateUtils';
import { User, Lock, Trash2, AlertTriangle, Check, Mail, Database, CloudOff, Download, RotateCcw, Bell, RefreshCw, Send } from 'lucide-react';
import { requestPermission } from '../../lib/notifications';
import { getPushDiagnostics, sendTestPush, subscribeToPush, type PushDiagnostics } from '../../lib/pushSubscription';

const LOCAL_KEYS = [
  'life-rpg-tasks', 'life-rpg-goals', 'life-rpg-habits', 'life-rpg-habit-logs',
  'life-rpg-daily-logs', 'assisy_projects', 'assisy_subprojects', 'assisy_project_tasks',
  'assisy_skill_trees', 'assisy_achievements', 'assisy_user_stats', 'life-rpg-theme',
  'equippedTitle', 'achievement_sounds_enabled', 'planYourDay_lastSeen',
  'assisy_pomodoro_settings', 'assisy_pomodoro_today',
];

interface AccountSettingsProps {
  onClose: () => void;
}

type Section = 'main' | 'password' | 'clearLocal' | 'resetCloud' | 'delete';

export function AccountSettings({ onClose }: AccountSettingsProps) {
  const { user, resetPassword, updatePassword, deleteAccount, signOut } = useAuth();

  const [section, setSection] = useState<Section>('main');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [dangerConfirm, setDangerConfirm] = useState('');
  const [pushDiagnostics, setPushDiagnostics] = useState<PushDiagnostics | null>(null);
  const [pushBusy, setPushBusy] = useState(false);

  const joinedDate = user?.created_at ? new Date(user.created_at).toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric',
  }) : 'Unknown';

  const provider = user?.app_metadata?.provider ?? 'email';

  const refreshPushDiagnostics = useCallback(async () => {
    setPushDiagnostics(await getPushDiagnostics());
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => void refreshPushDiagnostics(), 0);
    return () => window.clearTimeout(timer);
  }, [refreshPushDiagnostics]);

  const handleEnablePush = async () => {
    setPushBusy(true);
    const granted = await requestPermission();
    const bound = granted && await subscribeToPush();
    await refreshPushDiagnostics();
    setPushBusy(false);
    setMessage(bound
      ? { type: 'success', text: 'Notifications are enabled for this account.' }
      : { type: 'error', text: granted ? 'Could not bind this browser to your account.' : 'Notification permission was not granted.' });
  };

  const handleTestPush = async () => {
    setPushBusy(true);
    const sent = await sendTestPush();
    setPushBusy(false);
    setMessage(sent
      ? { type: 'success', text: 'Test notification sent. Delivery can take a few seconds.' }
      : { type: 'error', text: 'Test delivery failed. Refresh diagnostics and check browser or OS notification settings.' });
  };

  const go = (s: Section) => { setSection(s); setMessage(null); setDangerConfirm(''); };

  const handleResetPassword = async () => {
    if (!user?.email) return;
    setLoading(true);
    setMessage(null);
    const { error } = await resetPassword(user.email);
    setLoading(false);
    setMessage(error
      ? { type: 'error', text: error.message }
      : { type: 'success', text: 'Password reset email sent. Check your inbox.' });
  };

  const handleUpdatePassword = async () => {
    if (newPassword.length < 6) {
      setMessage({ type: 'error', text: 'Password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage({ type: 'error', text: 'Passwords do not match.' });
      return;
    }
    setLoading(true);
    setMessage(null);
    const { error } = await updatePassword(newPassword);
    setLoading(false);
    if (error) {
      setMessage({ type: 'error', text: error.message });
    } else {
      setMessage({ type: 'success', text: 'Password updated successfully.' });
      setNewPassword('');
      setConfirmPassword('');
    }
  };

  const handleClearLocalData = () => {
    LOCAL_KEYS.forEach(k => localStorage.removeItem(k));
    setMessage({ type: 'success', text: 'Local data cleared. Reloading...' });
    setTimeout(() => window.location.reload(), 1000);
  };

  const handleResetCloudData = async () => {
    if (dangerConfirm !== 'RESET' || !user?.id) return;
    setLoading(true);
    setMessage(null);
    const { error } = await resetCloudData(user.id);
    setLoading(false);
    if (error) {
      setMessage({ type: 'error', text: error.message });
    } else {
      LOCAL_KEYS.forEach(k => localStorage.removeItem(k));
      setMessage({ type: 'success', text: 'All data reset. Reloading...' });
      setTimeout(() => window.location.reload(), 1000);
    }
  };

  const handleDeleteAccount = async () => {
    if (dangerConfirm !== 'DELETE') return;
    setLoading(true);
    setMessage(null);
    const { error } = await deleteAccount();
    setLoading(false);
    if (error) {
      setMessage({ type: 'error', text: error.message });
    } else {
      LOCAL_KEYS.forEach(k => localStorage.removeItem(k));
      onClose();
      window.location.reload();
    }
  };

  const handleDownloadCloudData = async () => {
    if (!user?.id) return;
    setLoading(true);
    const data = await downloadCloudData(user.id);
    setLoading(false);
    if (!data) {
      setMessage({ type: 'error', text: 'No cloud data found.' });
      return;
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `assisy-cloud-backup-${getLocalDateString()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage({ type: 'success', text: 'Cloud data downloaded.' });
  };

  const itemCls = `w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-colors ${
    'hover:bg-[var(--surface)] text-[var(--ink-secondary)] '
  }`;

  const inputCls = `w-full px-3 py-3 rounded-lg text-sm outline-none border ${
    'bg-[var(--surface)] border-[var(--rule)] text-[var(--ink)] placeholder-[var(--ink-muted)] '
  }`;

  const backBtn = (
    <button onClick={() => go('main')} className={`text-xs font-medium mb-4 text-[var(--action)] hover:text-[var(--action)]  `}>
      &larr; Back
    </button>
  );

  const msgEl = message && (
    <div className={`flex items-center gap-2 px-3 py-3 rounded-lg text-xs ${
      message.type === 'success'
        ? 'bg-[var(--success-soft)] text-[var(--success)]  '
        : 'bg-[var(--danger-soft)] text-[var(--danger)]  '
    }`}>
      {message.type === 'success' ? <Check size={14} /> : <AlertTriangle size={14} />}
      {message.text}
    </div>
  );

  // ---------- PASSWORD ----------
  if (section === 'password') {
    return (
      <div className="p-6 space-y-4">
        {backBtn}
        <SectionHeader icon={Lock} title="Change Password" color="violet" />
        {provider === 'google' ? (
          <p className={`text-sm text-[var(--ink-muted)] `}>
            You signed in with Google. Password management is handled through your Google account.
          </p>
        ) : (
          <>
            <div>
              <label className={`block text-xs font-medium mb-2 text-[var(--ink-muted)] `}>New Password</label>
              <input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Min 6 characters" className={inputCls} />
            </div>
            <div>
              <label className={`block text-xs font-medium mb-2 text-[var(--ink-muted)] `}>Confirm Password</label>
              <input type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Repeat password" className={inputCls} />
            </div>
            {msgEl}
            <button onClick={handleUpdatePassword} disabled={loading} className="w-full btn-primary py-3 rounded-full text-sm font-medium disabled:opacity-50">
              {loading ? 'Updating...' : 'Update Password'}
            </button>
            <div className={`text-center text-[var(--ink-muted)] `}>
              <span className="text-xs">or </span>
              <button onClick={handleResetPassword} disabled={loading} className={`text-xs font-medium text-[var(--action)] hover:text-[var(--action)]  `}>
                send a reset email instead
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  // ---------- CLEAR LOCAL ----------
  if (section === 'clearLocal') {
    return (
      <div className="p-6 space-y-4">
        {backBtn}
        <SectionHeader icon={CloudOff} title="Clear Local Data" color="amber" />
        <p className={`text-sm text-[var(--ink-muted)] `}>
          Removes all data stored in this browser (tasks, goals, habits, projects, settings).
          {user ? ' Your cloud data will not be affected.' : ' This cannot be undone.'}
        </p>
        {hasLocalData() ? (
          <>
            {msgEl}
            <button onClick={handleClearLocalData} className={`w-full py-3 rounded-lg text-sm font-medium bg-[var(--warning-soft)] text-[var(--warning)] hover:bg-[var(--warning-soft)]   `}>
              Clear local data
            </button>
          </>
        ) : (
          <p className={`text-sm italic text-[var(--ink-muted)] `}>No local data found.</p>
        )}
      </div>
    );
  }

  // ---------- RESET CLOUD ----------
  if (section === 'resetCloud') {
    return (
      <div className="p-6 space-y-4">
        {backBtn}
        <SectionHeader icon={RotateCcw} title="Reset Cloud Data" color="orange" />
        <div className={`px-3 py-3 rounded-lg text-xs bg-[var(--warning-soft)] text-[var(--warning)]  `}>
          <p className="font-medium">This will erase all your cloud data.</p>
          <p className="mt-1 opacity-80">All tasks, goals, habits, projects, achievements, and settings stored in the cloud will be permanently deleted. Local browser data will also be cleared.</p>
        </div>
        <div>
          <label className={`block text-xs font-medium mb-2 text-[var(--ink-muted)] `}>
            Type <span className="font-mono font-bold">RESET</span> to confirm
          </label>
          <input type="text" value={dangerConfirm} onChange={e => setDangerConfirm(e.target.value)} placeholder="RESET" className={inputCls} />
        </div>
        {msgEl}
        <button
          onClick={handleResetCloudData}
          disabled={dangerConfirm !== 'RESET' || loading}
          className={`w-full py-3 rounded-lg text-sm font-medium disabled:opacity-30 bg-[var(--warning-soft)] text-[var(--warning)] hover:bg-[var(--warning-soft)]   `}
        >
          {loading ? 'Resetting...' : 'Reset All Cloud Data'}
        </button>
      </div>
    );
  }

  // ---------- DELETE ACCOUNT ----------
  if (section === 'delete') {
    return (
      <div className="p-6 space-y-4">
        {backBtn}
        <SectionHeader icon={Trash2} title="Delete Account" color="red" />
        <div className={`px-3 py-3 rounded-lg text-xs bg-[var(--danger-soft)] text-[var(--danger)]  `}>
          <p className="font-medium">This action cannot be undone.</p>
          <p className="mt-1 opacity-80">All your cloud data will be permanently deleted and you will be signed out. Your account will need to be re-created.</p>
        </div>
        <div>
          <label className={`block text-xs font-medium mb-2 text-[var(--ink-muted)] `}>
            Type <span className="font-mono font-bold">DELETE</span> to confirm
          </label>
          <input type="text" value={dangerConfirm} onChange={e => setDangerConfirm(e.target.value)} placeholder="DELETE" className={inputCls} />
        </div>
        {msgEl}
        <button
          onClick={handleDeleteAccount}
          disabled={dangerConfirm !== 'DELETE' || loading}
          className={`w-full py-3 rounded-lg text-sm font-medium disabled:opacity-30 bg-[var(--danger-soft)] text-[var(--danger)] hover:bg-[var(--danger-soft)]   `}
        >
          {loading ? 'Deleting...' : 'Permanently Delete Account'}
        </button>
      </div>
    );
  }

  // ---------- MAIN ----------
  return (
    <div className="p-6 space-y-4">
      {/* Profile card */}
      <div className={`flex items-center gap-3 p-4 rounded-xl bg-[var(--surface)]`}>
        {user?.user_metadata?.avatar_url ? (
          <img src={user.user_metadata.avatar_url} alt="" className="w-12 h-12 rounded-full object-cover" referrerPolicy="no-referrer" />
        ) : (
          <div className="w-12 h-12 rounded-full bg-[var(--fill)] flex items-center justify-center text-[var(--fill-ink)] text-lg font-bold">
            {(user?.email?.[0] ?? '?').toUpperCase()}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className={`font-medium truncate text-[var(--ink)]`}>
            {user?.user_metadata?.full_name || user?.email}
          </p>
          {user?.user_metadata?.full_name && (
            <p className={`text-xs truncate text-[var(--ink-muted)] `}>{user.email}</p>
          )}
          <div className={`flex items-center gap-3 mt-1 text-xs text-[var(--ink-muted)] `}>
            <span className="flex items-center gap-1">
              <Mail size={10} /> {provider === 'google' ? 'Google' : 'Email'}
            </span>
            <span>Joined {joinedDate}</span>
          </div>
        </div>
      </div>

      <div className={`p-4 rounded-xl bg-[var(--surface)]`}>
        <SyncStatusDetail />
      </div>

      <div>
        <p className={`text-xs font-semibold mb-1 px-4 text-[var(--ink-muted)] `}>Notifications</p>
        <div className="rounded-xl bg-[var(--surface)] p-4">
          <div className="flex items-start gap-3">
            <Bell size={16} className="mt-1 text-[var(--action)]" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-[var(--ink-secondary)] ">
                {pushDiagnostics?.serverBound ? 'Push delivery ready' : 'Push delivery needs attention'}
              </p>
              <p className="mt-1 text-xs text-[var(--ink-muted)] ">
                Permission: {pushDiagnostics?.permission ?? 'checking'} · Service worker: {pushDiagnostics?.serviceWorkerReady ? 'ready' : 'not ready'} · Account binding: {pushDiagnostics?.serverBound ? 'ready' : 'missing'}
              </p>
              {pushDiagnostics?.error && <p className="mt-1 text-xs text-[var(--danger)]">{pushDiagnostics.error}</p>}
            </div>
            <button type="button" onClick={() => void refreshPushDiagnostics()} aria-label="Refresh notification diagnostics" className="rounded-lg p-2 text-[var(--ink-muted)] hover:bg-[var(--surface-subtle)]">
              <RefreshCw size={14} />
            </button>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {!pushDiagnostics?.serverBound && (
              <button type="button" disabled={pushBusy || !user} onClick={handleEnablePush} className="min-h-10 rounded-lg bg-[var(--action)] px-3 text-xs font-semibold text-[var(--action-ink)] disabled:opacity-50">
                Enable notifications
              </button>
            )}
            <button type="button" disabled={pushBusy || !pushDiagnostics?.serverBound} onClick={handleTestPush} className="min-h-10 rounded-lg border border-[var(--rule)] px-3 text-xs font-semibold text-[var(--ink-secondary)] disabled:opacity-50 ">
              <Send size={13} className="mr-1 inline" /> Send test
            </button>
          </div>
        </div>
      </div>

      {/* Security */}
      {provider !== 'google' && (
        <div>
          <p className={`text-xs font-semibold mb-1 px-4 text-[var(--ink-muted)] `}>Security</p>
          <button onClick={() => go('password')} className={itemCls}>
            <Lock size={16} className={'text-[var(--ink-muted)] '} />
            Change Password
          </button>
        </div>
      )}

      {/* Data */}
      <div>
        <p className={`text-xs font-semibold mb-1 px-4 text-[var(--ink-muted)] `}>Data</p>
        <div className="space-y-1">
          <button onClick={handleDownloadCloudData} disabled={loading} className={itemCls}>
            <Download size={16} className={'text-[var(--ink-muted)] '} />
            Download Cloud Backup
          </button>
          <button onClick={() => go('clearLocal')} className={itemCls}>
            <Database size={16} className={'text-[var(--ink-muted)] '} />
            Clear Local Data
          </button>
          <button onClick={() => go('resetCloud')} className={`${itemCls} !text-[var(--warning)] dark:!text-[var(--warning)]`}>
            <RotateCcw size={16} />
            Reset Cloud Data
          </button>
        </div>
      </div>

      {/* Danger zone */}
      <div>
        <p className={`text-xs font-semibold mb-1 px-4 text-[var(--danger)] `}>Danger Zone</p>
        <button onClick={() => go('delete')} className={`${itemCls} !text-[var(--danger)] dark:!text-[var(--danger)]`}>
          <Trash2 size={16} />
          Delete Account
        </button>
      </div>

      {/* Sign out */}
      <div className={`pt-3 border-t border-[var(--rule)]`}>
        <button onClick={() => { signOut(); onClose(); }} className={`${itemCls} !text-[var(--ink-muted)] dark:!text-[var(--ink-muted)]`}>
          <User size={16} />
          Sign Out
        </button>
      </div>

      {msgEl}
    </div>
  );
}

function SectionHeader({ icon: Icon, title, color }: { icon: typeof Lock; title: string; color: string; }) {
  const colorMap: Record<string, { bg: string; text: string }> = {
    violet: { bg: 'bg-[var(--action-soft)] ', text: 'text-[var(--action)] ' },
    amber: { bg: 'bg-[var(--warning-soft)] ', text: 'text-[var(--warning)] ' },
    orange: { bg: 'bg-[var(--warning-soft)] ', text: 'text-[var(--warning)] ' },
    red: { bg: 'bg-[var(--danger-soft)] ', text: 'text-[var(--danger)] ' },
  };
  const c = colorMap[color] ?? colorMap.violet;
  return (
    <div className="flex items-center gap-3 mb-2">
      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${c.bg}`}>
        <Icon className={`w-4 h-4 ${c.text}`} />
      </div>
      <h3 className={`font-semibold text-[var(--ink)]`}>{title}</h3>
    </div>
  );
}
