import {
  BODY_TYPE_META,
  BODY_ZONE_LABELS,
  CLOTHING_LAYER_META,
  HOUSE_ROOMS,
  MAP_NODES,
  OPENROUTER_MODEL_PRESETS,
  POSE_PRESETS,
  TOUCH_POINT_META,
  computeRelationshipStage,
  createInitialSceneState,
  isHouseRoom,
} from '../constants';
import { analyzeRpMessage, fetchProviderAvailability } from '../services/rpAnalyzerClient';
import { soundFx } from '../services/soundFx';
import { parseRpTags } from '../services/tagParser';
import {
  AnalyzerConfig,
  BiomeId,
  BodyType,
  BodyZoneId,
  BridgeStatus,
  BustSize,
  ChatMessage,
  ClothingLayer,
  InteractionMode,
  InteractionToolId,
  JointPoseState,
  LimbCondition,
  OverlayTab,
  ProviderAvailability,
  RoomId,
  RpCharacter,
  RpSceneState,
  SceneDelta,
  TimeOfDay,
  TouchPointId,
  WeatherType,
} from '../types';

type Listener = () => void;

export type RhythmQuality = 'perfect' | 'good' | 'rough';

const DEFAULT_TOOL_BY_MODE: Record<InteractionMode, InteractionToolId> = {
  pose: 'stroke',
  romance: 'stroke',
  combat: 'trauma_cut',
  medical: 'bandage',
};

const ROOM_LABELS: Record<RoomId, string> = {
  house_yard: 'Двор',
  house_living: 'Гостиная',
  house_kitchen: 'Кухня',
  house_bedroom: 'Спальня',
  house_medbay: 'Медуголок',
};

class RpStore {
  private listeners = new Set<Listener>();
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private bannerTimer: number | null = null;
  private simTimer: number | null = null;

  public scene: RpSceneState = createInitialSceneState();
  public messages: ChatMessage[] = [
    {
      id: 'seed_1',
      speaker: 'Narrator',
      isUser: false,
      text: '*Усадьба в Лугунике. Феликс Аргайл и Рем находятся в гостиной, а во дворе возвышается древний Божественный дракон Волканика.*',
      timestamp: Date.now() - 120000,
      tagsDetected: ['[loc: Гостиная]', '[biome: house_living]', '[time: day]'],
      aiSummary: 'Локация: Гостиная · Усадьба',
    },
    {
      id: 'seed_2',
      speaker: 'Рем',
      isUser: false,
      text: '— Левую руку немного задело во время ночного патруля… — *тихо вздыхает Рем, прижимая рукав платья.* — Феликс, заглянем в медуголок? [char: Рем] [mood: pain]',
      timestamp: Date.now() - 60000,
      tagsDetected: ['[char: Рем]', '[mood: pain]'],
      aiSummary: 'Рем: Боль · Левая рука (64%, кровопотеря 2)',
    },
  ];

  public activeTab: OverlayTab = 'scene';
  public selectedCharacterId = 'char_felix';
  public selectedLimbId: BodyZoneId = 'left_arm';
  public selectedTouchPointId: TouchPointId = 'cheek';
  public interactionMode: InteractionMode = 'romance';
  public activeTool: InteractionToolId = 'stroke';
  public lastRhythmQuality: RhythmQuality | null = null;

  public dialogueBoxOpen = false;
  public activeDialogueCharacterId: string | null = null;

  public isOverlayOnly = false;
  public isMinimized = false;
  public overlaySize: 'compact' | 'standard' | 'wide' = 'standard';
  public emitRpTagsToChat = true;

  public analyzerConfig: AnalyzerConfig = {
    provider: 'auto',
    openrouterModel: OPENROUTER_MODEL_PRESETS[0],
    customLocalUrl: 'http://localhost:11434/v1',
    customLocalModel: 'llama3.1',
    autoAnalyzeMessages: true,
  };

  public providerAvailability: ProviderAvailability | null = null;

  public bridgeStatus: BridgeStatus = {
    mode: 'standalone',
    wsConnected: false,
    externalClients: 0,
    lastSyncAt: null,
    analyzing: false,
    lastError: null,
  };

  public locationBanner: { title: string; subtitle: string; key: number } | null = null;
  public lastLimbFeedback: {
    characterId: string;
    zone: BodyZoneId;
    pointId?: TouchPointId;
    text: string;
    kind: 'heal' | 'touch' | 'trauma';
    at: number;
  } | null = null;

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify() {
    for (const listener of this.listeners) {
      listener();
    }
  }

  public init() {
    const params = new URLSearchParams(window.location.search);
    this.isOverlayOnly = params.get('overlayOnly') === '1';
    if (this.isOverlayOnly) {
      document.body.classList.add('transparent-overlay');
    }

    void this.refreshProviders();
    this.setupPostMessageBridge();
    this.connectWebSocketBridge();
    this.startHouseSimulationLoop();
  }

