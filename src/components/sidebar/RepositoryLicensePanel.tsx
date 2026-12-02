import { localizeError } from '@/shared/utilityMessages';
import React from 'react';
import { useRepositoryContext, useUIContext } from '@/contexts/AppStateContext';
import { useI18n } from '@/i18n';
import { gitClient } from '@/services/gitClient';
import { readCurrentResource } from '@/data/readCurrentResource';
import { buildLicenseDocuments, getLicenseTemplateRequirements, LICENSE_TEMPLATE_OPTIONS, type LicenseTemplateId } from '@/shared/licenseTemplates';
import { RepoCard, RepoCardContent, RepoCardHeader } from './RepoCard';

const LICENSE_FILE_CANDIDATES = ['LICENSE', 'LICENSE.md', 'license', 'license.md', 'COPYING'];
const NOTICE_FILE_CANDIDATES = ['NOTICE', 'NOTICE.md', 'notice', 'notice.md'];

type RepositoryLicensePanelProps = {
  repoPath: string;
};

const getRepositoryName = (repoPath: string): string =>
  repoPath
    .replace(/[\\/]+$/, '')
    .split(/[\\/]/)
    .filter(Boolean)
    .pop() || '';

export const RepositoryLicensePanel: React.FC<RepositoryLicensePanelProps> = ({ repoPath }) => {
  const { t } = useI18n();
  const { setConfirmDialog } = useUIContext();
  const { onToast, triggerRefresh } = useRepositoryContext();
  const [collapsed, setCollapsed] = React.useState(false);
  const [license, setLicense] = React.useState<Exclude<LicenseTemplateId, 'none'>>('MIT');
  const [copyrightHolder, setCopyrightHolder] = React.useState('');
  const [programNameDraft, setProgramName] = React.useState<string | null>(null);
  const programName = programNameDraft ?? (getRepositoryName(repoPath) || t('ui.inputExamples.programName'));
  const [programDescription, setProgramDescription] = React.useState('');
  const [existingLicenseFile, setExistingLicenseFile] = React.useState<string | null>(null);
  const [existingNoticeFile, setExistingNoticeFile] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [applying, setApplying] = React.useState(false);
  const licenseCheckGenerationRef = React.useRef(0);
  const currentRepoPathRef = React.useRef(repoPath);
  const autoCollapsedRepositoryRef = React.useRef<string | null>(null);
  // Update during render so a response from the previous repository can never
  // win the render-to-effect gap while the selected repository is changing.
  currentRepoPathRef.current = repoPath;

  React.useEffect(() => {
    licenseCheckGenerationRef.current += 1;
    setProgramName(null);
    setProgramDescription('');
    setCollapsed(false);
    setExistingLicenseFile(null);
    setExistingNoticeFile(null);
    setLoading(true);
    autoCollapsedRepositoryRef.current = null;
  }, [repoPath]);

  const refreshLicensePresence = React.useCallback(
    async (requestedRepoPath = repoPath) => {
      if (requestedRepoPath !== currentRepoPathRef.current) return;
      const generation = licenseCheckGenerationRef.current + 1;
      licenseCheckGenerationRef.current = generation;
      if (!gitClient.isAvailable()) {
        if (currentRepoPathRef.current === requestedRepoPath) setLoading(false);
        return;
      }
      const isCurrent = () => licenseCheckGenerationRef.current === generation && currentRepoPathRef.current === requestedRepoPath;
      const findExistingFile = async (candidates: string[]): Promise<string | null> => {
        for (const filePath of candidates) {
          const result = await readCurrentResource(() => gitClient.readRepoFile(filePath, requestedRepoPath), isCurrent);
          if (!result) return null;
          if (result.success) return filePath;
          // A missing candidate is expected; permission, authorization, and
          // filesystem errors are not evidence that no license exists.
          if (result.error && !/(?:\bENOENT\b|no such file|not found)/i.test(result.error)) throw new Error(result.error);
        }
        return null;
      };

      setLoading(true);
      try {
        const licenseFile = await findExistingFile(LICENSE_FILE_CANDIDATES);
        if (!isCurrent()) return;
        const noticeFile = await findExistingFile(NOTICE_FILE_CANDIDATES);
        if (!isCurrent()) return;
        setExistingLicenseFile(licenseFile);
        setExistingNoticeFile(noticeFile);
        if (licenseFile && autoCollapsedRepositoryRef.current !== requestedRepoPath) {
          setCollapsed(true);
          autoCollapsedRepositoryRef.current = requestedRepoPath;
        }
      } catch (loadError: unknown) {
        if (!isCurrent()) return;
        setExistingLicenseFile(null);
        setExistingNoticeFile(null);
        onToast(loadError instanceof Error ? localizeError(loadError, t) : t('ui.repositoryLicensePanel.couldNotCheckTheLicense'), true);
      } finally {
        if (isCurrent()) setLoading(false);
      }
    },
    [onToast, repoPath, t],
  );

  React.useEffect(() => {
    void refreshLicensePresence(repoPath);
    return () => {
      licenseCheckGenerationRef.current += 1;
    };
  }, [refreshLicensePresence, repoPath]);

  const requirements = getLicenseTemplateRequirements(license);
  const requiresApplicationNotice = requirements.createsApplicationNotice;

  const writeLicense = async () => {
    const repoAtWrite = repoPath;
    if (!gitClient.isAvailable() || applying || currentRepoPathRef.current !== repoAtWrite) return;
    const existingLicenseAtWrite = existingLicenseFile;
    const existingNoticeAtWrite = existingNoticeFile;
    let documents: ReturnType<typeof buildLicenseDocuments>;
    try {
      documents = buildLicenseDocuments(license, { copyrightHolder, programName, programDescription });
    } catch (templateError: unknown) {
      onToast(templateError instanceof Error ? localizeError(templateError, t) : t('ui.repositoryLicensePanel.couldNotCreateTheLicenseTemplate'), true);
      return;
    }

    const licenseDocument = documents.find((document) => document.path === 'LICENSE');
    const noticeDocument = documents.find((document) => document.path === 'NOTICE');
    if (!licenseDocument) return;

    setApplying(true);
    let licenseWritten = false;
    try {
      const targetPath = existingLicenseAtWrite || 'LICENSE';
      const licenseResult = await gitClient.writeRepoFile(targetPath, licenseDocument.content, repoAtWrite);
      if (!licenseResult.success) {
        onToast(licenseResult.error || t('ui.repositoryLicensePanel.couldNotSaveTheLicense'), true);
        return;
      }
      licenseWritten = true;

      let noticeAction: 'created' | 'updated' | 'removed' | null = null;
      if (noticeDocument) {
        const noticeResult = await gitClient.writeRepoFile(existingNoticeAtWrite || 'NOTICE', noticeDocument.content, repoAtWrite);
        if (!noticeResult.success) {
          triggerRefresh();
          void refreshLicensePresence(repoAtWrite);
          onToast(noticeResult.error || t('ui.repositoryLicensePanel.licenseWasSavedButNoticeCouldNot'), true);
          return;
        }
        noticeAction = existingNoticeAtWrite ? 'updated' : 'created';
      } else if (existingNoticeAtWrite) {
        const noticeDeleteResult = await gitClient.deleteRepoFile(existingNoticeAtWrite, repoAtWrite);
        if (!noticeDeleteResult.success) {
          triggerRefresh();
          void refreshLicensePresence(repoAtWrite);
          onToast(noticeDeleteResult.error || t('ui.repositoryLicensePanel.licenseWasSavedButTheOldNotice'), true);
          return;
        }
        noticeAction = 'removed';
      }

      triggerRefresh();
      void refreshLicensePresence(repoAtWrite);
      onToast(
        noticeAction === 'created'
          ? t('ui.repositoryLicensePanel.licenseAndNoticeWereSaved')
          : noticeAction === 'updated'
            ? t('ui.repositoryLicensePanel.licenseAndNoticeWereUpdated')
            : noticeAction === 'removed'
              ? t('ui.repositoryLicensePanel.licenseWasUpdatedAndNoticeRemoved')
              : existingLicenseAtWrite
                ? t('ui.repositoryLicensePanel.existingLicenseAtWriteWasReplaced', { existingLicenseAtWrite })
                : t('ui.repositoryLicensePanel.licenseWasAdded'),
        false,
      );
    } catch (writeError: unknown) {
      if (licenseWritten) {
        triggerRefresh();
        void refreshLicensePresence(repoAtWrite);
      }
      onToast(writeError instanceof Error ? localizeError(writeError, t) : t('ui.repositoryLicensePanel.couldNotSaveTheLicense'), true);
    } finally {
      setApplying(false);
    }
  };

  const requestWriteLicense = () => {
    if (existingLicenseFile) {
      setConfirmDialog({
        variant: 'confirm',
        title: t('ui.repositoryLicensePanel.replaceLicense'),
        message: t('ui.repositoryLicensePanel.existingLicenseFileAlreadyExistsTheSelectedLicenseTemplate', { existingLicenseFile }),
        contextItems: [
          { label: t('ui.repositoryLicensePanel.file'), value: existingLicenseFile },
          { label: t('ui.repositoryLicensePanel.newTemplate'), value: LICENSE_TEMPLATE_OPTIONS.find((option) => option.value === license)?.label || license },
          ...(requiresApplicationNotice
            ? [
                {
                  label: t('ui.repositoryLicensePanel.applicationNotice'),
                  value: existingNoticeFile ? t('ui.repositoryLicensePanel.existingNoticeFileWillBeUpdated', { existingNoticeFile }) : 'NOTICE',
                },
              ]
            : existingNoticeFile
              ? [
                  {
                    label: t('ui.repositoryLicensePanel.oldApplicationNotice'),
                    value: t('ui.repositoryLicensePanel.existingNoticeFileWillBeRemoved', { existingNoticeFile }),
                  },
                ]
              : []),
        ],
        irreversible: false,
        consequences: t('ui.repositoryLicensePanel.unsavedLocalChangesInAffectedLicenseAnd'),
        confirmLabel: t('ui.repositoryLicensePanel.replaceLicense2'),
        onConfirm: writeLicense,
      });
      return;
    }
    void writeLicense();
  };

  const cannotSubmit =
    loading ||
    applying ||
    (requirements.requiresCopyrightHolder && !copyrightHolder.trim()) ||
    (requirements.requiresProgramName && !programName.trim()) ||
    (requirements.requiresProgramDescription && !programDescription.trim());

  const summary = loading
    ? t('ui.repositoryLicensePanel.checkingLicense')
    : existingLicenseFile
      ? t('ui.repositoryLicensePanel.presentExistingLicenseFile', { existingLicenseFile })
      : t('ui.repositoryLicensePanel.noLicenseFile');

  return (
    <RepoCard className="repo-license-card">
      <RepoCardHeader
        title={t('ui.repositoryLicensePanel.license')}
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((value) => !value)}
        toggleTitle={collapsed ? t('ui.repositoryLicensePanel.showLicense') : t('ui.repositoryLicensePanel.collapseLicense')}
        actions={<span className={`repo-license-indicator ${existingLicenseFile ? 'is-present' : 'is-missing'}`} title={summary} />}
      />
      {!collapsed && (
        <RepoCardContent className="repo-form-stack repo-license-content">
          <div className="repo-license-summary">{summary}</div>
          <label className="repo-form-label">
            {t('ui.repositoryLicensePanel.template')}
            <select
              className="repo-filter-input"
              value={license}
              onChange={(event) => setLicense(event.target.value as Exclude<LicenseTemplateId, 'none'>)}
              disabled={loading || applying}
            >
              {LICENSE_TEMPLATE_OPTIONS.filter((option) => option.value !== 'none').map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          {requirements.requiresCopyrightHolder && (
            <label className="repo-form-label">
              {t('ui.repositoryLicensePanel.copyrightHolder')}
              <input
                className="repo-filter-input"
                value={copyrightHolder}
                onChange={(event) => setCopyrightHolder(event.target.value)}
                placeholder={t('ui.repositoryLicensePanel.nameOrOrganization')}
                disabled={loading || applying}
              />
            </label>
          )}
          {requirements.requiresProgramName && (
            <label className="repo-form-label">
              {t('ui.repositoryLicensePanel.programName')}
              <input
                className="repo-filter-input"
                value={programName}
                onChange={(event) => setProgramName(event.target.value)}
                disabled={loading || applying}
              />
            </label>
          )}
          {requirements.requiresProgramDescription && (
            <label className="repo-form-label">
              {t('ui.repositoryLicensePanel.shortProgramDescription')}
              <input
                className="repo-filter-input"
                value={programDescription}
                onChange={(event) => setProgramDescription(event.target.value)}
                placeholder={t('ui.repositoryLicensePanel.whatDoesThisProgramDo')}
                disabled={loading || applying}
              />
            </label>
          )}
          {requiresApplicationNotice && (
            <div className="repo-license-help">
              {existingNoticeFile
                ? t('ui.repositoryLicensePanel.existingNoticeFileWillBeUpdatedWithTheCopyright', { existingNoticeFile })
                : t('ui.repositoryLicensePanel.alsoCreatesNoticeWithTheCompletedApplication')}
            </div>
          )}
          <button className="staging-tool-btn repo-license-submit" onClick={requestWriteLicense} disabled={cannotSubmit}>
            {applying
              ? t('ui.repositoryLicensePanel.savingLicense')
              : existingLicenseFile
                ? t('ui.repositoryLicensePanel.replaceLicense2')
                : t('ui.repositoryLicensePanel.addLicense')}
          </button>
        </RepoCardContent>
      )}
    </RepoCard>
  );
};
