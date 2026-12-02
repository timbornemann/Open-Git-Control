import { nativeText } from '../../../src/shared/nativeTranslation';
import type { AppSettings } from '../../settings';
import type { AiConnectionResult, AiConnectionTestRequest, AiModelListRequest, AiProvider, AiTextRequest } from './AiProvider';
import { AI_DISCOVERY_TIMEOUT_MS, fetchJsonWithTimeout, fetchWithTimeout, safeString, uniqueSorted } from './providerUtils';

export class OllamaProvider implements AiProvider {
  readonly id = 'ollama' as const;

  getSelectedModel(settings: AppSettings): string {
    return settings.ollamaModel.trim();
  }

  async testConnection({ settings }: AiConnectionTestRequest): Promise<AiConnectionResult> {
    const model = this.getSelectedModel(settings);
    if (!model) throw new Error(nativeText(settings.language, 'provider.missingModel', { provider: 'Ollama' }));

    const json = await fetchJsonWithTimeout<{ version?: unknown }>(
      `${settings.ollamaBaseUrl}/api/version`,
      {},
      AI_DISCOVERY_TIMEOUT_MS,
      nativeText(settings.language, 'provider.unreachable', { provider: 'Ollama' }),
    );
    const modelInfo = await fetchJsonWithTimeout<{ capabilities?: unknown }>(
      `${settings.ollamaBaseUrl}/api/show`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model }),
      },
      AI_DISCOVERY_TIMEOUT_MS,
      nativeText(settings.language, 'provider.modelUnavailable', { provider: 'Ollama', model }),
    );
    const capabilities = Array.isArray(modelInfo.capabilities) ? modelInfo.capabilities : [];
    if (capabilities.length > 0 && !capabilities.includes('completion')) {
      throw new Error(nativeText(settings.language, 'provider.noText', { provider: 'Ollama', model }));
    }
    return {
      ok: true,
      provider: this.id,
      model,
      detail: nativeText(settings.language, 'backend.ollamaProvider.ollamaValue', {
        value: safeString(json.version, nativeText(settings.language, 'unknownValue')),
      }),
    };
  }

  async listModels({ settings }: AiModelListRequest): Promise<string[]> {
    const data = await fetchJsonWithTimeout<{ models?: Array<{ name?: unknown; model?: unknown }> }>(
      `${settings.ollamaBaseUrl}/api/tags`,
      {},
      AI_DISCOVERY_TIMEOUT_MS,
      nativeText(settings.language, 'provider.loadModels', { provider: 'Ollama' }),
    );
    const models = Array.isArray(data.models) ? data.models : [];
    return uniqueSorted(models.map((model) => safeString(model.name || model.model).trim()).filter(Boolean));
  }

  async generateText({ settings, systemPrompt, userPrompt, shouldCancel, timeoutMs }: AiTextRequest): Promise<string> {
    const response = await fetchWithTimeout(
      `${settings.ollamaBaseUrl}/api/chat`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: settings.ollamaModel,
          stream: false,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          options: { temperature: 0.1 },
        }),
      },
      timeoutMs,
      shouldCancel,
      async (response) => {
        if (!response.ok) {
          const text = await response.text();
          throw new Error(
            nativeText(settings.language, 'provider.requestFailed', { provider: 'Ollama', status: response.status, reason: text || response.statusText }),
          );
        }

        return response.json();
      },
    );

    const data = response as { message?: { content?: unknown } };
    return safeString(data.message?.content).trim();
  }
}
