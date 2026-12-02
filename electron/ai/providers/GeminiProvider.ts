import { nativeText } from '../../../src/shared/nativeTranslation';
import type { AppSettings } from '../../settings';
import type { AiConnectionResult, AiConnectionTestRequest, AiModelListRequest, AiProvider, AiTextRequest } from './AiProvider';
import { AI_DISCOVERY_TIMEOUT_MS, fetchJsonWithTimeout, fetchWithTimeout, safeString, uniqueSorted } from './providerUtils';

const GEMINI_API_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';

// The key travels in a header, never in the URL, where it could end up in
// proxy logs, error messages or diagnostics.
const geminiHeaders = (apiKey: string, headers: Record<string, string> = {}): Record<string, string> => ({ ...headers, 'x-goog-api-key': apiKey });

export function normalizeGeminiModel(model: string): string {
  const trimmed = model.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('models/') ? trimmed.slice('models/'.length) : trimmed;
}

export class GeminiProvider implements AiProvider {
  readonly id = 'gemini' as const;

  getSelectedModel(settings: AppSettings): string {
    return normalizeGeminiModel(settings.geminiModel);
  }

  async testConnection({ settings, getGeminiApiKey }: AiConnectionTestRequest): Promise<AiConnectionResult> {
    const apiKey = getGeminiApiKey().trim();
    if (!apiKey) {
      throw new Error(nativeText(settings.language, 'provider.missingKey', { provider: 'Gemini' }));
    }

    const model = this.getSelectedModel(settings);
    if (!model) {
      throw new Error(nativeText(settings.language, 'provider.missingModel', { provider: 'Gemini' }));
    }

    const data = await fetchJsonWithTimeout<{ supportedGenerationMethods?: unknown }>(
      `${GEMINI_API_BASE_URL}/models/${encodeURIComponent(model)}`,
      { headers: geminiHeaders(apiKey) },
      AI_DISCOVERY_TIMEOUT_MS,
      nativeText(settings.language, 'provider.unreachable', { provider: 'Gemini' }),
    );
    const methods = Array.isArray(data.supportedGenerationMethods) ? data.supportedGenerationMethods : [];
    if (!methods.includes('generateContent')) {
      throw new Error(nativeText(settings.language, 'provider.noText', { provider: 'Gemini', model }));
    }

    return { ok: true, provider: this.id, model, detail: nativeText(settings.language, 'provider.connected', { provider: 'Gemini' }) };
  }

  async listModels({ settings, getGeminiApiKey }: AiModelListRequest): Promise<string[]> {
    const apiKey = getGeminiApiKey().trim();
    if (!apiKey) {
      throw new Error(nativeText(settings.language, 'provider.missingKey', { provider: 'Gemini' }));
    }

    const data = await fetchJsonWithTimeout<{ models?: Array<{ name?: unknown; supportedGenerationMethods?: unknown }> }>(
      `${GEMINI_API_BASE_URL}/models`,
      { headers: geminiHeaders(apiKey) },
      AI_DISCOVERY_TIMEOUT_MS,
      nativeText(settings.language, 'provider.loadModels', { provider: 'Gemini' }),
    );
    const models = Array.isArray(data.models) ? data.models : [];
    return uniqueSorted(
      models
        .filter((model) => {
          const methods = Array.isArray(model.supportedGenerationMethods) ? model.supportedGenerationMethods : [];
          return methods.includes('generateContent');
        })
        .map((model) => normalizeGeminiModel(safeString(model.name)))
        .filter(Boolean),
    );
  }

  async generateText({ settings, systemPrompt, userPrompt, getGeminiApiKey, shouldCancel, timeoutMs }: AiTextRequest): Promise<string> {
    const apiKey = getGeminiApiKey().trim();
    if (!apiKey) {
      throw new Error(nativeText(settings.language, 'provider.missingKey', { provider: 'Gemini' }));
    }

    const model = this.getSelectedModel(settings);
    if (!model) {
      throw new Error(nativeText(settings.language, 'provider.missingModel', { provider: 'Gemini' }));
    }

    const response = await fetchWithTimeout(
      `${GEMINI_API_BASE_URL}/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: geminiHeaders(apiKey, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { temperature: 0.1 },
        }),
      },
      timeoutMs,
      shouldCancel,
      async (response) => {
        if (!response.ok) {
          const text = await response.text();
          throw new Error(
            nativeText(settings.language, 'provider.requestFailed', { provider: 'Gemini', status: response.status, reason: text || response.statusText }),
          );
        }

        return response.json();
      },
    );

    const data = response as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: unknown }> } }>;
    };

    const parts = data.candidates?.[0]?.content?.parts || [];
    return parts
      .map((part) => safeString(part.text))
      .join('')
      .trim();
  }
}
