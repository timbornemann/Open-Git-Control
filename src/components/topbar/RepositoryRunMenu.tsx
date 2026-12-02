import React from 'react';
import { ChevronDown, Play, Square } from 'lucide-react';
import { useI18n } from '@/i18n';
import { REPOSITORY_RUN_ACTION_IDS, type RepositoryRunActionId, type RepositoryRunConfigStateDto, type RepositoryRunStateDto } from '@/types/repositoryRun';
import { runProgramLabel, getRepositoryRunPrerequisiteIssues } from '@/shared/repositoryRunPrerequisites';

type Props = {
  activeRepo: string | null;
  activeRunConfig: RepositoryRunConfigStateDto | null;
  repositoryRun: RepositoryRunStateDto | null;
  hasUnreadResult: boolean;
  open: boolean;
  setOpen: (open: boolean) => void;
  onStart: (action: RepositoryRunActionId) => Promise<boolean>;
  onStop: () => Promise<boolean>;
  onOpenConsole: () => void;
  onOpenSettings: () => void;
};

type MenuItemsProps = Pick<Props, 'activeRunConfig' | 'repositoryRun' | 'onStart' | 'onStop' | 'onOpenConsole' | 'onOpenSettings'> & {
  onClose: () => void;
};

const actionLabels: Record<RepositoryRunActionId, string> = { run: 'Run', test: 'Test', format: 'Format', start: 'Start', build: 'Build' };

export const RepositoryRunMenuItems: React.FC<MenuItemsProps> = ({
  activeRunConfig,
  repositoryRun,
  onStart,
  onStop,
  onOpenConsole,
  onOpenSettings,
  onClose,
}) => {
  const { t, locale } = useI18n();
  const isRunning = repositoryRun?.status === 'running';
  const hasCompletedRun = Boolean(repositoryRun && !isRunning);
  const runAction = (action: RepositoryRunActionId) => {
    onClose();
    void onStart(action);
  };

  if (isRunning) {
    return (
      <>
        <div className="topbar-dropdown-header">{t('ui.repositoryRunMenu.commandRunning')}</div>
        <button
          className="topbar-dropdown-item"
          onClick={() => {
            onClose();
            onOpenConsole();
          }}
        >
          <span className="topbar-dropdown-item-label">{t('ui.repositoryRunMenu.openConsole')}</span>
          <span className="topbar-dropdown-item-hint">{repositoryRun?.repoPath}</span>
        </button>
        <button
          className="topbar-dropdown-item danger"
          onClick={() => {
            onClose();
            void onStop();
          }}
        >
          <Square size={13} />
          <span className="topbar-dropdown-item-label">{t('ui.repositoryRunMenu.stopProcess')}</span>
        </button>
      </>
    );
  }

  return (
    <>
      <div className="topbar-dropdown-header">{t('ui.repositoryRunMenu.repositoryCommands')}</div>
      {hasCompletedRun && (
        <button
          className="topbar-dropdown-item"
          onClick={() => {
            onClose();
            onOpenConsole();
          }}
        >
          <span className="topbar-dropdown-item-label">{t('ui.repositoryRunMenu.openLatestRun')}</span>
          <span className="topbar-dropdown-item-hint">
            {repositoryRun && t('ui.runActions.' + repositoryRun.action).toLocaleUpperCase(locale)} •{' '}
            {repositoryRun?.status === 'succeeded' ? t('ui.repositoryRunMenu.succeeded') : t('ui.common.failed')}
          </span>
        </button>
      )}
      {hasCompletedRun && <div className="topbar-dropdown-sep" />}
      {REPOSITORY_RUN_ACTION_IDS.map((action) => {
        const configured = Boolean(activeRunConfig?.availableActions?.[action]);
        const { missing, unknown } = getRepositoryRunPrerequisiteIssues(activeRunConfig?.config?.actions[action]?.steps ?? [], activeRunConfig?.prerequisites);
        return (
          <button key={action} className="topbar-dropdown-item" disabled={!configured} onClick={() => runAction(action)}>
            <span className="topbar-dropdown-item-label">{actionLabels[action]}</span>
            <span className="topbar-dropdown-item-hint">
              {!configured
                ? t('ui.repositoryRunMenu.notConfiguredYet')
                : missing.length
                  ? t('ui.repositoryRunMenu.missingMissingRecheckOnStart', { missing: missing.map((program) => runProgramLabel(program, t)).join(', ') })
                  : unknown.length
                    ? t('ui.repositoryRunMenu.recheckRequiredProgramsOnStart')
                    : t('ui.repositoryRunMenu.runConfiguredAction')}
            </span>
          </button>
        );
      })}
      <div className="topbar-dropdown-sep" />
      <button
        className="topbar-dropdown-item"
        onClick={() => {
          onClose();
          onOpenSettings();
        }}
      >
        <span className="topbar-dropdown-item-label">{t('ui.repositoryRunMenu.runConfiguration')}</span>
        <span className="topbar-dropdown-item-hint">.Open-Git-Control/run.json</span>
      </button>
    </>
  );
};

export const RepositoryRunMenu: React.FC<Props> = ({
  activeRepo,
  activeRunConfig,
  repositoryRun,
  hasUnreadResult,
  open,
  setOpen,
  onStart,
  onStop,
  onOpenConsole,
  onOpenSettings,
}) => {
  const { t } = useI18n();
  const isRunning = repositoryRun?.status === 'running';
  const resultStatus = hasUnreadResult ? repositoryRun?.status : null;
  const runAction = (action: RepositoryRunActionId) => {
    setOpen(false);
    void onStart(action);
  };

  return (
    <div className="topbar-split-wrap topbar-action-secondary topbar-run-wrap">
      <button
        className={`icon-btn topbar-action-btn topbar-action-btn-sync topbar-split-main${resultStatus ? ` topbar-run-result--${resultStatus}` : ''}`}
        onClick={() => (isRunning || hasUnreadResult ? onOpenConsole() : runAction('run'))}
        disabled={!activeRepo || (!isRunning && !hasUnreadResult && !activeRunConfig?.availableActions?.run)}
        title={
          isRunning
            ? t('ui.repositoryRunMenu.openRunningConsole')
            : hasUnreadResult
              ? t('ui.repositoryRunMenu.openLatestResult')
              : t('ui.repositoryRunMenu.runDefaultCommand')
        }
      >
        <Play size={16} className={isRunning ? 'spin' : ''} />
        <span className="topbar-action-label">{t('ui.repositoryRunMenu.run')}</span>
      </button>
      <button
        className="icon-btn topbar-action-btn topbar-split-toggle"
        onClick={() => setOpen(!open)}
        disabled={!activeRepo}
        aria-label={t('ui.repositoryRunMenu.openRunActions')}
        title={t('ui.repositoryRunMenu.openRunActions')}
      >
        <ChevronDown size={14} />
      </button>
      {open && (
        <div className="topbar-dropdown">
          <RepositoryRunMenuItems
            activeRunConfig={activeRunConfig}
            repositoryRun={repositoryRun}
            onStart={onStart}
            onStop={onStop}
            onOpenConsole={onOpenConsole}
            onOpenSettings={onOpenSettings}
            onClose={() => setOpen(false)}
          />
        </div>
      )}
    </div>
  );
};
