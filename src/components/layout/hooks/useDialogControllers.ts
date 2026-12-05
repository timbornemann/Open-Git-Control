import { useCallback, useState } from 'react';
import type { ExecuteInputDialog } from '@/app/state/contracts';
import type { ConfirmDialogState, InputDialogState } from '@/components/layout/layoutTypes';

export const useDialogControllers = () => {
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [inputDialog, setInputDialog] = useState<InputDialogState | null>(null);

  const closeConfirmDialog = useCallback(() => {
    if (!confirmDialog) {
      setConfirmDialog(null);
      return;
    }

    const action = confirmDialog.onCancel;
    setConfirmDialog(null);
    void action?.();
  }, [confirmDialog]);

  const executeConfirmDialog = useCallback(async () => {
    if (!confirmDialog) return;
    const action = confirmDialog.onConfirm;
    setConfirmDialog(null);
    await action();
  }, [confirmDialog]);

  const executeConfirmDialogSecondary = useCallback(async () => {
    if (!confirmDialog?.onSecondaryAction) return;
    const action = confirmDialog.onSecondaryAction;
    setConfirmDialog(null);
    await action();
  }, [confirmDialog]);

  const closeInputDialog = useCallback(() => setInputDialog(null), []);

  const executeInputDialog = useCallback<ExecuteInputDialog>(
    async (values, action = 'primary') => {
      if (!inputDialog) return;
      const secondary = action === 'secondary';
      const submit = secondary ? inputDialog.secondarySubmit?.onSubmit : inputDialog.onSubmit;
      const disabled = secondary ? inputDialog.secondarySubmit?.disabled : inputDialog.canSubmit?.(values) === false;
      if (!submit || disabled) return;
      setInputDialog(null);
      await submit(values);
    },
    [inputDialog],
  );

  return {
    confirmDialog,
    setConfirmDialog,
    inputDialog,
    setInputDialog,
    closeConfirmDialog,
    executeConfirmDialog,
    executeConfirmDialogSecondary,
    closeInputDialog,
    executeInputDialog,
  };
};
