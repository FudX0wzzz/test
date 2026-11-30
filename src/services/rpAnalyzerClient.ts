import { AnalyzerConfig, ProviderAvailability, RpSceneState, SceneDelta } from '../types';

export async function fetchProviderAvailability(): Promise<ProviderAvailability> {
  const response = await fetch('/api/providers');
  if (!response.ok) {
    throw new Error(`Provider status error (${response.status})`);
  }
  return (await response.json()) as ProviderAvailability;
}

export async function analyzeRpMessage(params: {
  text: string;
  speaker: string;
  currentScene: RpSceneState;
  config: AnalyzerConfig;
}): Promise<{ providerUsed: string; delta: SceneDelta }> {
  const response = await fetch('/api/analyze-rp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: params.text,
      speaker: params.speaker,
      currentScene: params.currentScene,
      provider: params.config.provider,
      model:
        params.config.provider === 'local_openai'
          ? params.config.customLocalModel
          : params.config.openrouterModel,
      customBaseUrl: params.config.customLocalUrl,
    }),
  });

  const payload = (await response.json()) as {
    providerUsed?: string;
    delta?: SceneDelta;
    message?: string;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(payload.message || `Ошибка анализатора (${response.status})`);
  }

  return {
    providerUsed: payload.providerUsed ?? params.config.provider,
    delta: payload.delta ?? {},
  };
}
