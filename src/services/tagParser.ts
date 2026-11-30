import { HOUSE_ROOMS, MAP_NODES } from '../constants';
import {
  BiomeId,
  BodyZoneId,
  ClothingLayer,
  EmotionType,
  LimbCondition,
  RoomId,
  SceneDelta,
  TimeOfDay,
  WeatherType,
} from '../types';

export interface TagParseResult {
  delta: SceneDelta;
  tagsDetected: string[];
  hasExplicitTags: boolean;
}

const BIOME_MAP: Record<string, BiomeId> = {
  house_yard: 'house_yard',
  yard: 'house_yard',
  house_living: 'house_living',
  living: 'house_living',
  house_kitchen: 'house_kitchen',
  kitchen: 'house_kitchen',
  house_bedroom: 'house_bedroom',
  bedroom: 'house_bedroom',
  house_medbay: 'house_medbay',
  medbay: 'house_medbay',
  forest: 'forest_route',
  forest_route: 'forest_route',
  route: 'forest_route',
  town: 'town_square',
  town_square: 'town_square',
  city: 'town_square',
  tavern: 'tavern',
  inn: 'tavern',
  snow: 'snow_peak',
  snow_peak: 'snow_peak',
  mountain: 'snow_peak',
  harbor: 'harbor',
  port: 'harbor',
  ruins: 'ruins',
  distortion: 'ruins',
};

const WEATHER_MAP: Record<string, WeatherType> = {
  clear: 'clear',
  sunny: 'clear',
  rain: 'rain',
  storm: 'rain',
  snow: 'snow',
  blizzard: 'snow',
  fog: 'fog',
  mist: 'fog',
  distortion: 'distortion',
  void: 'distortion',
};

const TIME_MAP: Record<string, TimeOfDay> = {
  dawn: 'dawn',
  morning: 'dawn',
  day: 'day',
  noon: 'day',
  dusk: 'dusk',
  evening: 'dusk',
  sunset: 'dusk',
  night: 'night',
  midnight: 'night',
};

const EMOTION_MAP: Record<string, EmotionType> = {
  neutral: 'neutral',
  calm: 'neutral',
  happy: 'happy',
  smile: 'happy',
  joy: 'happy',
  angry: 'angry',
  mad: 'angry',
  shocked: 'shocked',
  surprised: 'shocked',
  sad: 'sad',
  cry: 'sad',
  blush: 'blush',
  shy: 'blush',
  love: 'blush',
  pain: 'pain',
  hurt: 'pain',
  wounded: 'pain',
  determined: 'determined',
  focus: 'determined',
};

const ZONE_MAP: Record<string, BodyZoneId> = {
  head: 'head',
  torso: 'torso',
  chest: 'torso',
  body: 'torso',
  left_arm: 'left_arm',
  l_arm: 'left_arm',
  right_arm: 'right_arm',
  r_arm: 'right_arm',
  left_leg: 'left_leg',
  l_leg: 'left_leg',
  right_leg: 'right_leg',
  r_leg: 'right_leg',
};

const CONDITION_MAP: Record<string, LimbCondition> = {
  healthy: 'healthy',
  ok: 'healthy',
  bruised: 'bruised',
  bruise: 'bruised',
  cut: 'cut',
  bleeding: 'cut',
  wound: 'cut',
  burn: 'burn',
  fracture: 'fracture',
  broken: 'fracture',
  fatigued: 'fatigued',
  tired: 'fatigued',
  bandaged: 'bandaged',
  bandage: 'bandaged',
};

const OUTFIT_MAP: Record<string, ClothingLayer> = {
  outer: 'outer',
  верх: 'outer',
  coat: 'outer',
  base: 'base',
  основа: 'base',
  shirt: 'base',
  under: 'underlayer',
  underlayer: 'underlayer',
  underwear: 'underlayer',
  белье: 'underlayer',
  бельё: 'underlayer',
  nude: 'mannequin',
  mannequin: 'mannequin',
  нагота: 'mannequin',
  тело: 'mannequin',
};

function findLocationNodeByText(name: string): { id: string; biome: BiomeId } | undefined {
  const lower = name.toLowerCase();
  for (const room of HOUSE_ROOMS) {
    if (
      room.id === lower ||
      room.name.toLowerCase() === lower ||
      lower.includes(room.name.toLowerCase()) ||
      room.name.toLowerCase().includes(lower)
    ) {
      return { id: room.id, biome: room.id };
    }
  }
  for (const node of MAP_NODES) {
    if (
      node.id === lower ||
      node.name.toLowerCase() === lower ||
      lower.includes(node.name.toLowerCase()) ||
      node.name.toLowerCase().includes(lower)
    ) {
      return { id: node.id, biome: node.biome };
    }
  }
  return undefined;
}

