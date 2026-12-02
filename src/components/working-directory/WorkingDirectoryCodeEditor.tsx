import { lineDialogInput, localizedControlCharacters, refreshLineDialog } from './editorWidgetLanguage';
import { closeSearchPanel, getSearchQuery, openSearchPanel, searchPanelOpen, setSearchQuery } from '@codemirror/search';
import { useI18n, type CatalogTranslateFn } from '@/i18n';
import React, { useEffect, useRef } from 'react';
import { indentWithTab } from '@codemirror/commands';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { Compartment, EditorState, Prec, type Extension } from '@codemirror/state';
import { EditorView, highlightTrailingWhitespace, highlightWhitespace, keymap } from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { basicSetup } from 'codemirror';
import type { EditorPosition } from '@/types/editor';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import { isShortcutSuppressed } from '@/hooks/keyboardShortcutRuntime';
import { getShortcutBinding, matchesShortcut } from '@/shared/keyboardShortcuts';

type Props = {
  path: string;
  value: string;
  onChange: (value: string) => void;
  onSave: () => void | Promise<void>;
  showWhitespace?: boolean;
  readOnly?: boolean;
  onSelectionChange?: (selection: { from: number; to: number }) => void;
  position?: EditorPosition;
};

type LanguageDefinition = { label: string; load: () => Promise<Extension> };

const editorTheme = EditorView.theme(
  {
    '&': {
      height: '100%',
      backgroundColor: 'var(--bg-main)',
      color: 'var(--text-primary)',
      fontFamily: "var(--font-mono, 'JetBrains Mono', monospace)",
      fontSize: '13px',
    },
    '.cm-scroller': {
      fontFamily: "var(--font-mono, 'JetBrains Mono', monospace)",
      lineHeight: '20px',
      overflow: 'auto',
    },
    '.cm-content': {
      caretColor: 'var(--text-primary)',
      padding: '12px 14px',
    },
    '.cm-gutters': {
      backgroundColor: 'var(--bg-dark)',
      borderRight: '1px solid var(--border-color)',
      color: 'var(--text-muted)',
    },
    '.cm-lineNumbers .cm-gutterElement': {
      minWidth: '3.5ch',
      padding: '0 9px 0 8px',
    },
    '.cm-activeLine': {
      backgroundColor: 'var(--bg-hover)',
    },
    '.cm-activeLineGutter': {
      backgroundColor: 'var(--bg-hover)',
      color: 'var(--text-primary)',
    },
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
      backgroundColor: 'var(--accent-primary-soft)',
    },
    '&.cm-focused': {
      outline: '1px solid var(--accent-primary-border)',
      outlineOffset: '-1px',
    },
    '.cm-cursor, .cm-dropCursor': {
      borderLeftColor: 'var(--text-primary)',
    },
  },
  { dark: true },
);

const editorHighlightStyle = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword, tags.operatorKeyword], color: 'var(--accent-primary)' },
  { tag: [tags.string, tags.special(tags.string)], color: 'var(--status-success)' },
  { tag: [tags.number, tags.bool, tags.null], color: 'var(--status-warning)' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: 'var(--text-muted)', fontStyle: 'italic' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: 'var(--status-info)' },
  { tag: [tags.typeName, tags.className, tags.namespace], color: 'var(--text-accent)' },
  { tag: [tags.propertyName, tags.attributeName], color: 'var(--status-info)' },
  { tag: [tags.tagName], color: 'var(--accent-primary)' },
]);

const javascriptLanguage = (typescript: boolean, jsx: boolean): LanguageDefinition => ({
  label: 'JavaScript / TypeScript',
  load: async () => (await import('@codemirror/lang-javascript')).javascript({ typescript, jsx }),
});

