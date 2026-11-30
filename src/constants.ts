import {
  BodyType,
  BodyZoneId,
  BodyZoneState,
  BustSize,
  ClothingLayer,
  HouseRoomNode,
  InventoryItem,
  JointId,
  JointPoseState,
  MapNode,
  PresetScenario,
  RelationshipMetrics,
  RoomId,
  RpCharacter,
  RpSceneState,
  TouchPointId,
} from './types';

export const BODY_TYPE_META: Array<{ id: BodyType; label: string; hint: string }> = [
  { id: 'straight', label: 'Прямое', hint: 'Сбалансированные плечи, талия и бёдра' },
  { id: 'hourglass', label: 'Песочные часы', hint: 'Выраженная талия, пропорциональные грудь и бёдра' },
  { id: 'pear', label: 'Грушевидное', hint: 'Узкие плечи, акцент на бёдра и таз' },
  { id: 'v_shape', label: 'V-образное', hint: 'Широкие плечи, атлетичный V-силуэт' },
  { id: 'dragon', label: 'Драконье', hint: 'Крупное телосложение исполина (крылья и хвост)' },
];

export const BUST_SIZE_META: Array<{ id: BustSize; label: string }> = [
  { id: 'small', label: 'S' },
  { id: 'medium', label: 'M' },
  { id: 'large', label: 'L' },
];

export const CLOTHING_LAYER_META: Array<{
  id: ClothingLayer;
  label: string;
  hint: string;
  medicalBonus: number;
}> = [
  { id: 'outer', label: 'Верх', hint: 'Полный комплект (плащ/куртка)', medicalBonus: 0 },
  { id: 'base', label: 'Основа', hint: 'Повседневный слой без верхней одежды', medicalBonus: 0.1 },
  { id: 'underlayer', label: 'Бельё', hint: 'Базовый слой для осмотра ран', medicalBonus: 0.2 },
  { id: 'mannequin', label: 'Без одежды', hint: 'Анатомический силуэт для точного лечения', medicalBonus: 0.3 },
];

export const BODY_ZONE_LABELS: Record<BodyZoneId, string> = {
  head: 'Голова',
  torso: 'Торс',
  left_arm: 'Левая рука',
  right_arm: 'Правая рука',
  left_leg: 'Левая нога',
  right_leg: 'Правая нога',
};

export const TOUCH_POINT_META: Record<
  TouchPointId,
  { label: string; shortLabel: string; limbZone: BodyZoneId; sensitivity: number }
> = {
  hair: { label: 'Волосы / Макушка', shortLabel: 'Волосы', limbZone: 'head', sensitivity: 1.1 },
  temple: { label: 'Висок / Ухо', shortLabel: 'Висок', limbZone: 'head', sensitivity: 1.25 },
  cheek: { label: 'Щека', shortLabel: 'Щека', limbZone: 'head', sensitivity: 1.3 },
  lips: { label: 'Подбородок / Губы', shortLabel: 'Губы', limbZone: 'head', sensitivity: 1.5 },
  neck: { label: 'Шея', shortLabel: 'Шея', limbZone: 'head', sensitivity: 1.45 },
  clavicle: { label: 'Ключица', shortLabel: 'Ключица', limbZone: 'torso', sensitivity: 1.35 },
  shoulders: { label: 'Плечи', shortLabel: 'Плечи', limbZone: 'torso', sensitivity: 1.0 },
  chest: { label: 'Грудная клетка', shortLabel: 'Грудь', limbZone: 'torso', sensitivity: 1.2 },
  ribs: { label: 'Рёбра / Бок', shortLabel: 'Рёбра', limbZone: 'torso', sensitivity: 1.3 },
  waist: { label: 'Талия', shortLabel: 'Талия', limbZone: 'torso', sensitivity: 1.35 },
  lower_back: { label: 'Поясница', shortLabel: 'Поясница', limbZone: 'torso', sensitivity: 1.3 },
  hips: { label: 'Бёдра / Таз', shortLabel: 'Бёдра', limbZone: 'torso', sensitivity: 1.25 },
  left_arm: { label: 'Левое предплечье / Кисть', shortLabel: 'Л. рука', limbZone: 'left_arm', sensitivity: 1.0 },
  right_arm: { label: 'Правое предплечье / Кисть', shortLabel: 'П. рука', limbZone: 'right_arm', sensitivity: 1.0 },
  left_leg: { label: 'Левое бедро / Колено', shortLabel: 'Л. нога', limbZone: 'left_leg', sensitivity: 1.05 },
  right_leg: { label: 'Правое бедро / Колено', shortLabel: 'П. нога', limbZone: 'right_leg', sensitivity: 1.05 },
};

