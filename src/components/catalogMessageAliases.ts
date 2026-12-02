import { translateFromCatalog } from '@/i18nCore';
import { APP_LANGUAGES } from '@/shared/languages';

/** Older IPC responses contain rendered diagnostics. Match only messages from the known operation. */
export function catalogMessageAliases(sourceToDisplayKey: Record<string, string>) {
  const aliases = new Map<string, string>();
  for (const [source, target] of Object.entries(sourceToDisplayKey)) {
    for (const language of APP_LANGUAGES) {
      aliases.set(translateFromCatalog(language, source), target);
      aliases.set(translateFromCatalog(language, target), target);
    }
  }
  return aliases;
}
