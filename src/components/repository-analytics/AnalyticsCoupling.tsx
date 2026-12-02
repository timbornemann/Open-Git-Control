import { useEffect, useState } from 'react';
import { ArrowUpRight, FileCode2, Link2 } from 'lucide-react';
import { useI18n } from '@/i18n';
import type { AnalyticsCoupling as Coupling } from '@/shared/ipc/repositoryAnalytics';
import { AnalyticsEmpty, count, moveChartFocus, percent, percentWidth } from './AnalyticsCharts';
import { couplingPairKey } from './analyticsCouplingLayout';
import { useCouplingScene } from './analyticsCouplingScene';
import { AnalyticsCouplingNetwork } from './AnalyticsCouplingNetwork';
import { couplingSession } from './analyticsCouplingSession';
import './analyticsCoupling.css';

type Props = { rows: Coupling[]; maxCommits: number; loading?: boolean; onPath: (path: string) => void; sessionKey?: string };
const filename = (path: string) => path.slice(path.lastIndexOf('/') + 1);

export function AnalyticsCoupling({ rows, maxCommits, loading = false, onPath, sessionKey }: Props) {
  const { t, locale } = useI18n();
  const { scene, settling, lock } = useCouplingScene(rows, loading, sessionKey);
  const session = couplingSession(sessionKey);
  const [selectedFile, setSelectedFile] = useState(() => session?.selection?.file ?? '');
  const [selectedKey, setSelectedKey] = useState(() => session?.selection?.pair ?? '');
  useEffect(() => {
    if (session) session.selection = { file: selectedFile, pair: selectedKey };
  }, [session, selectedFile, selectedKey]);
  const file = scene.nodes.some((node) => node.path === selectedFile) ? selectedFile : '';
  const ranked = [...rows].sort((a, b) => b.commits - a.commits || couplingPairKey(a).localeCompare(couplingPairKey(b)));
  const connections = file ? ranked.filter((pair) => pair.first === file || pair.second === file) : ranked;
  const selected = connections.find((pair) => couplingPairKey(pair) === selectedKey) ?? connections[0];
  const max = rows.reduce((value, pair) => Math.max(value, pair.commits), Math.max(1, maxCommits));
  const selectFile = (path: string) => {
    lock();
    setSelectedFile(path);
    setSelectedKey('');
  };
  const selectPair = (pair: Coupling) => {
    lock();
    if (file && pair.first !== file && pair.second !== file) setSelectedFile('');
    setSelectedKey(couplingPairKey(pair));
  };
  return (
    <div className="analytics-coupling">
      <div className="analytics-coupling-toolbar">
        <span>
          {t('ui.counts.files', { count: scene.nodes.length, value: count(scene.nodes.length, locale) })} ·{' '}
          {t('ui.counts.connections', { count: rows.length, value: count(rows.length, locale) })}
        </span>
        <label>
          {t('ui.analyticsCoupling.selectFile')}
          <select className="ui-field" value={file} onChange={(event) => selectFile(event.target.value)}>
            <option value="">{t('ui.analyticsCoupling.allConnections')}</option>
            {scene.nodes.map((node) => (
              <option key={node.path} value={node.path}>
                {node.path}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="analytics-coupling-workspace">
        <AnalyticsCouplingNetwork
          scene={scene}
          rows={rows}
          file={file}
          selected={selected}
          max={max}
          loading={loading || settling}
          onInteract={lock}
          onSelectFile={selectFile}
          onSelectPair={selectPair}
          sessionKey={sessionKey}
        />
        <aside className="analytics-coupling-details" aria-label={t('ui.analyticsCoupling.connectionDetails')}>
          {selected ? (
            <>
              <div className="analytics-coupling-selection">
                <h4>
                  <Link2 size={15} aria-hidden="true" /> {t('ui.analyticsCoupling.changedTogether')}
                </h4>
                <div className="analytics-coupling-files">
                  {[selected.first, selected.second].map((path) => (
                    <button key={path} type="button" onClick={() => onPath(path)} aria-label={t('ui.analyticsCoupling.analyzeFilePath', { path })}>
                      <FileCode2 size={15} aria-hidden="true" />
                      <span>{path}</span>
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </button>
                  ))}
                </div>
                <dl className="analytics-coupling-metrics">
                  <div>
                    <dt>{t('ui.analyticsCoupling.sharedCommits')}</dt>
                    <dd className="analytics-coupling-count">{count(selected.commits, locale)}</dd>
                  </div>
                  <div>
                    <dt>{t('ui.analyticsCoupling.shareOfChangesTogether')}</dt>
                    <dd>{percent(selected.share, locale)}</dd>
                  </div>
                </dl>
                <div className="analytics-coupling-share" aria-hidden="true">
                  <span style={{ width: percentWidth(selected.share) }} />
                </div>
                <p>{t('ui.analyticsCoupling.shareOfAllCommitsThatChangeAt')}</p>
              </div>
              <div className="analytics-coupling-connections-heading">
                <h4>{file ? t('ui.analyticsCoupling.changedWithThisFile') : t('ui.analyticsCoupling.connections2')}</h4>
                <span>{count(connections.length, locale)}</span>
              </div>
              {file && (
                <p className="analytics-coupling-current-file" title={file}>
                  {file}
                </p>
              )}
              <div className="analytics-coupling-connections" role="group" aria-label={t('ui.analyticsCoupling.selectConnection')}>
                {connections.map((pair) => {
                  const key = couplingPairKey(pair);
                  const label = file ? (pair.first === file ? pair.second : pair.first) : `${filename(pair.first)} ↔ ${filename(pair.second)}`;
                  return (
                    <button
                      key={key}
                      type="button"
                      className="analytics-coupling-connection"
                      aria-pressed={key === couplingPairKey(selected)}
                      title={`${pair.first} ↔ ${pair.second}`}
                      aria-label={t('ui.analyticsCoupling.firstSecondCommitsSharedCommitsShare', {
                        first: pair.first,
                        second: pair.second,
                        count: pair.commits,
                        commits: count(pair.commits, locale),
                        share: percent(pair.share, locale),
                      })}
                      onClick={() => selectPair(pair)}
                      onKeyDown={moveChartFocus}
                    >
                      <span className="analytics-coupling-connection-name">{label}</span>
                      <span>
                        {count(pair.commits, locale)} <small>{t('ui.analyticsCoupling.commits')}</small>
                      </span>
                      <span className="analytics-coupling-connection-bar" aria-hidden="true">
                        <i style={{ width: percentWidth(pair.commits / max) }} />
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <AnalyticsEmpty>{t('ui.analyticsCoupling.selectAConnectionForDetails')}</AnalyticsEmpty>
          )}
        </aside>
      </div>
    </div>
  );
}