export const JOINT_LABELS: Record<JointId, string> = {
  hips: 'Таз (Центр)',
  waist: 'Талия',
  chest: 'Грудь',
  neck: 'Шея',
  head: 'Голова',
  shoulderL: 'Л. плечо',
  forearmL: 'Л. предплечье',
  handL: 'Л. кисть',
  shoulderR: 'П. плечо',
  forearmR: 'П. предплечье',
  handR: 'П. кисть',
  thighL: 'Л. бедро',
  calfL: 'Л. голень',
  thighR: 'П. бедро',
  calfR: 'П. голень',
};

export function createDefaultJointPose(): JointPoseState {
  return {
    offsetX: 0,
    offsetY: 0,
    angles: {
      hips: 0,
      waist: 0,
      chest: 0,
      neck: 0,
      head: 0,
      shoulderL: 12,
      forearmL: -8,
      handL: 0,
      shoulderR: -12,
      forearmR: 8,
      handR: 0,
      thighL: 4,
      calfL: -3,
      thighR: -4,
      calfR: 3,
    },
  };
}

export const POSE_PRESETS: Array<{ id: string; label: string; pose: JointPoseState }> = [
  {
    id: 'neutral',
    label: 'Стойка',
    pose: createDefaultJointPose(),
  },
  {
    id: 'embrace',
    label: 'Объятия',
    pose: {
      offsetX: 0,
      offsetY: 2,
      angles: {
        hips: 0,
        waist: -4,
        chest: -6,
        neck: 5,
        head: 10,
        shoulderL: 46,
        forearmL: 52,
        handL: 18,
        shoulderR: -48,
        forearmR: -54,
        handR: -18,
        thighL: 6,
        calfL: -4,
        thighR: -6,
        calfR: 4,
      },
    },
  },
  {
    id: 'arms_up',
    label: 'Руки вверх',
    pose: {
      offsetX: 0,
      offsetY: -4,
      angles: {
        hips: 0,
        waist: 4,
        chest: 5,
        neck: -4,
        head: -8,
        shoulderL: 132,
        forearmL: 24,
        handL: 12,
        shoulderR: -132,
        forearmR: -24,
        handR: -12,
        thighL: 8,
        calfL: -6,
        thighR: -8,
        calfR: 6,
      },
    },
  },
  {
    id: 'sit_lean',
    label: 'На коленях / Осмотр',
    pose: {
      offsetX: 0,
      offsetY: 16,
      angles: {
        hips: 8,
        waist: 8,
        chest: 6,
        neck: -8,
        head: -12,
        shoulderL: 24,
        forearmL: -34,
        handL: -10,
        shoulderR: -24,
        forearmR: 34,
        handR: 10,
        thighL: 38,
        calfL: -65,
        thighR: -32,
        calfR: 60,
      },
    },
  },
];

export const CONDITION_LABELS: Record<string, { label: string; color: string }> = {
  healthy: { label: 'Норма', color: '#22c55e' },
  bruised: { label: 'Ушиб', color: '#eab308' },
  cut: { label: 'Порез', color: '#ef4444' },
  burn: { label: 'Ожог', color: '#f97316' },
  fracture: { label: 'Перелом', color: '#dc2626' },
  fatigued: { label: 'Шок / Усталость', color: '#8b5cf6' },
  bandaged: { label: 'Перевязано', color: '#06b6d4' },
};

