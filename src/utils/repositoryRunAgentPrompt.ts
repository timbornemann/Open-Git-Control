import type { AppLanguage } from '@/i18nCore';
import { createEmptyRepositoryRunConfig } from '@/types/repositoryRun';

type RepositoryRunAgentPromptParams = {
  language: AppLanguage;
  repositoryPath: string;
};

const EMPTY_CONFIG_TEMPLATE = JSON.stringify(createEmptyRepositoryRunConfig(), null, 2);

const escapeXml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const getConfigPath = (repositoryPath: string): string => {
  const root = repositoryPath.replace(/[\\/]+$/, '');
  const separator = root.includes('\\') ? '\\' : '/';
  return `${root}${separator}.Open-Git-Control${separator}run.json`;
};

const getPromptCopy = (language: AppLanguage) => {
  if (language === 'zh-CN') {
    return {
      task: '为此仓库创建或更新 Open Git Control 的运行配置。仅修改配置文件和所需的 .Open-Git-Control 目录结构。',
      procedure: [
        '先查看仓库指引（如 AGENTS.md）、现有配置和项目实际使用的脚本与工具。可参考 package.json、锁文件、Cargo.toml、pyproject.toml、go.mod、.sln 或构建文件。所有命令、依赖和脚本都应有据可查。',
        '如果 .Open-Git-Control 目录不存在，请先创建它，然后按下方的目标路径写入配置文件。命令将以仓库根目录作为工作目录。',
        '保留适用的现有步骤，修正与项目不符的步骤。仅为本项目适用且可执行的操作配置步骤，其余操作保留空的 steps 数组。',
        '按执行顺序排列步骤。任一步骤失败都会停止当前操作，因此请将前置步骤放在依赖它的步骤之前。',
        '最后确认 run.json 是有效的 JSON，且符合下方的格式要求，并简要说明选用的命令和目标文件路径。',
      ],
      rules: [
        'version 必须为数字 1。',
        'actions 必须包含 run、test、format、start 和 build 五项操作，每项都包含一个 steps 数组。',
        '每个步骤都需要一个在当前操作内唯一且稳定的 id、一个非空的 label 和一个 parser。parser 取值为 none、vitest-jest、eslint、typescript、prettier 或 diagnostic。',
        '平台命令可选。对于操作支持的每个平台，每个步骤都必须配置非空命令。windows 可使用 powershell 或 cmd，macos 使用 zsh，linux 使用 bash。',
        '步骤的平台字段仅限 windows、macos 和 linux。每个已设置的平台字段只包含 shell 和 command。id 最长 120 个字符，label 最长 160 个字符，command 最长 16000 个字符。每项操作最多 24 个步骤。',
        '根据输出选择解析器：Vitest/Jest 使用 vitest-jest，ESLint 使用 eslint，TypeScript 使用 typescript，Prettier 使用 prettier。含有可识别文件和行号的通用诊断输出使用 diagnostic，其他情况使用 none。',
      ],
      exampleTitle: '单个步骤的示例（请按项目实际情况调整命令及可选的平台字段）',
      templateTitle: '目标配置文件的完整空模板',
    };
  }
  if (language === 'de') {
    return {
      task: 'Erstelle oder aktualisiere die Run-Konfiguration von Open Git Control fuer dieses Repository. Aendere dabei nur die Konfigurationsdatei und die fuer sie erforderliche .Open-Git-Control-Ordnerstruktur.',
      procedure: [
        'Pruefe zuerst Repository-Anweisungen (z. B. AGENTS.md), die vorhandene Konfiguration sowie die tatsaechlichen Skripte und Werkzeuge des Projekts (z. B. package.json, Lockfiles, Cargo.toml, pyproject.toml, go.mod, .sln oder Build-Dateien). Erfinde keine Befehle, Abhaengigkeiten oder Skripte.',
        'Lege .Open-Git-Control an, falls der Ordner fehlt, und schreibe die Datei exakt an den unten angegebenen Zielpfad. Die Befehle werden spaeter mit dem Repository-Stamm als Arbeitsverzeichnis ausgefuehrt.',
        'Behalte passende, bereits vorhandene Schritte bei und korrigiere sie nur, wenn sie nicht zum untersuchten Projekt passen. Lege nur Aktionen an, die im Projekt sinnvoll und ausfuehrbar sind; nicht verwendete Aktionen bleiben mit einem leeren steps-Array erhalten.',
        'Ordne Schritte in ihrer gewuenschten Ausfuehrungsreihenfolge an. Ein fehlgeschlagener Schritt beendet die jeweilige Aktion, daher muessen vorbereitende Schritte vor abhaengigen Schritten stehen.',
        'Pruefe vor Abschluss, dass run.json valides JSON ist und exakt dem beschriebenen Schema entspricht. Antworte danach kurz mit den gewaehlten Befehlen und dem Zielpfad.',
      ],
      rules: [
        'version muss die Zahl 1 sein.',
        'actions muss alle fuenf Aktionen run, test, format, start und build enthalten. Jede Aktion enthaelt ein steps-Array.',
        'Jeder Schritt benoetigt eine innerhalb seiner Aktion eindeutige, stabile id, ein nicht leeres label und genau einen parser aus: none, vitest-jest, eslint, typescript, prettier, diagnostic.',
        'Plattformbefehle sind optional, aber jeder Schritt einer Aktion braucht fuer jede Plattform, auf der diese Aktion nutzbar sein soll, einen nicht leeren Befehl. Verwende nur die erlaubten Shells: windows = powershell oder cmd; macos = zsh; linux = bash.',
        'Verwende pro Schritt nur die Plattformfelder windows, macos und linux. Jedes vorhandene Plattformfeld hat genau shell und command. Halte ids bei maximal 120 Zeichen, labels bei maximal 160 Zeichen, commands bei maximal 16.000 Zeichen und verwende hoechstens 24 Schritte pro Aktion.',
        'Waehle den Parser passend zur Ausgabe: vitest-jest fuer Vitest/Jest, eslint fuer ESLint, typescript fuer TypeScript-Diagnosen, prettier fuer Prettier und diagnostic fuer allgemein erkennbare Datei-/Zeilen-Diagnosen; sonst none.',
      ],
      exampleTitle: 'Form eines einzelnen Schritts (Befehle und optionale Plattformfelder an das untersuchte Projekt anpassen)',
      templateTitle: 'Leere, vollstaendige Vorlage fuer die Ziel-Datei',
    };
  }

  return {
    task: 'Create or update the Open Git Control run configuration for this repository. Change only the configuration file and the .Open-Git-Control directory structure required for it.',
    procedure: [
      "First inspect repository instructions (for example AGENTS.md), the existing configuration, and the project's actual scripts and tooling (for example package.json, lockfiles, Cargo.toml, pyproject.toml, go.mod, .sln, or build files). Do not invent commands, dependencies, or scripts.",
      'Create .Open-Git-Control if it does not exist, then write the file exactly to the target path below. Commands will later run with the repository root as their working directory.',
      'Keep suitable existing steps and correct them only when they do not fit the inspected project. Add only actions that are meaningful and executable for this project; leave unused actions with an empty steps array.',
      'Put steps in their intended execution order. A failed step stops its action, so prerequisite steps must come before dependent steps.',
      'Before finishing, verify that run.json is valid JSON and exactly follows the schema below. Then briefly report the selected commands and target path.',
    ],
    rules: [
      'version must be the number 1.',
      'actions must contain all five actions: run, test, format, start, and build. Each action contains a steps array.',
      'Every step needs a stable id that is unique within its action, a non-empty label, and exactly one parser from: none, vitest-jest, eslint, typescript, prettier, diagnostic.',
      'Platform commands are optional, but every step in an action needs a non-empty command for every platform where that action should be available. Use only these shells: windows = powershell or cmd; macos = zsh; linux = bash.',
      'Use only the platform fields windows, macos, and linux on a step. Each present platform field has exactly shell and command. Keep ids at most 120 characters, labels at most 160 characters, commands at most 16,000 characters, and use at most 24 steps per action.',
      'Choose the output parser to match the command: vitest-jest for Vitest/Jest, eslint for ESLint, typescript for TypeScript diagnostics, prettier for Prettier, and diagnostic for generally recognizable file/line diagnostics; otherwise use none.',
    ],
    exampleTitle: 'Shape of one step (adapt commands and optional platform fields to the inspected project)',
    templateTitle: 'Empty, complete template for the target file',
  };
};

