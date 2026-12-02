import { localizeError } from '@/shared/utilityMessages';
import { useI18n } from '@/i18n';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CaseSensitive, File, FileSearch, Replace, ReplaceAll, Search } from 'lucide-react';
import { useUIContext } from '@/contexts/AppStateContext';
import { useAppToastSetter } from '@/hooks/useAppToast';
import { gitClient } from '@/services/gitClient';
import type {
  WorkingDirectorySearchFileDto,
  WorkingDirectorySearchMatchDto,
  WorkingDirectorySearchModeDto,
  WorkingDirectorySearchResultDto,
} from '@/shared/ipc/contracts/git';
import { confirmWorkingDirectoryNavigation } from './workingDirectoryNavigationGuard';
import '@/styles/working-directory-search.css';

type Props = {
  repoPath: string;
  onOpenFile: (path: string) => void;
  onFilesChanged: (paths: string[]) => Promise<void>;
  activeFilePath?: string | null;
};

const EMPTY_RESULT: WorkingDirectorySearchResultDto = {
  files: [],
  totalMatches: 0,
  scannedFiles: 0,
  truncated: false,
};

const HighlightedPreview: React.FC<{ match: WorkingDirectorySearchMatchDto }> = ({ match }) => {
  const matchEnd = match.previewMatchStart + match.matchLength;
  return (
    <span className="working-search-match__preview">
      {match.preview.slice(0, match.previewMatchStart)}
      <mark>{match.preview.slice(match.previewMatchStart, matchEnd)}</mark>
      {match.preview.slice(matchEnd)}
    </span>
  );
};

