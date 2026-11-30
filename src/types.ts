export type RoomId =
  | 'house_yard'
  | 'house_living'
  | 'house_kitchen'
  | 'house_bedroom'
  | 'house_medbay';

export type BiomeId =
  | RoomId
  | 'forest_route'
  | 'town_square'
  | 'tavern'
  | 'snow_peak'
  | 'harbor'
  | 'ruins';

export type TimeOfDay = 'dawn' | 'day' | 'dusk' | 'night';

export type WeatherType = 'clear' | 'rain' | 'snow' | 'fog' | 'distortion';

export type EmotionType =
  | 'neutral'
  | 'happy'
  | 'angry'
  | 'shocked'
  | 'sad'
  | 'blush'
  | 'pain'
  | 'determined';

export type BodyZoneId =
  | 'head'
  | 'torso'
  | 'left_arm'
  | 'right_arm'
  | 'left_leg'
  | 'right_leg';

export type TouchPointId =
  | 'hair'
  | 'temple'
  | 'cheek'
  | 'lips'
  | 'neck'
  | 'clavicle'
  | 'shoulders'
  | 'chest'
  | 'ribs'
  | 'waist'
  | 'lower_back'
  | 'hips'
  | 'left_arm'
  | 'right_arm'
  | 'left_leg'
  | 'right_leg';

export type JointId =
  | 'hips'
  | 'waist'
  | 'chest'
  | 'neck'
  | 'head'
  | 'shoulderL'
  | 'forearmL'
  | 'handL'
  | 'shoulderR'
  | 'forearmR'
  | 'handR'
  | 'thighL'
  | 'calfL'
  | 'thighR'
  | 'calfR';

export interface JointPoseState {
  offsetX: number;
  offsetY: number;
  angles: Record<JointId, number>;
}

export type LimbCondition =
  | 'healthy'
  | 'bruised'
  | 'cut'
  | 'burn'
  | 'fracture'
  | 'fatigued'
  | 'bandaged';

export type InteractionMode = 'pose' | 'romance' | 'combat' | 'medical';

export type ClothingLayer = 'outer' | 'base' | 'underlayer' | 'mannequin';

export type BodyType = 'straight' | 'hourglass' | 'pear' | 'v_shape' | 'dragon';

export type BustSize = 'none' | 'small' | 'medium' | 'large';

export type InteractionToolId =
  // Romance / tactile (PG-13)
  | 'stroke'
  | 'pull_close'
  | 'cheek_kiss'
  | 'whisper'
  | 'hold_hand'
  | 'playful_tap'
  // Combat / trauma (stylized RPG)
  | 'trauma_blunt'
  | 'trauma_cut'
  | 'trauma_burn'
  | 'trauma_shock'
  | 'trauma_fracture'
  // Medical (Casualties-style)
  | 'examine'
  | 'antiseptic'
  | 'tourniquet'
  | 'bandage'
  | 'splint'
  | 'salve';

export type AnalyzerProvider = 'auto' | 'openrouter' | 'gemini' | 'local_openai' | 'tag_only';

export type OverlayTab = 'scene' | 'anatomy' | 'map' | 'bridge';

export interface BodyZoneState {
  zone: BodyZoneId;
  label: string;
  integrity: number; // 0-100
  condition: LimbCondition;
  pain: number; // 0-100
  bleedRate: number; // 0-10 HP/min equivalent
  sterile: boolean;
  splinted: boolean;
  examined: boolean;
  lastTouchedAt: number;
  lastActionNote: string;
}

export interface RelationshipMetrics {
  affection: number; // 0-100
  trust: number; // 0-100
  tension: number; // 0-100
  comfort: number; // 0-100
  stageLabel: string;
}

