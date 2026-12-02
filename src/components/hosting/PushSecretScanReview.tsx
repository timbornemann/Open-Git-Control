import type { ReactNode } from 'react';
import { AlertTriangle, ListFilter, LockKeyhole, RefreshCw, ShieldAlert, Wrench } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { SecretScanFindings } from '@/components/repository-security/SecretScanFindings';
import { useI18n } from '@/i18n';
import type { SecretScanResultDto } from '@/types/gitDtos';
import './pushSecretScanReview.css';

export function PushSecretScanReview({
  scan,
  force,
  busy,
  reviewingRetry,
  executePush,
  retryScan,
  allowlistAndRescan,
  openAllowlist,
  children,
}: {
  scan: SecretScanResultDto;
  force: boolean;
  busy: boolean;
  reviewingRetry: boolean;
  executePush: (approve?: boolean) => void;
  retryScan: () => void;
  allowlistAndRescan?: () => void;
  openAllowlist?: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  const fileCount = new Set(scan.findings.map((finding) => finding.filePath)).size;
  const blocked = busy || scan.historyScanIncomplete === true;
  return (
    <div className="push-secret-review">
      <div className="push-secret-review__summary" role="status">
        <ShieldAlert size={25} aria-hidden="true" />
        <div>
          <h4>{t('ui.pushSecretScanReview.possibleSecrets', { findingsCount: scan.findings.length, fileCount })}</h4>
          <p>
            {reviewingRetry ? t('ui.pushSecretScanReview.theRemainingPushTargetsHaveNotBeen') : t('ui.pushSecretScanReview.nothingHasBeenPushedYetReviewThe')}
          </p>
        </div>
      </div>

      {children}

      <div className="push-secret-review__section-label">
        <h4>{t('ui.pushSecretScanReview.findings')}</h4>
        <span>
          <LockKeyhole size={12} aria-hidden="true" />
          {t('ui.pushSecretScanReview.secretValuesAreHidden')}
        </span>
      </div>
      <SecretScanFindings findings={scan.findings} />

      <div className="push-secret-review__fix">
        <Wrench size={17} aria-hidden="true" />
        <div>
          <strong>{t('ui.pushSecretScanReview.realSecretFixItFirst')}</strong>
          <p>{t('ui.pushSecretScanReview.removeItFromTheAffectedCommitsThen')}</p>
        </div>
      </div>

      {scan.historyScanIncomplete && (
        <div className="push-secret-review__incomplete" role="alert">
          <strong>{t('ui.pushSecretScanReview.checkIncomplete')}</strong>
          <p>{t('ui.pushSecretScanReview.theFullPushHistoryMustBeChecked')}</p>
          <Button icon={<RefreshCw size={14} aria-hidden="true" />} disabled={busy} onClick={retryScan}>
            {t('ui.pushSecretScanReview.retryCheck')}
          </Button>
        </div>
      )}

      <div className="push-secret-review__choices" aria-label={t('ui.pushSecretScanReview.otherActions')}>
        {(allowlistAndRescan || openAllowlist) && (
          <section className="push-secret-review__choice">
            <h4>
              <ListFilter size={15} aria-hidden="true" />
              {t('ui.pushSecretScanReview.falsePositiveOrTestData')}
            </h4>
            <p>{t('ui.pushSecretScanReview.theAllowlistPermanentlyExcludesEntireFilesFrom')}</p>
            <div className="push-secret-review__choice-buttons">
              {allowlistAndRescan && (
                <Button disabled={blocked} onClick={allowlistAndRescan}>
                  {force ? t('ui.pushSecretScanReview.allowlistAndRecheck', { fileCount }) : t('ui.pushSecretScanReview.allowlistAndPush', { fileCount })}
                </Button>
              )}
              {openAllowlist && (
                <Button variant="ghost" disabled={busy} onClick={openAllowlist}>
                  {t('ui.pushSecretScanReview.editAllowlist')}
                </Button>
              )}
            </div>
            {allowlistAndRescan && (
              <span className="push-secret-review__choice-note">
                {force ? t('ui.pushSecretScanReview.thenRecheckAndConfirmForceWithLease') : t('ui.pushSecretScanReview.rechecksAndPushesIfNoFurtherMatches')}
              </span>
            )}
          </section>
        )}
        <section className="push-secret-review__choice push-secret-review__choice--risk">
          <h4>
            <AlertTriangle size={15} aria-hidden="true" />
            {t('ui.pushSecretScanReview.allowThisPushOnly')}
          </h4>
          <p>{t('ui.pushSecretScanReview.theDetectedContentWillAlsoBeTransferred')}</p>
          <Button variant="danger" disabled={blocked} onClick={() => executePush(true)}>
            {force ? t('ui.pushSecretScanReview.confirmForceWithLeaseAnyway') : t('ui.pushSecretScanReview.pushAnyway')}
          </Button>
        </section>
      </div>

      {scan.notes.length > 0 && (
        <details className="push-secret-review__details">
          <summary tabIndex={0}>{t('ui.pushSecretScanReview.checkDetails')}</summary>
          {scan.notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </details>
      )}
    </div>
  );
}
