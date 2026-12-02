import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/i18n';
import { beginShortcutCapture } from '@/hooks/keyboardShortcutRuntime';
import {
  EMPTY_SHORTCUT_OVERRIDES,
  SHORTCUT_ACTIONS,
  findShortcutConflict,
  formatShortcut,
  getShortcutBinding,
  normalizeShortcutKey,
  shortcutFromEvent,
  validateShortcutBinding,
  type ShortcutActionId,
  type ShortcutBinding,
  type ShortcutOverrides,
} from '@/shared/keyboardShortcuts';
import { SettingsSection, type SettingsSectionProps } from './SettingsSectionPrimitives';
import './settingsKeyboardShortcuts.css';

export function SettingsKeyboardShortcutsSection({ settings, onUpdateSettings, variant, visible = true }: SettingsSectionProps & { visible?: boolean }) {
  const { t } = useI18n();
  const language = settings.language;
  const mac = /Mac/i.test(navigator.platform);
  const overrides = settings.keyboardShortcuts ?? EMPTY_SHORTCUT_OVERRIDES;
  const [recording, setRecording] = useState<ShortcutActionId | null>(null);
  const [saving, setSaving] = useState<ShortcutActionId | 'all' | null>(null);
  const [errors, setErrors] = useState<Partial<Record<ShortcutActionId | 'all', string>>>({});
  const savingRef = useRef(false);
  const recorderRef = useRef<HTMLInputElement>(null);
  const changeButtons = useRef<Partial<Record<ShortcutActionId, HTMLButtonElement | null>>>({});
  const restoreFocus = useRef<ShortcutActionId | null>(null);
  const label = (id: ShortcutActionId) => t(SHORTCUT_ACTIONS.find((entry) => entry.id === id)!.label);

  useEffect(() => {
    if (recording || saving || !restoreFocus.current || !visible) return;
    changeButtons.current[restoreFocus.current]?.focus({ preventScroll: true });
    restoreFocus.current = null;
  }, [recording, saving, visible]);

  const persist = useCallback(
    async (id: ShortcutActionId | 'all', next: ShortcutOverrides) => {
      if (savingRef.current) return;
      savingRef.current = true;
      setSaving(id);
      setErrors({});
      try {
        const result = await onUpdateSettings({ keyboardShortcuts: next });
        if (result && !result.success) throw new Error(result.error);
      } catch (failure) {
        setErrors({
          [id]: `${t('ui.settingsKeyboardShortcutsSection.couldNotSaveShortcut')} ${failure instanceof Error ? failure.message : String(failure)}`,
        });
      } finally {
        savingRef.current = false;
        setSaving(null);
      }
    },
    [onUpdateSettings, t],
  );

  const check = useCallback(
    (id: ShortcutActionId, b: ShortcutBinding | null): string | null => {
      const issue = validateShortcutBinding(id, b);
      if (issue?.reason === 'reserved') return t('ui.settingsKeyboardShortcutsSection.thisCombinationIsReservedForStandardControls');
      if (issue?.reason === 'repositoryModifier') return t('ui.settingsKeyboardShortcutsSection.useCtrlCmdOrAltForRepository');
      if (issue) return t('ui.settingsKeyboardShortcutsSection.useCtrlCmdOrAltWithA');
      const conflict = findShortcutConflict(id, b, overrides);
      if (conflict) {
        const entry = SHORTCUT_ACTIONS.find((item) => item.id === conflict)!;
        return t('ui.settingsKeyboardShortcutsSection.alreadyAssignedToLabelRemoveThatBinding', { label: t(entry.label) });
      }
      return null;
    },
    [overrides, t],
  );

  useEffect(() => {
    if (!visible) setRecording(null);
    if (!recording || !visible) return;
    const release = beginShortcutCapture();
    recorderRef.current?.focus();
    let pending: ShortcutBinding | null = null;
    const cancel = () => setRecording(null);
    const down = (event: KeyboardEvent) => {
      if (event.key === 'Tab') {
        cancel();
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === 'Escape') {
        restoreFocus.current = recording;
        cancel();
        return;
      }
      if (event.repeat || ['Control', 'Meta', 'Alt', 'Shift'].includes(event.key)) return;
      const b = shortcutFromEvent(event);
      const error = b ? check(recording, b) : t('ui.settingsKeyboardShortcutsSection.thisInputCannotBeUsedAsA');
      pending = error ? null : b;
      setErrors(error ? { [recording]: error } : {});
    };
    const up = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!pending || normalizeShortcutKey(event.key) !== pending.key) return;
      const next = { ...overrides, [recording]: pending };
      restoreFocus.current = recording;
      cancel();
      void persist(recording, next);
    };
    window.addEventListener('keydown', down, true);
    window.addEventListener('keyup', up, true);
    window.addEventListener('blur', cancel);
    return () => {
      release();
      window.removeEventListener('keydown', down, true);
      window.removeEventListener('keyup', up, true);
      window.removeEventListener('blur', cancel);
    };
  }, [recording, visible, overrides, check, persist, t]);

  const reset = (id: ShortcutActionId) => {
    const error = check(id, getShortcutBinding(id));
    if (error) {
      setErrors({ [id]: error });
      return;
    }
    const next = { ...overrides };
    delete next[id];
    void persist(id, next);
  };
  const groups = [
    {
      id: 'navigation',
      title: t('ui.settingsKeyboardShortcutsSection.navigation'),
      scope: t('ui.settingsKeyboardShortcutsSection.viewSwitchingOutsideInputFieldsCommandPalette'),
    },
    {
      id: 'repository',
      title: t('ui.settingsKeyboardShortcutsSection.repositoryActions'),
      scope: t('ui.settingsKeyboardShortcutsSection.throughoutTheAppOpenAndCloneWithout'),
    },
    { id: 'files', title: t('ui.settingsKeyboardShortcutsSection.fileEditing'), scope: t('ui.settingsKeyboardShortcutsSection.inTheFileViewerAndCodeEditor') },
  ];

  return (
    <SettingsSection
      group="keyboard-shortcuts"
      variant={variant}
      actions={
        <Button
          size="xs"
          icon={<RotateCcw size={13} />}
          disabled={saving !== null || recording !== null || !Object.keys(overrides).length}
          onClick={() => void persist('all', {})}
        >
          {t('ui.settingsKeyboardShortcutsSection.resetAll')}
        </Button>
      }
    >
      <p className="shortcuts-intro">
        <Keyboard size={15} aria-hidden="true" />
        {t('ui.settingsKeyboardShortcutsSection.clickChangeAndPressTheDesiredCombination')}
      </p>
      {errors.all && (
        <p className="shortcuts-error" role="alert">
          {errors.all}
        </p>
      )}
      {groups.map((group) => (
        <div className="shortcuts-group" key={group.id} role="group" aria-labelledby={`shortcuts-${group.id}`}>
          <div className="shortcuts-group-heading">
            <h4 id={`shortcuts-${group.id}`}>{group.title}</h4>
            <p>{group.scope}</p>
          </div>
          {SHORTCUT_ACTIONS.filter((entry) => entry.group === group.id).map((entry) => {
            const b = getShortcutBinding(entry.id, overrides);
            const editing = recording === entry.id;
            const name = label(entry.id);
            const errorId = `shortcut-${entry.id}-error`;
            return (
              <div className={`shortcut-row${editing ? ' shortcut-row--recording' : ''}`} key={entry.id} data-shortcut={entry.id}>
                <div className="shortcut-description">
                  <strong>{name}</strong>
                  <small>{t(entry.description)}</small>
                </div>
                <div className="shortcut-controls">
                  {editing ? (
                    <input
                      ref={recorderRef}
                      className="ui-field ui-field--sm shortcut-recorder"
                      readOnly
                      aria-label={t('ui.settingsKeyboardShortcutsSection.recordShortcutForName', { name })}
                      aria-describedby={errors[entry.id] ? errorId : undefined}
                      aria-invalid={Boolean(errors[entry.id])}
                      value={t('ui.settingsKeyboardShortcutsSection.pressAKeyCombination')}
                      onBlur={() => setRecording(null)}
                    />
                  ) : (
                    <span
                      className="shortcut-binding"
                      aria-label={b ? formatShortcut(b, language, mac).join('+') : t('ui.settingsKeyboardShortcutsSection.unassigned')}
                    >
                      {b ? (
                        formatShortcut(b, language, mac).map((key, index) => <kbd key={`${index}-${key}`}>{key}</kbd>)
                      ) : (
                        <span className="shortcut-unassigned">{t('ui.settingsKeyboardShortcutsSection.unassigned')}</span>
                      )}
                    </span>
                  )}
                  <div className="shortcut-actions">
                    <Button
                      ref={(element) => {
                        changeButtons.current[entry.id] = element;
                      }}
                      size="xs"
                      disabled={saving !== null}
                      aria-label={
                        editing
                          ? t('ui.settingsKeyboardShortcutsSection.cancelRecordingForName', { name })
                          : t('ui.settingsKeyboardShortcutsSection.changeShortcutForName', { name })
                      }
                      onClick={() => {
                        setErrors({});
                        setRecording(editing ? null : entry.id);
                      }}
                    >
                      {editing ? t('ui.common.cancel') : t('ui.settingsKeyboardShortcutsSection.change')}
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      disabled={saving !== null || recording !== null || b === null}
                      aria-label={t('ui.settingsKeyboardShortcutsSection.removeShortcutForName', { name })}
                      onClick={() => void persist(entry.id, { ...overrides, [entry.id]: null })}
                    >
                      {t('ui.settingsKeyboardShortcutsSection.remove')}
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      disabled={saving !== null || recording !== null || overrides[entry.id] === undefined}
                      aria-label={t('ui.settingsKeyboardShortcutsSection.resetShortcutForName', { name })}
                      onClick={() => reset(entry.id)}
                    >
                      {t('ui.settingsKeyboardShortcutsSection.reset')}
                    </Button>
                  </div>
                </div>
                {errors[entry.id] && (
                  <p id={errorId} className="shortcuts-error" role="alert">
                    {errors[entry.id]}
                  </p>
                )}
                {saving === entry.id && (
                  <p className="shortcut-status" role="status">
                    {t('ui.settingsKeyboardShortcutsSection.saving')}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      ))}
      <p>{t('ui.settingsKeyboardShortcutsSection.repositorySwitchingHoldTheModifierCycleThrough')}</p>
      <p>{t('ui.settingsKeyboardShortcutsSection.tabEnterEscapeClipboardAndNormalEditor')}</p>
    </SettingsSection>
  );
}