export const EMOTION_BADGES: Record<string, { symbol: string; label: string; color: string }> = {
  neutral: { symbol: '·', label: 'Спокойствие', color: '#94a3b8' },
  happy: { symbol: '♪', label: 'Радость', color: '#22c55e' },
  angry: { symbol: '💢', label: 'Гнев', color: '#ef4444' },
  shocked: { symbol: '!', label: 'Шок', color: '#f59e0b' },
  sad: { symbol: '💧', label: 'Грусть', color: '#38bdf8' },
  blush: { symbol: '♥', label: 'Смущение / Близость', color: '#f472b6' },
  pain: { symbol: '⚡', label: 'Боль', color: '#fb7185' },
  determined: { symbol: '★', label: 'Решимость', color: '#06b6d4' },
};

export const OPENROUTER_MODEL_PRESETS = [
  'google/gemini-2.5-flash',
  'deepseek/deepseek-chat-v3-0324',
  'anthropic/claude-3.5-haiku',
  'openai/gpt-4o-mini',
];

export const HOUSE_ROOMS: HouseRoomNode[] = [
  {
    id: 'house_yard',
    name: 'Двор перед домом',
    subtitle: 'Крыльцо, сад и калитка',
    bonusNote: 'Свежий воздух снижает напряжение',
    neighbors: ['house_living'],
    rect: { x: 40, y: 290, w: 560, h: 150 },
    doorAnchors: [{ toRoom: 'house_living', label: 'В гостиную', x: 0, z: -2.0 }],
  },
  {
    id: 'house_living',
    name: 'Гостиная',
    subtitle: 'Камин, диван и общий холл',
    bonusNote: '+комфорт и доверие при беседе',
    neighbors: ['house_yard', 'house_kitchen', 'house_bedroom', 'house_medbay'],
    rect: { x: 185, y: 150, w: 270, h: 130 },
    doorAnchors: [
      { toRoom: 'house_yard', label: 'Во двор', x: 0, z: 2.3 },
      { toRoom: 'house_kitchen', label: 'На кухню', x: -2.7, z: -0.4 },
      { toRoom: 'house_bedroom', label: 'В спальню', x: 0, z: -2.2 },
      { toRoom: 'house_medbay', label: 'В медуголок', x: 2.7, z: -0.4 },
    ],
  },
  {
    id: 'house_kitchen',
    name: 'Кухня',
    subtitle: 'Плита, чайник и обеденный стол',
    bonusNote: 'Восстанавливает выносливость отряда',
    neighbors: ['house_living'],
    rect: { x: 40, y: 150, w: 135, h: 130 },
    doorAnchors: [{ toRoom: 'house_living', label: 'В гостиную', x: 2.6, z: 0.2 }],
  },
  {
    id: 'house_bedroom',
    name: 'Спальня',
    subtitle: 'Кровать, мягкий свет и зеркало',
    bonusNote: '+близость и откровенный диалог',
    neighbors: ['house_living', 'house_medbay'],
    rect: { x: 185, y: 30, w: 270, h: 110 },
    doorAnchors: [
      { toRoom: 'house_living', label: 'В гостиную', x: -0.9, z: 2.2 },
      { toRoom: 'house_medbay', label: 'В медуголок', x: 2.5, z: 0.4 },
    ],
  },
  {
    id: 'house_medbay',
    name: 'Медуголок',
    subtitle: 'Кушетка осмотра и аптечка',
    bonusNote: 'Бонус +25% к лечению ран и боли',
    neighbors: ['house_living', 'house_bedroom'],
    rect: { x: 465, y: 30, w: 135, h: 250 },
    doorAnchors: [
      { toRoom: 'house_living', label: 'В гостиную', x: -2.5, z: 0.6 },
      { toRoom: 'house_bedroom', label: 'В спальню', x: -2.5, z: -1.1 },
    ],
  },
];

