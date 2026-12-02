import { translateCatalog } from '@/shared/catalogTranslation';
import type { AppLanguage } from '@/shared/languages';
import { practiceCatalogs } from '@/shared/localization/practiceCatalogs';
import type { HunkExample } from '@/shared/tutorial/types';

export function hunkContent(version: HunkExample, language: AppLanguage): string {
  const lines = practiceCatalogs[language].files['readme-hunks'];
  const first = version === 'first' || version === 'all';
  return translateCatalog(practiceCatalogs, language, 'files.readme-hunks.template', {
    greeting: first || version === 'greeting' || version === 'first-two' ? lines.greetingAfter : lines.greetingBefore,
    author: first || version === 'first-two' ? lines.authorAfter : lines.authorBefore,
    status: first ? lines.statusAfter : lines.statusBefore,
    task: version === 'last' || version === 'all' ? lines.taskAfter : lines.taskBefore,
  });
}