export function parseRpTags(
  text: string,
  defaultSpeaker: string,
  knownCharacterNames: string[],
): TagParseResult {
  const delta: SceneDelta = {
    characterUpdates: [],
    inventoryChanges: [],
  };
  const tagsDetected: string[] = [];

  const tagRegex = /\[([a-zA-Z_]+)\s*:\s*([^\]]+)\]/g;
  let activeCharacter = knownCharacterNames.find(
    (name) => name.toLowerCase() === defaultSpeaker.toLowerCase(),
  ) ?? knownCharacterNames[0] ?? defaultSpeaker;

  const ensureCharUpdate = (charName: string) => {
    let found = delta.characterUpdates!.find(
      (c) => c.name.toLowerCase() === charName.toLowerCase(),
    );
    if (!found) {
      found = { name: charName, limbUpdates: [] };
      delta.characterUpdates!.push(found);
    }
    return found;
  };

  let match: RegExpExecArray | null;
  while ((match = tagRegex.exec(text)) !== null) {
    const key = match[1].toLowerCase().trim();
    const val = match[2].trim();
    tagsDetected.push(`[${key}: ${val}]`);

    if (key === 'loc' || key === 'location' || key === 'scene') {
      delta.locationName = val;
      const found = findLocationNodeByText(val);
      if (found) {
        delta.mapNodeId = found.id;
        if (!delta.biome) {
          delta.biome = found.biome;
        }
      }
    } else if (key === 'room') {
      const found = findLocationNodeByText(val);
      if (found && found.id.startsWith('house_')) {
        ensureCharUpdate(activeCharacter).moveToRoomId = found.id as RoomId;
      }
    } else if (key === 'biome') {
      const mapped = BIOME_MAP[val.toLowerCase()];
      if (mapped) delta.biome = mapped;
    } else if (key === 'weather') {
      const mapped = WEATHER_MAP[val.toLowerCase()];
      if (mapped) delta.weather = mapped;
    } else if (key === 'time') {
      const mapped = TIME_MAP[val.toLowerCase()];
      if (mapped) delta.timeOfDay = mapped;
    } else if (key === 'char' || key === 'character') {
      const matchedName = knownCharacterNames.find(
        (n) => n.toLowerCase() === val.toLowerCase(),
      );
      activeCharacter = matchedName ?? val;
    } else if (key === 'mood' || key === 'emotion') {
      const mapped = EMOTION_MAP[val.toLowerCase()];
      if (mapped) {
        ensureCharUpdate(activeCharacter).emotion = mapped;
      }
    } else if (key === 'outfit' || key === 'layer') {
      const mapped = OUTFIT_MAP[val.toLowerCase()];
      if (mapped) {
        ensureCharUpdate(activeCharacter).clothingLayer = mapped;
      }
    } else if (key === 'hp') {
      const num = Number.parseInt(val, 10);
      if (!Number.isNaN(num)) {
        const entry = ensureCharUpdate(activeCharacter);
        entry.hpDelta = (entry.hpDelta ?? 0) + num;
      }
    } else if (key === 'mp') {
      const num = Number.parseInt(val, 10);
      if (!Number.isNaN(num)) {
        const entry = ensureCharUpdate(activeCharacter);
        entry.mpDelta = (entry.mpDelta ?? 0) + num;
      }
    } else if (key === 'limb') {
      const parts = val.split(/\s+/);
      const zone = ZONE_MAP[parts[0]?.toLowerCase() ?? ''];
      if (zone) {
        const condition = parts[1] ? CONDITION_MAP[parts[1].toLowerCase()] : undefined;
        const integrity = parts[2] ? Number.parseInt(parts[2], 10) : undefined;
        const entry = ensureCharUpdate(activeCharacter);
        entry.limbUpdates = entry.limbUpdates ?? [];
        entry.limbUpdates.push({
          zone,
          condition,
          integrityDelta:
            typeof integrity === 'number' && !Number.isNaN(integrity)
              ? integrity - 100
              : undefined,
        });
      }
    } else if (key === 'treat') {
      const parts = val.split(/\s+/);
      const zone = ZONE_MAP[parts[0]?.toLowerCase() ?? ''];
      if (zone) {
        const entry = ensureCharUpdate(activeCharacter);
        entry.limbUpdates = entry.limbUpdates ?? [];
        entry.limbUpdates.push({
          zone,
          condition: 'bandaged',
          integrityDelta: 25,
        });
        entry.hpDelta = (entry.hpDelta ?? 0) + 12;
      }
    } else if (key === 'touch') {
      const parts = val.split(/\s+/);
      const zone = ZONE_MAP[parts[0]?.toLowerCase() ?? ''];
      if (zone) {
        const entry = ensureCharUpdate(activeCharacter);
        entry.emotion = entry.emotion ?? 'blush';
      }
    } else if (key === 'item') {
      const sign = val.startsWith('-') ? -1 : 1;
      const itemName = val.replace(/^[+-]/, '').trim();
      if (itemName) {
        delta.inventoryChanges!.push({
          name: itemName,
          delta: sign,
          category: 'supply',
        });
      }
    }
  }

  if (delta.characterUpdates?.length === 0) delete delta.characterUpdates;
  if (delta.inventoryChanges?.length === 0) delete delta.inventoryChanges;

  return {
    delta,
    tagsDetected,
    hasExplicitTags: tagsDetected.length > 0,
  };
}
