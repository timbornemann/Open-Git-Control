import { parentPort, workerData } from 'node:worker_threads';
import { localizeUtilityError } from '../../src/shared/utilityMessages';
import { normalizeAppLanguage } from '../../src/shared/languages';
import { validateJsonSchema } from './validateJsonSchema';

const language = normalizeAppLanguage(workerData.language);
void validateJsonSchema(workerData, language).then(
  (data) => parentPort?.postMessage({ success: true, data }),
  (error: unknown) => parentPort?.postMessage({ success: false, error: localizeUtilityError(error, language) }),
);
