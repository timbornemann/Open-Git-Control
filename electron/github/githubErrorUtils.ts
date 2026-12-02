import { nativeMessage, nativeErrorMessage } from '../main-process/nativeMessage';
type GithubErrorLike = {
  status?: unknown;
  message?: unknown;
  response?: {
    status?: unknown;
    data?: unknown;
  };
};

const MAX_USER_FACING_ERROR_LENGTH = 500;

export function getGithubErrorStatus(error: unknown): number | null {
  if (!error || typeof error !== 'object') return null;
  const candidate = error as GithubErrorLike;
  const status = Number(candidate.status ?? candidate.response?.status);
  return Number.isInteger(status) ? status : null;
}

export function getGithubRawErrorMessage(error: unknown): string {
  if (typeof error === 'string') return error.trim();
  if (error instanceof Error) return error.message.trim();
  if (!error || typeof error !== 'object') return '';
  const message = (error as GithubErrorLike).message;
  return typeof message === 'string' ? message.trim() : '';
}

function getGithubResponseMessage(error: unknown): string {
  if (!error || typeof error !== 'object') return '';
  const data = (error as GithubErrorLike).response?.data;
  if (!data || typeof data !== 'object') return '';
  const message = (data as { message?: unknown }).message;
  return typeof message === 'string' ? message.trim() : '';
}

function isHtmlErrorPage(value: string): boolean {
  return /<!doctype\s+html|<html(?:\s|>)|<\/html>/i.test(value);
}

function messageForStatus(status: number, fallback: string): string {
  if (status === 401) return nativeMessage('github.errors.unauthorized');
  if (status === 403) return nativeMessage('github.errors.denied');
  if (status === 404) return nativeMessage('github.errors.notFound');
  if (status === 429) return nativeMessage('github.errors.rateLimited');
  if (status === 502 || status === 503 || status === 504) return nativeMessage('github.errors.unavailable', { status });
  return nativeMessage('github.errors.http', { fallback, status });
}

export function getGithubUserFacingErrorMessage(error: unknown, fallback: string): string {
  const status = getGithubErrorStatus(error);
  const responseMessage = getGithubResponseMessage(error);
  const message = responseMessage || (error instanceof Error ? nativeErrorMessage(error) : getGithubRawErrorMessage(error));

  if (!message) return status === null ? fallback : messageForStatus(status, fallback);
  if (isHtmlErrorPage(message) || message.length > MAX_USER_FACING_ERROR_LENGTH) {
    return status === null ? nativeMessage('github.errors.unexpectedPage') : messageForStatus(status, fallback);
  }

  return message;
}