export interface SpriteStylePalette {
  hair: string;
  skin: string;
  outfitPrimary: string;
  outfitSecondary: string;
  accent: string;
  hatOrAccessory:
    | 'beret'
    | 'scarf'
    | 'crown'
    | 'cloak'
    | 'cat_ears'
    | 'maid_frill'
    | 'dragon_horns';
  species?: 'human' | 'dragon';
}

export interface RpCharacter {
  id: string;
  name: string;
  role: string;
  gender: 'male' | 'female' | 'creature';
  bodyType: BodyType;
  bustSize: BustSize;
  spriteScale: number;
  level: number;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  stamina: number;
  maxStamina: number;
  affection: number; // synced shorthand 0-100
  relations: RelationshipMetrics;
  companionNotes: Record<string, string>;
  emotion: EmotionType;
  statusEffect: string;
  dialogueLine: string;
  roomId: RoomId;
  slotX: number;
  slotZ: number;
  palette: SpriteStylePalette;
  clothingLayer: ClothingLayer;
  pose: JointPoseState;
  limbs: Record<BodyZoneId, BodyZoneState>;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: 'medical' | 'key' | 'supply';
  quantity: number;
  description: string;
  linkedTool?: InteractionToolId;
}

export interface HouseRoomNode {
  id: RoomId;
  name: string;
  subtitle: string;
  bonusNote: string;
  neighbors: RoomId[];
  rect: { x: number; y: number; w: number; h: number };
  doorAnchors: Array<{ toRoom: RoomId; label: string; x: number; z: number }>;
}

export interface MapNode {
  id: string;
  name: string;
  subtitle: string;
  biome: BiomeId;
  defaultWeather: WeatherType;
  defaultTime: TimeOfDay;
  x: number;
  y: number;
  kind: 'town' | 'route' | 'peak' | 'harbor' | 'ruins';
  neighbors: string[];
}

export interface ChatMessage {
  id: string;
  speaker: string;
  isUser: boolean;
  text: string;
  timestamp: number;
  tagsDetected: string[];
  aiSummary?: string;
}

export interface RpSceneState {
  locationId: string;
  locationName: string;
  biome: BiomeId;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  autonomousRoam: boolean;
  characters: RpCharacter[];
  inventory: InventoryItem[];
  visitedNodeIds: string[];
  trailHistory: string[];
  lastSummary: string;
}

export interface SceneDelta {
  locationName?: string;
  mapNodeId?: string;
  biome?: BiomeId;
  timeOfDay?: TimeOfDay;
  weather?: WeatherType;
  characterUpdates?: Array<{
    name: string;
    emotion?: EmotionType;
    hpDelta?: number;
    mpDelta?: number;
    staminaDelta?: number;
    affectionDelta?: number;
    trustDelta?: number;
    tensionDelta?: number;
    comfortDelta?: number;
    moveToRoomId?: RoomId;
    clothingLayer?: ClothingLayer;
    statusEffect?: string;
    dialogueLine?: string;
    limbUpdates?: Array<{
      zone: BodyZoneId;
      condition?: LimbCondition;
      integrityDelta?: number;
    }>;
  }>;
  inventoryChanges?: Array<{
    name: string;
    delta: number;
    category?: 'medical' | 'key' | 'supply';
  }>;
  summaryNote?: string;
}

export interface ProviderAvailability {
  openrouterConfigured: boolean;
  geminiConfigured: boolean;
  defaultOpenRouterModel: string;
  openrouterBaseUrl: string;
}

export interface AnalyzerConfig {
  provider: AnalyzerProvider;
  openrouterModel: string;
  customLocalUrl: string;
  customLocalModel: string;
  autoAnalyzeMessages: boolean;
}

export interface BridgeStatus {
  mode: 'standalone' | 'postmessage' | 'websocket';
  wsConnected: boolean;
  externalClients: number;
  lastSyncAt: number | null;
  analyzing: boolean;
  lastError: string | null;
}

export interface PresetScenario {
  id: string;
  title: string;
  subtitle: string;
  speaker: string;
  text: string;
}
