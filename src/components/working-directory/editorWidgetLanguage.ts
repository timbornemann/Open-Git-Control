import type { CatalogTranslateFn } from '@/i18n';
import { highlightSpecialChars } from '@codemirror/view';

// CodeMirror's built-in renderer translates the prefix but appends an English Unicode name.
export const localizedControlCharacters = (getTranslator: () => CatalogTranslateFn) =>
  highlightSpecialChars({
    render(code, _description, placeholder) {
      const t = getTranslator();
      const key = 'ui.editorControlCharacters.names.' + code;
      const name = t(key);
      const label = t('ui.editorControlCharacters.description', { name: name === key ? '0x' + code.toString(16) : name });
      const span = document.createElement('span');
      span.className = 'cm-specialChar';
      span.textContent = placeholder;
      span.title = label;
      span.setAttribute('aria-label', label);
      return span;
    },
  });

export const lineDialogInput = (root: HTMLElement) => root.querySelector<HTMLInputElement>('.cm-dialog input[name="line"]');

// Reconfiguring CodeMirror recreates this input with its original value and the phrases from when the command ran.
export function refreshLineDialog(root: HTMLElement, previous: HTMLInputElement, hadFocus: boolean, t: CatalogTranslateFn) {
  const input = lineDialogInput(root);
  if (!input) return;
  const caption = input.labels?.[0]?.firstChild;
  if (caption?.nodeType === Node.TEXT_NODE) caption.textContent = t('ui.editorPhrases.goToLine') + ': ';
  const submit = input.form?.querySelector('button[type="submit"]');
  if (submit) submit.textContent = t('ui.editorPhrases.go');
  input.value = previous.value;
  if (hadFocus) input.focus();
  input.setSelectionRange(previous.selectionStart, previous.selectionEnd, previous.selectionDirection ?? undefined);
}