const LANGUAGE_BY_EXTENSION: Record<string, LanguageDefinition> = {
  js: javascriptLanguage(false, false),
  jsx: javascriptLanguage(false, true),
  ts: javascriptLanguage(true, false),
  tsx: javascriptLanguage(true, true),
  html: { label: 'HTML', load: async () => (await import('@codemirror/lang-html')).html() },
  htm: { label: 'HTML', load: async () => (await import('@codemirror/lang-html')).html() },
  css: { label: 'CSS', load: async () => (await import('@codemirror/lang-css')).css() },
  scss: { label: 'CSS', load: async () => (await import('@codemirror/lang-css')).css() },
  sass: { label: 'CSS', load: async () => (await import('@codemirror/lang-css')).css() },
  less: { label: 'CSS', load: async () => (await import('@codemirror/lang-css')).css() },
  json: { label: 'JSON', load: async () => (await import('@codemirror/lang-json')).json() },
  jsonc: { label: 'JSON', load: async () => (await import('@codemirror/lang-json')).json() },
  md: { label: 'Markdown', load: async () => (await import('@codemirror/lang-markdown')).markdown() },
  markdown: { label: 'Markdown', load: async () => (await import('@codemirror/lang-markdown')).markdown() },
  mdown: { label: 'Markdown', load: async () => (await import('@codemirror/lang-markdown')).markdown() },
  mkd: { label: 'Markdown', load: async () => (await import('@codemirror/lang-markdown')).markdown() },
  mkdn: { label: 'Markdown', load: async () => (await import('@codemirror/lang-markdown')).markdown() },
  py: { label: 'Python', load: async () => (await import('@codemirror/lang-python')).python() },
  rs: { label: 'Rust', load: async () => (await import('@codemirror/lang-rust')).rust() },
  java: { label: 'Java', load: async () => (await import('@codemirror/lang-java')).java() },
  c: { label: 'C / C++', load: async () => (await import('@codemirror/lang-cpp')).cpp() },
  cc: { label: 'C / C++', load: async () => (await import('@codemirror/lang-cpp')).cpp() },
  cpp: { label: 'C / C++', load: async () => (await import('@codemirror/lang-cpp')).cpp() },
  cxx: { label: 'C / C++', load: async () => (await import('@codemirror/lang-cpp')).cpp() },
  h: { label: 'C / C++', load: async () => (await import('@codemirror/lang-cpp')).cpp() },
  hpp: { label: 'C / C++', load: async () => (await import('@codemirror/lang-cpp')).cpp() },
  go: { label: 'Go', load: async () => (await import('@codemirror/lang-go')).go() },
  sql: { label: 'SQL', load: async () => (await import('@codemirror/lang-sql')).sql() },
  xml: { label: 'XML', load: async () => (await import('@codemirror/lang-xml')).xml() },
  svg: { label: 'XML', load: async () => (await import('@codemirror/lang-xml')).xml() },
  yaml: { label: 'YAML', load: async () => (await import('@codemirror/lang-yaml')).yaml() },
  yml: { label: 'YAML', load: async () => (await import('@codemirror/lang-yaml')).yaml() },
};

// CodeMirror looks up phrases by their English source and substitutes $ after lookup.
const editorPhrases = (t: CatalogTranslateFn) => ({
  Find: t('ui.editorPhrases.find'),
  Replace: t('ui.editorPhrases.replaceField'),
  next: t('ui.editorPhrases.next'),
  previous: t('ui.editorPhrases.previous'),
  all: t('ui.editorPhrases.all'),
  'match case': t('ui.editorPhrases.matchCase'),
  regexp: t('ui.editorPhrases.regexp'),
  'by word': t('ui.editorPhrases.byWord'),
  replace: t('ui.editorPhrases.replace'),
  'replace all': t('ui.editorPhrases.replaceAll'),
  close: t('ui.editorPhrases.close'),
  'Go to line': t('ui.editorPhrases.goToLine'),
  go: t('ui.editorPhrases.go'),
  'current match': t('ui.editorPhrases.currentMatch'),
  'on line': t('ui.editorPhrases.onLine'),
  'replaced $ matches': t('ui.editorPhrases.replacedMatches', { count: '$' }),
  'replaced match on line $': t('ui.editorPhrases.replacedMatch', { line: '$' }),
  'folded code': t('ui.editorPhrases.foldedCode'),
  'Fold line': t('ui.editorPhrases.foldLine'),
  'Unfold line': t('ui.editorPhrases.unfoldLine'),
  unfold: t('ui.editorPhrases.unfold'),
  'Folded lines': t('ui.editorPhrases.foldedLines'),
  'Unfolded lines': t('ui.editorPhrases.unfoldedLines'),
  to: t('ui.editorPhrases.to'),
  Completions: t('ui.editorPhrases.completions'),
  'Control character': t('ui.editorPhrases.controlCharacter'),
  Diagnostics: t('ui.editorPhrases.diagnostics'),
  'No diagnostics': t('ui.editorPhrases.noDiagnostics'),
  'Selection deleted': t('ui.editorPhrases.selectionDeleted'),
});

const languageDefinitionForPath = (path: string): LanguageDefinition | null => LANGUAGE_BY_EXTENSION[path.split('.').pop()?.toLowerCase() || ''] || null;

export const getLanguageLabelForPath = (path: string): string | null => languageDefinitionForPath(path)?.label || null;

