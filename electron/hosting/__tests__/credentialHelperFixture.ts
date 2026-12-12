// The bridge appends its reset and helper after any inherited Git configuration.
export function credentialHelperCommand(env: NodeJS.ProcessEnv): string {
  for (let index = Number(env.GIT_CONFIG_COUNT) - 1; index >= 0; index--) {
    if (env[`GIT_CONFIG_KEY_${index}`] === 'credential.helper') return env[`GIT_CONFIG_VALUE_${index}`] ?? '';
  }
  throw new Error('Missing credential.helper in Git environment overrides');
}
