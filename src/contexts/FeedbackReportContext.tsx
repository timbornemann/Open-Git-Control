import React from 'react';
import { FeedbackReportDialog, type FeedbackDialogRequest } from '@/components/feedback/FeedbackReportDialog';
import { useUIStore } from '@/contexts/AppStateContext';
import { useHostingState } from '@/components/hosting/hostingState';
import { appClient } from '@/services/appClient';
import { useOpenExternalUrl } from '@/hooks/useOpenExternalUrl';
import type { FeedbackReportAreaDto, FeedbackReportCapabilityDto, FeedbackReportCategoryDto } from '@/types/feedbackDtos';
import { notificationCopyText } from '@/utils/gitFailure';

export type FeedbackToast = { id: number; msg: string; isError: boolean; detail?: string; technicalDetails?: string };
export type FeedbackToastStatus = { state: 'idle' | 'reported'; issueNumber?: number; htmlUrl?: string };

type FeedbackReportContextValue = {
  capability: FeedbackReportCapabilityDto | null;
  openManualReport: (category: FeedbackReportCategoryDto, request?: Partial<FeedbackDialogRequest>) => void;
  getToastStatus: (id: number) => FeedbackToastStatus;
  handleToastAction: (toast: FeedbackToast) => void;
};

const FeedbackReportContext = React.createContext<FeedbackReportContextValue | null>(null);

const areaForTab = (tab: string): FeedbackReportAreaDto => {
  if (tab === 'github') return 'GitHub integration';
  if (tab === 'settings') return 'Settings';
  if (tab === 'planner') return 'Project planning';
  if (tab === 'repo') return 'Repository workspace';
  return 'Other';
};

export const FeedbackReportProvider = ({ children }: { children: React.ReactNode }) => {
  const openExternalUrl = useOpenExternalUrl();
  const activeTab = useUIStore((state) => state.activeTab);
  const hostingConnections = useHostingState((state) => state.connections);
  const appDialogOpen = useUIStore((state) => Boolean(state.confirmDialog || state.inputDialog));
  const [capability, setCapability] = React.useState<FeedbackReportCapabilityDto | null>(null);
  const [dialogRequest, setDialogRequest] = React.useState<FeedbackDialogRequest | null>(null);
  const [toastStatuses, setToastStatuses] = React.useState<Record<number, FeedbackToastStatus>>({});

  const refreshCapability = React.useCallback(async () => {
    if (!appClient.isAvailable()) return null;
    try {
      const next = await appClient.getFeedbackReportCapability();
      setCapability(next);
      return next;
    } catch {
      const unavailable: FeedbackReportCapabilityDto = { directSubmissionAvailable: false, reason: 'not-authenticated' };
      setCapability(unavailable);
      return unavailable;
    }
  }, []);

  React.useEffect(() => {
    void refreshCapability();
  }, [hostingConnections, refreshCapability]);

  const setToastStatus = React.useCallback((id: number, status: FeedbackToastStatus) => {
    setToastStatuses((current) => ({ ...current, [id]: status }));
  }, []);

  const openManualReport = React.useCallback(
    (category: FeedbackReportCategoryDto, request: Partial<FeedbackDialogRequest> = {}) => {
      setDialogRequest({ category, source: request.source || 'settings', area: request.area || areaForTab(activeTab), ...request });
    },
    [activeTab],
  );

  const handleToastAction = React.useCallback(
    (toast: FeedbackToast) => {
      const status = toastStatuses[toast.id];
      if (status?.state === 'reported' && status.htmlUrl) {
        void openExternalUrl(status.htmlUrl);
        return;
      }
      openManualReport('bug', { source: 'error-toast', errorMessage: notificationCopyText(toast), toastId: toast.id, area: areaForTab(activeTab) });
    },
    [activeTab, openExternalUrl, openManualReport, toastStatuses],
  );

  const value = React.useMemo<FeedbackReportContextValue>(
    () => ({
      capability,
      openManualReport,
      getToastStatus: (id) => toastStatuses[id] || { state: 'idle' },
      handleToastAction,
    }),
    [capability, handleToastAction, openManualReport, toastStatuses],
  );

  return (
    <FeedbackReportContext.Provider value={value}>
      {children}
      {!appDialogOpen && dialogRequest && (
        <FeedbackReportDialog
          request={dialogRequest}
          onClose={() => setDialogRequest(null)}
          onReported={(toastId, issue) => {
            if (toastId !== undefined) setToastStatus(toastId, { state: 'reported', ...issue });
          }}
        />
      )}
    </FeedbackReportContext.Provider>
  );
};

export const useFeedbackReport = (): FeedbackReportContextValue => {
  const value = React.useContext(FeedbackReportContext);
  if (!value) throw new Error('useFeedbackReport must be used within FeedbackReportProvider');
  return value;
};

export const useOptionalFeedbackReport = (): FeedbackReportContextValue | null => React.useContext(FeedbackReportContext);
