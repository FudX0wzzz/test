import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import OpenAI from 'openai';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

const VALID_MAP_NODES = [
  'house_yard',
  'house_living',
  'house_kitchen',
  'house_bedroom',
  'house_medbay',
  'twinleaf_outpost',
  'jubilife_crossing',
  'hearthome_tavern',
  'mt_coronet_ridge',
  'canalave_harbor',
  'spear_pillar_ruins',
] as const;

const VALID_BIOMES = [
  'house_yard',
  'house_living',
  'house_kitchen',
  'house_bedroom',
  'house_medbay',
  'forest_route',
  'town_square',
  'tavern',
  'snow_peak',
  'harbor',
  'ruins',
] as const;
const VALID_ROOMS = ['house_yard', 'house_living', 'house_kitchen', 'house_bedroom', 'house_medbay'] as const;
const VALID_TIMES = ['dawn', 'day', 'dusk', 'night'] as const;
const VALID_WEATHER = ['clear', 'rain', 'snow', 'fog', 'distortion'] as const;
const VALID_EMOTIONS = ['neutral', 'happy', 'angry', 'shocked', 'sad', 'blush', 'pain', 'determined'] as const;
const VALID_ZONES = ['head', 'torso', 'left_arm', 'right_arm', 'left_leg', 'right_leg'] as const;
const VALID_CONDITIONS = ['healthy', 'bruised', 'cut', 'burn', 'fracture', 'fatigued', 'bandaged'] as const;

const SYSTEM_INSTRUCTION = `You analyze roleplay (RP) chat messages for a 2.5D Pokemon Platinum-inspired tactical RP visualizer & house simulator.
Extract ONLY observable changes implied by the message and current scene context.
Allowed mapNodeId values: ${VALID_MAP_NODES.join(', ')}.
Allowed biome values: ${VALID_BIOMES.join(', ')}.
Allowed moveToRoomId values: ${VALID_ROOMS.join(', ')}.
Allowed timeOfDay values: ${VALID_TIMES.join(', ')}.
Allowed weather values: ${VALID_WEATHER.join(', ')}.
Allowed character emotion values: ${VALID_EMOTIONS.join(', ')}.
Allowed limb zone values: ${VALID_ZONES.join(', ')}.
Allowed limb condition values: ${VALID_CONDITIONS.join(', ')}.

Respond with a single JSON object containing only fields that changed or are relevant:
{
  "locationName": string (optional, short display name),
  "mapNodeId": string (optional, one of allowed mapNodeId values),
  "biome": string (optional, one of allowed biome values),
  "timeOfDay": string (optional),
  "weather": string (optional),
  "characterUpdates": [
    {
      "name": string,
      "emotion": string (optional),
      "hpDelta": number (optional, -100 to 100),
      "mpDelta": number (optional, -100 to 100),
      "staminaDelta": number (optional, -100 to 100),
      "affectionDelta": number (optional, -25 to 25),
      "trustDelta": number (optional, -25 to 25),
      "tensionDelta": number (optional, -25 to 25),
      "comfortDelta": number (optional, -25 to 25),
      "moveToRoomId": string (optional, one of allowed moveToRoomId values),
      "statusEffect": string (optional, e.g. "Bleeding", "Frostbite", "Inspire", "None"),
      "dialogueLine": string (optional, short 1-sentence in-character Russian reaction line for the DS dialogue window),
      "limbUpdates": [
        {
          "zone": string (one of allowed zone values),
          "condition": string (optional, one of allowed condition values),
          "integrityDelta": number (optional, -100 to 100)
        }
      ]
    }
  ],
  "inventoryChanges": [
    { "name": string, "delta": number, "category": "medical" | "key" | "supply" }
  ],
  "summaryNote": string (short 1-line Russian summary of visual state change)
}
If nothing visual changed, return { "summaryNote": "Диалог без смены сцены" }.`;

const GEMINI_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    locationName: { type: Type.STRING },
    mapNodeId: { type: Type.STRING },
    biome: { type: Type.STRING },
    timeOfDay: { type: Type.STRING },
    weather: { type: Type.STRING },
    summaryNote: { type: Type.STRING },
    characterUpdates: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['name'],
        properties: {
          name: { type: Type.STRING },
          emotion: { type: Type.STRING },
          hpDelta: { type: Type.NUMBER },
          mpDelta: { type: Type.NUMBER },
          staminaDelta: { type: Type.NUMBER },
          affectionDelta: { type: Type.NUMBER },
          trustDelta: { type: Type.NUMBER },
          tensionDelta: { type: Type.NUMBER },
          comfortDelta: { type: Type.NUMBER },
          moveToRoomId: { type: Type.STRING },
          statusEffect: { type: Type.STRING },
          dialogueLine: { type: Type.STRING },
          limbUpdates: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              required: ['zone'],
              properties: {
                zone: { type: Type.STRING },
                condition: { type: Type.STRING },
                integrityDelta: { type: Type.NUMBER },
              },
            },
          },
        },
      },
    },
    inventoryChanges: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ['name', 'delta'],
        properties: {
          name: { type: Type.STRING },
          delta: { type: Type.NUMBER },
          category: { type: Type.STRING },
        },
      },
    },
  },
};

function validateLocalBaseUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return parsed.toString().replace(/\/$/, '');
    }
    return null;
  } catch {
    return null;
  }
}

function parseJsonSafe(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate) as Record<string, unknown>;
}