export const WorkingDirectorySearchPanel: React.FC<Props> = ({ repoPath, onOpenFile, onFilesChanged, activeFilePath = null }) => {
  const { t, locale } = useI18n();
  const { setConfirmDialog } = useUIContext();
  const setToast = useAppToastSetter();
  const [mode, setMode] = useState<WorkingDirectorySearchModeDto>('filename');
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [result, setResult] = useState<WorkingDirectorySearchResultDto>(EMPTY_RESULT);
  const [loading, setLoading] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestSequence = useRef(0);
  const [finishedSearch, setFinishedSearch] = useState(() => JSON.stringify(['', 'filename', false]));
  const searchIsCurrent = !loading && finishedSearch === JSON.stringify([query, mode, caseSensitive]);

  const executeSearch = useCallback(
    async (searchQuery: string, searchMode: WorkingDirectorySearchModeDto, matchCase: boolean) => {
      const sequence = ++requestSequence.current;
      if (!searchQuery) {
        setFinishedSearch(JSON.stringify([searchQuery, searchMode, matchCase]));
        setResult(EMPTY_RESULT);
        setError(null);
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const response = await gitClient.searchWorkingDirectory({ query: searchQuery, mode: searchMode, caseSensitive: matchCase }, repoPath);
        if (sequence !== requestSequence.current) return;
        if (!response.success) {
          setResult(EMPTY_RESULT);
          setError(response.error || t('ui.workingDirectorySearchPanel.couldNotSearchTheWorkingDirectory'));
          return;
        }
        setResult(response.data || EMPTY_RESULT);
      } catch (searchError: unknown) {
        if (sequence !== requestSequence.current) return;
        setResult(EMPTY_RESULT);
        setError(searchError instanceof Error ? localizeError(searchError, t) : t('ui.workingDirectorySearchPanel.couldNotSearchTheWorkingDirectory'));
      } finally {
        if (sequence === requestSequence.current) {
          setFinishedSearch(JSON.stringify([searchQuery, searchMode, matchCase]));
          setLoading(false);
        }
      }
    },
    [repoPath, t],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => void executeSearch(query, mode, caseSensitive), 250);
    return () => window.clearTimeout(timer);
  }, [caseSensitive, executeSearch, mode, query]);

  useEffect(
    () => () => {
      requestSequence.current += 1;
    },
    [],
  );

  const replace = useCallback(
    async (target?: { path: string; line: number; column: number }) => {
      if (!query || replacing || !searchIsCurrent) return;
      setReplacing(true);
      try {
        if (
          activeFilePath &&
          (!target || target.path === activeFilePath) &&
          !(await confirmWorkingDirectoryNavigation({
            kind: 'view',
            label: target
              ? t('ui.workingDirectorySearchPanel.replaceAResultInPath', { path: target.path })
              : t('ui.workingDirectorySearchPanel.replaceAllSearchResults'),
          }))
        ) {
          return;
        }
        const response = await gitClient.replaceWorkingDirectory(
          {
            query,
            replacement,
            caseSensitive,
            ...(target ? { target } : { all: true }),
          },
          repoPath,
        );
        if (!response.success || !response.data) {
          setToast({ msg: response.error || t('ui.workingDirectorySearchPanel.couldNotReplaceTheSearchResults'), isError: true });
          return;
        }
        if (response.data.paths.length > 0) await onFilesChanged(response.data.paths);
        const label = t('ui.workingDirectorySearchPanel.replacements', { count: response.data.replacements });
        setToast({ msg: label, isError: false });
        await executeSearch(query, mode, caseSensitive);
      } catch (replaceError: unknown) {
        setToast({
          msg: replaceError instanceof Error ? localizeError(replaceError, t) : t('ui.workingDirectorySearchPanel.couldNotReplaceTheSearchResults'),
          isError: true,
        });
      } finally {
        setReplacing(false);
      }
    },
    [activeFilePath, caseSensitive, executeSearch, mode, onFilesChanged, query, replacement, replacing, repoPath, searchIsCurrent, setToast, t],
  );

  const confirmReplaceAll = () => {
    if (!query || result.totalMatches === 0 || replacing || !searchIsCurrent) return;
    setConfirmDialog({
      variant: 'danger',
      title: t('ui.workingDirectorySearchPanel.replaceAllOccurrences'),
      message: t('ui.workingDirectorySearchPanel.replaceEveryOccurrenceOfQueryInThe', { query }),
      contextItems: [
        { label: t('ui.workingDirectorySearchPanel.occurrences'), value: String(result.totalMatches) },
        { label: t('ui.workingDirectorySearchPanel.filesShown'), value: String(result.files.length) },
      ],
      irreversible: false,
      consequences: t('ui.workingDirectorySearchPanel.matchingFilesWillBeChangedOnDisk'),
      confirmLabel: t('ui.workingDirectorySearchPanel.replaceAll'),
      onConfirm: () => replace(),
    });
  };

  const summary = loading
    ? t('ui.workingDirectorySearchPanel.searching')
    : !query
      ? mode === 'filename'
        ? t('ui.workingDirectorySearchPanel.enterAFileName')
        : t('ui.workingDirectorySearchPanel.enterTextToSearchInRepositoryFiles')
      : mode === 'filename'
        ? t('ui.workingDirectorySearchPanel.fileCount', { count: result.totalMatches })
        : t('ui.workingDirectorySearchPanel.contentCount', { matches: result.totalMatches, files: result.files.length });

  const renderFileNameResult = (fileResult: WorkingDirectorySearchFileDto) => (
    <button
      type="button"
      className="working-search-file-result"
      key={fileResult.path}
      data-search-path={fileResult.path}
      onClick={() => onOpenFile(fileResult.path)}
      title={fileResult.path}
    >
      <File size={14} />
      <span>
        <strong>{fileResult.name}</strong>
        {fileResult.path !== fileResult.name && <small>{fileResult.path}</small>}
      </span>
    </button>
  );

  const renderContentResult = (fileResult: WorkingDirectorySearchFileDto) => (
    <section className="working-search-result-group" key={fileResult.path} data-search-path={fileResult.path}>
      <button type="button" className="working-search-result-group__file" onClick={() => onOpenFile(fileResult.path)} title={fileResult.path}>
        <File size={14} />
        <strong>{fileResult.path}</strong>
        <span>{fileResult.matches.length.toLocaleString(locale)}</span>
      </button>
      {fileResult.matches.map((match) => (
        <div className="working-search-match" key={`${match.line}:${match.column}`} data-search-line={match.line} data-search-column={match.column}>
          <button type="button" className="working-search-match__open" onClick={() => onOpenFile(fileResult.path)}>
            <span className="working-search-match__location">
              {match.line}:{match.column}
            </span>
            <HighlightedPreview match={match} />
          </button>
          <button
            type="button"
            className="working-search-match__replace"
            aria-label={t('ui.workingDirectorySearchPanel.replaceMatchInPathAtLineLine', { path: fileResult.path, line: match.line })}
            title={t('ui.workingDirectorySearchPanel.replaceThisOccurrence')}
            disabled={replacing || !searchIsCurrent}
            onClick={() => void replace({ path: fileResult.path, line: match.line, column: match.column })}
          >
            <Replace size={13} />
          </button>
        </div>
      ))}
    </section>
  );

  return (
    <div className="working-search" data-search-settled={searchIsCurrent} data-search-count={result.totalMatches} data-search-files={result.files.length}>
      <div className="working-search__modes" role="tablist" aria-label={t('ui.workingDirectorySearchPanel.searchMode')}>
        <button
          type="button"
          role="tab"
          data-tutorial="file-search-names"
          aria-selected={mode === 'filename'}
          className={mode === 'filename' ? 'working-search__mode working-search__mode--active' : 'working-search__mode'}
          onClick={() => setMode('filename')}
        >
          <Search size={14} />
          {t('ui.workingDirectorySearchPanel.fileNames')}
        </button>
        <button
          type="button"
          role="tab"
          data-tutorial="file-search-contents"
          aria-selected={mode === 'content'}
          className={mode === 'content' ? 'working-search__mode working-search__mode--active' : 'working-search__mode'}
          onClick={() => setMode('content')}
        >
          <FileSearch size={14} />
          {t('ui.workingDirectorySearchPanel.fileContents')}
        </button>
      </div>
      <div className="working-search__query-row">
        <Search className="working-search__field-icon" size={14} />
        <input
          autoFocus
          className="working-search__input"
          data-tutorial="file-search-query"
          value={query}
          maxLength={1_000}
          placeholder={mode === 'filename' ? t('ui.workingDirectorySearchPanel.searchFileNames') : t('ui.workingDirectorySearchPanel.searchFileContents')}
          aria-label={mode === 'filename' ? t('ui.workingDirectorySearchPanel.searchFileNames2') : t('ui.workingDirectorySearchPanel.searchFileContents2')}
          onChange={(event) => setQuery(event.target.value.replace(/[\r\n]/g, ''))}
        />
        <button
          type="button"
          className={caseSensitive ? 'working-search__case working-search__case--active' : 'working-search__case'}
          aria-pressed={caseSensitive}
          aria-label={t('ui.workingDirectorySearchPanel.matchCase')}
          data-tutorial="file-search-case"
          title={t('ui.workingDirectorySearchPanel.matchCase')}
          onClick={() => setCaseSensitive((current) => !current)}
        >
          <CaseSensitive size={15} />
        </button>
      </div>
      {mode === 'content' && (
        <div className="working-search__replace-row">
          <Replace className="working-search__field-icon" size={14} />
          <input
            className="working-search__input"
            data-tutorial="file-search-replacement"
            value={replacement}
            maxLength={100_000}
            placeholder={t('ui.workingDirectorySearchPanel.replaceWith')}
            aria-label={t('ui.workingDirectorySearchPanel.replacementText')}
            onChange={(event) => setReplacement(event.target.value)}
          />
          <button
            type="button"
            className="working-search__replace-all"
            data-tutorial="file-search-all"
            disabled={!query || result.totalMatches === 0 || replacing || !searchIsCurrent}
            onClick={confirmReplaceAll}
            title={t('ui.workingDirectorySearchPanel.replaceAllOccurrences2')}
          >
            <ReplaceAll size={14} />
            <span>{t('ui.workingDirectorySearchPanel.all')}</span>
          </button>
        </div>
      )}
      <div className="working-search__summary" data-tutorial="file-search-summary" aria-live="polite">
        {summary}
      </div>
      {error && <div className="working-search__error">{error}</div>}
      {!error && result.truncated && <div className="working-search__notice">{t('ui.workingDirectorySearchPanel.onlyTheFirstMatchingResultLinesAre')}</div>}
      {!loading && !error && query && result.totalMatches === 0 && (
        <div className="working-search__empty">{t('ui.workingDirectorySearchPanel.noMatchesFound')}</div>
      )}
      <div className="working-search__results">{mode === 'filename' ? result.files.map(renderFileNameResult) : result.files.map(renderContentResult)}</div>
    </div>
  );
};
