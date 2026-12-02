import { createLanguageTranslations, createMessageError, type CatalogTranslateFn } from '@/i18nCore';
import { jsonSchemaClient } from '@/services/jsonSchemaClient';
import { parseJsonText } from './fileContentTransforms';

const defaultTranslate = createLanguageTranslations().t;

const yamlDocument = async (source: string, t: CatalogTranslateFn) => {
  const { parseDocument } = await import('yaml');
  const document = parseDocument(source, { prettyErrors: true, uniqueKeys: true });
  if (document.errors.length > 0)
    throw new Error(t('ui.workingDirectoryFileTools.invalidYaml', { details: document.errors.map((error) => error.message).join('\n') }));
  return document;
};

export const formatYamlText = async (source: string, t = defaultTranslate): Promise<string> =>
  (await yamlDocument(source, t)).toString({ indent: 2, lineWidth: 0 });

export const validateYamlText = async (source: string, t = defaultTranslate): Promise<void> => {
  await yamlDocument(source, t);
};

export const jsonToYaml = async (source: string): Promise<string> => {
  const { stringify } = await import('yaml');
  return stringify(parseJsonText(source), { indent: 2, lineWidth: 0 });
};

export const yamlToJson = async (source: string, t = defaultTranslate): Promise<string> => JSON.stringify((await yamlDocument(source, t)).toJS(), null, 2);

const transformMarkup = async (syntax: 'html' | 'xml', transform: () => string | Promise<string>): Promise<string> => {
  try {
    return await transform();
  } catch (error) {
    const variables = { detail: error instanceof Error ? error.message : String(error) };
    throw syntax === 'html'
      ? createMessageError('ui.structuredContentTransforms.invalidHtml', variables)
      : createMessageError('ui.structuredContentTransforms.invalidXml', variables);
  }
};

export const formatXmlText = async (source: string): Promise<string> => {
  const { default: xmlFormat } = await import('xml-formatter');
  return transformMarkup('xml', () =>
    xmlFormat(source, {
      indentation: '  ',
      lineSeparator: '\n',
      strictMode: true,
      collapseContent: true,
    }),
  );
};

export const minifyXmlText = async (source: string): Promise<string> => {
  const { default: xmlFormat } = await import('xml-formatter');
  return transformMarkup('xml', () => xmlFormat.minify(source, { strictMode: true, collapseContent: true }));
};

export const formatHtmlText = async (source: string): Promise<string> => {
  const [{ format }, prettierHtmlPlugin] = await Promise.all([import('prettier/standalone'), import('prettier/plugins/html')]);
  return transformMarkup('html', () =>
    format(source, {
      parser: 'html',
      plugins: [prettierHtmlPlugin],
      tabWidth: 2,
      printWidth: 120,
      htmlWhitespaceSensitivity: 'css',
    }),
  );
};

export const minifyHtmlText = async (source: string): Promise<string> => {
  // The Node entry imports process-dependent CSS internals into the renderer.
  const { minify } = await import('html-minifier-terser/dist/htmlminifier.esm.bundle');
  return transformMarkup('html', () =>
    minify(source, {
      collapseWhitespace: true,
      conservativeCollapse: false,
      keepClosingSlash: true,
      minifyCSS: false,
      minifyJS: false,
      removeComments: true,
      removeRedundantAttributes: false,
    }),
  );
};

export const validateJsonWithSchema = async (source: string, schemaSource: string): Promise<string[]> => {
  const result = await jsonSchemaClient.validate({ source, schemaSource });
  if (!result.success) throw new Error(result.error);
  return result.data;
};
