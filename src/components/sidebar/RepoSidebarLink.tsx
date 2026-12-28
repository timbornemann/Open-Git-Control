import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import './repoSidebarLink.css';

type Props = { label: string; icon: ReactNode; onOpen: () => void; current?: boolean };

export function RepoSidebarLink({ label, icon, onOpen, current }: Props) {
  return (
    <Button variant="ghost" className="repo-sidebar-link" icon={icon} aria-current={current ? 'page' : undefined} onClick={() => onOpen()}>
      <span>{label}</span>
      <ChevronRight size={12} aria-hidden="true" />
    </Button>
  );
}
