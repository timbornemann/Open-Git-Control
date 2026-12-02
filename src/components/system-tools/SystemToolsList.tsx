import { Download, ExternalLink, RefreshCw, Terminal } from 'lucide-react';
import { useI18n } from '@/i18n';
import { useOpenExternalUrl } from '@/hooks/useOpenExternalUrl';
import { Button } from '@/components/ui/Button';
import { ActionRequirement } from '@/components/ui/ActionRequirement';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { reviewSystemTool, recheckSystemTools, toolInstallationRunning, useSystemTools } from '@/app/state/systemToolsStore';
import { toolName, toolPurpose, toolStateLabel } from './toolLabels';

export function SystemToolsList() {
  const { t } = useI18n();
  const openExternalUrl = useOpenExternalUrl();
  const { status, checking } = useSystemTools();
  const busy = toolInstallationRunning(status?.installation);
  return (
    <div className="system-tools-list">
      {!status && <p className="system-tools-hint">{t('ui.systemToolsList.checkingSystemTools')}</p>}
      {status?.tools.map((tool) => (
        <div className="system-tool-row" key={tool.id} data-tool={tool.id}>
          <Terminal size={17} className="system-tool-icon" aria-hidden="true" />
          <div className="system-tool-content">
            <div className="system-tool-heading">
              <strong>{toolName(tool.id)}</strong>
              <span className="system-tool-requirement">{tool.required ? t('ui.systemToolsList.required') : t('ui.systemToolsList.optional')}</span>
              <StatusBadge tone={tool.state === 'available' ? 'success' : tool.state === 'checking' ? 'neutral' : tool.required ? 'warning' : 'neutral'}>
                {toolStateLabel(tool.state, t)}
              </StatusBadge>
              {tool.version && <code>{tool.version}</code>}
            </div>
            <p>{toolPurpose(tool.id, t)}</p>
            {tool.detail && (
              <details className="system-tool-detail">
                <summary>{t('ui.systemToolsList.checkDetails')}</summary>
                <pre>{tool.detail}</pre>
              </details>
            )}
            <div className="system-tool-actions">
              {tool.state !== 'available' && (
                <ActionRequirement
                  reason={
                    busy
                      ? t('ui.systemToolsList.aToolInstallationIsAlreadyRunning')
                      : tool.state === 'checking'
                        ? t('ui.systemToolsList.availabilityIsStillBeingChecked')
                        : !tool.installation?.available
                          ? tool.installation?.reason || t('ui.systemToolsList.noSupportedPackageManagerIsAvailable')
                          : null
                  }
                  remedy={
                    !busy && tool.state !== 'checking' && !tool.installation?.available
                      ? { label: t('ui.systemToolsList.installationInstructions'), onClick: () => reviewSystemTool(tool.id) }
                      : undefined
                  }
                >
                  <Button
                    icon={<Download size={13} />}
                    variant={tool.required ? 'primary' : 'secondary'}
                    disabled={busy || tool.state === 'checking' || !tool.installation?.available}
                    onClick={() => reviewSystemTool(tool.id)}
                  >
                    {t('ui.systemToolsList.install')}
                  </Button>
                </ActionRequirement>
              )}
              <Button icon={<ExternalLink size={13} />} onClick={() => void openExternalUrl(tool.downloadUrl)}>
                {t('ui.systemToolsList.officialDownload')}
              </Button>
            </div>
          </div>
        </div>
      ))}
      {status?.platform === 'win32' && <p className="system-tools-hint">{t('ui.systemToolsList.gitForWindowsIncludesGitLfsBy')}</p>}
      <div className="system-tool-actions">
        <Button icon={<RefreshCw size={13} className={checking ? 'spin' : undefined} />} disabled={checking || busy} onClick={() => void recheckSystemTools()}>
          {checking ? t('ui.systemToolsList.checking') : t('ui.systemToolsList.recheck')}
        </Button>
      </div>
    </div>
  );
}
