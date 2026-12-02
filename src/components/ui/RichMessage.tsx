import { Fragment, type ReactNode } from 'react';
import { useI18n } from '@/i18n';

/** Keeps inline elements in the order chosen by the translator. Values are rendered as React children. */
export function RichMessage({ messageKey, values }: { messageKey: string; values: Record<string, ReactNode> }) {
  const { t } = useI18n();
  return (
    <>
      {t(messageKey)
        .split(/(\{[\w.-]+\})/)
        .map((part, index) => {
          const name = part.slice(1, -1);
          return part.startsWith('{') && Object.prototype.hasOwnProperty.call(values, name) ? <Fragment key={index}>{values[name]}</Fragment> : part;
        })}
    </>
  );
}