  private startHouseSimulationLoop() {
    if (this.simTimer) window.clearInterval(this.simTimer);
    this.simTimer = window.setInterval(() => {
      let changed = false;

      // 1) Casualties bleed tick & room buffs
      for (const char of this.scene.characters) {
        const bleedingLimbs = Object.values(char.limbs).filter((l) => l.bleedRate > 0);
        if (bleedingLimbs.length > 0 && char.hp > 1) {
          const totalBleed = bleedingLimbs.reduce((sum, l) => sum + l.bleedRate, 0);
          char.hp = Math.max(1, char.hp - Math.min(3, Math.ceil(totalBleed * 0.5)));
          changed = true;
        }
        if (char.roomId === 'house_kitchen' && char.stamina < char.maxStamina) {
          char.stamina = Math.min(char.maxStamina, char.stamina + 2);
          changed = true;
        }
        if (char.roomId === 'house_yard' && char.relations.tension > 10) {
          char.relations.tension = Math.max(10, char.relations.tension - 1);
          char.relations.stageLabel = computeRelationshipStage(char.relations);
          changed = true;
        }
      }

      // 2) Autonomous companion movement between adjacent HOUSE_ROOMS
      if (this.scene.autonomousRoam && Math.random() < 0.65) {
        const idx = Math.floor(Math.random() * this.scene.characters.length);
        const walker = this.scene.characters[idx];
        const currentRoom = HOUSE_ROOMS.find((r) => r.id === walker.roomId);
        if (currentRoom && currentRoom.neighbors.length > 0) {
          // Prefer medbay if injured
          const hasInjury = Object.values(walker.limbs).some(
            (l) => l.bleedRate > 0 || l.integrity < 70,
          );
          let nextRoomId: RoomId;
          if (hasInjury && currentRoom.neighbors.includes('house_medbay')) {
            nextRoomId = 'house_medbay';
          } else {
            nextRoomId =
              currentRoom.neighbors[Math.floor(Math.random() * currentRoom.neighbors.length)];
          }
          walker.roomId = nextRoomId;
          walker.slotX = Number(((Math.random() - 0.5) * 2.4).toFixed(2));
          walker.slotZ = Number((0.15 + Math.random() * 1.1).toFixed(2));

          // Inter-companion dynamic interaction when sharing a room
          const roommates = this.scene.characters.filter(
            (c) => c.id !== walker.id && c.roomId === nextRoomId,
          );
          for (const mate of roommates) {
            mate.relations.comfort = Math.min(100, mate.relations.comfort + 1);
            mate.relations.stageLabel = computeRelationshipStage(mate.relations);
            walker.companionNotes[mate.id] = `Пересеклись в зоне «${ROOM_LABELS[nextRoomId]}»`;
            mate.companionNotes[walker.id] = `Рядом в комнате «${ROOM_LABELS[nextRoomId]}»`;
          }
          changed = true;
        }
      }

      if (changed) this.notify();
    }, 12000);
  }

  public async refreshProviders() {
    try {
      this.providerAvailability = await fetchProviderAvailability();
      if (this.providerAvailability.defaultOpenRouterModel) {
        this.analyzerConfig.openrouterModel = this.providerAvailability.defaultOpenRouterModel;
      }
      this.notify();
    } catch (error) {
      console.warn('Could not load provider availability:', error);
    }
  }

  private setupPostMessageBridge() {
    window.addEventListener('message', (event) => {
      const data = event.data as {
        source?: string;
        type?: string;
        payload?: {
          speaker?: string;
          text?: string;
          isUser?: boolean;
          messages?: Array<{ speaker?: string; text?: string; isUser?: boolean }>;
        };
      } | null;

      if (!data || data.source !== 'sinnohlens-st-ext') return;

      this.bridgeStatus.mode = 'postmessage';
      this.bridgeStatus.lastSyncAt = Date.now();

      if (data.type === 'st_message' && data.payload?.text) {
        void this.processIncomingMessage({
          speaker: data.payload.speaker || 'SillyTavern',
          text: data.payload.text,
          isUser: Boolean(data.payload.isUser),
        });
      } else if (data.type === 'st_sync_chat' && Array.isArray(data.payload?.messages)) {
        this.syncBatchFromExternal(data.payload.messages);
      }
    });
  }

