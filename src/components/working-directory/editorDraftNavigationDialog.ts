import type { ConfirmDialogState, DialogContextItem } from '@/app/state/contracts';
import type { CatalogTranslateFn } from '@/i18n';

type Options = {
  t: CatalogTranslateFn;
  contextItems: DialogContextItem[];
  toDiff?: boolean;
  isCurrent: () => boolean;
  save: () => Promise<boolean>;
  discard: () => void;
  proceed: () => void;
  cancel?: () => void;
};

export function editorDraftNavigationDialog({ t, contextItems, toDiff, isCurrent, save, discard, proceed, cancel }: Options): ConfirmDialogState {
  return {
    variant: 'danger',
    title: t('ui.useFileNavigation.unsavedChanges'),
    message: toDiff ? t('ui.useFileNavigation.saveOrDiscardTheDraftBeforeSwitching') : t('ui.useFileNavigation.saveOrDiscardTheDraftBeforeLeaving'),
    contextItems,
    irreversible: false,
    consequences: t('ui.useFileNavigation.discardingOnlyLosesUnsavedEditorChanges'),
    confirmLabel: toDiff ? t('ui.useFileNavigation.discardDraftAndOpenDiff') : t('ui.useFileNavigation.discardDraft'),
    secondaryActionLabel: toDiff ? t('ui.useFileNavigation.saveAndOpenDiff') : t('ui.useFileNavigation.saveAndContinue'),
    secondaryActionVariant: 'default',
    onCancel: cancel,
    onConfirm: () => {
      if (!isCurrent()) return;
      discard();
      proceed();
    },
    onSecondaryAction: async () => {
      if (!isCurrent()) return;
      if ((await save()) && isCurrent()) proceed();
      else cancel?.();
    },
  };
}
