import { Button } from '@/components/ui/Button';
import { ActionRequirement } from '@/components/ui/ActionRequirement';
import { useI18n } from '@/i18n';
import type { GitRemoteSnapshotDto } from '@/types/remoteTransfers';

export function RemoteBranchTracking({
  snapshot,
  remote,
  targetBranch,
  disabled,
  setUpstream,
}: {
  snapshot: GitRemoteSnapshotDto;
  remote?: string;
  targetBranch: string;
  disabled: boolean;
  setUpstream: (remote: string, branch: string) => void;
}) {
  const { t } = useI18n();
  const reason = !remote
    ? t('ui.remoteBranchTracking.chooseAPullSourceFirst')
    : !snapshot.branch
      ? t('ui.remoteBranchTracking.switchToALocalBranchFirstDetached')
      : null;
  return (
    <div className="remote-configuration__upstream">
      <strong>{t('ui.remoteBranchTracking.branchTrackingUpstream')}</strong>
      <p>{t('ui.remoteBranchTracking.gitRemembersTheDefaultConnectionForBranch', { branch: snapshot.branch || 'HEAD' })}</p>
      <small>
        {t('ui.common.labelValue', {
          label: t('ui.remoteBranchTracking.current'),
          value: snapshot.upstream
            ? `${snapshot.branch} → ${snapshot.upstream.remote}/${snapshot.upstream.branch}`
            : t('ui.remoteBranchTracking.noUpstreamSet'),
        })}
      </small>
      <div className="hosting-actions">
        <ActionRequirement reason={disabled ? null : reason}>
          <Button disabled={disabled || Boolean(reason)} onClick={() => remote && setUpstream(remote, targetBranch)}>
            {t('ui.remoteBranchTracking.setAsUpstream')}
          </Button>
        </ActionRequirement>
        {remote && <small>{t('ui.remoteBranchTracking.newTrackingBranch', { branch: snapshot.branch ?? '', remote, target: targetBranch })}</small>}
      </div>
    </div>
  );
}
