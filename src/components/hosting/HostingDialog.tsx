import type { ComponentProps } from 'react';
import { createPortal } from 'react-dom';
import { DialogFrame } from '@/components/DialogFrame';
import { useI18n } from '@/i18n';

export function HostingDialog({ cancelLabel, ...props }: ComponentProps<typeof DialogFrame>) {
  const { t } = useI18n();
  return createPortal(
    <div className="hosting-dialog">
      <DialogFrame {...props} className="dialog-decision" closeOnBackdrop={false} cancelLabel={cancelLabel ?? t('ui.common.cancel')} />
    </div>,
    document.body,
  );
}