export const buildRepositoryRunAgentPrompt = ({ language, repositoryPath }: RepositoryRunAgentPromptParams): string => {
  const copy = getPromptCopy(language);
  const configPath = getConfigPath(repositoryPath);
  const stepExample = {
    id: 'unique-step-id',
    label: 'Readable step label',
    parser: 'none',
    windows: { shell: 'powershell', command: 'project command for Windows' },
    macos: { shell: 'zsh', command: 'project command for macOS' },
    linux: { shell: 'bash', command: 'project command for Linux' },
  };
  const exampleTag = language === 'de' ? 'schritt_beispiel' : 'step_example';
  const templateTag = language === 'de' ? 'leere_vorlage' : 'empty_template';

  return [
    '<task>',
    copy.task,
    '</task>',
    '',
    '<repository_context>',
    `  <repository_root>${escapeXml(repositoryPath)}</repository_root>`,
    `  <target_file>${escapeXml(configPath)}</target_file>`,
    '</repository_context>',
    '',
    '<procedure>',
    ...copy.procedure.map((instruction, index) => `${index + 1}. ${instruction}`),
    '</procedure>',
    '',
    '<format_rules>',
    ...copy.rules.map((rule, index) => `${index + 1}. ${rule}`),
    '</format_rules>',
    '',
    `<${exampleTag}>`,
    copy.exampleTitle,
    '```json',
    JSON.stringify(stepExample, null, 2),
    '```',
    `</${exampleTag}>`,
    '',
    `<${templateTag}>`,
    copy.templateTitle,
    '```json',
    EMPTY_CONFIG_TEMPLATE,
    '```',
    `</${templateTag}>`,
  ].join('\n');
};