  private connectWebSocketBridge() {
    if (typeof window === 'undefined') return;
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${proto}//${window.location.host}/ws/bridge`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.addEventListener('open', () => {
        this.bridgeStatus.wsConnected = true;
        this.notify();
      });

      ws.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(ev.data as string) as {
            type?: string;
            payload?: {
              count?: number;
              speaker?: string;
              text?: string;
              isUser?: boolean;
              messages?: Array<{ speaker?: string; text?: string; isUser?: boolean }>;
            };
          };

          if (msg.type === 'bridge_clients' && typeof msg.payload?.count === 'number') {
            this.bridgeStatus.externalClients = Math.max(0, msg.payload.count - 1);
            this.notify();
          } else if (msg.type === 'st_message' && msg.payload?.text) {
            this.bridgeStatus.mode = 'websocket';
            this.bridgeStatus.lastSyncAt = Date.now();
            void this.processIncomingMessage({
              speaker: msg.payload.speaker || 'SillyTavern',
              text: msg.payload.text,
              isUser: Boolean(msg.payload.isUser),
            });
          } else if (msg.type === 'st_sync_chat' && Array.isArray(msg.payload?.messages)) {
            this.bridgeStatus.mode = 'websocket';
            this.bridgeStatus.lastSyncAt = Date.now();
            this.syncBatchFromExternal(msg.payload.messages);
          }
        } catch {
          // Ignore malformed external frames
        }
      });

      ws.addEventListener('close', () => {
        this.bridgeStatus.wsConnected = false;
        this.notify();
        this.reconnectTimer = window.setTimeout(() => this.connectWebSocketBridge(), 4000);
      });
    } catch {
      this.bridgeStatus.wsConnected = false;
    }
  }

  private syncBatchFromExternal(
    incoming: Array<{ speaker?: string; text?: string; isUser?: boolean }>,
  ) {
    const valid = incoming.filter((m) => typeof m.text === 'string' && m.text.trim());
    if (valid.length === 0) return;
    this.messages = valid.map((m, idx) => ({
      id: `ext_${Date.now()}_${idx}`,
      speaker: m.speaker || (m.isUser ? 'User' : 'Character'),
      isUser: Boolean(m.isUser),
      text: m.text || '',
      timestamp: Date.now() - (valid.length - idx) * 1000,
      tagsDetected: [],
    }));
    const latest = valid[valid.length - 1];
    if (latest?.text) {
      void this.processIncomingMessage({
        speaker: latest.speaker || 'Character',
        text: latest.text,
        isUser: Boolean(latest.isUser),
        appendMessage: false,
      });
    }
    this.notify();
  }

  public setTab(tab: OverlayTab) {
    soundFx.playMenuBlip();
    this.activeTab = tab;
    this.notify();
  }

  public setMinimized(minimized: boolean) {
    soundFx.playMenuBlip();
    this.isMinimized = minimized;
    this.notify();
  }

  public setOverlaySize(size: 'compact' | 'standard' | 'wide') {
    soundFx.playMenuBlip();
    this.overlaySize = size;
    this.notify();
  }

  public selectCharacter(characterId: string) {
    soundFx.playMenuBlip();
    this.selectedCharacterId = characterId;
    this.notify();
  }

  public openDialogue(characterId: string) {
    soundFx.playMenuBlip();
    this.selectedCharacterId = characterId;
    this.activeDialogueCharacterId = characterId;
    this.dialogueBoxOpen = true;
    this.notify();
  }

  public closeDialogue() {
    soundFx.playMenuBlip();
    this.dialogueBoxOpen = false;
    this.notify();
  }

  public updateCharacterPosition(characterId: string, x: number, z: number) {
    const char = this.scene.characters.find((c) => c.id === characterId);
    if (!char) return;
    char.slotX = Math.max(-4.3, Math.min(4.3, Number(x.toFixed(2))));
    char.slotZ = Math.max(-3.5, Math.min(4.1, Number(z.toFixed(2))));
    this.notify();
  }

  public moveCharacterToRoom(characterId: string, roomId: RoomId) {
    const char = this.scene.characters.find((c) => c.id === characterId);
    if (!char) return;
    soundFx.playMenuBlip();
    char.roomId = roomId;
    char.slotX = Number(((Math.random() - 0.5) * 1.8).toFixed(2));
    char.slotZ = Number((0.25 + Math.random() * 0.8).toFixed(2));
    char.dialogueLine = `«Перешёл(ла) в зону «${ROOM_LABELS[roomId]}».»`;
    this.notify();
  }

  public toggleAutonomousRoam(enabled: boolean) {
    soundFx.playMenuBlip();
    this.scene.autonomousRoam = enabled;
    this.notify();
  }

  public updateJointPose(characterId: string, pose: JointPoseState) {
    const char = this.scene.characters.find((c) => c.id === characterId);
    if (!char) return;
    char.pose = structuredClone(pose);
    this.notify();
  }

  public applyPresetPose(characterId: string, presetId: string) {
    const char = this.scene.characters.find((c) => c.id === characterId);
    const preset = POSE_PRESETS.find((p) => p.id === presetId);
    if (!char || !preset) return;
    soundFx.playMenuBlip();
    char.pose = structuredClone(preset.pose);
    char.dialogueLine = `«Принята поза: ${preset.label}.»`;
    this.notify();
  }

  public setClothingLayer(characterId: string, layer: ClothingLayer) {
    const char = this.scene.characters.find((c) => c.id === characterId);
    if (!char || char.clothingLayer === layer) return;
    soundFx.playMenuBlip();
    char.clothingLayer = layer;
    const layerMeta = CLOTHING_LAYER_META.find((l) => l.id === layer);
    const inMedbay = this.scene.locationId === 'house_medbay';

    if (layer === 'mannequin' || layer === 'underlayer') {
      if (inMedbay || this.interactionMode === 'medical') {
        char.dialogueLine = `«Так осматривать раны и обрабатывать повреждения действительно удобнее…»`;
      } else if (char.relations.trust < 50) {
        char.emotion = 'blush';
        char.relations.tension = Math.min(100, char.relations.tension + 4);
        char.dialogueLine = `«П-подожди… мы ведь только для осмотра, правда?»`;
      } else {
        char.emotion = 'blush';
        char.relations.comfort = Math.min(100, char.relations.comfort + 2);
        char.dialogueLine = `«Я доверяю тебе… действуй аккуратно.»`;
      }
      char.relations.stageLabel = computeRelationshipStage(char.relations);
    } else {
      char.dialogueLine = `«Слой одежды: ${layerMeta?.label ?? layer}.»`;
    }

    if (this.emitRpTagsToChat && layerMeta) {
      const rpNote = `*${char.name}: переключён слой одежды (${layerMeta.label}).* [char: ${char.name}] [outfit: ${layer}]`;
      this.sendTagToSillyTavern(rpNote);
    }
    this.notify();
  }

  public setBodyType(characterId: string, bodyType: BodyType) {
    const char = this.scene.characters.find((c) => c.id === characterId);
    if (!char || char.bodyType === bodyType) return;
    soundFx.playMenuBlip();
    char.bodyType = bodyType;
    if (bodyType === 'dragon') {
      char.spriteScale = Math.max(char.spriteScale, 1.8);
      char.palette.species = 'dragon';
    } else if (char.id !== 'char_volcanica') {
      char.spriteScale = char.gender === 'female' ? 0.98 : 1.0;
      char.palette.species = 'human';
    }
    const meta = BODY_TYPE_META.find((b) => b.id === bodyType);
    char.dialogueLine = `«Обновлено телосложение: ${meta?.label ?? bodyType}.»`;
    this.notify();
  }

  public setBustSize(characterId: string, bustSize: BustSize) {
    const char = this.scene.characters.find((c) => c.id === characterId);
    if (!char || char.bustSize === bustSize) return;
    soundFx.playMenuBlip();
    char.bustSize = bustSize;
    this.notify();
  }

  public selectLimb(zone: BodyZoneId) {
    soundFx.playMenuBlip();
    this.selectedLimbId = zone;
    this.notify();
  }

  public setInteractionMode(mode: InteractionMode) {
    soundFx.playMenuBlip();
    this.interactionMode = mode;
    this.activeTool = DEFAULT_TOOL_BY_MODE[mode];
    this.notify();
  }

  public setTool(tool: InteractionToolId) {
    soundFx.playMenuBlip();
    if (tool.startsWith('trauma_')) {
      this.interactionMode = 'combat';
    } else if (
      tool === 'examine' ||
      tool === 'bandage' ||
      tool === 'antiseptic' ||
      tool === 'tourniquet' ||
      tool === 'splint' ||
      tool === 'salve'
    ) {
      this.interactionMode = 'medical';
    } else {
      this.interactionMode = 'romance';
    }
    this.activeTool = tool;
    this.notify();
  }

  public updateAnalyzerConfig(partial: Partial<AnalyzerConfig>) {
    this.analyzerConfig = { ...this.analyzerConfig, ...partial };
    this.bridgeStatus.lastError = null;
    this.notify();
  }

  public setWeather(weather: WeatherType) {
    soundFx.playMenuBlip();
    this.scene.weather = weather;
    this.notify();
  }

  public setTimeOfDay(timeOfDay: TimeOfDay) {
    soundFx.playMenuBlip();
    this.scene.timeOfDay = timeOfDay;
    this.notify();
  }

  public setBiome(biome: BiomeId) {
    soundFx.playMenuBlip();
    this.scene.biome = biome;
    this.notify();
  }

  public travelToRoom(roomId: RoomId) {
    const room = HOUSE_ROOMS.find((r) => r.id === roomId);
    if (!room) return;
    soundFx.playLocationChime();
    this.scene.locationId = room.id;
    this.scene.locationName = room.name;
    this.scene.biome = room.id;
    if (room.id !== 'house_yard' && this.scene.weather === 'rain') {
      this.scene.weather = 'clear';
    }
    if (!this.scene.visitedNodeIds.includes(room.id)) {
      this.scene.visitedNodeIds.push(room.id);
    }
    this.scene.trailHistory.push(room.id);
    if (this.scene.trailHistory.length > 16) {
      this.scene.trailHistory.shift();
    }
    this.showBanner(room.name, `${room.subtitle} · ${room.bonusNote}`);
    this.notify();
  }

  public travelToNode(nodeId: string) {
    if (isHouseRoom(nodeId)) {
      this.travelToRoom(nodeId);
      return;
    }
    const node = MAP_NODES.find((n) => n.id === nodeId);
    if (!node) return;
    soundFx.playLocationChime();
    this.scene.locationId = node.id;
    this.scene.locationName = node.name;
    this.scene.biome = node.biome;
    this.scene.weather = node.defaultWeather;
    this.scene.timeOfDay = node.defaultTime;
    if (!this.scene.visitedNodeIds.includes(node.id)) {
      this.scene.visitedNodeIds.push(node.id);
    }
    this.scene.trailHistory.push(node.id);
    if (this.scene.trailHistory.length > 16) {
      this.scene.trailHistory.shift();
    }
    this.showBanner(node.name, node.subtitle);
    this.notify();
  }

  private showBanner(title: string, subtitle: string) {
    this.locationBanner = { title, subtitle, key: Date.now() };
    if (this.bannerTimer) window.clearTimeout(this.bannerTimer);
    this.bannerTimer = window.setTimeout(() => {
      this.locationBanner = null;
      this.notify();
    }, 3400);
  }

  public async processIncomingMessage(params: {
    speaker: string;
    text: string;
    isUser: boolean;
    skipAi?: boolean;
    appendMessage?: boolean;
    applyParsedTags?: boolean;
  }) {
    const knownNames = this.scene.characters.map((c) => c.name);
    const parsed = parseRpTags(params.text, params.speaker, knownNames);

    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    if (params.appendMessage !== false) {
      this.messages = [
        ...this.messages,
        {
          id: msgId,
          speaker: params.speaker,
          isUser: params.isUser,
          text: params.text,
          timestamp: Date.now(),
          tagsDetected: parsed.tagsDetected,
        },
      ];
    }

    if (params.applyParsedTags !== false && parsed.hasExplicitTags) {
      this.applySceneDelta(parsed.delta);
    }

    const shouldCallAi =
      !params.skipAi &&
      this.analyzerConfig.autoAnalyzeMessages &&
      this.analyzerConfig.provider !== 'tag_only';

    if (shouldCallAi) {
      const canAutoRun =
        this.analyzerConfig.provider !== 'auto' ||
        Boolean(this.providerAvailability?.openrouterConfigured || this.providerAvailability?.geminiConfigured);

      if (canAutoRun) {
        this.bridgeStatus.analyzing = true;
        this.bridgeStatus.lastError = null;
        this.notify();
        try {
          const { providerUsed, delta } = await analyzeRpMessage({
            text: params.text,
            speaker: params.speaker,
            currentScene: this.scene,
            config: this.analyzerConfig,
          });
          this.applySceneDelta(delta);
          const targetMsg = this.messages.find((m) => m.id === msgId);
          if (targetMsg && delta.summaryNote) {
            targetMsg.aiSummary = `${providerUsed}: ${delta.summaryNote}`;
          }
        } catch (error) {
          this.bridgeStatus.lastError =
            error instanceof Error ? error.message : 'Не удалось проанализировать сообщение';
        } finally {
          this.bridgeStatus.analyzing = false;
        }
      } else {
        this.bridgeStatus.lastError =
          'ИИ-ключи не заданы (OPENROUTER_API_KEY / GEMINI_API_KEY) — работает мгновенный парсер тегов.';
      }
    }

    this.notify();
  }

  public applySceneDelta(delta: SceneDelta) {
    let locationChanged = false;

    if (delta.mapNodeId) {
      const room = HOUSE_ROOMS.find((r) => r.id === delta.mapNodeId);
      const node = MAP_NODES.find((n) => n.id === delta.mapNodeId);
      if (room && room.id !== this.scene.locationId) {
        this.scene.locationId = room.id;
        this.scene.locationName = delta.locationName || room.name;
        this.scene.biome = delta.biome || room.id;
        if (!this.scene.visitedNodeIds.includes(room.id)) {
          this.scene.visitedNodeIds.push(room.id);
        }
        this.scene.trailHistory.push(room.id);
        locationChanged = true;
      } else if (node && node.id !== this.scene.locationId) {
        this.scene.locationId = node.id;
        this.scene.locationName = delta.locationName || node.name;
        this.scene.biome = delta.biome || node.biome;
        if (!this.scene.visitedNodeIds.includes(node.id)) {
          this.scene.visitedNodeIds.push(node.id);
        }
        this.scene.trailHistory.push(node.id);
        locationChanged = true;
      }
    } else if (delta.locationName && delta.locationName !== this.scene.locationName) {
      this.scene.locationName = delta.locationName;
      locationChanged = true;
    }

    if (delta.biome) this.scene.biome = delta.biome;
    if (delta.timeOfDay) this.scene.timeOfDay = delta.timeOfDay;
    if (delta.weather) this.scene.weather = delta.weather;
    if (delta.summaryNote) this.scene.lastSummary = delta.summaryNote;

    if (locationChanged) {
      soundFx.playLocationChime();
      this.showBanner(this.scene.locationName, `${this.scene.biome} · ${this.scene.weather}`);
    }

    if (Array.isArray(delta.characterUpdates)) {
      for (const upd of delta.characterUpdates) {
        const char = this.findOrCreateCharacter(upd.name);
        if (upd.emotion) {
          char.emotion = upd.emotion;
          soundFx.playEmotionPing();
        }
        if (typeof upd.hpDelta === 'number' && upd.hpDelta !== 0) {
          char.hp = Math.max(0, Math.min(char.maxHp, char.hp + upd.hpDelta));
          if (upd.hpDelta < 0) soundFx.playImpactThud();
          else soundFx.playHealChime();
        }
        if (typeof upd.mpDelta === 'number' && upd.mpDelta !== 0) {
          char.mp = Math.max(0, Math.min(char.maxMp, char.mp + upd.mpDelta));
        }
        if (typeof upd.staminaDelta === 'number' && upd.staminaDelta !== 0) {
          char.stamina = Math.max(0, Math.min(char.maxStamina, char.stamina + upd.staminaDelta));
        }
        if (typeof upd.affectionDelta === 'number' && upd.affectionDelta !== 0) {
          char.relations.affection = Math.max(0, Math.min(100, char.relations.affection + upd.affectionDelta));
          char.affection = char.relations.affection;
        }
        if (typeof upd.trustDelta === 'number' && upd.trustDelta !== 0) {
          char.relations.trust = Math.max(0, Math.min(100, char.relations.trust + upd.trustDelta));
        }
        if (typeof upd.tensionDelta === 'number' && upd.tensionDelta !== 0) {
          char.relations.tension = Math.max(0, Math.min(100, char.relations.tension + upd.tensionDelta));
        }
        if (typeof upd.comfortDelta === 'number' && upd.comfortDelta !== 0) {
          char.relations.comfort = Math.max(0, Math.min(100, char.relations.comfort + upd.comfortDelta));
        }
        char.relations.stageLabel = computeRelationshipStage(char.relations);

        if (upd.moveToRoomId && isHouseRoom(upd.moveToRoomId)) {
          char.roomId = upd.moveToRoomId;
        }
        if (upd.clothingLayer) {
          char.clothingLayer = upd.clothingLayer;
        }
        if (upd.statusEffect) {
          char.statusEffect = upd.statusEffect;
        }
        if (upd.dialogueLine && upd.dialogueLine.trim()) {
          char.dialogueLine = upd.dialogueLine.trim();
        }
        if (Array.isArray(upd.limbUpdates)) {
          for (const limbUpd of upd.limbUpdates) {
            const limb = char.limbs[limbUpd.zone];
            if (!limb) continue;
            if (limbUpd.condition) {
              limb.condition = limbUpd.condition;
              if (limbUpd.condition === 'cut') {
                limb.bleedRate = Math.max(limb.bleedRate, 2);
                limb.sterile = false;
              } else if (limbUpd.condition === 'fracture') {
                limb.splinted = false;
              }
            }
            if (typeof limbUpd.integrityDelta === 'number') {
              limb.integrity = Math.max(0, Math.min(100, limb.integrity + limbUpd.integrityDelta));
            }
            limb.lastTouchedAt = Date.now();
            limb.lastActionNote = `Обновлено из RP: ${limb.condition}`;
          }
          this.refreshCharacterStatusFromLimbs(char);
        }
      }
    }

    if (Array.isArray(delta.inventoryChanges)) {
      for (const ch of delta.inventoryChanges) {
        const existing = this.scene.inventory.find(
          (i) => i.name.toLowerCase() === ch.name.toLowerCase(),
        );
        if (existing) {
          existing.quantity = Math.max(0, existing.quantity + ch.delta);
        } else if (ch.delta > 0) {
          this.scene.inventory.push({
            id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            name: ch.name,
            category: ch.category || 'supply',
            quantity: ch.delta,
            description: 'Получено во время РП-сцены',
          });
        }
      }
    }
  }

  private findOrCreateCharacter(name: string): RpCharacter {
    const lower = name.trim().toLowerCase();
    const found = this.scene.characters.find(
      (c) =>
        c.name.toLowerCase() === lower ||
        c.name.toLowerCase().includes(lower) ||
        lower.includes(c.name.toLowerCase().split(' ')[0]),
    );
    if (found) return found;
    return this.scene.characters[0];
  }

  private refreshCharacterStatusFromLimbs(char: RpCharacter) {
    const bleeding = Object.values(char.limbs).find((l) => l.bleedRate > 0);
    if (bleeding) {
      char.statusEffect = `Кровопотеря (${bleeding.label})`;
      return;
    }
    const injured = Object.values(char.limbs).filter(
      (l) => l.condition !== 'healthy' && l.condition !== 'bandaged',
    );
    if (injured.length === 0) {
      char.statusEffect = 'Норма';
    } else {
      char.statusEffect = `${injured[0].label}: ${injured[0].condition}`;
    }
  }

  public interactWithLimb(characterId: string, zone: BodyZoneId, tool: InteractionToolId) {
    const matchingPoint =
      (Object.keys(TOUCH_POINT_META) as TouchPointId[]).find(
        (pt) => TOUCH_POINT_META[pt].limbZone === zone,
      ) ?? 'chest';
    this.interactAtTouchPoint(characterId, matchingPoint, tool);
  }

  public interactAtTouchPoint(
    characterId: string,
    pointId: TouchPointId,
    tool: InteractionToolId,
    rhythmQuality?: RhythmQuality,
  ) {
    const char = this.scene.characters.find((c) => c.id === characterId);
    if (!char) return;

    const pointMeta = TOUCH_POINT_META[pointId];
    const zone = pointMeta.limbZone;
    const limb = char.limbs[zone];
    if (!limb) return;

    this.selectedLimbId = zone;
    this.selectedTouchPointId = pointId;
    this.lastRhythmQuality = rhythmQuality ?? null;
    limb.lastTouchedAt = Date.now();

    const inMedbay = this.scene.locationId === 'house_medbay';
    const inBedroom = this.scene.locationId === 'house_bedroom';
    const layerMeta = CLOTHING_LAYER_META.find((l) => l.id === char.clothingLayer);
    const layerMedBonus = layerMeta?.medicalBonus ?? 0;
    const medMult = (inMedbay ? 1.25 : 1.0) + layerMedBonus;

    const quality = rhythmQuality ?? 'good';
    const rhythmMult = quality === 'perfect' ? 1.5 : quality === 'rough' ? 0.45 : 1.0;
    const rhythmBadge =
      quality === 'perfect' ? ' · Идеально!' : quality === 'rough' ? ' · Резко' : '';

    let feedbackText = '';
    let feedbackKind: 'heal' | 'touch' | 'trauma' = 'touch';
    let rpTag = '';
    let rpNarrative = '';

    const consumeItemByTool = (targetTool: InteractionToolId): boolean => {
      const inv = this.scene.inventory.find((i) => i.linkedTool === targetTool);
      if (!inv) return true;
      if (inv.quantity <= 0) {
        feedbackText = `Нет в сумке: ${inv.name}`;
        feedbackKind = 'trauma';
        soundFx.playImpactThud();
        this.lastLimbFeedback = {
          characterId,
          zone,
          pointId,
          text: feedbackText,
          kind: feedbackKind,
          at: Date.now(),
        };
        this.notify();
        return false;
      }
      inv.quantity -= 1;
      return true;
    };

    const addRelations = (dAff: number, dTrust: number, dComfort: number, dTension: number) => {
      const sens = pointMeta.sensitivity;
      const bedroomBonus = inBedroom && dAff > 0 ? 1.2 : 1.0;
      char.relations.affection = Math.max(
        0,
        Math.min(100, Math.round(char.relations.affection + dAff * sens * rhythmMult * bedroomBonus)),
      );
      char.relations.trust = Math.max(
        0,
        Math.min(100, Math.round(char.relations.trust + dTrust * rhythmMult)),
      );
      char.relations.comfort = Math.max(
        0,
        Math.min(100, Math.round(char.relations.comfort + dComfort * rhythmMult)),
      );
      char.relations.tension = Math.max(
        0,
        Math.min(
          100,
          Math.round(char.relations.tension + (quality === 'rough' ? dTension + 8 : dTension)),
        ),
      );
      char.relations.stageLabel = computeRelationshipStage(char.relations);
      char.affection = char.relations.affection;
    };

    // 1) Romance / Tactile interactions (PG-13 rhythm & closeness)
    if (tool === 'stroke') {
      soundFx.playEmotionPing();
      addRelations(4, 3, 5, -5);
      limb.pain = Math.max(0, limb.pain - 8);
      char.emotion = limb.integrity < 60 ? 'pain' : quality === 'rough' ? 'shocked' : 'blush';
      char.dialogueLine =
        quality === 'perfect'
          ? `«М-м… твоё прикосновение к зоне «${pointMeta.label}» невероятно нежное…»`
          : `«Т-ты так мягко касаешься… (${pointMeta.label})»`;
      feedbackText = `♥ Поглаживание${rhythmBadge} (${pointMeta.label})`;
      feedbackKind = 'touch';
      limb.lastActionNote = `Мягкое поглаживание (${pointMeta.label})`;
      rpNarrative = `*Игрок проводит ладонью по точке «${pointMeta.label}» у ${char.name} (${quality === 'perfect' ? 'попав в идеальный ритм дыхания' : 'мягким жестом'}).*`;
      rpTag = `[char: ${char.name}] [mood: ${char.emotion}] [touch: ${zone} stroke]`;
    } else if (tool === 'pull_close') {
      soundFx.playEmotionPing();
      addRelations(6, 4, 4, -3);
      char.emotion = quality === 'rough' ? 'shocked' : 'blush';
      char.dialogueLine = `«Т-ты притянул так близко… слышно, как бьётся сердце.»`;
      feedbackText = `♥ Объятие и сближение${rhythmBadge} (${pointMeta.label})`;
      feedbackKind = 'touch';
      limb.lastActionNote = `Притяжение и объятие (${pointMeta.label})`;
      rpNarrative = `*Игрок плавно притягивает ${char.name} за «${pointMeta.label}» в тёплые объятия.*`;
      rpTag = `[char: ${char.name}] [mood: blush] [touch: ${zone} close]`;
    } else if (tool === 'cheek_kiss') {
      soundFx.playEmotionPing();
      addRelations(7, 3, 4, -4);
      char.emotion = 'blush';
      char.dialogueLine =
        quality === 'perfect'
          ? `«Ах… так тепло. Подожди ещё секунду…»`
          : `«Эй!.. Неожиданно… но я не против.»`;
      feedbackText = `♥ Лёгкий поцелуй${rhythmBadge} (${pointMeta.label})`;
      feedbackKind = 'touch';
      limb.lastActionNote = `Нежный поцелуй (${pointMeta.label})`;
      rpNarrative = `*Игрок наклоняется и нежно касается губами точки «${pointMeta.label}» у ${char.name}.*`;
      rpTag = `[char: ${char.name}] [mood: blush] [touch: ${zone} kiss]`;
    } else if (tool === 'whisper') {
      soundFx.playEmotionPing();
      addRelations(4, 5, 6, -6);
      char.emotion = char.affection > 55 ? 'blush' : 'happy';
      char.dialogueLine = `«Твой шёпот прямо у уха… мурашки побежали.»`;
      feedbackText = `♥ Доверительный шёпот${rhythmBadge}`;
      feedbackKind = 'touch';
      limb.lastActionNote = `Шёпот рядом (${pointMeta.label})`;
      rpNarrative = `*Игрок склоняется к точке «${pointMeta.label}» ${char.name} и тихо шепчет на ухо.*`;
      rpTag = `[char: ${char.name}] [mood: ${char.emotion}] [touch: ${zone} whisper]`;
    } else if (tool === 'hold_hand') {
      soundFx.playEmotionPing();
      addRelations(4, 6, 7, -8);
      limb.pain = Math.max(0, limb.pain - 10);
      char.emotion = 'happy';
      char.dialogueLine = `«С тобой спокойно… спасибо, что держишь.»`;
      feedbackText = `♥ Поддержка${rhythmBadge}`;
      feedbackKind = 'touch';
      limb.lastActionNote = `Крепкое переплетение пальцев (${pointMeta.label})`;
      rpNarrative = `*Игрок переплетает пальцы с ${char.name}, согревая ладонь.*`;
      rpTag = `[char: ${char.name}] [mood: happy] [touch: ${zone} hold]`;
    } else if (tool === 'playful_tap') {
      soundFx.playMenuBlip();
      if (quality === 'rough') {
        addRelations(1, -2, -3, 10);
        char.emotion = 'angry';
        char.dialogueLine = `«Эй, полегче! Это было слишком резко!»`;
      } else {
        addRelations(5, 2, 3, -2);
        char.emotion = 'blush';
        char.dialogueLine = `«Ай!.. Ну и шутник же ты… *смущённо смеётся*»`;
      }
      feedbackText = `♥ Игривый шлепок${rhythmBadge} (${pointMeta.label})`;
      feedbackKind = 'touch';
      limb.lastActionNote = `Игривое касание (${pointMeta.label})`;
      rpNarrative = `*Игрок игриво шлёпает по точке «${pointMeta.label}» у ${char.name} — лёгкая реакция и румянец.*`;
      rpTag = `[char: ${char.name}] [mood: ${char.emotion}] [touch: ${zone} tap]`;
    }
    // 2) Medical / Casualties-style interactions
    else if (tool === 'examine') {
      soundFx.playMenuBlip();
      limb.examined = true;
      feedbackText = `Осмотр: ${limb.integrity}% · Кровопотеря ${limb.bleedRate} · ${limb.sterile ? 'Чисто' : 'Загрязнено'}`;
      feedbackKind = 'touch';
      char.dialogueLine = `«${limb.bleedRate > 0 ? 'Осторожнее, там всё ещё кровит!' : limb.integrity < 70 ? 'Там правда тянет… спасибо, что проверил.' : 'Здесь всё в порядке.'}»`;
      limb.lastActionNote = `Диагностика: ${limb.integrity}%, боль ${limb.pain}, кровь ${limb.bleedRate}`;
      rpNarrative = `*Проводит тщательную диагностику точки «${pointMeta.label}» у ${char.name}.*`;
      rpTag = `[touch: ${zone} examine]`;
    } else if (tool === 'antiseptic') {
      if (!consumeItemByTool('antiseptic')) return;
      soundFx.playHealChime();
      limb.sterile = true;
      limb.examined = true;
      limb.integrity = Math.min(100, limb.integrity + Math.round(14 * medMult));
      limb.pain = Math.max(0, limb.pain - 24);
      addRelations(1, 3, 2, -2);
      char.hp = Math.min(char.maxHp, char.hp + Math.round(6 * medMult));
      char.emotion = 'shocked';
      char.dialogueLine = `«Ай, щиплет!.. Зато рана теперь стерильна.»`;
      feedbackText = `Обеззаражено · Стерильно${inMedbay ? ' (+25% Медуголок)' : ''}`;
      feedbackKind = 'heal';
      limb.lastActionNote = `Стерилизовано антисептиком (${pointMeta.label})`;
      rpNarrative = `*Обрабатывает антисептиком зону «${pointMeta.label}» у ${char.name}, добиваясь стерильности.*`;
      rpTag = `[char: ${char.name}] [treat: ${zone} antiseptic] [hp: +6]`;
    } else if (tool === 'tourniquet') {
      if (!consumeItemByTool('tourniquet')) return;
      soundFx.playHealChime();
      limb.bleedRate = 0;
      limb.pain = Math.min(100, limb.pain + 5);
      addRelations(2, 5, 2, -4);
      char.emotion = 'determined';
      char.dialogueLine = `«Туже… всё, кровотечение остановилось!»`;
      feedbackText = `Жгут наложен · Кровопотеря = 0`;
      feedbackKind = 'heal';
      limb.lastActionNote = `Кровотечение остановлено жгутом`;
      rpNarrative = `*Накладывает кровоостанавливающий жгут выше точки «${pointMeta.label}» (${char.name}).*`;
      rpTag = `[char: ${char.name}] [treat: ${zone} tourniquet]`;
    } else if (tool === 'bandage') {
      if (!consumeItemByTool('bandage')) return;
      soundFx.playHealChime();
      const sterileBonus = limb.sterile ? 1.2 : 0.85;
      const healInt = Math.round(24 * medMult * sterileBonus);
      limb.integrity = Math.min(100, limb.integrity + healInt);
      limb.bleedRate = Math.max(0, limb.bleedRate - 2);
      limb.pain = Math.max(0, limb.pain - 15);
      limb.condition = limb.integrity >= 95 && limb.bleedRate === 0 ? 'healthy' : 'bandaged';
      char.hp = Math.min(char.maxHp, char.hp + Math.round(12 * medMult));
      addRelations(3, 4, 4, -4);
      char.emotion = 'happy';
      char.dialogueLine = limb.sterile
        ? `«Чистая повязка сразу помогла. Спасибо!»`
        : `«Перевязали наспех, но хотя бы держит…»`;
      feedbackText = `+${healInt}% · Наложен бинт${inMedbay ? ' (Медуголок)' : ''}`;
      feedbackKind = 'heal';
      limb.lastActionNote = `Перевязано (${limb.sterile ? 'стерильно' : 'не обработано'})`;
      rpNarrative = `*Накладывает бинт на точку «${pointMeta.label}» (${char.name}).*`;
      rpTag = `[char: ${char.name}] [treat: ${zone} bandage] [hp: +12]`;
    } else if (tool === 'splint') {
      if (!consumeItemByTool('splint')) return;
      soundFx.playHealChime();
      limb.splinted = true;
      const healInt = Math.round(28 * medMult);
      limb.integrity = Math.min(100, limb.integrity + healInt);
      limb.pain = Math.max(0, limb.pain - 22);
      limb.condition = limb.integrity >= 92 ? 'healthy' : 'bandaged';
      char.hp = Math.min(char.maxHp, char.hp + Math.round(10 * medMult));
      addRelations(2, 5, 3, -3);
      char.dialogueLine = `«Шина надёжно фиксирует кость. Двигаться намного легче.»`;
      feedbackText = `+${healInt}% · Зафиксировано шиной`;
      feedbackKind = 'heal';
      limb.lastActionNote = `Наложена шина (${pointMeta.label})`;
      rpNarrative = `*Фиксирует шиной зону «${pointMeta.label}» у ${char.name}.*`;
      rpTag = `[char: ${char.name}] [treat: ${zone} splint] [hp: +10]`;
    } else if (tool === 'salve') {
      if (!consumeItemByTool('salve')) return;
      soundFx.playHealChime();
      const healInt = Math.round(35 * medMult);
      limb.integrity = Math.min(100, limb.integrity + healInt);
      limb.pain = Math.max(0, limb.pain - 32);
      limb.sterile = true;
      if (limb.bleedRate === 0) {
        limb.condition = limb.integrity >= 90 ? 'healthy' : 'bandaged';
      }
      char.hp = Math.min(char.maxHp, char.hp + Math.round(20 * medMult));
      addRelations(4, 4, 6, -6);
      char.emotion = 'happy';
      char.dialogueLine = `«Прохладная мазь моментально снимает жар и боль…»`;
      feedbackText = `+${healInt}% · Зелье применено${inMedbay ? ' (+25%)' : ''}`;
      feedbackKind = 'heal';
      limb.lastActionNote = `Исцелено мазью (${pointMeta.label})`;
      rpNarrative = `*Втирает целебную мазь в точку «${pointMeta.label}» (${char.name}).*`;
      rpTag = `[char: ${char.name}] [treat: ${zone} salve] [hp: +20]`;
    }
    // 3) Stylized Combat / Trauma RPG actions
    else {
      soundFx.playImpactThud();
      const condMap: Record<string, LimbCondition> = {
        trauma_cut: 'cut',
        trauma_burn: 'burn',
        trauma_fracture: 'fracture',
        trauma_blunt: 'bruised',
        trauma_shock: 'fatigued',
      };
      const condLabelMap: Record<string, string> = {
        trauma_cut: 'Режущий удар',
        trauma_burn: 'Термический ожог',
        trauma_fracture: 'Сильный перелом',
        trauma_blunt: 'Дробящий удар',
        trauma_shock: 'Шоковый разряд',
      };
      const cond = condMap[tool] ?? 'bruised';
      const actionName = condLabelMap[tool] ?? 'Удар';
      const dmg = tool === 'trauma_fracture' ? 28 : tool === 'trauma_cut' ? 22 : 18;
      limb.integrity = Math.max(10, limb.integrity - dmg);
      limb.pain = Math.min(100, limb.pain + 26);
      limb.condition = cond;
      if (tool === 'trauma_cut') {
        limb.bleedRate = Math.min(10, limb.bleedRate + 3);
        limb.sterile = false;
      } else if (tool === 'trauma_burn') {
        limb.sterile = false;
      } else if (tool === 'trauma_fracture') {
        limb.splinted = false;
      }
      char.hp = Math.max(1, char.hp - 14);
      addRelations(-3, -6, -6, 14);
      char.emotion = 'pain';
      char.dialogueLine = `«Кх-х!.. Моя ${BODY_ZONE_LABELS[zone].toLowerCase()}!.. Нужна помощь!»`;
      feedbackText = `${actionName}: -${dmg}% (${cond})`;
      feedbackKind = 'trauma';
      limb.lastActionNote = `${actionName}: ${pointMeta.label}`;
      rpNarrative = `*Воздействие «${actionName}» по точке «${pointMeta.label}» оставляет статус ${cond} у ${char.name}.*`;
      rpTag = `[char: ${char.name}] [mood: pain] [limb: ${zone} ${cond} ${limb.integrity}] [hp: -14]`;
    }

    this.refreshCharacterStatusFromLimbs(char);
    this.lastLimbFeedback = {
      characterId,
      zone,
      pointId,
      text: feedbackText,
      kind: feedbackKind,
      at: Date.now(),
    };

    if (this.emitRpTagsToChat && rpNarrative) {
      this.sendTagToSillyTavern(`${rpNarrative} ${rpTag}`);
      void this.processIncomingMessage({
        speaker: 'Player',
        text: `${rpNarrative} ${rpTag}`,
        isUser: true,
        skipAi: false,
        applyParsedTags: false,
      });
    }

    this.notify();
  }

  public sendTagToSillyTavern(tagText: string) {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        { source: 'sinnohlens-overlay', type: 'rp_action', payload: { tagText } },
        '*',
      );
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'rp_action', payload: { tagText } }));
    }
  }
}

export const rpStore = new RpStore();
