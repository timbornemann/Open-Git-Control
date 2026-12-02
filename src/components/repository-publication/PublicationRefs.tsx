import { useState } from 'react';
import { useI18n } from '@/i18n';
import { TextField } from '@/components/ui/TextField';
import { Button } from '@/components/ui/Button';
import { useOptionalRepositoryContext } from '@/contexts/AppStateContext';
import type { PublicationContext, PublicationSelection } from '@/types/repositoryPublication';

export function PublicationRefs({
  context,
  selection,
  update,
  disabled,
}: {
  context: PublicationContext;
  selection: PublicationSelection;
  update: (value: PublicationSelection) => void;
  disabled: boolean;
}) {
  const { t } = useI18n();
  const showBranchCreator = useOptionalRepositoryContext()?.onSetCreatingBranch;
  const [advanced, setAdvanced] = useState(false);
  const main = selection.branches[0];
  return (
    <div className="publication-refs">
      <div className="publication-grid">
        <label>
          {t('ui.publicationRefs.mainBranch')}
          <select
            aria-label={t('ui.publicationRefs.mainBranch')}
            value={main?.sourceBranch || ''}
            disabled={disabled || !context.branches.length}
            onChange={(event) => {
              const sourceBranch = event.target.value;
              update({
                ...selection,
                branches: sourceBranch
                  ? [{ sourceBranch, destinationBranch: sourceBranch }, ...selection.branches.filter((b) => b.sourceBranch !== sourceBranch && b !== main)]
                  : [],
              });
            }}
          >
            <option value="">{t('ui.publicationRefs.chooseBranch')}</option>
            {context.branches.map((b) => (
              <option key={b.name} value={b.name}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('ui.publicationRefs.branchAtHostingTarget')}
          <TextField
            value={main?.destinationBranch || ''}
            disabled={disabled || !main}
            onChange={(event) =>
              update({ ...selection, branches: selection.branches.map((b, i) => (i ? b : { ...b, destinationBranch: event.target.value })) })
            }
          />
        </label>
      </div>
      <p className="publication-help">
        {!context.snapshot.branch
          ? t('ui.publicationRefs.detachedHeadChooseALocalBranchOr')
          : !context.branches.length
            ? t('ui.publicationRefs.noCommitsYetYouCanCreateAnd')
            : t('ui.publicationRefs.theSelectedBranchIsPublishedWithIts')}
      </p>
      {!context.snapshot.branch && showBranchCreator && (
        <Button disabled={disabled} onClick={() => showBranchCreator(true)}>
          {t('ui.publicationRefs.createBranch')}
        </Button>
      )}
      <details open={advanced} onToggle={(event) => setAdvanced(event.currentTarget.open)}>
        <summary>
          {t('ui.publicationRefs.additionalBranchesAndTags')} · {Math.max(0, selection.branches.length - 1)} / {selection.tagNames.length}
        </summary>
        <div className="publication-ref-lists">
          <div>
            <strong>{t('ui.publicationRefs.additionalBranches')}</strong>
            {context.branches
              .filter((b) => b.name !== main?.sourceBranch)
              .map((branch) => {
                const selected = selection.branches.find((b) => b.sourceBranch === branch.name);
                return (
                  <div className="publication-ref-row" key={branch.name}>
                    <label className="publication-check">
                      <input
                        type="checkbox"
                        disabled={disabled || !main}
                        checked={Boolean(selected)}
                        onChange={(event) =>
                          update({
                            ...selection,
                            branches: event.target.checked
                              ? [...selection.branches, { sourceBranch: branch.name, destinationBranch: branch.name }]
                              : selection.branches.filter((b) => b.sourceBranch !== branch.name),
                          })
                        }
                      />
                      {branch.name}
                    </label>
                    {selected && (
                      <TextField
                        aria-label={t('ui.publicationRefs.targetBranchForName', { name: branch.name })}
                        disabled={disabled}
                        value={selected.destinationBranch}
                        onChange={(event) =>
                          update({
                            ...selection,
                            branches: selection.branches.map((b) => (b === selected ? { ...b, destinationBranch: event.target.value } : b)),
                          })
                        }
                      />
                    )}
                  </div>
                );
              })}
          </div>
          <div>
            <strong>{t('ui.publicationRefs.tags')}</strong>
            {context.tags.length ? (
              context.tags.map((tag) => (
                <label className="publication-check publication-ref-row" key={tag.name}>
                  <input
                    type="checkbox"
                    checked={selection.tagNames.includes(tag.name)}
                    disabled={disabled || !main}
                    onChange={(event) =>
                      update({
                        ...selection,
                        tagNames: event.target.checked ? [...selection.tagNames, tag.name] : selection.tagNames.filter((name) => name !== tag.name),
                      })
                    }
                  />
                  {tag.name}
                </label>
              ))
            ) : (
              <small>{t('ui.publicationRefs.noLocalTags')}</small>
            )}
          </div>
        </div>
      </details>
    </div>
  );
}
