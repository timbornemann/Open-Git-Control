// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { BlamePanel } from './BlamePanel';
import { DiffBlameCell } from '@/components/diff-viewer/DiffBlameCell';
import { I18nProvider } from '@/i18n';
it.each([
  ['de', 40, 'Noch nicht committet', 'Nicht committet'],
  ['en', 64, 'Not committed yet', 'Not committed yet'],
] as const)('shows localized blame labels for zero object IDs and preserves real commit metadata (%s)', (language, hashLength, panelLabel, diffLabel) => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host),
    select = vi.fn(),
    date = vi.fn(() => '20 Oct 2026');
  const lines = [
    {
      lineNumber: 1,
      commitHash: '00000000' + 'a'.repeat(32),
      abbrevHash: '0000000',
      author: 'Not Committed Yet',
      authorTime: '1792483200',
      summary: 'Saved change',
      content: 'Saved line',
    },
    {
      lineNumber: 2,
      commitHash: '0'.repeat(hashLength),
      abbrevHash: '0000000',
      author: 'Not Committed Yet',
      authorTime: '0',
      summary: 'Not Committed Yet',
      content: 'Uncommitted line',
    },
  ];
  lines.push({ ...lines[1], lineNumber: 3 });
  const blameMap = new Map(lines.map((line) => [line.lineNumber, line]));
  const diffRow = (rightNo: number) => ({ type: 'context' as const, text: '', leftNo: rightNo, rightNo });
  try {
    act(() =>
      root.render(
        <I18nProvider language={language}>
          <BlamePanel
            lines={lines}
            loading={false}
            error={null}
            hasMore={false}
            variant="detailed"
            formatBlameDate={date}
            onLoadMore={vi.fn()}
            onSelectCommit={select}
          />
          {lines.map(({ lineNumber }) => (
            <DiffBlameCell
              key={lineNumber}
              line={diffRow(lineNumber)}
              prevLine={diffRow(lineNumber - 1)}
              showBlame
              isBlameLoading={false}
              blameMap={blameMap}
              onNavigateToCommit={select}
            />
          ))}
        </I18nProvider>,
      ),
    );
    const buttons = host.querySelectorAll<HTMLButtonElement>('.file-blame-line__commit');
    expect(buttons[0].disabled).toBe(false);
    expect(buttons[1].disabled).toBe(true);
    expect(buttons[1].textContent).toBe(panelLabel);
    expect(buttons[1].getAttribute('aria-label')).toBe(panelLabel);
    expect(buttons[1].title).toBe(panelLabel);
    const titles = (selector: string) => Array.from(host.querySelectorAll<HTMLElement>(selector), (line) => line.title);
    expect(titles('.file-blame-line')).toEqual(['Not Committed Yet - Saved change', panelLabel, panelLabel]);
    expect(titles('.diff-blame-cell')).toEqual(['Not Committed Yet - Saved change', diffLabel, diffLabel]);
    expect(host.querySelectorAll('.diff-blame-cell.clickable')).toHaveLength(1);
    expect(host.querySelectorAll('.file-blame-line__date')).toHaveLength(1);
    expect(date).toHaveBeenCalledExactlyOnceWith('1792483200');
    act(() => {
      buttons[0].click();
      buttons[1].click();
    });
    expect(select).toHaveBeenCalledExactlyOnceWith(lines[0].commitHash);
  } finally {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
