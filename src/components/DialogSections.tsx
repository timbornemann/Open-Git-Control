import { Fragment, type ReactNode } from 'react';
import { AlertTriangle, ArrowRight, HelpCircle, Eye } from 'lucide-react';
import type { DialogContextItem } from '@/app/state/contracts';
import { useI18n } from '@/i18n';
import { Button } from './ui/Button';
import './dialogSections.css';

export function DialogMessage({ children, danger = false }: { children: ReactNode; danger?: boolean }) {
  const Icon = danger ? AlertTriangle : HelpCircle;
  return (
    <div className={`dialog-decision-message${danger ? ' dialog-decision-message--warning' : ''}`}>
      <Icon size={20} aria-hidden="true" />
      <p className="dialog-message">{children}</p>
    </div>
  );
}

export function DialogContext({
  items,
  action,
  tutorialTarget,
}: {
  items: Array<DialogContextItem & { tutorialTarget?: string }>;
  action?: { label: string; onClick: () => void };
  tutorialTarget?: string;
}) {
  const { t } = useI18n();
  if (!items.length && !action) return null;
  return (
    <section className="dialog-decision-context" aria-label={t('ui.dialogSections.actionDetails')}>
      <div className="dialog-decision-section-heading">
        <h4>{t('ui.dialogSections.actionDetails')}</h4>
        {action && (
          <Button size="xs" icon={<Eye size={13} aria-hidden="true" />} onClick={action.onClick}>
            {action.label}
          </Button>
        )}
      </div>
      {items.length > 0 && (
        <dl className="dialog-context-list" data-tutorial={tutorialTarget}>
          {items.map((item, index) => (
            <Fragment key={`${item.label}-${index}`}>
              <dt>{item.label}</dt>
              <dd data-dialog-context-value={item.value} data-tutorial={item.tutorialTarget}>
                {item.value}
              </dd>
            </Fragment>
          ))}
        </dl>
      )}
    </section>
  );
}

export function DialogImpact({ irreversible, consequences }: { irreversible: boolean; consequences?: string }) {
  const { t } = useI18n();
  if (!irreversible && !consequences) return null;
  const Icon = irreversible ? AlertTriangle : ArrowRight;
  return (
    <section
      className={`dialog-impact dialog-decision-impact${irreversible ? ' dialog-decision-impact--warning' : ''}`}
      data-dialog-irreversible={irreversible}
    >
      <Icon size={17} aria-hidden="true" />
      <div>
        <h4>{irreversible ? t('ui.dialogSections.cannotBeUndoneAutomatically') : t('ui.dialogSections.whatHappensNext')}</h4>
        {consequences && <p>{consequences}</p>}
      </div>
    </section>
  );
}