async function analyzeWithOpenAICompatible(opts: {
  apiKey: string;
  baseURL: string;
  model: string;
  prompt: string;
  extraHeaders?: Record<string, string>;
}): Promise<Record<string, unknown>> {
  const client = new OpenAI({
    apiKey: opts.apiKey,
    baseURL: opts.baseURL,
    defaultHeaders: opts.extraHeaders,
  });

  const completion = await client.chat.completions.create({
    model: opts.model,
    messages: [
      { role: 'system', content: SYSTEM_INSTRUCTION },
      { role: 'user', content: opts.prompt },
    ],
    response_format: { type: 'json_object' },
    temperature: 0.2,
  });

  const content = completion.choices[0]?.message?.content;
  if (!content) {
    throw new Error('OpenRouter/OpenAI returned an empty response.');
  }
  return parseJsonSafe(content);
}

async function analyzeWithGemini(prompt: string): Promise<Record<string, unknown>> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction: SYSTEM_INSTRUCTION,
      responseMimeType: 'application/json',
      responseSchema: GEMINI_RESPONSE_SCHEMA,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const rawText = response.text;
  if (!rawText) {
    throw new Error('Gemini returned an empty response.');
  }
  return parseJsonSafe(rawText);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/providers', (_req, res) => {
    res.json({
      openrouterConfigured: Boolean(process.env.OPENROUTER_API_KEY),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      defaultOpenRouterModel: process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash',
      openrouterBaseUrl: process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
    });
  });

  app.post('/api/analyze-rp', async (req, res) => {
    try {
      const { text, speaker, currentScene, provider = 'auto', model, customBaseUrl } = req.body ?? {};
      if (typeof text !== 'string' || !text.trim()) {
        res.status(400).json({ error: 'INVALID_INPUT', message: 'Message text is required.' });
        return;
      }

      const contextSummary = JSON.stringify({
        locationName: currentScene?.locationName,
        mapNodeId: currentScene?.mapNodeId,
        biome: currentScene?.biome,
        timeOfDay: currentScene?.timeOfDay,
        weather: currentScene?.weather,
        characters: Array.isArray(currentScene?.characters)
          ? currentScene.characters.map((c: Record<string, unknown>) => ({
              name: c.name,
              emotion: c.emotion,
              hp: c.hp,
              mp: c.mp,
            }))
          : [],
      });

      const prompt = `Current scene context:\n${contextSummary}\n\nNew RP message from "${typeof speaker === 'string' ? speaker : 'Narrator'}":\n${text}`;

      const hasOpenRouter = Boolean(process.env.OPENROUTER_API_KEY);
      const hasGemini = Boolean(process.env.GEMINI_API_KEY);

      let resolvedProvider = provider as string;
      if (resolvedProvider === 'auto') {
        resolvedProvider = hasOpenRouter ? 'openrouter' : hasGemini ? 'gemini' : 'unconfigured';
      }

      if (resolvedProvider === 'openrouter') {
        if (!process.env.OPENROUTER_API_KEY) {
          res.status(503).json({
            error: 'API_KEY_MISSING',
            message: 'OPENROUTER_API_KEY не задан в Settings > Secrets. Добавьте ключ или переключитесь на Gemini / Тег-парсер.',
          });
          return;
        }
        const delta = await analyzeWithOpenAICompatible({
          apiKey: process.env.OPENROUTER_API_KEY,
          baseURL: process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
          model: typeof model === 'string' && model.trim() ? model.trim() : process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash',
          prompt,
          extraHeaders: {
            'HTTP-Referer': 'https://sinnohlens.local',
            'X-Title': 'SinnohLens SillyTavern Overlay',
          },
        });
        res.json({ providerUsed: 'openrouter', delta });
        return;
      }

      if (resolvedProvider === 'gemini') {
        if (!process.env.GEMINI_API_KEY) {
          res.status(503).json({
            error: 'API_KEY_MISSING',
            message: 'GEMINI_API_KEY не задан в Settings > Secrets. Добавьте ключ или используйте тег-парсер.',
          });
          return;
        }
        const delta = await analyzeWithGemini(prompt);
        res.json({ providerUsed: 'gemini', delta });
        return;
      }

      if (resolvedProvider === 'local_openai') {
        const localUrl = validateLocalBaseUrl(customBaseUrl);
        if (!localUrl) {
          res.status(400).json({
            error: 'INVALID_LOCAL_URL',
            message: 'Для локального endpoint разрешены только адреса http://localhost:... или http://127.0.0.1:...',
          });
          return;
        }
        const delta = await analyzeWithOpenAICompatible({
          apiKey: 'local-endpoint',
          baseURL: localUrl,
          model: typeof model === 'string' && model.trim() ? model.trim() : 'llama3',
          prompt,
        });
        res.json({ providerUsed: 'local_openai', delta });
        return;
      }

      res.status(503).json({
        error: 'API_KEY_MISSING',
        message: 'Серверный ключ ИИ не настроен (OPENROUTER_API_KEY или GEMINI_API_KEY). Сейчас активен локальный парсер тегов.',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown analyzer error';
      console.error('[api/analyze-rp] Error:', message);
      res.status(502).json({
        error: 'UPSTREAM_AI_ERROR',
        message,
      });
    }
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws/bridge' });

  function broadcastClientCount() {
    const count = wss.clients.size;
    const payload = JSON.stringify({ type: 'bridge_clients', payload: { count } });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    }
  }

  wss.on('connection', (socket) => {
    broadcastClientCount();

    socket.on('message', (raw) => {
      const messageStr = raw.toString();
      for (const client of wss.clients) {
        if (client !== socket && client.readyState === WebSocket.OPEN) {
          client.send(messageStr);
        }
      }
    });

    socket.on('close', () => {
      broadcastClientCount();
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`SinnohLens server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
