import { useI18n, type AppLanguage } from '@/i18n';
import { useEffect, useRef, useState } from 'react';
import { appClient } from '@/services/appClient';

export function useFeedbackDiagnostics(enabled: boolean) {
  const { t, language } = useI18n();
  const lifecycle = useRef({ generation: 0, loaded: null as AppLanguage | null, edited: false }).current;
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState({ value: '', status: 'idle' as 'idle' | 'loading' | 'ready' | 'error', error: '' });
  useEffect(() => {
    if (!enabled || lifecycle.edited || lifecycle.loaded === language || !appClient.isAvailable()) return;
    const request = ++lifecycle.generation;
    setState((previous) => ({ ...previous, status: 'loading', error: '' }));
    void appClient.getDiagnosticsReport(t).then(
      (report) => {
        if (lifecycle.generation !== request) return;
        lifecycle.loaded = report.success ? language : null;
        setState(report.success ? { value: report.data.report, status: 'ready', error: '' } : { value: '', status: 'error', error: report.error });
      },
      (error: unknown) => {
        if (lifecycle.generation === request) setState({ value: '', status: 'error', error: error instanceof Error ? error.message : String(error) });
      },
    );
    return () => {
      lifecycle.generation++;
    };
  }, [enabled, retry, lifecycle, t, language]);
  return {
    ...state,
    pending: enabled && state.status !== 'ready',
    edit: (value: string) => {
      lifecycle.edited = true;
      lifecycle.generation++;
      setState({ value, status: 'ready', error: '' });
    },
    retry: () => {
      lifecycle.loaded = null;
      lifecycle.edited = false;
      setRetry((previous) => previous + 1);
    },
  };
}
