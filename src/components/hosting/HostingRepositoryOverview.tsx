import { Copy, GitBranch, Globe, Lock } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Panel } from '@/components/ui/Panel';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { TextField } from '@/components/ui/TextField';
import { useI18n } from '@/i18n';
import type { HostedRepository, HostingConnection } from '@/types/hostingDtos';
import { HostingActiveRepositoryMark, HostingRepositoryIcon, isActiveHostingClone } from './HostingRepositoryIdentity';

export function HostingRepositoryOverview({
  repository,
  connection,
  localPaths,
  activeRepo,
  onActivateLocal,
  busy,
}: {
  repository: HostedRepository;
  connection?: HostingConnection;
  localPaths: string[];
  activeRepo: string | null;
  onActivateLocal?: (path: string) => void;
  busy: boolean;
}) {
  const { t } = useI18n();
  return (
    <div className="hosting-overview">
      <Panel className="hosting-card">
        <h3>{t('ui.hostingRepositoryOverview.repository')}</h3>
        <dl className="hosting-properties">
          <div>
            <dt>{t('ui.hostingRepositoryOverview.visibility')}</dt>
            <dd>
              <StatusBadge icon={repository.private ? <Lock size={12} /> : <Globe size={12} />}>
                {repository.private ? t('ui.hostingRepositoryOverview.private') : t('ui.hostingRepositoryOverview.public')}
              </StatusBadge>
            </dd>
          </div>
          <div>
            <dt>{t('ui.hostingRepositoryOverview.defaultBranch')}</dt>
            <dd>
              <GitBranch size={13} />
              {repository.defaultBranch}
            </dd>
          </div>
          <div>
            <dt>{t('ui.hostingRepositoryOverview.account')}</dt>
            <dd>{connection?.label ?? t('utils.display.noValue')}</dd>
          </div>
          <div>
            <dt>{t('ui.hostingRepositoryOverview.server')}</dt>
            <dd title={connection?.baseUrl}>{connection?.baseUrl ?? t('utils.display.noValue')}</dd>
          </div>
          {repository.parent && (
            <div>
              <dt>{t('ui.hostingRepositoryOverview.forkOf')}</dt>
              <dd>{repository.parent.fullPath}</dd>
            </div>
          )}
        </dl>
      </Panel>
      <Panel className="hosting-card">
        <h3>{t('ui.hostingRepositoryOverview.localWork')}</h3>
        <p className="hosting-help">
          {localPaths.length
            ? t('ui.hostingRepositoryOverview.openALocalCloneForGitActions')
            : t('ui.hostingRepositoryOverview.thisRepositoryIsNotOpenLocallyYet')}
        </p>
        <div className="hosting-local-paths">
          {localPaths.map((path) => (
            <Button
              variant="ghost"
              key={path}
              icon={<HostingRepositoryIcon path={path} name={repository.name} size={20} />}
              title={path}
              aria-current={isActiveHostingClone(path, activeRepo) ? 'true' : undefined}
              disabled={busy}
              onClick={() => onActivateLocal?.(path)}
            >
              <span>{path}</span>
              {isActiveHostingClone(path, activeRepo) && <HostingActiveRepositoryMark />}
            </Button>
          ))}
        </div>
      </Panel>
      <Panel className="hosting-card hosting-overview__clone">
        <h3>{t('ui.hostingRepositoryOverview.cloneUrls')}</h3>
        {[{ name: 'HTTPS', url: repository.cloneUrl }, ...(repository.sshUrl ? [{ name: 'SSH', url: repository.sshUrl }] : [])].map(({ name, url }) => (
          <label className="hosting-clone-url" key={name}>
            <span>{name}</span>
            <TextField value={url} readOnly aria-label={t('ui.hostingRepositoryOverview.nameCloneUrl', { name })} />
            <IconButton
              icon={<Copy size={14} />}
              aria-label={t('ui.hostingRepositoryOverview.copyNameUrl', { name })}
              onClick={() => void navigator.clipboard.writeText(url)}
            />
          </label>
        ))}
      </Panel>
    </div>
  );
}
