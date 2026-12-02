import React, { useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useI18n } from '@/i18n';
import { githubClient } from '@/legacy/github/githubClient';
import type { GithubCreateRepositoryWithReadmeDto } from '@/types/githubDtos';

type Props = {
  onClose: () => void;
  onCreated: (result: GithubCreateRepositoryWithReadmeDto) => void;
};

export const GithubCreateRepoDialog: React.FC<Props> = ({ onClose, onCreated }) => {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isPrivate, setIsPrivate] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLFormElement>(null);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLFormElement>) => {
    if (event.key === 'Escape' && !submitting) {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = [...(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled)') || [])];
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim() || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await githubClient.createRepositoryWithReadme(name.trim(), description.trim(), isPrivate);
      if (!result.success) throw new Error(result.error || t('ui.githubCreateRepoDialog.repositoryCouldNotBeCreated'));
      onCreated(result.data);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="github-dialog-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <form
        ref={dialogRef}
        className="github-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="github-create-title"
        onKeyDown={handleKeyDown}
        onSubmit={(event) => void submit(event)}
      >
        <div className="github-dialog__head">
          <div>
            <span className="github-workspace__eyebrow">GITHUB</span>
            <h2 id="github-create-title">{t('ui.githubCreateRepoDialog.newRemoteRepository')}</h2>
          </div>
          <button type="button" className="icon-btn" aria-label={t('ui.common.close')} onClick={onClose}>
            <X size={18} />
          </button>
        </div>
        <p>{t('ui.githubCreateRepoDialog.theRepositoryWillBeCreatedInYour')}</p>
        <label>
          {t('ui.githubCreateRepoDialog.repositoryName')}
          <input
            autoFocus
            required
            maxLength={100}
            pattern="[A-Za-z0-9._-]+"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('ui.inputExamples.projectName')}
          />
        </label>
        <label>
          {t('ui.common.description')}
          <textarea
            rows={3}
            maxLength={350}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={t('ui.githubCreateRepoDialog.whatIsThisProjectAbout')}
          />
        </label>
        <fieldset>
          <legend>{t('ui.githubCreateRepoDialog.visibility')}</legend>
          <label>
            <input type="radio" checked={isPrivate} onChange={() => setIsPrivate(true)} /> {t('ui.githubCreateRepoDialog.private')}
          </label>
          <label>
            <input type="radio" checked={!isPrivate} onChange={() => setIsPrivate(false)} /> {t('ui.githubCreateRepoDialog.public')}
          </label>
        </fieldset>
        {error && (
          <p className="github-workspace__error" role="alert">
            {error}
          </p>
        )}
        <div className="github-dialog__actions">
          <button type="button" onClick={onClose} disabled={submitting}>
            {t('ui.common.cancel')}
          </button>
          <button className="github-workspace__primary" type="submit" disabled={!name.trim() || submitting}>
            {submitting ? t('ui.githubCreateRepoDialog.creating') : t('ui.githubCreateRepoDialog.createRepository')}
          </button>
        </div>
      </form>
    </div>
  );
};