export const MAP_NODES: MapNode[] = [
  {
    id: 'house_yard',
    name: 'Дом усадьбы',
    subtitle: 'Двор и 4 жилые комнаты',
    biome: 'house_yard',
    defaultWeather: 'clear',
    defaultTime: 'day',
    x: 205,
    y: 350,
    kind: 'town',
    neighbors: ['twinleaf_outpost', 'jubilife_crossing'],
  },
  {
    id: 'twinleaf_outpost',
    name: 'Твинлиф',
    subtitle: 'Тихий лагерь у тракта 201',
    biome: 'forest_route',
    defaultWeather: 'clear',
    defaultTime: 'day',
    x: 115,
    y: 415,
    kind: 'town',
    neighbors: ['house_yard', 'canalave_harbor'],
  },
  {
    id: 'canalave_harbor',
    name: 'Порт Каналейв',
    subtitle: 'Причал и дождливые каналы',
    biome: 'harbor',
    defaultWeather: 'rain',
    defaultTime: 'dusk',
    x: 92,
    y: 235,
    kind: 'harbor',
    neighbors: ['twinleaf_outpost', 'jubilife_crossing'],
  },
  {
    id: 'jubilife_crossing',
    name: 'Джубилайф',
    subtitle: 'Каменная площадь и узел путей',
    biome: 'town_square',
    defaultWeather: 'clear',
    defaultTime: 'day',
    x: 280,
    y: 300,
    kind: 'town',
    neighbors: ['house_yard', 'canalave_harbor', 'hearthome_tavern'],
  },
  {
    id: 'hearthome_tavern',
    name: 'Таверна Хартхоума',
    subtitle: 'Тёплый очаг и зал гильдии',
    biome: 'tavern',
    defaultWeather: 'clear',
    defaultTime: 'night',
    x: 515,
    y: 330,
    kind: 'town',
    neighbors: ['jubilife_crossing', 'mt_coronet_ridge'],
  },
  {
    id: 'mt_coronet_ridge',
    name: 'Перевал Коронет',
    subtitle: 'Снежный хребет и буран',
    biome: 'snow_peak',
    defaultWeather: 'snow',
    defaultTime: 'dusk',
    x: 420,
    y: 170,
    kind: 'peak',
    neighbors: ['hearthome_tavern', 'spear_pillar_ruins'],
  },
  {
    id: 'spear_pillar_ruins',
    name: 'Колоннада Копья',
    subtitle: 'Древние руины и искажение',
    biome: 'ruins',
    defaultWeather: 'distortion',
    defaultTime: 'night',
    x: 445,
    y: 72,
    kind: 'ruins',
    neighbors: ['mt_coronet_ridge'],
  },
];

export function computeRelationshipStage(r: RelationshipMetrics): string {
  if (r.tension >= 72 && r.trust < 40) return 'Конфликт / Осторожность';
  if (r.affection >= 75 && r.trust >= 65) return 'Глубокая близость';
  if (r.affection >= 55 && r.comfort >= 55) return 'Влюблённость / Симпатия';
  if (r.trust >= 55) return 'Надёжные союзники';
  return 'Присматриваются';
}

function createInitialLimbs(
  custom?: Partial<Record<BodyZoneId, Partial<BodyZoneState>>>,
): Record<BodyZoneId, BodyZoneState> {
  const base = (zone: BodyZoneId): BodyZoneState => ({
    zone,
    label: BODY_ZONE_LABELS[zone],
    integrity: 100,
    condition: 'healthy',
    pain: 0,
    bleedRate: 0,
    sterile: true,
    splinted: false,
    examined: false,
    lastTouchedAt: 0,
    lastActionNote: 'Без повреждений',
    ...(custom?.[zone] ?? {}),
  });

  return {
    head: base('head'),
    torso: base('torso'),
    left_arm: base('left_arm'),
    right_arm: base('right_arm'),
    left_leg: base('left_leg'),
    right_leg: base('right_leg'),
  };
}

