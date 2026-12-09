export const optionName = (value: string): string => value.split('=', 1)[0];

const GIT_GLOBAL_OPTIONS_WITH_VALUE = new Set(['-c', '-C', '--config-env', '--exec-path', '--git-dir', '--namespace', '--super-prefix', '--work-tree']);
const GIT_GLOBAL_FLAG_OPTIONS = new Set([
  '--bare',
  '--html-path',
  '--info-path',
  '--literal-pathspecs',
  '--man-path',
  '--no-lazy-fetch',
  '--no-optional-locks',
  '--no-pager',
  '--no-replace-objects',
  '--paginate',
  '-p',
  '--version',
]);

export const commandArguments = (args: string[]): string[] => {
  let index = 0;
  while (index < args.length) {
    const token = String(args[index]);
    if (GIT_GLOBAL_OPTIONS_WITH_VALUE.has(token)) {
      index += 2;
      continue;
    }
    const name = optionName(token);
    if (GIT_GLOBAL_OPTIONS_WITH_VALUE.has(name) || GIT_GLOBAL_FLAG_OPTIONS.has(token)) {
      index += 1;
      continue;
    }
    break;
  }
  return args.slice(index);
};
