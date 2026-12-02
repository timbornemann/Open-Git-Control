import { UtilityError } from './utilityMessages';
export const MAX_RELEASE_NOTES_INSTRUCTIONS_LENGTH = 16_000;

export function normalizeReleaseNotesInstructions(value: unknown): string {
  if (value === undefined) return '';
  if (typeof value !== 'string' || value.length > MAX_RELEASE_NOTES_INSTRUCTIONS_LENGTH)
    throw new UtilityError('errors.releaseInstructions', { limit: MAX_RELEASE_NOTES_INSTRUCTIONS_LENGTH });
  return value.trim();
}