export const INITIAL_CHARACTERS: RpCharacter[] = [
  {
    id: 'char_felix',
    name: 'Феликс Аргайл',
    role: 'Рыцарь-целитель · Синий маг воды',
    gender: 'male',
    bodyType: 'straight',
    bustSize: 'none',
    spriteScale: 1.0,
    level: 44,
    hp: 96,
    maxHp: 100,
    mp: 120,
    maxMp: 120,
    stamina: 85,
    maxStamina: 100,
    affection: 56,
    relations: {
      affection: 56,
      trust: 64,
      tension: 14,
      comfort: 68,
      stageLabel: 'Надёжные союзники',
    },
    companionNotes: {
      char_rem: 'Готов осмотреть рану Рем в медуголке',
      char_volcanica: 'Побаивается древней ауры Волканики во дворе',
    },
    emotion: 'happy',
    statusEffect: 'Норма',
    dialogueLine: '«Мяу~ Добро пожаловать! Если кто-то ранен, Феликс-тян быстро всё залатает!»',
    roomId: 'house_living',
    slotX: -1.05,
    slotZ: 0.45,
    palette: {
      hair: '#d49b6a',
      skin: '#fae0cb',
      outfitPrimary: '#38bdf8',
      outfitSecondary: '#f8fafc',
      accent: '#f472b6',
      hatOrAccessory: 'cat_ears',
      species: 'human',
    },
    clothingLayer: 'outer',
    pose: createDefaultJointPose(),
    limbs: createInitialLimbs(),
  },
  {
    id: 'char_rem',
    name: 'Рем',
    role: 'Горничная · Они-воин',
    gender: 'female',
    bodyType: 'hourglass',
    bustSize: 'medium',
    spriteScale: 0.98,
    level: 46,
    hp: 76,
    maxHp: 115,
    mp: 78,
    maxMp: 90,
    stamina: 74,
    maxStamina: 100,
    affection: 62,
    relations: {
      affection: 62,
      trust: 68,
      tension: 22,
      comfort: 60,
      stageLabel: 'Влюблённость / Симпатия',
    },
    companionNotes: {
      char_felix: 'Благодарна Феликсу за перевязку после ночного дозора',
      char_volcanica: 'Держит уважительный пост перед драконом во дворе',
    },
    emotion: 'pain',
    statusEffect: 'Порез левой руки',
    dialogueLine: '«Рем немного задело в дозоре… не волнуйтесь, я в порядке, но медуголок не помешает.»',
    roomId: 'house_living',
    slotX: 1.0,
    slotZ: 0.35,
    palette: {
      hair: '#60a5fa',
      skin: '#fbe4d4',
      outfitPrimary: '#1e293b',
      outfitSecondary: '#f8fafc',
      accent: '#f472b6',
      hatOrAccessory: 'maid_frill',
      species: 'human',
    },
    clothingLayer: 'outer',
    pose: createDefaultJointPose(),
    limbs: createInitialLimbs({
      left_arm: {
        integrity: 64,
        condition: 'cut',
        pain: 32,
        bleedRate: 2,
        sterile: false,
        examined: false,
        lastActionNote: 'Кровоточащий порез после патруля, нужна обработка',
      },
    }),
  },
  {
    id: 'char_volcanica',
    name: 'Волканика',
    role: 'Божественный дракон · Страж Башни Плеяд',
    gender: 'creature',
    bodyType: 'dragon',
    bustSize: 'none',
    spriteScale: 2.35,
    level: 99,
    hp: 420,
    maxHp: 420,
    mp: 240,
    maxMp: 240,
    stamina: 180,
    maxStamina: 180,
    affection: 38,
    relations: {
      affection: 38,
      trust: 52,
      tension: 28,
      comfort: 44,
      stageLabel: 'Присматриваются',
    },
    companionNotes: {
      char_felix: 'Признаёт в целителе верного подданного королевства',
      char_rem: 'Наблюдает за решимостью горничной',
    },
    emotion: 'determined',
    statusEffect: 'Древняя чешуя',
    dialogueLine: '«…С вершины Башни Плеяд я вновь взираю на смертных. Покажите, чего стоит ваша клятва.»',
    roomId: 'house_yard',
    slotX: 0.1,
    slotZ: -0.3,
    palette: {
      hair: '#93c5fd',
      skin: '#3b82f6',
      outfitPrimary: '#1d4ed8',
      outfitSecondary: '#bae6fd',
      accent: '#facc15',
      hatOrAccessory: 'dragon_horns',
      species: 'dragon',
    },
    clothingLayer: 'outer',
    pose: createDefaultJointPose(),
    limbs: createInitialLimbs(),
  },
];

