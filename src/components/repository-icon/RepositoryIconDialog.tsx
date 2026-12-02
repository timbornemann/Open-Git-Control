import { localizeError } from '@/shared/utilityMessages';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Image, RefreshCw } from 'lucide-react';
import { useI18n } from '@/i18n';
import { DialogFrame } from '@/components/DialogFrame';
import { DialogContext } from '@/components/DialogSections';
import { Button } from '@/components/ui/Button';
import { useRepositoryIcon } from './useRepositoryIcon';
import { RepositoryIconCandidate } from './RepositoryIconCandidate';
import { repositoryIconsClient } from '@/services/repositoryIconsClient';
import { loadRepositoryIconPreview } from '@/services/repositoryIconPreview';
import { publishRepositoryIcon, refreshRepositoryIcon } from '@/data/repositoryIcons';
import type { RepositoryIconMode } from '@/shared/repositoryIcons';
import { REPOSITORY_ICON_DIALOG_EVENT } from './repositoryIconDialogEvents';
import '@/styles/repository-icons.css';

export function RepositoryIconDialogHost() {
  const [repoPath, setRepoPath] = useState<string | null>(null);
  useEffect(() => {
    const open = (event: Event) => {
      const path = (event as CustomEvent<unknown>).detail;
      if (typeof path === 'string' && path) setRepoPath(path);
    };
    window.addEventListener(REPOSITORY_ICON_DIALOG_EVENT, open);
    return () => window.removeEventListener(REPOSITORY_ICON_DIALOG_EVENT, open);
  }, []);
  return repoPath ? (
    <RepositoryIconDialog key={repoPath} repoPath={repoPath} onClose={() => setRepoPath((current) => (current === repoPath ? null : current))} />
  ) : null;
}
export function RepositoryIconDialog({ repoPath, onClose }: { repoPath: string; onClose: () => void }) {
  const { t } = useI18n();
  const state = useRepositoryIcon(repoPath);
  const [mode, setMode] = useState<RepositoryIconMode>('auto');
  const [selected, setSelected] = useState<string | null>(null);
  const [extra, setExtra] = useState<string[]>([]);
  const [limit, setLimit] = useState(50);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const baseVersion = useRef<string | null>(null);
  const active = useRef(true);
  const running = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!state || baseVersion.current) return;
    baseVersion.current = state.selectionVersion;
    setMode(state.mode);
    setSelected(state.manualPath || state.thumbnail?.path || null);
  }, [state]);
  useEffect(() => {
    if (state) setLoadError(null);
  }, [state]);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  useEffect(() => {
    let mounted = true;
    void refreshRepositoryIcon(repoPath).catch((failure) => {
      if (mounted) setLoadError(failure instanceof Error ? localizeError(failure, t) : String(failure));
    });
    return () => {
      mounted = false;
    };
  }, [repoPath, t]);
  const close = () => {
    if (!active.current) return;
    // Invalidate local work before notifying the host. Native pickers, image
    // decoders and IPC replies can finish after this dialog has been dismissed.
    active.current = false;
    closeRef.current();
  };
  const run = async (operation: () => Promise<void>) => {
    if (!active.current || running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await operation();
    } catch (failure) {
      if (active.current) setError(failure instanceof Error ? localizeError(failure, t) : t('ui.repositoryIconDialog.logoCouldNotBeLoaded'));
    } finally {
      running.current = false;
      if (active.current) setBusy(false);
    }
  };
  const save = () =>
    run(async () => {
      if (!baseVersion.current) throw new Error(t('ui.repositoryIconDialog.repositoryIsStillLoading'));
      if (mode === 'manual') {
        if (!selected) throw new Error(t('ui.repositoryIconDialog.chooseAnImageFile'));
        await loadRepositoryIconPreview(repoPath, selected);
      }
      if (!active.current) return;
      const result = await repositoryIconsClient.choose(repoPath, {
        mode,
        ...(mode === 'manual' && selected ? { path: selected } : {}),
        expectedSelectionVersion: baseVersion.current,
      });
      if (!result.success) throw new Error(result.error || t('ui.repositoryIconDialog.logoCouldNotBeSaved'));
      if (active.current) {
        publishRepositoryIcon(result.data);
        close();
      }
    });
  const browse = () =>
    run(async () => {
      const result = await repositoryIconsClient.selectFile(repoPath);
      if (!result.success) throw new Error(result.error || t('ui.repositoryIconDialog.couldNotChooseAnImage'));
      if (active.current && result.data) {
        const path = result.data;
        setExtra((previous) => [...new Set([...previous, path])]);
        setSelected(path);
        setMode('manual');
      }
    });
  const candidates = [...new Set([...(selected ? [selected] : []), ...extra, ...(state?.candidates || [])])];
  return createPortal(
    <DialogFrame
      open
      title={t('ui.repositoryIconDialog.repositoryLogo')}
      className="dialog-decision repository-icon-dialog"
      onClose={close}
      onConfirm={() => void save()}
      confirmLabel={t('ui.common.save')}
      confirmDisabled={busy || !state}
    >
      <DialogContext items={[{ label: t('ui.common.repository'), value: repoPath }]} />
      <fieldset disabled={busy} className="repository-icon-modes">
        <legend>{t('ui.repositoryIconDialog.display')}</legend>
        <label data-tutorial="repo-icon-auto">
          <input type="radio" name="repository-icon-mode" checked={mode === 'auto'} onChange={() => setMode('auto')} />{' '}
          {t('ui.repositoryIconDialog.chooseAutomatically')}
        </label>
        <label data-tutorial="repo-icon-manual">
          <input type="radio" name="repository-icon-mode" checked={mode === 'manual'} onChange={() => setMode('manual')} />{' '}
          {t('ui.repositoryIconDialog.chooseImage')}
        </label>
        <label data-tutorial="repo-icon-initials">
          <input type="radio" name="repository-icon-mode" checked={mode === 'initials'} onChange={() => setMode('initials')} />{' '}
          {t('ui.repositoryIconDialog.useInitials')}
        </label>
      </fieldset>
      <div className="repository-icon-dialog__actions">
        <Button icon={<Image size={14} aria-hidden="true" />} data-tutorial="repo-icon-browse" disabled={busy} onClick={() => void browse()}>
          {t('ui.repositoryIconDialog.chooseAnotherImageInTheRepository')}
        </Button>
        <Button
          variant="ghost"
          icon={<RefreshCw size={14} aria-hidden="true" />}
          data-tutorial="repo-icon-rescan"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await refreshRepositoryIcon(repoPath, true);
            })
          }
        >
          {t('ui.repositoryIconDialog.searchAgain')}
        </Button>
      </div>
      {(error || loadError || state?.error) && (
        <p role="alert" className="repository-icon-dialog__error">
          {error || loadError || state?.error}
        </p>
      )}
      {state?.limited && <p>{t('ui.repositoryIconDialog.theAutomaticSearchWasLimitedUseThe')}</p>}
      <div className="repository-icon-candidates" aria-busy={busy || state?.status === 'scanning'}>
        {candidates.slice(0, limit).map((path) => (
          <RepositoryIconCandidate
            key={path}
            repoPath={repoPath}
            path={path}
            selected={mode === 'manual' && selected === path}
            onSelect={() => {
              if (!busy) {
                setSelected(path);
                setMode('manual');
              }
            }}
          />
        ))}
        {!candidates.length && (
          <p>
            {!error && !loadError && (state?.status === 'scanning' || !state)
              ? t('ui.repositoryIconDialog.searchingForImages')
              : t('ui.repositoryIconDialog.noMatchingLogoFoundYouCanChoose')}
          </p>
        )}
      </div>
      {candidates.length > limit && (
        <Button variant="ghost" onClick={() => setLimit((previous) => previous + 50)}>
          {t('ui.repositoryIconDialog.showMoreImages')}
        </Button>
      )}
    </DialogFrame>,
    document.body,
  );
}
