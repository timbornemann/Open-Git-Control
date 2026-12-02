import React, { useLayoutEffect, useRef } from 'react';
import type { GitMergeMode } from '@/types/git';
import { useI18n } from '@/i18n';
import { isPrimaryBranchName } from '@/shared/git/branchProtection';

type BranchContextMenuState = { x: number; y: number; branch: string; isHead: boolean; isProtected?: boolean } | null;

type Props = {
  branchContextMenu: BranchContextMenuState;
  setBranchContextMenu: (value: BranchContextMenuState) => void;
  onCheckout: (branch: string) => void;
  onMerge: (branch: string, mode: GitMergeMode) => void;
  onRename: (branch: string) => void;
  onDelete: (branch: string) => void;
};

type MenuLabelProps = {
  label: React.ReactNode;
  help: React.ReactNode;
};

const MenuLabel: React.FC<MenuLabelProps> = ({ label, help }) => (
  <span className="ctx-menu-label">
    <span>{label}</span>
    <span className="ctx-menu-help">{help}</span>
  </span>
);

export const BranchContextMenu: React.FC<Props> = ({ branchContextMenu, setBranchContextMenu, onCheckout, onMerge, onRename, onDelete }) => {
  const { t } = useI18n();
  const menuRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!branchContextMenu) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    menuRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    return () => {
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [branchContextMenu]);

  if (!branchContextMenu) return null;
  const isRemoteBranch = branchContextMenu.branch.startsWith('remotes/');
  const protectedBranch = branchContextMenu.isProtected || isPrimaryBranchName(branchContextMenu.branch);

  return (
    <div
      className="ctx-menu-backdrop"
      onClick={(e) => {
        e.stopPropagation();
        setBranchContextMenu(null);
      }}
    >
      <div
        className="ctx-menu"
        ref={menuRef}
        tabIndex={-1}
        role="menu"
        aria-label={t('ui.branchContextMenu.branchActions')}
        data-tutorial="branch-menu"
        data-branch-name={branchContextMenu.branch}
        style={{ left: branchContextMenu.x, top: branchContextMenu.y }}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            setBranchContextMenu(null);
            return;
          }
          if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
          const items = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')];
          if (!items.length) return;
          const current = items.indexOf(document.activeElement as HTMLButtonElement);
          const next =
            event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : (current + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length;
          event.preventDefault();
          event.stopPropagation();
          items[next].focus();
        }}
      >
        <div className="ctx-menu-header">{branchContextMenu.branch}</div>
        {!branchContextMenu.isHead && (
          <button
            role="menuitem"
            data-branch-action="checkout"
            className="ctx-menu-item"
            title={
              isRemoteBranch
                ? t('generated.components.layout.branchcontextmenu.creates_or_opens_a_local_tracking_branch_for_this_remote_fb70f9fa')
                : t('generated.components.layout.branchcontextmenu.switches_to_this_local_branch_ad1a868d')
            }
            onClick={() => {
              const b = branchContextMenu.branch;
              setBranchContextMenu(null);
              onCheckout(b);
            }}
          >
            <span className="ctx-menu-icon" aria-hidden="true">
              {t('ui.menuAbbreviations.checkout')}
            </span>
            <MenuLabel
              label={
                isRemoteBranch
                  ? t('generated.components.layout.branchcontextmenu.checkout_tracking_branch_72fd20f4')
                  : t('generated.components.layout.branchcontextmenu.checkout_d9bc41ee')
              }
              help={
                isRemoteBranch
                  ? t('generated.components.layout.branchcontextmenu.creates_a_local_branch_when_needed_and_tracks_the_remote_926cdb5d')
                  : t('generated.components.layout.branchcontextmenu.switches_your_working_tree_to_this_branch_447f4c22')
              }
            />
          </button>
        )}
        {!branchContextMenu.isHead && (
          <>
            <button
              role="menuitem"
              data-branch-action="merge-default"
              className="ctx-menu-item"
              title={t('generated.components.layout.branchcontextmenu.merges_this_branch_into_the_currently_checked_out_branch_88f4ab90')}
              onClick={() => {
                const b = branchContextMenu.branch;
                setBranchContextMenu(null);
                onMerge(b, 'default');
              }}
            >
              <span className="ctx-menu-icon" aria-hidden="true">
                {t('ui.menuAbbreviations.merge')}
              </span>
              <MenuLabel
                label={t('generated.components.layout.branchcontextmenu.merge_into_current_branch_07cabe72')}
                help={t('generated.components.layout.branchcontextmenu.default_merge_git_decides_fast_forward_or_merge_commit_7a51dc34')}
              />
            </button>
            <button
              role="menuitem"
              data-branch-action="merge-no-ff"
              className="ctx-menu-item"
              title={t('generated.components.layout.branchcontextmenu.forces_a_merge_commit_even_when_fast_forward_would_be_po_06b29673')}
              onClick={() => {
                const b = branchContextMenu.branch;
                setBranchContextMenu(null);
                onMerge(b, 'noFf');
              }}
            >
              <span className="ctx-menu-icon" aria-hidden="true">
                {t('ui.menuAbbreviations.noFastForward')}
              </span>
              <MenuLabel
                label={t('generated.components.layout.branchcontextmenu.merge_no_ff_67561214')}
                help={t('generated.components.layout.branchcontextmenu.creates_a_merge_commit_intentionally_for_visible_history_3f43a889')}
              />
            </button>
            <button
              role="menuitem"
              data-branch-action="merge-squash"
              className="ctx-menu-item"
              title={t('generated.components.layout.branchcontextmenu.squashes_this_branch_into_one_new_commit_d95843c2')}
              onClick={() => {
                const b = branchContextMenu.branch;
                setBranchContextMenu(null);
                onMerge(b, 'squash');
              }}
            >
              <span className="ctx-menu-icon" aria-hidden="true">
                {t('ui.menuAbbreviations.squash')}
              </span>
              <MenuLabel
                label={t('generated.components.layout.branchcontextmenu.squash_merge_1e4db720')}
                help={t('generated.components.layout.branchcontextmenu.applies_the_changes_as_one_new_commit_without_branch_his_e7f8d104')}
              />
            </button>
            <button
              role="menuitem"
              data-branch-action="merge-ff-only"
              className="ctx-menu-item"
              title={t('generated.components.layout.branchcontextmenu.runs_only_if_the_current_branch_can_be_fast_forwarded_wi_06ba4fc6')}
              onClick={() => {
                const b = branchContextMenu.branch;
                setBranchContextMenu(null);
                onMerge(b, 'ffOnly');
              }}
            >
              <span className="ctx-menu-icon" aria-hidden="true">
                {t('ui.menuAbbreviations.fastForward')}
              </span>
              <MenuLabel
                label={t('generated.components.layout.branchcontextmenu.fast_forward_only_ff_only_247cf7fb')}
                help={t('generated.components.layout.branchcontextmenu.stops_if_a_real_merge_would_be_required_afb862e2')}
              />
            </button>
          </>
        )}
        {!branchContextMenu.branch.startsWith('remotes/') && (
          <button
            role="menuitem"
            data-branch-action="rename"
            className="ctx-menu-item"
            title={t('generated.components.layout.branchcontextmenu.renames_this_local_branch_1c165d74')}
            onClick={() => {
              const b = branchContextMenu.branch;
              setBranchContextMenu(null);
              onRename(b);
            }}
          >
            <span className="ctx-menu-icon" aria-hidden="true">
              {t('ui.menuAbbreviations.rename')}
            </span>
            <MenuLabel
              label={t('generated.components.layout.branchcontextmenu.rename_cd5280ff')}
              help={t('generated.components.layout.branchcontextmenu.changes_only_the_local_branch_name_73e31be2')}
            />
          </button>
        )}
        <div className="ctx-menu-sep" />
        {!branchContextMenu.isHead && !branchContextMenu.branch.startsWith('remotes/') && (
          <button
            role="menuitem"
            data-branch-action="delete"
            className="ctx-menu-item danger"
            disabled={protectedBranch}
            title={
              protectedBranch
                ? t('ui.branchContextMenu.thePrimaryBranchIsProtectedFromLocal')
                : t('generated.components.layout.branchcontextmenu.deletes_this_local_branch_04f13ca4')
            }
            onClick={() => {
              const b = branchContextMenu.branch;
              setBranchContextMenu(null);
              onDelete(b);
            }}
          >
            <span className="ctx-menu-icon" aria-hidden="true">
              {t('ui.menuAbbreviations.delete')}
            </span>
            <MenuLabel
              label={t('generated.components.layout.branchcontextmenu.delete_branch_a5055577')}
              help={
                protectedBranch
                  ? t('ui.branchContextMenu.protectedPrimaryBranch')
                  : t('generated.components.layout.branchcontextmenu.removes_the_local_branch_remote_branches_are_untouched_e5d04caa')
              }
            />
          </button>
        )}
      </div>
    </div>
  );
};
