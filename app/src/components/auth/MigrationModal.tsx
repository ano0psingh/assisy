import { useEffect } from 'react';
import { X } from 'lucide-react';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { setOverlayEnvironment } from '../../lib/overlayEnvironment';
import { hasLocalData, migrateLocalToCloud } from '../../store/cloudStore';
import { IconButton } from '../ui';

interface MigrationModalProps {
  isOpen: boolean;
  onClose: () => void;
  userId: string;
  onMigrated: () => void;
}

export function MigrationModal({ isOpen, onClose, userId, onMigrated }: MigrationModalProps) {
  const visible = isOpen && hasLocalData();
  const dialogRef = useDialogFocus<HTMLDivElement>(visible);

  useEffect(() => {
    if (!visible) return;
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    setOverlayEnvironment(true);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      setOverlayEnvironment(false);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [visible, onClose]);

  if (!visible) return null;

  const handleMigrate = async () => {
    const { error } = await migrateLocalToCloud(userId, true);
    if (!error) {
      onMigrated();
      onClose();
      window.location.reload();
    }
  };

  const handleSkip = () => {
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[var(--surface-overlay)]" onClick={handleSkip} />
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Import local data" tabIndex={-1} className="relative max-h-full w-full max-w-sm overflow-y-auto rounded-[2rem] bg-[var(--surface-raised)] text-[var(--ink)] shadow-[var(--shadow-elevated)] outline-none">
        <div className="flex items-start justify-between gap-4 px-6 pt-6">
          <h2 className="text-3xl">Bring your data along?</h2>
          <IconButton
            icon={X}
            label="Close"
            size="lg"
            onClick={handleSkip}
          />
        </div>
        <div className="p-6 space-y-4">
          <p className="text-[var(--ink-muted)]">
            This device already has tasks, goals, habits or projects on it. Import them to your account to see them everywhere.
          </p>
          <div className="flex gap-2">
            <button
              onClick={handleMigrate}
              className="btn-primary min-h-12 flex-1 rounded-full font-semibold"
            >
              Import
            </button>
            <button
              onClick={handleSkip}
              className="min-h-12 flex-1 rounded-full bg-[var(--surface-inset)] font-semibold text-[var(--ink)]"
            >
              Skip
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