export const INITIAL_INVENTORY: InventoryItem[] = [
  {
    id: 'item_antiseptic',
    name: 'Антисептик',
    category: 'medical',
    quantity: 5,
    description: 'Обеззараживает порез/ожог и снижает боль',
    linkedTool: 'antiseptic',
  },
  {
    id: 'item_tourniquet',
    name: 'Жгут',
    category: 'medical',
    quantity: 3,
    description: 'Мгновенно останавливает кровопотеряю (bleed -> 0)',
    linkedTool: 'tourniquet',
  },
  {
    id: 'item_bandage',
    name: 'Бинт',
    category: 'medical',
    quantity: 6,
    description: 'Закрывает рану и поднимает целостность конечности',
    linkedTool: 'bandage',
  },
  {
    id: 'item_splint',
    name: 'Шина',
    category: 'medical',
    quantity: 3,
    description: 'Фиксирует вывих/перелом',
    linkedTool: 'splint',
  },
  {
    id: 'item_salve',
    name: 'Мазь / Зелье',
    category: 'medical',
    quantity: 4,
    description: 'Восстанавливает ткани и HP',
    linkedTool: 'salve',
  },
  {
    id: 'item_tea',
    name: 'Тёплый чай',
    category: 'supply',
    quantity: 3,
    description: 'Снимает напряжение и согревает после улицы',
  },
];

export function isHouseRoom(id: string): id is RoomId {
  return (
    id === 'house_yard' ||
    id === 'house_living' ||
    id === 'house_kitchen' ||
    id === 'house_bedroom' ||
    id === 'house_medbay'
  );
}

export function createInitialSceneState(): RpSceneState {
  return {
    locationId: 'house_living',
    locationName: 'Гостиная',
    biome: 'house_living',
    timeOfDay: 'day',
    weather: 'clear',
    autonomousRoam: true,
    characters: structuredClone(INITIAL_CHARACTERS),
    inventory: structuredClone(INITIAL_INVENTORY),
    visitedNodeIds: ['house_yard', 'house_living', 'house_medbay'],
    trailHistory: ['house_yard', 'house_living'],
    lastSummary: 'В гостиной — Феликс Аргайл и Рем, а во дворе возвышается дракон Волканика.',
  };
}

export const PRESET_SCENARIOS: PresetScenario[] = [
  {
    id: 'house_bedroom_talk',
    title: 'Вечер с Рем',
    subtitle: 'Близость, доверие и тихий отдых',
    speaker: 'Рем',
    text: '*Рем присаживается на край кровати, поправляя синюю прядь и смущённо улыбаясь.* [loc: Спальня] [biome: house_bedroom] [time: night] [char: Рем] [mood: blush] — Наконец-то все дела закончены… можно Рем побудет немного рядом с вами?',
  },
  {
    id: 'medbay_casualties',
    title: 'Лечение с Феликсом',
    subtitle: 'Осмотр в медуголке и перевязка',
    speaker: 'Феликс Аргайл',
    text: '*Феликс Аргайл заводит Рем в медуголок, осматривая порез на её руке.* [loc: Медуголок] [biome: house_medbay] [char: Рем] [mood: pain] [hp: -10] [limb: left_arm cut 52] [char: Феликс Аргайл] [mood: determined] — Ну-ну, не шевелись! Сейчас быстро промоем и наложим повязку.',
  },
  {
    id: 'volcanica_trial',
    title: 'Во дворе у Волканики',
    subtitle: 'Божественный дракон Башни Плеяд',
    speaker: 'Narrator',
    text: '*Тяжёлые крылья сотрясают воздух во дворе усадьбы — гигантский дракон Волканика опускает золотой взгляд на гостей.* [loc: Двор перед домом] [biome: house_yard] [weather: fog] [time: dusk] [char: Волканика] [mood: determined] — «Испытайте силу духа под взором стража Плеяд!»',
  },
];