export const WorkingDirectoryCodeEditor: React.FC<Props> = ({
  path,
  value,
  onChange,
  onSave,
  showWhitespace = false,
  readOnly = false,
  onSelectionChange,
  position,
}) => {
  const { t } = useI18n();
  const shortcuts = useKeyboardShortcuts();
  const saveBindingRef = useRef(getShortcutBinding('saveFile', shortcuts));
  saveBindingRef.current = getShortcutBinding('saveFile', shortcuts);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const phrasesCompartmentRef = useRef(new Compartment());
  const initialTranslateRef = useRef(t);
  const previousTranslateRef = useRef(t);
  const languageCompartmentRef = useRef(new Compartment());
  const whitespaceCompartmentRef = useRef(new Compartment());
  const readOnlyCompartmentRef = useRef(new Compartment());
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const onChangeRef = useRef(onChange);
  const onSaveRef = useRef(onSave);
  const onSelectionChangeRef = useRef(onSelectionChange);
  const initialValueRef = useRef(value);
  const initialShowWhitespaceRef = useRef(showWhitespace);
  onChangeRef.current = onChange;
  onSaveRef.current = onSave;
  onSelectionChangeRef.current = onSelectionChange;

  useEffect(() => {
    if (!hostRef.current) return;
    const view = new EditorView({
      state: EditorState.create({
        doc: initialValueRef.current,
        extensions: [
          basicSetup,
          localizedControlCharacters(() => previousTranslateRef.current),
          phrasesCompartmentRef.current.of(EditorState.phrases.of(editorPhrases(initialTranslateRef.current))),
          editorTheme,
          syntaxHighlighting(editorHighlightStyle),
          languageCompartmentRef.current.of([]),
          readOnlyCompartmentRef.current.of([EditorState.readOnly.of(readOnlyRef.current), EditorView.editable.of(!readOnlyRef.current)]),
          whitespaceCompartmentRef.current.of(initialShowWhitespaceRef.current ? [highlightWhitespace(), highlightTrailingWhitespace()] : []),
          keymap.of([indentWithTab]),
          Prec.highest(
            EditorView.domEventHandlers({
              keydown(event) {
                if (isShortcutSuppressed() || !matchesShortcut(event, saveBindingRef.current, true)) return false;
                event.preventDefault();
                event.stopPropagation();
                if (!readOnlyRef.current && !event.repeat) void onSaveRef.current();
                return true;
              },
            }),
          ),
          EditorView.updateListener.of((update) => {
            if (update.docChanged && !readOnlyRef.current) onChangeRef.current(update.state.doc.toString());
            if (update.selectionSet) {
              const selection = update.state.selection.main;
              onSelectionChangeRef.current?.({ from: selection.from, to: selection.to });
            }
          }),
        ],
      }),
      parent: hostRef.current,
    });
    viewRef.current = view;
    return () => {
      viewRef.current = null;
      view.destroy();
    };
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || previousTranslateRef.current === t) return;
    previousTranslateRef.current = t;
    // Search builds its labels when the panel opens. Reopen it with the existing query.
    const query = searchPanelOpen(view.state) ? getSearchQuery(view.state) : null;
    const lineInput = lineDialogInput(view.dom);
    const focused = document.activeElement;
    const focusName = focused instanceof HTMLElement && view.dom.contains(focused) ? focused.getAttribute('name') : null;
    if (query) closeSearchPanel(view);
    view.dispatch({ effects: phrasesCompartmentRef.current.reconfigure(EditorState.phrases.of(editorPhrases(t))) });
    if (query) {
      openSearchPanel(view);
      view.dispatch({ effects: setSearchQuery.of(query) });
      if (focusName)
        Array.from(view.dom.querySelectorAll<HTMLElement>('.cm-panel [name]'))
          .find((element) => element.getAttribute('name') === focusName)
          ?.focus();
      else if (focused instanceof HTMLElement && focused.isConnected) focused.focus();
    }
    if (lineInput) refreshLineDialog(view.dom, lineInput, focused === lineInput, t);
  }, [t]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || view.state.doc.toString() === value) return;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } });
  }, [value]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !position) return;
    const lineNumber = Number.isSafeInteger(position.line) ? Math.max(1, Math.min(position.line, view.state.doc.lines)) : 1;
    const line = view.state.doc.line(lineNumber);
    const column = Number.isSafeInteger(position.column) ? Math.max(0, Math.min(position.column! - 1, line.length)) : 0;
    const anchor = line.from + column;
    view.dispatch({ selection: { anchor }, effects: EditorView.scrollIntoView(anchor, { y: 'center' }) });
    view.focus();
  }, [path, position]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const definition = languageDefinitionForPath(path);
    let active = true;
    view.dispatch({ effects: languageCompartmentRef.current.reconfigure([]) });
    if (!definition)
      return () => {
        active = false;
      };
    void definition.load().then(
      (extension) => {
        if (active && viewRef.current) viewRef.current.dispatch({ effects: languageCompartmentRef.current.reconfigure(extension) });
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [path]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: whitespaceCompartmentRef.current.reconfigure(showWhitespace ? [highlightWhitespace(), highlightTrailingWhitespace()] : []),
    });
  }, [showWhitespace]);

  useEffect(() => {
    viewRef.current?.dispatch({ effects: readOnlyCompartmentRef.current.reconfigure([EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)]) });
  }, [readOnly]);

  return (
    <div
      data-tutorial="file-editor"
      ref={hostRef}
      className="working-file-viewer__code-editor"
      aria-label={t('ui.workingDirectoryCodeEditor.codeEditorForPath', { path })}
    />
  );
};
