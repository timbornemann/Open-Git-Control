import { DialogFrame } from '@/components/DialogFrame';
import { Button } from '@/components/ui/Button';
import { ClipboardCopy, ExternalLink } from 'lucide-react';
import { useI18n } from '@/i18n';
import { RichMessage } from '@/components/ui/RichMessage';
import { useOpenExternalUrl } from '@/hooks/useOpenExternalUrl';
import { closeSystemTools, installSystemTool, reviewSystemTool, toolInstallationRunning, useSystemTools } from '@/app/state/systemToolsStore';
import { SystemToolsList } from './SystemToolsList';
import { toolName } from './toolLabels';
import { useEffect } from 'react';

export function SystemToolsDialog() {
  const { t } = useI18n();
  const openExternalUrl = useOpenExternalUrl();
  const state = useSystemTools();
  useEffect(() => {
    if (!state.dialogOpen) return;
    const timer = window.setTimeout(() => {
      const row = document.querySelector(`.system-tools-dialog [data-tool="${state.selectedTool}"]`);
      row?.querySelector<HTMLButtonElement>('button:not([disabled])')?.focus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [state.dialogOpen, state.selectedTool]);
  const git = state.status?.tools.find((tool) => tool.id === 'git');
  const missingGit = git?.state === 'missing' || git?.state === 'unusable';
  const review = state.status?.tools.find((tool) => tool.id === state.reviewTool);
  const event = state.status?.installation;
  const agreements = event?.phase === 'agreements-required' ? event : null;
  const installationTool = agreements ? state.status?.tools.find((tool) => tool.id === agreements.toolId) : review;
  const closeReview = () => {
    reviewSystemTool(null);
    if (agreements && state.status) useSystemTools.setState({ status: { ...state.status, installation: null } });
  };
  return (
    <>
      <DialogFrame
        open={state.dialogOpen}
        title={missingGit ? t('ui.systemToolsDialog.gitIsRequired') : t('ui.systemToolsDialog.systemTools')}
        onClose={closeSystemTools}
        cancelLabel={missingGit ? t('ui.systemToolsDialog.later') : t('ui.common.close')}
      >
        <div className="system-tools-dialog">
          <p className="system-tools-intro">
            {missingGit ? t('ui.systemToolsDialog.gitIsNotUsableYetInstallGit') : t('ui.systemToolsDialog.toolsAreCheckedOnThisComputerOptional')}
          </p>
          <SystemToolsList />
        </div>
      </DialogFrame>
      <DialogFrame
        open={Boolean(installationTool)}
        title={
          agreements ? t('ui.systemToolsDialog.reviewAgreements') : t('ui.systemToolsDialog.idInstallation', { id: toolName(installationTool?.id || 'git') })
        }
        onClose={closeReview}
        onConfirm={
          installationTool?.installation?.available
            ? () => {
                const id = installationTool.id;
                closeReview();
                void installSystemTool(id, Boolean(agreements));
              }
            : undefined
        }
        confirmLabel={agreements ? t('ui.systemToolsDialog.agreeAndInstall') : t('ui.systemToolsDialog.install')}
        confirmDisabled={toolInstallationRunning(event) || installationTool?.state === 'available'}
      >
        {installationTool && (
          <div className="system-tools-install-review">
            <p>
              <RichMessage
                messageKey="ui.common.labelValue"
                values={{ label: t('ui.systemToolsDialog.tool'), value: <strong>{toolName(installationTool.id)}</strong> }}
              />
            </p>
            {installationTool.installation ? (
              <>
                <p>
                  {t('ui.systemToolsDialog.packageSourceDetails', {
                    source: installationTool.installation.source,
                    packageName: installationTool.installation.packageName,
                  })}
                </p>
                <pre className="system-tool-command">{installationTool.installation.command}</pre>
                {!installationTool.installation.available && <p>{installationTool.installation.reason}</p>}
                <Button icon={<ClipboardCopy size={13} />} onClick={() => void navigator.clipboard?.writeText(installationTool.installation!.command)}>
                  {t('ui.systemToolsDialog.copyCommand')}
                </Button>
              </>
            ) : (
              <p>{t('ui.systemToolsDialog.noSupportedPackageManagerFoundUseThe')}</p>
            )}
            {agreements?.agreements && <pre className="system-tool-agreements">{agreements.agreements}</pre>}
            <p className="system-tools-hint">{t('ui.systemToolsDialog.theOperatingSystemRequestsAdministratorRightsWhen')}</p>
            <Button icon={<ExternalLink size={13} />} onClick={() => void openExternalUrl(installationTool.instructionsUrl)}>
              {t('ui.systemToolsDialog.officialInstructions')}
            </Button>
          </div>
        )}
      </DialogFrame>
    </>
  );
}
