import { createHash } from 'crypto';

export const normalizePushArgs = (rawArgs: unknown[]): string[] => rawArgs.filter((arg): arg is string => typeof arg === 'string');
export const preflightSources = (args: unknown): string[] =>
  Array.isArray(args)
    ? normalizePushArgs(args)
        .slice(1)
        .map((arg) => arg.split(':')[0])
    : [];
export const pushArgsKey = (rawArgs: unknown[]): string =>
  createHash('sha256')
    .update(JSON.stringify(normalizePushArgs(rawArgs)), 'utf8')
    .digest('hex');
