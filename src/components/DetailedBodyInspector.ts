import {
  BODY_TYPE_META,
  BODY_ZONE_LABELS,
  BUST_SIZE_META,
  CLOTHING_LAYER_META,
  CONDITION_LABELS,
  EMOTION_BADGES,
  JOINT_LABELS,
  POSE_PRESETS,
  TOUCH_POINT_META,
  createDefaultJointPose,
} from '../constants';
import { RhythmQuality, rpStore } from '../state/rpStore';
import {
  BodyType,
  BodyZoneId,
  BodyZoneState,
  BustSize,
  ClothingLayer,
  InteractionMode,
  InteractionToolId,
  JointId,
  JointPoseState,
  RpCharacter,
  RpSceneState,
  TouchPointId,
} from '../types';
import { renderPlatinumOverworldCanvas } from '../xr/pixelSprites';

interface BodyProportions {
  shoulderW: number;
  waistTopW: number;
  waistBotW: number;
  hipTopW: number;
  hipBotW: number;
  thighW: number;
  calfW: number;
  upperArmW: number;
  forearmW: number;
  shoulderOffsetX: number;
  hipLegOffsetX: number;
}

const BODY_PROPORTIONS: Record<BodyType, BodyProportions> = {
  straight: {
    shoulderW: 30,
    waistTopW: 24,
    waistBotW: 24,
    hipTopW: 25,
    hipBotW: 28,
    thighW: 21,
    calfW: 19,
    upperArmW: 19,
    forearmW: 17,
    shoulderOffsetX: 27,
    hipLegOffsetX: 15,
  },
  hourglass: {
    shoulderW: 31,
    waistTopW: 22,
    waistBotW: 16,
    hipTopW: 19,
    hipBotW: 34,
    thighW: 23,
    calfW: 19,
    upperArmW: 18,
    forearmW: 16,
    shoulderOffsetX: 28,
    hipLegOffsetX: 16,
  },
  pear: {
    shoulderW: 25,
    waistTopW: 19,
    waistBotW: 21,
    hipTopW: 24,
    hipBotW: 38,
    thighW: 26,
    calfW: 21,
    upperArmW: 17,
    forearmW: 15,
    shoulderOffsetX: 23,
    hipLegOffsetX: 18,
  },
  v_shape: {
    shoulderW: 38,
    waistTopW: 25,
    waistBotW: 20,
    hipTopW: 21,
    hipBotW: 25,
    thighW: 21,
    calfW: 19,
    upperArmW: 22,
    forearmW: 19,
    shoulderOffsetX: 35,
    hipLegOffsetX: 14,
  },
  dragon: {
    shoulderW: 40,
    waistTopW: 30,
    waistBotW: 26,
    hipTopW: 28,
    hipBotW: 33,
    thighW: 25,
    calfW: 22,
    upperArmW: 23,
    forearmW: 20,
    shoulderOffsetX: 37,
    hipLegOffsetX: 18,
  },
};

const MODE_TABS: Array<{ id: InteractionMode; label: string }> = [
  { id: 'pose', label: 'Поза (15 костей)' },
  { id: 'romance', label: 'Близость и Ритм' },
  { id: 'combat', label: 'Бой и Травмы' },
  { id: 'medical', label: 'Лечение (Casualties)' },
];

const TOOLS_BY_MODE: Record<InteractionMode, Array<{ id: InteractionToolId; label: string }>> = {
  pose: [
    { id: 'stroke', label: 'Поправить плечо / Позу' },
    { id: 'pull_close', label: 'Притянуть за талию' },
    { id: 'hold_hand', label: 'Подать руку' },
  ],
  romance: [
    { id: 'stroke', label: 'Погладить' },
    { id: 'pull_close', label: 'Обнять / Притянуть' },
    { id: 'cheek_kiss', label: 'Поцелуй в щёку' },
    { id: 'whisper', label: 'Шёпот' },
    { id: 'hold_hand', label: 'Взять за руку' },
    { id: 'playful_tap', label: 'Игривый шлепок' },
  ],
  combat: [
    { id: 'trauma_blunt', label: 'Удар / Ушиб' },
    { id: 'trauma_cut', label: 'Порез клинком' },
    { id: 'trauma_burn', label: 'Ожог огнём' },
    { id: 'trauma_shock', label: 'Разряд шока' },
    { id: 'trauma_fracture', label: 'Перелом' },
  ],
  medical: [
    { id: 'examine', label: 'Осмотр' },
    { id: 'antiseptic', label: 'Антисептик' },
    { id: 'tourniquet', label: 'Жгут' },
    { id: 'bandage', label: 'Бинт' },
    { id: 'splint', label: 'Шина' },
    { id: 'salve', label: 'Мазь / Зелье' },
  ],
};

const BONE_BASE_POS: Record<JointId, { x: number; y: number }> = {
  hips: { x: 130, y: 178 },
  waist: { x: 0, y: -14 },
  chest: { x: 0, y: -34 },
  neck: { x: 0, y: -34 },
  head: { x: 0, y: -12 },
  shoulderL: { x: -27, y: -27 },
  forearmL: { x: 0, y: 34 },
  handL: { x: 0, y: 30 },
  shoulderR: { x: 27, y: -27 },
  forearmR: { x: 0, y: 34 },
  handR: { x: 0, y: 30 },
  thighL: { x: -15, y: 10 },
  calfL: { x: 0, y: 46 },
  thighR: { x: 15, y: 10 },
  calfR: { x: 0, y: 46 },
};

const JOINT_LIMITS: Record<JointId, [number, number]> = {
  hips: [-40, 40],
  waist: [-35, 35],
  chest: [-32, 32],
  neck: [-28, 28],
  head: [-38, 38],
  shoulderL: [-40, 165],
  forearmL: [-135, 135],
  handL: [-60, 60],
  shoulderR: [-165, 40],
  forearmR: [-135, 135],
  handR: [-60, 60],
  thighL: [-65, 85],
  calfL: [-110, 95],
  thighR: [-85, 65],
  calfR: [-95, 110],
};

const ALL_TOUCH_POINTS: TouchPointId[] = [
  'hair',
  'temple',
  'cheek',
  'lips',
  'neck',
  'clavicle',
  'shoulders',
  'chest',
  'ribs',
  'waist',
  'lower_back',
  'hips',
  'left_arm',
  'right_arm',
  'left_leg',
  'right_leg',
];

function getLimbFill(limb: BodyZoneState, skinColor: string, outfitColor: string, isBody: boolean): string {
  if (limb.condition === 'cut' || limb.condition === 'fracture') return '#fca5a5';
  if (limb.condition === 'burn') return '#fdba74';
  if (limb.condition === 'bruised') return '#fde047';
  if (limb.condition === 'bandaged') return '#bae6fd';
  return isBody ? outfitColor : skinColor;
}

function getLimbStroke(limb: BodyZoneState, selected: boolean): string {
  if (selected) return '#06b6d4';
  if (limb.condition === 'cut' || limb.condition === 'fracture') return '#ef4444';
  if (limb.condition === 'burn') return '#f97316';
  if (limb.condition === 'bruised') return '#eab308';
  if (limb.condition === 'bandaged') return '#38bdf8';
  return '#334155';
}

export class DetailedBodyInspector {
  private container: HTMLElement;

  private draftPose: JointPoseState = createDefaultJointPose();
  private draftCharId = '';
  private draftBodyType: BodyType = 'straight';
  private activeJointDrag: {
    jointId: JointId;
    pivotClientX: number;
    pivotClientY: number;
    startPointerAngle: number;
    startJointAngle: number;
  } | null = null;
  private activeOffsetDrag: {
    startClientX: number;
    startClientY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null = null;
  private activeJointId: JointId = 'shoulderL';
  private didDrag = false;

  // Romance rhythm bar state (60fps cursor)
  private rhythmPhase = 0;
  private rhythmCursor = 50; // 0..100
  private rhythmRafId: number | null = null;
  private lastRhythmTime = 0;

  constructor(container: HTMLElement) {
    this.container = container;
  }

  public stopAnimations() {
    if (this.rhythmRafId !== null) {
      cancelAnimationFrame(this.rhythmRafId);
      this.rhythmRafId = null;
    }
  }

  private getBoneBasePos(jointId: JointId, bodyType: BodyType): { x: number; y: number } {
    const p = BODY_PROPORTIONS[bodyType] ?? BODY_PROPORTIONS.straight;
    if (jointId === 'shoulderL') return { x: -p.shoulderOffsetX, y: -27 };
    if (jointId === 'shoulderR') return { x: p.shoulderOffsetX, y: -27 };
    if (jointId === 'thighL') return { x: -p.hipLegOffsetX, y: 10 };
    if (jointId === 'thighR') return { x: p.hipLegOffsetX, y: 10 };
    return BONE_BASE_POS[jointId];
  }

  private getBoneTransform(jointId: JointId, pose: JointPoseState, bodyType: BodyType = this.draftBodyType): string {
    const base = this.getBoneBasePos(jointId, bodyType);
    const angle = pose.angles[jointId] ?? 0;
    if (jointId === 'hips') {
      return `translate(${(base.x + pose.offsetX).toFixed(2)} ${(base.y + pose.offsetY).toFixed(2)}) rotate(${angle.toFixed(2)})`;
    }
    return `translate(${base.x} ${base.y}) rotate(${angle.toFixed(2)})`;
  }

  public render(
    scene: RpSceneState,
    selectedCharId: string,
    selectedLimbId: BodyZoneId,
    activeTool: InteractionToolId,
    mode: InteractionMode = 'romance',
  ) {
    const char =
      scene.characters.find((c) => c.id === selectedCharId) ?? scene.characters[0];
    if (!this.activeJointDrag && !this.activeOffsetDrag) {
      this.draftPose = structuredClone(char.pose ?? createDefaultJointPose());
      this.draftCharId = char.id;
      this.draftBodyType = char.bodyType ?? 'straight';
    }

    const activeLimb = char.limbs[selectedLimbId] ?? char.limbs.torso;
    const emotionMeta = EMOTION_BADGES[char.emotion] ?? EMOTION_BADGES.neutral;
    const condMeta = CONDITION_LABELS[activeLimb.condition] ?? CONDITION_LABELS.healthy;
    const feedback =
      rpStore.lastLimbFeedback &&
      rpStore.lastLimbFeedback.characterId === char.id &&
      Date.now() - rpStore.lastLimbFeedback.at < 5000
        ? rpStore.lastLimbFeedback
        : null;

    const getInventoryCount = (tool: InteractionToolId): number | null => {
      const found = scene.inventory.find((i) => i.linkedTool === tool);
      return found ? found.quantity : null;
    };

    const modeTools = TOOLS_BY_MODE[mode];
    const currentToolLabel = modeTools.find((t) => t.id === activeTool)?.label ?? activeTool;
    const pose = this.draftPose;
    const showJointHandles = mode === 'pose';
    const rel = char.relations;
    const clothingLayer: ClothingLayer = char.clothingLayer ?? 'outer';
    const bodyType: BodyType = char.bodyType ?? 'straight';
    const bustSize: BustSize = char.bustSize ?? 'none';
    const bp = BODY_PROPORTIONS[bodyType] ?? BODY_PROPORTIONS.straight;
    const isDragon = bodyType === 'dragon' || char.palette.species === 'dragon';
    const showBustControls = char.gender === 'female' && !isDragon;

    const layerMeta =
      CLOTHING_LAYER_META.find((l) => l.id === clothingLayer) ?? CLOTHING_LAYER_META[0];
    const isOuter = clothingLayer === 'outer';
    const isBase = clothingLayer === 'base';
    const isUnder = clothingLayer === 'underlayer';
    const isMannequin = clothingLayer === 'mannequin';
    const wearTrousers = isOuter || isBase;
    const garmentTopColor = isOuter ? char.palette.outfitPrimary : char.palette.outfitSecondary;
    const underGarmentColor = '#e2e8f0';

    const bustContourSvg =
      showBustControls && bustSize !== 'none'
        ? (() => {
            const curveDrop = bustSize === 'large' ? 7.5 : bustSize === 'medium' ? 5 : 2.5;
            const span = bustSize === 'large' ? 19 : bustSize === 'medium' ? 16 : 13;
            const strokeCol = isOuter || isBase ? '#475569' : '#64748b';
            return `
              <path d="M ${-span} -20 Q ${-span / 2} ${-19 + curveDrop} -1 -20" fill="none" stroke="${strokeCol}" stroke-width="${bustSize === 'large' ? 1.5 : 1.2}" opacity="${isOuter ? 0.55 : 0.72}" />
              <path d="M 1 -20 Q ${span / 2} ${-19 + curveDrop} ${span} -20" fill="none" stroke="${strokeCol}" stroke-width="${bustSize === 'large' ? 1.5 : 1.2}" opacity="${isOuter ? 0.55 : 0.72}" />
            `;
          })()
        : '';

    this.container.innerHTML = `
      <div class="flex flex-col h-full gap-2 overflow-y-auto rp-scroll pr-1">
        <!-- Character selector + Chat sync toggle -->
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 flex-wrap">
            ${scene.characters
              .map(
                (c) => `
              <button type="button" data-char-select="${c.id}"
                class="px-2.5 py-1 text-xs font-display font-semibold rounded border transition-colors whitespace-nowrap ${
                  c.id === char.id
                    ? 'bg-cyan-500 text-slate-950 border-cyan-300'
                    : 'bg-slate-800 text-slate-300 border-slate-600 hover:bg-slate-700'
                }">
                ${c.name} · ♥${c.affection}
              </button>`,
              )
              .join('')}
          </div>
          <label class="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer select-none">
            <input type="checkbox" id="toggle-emit-tags" class="accent-cyan-500" ${rpStore.emitRpTagsToChat ? 'checked' : ''} />
            <span>В РП-контекст</span>
          </label>
        </div>

        <!-- 4-Layer Clothing Switcher (Outer -> Base -> Underlayer -> Anatomical Mannequin) -->
        <div class="ds-dark-card rounded-lg px-2 py-1.5 flex flex-wrap items-center justify-between gap-1.5 shrink-0">
          <div class="flex items-center gap-1 flex-wrap">
            <span class="text-[10px] font-display uppercase tracking-wider text-slate-400 mr-0.5">Слой:</span>
            ${CLOTHING_LAYER_META.map(
              (layer) => `
              <button type="button" data-clothing-layer="${layer.id}" title="${layer.hint}"
                class="px-2 py-0.5 text-[11px] font-display font-semibold rounded border transition-colors whitespace-nowrap ${
                  layer.id === clothingLayer
                    ? layer.id === 'mannequin'
                      ? 'bg-emerald-500 text-slate-950 border-emerald-300'
                      : layer.id === 'underlayer'
                        ? 'bg-amber-400 text-slate-950 border-amber-200'
                        : 'bg-cyan-500 text-slate-950 border-cyan-300'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                }">
                ${layer.label}
              </button>`,
            ).join('')}
          </div>
          <span class="text-[10px] font-mono-nums ${layerMeta.medicalBonus > 0 ? 'text-emerald-300' : 'text-slate-400'} whitespace-nowrap">
            ${layerMeta.medicalBonus > 0 ? `Осмотр +${Math.round(layerMeta.medicalBonus * 100)}%` : layerMeta.hint}
          </span>
        </div>

        <!-- Body Type + Female Bust Proportions Bar -->
        <div class="ds-dark-card rounded-lg px-2 py-1.5 flex flex-wrap items-center justify-between gap-1.5 shrink-0">
          <div class="flex items-center gap-1 flex-wrap">
            <span class="text-[10px] font-display uppercase tracking-wider text-slate-400 mr-0.5">Фигура:</span>
            ${BODY_TYPE_META.map(
              (bt) => `
              <button type="button" data-body-type="${bt.id}" title="${bt.hint}"
                class="px-1.5 py-0.5 text-[10.5px] font-display font-semibold rounded border transition-colors whitespace-nowrap ${
                  bt.id === bodyType
                    ? 'bg-sky-400 text-slate-950 border-sky-200'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                }">
                ${bt.label}
              </button>`,
            ).join('')}
          </div>
          ${
            showBustControls
              ? `<div class="flex items-center gap-1">
                  <span class="text-[10px] font-display uppercase tracking-wider text-pink-300">Грудь:</span>
                  ${BUST_SIZE_META.map(
                    (b) => `
                    <button type="button" data-bust-size="${b.id}"
                      class="px-1.5 py-0.5 text-[10.5px] font-mono-nums font-bold rounded border transition-colors whitespace-nowrap ${
                        b.id === bustSize
                          ? 'bg-pink-400 text-slate-950 border-pink-200'
                          : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                      }">
                      ${b.label}
                    </button>`,
                  ).join('')}
                </div>`
              : `<span class="text-[10px] text-slate-400 whitespace-nowrap">${isDragon ? 'Масштаб 2.35× · Исполин' : 'Силуэт: муж./универсал.'}</span>`
          }
        </div>

        <!-- 4 Mode Selector Tabs -->
        <div class="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[#0d1424] border border-slate-800 shrink-0">
          ${MODE_TABS.map(
            (m) => `
            <button type="button" data-interaction-mode="${m.id}"
              class="px-1.5 py-1.5 text-[11px] font-display font-semibold rounded transition-colors whitespace-nowrap truncate ${
                m.id === mode
                  ? m.id === 'combat'
                    ? 'bg-rose-500 text-white'
                    : m.id === 'medical'
                      ? 'bg-emerald-500 text-slate-950'
                      : m.id === 'pose'
                        ? 'bg-cyan-400 text-slate-950'
                        : 'bg-pink-400 text-slate-950'
                  : 'bg-slate-900/80 text-slate-300 hover:bg-slate-800'
              }">
              ${m.label}
            </button>`,
          ).join('')}
        </div>

        ${
          mode === 'romance'
            ? `
          <!-- PG-13 Rhythm & Tension Mini-Game Bar -->
          <div class="ds-dark-card rounded-lg px-2.5 py-2 shrink-0">
            <div class="flex items-center justify-between text-[11px] mb-1">
              <span class="font-display font-semibold text-pink-300">Шкала ритма и отклика · Нажми на точку в момент попадания</span>
              <span id="rhythm-result-label" class="font-mono-nums text-[11px] text-slate-300">
                ${
                  rpStore.lastRhythmQuality === 'perfect'
                    ? 'Идеально! (×1.5)'
                    : rpStore.lastRhythmQuality === 'rough'
                      ? 'Резко (+Напряж.)'
                      : 'Попади в центр'
                }
              </span>
            </div>
            <div class="relative w-full h-3.5 rounded-full bg-slate-950 border border-slate-700 overflow-hidden">
              <div class="absolute inset-y-0 left-[37%] w-[26%] bg-pink-500/35 border-x border-pink-400/70"></div>
              <div class="absolute inset-y-0 left-[23%] w-[14%] bg-sky-500/15"></div>
              <div class="absolute inset-y-0 left-[63%] w-[14%] bg-sky-500/15"></div>
              <div id="rhythm-cursor-pin" class="absolute top-0 bottom-0 w-2 -ml-1 rounded bg-white shadow" style="left:${this.rhythmCursor.toFixed(1)}%"></div>
            </div>
          </div>`
            : ''
        }

        ${
          mode === 'pose'
            ? `
          <!-- Pose Presets Strip -->
          <div class="ds-dark-card rounded-lg px-2.5 py-2 flex flex-wrap items-center justify-between gap-1.5 shrink-0">
            <div class="flex flex-wrap items-center gap-1">
              ${POSE_PRESETS.map(
                (p) => `<button type="button" data-pose-preset="${p.id}"
                  class="px-2 py-1 text-[11px] rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 whitespace-nowrap">${p.label}</button>`,
              ).join('')}
            </div>
            <span class="text-[10px] font-mono-nums text-cyan-300">Кость: ${JOINT_LABELS[this.activeJointId]}</span>
          </div>`
            : ''
        }

        <!-- Main Dual View: 15-Bone FK Articulated Puppet + Telemetry -->
        <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-stretch">
          <!-- Left: 15-Bone Forward Kinematics Articulated SVG -->
          <div class="sm:col-span-7 ds-dark-card rounded-lg p-2.5 flex flex-col justify-between relative">
            <div class="flex items-center justify-between text-xs mb-1">
              <span class="font-display font-semibold text-slate-100">15 костей · 16 точек · ${char.name}</span>
              <span class="font-mono-nums text-[11px]" style="color:${emotionMeta.color}">${emotionMeta.symbol} ${emotionMeta.label}</span>
            </div>

            ${
              feedback
                ? `<div class="mb-1 px-2.5 py-1 rounded text-xs font-medium border animate-ds-banner ${
                    feedback.kind === 'heal'
                      ? 'bg-emerald-950/90 border-emerald-500/60 text-emerald-200'
                      : feedback.kind === 'trauma'
                        ? 'bg-rose-950/90 border-rose-500/60 text-rose-200'
                        : 'bg-pink-950/90 border-pink-400/60 text-pink-200'
                  }">
                    ${feedback.pointId ? TOUCH_POINT_META[feedback.pointId].label : BODY_ZONE_LABELS[feedback.zone]}: ${feedback.text}
                  </div>`
                : ''
            }

            <div id="interactive-pose-stage"
              style="touch-action: none;"
              class="relative flex items-center justify-center py-1 cursor-grab active:cursor-grabbing overflow-hidden rounded-lg bg-[#0c1322] border border-slate-700/80">
              <svg id="interactive-body-svg" viewBox="0 0 260 320" class="w-full max-w-[252px] h-auto select-none">
                <line x1="130" y1="8" x2="130" y2="312" stroke="rgba(148,163,184,0.12)" stroke-dasharray="4 4" />
                <line x1="12" y1="178" x2="248" y2="178" stroke="rgba(148,163,184,0.12)" stroke-dasharray="4 4" />

                <!-- 15-Bone Hierarchical FK Rig rooted at HIPS -->
                <g data-bone-group="hips" transform="${this.getBoneTransform('hips', pose, bodyType)}">
                  ${
                    isDragon
                      ? `<!-- Dragon Scaly Tail -->
                         <path d="M 18 4 Q 62 12 88 -12 Q 72 22 22 14 Z" fill="${char.palette.skin}" stroke="#1e293b" stroke-width="1.6" />
                         <path d="M 80 -10 L 92 -18 L 86 -3 Z" fill="${char.palette.accent}" />`
                      : ''
                  }

                  <!-- LEFT LEG -->
                  <g data-bone-group="thighL" transform="${this.getBoneTransform('thighL', pose, bodyType)}">
                    <g data-limb-zone="left_leg" class="cursor-pointer">
                      <rect x="${-bp.thighW / 2}" y="-2" width="${bp.thighW}" height="50" rx="9"
                        fill="${getLimbFill(char.limbs.left_leg, char.palette.skin, '#1e293b', wearTrousers && !isDragon)}"
                        stroke="${getLimbStroke(char.limbs.left_leg, selectedLimbId === 'left_leg')}" stroke-width="${selectedLimbId === 'left_leg' ? 2.5 : 1.8}" />
                      ${isUnder && !isDragon ? `<rect x="${-bp.thighW / 2}" y="-2" width="${bp.thighW}" height="15" rx="4" fill="${underGarmentColor}" stroke="#64748b" stroke-width="1" />` : ''}
                      ${isMannequin ? `<path d="M -5 40 Q 0 44 5 40" fill="none" stroke="#64748b" stroke-width="1" opacity="0.45" />` : ''}
                      ${this.renderWoundOverlay(char.limbs.left_leg, 0, 22)}
                    </g>
                    ${this.renderHotspotNode('left_leg', -2, 24, mode)}
                    <g data-bone-group="calfL" transform="${this.getBoneTransform('calfL', pose, bodyType)}">
                      <g data-limb-zone="left_leg" class="cursor-pointer">
                        <rect x="${-bp.calfW / 2}" y="-2" width="${bp.calfW}" height="48" rx="8"
                          fill="${getLimbFill(char.limbs.left_leg, char.palette.skin, '#334155', wearTrousers && !isDragon)}"
                          stroke="${getLimbStroke(char.limbs.left_leg, selectedLimbId === 'left_leg')}" stroke-width="1.8" />
                        ${
                          isDragon
                            ? `<path d="M -10 42 L -12 52 L -4 48 L 0 53 L 5 48 L 11 52 L 9 42 Z" fill="#e2e8f0" />`
                            : wearTrousers
                              ? `<rect x="${-bp.calfW / 2 - 1}" y="34" width="${bp.calfW + 2}" height="16" rx="5" fill="#0f172a" />`
                              : isUnder
                                ? `<rect x="${-bp.calfW / 2}" y="37" width="${bp.calfW}" height="12" rx="4" fill="${underGarmentColor}" stroke="#64748b" stroke-width="0.9" />`
                                : `<path d="M -8 40 Q 0 46 8 40" fill="none" stroke="#64748b" stroke-width="1" opacity="0.45" />`
                        }
                      </g>
                      ${this.renderJointHandle('calfL', 0, 0, showJointHandles)}
                    </g>
                    ${this.renderJointHandle('thighL', 0, 0, showJointHandles)}
                  </g>

                  <!-- RIGHT LEG -->
                  <g data-bone-group="thighR" transform="${this.getBoneTransform('thighR', pose, bodyType)}">
                    <g data-limb-zone="right_leg" class="cursor-pointer">
                      <rect x="${-bp.thighW / 2}" y="-2" width="${bp.thighW}" height="50" rx="9"
                        fill="${getLimbFill(char.limbs.right_leg, char.palette.skin, '#1e293b', wearTrousers && !isDragon)}"
                        stroke="${getLimbStroke(char.limbs.right_leg, selectedLimbId === 'right_leg')}" stroke-width="${selectedLimbId === 'right_leg' ? 2.5 : 1.8}" />
                      ${isUnder && !isDragon ? `<rect x="${-bp.thighW / 2}" y="-2" width="${bp.thighW}" height="15" rx="4" fill="${underGarmentColor}" stroke="#64748b" stroke-width="1" />` : ''}
                      ${isMannequin ? `<path d="M -5 40 Q 0 44 5 40" fill="none" stroke="#64748b" stroke-width="1" opacity="0.45" />` : ''}
                      ${this.renderWoundOverlay(char.limbs.right_leg, 0, 22)}
                    </g>
                    ${this.renderHotspotNode('right_leg', 2, 24, mode)}
                    <g data-bone-group="calfR" transform="${this.getBoneTransform('calfR', pose, bodyType)}">
                      <g data-limb-zone="right_leg" class="cursor-pointer">
                        <rect x="${-bp.calfW / 2}" y="-2" width="${bp.calfW}" height="48" rx="8"
                          fill="${getLimbFill(char.limbs.right_leg, char.palette.skin, '#334155', wearTrousers && !isDragon)}"
                          stroke="${getLimbStroke(char.limbs.right_leg, selectedLimbId === 'right_leg')}" stroke-width="1.8" />
                        ${
                          isDragon
                            ? `<path d="M -10 42 L -12 52 L -4 48 L 0 53 L 5 48 L 11 52 L 9 42 Z" fill="#e2e8f0" />`
                            : wearTrousers
                              ? `<rect x="${-bp.calfW / 2 - 1}" y="34" width="${bp.calfW + 2}" height="16" rx="5" fill="#0f172a" />`
                              : isUnder
                                ? `<rect x="${-bp.calfW / 2}" y="37" width="${bp.calfW}" height="12" rx="4" fill="${underGarmentColor}" stroke="#64748b" stroke-width="0.9" />`
                                : `<path d="M -8 40 Q 0 46 8 40" fill="none" stroke="#64748b" stroke-width="1" opacity="0.45" />`
                        }
                      </g>
                      ${this.renderJointHandle('calfR', 0, 0, showJointHandles)}
                    </g>
                    ${this.renderJointHandle('thighR', 0, 0, showJointHandles)}
                  </g>

                  <!-- HIPS / PELVIS -->
                  <g data-limb-zone="torso" class="cursor-pointer">
                    <path d="M ${-bp.hipTopW} -14 L ${bp.hipTopW} -14 L ${bp.hipBotW} 14 L ${-bp.hipBotW} 14 Z"
                      fill="${getLimbFill(char.limbs.torso, char.palette.skin, char.palette.outfitSecondary, wearTrousers && !isDragon)}"
                      stroke="${getLimbStroke(char.limbs.torso, selectedLimbId === 'torso')}" stroke-width="1.8" />
                    ${
                      isDragon
                        ? `<rect x="${-bp.hipTopW + 6}" y="-10" width="${(bp.hipTopW - 6) * 2}" height="20" rx="5" fill="${char.palette.outfitSecondary}" opacity="0.72" />`
                        : wearTrousers
                          ? `<rect x="${-bp.hipTopW - 1}" y="-14" width="${bp.hipTopW * 2 + 2}" height="7" rx="2" fill="${char.palette.accent}" opacity="${isOuter ? 0.9 : 0.45}" />`
                          : isUnder
                            ? `<path d="M ${-bp.hipTopW} -6 L ${bp.hipTopW} -6 L ${bp.hipBotW - 1} 14 L ${-bp.hipBotW + 1} 14 Z" fill="${underGarmentColor}" stroke="#64748b" stroke-width="1.2" />`
                            : `<path d="M ${-bp.hipTopW + 6} -6 L 0 8 L ${bp.hipTopW - 6} -6" fill="none" stroke="#64748b" stroke-width="1.1" opacity="0.4" />`
                    }
                  </g>
                  ${this.renderHotspotNode('hips', 0, 4, mode)}
                  ${this.renderJointHandle('hips', 0, 0, showJointHandles)}

                  <!-- WAIST -->
                  <g data-bone-group="waist" transform="${this.getBoneTransform('waist', pose, bodyType)}">
                    <g data-limb-zone="torso" class="cursor-pointer">
                      <path d="M ${-bp.waistTopW} -34 L ${bp.waistTopW} -34 L ${bp.waistBotW} 2 L ${-bp.waistBotW} 2 Z"
                        fill="${getLimbFill(char.limbs.torso, char.palette.skin, garmentTopColor, wearTrousers && !isDragon)}"
                        stroke="${getLimbStroke(char.limbs.torso, selectedLimbId === 'torso')}" stroke-width="1.8" />
                      ${
                        isDragon
                          ? `<rect x="-14" y="-32" width="28" height="32" rx="4" fill="${char.palette.outfitSecondary}" opacity="0.78" />`
                          : !wearTrousers
                            ? `<line x1="0" y1="-26" x2="0" y2="-4" stroke="#64748b" stroke-width="1" opacity="0.35" />`
                            : ''
                      }
                    </g>
                    ${this.renderHotspotNode('waist', -8, -10, mode)}
                    ${this.renderHotspotNode('lower_back', 10, -8, mode)}
                    ${this.renderJointHandle('waist', 0, 0, showJointHandles)}

                    <!-- CHEST -->
                    <g data-bone-group="chest" transform="${this.getBoneTransform('chest', pose, bodyType)}">
                      ${
                        isDragon
                          ? `<!-- Dragon Wings behind chest -->
                             <path d="M -28 -28 L -98 -68 L -84 -10 L -32 -4 Z" fill="${char.palette.outfitPrimary}" stroke="#0f172a" stroke-width="1.8" />
                             <path d="M -32 -22 L -84 -48 L -72 -14 Z" fill="${char.palette.outfitSecondary}" opacity="0.65" />
                             <path d="M 28 -28 L 98 -68 L 84 -10 L 32 -4 Z" fill="${char.palette.outfitPrimary}" stroke="#0f172a" stroke-width="1.8" />
                             <path d="M 32 -22 L 84 -48 L 72 -14 Z" fill="${char.palette.outfitSecondary}" opacity="0.65" />`
                          : ''
                      }
                      <g data-limb-zone="torso" class="cursor-pointer">
                        <path d="M ${-bp.shoulderW} -34 L ${bp.shoulderW} -34 L ${bp.waistTopW} 2 L ${-bp.waistTopW} 2 Z"
                          fill="${getLimbFill(char.limbs.torso, char.palette.skin, garmentTopColor, wearTrousers && !isDragon)}"
                          stroke="${getLimbStroke(char.limbs.torso, selectedLimbId === 'torso')}" stroke-width="${selectedLimbId === 'torso' ? 2.6 : 1.8}" />
                        ${
                          isDragon
                            ? `<path d="M -20 -33 L 20 -33 L 14 0 L -14 0 Z" fill="${char.palette.outfitSecondary}" opacity="0.88" />
                               <polygon points="0,-27 7,-18 0,-9 -7,-18" fill="${char.palette.accent}" />`
                            : isOuter
                              ? `<path d="M -14 -34 L 14 -34 L 10 -6 L -10 -6 Z" fill="${char.palette.outfitSecondary}" opacity="0.92" />`
                              : isBase
                                ? `<path d="M -12 -34 L 0 -20 L 12 -34 Z" fill="${char.palette.skin}" stroke="#64748b" stroke-width="1" />`
                                : isUnder
                                  ? `<path d="M ${-bp.shoulderW + 6} -24 L ${bp.shoulderW - 6} -24 L ${bp.waistTopW} -7 L ${-bp.waistTopW} -7 Z" fill="${underGarmentColor}" stroke="#64748b" stroke-width="1.2" />
                                     <rect x="-19" y="-34" width="4" height="11" fill="${underGarmentColor}" />
                                     <rect x="15" y="-34" width="4" height="11" fill="${underGarmentColor}" />`
                                  : `<path d="M -20 -27 Q -8 -23 -2 -26 M 20 -27 Q 8 -23 2 -26 M -16 -12 Q 0 -17 16 -12" fill="none" stroke="#64748b" stroke-width="1.1" opacity="0.42" />`
                        }
                        ${bustContourSvg}
                        ${this.renderWoundOverlay(char.limbs.torso, 0, -16)}
                      </g>
                      ${this.renderHotspotNode('chest', 0, -18, mode)}
                      ${this.renderHotspotNode('ribs', 17, -9, mode)}
                      ${this.renderHotspotNode('clavicle', -8, -29, mode)}
                      ${this.renderHotspotNode('shoulders', 21, -29, mode)}
                      ${this.renderJointHandle('chest', 0, 0, showJointHandles)}

                      <!-- LEFT ARM CHAIN (shoulderL -> forearmL -> handL) -->
                      <g data-bone-group="shoulderL" transform="${this.getBoneTransform('shoulderL', pose, bodyType)}">
                        <g data-limb-zone="left_arm" class="cursor-pointer">
                          <rect x="${-bp.upperArmW / 2}" y="-4" width="${bp.upperArmW}" height="40" rx="8"
                            fill="${getLimbFill(char.limbs.left_arm, char.palette.skin, garmentTopColor, isOuter || isDragon)}"
                            stroke="${getLimbStroke(char.limbs.left_arm, selectedLimbId === 'left_arm')}" stroke-width="1.8" />
                          ${isBase && !isDragon ? `<rect x="${-bp.upperArmW / 2}" y="-4" width="${bp.upperArmW}" height="19" rx="6" fill="${garmentTopColor}" stroke="#475569" stroke-width="1" />` : ''}
                          ${this.renderWoundOverlay(char.limbs.left_arm, 0, 16)}
                        </g>
                        ${this.renderJointHandle('shoulderL', 0, 0, showJointHandles)}
                        <g data-bone-group="forearmL" transform="${this.getBoneTransform('forearmL', pose, bodyType)}">
                          <g data-limb-zone="left_arm" class="cursor-pointer">
                            <rect x="${-bp.forearmW / 2}" y="-3" width="${bp.forearmW}" height="34" rx="7"
                              fill="${getLimbFill(char.limbs.left_arm, char.palette.skin, garmentTopColor, isOuter && !isDragon)}"
                              stroke="${getLimbStroke(char.limbs.left_arm, selectedLimbId === 'left_arm')}" stroke-width="1.8" />
                          </g>
                          ${this.renderHotspotNode('left_arm', 0, 14, mode)}
                          ${this.renderJointHandle('forearmL', 0, 0, showJointHandles)}
                          <g data-bone-group="handL" transform="${this.getBoneTransform('handL', pose, bodyType)}">
                            <circle cx="0" cy="4" r="${isDragon ? 9.5 : 7.5}" fill="${char.palette.skin}" stroke="#334155" stroke-width="1.4" />
                            ${this.renderJointHandle('handL', 0, 4, showJointHandles)}
                          </g>
                        </g>
                      </g>

                      <!-- RIGHT ARM CHAIN (shoulderR -> forearmR -> handR) -->
                      <g data-bone-group="shoulderR" transform="${this.getBoneTransform('shoulderR', pose, bodyType)}">
                        <g data-limb-zone="right_arm" class="cursor-pointer">
                          <rect x="${-bp.upperArmW / 2}" y="-4" width="${bp.upperArmW}" height="40" rx="8"
                            fill="${getLimbFill(char.limbs.right_arm, char.palette.skin, garmentTopColor, isOuter || isDragon)}"
                            stroke="${getLimbStroke(char.limbs.right_arm, selectedLimbId === 'right_arm')}" stroke-width="1.8" />
                          ${isBase && !isDragon ? `<rect x="${-bp.upperArmW / 2}" y="-4" width="${bp.upperArmW}" height="19" rx="6" fill="${garmentTopColor}" stroke="#475569" stroke-width="1" />` : ''}
                          ${this.renderWoundOverlay(char.limbs.right_arm, 0, 16)}
                        </g>
                        ${this.renderJointHandle('shoulderR', 0, 0, showJointHandles)}
                        <g data-bone-group="forearmR" transform="${this.getBoneTransform('forearmR', pose, bodyType)}">
                          <g data-limb-zone="right_arm" class="cursor-pointer">
                            <rect x="${-bp.forearmW / 2}" y="-3" width="${bp.forearmW}" height="34" rx="7"
                              fill="${getLimbFill(char.limbs.right_arm, char.palette.skin, garmentTopColor, isOuter && !isDragon)}"
                              stroke="${getLimbStroke(char.limbs.right_arm, selectedLimbId === 'right_arm')}" stroke-width="1.8" />
                          </g>
                          ${this.renderHotspotNode('right_arm', 0, 14, mode)}
                          ${this.renderJointHandle('forearmR', 0, 0, showJointHandles)}
                          <g data-bone-group="handR" transform="${this.getBoneTransform('handR', pose, bodyType)}">
                            <circle cx="0" cy="4" r="${isDragon ? 9.5 : 7.5}" fill="${char.palette.skin}" stroke="#334155" stroke-width="1.4" />
                            ${this.renderJointHandle('handR', 0, 4, showJointHandles)}
                          </g>
                        </g>
                      </g>

                      <!-- NECK & HEAD CHAIN -->
                      <g data-bone-group="neck" transform="${this.getBoneTransform('neck', pose, bodyType)}">
                        <rect x="${isDragon ? -10 : -7}" y="-14" width="${isDragon ? 20 : 14}" height="16" rx="4" fill="${char.palette.skin}" stroke="#334155" stroke-width="1.4" />
                        ${this.renderHotspotNode('neck', 0, -6, mode)}
                        ${this.renderJointHandle('neck', 0, 0, showJointHandles)}
                        <g data-bone-group="head" transform="${this.getBoneTransform('head', pose, bodyType)}">
                          ${
                            isDragon
                              ? `<!-- Dragon horns & crest -->
                                 <path d="M -22 -42 L -36 -66 L -12 -46 Z" fill="${char.palette.outfitSecondary}" stroke="#0f172a" stroke-width="1.5" />
                                 <path d="M 22 -42 L 36 -66 L 12 -46 Z" fill="${char.palette.outfitSecondary}" stroke="#0f172a" stroke-width="1.5" />
                                 <polygon points="0,-54 -6,-42 6,-42" fill="${char.palette.accent}" />`
                              : `<!-- Back hair -->
                                 <path d="M -30 -44 Q 0 -60 30 -44 L 34 2 L -34 2 Z" fill="${char.palette.hair}" opacity="0.92" />`
                          }
                          <g data-limb-zone="head" class="cursor-pointer">
                            <rect x="-25" y="-44" width="50" height="48" rx="${isDragon ? 10 : 16}"
                              fill="${getLimbFill(char.limbs.head, char.palette.skin, char.palette.outfitPrimary, false)}"
                              stroke="${getLimbStroke(char.limbs.head, selectedLimbId === 'head')}" stroke-width="${selectedLimbId === 'head' ? 2.5 : 1.8}" />
                            ${
                              isDragon
                                ? `<path d="M -18 -14 L 18 -14 L 12 -2 L -12 -2 Z" fill="${char.palette.outfitSecondary}" opacity="0.88" />
                                   <circle cx="-10" cy="-24" r="3.5" fill="${char.palette.accent}" />
                                   <circle cx="10" cy="-24" r="3.5" fill="${char.palette.accent}" />`
                                : `<path d="M -25 -32 Q 0 -48 25 -32 L 25 -40 Q 0 -54 -25 -40 Z" fill="${char.palette.hair}" />
                                   ${
                                     char.palette.hatOrAccessory === 'cat_ears'
                                       ? `<path d="M -23 -39 L -28 -60 L -8 -45 Z" fill="${char.palette.hair}" stroke="#0f172a" stroke-width="1.4" />
                                          <path d="M 23 -39 L 28 -60 L 8 -45 Z" fill="${char.palette.hair}" stroke="#0f172a" stroke-width="1.4" />
                                          <circle cx="-23" cy="-35" r="3.2" fill="${char.palette.accent}" />
                                          <circle cx="23" cy="-35" r="3.2" fill="${char.palette.accent}" />`
                                       : char.palette.hatOrAccessory === 'maid_frill'
                                         ? `<path d="M -22 -43 Q 0 -55 22 -43 L 18 -38 Q 0 -46 -18 -38 Z" fill="${char.palette.outfitSecondary}" stroke="#334155" stroke-width="1.2" />
                                            <rect x="-18" y="-34" width="11" height="16" rx="4" fill="${char.palette.hair}" />
                                            <circle cx="-18" cy="-33" r="3.2" fill="${char.palette.accent}" />`
                                         : isOuter
                                           ? `<path d="M -22 -42 Q 0 -56 22 -42 L 19 -36 Q 0 -46 -19 -36 Z" fill="${char.palette.accent}" opacity="0.92" />`
                                           : ''
                                   }
                                   ${this.renderFaceDetails(char)}`
                            }
                            ${this.renderWoundOverlay(char.limbs.head, 0, -24)}
                          </g>
                          ${this.renderHotspotNode('hair', 0, -48, mode)}
                          ${this.renderHotspotNode('temple', -21, -24, mode)}
                          ${this.renderHotspotNode('cheek', 15, -14, mode)}
                          ${this.renderHotspotNode('lips', 0, -5, mode)}
                          ${this.renderJointHandle('head', 0, -24, showJointHandles)}
                        </g>
                      </g>
                    </g>
                  </g>
                </g>

                <!-- Static Limb Integrity Telemetry Badges -->
                ${this.renderLimbPercentageTag(char.limbs.head, 36, 26, 'Голова')}
                ${this.renderLimbPercentageTag(char.limbs.torso, 224, 26, 'Торс')}
                ${this.renderLimbPercentageTag(char.limbs.left_arm, 32, 132, 'Л. рука')}
                ${this.renderLimbPercentageTag(char.limbs.right_arm, 228, 132, 'П. рука')}
                ${this.renderLimbPercentageTag(char.limbs.left_leg, 34, 265, 'Л. нога')}
                ${this.renderLimbPercentageTag(char.limbs.right_leg, 226, 265, 'П. нога')}
              </svg>
            </div>

            <div class="mt-1 flex items-center justify-between gap-2 text-[10px] text-slate-400">
              <span>${mode === 'pose' ? 'Тяните голубые узлы костей для вращения или фон для сдвига' : `Клик по точке контакта: «${currentToolLabel}»`}</span>
              <button type="button" id="btn-reset-puppet-pose" class="px-2 py-0.5 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 shrink-0">
                Сброс позы
              </button>
            </div>
          </div>

          <!-- Right: Sprite + 4D Relationship Matrix + Casualties Medical Telemetry -->
          <div class="sm:col-span-5 flex flex-col gap-2">
            <!-- Character Card & 4D Relationships -->
            <div class="ds-card rounded-lg p-2.5 space-y-1.5">
              <div class="flex items-center gap-2.5">
                <div class="w-12 h-14 bg-slate-200 rounded border border-slate-400 flex items-center justify-center shrink-0">
                  <canvas id="standard-platinum-preview" width="48" height="64" class="w-11 h-14 pixel-canvas"></canvas>
                </div>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Ур. ${char.level}</span>
                    <span class="font-display font-bold text-rose-600 truncate">${rel.stageLabel}</span>
                  </div>
                  <div class="font-display font-bold text-sm text-slate-900 truncate">${char.name}</div>
                  <div class="mt-0.5 flex items-center gap-2 text-[11px] font-mono-nums">
                    <span class="text-emerald-700 font-semibold">HP ${char.hp}/${char.maxHp}</span>
                    <span class="text-sky-700 font-semibold">MP ${char.mp}/${char.maxMp}</span>
                  </div>
                </div>
              </div>

              <!-- 4D Relationship Gauges -->
              <div class="grid grid-cols-2 gap-x-2.5 gap-y-1 pt-1 border-t border-slate-300 text-[10px] font-mono-nums text-slate-700">
                <div>
                  <div class="flex justify-between"><span>♥ Симпатия</span><span>${rel.affection}%</span></div>
                  <div class="w-full h-1.5 bg-slate-300 rounded overflow-hidden"><div class="h-full bg-rose-500" style="width:${rel.affection}%"></div></div>
                </div>
                <div>
                  <div class="flex justify-between"><span>Доверие</span><span>${rel.trust}%</span></div>
                  <div class="w-full h-1.5 bg-slate-300 rounded overflow-hidden"><div class="h-full bg-cyan-600" style="width:${rel.trust}%"></div></div>
                </div>
                <div>
                  <div class="flex justify-between"><span>Комфорт</span><span>${rel.comfort}%</span></div>
                  <div class="w-full h-1.5 bg-slate-300 rounded overflow-hidden"><div class="h-full bg-emerald-600" style="width:${rel.comfort}%"></div></div>
                </div>
                <div>
                  <div class="flex justify-between"><span>Напряжение</span><span>${rel.tension}%</span></div>
                  <div class="w-full h-1.5 bg-slate-300 rounded overflow-hidden"><div class="h-full bg-amber-500" style="width:${rel.tension}%"></div></div>
                </div>
              </div>
            </div>

            <!-- Live DS dialogue reaction -->
            <div class="ds-card rounded-lg px-2.5 py-2 text-xs text-slate-900 leading-snug">
              <div class="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mb-0.5">Реакция в РП-контексте</div>
              <div>${this.escapeHtml(char.dialogueLine)}</div>
            </div>

            <!-- Selected Limb Detail Card (Casualties-style telemetry) -->
            <div class="ds-dark-card rounded-lg p-2.5 flex-1 flex flex-col justify-between gap-1.5">
              <div>
                <div class="flex items-center justify-between">
                  <span class="font-display font-semibold text-xs text-cyan-300">${activeLimb.label}</span>
                  <span class="text-[11px] font-mono-nums font-semibold" style="color:${condMeta.color}">${condMeta.label}</span>
                </div>
                <div class="mt-1 space-y-1">
                  <div>
                    <div class="flex justify-between text-[11px] text-slate-300 font-mono-nums">
                      <span>Целостность</span>
                      <span>${activeLimb.integrity}%</span>
                    </div>
                    <div class="w-full h-1.5 bg-slate-900 rounded overflow-hidden border border-slate-700 mt-0.5">
                      <div class="h-full transition-all duration-200" style="width:${activeLimb.integrity}%;background:${
                        activeLimb.integrity > 60 ? '#22c55e' : activeLimb.integrity > 30 ? '#eab308' : '#ef4444'
                      }"></div>
                    </div>
                  </div>
                  <div class="grid grid-cols-2 gap-1.5 text-[10px] font-mono-nums pt-0.5">
                    <div class="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-slate-200">
                      Боль: ${activeLimb.pain}%
                    </div>
                    <div class="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 ${activeLimb.bleedRate > 0 ? 'text-rose-400 font-bold' : 'text-slate-300'}">
                      Кровь: ${activeLimb.bleedRate}/мин
                    </div>
                    <div class="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 ${activeLimb.sterile ? 'text-emerald-400' : 'text-amber-400'}">
                      ${activeLimb.sterile ? 'Стерильно' : 'Загрязнено'}
                    </div>
                    <div class="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 ${activeLimb.splinted ? 'text-cyan-300' : 'text-slate-400'}">
                      ${activeLimb.splinted ? 'Шина: Да' : activeLimb.examined ? 'Осмотрено' : 'Не осмотрено'}
                    </div>
                  </div>
                </div>
                <div class="mt-1 text-[10px] text-slate-400 leading-snug">
                  ${activeLimb.lastActionNote}${scene.locationId === 'house_medbay' ? ' · Медуголок (+25%)' : ''}
                </div>
              </div>

              <!-- 16-Point Quick Jump Matrix -->
              <div class="grid grid-cols-4 gap-1 pt-1 border-t border-slate-700/70">
                ${ALL_TOUCH_POINTS.map((ptId) => {
                  const meta = TOUCH_POINT_META[ptId];
                  const isSel = ptId === rpStore.selectedTouchPointId;
                  return `<button type="button" data-touch-jump="${ptId}" class="px-1 py-1 text-[9.5px] rounded border text-center truncate transition-colors ${
                    isSel
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-200 font-semibold'
                      : 'bg-slate-900/70 border-slate-700 text-slate-300 hover:border-slate-500'
                  }">${meta.shortLabel}</button>`;
                }).join('')}
              </div>
            </div>
          </div>
        </div>

        <!-- Mode Tool Palette -->
        <div class="ds-dark-card rounded-lg p-2">
          <div class="flex flex-wrap gap-1.5">
            ${modeTools
              .map((tool) => {
                const count = getInventoryCount(tool.id);
                const isSelected = tool.id === activeTool;
                const badge = count !== null ? ` (${count})` : '';
                return `<button type="button" data-tool-id="${tool.id}"
                  class="px-2.5 py-1.5 text-xs rounded border transition-colors whitespace-nowrap ${
                    isSelected
                      ? mode === 'combat'
                        ? 'bg-rose-500 text-white border-rose-300 font-semibold'
                        : mode === 'medical'
                          ? 'bg-emerald-500 text-slate-950 border-emerald-300 font-semibold'
                          : mode === 'pose'
                            ? 'bg-cyan-400 text-slate-950 border-cyan-200 font-semibold'
                            : 'bg-pink-400 text-slate-950 border-pink-200 font-semibold'
                      : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-slate-500'
                  }">
                  ${tool.label}${badge}
                </button>`;
              })
              .join('')}
          </div>
        </div>
      </div>
    `;

    this.drawStandardSpritePreview(char);
    this.bindEvents(char, mode);

    if (mode === 'romance') {
      this.startRhythmLoop();
    } else {
      this.stopAnimations();
    }
  }

  private renderHotspotNode(
    id: TouchPointId,
    cx: number,
    cy: number,
    mode: InteractionMode,
  ): string {
    const isSelected = rpStore.selectedTouchPointId === id;
    const color =
      mode === 'combat'
        ? '#fb7185'
        : mode === 'medical'
          ? '#34d399'
          : mode === 'pose'
            ? '#38bdf8'
            : '#f472b6';
    return `
      <g data-touch-point="${id}" class="cursor-pointer">
        <circle cx="${cx}" cy="${cy}" r="10" fill="transparent" />
        <circle cx="${cx}" cy="${cy}" r="${isSelected ? 5.2 : 3.8}"
          fill="${isSelected ? color : 'rgba(15,23,42,0.78)'}"
          stroke="${color}" stroke-width="${isSelected ? 2 : 1.3}" />
      </g>
    `;
  }

  private renderJointHandle(
    jointId: JointId,
    cx: number,
    cy: number,
    visible: boolean,
  ): string {
    const active = this.activeJointId === jointId;
    if (!visible) {
      return `<circle data-joint-handle="${jointId}" cx="${cx}" cy="${cy}" r="6" fill="transparent" class="cursor-grab" />`;
    }
    return `
      <g data-joint-handle="${jointId}" class="cursor-grab active:cursor-grabbing">
        <circle cx="${cx}" cy="${cy}" r="10" fill="transparent" />
        <circle cx="${cx}" cy="${cy}" r="${active ? 5.5 : 4.2}"
          fill="${active ? '#38bdf8' : '#0f172a'}"
          stroke="#38bdf8" stroke-width="1.8" />
      </g>
    `;
  }

  private renderWoundOverlay(limb: BodyZoneState, cx: number, cy: number): string {
    if (limb.condition === 'cut') {
      return `<path d="M ${cx - 7} ${cy - 7} L ${cx + 7} ${cy + 5} M ${cx - 4} ${cy + 5} L ${cx + 6} ${cy - 4}" stroke="#dc2626" stroke-width="2.2" stroke-linecap="round" />`;
    }
    if (limb.condition === 'burn') {
      return `<circle cx="${cx}" cy="${cy}" r="8.5" fill="rgba(249,115,22,0.45)" stroke="#fb923c" stroke-width="1.4" />`;
    }
    if (limb.condition === 'fracture') {
      return `<path d="M ${cx - 6} ${cy - 10} L ${cx + 4} ${cy} L ${cx - 4} ${cy + 10}" fill="none" stroke="#991b1b" stroke-width="2.6" stroke-linecap="round" />`;
    }
    if (limb.condition === 'bandaged') {
      return `
        <rect x="${cx - 10}" y="${cy - 6}" width="20" height="12" rx="3" fill="#f8fafc" stroke="#0284c7" stroke-width="1.4" />
        <line x1="${cx - 8}" y1="${cy - 2}" x2="${cx + 8}" y2="${cy + 3}" stroke="#38bdf8" stroke-width="1.4" />
      `;
    }
    return '';
  }

  private renderFaceDetails(char: RpCharacter): string {
    if (char.emotion === 'blush' || char.emotion === 'happy') {
      return `
        <circle cx="-10" cy="-21" r="2.8" fill="#0f172a" />
        <circle cx="10" cy="-21" r="2.8" fill="#0f172a" />
        <ellipse cx="-14" cy="-14" rx="5" ry="2.4" fill="#fb7185" opacity="0.85" />
        <ellipse cx="14" cy="-14" rx="5" ry="2.4" fill="#fb7185" opacity="0.85" />
        <path d="M -5 -10 Q 0 -5 5 -10" fill="none" stroke="#9f1239" stroke-width="2" stroke-linecap="round" />
      `;
    }
    if (char.emotion === 'pain' || char.emotion === 'sad') {
      return `
        <path d="M -14 -23 L -7 -20 L -14 -17" fill="none" stroke="#0f172a" stroke-width="2" stroke-linecap="round" />
        <path d="M 14 -23 L 7 -20 L 14 -17" fill="none" stroke="#0f172a" stroke-width="2" stroke-linecap="round" />
        <path d="M -6 -8 Q 0 -12 6 -8" fill="none" stroke="#0f172a" stroke-width="2" stroke-linecap="round" />
      `;
    }
    return `
      <circle cx="-10" cy="-21" r="2.8" fill="#0f172a" />
      <circle cx="10" cy="-21" r="2.8" fill="#0f172a" />
      <circle cx="-9" cy="-22" r="0.9" fill="#ffffff" />
      <circle cx="11" cy="-22" r="0.9" fill="#ffffff" />
      <line x1="-5" y1="-9" x2="5" y2="-9" stroke="#0f172a" stroke-width="1.8" stroke-linecap="round" />
    `;
  }

  private renderLimbPercentageTag(limb: BodyZoneState, x: number, y: number, shortName: string): string {
    const color =
      limb.integrity > 60 ? '#4ade80' : limb.integrity > 30 ? '#facc15' : '#f87171';
    return `
      <g pointer-events="none">
        <rect x="${x - 24}" y="${y - 9}" width="48" height="22" rx="4" fill="rgba(15,23,42,0.88)" stroke="#475569" stroke-width="1" />
        <text x="${x}" y="${y - 0.5}" text-anchor="middle" fill="#cbd5e1" font-size="7.5" font-family="Chakra Petch, sans-serif">${shortName}</text>
        <text x="${x}" y="${y + 9.5}" text-anchor="middle" fill="${color}" font-size="9" font-family="JetBrains Mono, monospace" font-weight="600">${limb.integrity}%</text>
      </g>
    `;
  }

  private drawStandardSpritePreview(char: RpCharacter) {
    const targetCanvas = this.container.querySelector<HTMLCanvasElement>('#standard-platinum-preview');
    if (!targetCanvas) return;
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;
    const spriteCanvas = renderPlatinumOverworldCanvas(char.palette, char.emotion, 0);
    ctx.clearRect(0, 0, 48, 64);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(spriteCanvas, 0, 0, 48, 64);
  }

  private evaluateRhythmQuality(): RhythmQuality {
    const dist = Math.abs(this.rhythmCursor - 50);
    if (dist <= 13) return 'perfect';
    if (dist <= 27) return 'good';
    return 'rough';
  }

  private startRhythmLoop() {
    if (this.rhythmRafId !== null) return;
    this.lastRhythmTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - this.lastRhythmTime) / 1000);
      this.lastRhythmTime = now;
      this.rhythmPhase += dt * 2.55;
      this.rhythmCursor = 50 + Math.sin(this.rhythmPhase) * 46;

      const pin = this.container.querySelector<HTMLElement>('#rhythm-cursor-pin');
      if (pin) {
        pin.style.left = `${this.rhythmCursor.toFixed(1)}%`;
      } else {
        this.rhythmRafId = null;
        return;
      }
      this.rhythmRafId = requestAnimationFrame(tick);
    };
    this.rhythmRafId = requestAnimationFrame(tick);
  }

  private updateBoneDomTransform(jointId: JointId) {
    const el = this.container.querySelector<SVGGElement>(`[data-bone-group="${jointId}"]`);
    if (el) {
      el.setAttribute('transform', this.getBoneTransform(jointId, this.draftPose));
    }
  }

  private bindEvents(char: RpCharacter, mode: InteractionMode) {
    this.container.querySelectorAll<HTMLButtonElement>('[data-char-select]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.charSelect;
        if (id) rpStore.selectCharacter(id);
      });
    });

    this.container.querySelectorAll<HTMLButtonElement>('[data-clothing-layer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const layer = btn.dataset.clothingLayer as ClothingLayer | undefined;
        if (layer) rpStore.setClothingLayer(char.id, layer);
      });
    });

    this.container.querySelectorAll<HTMLButtonElement>('[data-body-type]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bt = btn.dataset.bodyType as BodyType | undefined;
        if (bt) rpStore.setBodyType(char.id, bt);
      });
    });

    this.container.querySelectorAll<HTMLButtonElement>('[data-bust-size]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sz = btn.dataset.bustSize as BustSize | undefined;
        if (sz) rpStore.setBustSize(char.id, sz);
      });
    });

    this.container.querySelectorAll<HTMLButtonElement>('[data-interaction-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.interactionMode as InteractionMode | undefined;
        if (nextMode) rpStore.setInteractionMode(nextMode);
      });
    });

    this.container.querySelectorAll<HTMLButtonElement>('[data-tool-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tool = btn.dataset.toolId as InteractionToolId | undefined;
        if (tool) rpStore.setTool(tool);
      });
    });

    this.container.querySelectorAll<HTMLButtonElement>('[data-pose-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const presetId = btn.dataset.posePreset;
        if (presetId) rpStore.applyPresetPose(char.id, presetId);
      });
    });

    this.container.querySelector('#btn-reset-puppet-pose')?.addEventListener('click', () => {
      rpStore.applyPresetPose(char.id, 'neutral');
    });

    const triggerTouch = (pt: TouchPointId) => {
      const quality = mode === 'romance' ? this.evaluateRhythmQuality() : undefined;
      rpStore.interactAtTouchPoint(char.id, pt, rpStore.activeTool, quality);
    };

    this.container.querySelectorAll<SVGElement>('[data-touch-point]').forEach((el) => {
      el.addEventListener('click', (e) => {
        if (this.didDrag) return;
        e.stopPropagation();
        const pt = el.dataset.touchPoint as TouchPointId | undefined;
        if (pt) triggerTouch(pt);
      });
    });

    this.container.querySelectorAll<SVGElement>('[data-limb-zone]').forEach((el) => {
      el.addEventListener('click', () => {
        if (this.didDrag) return;
        const zone = el.dataset.limbZone as BodyZoneId | undefined;
        if (zone) rpStore.interactWithLimb(char.id, zone, rpStore.activeTool);
      });
    });

    this.container.querySelectorAll<HTMLButtonElement>('[data-touch-jump]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pt = btn.dataset.touchJump as TouchPointId | undefined;
        if (pt) triggerTouch(pt);
      });
    });

    const emitToggle = this.container.querySelector<HTMLInputElement>('#toggle-emit-tags');
    emitToggle?.addEventListener('change', () => {
      rpStore.emitRpTagsToChat = emitToggle.checked;
    });

    // 15-Bone Forward Kinematics Pointer Dragging
    const stage = this.container.querySelector<HTMLElement>('#interactive-pose-stage');
    const svg = this.container.querySelector<SVGSVGElement>('#interactive-body-svg');
    if (stage && svg) {
      this.container.querySelectorAll<SVGElement>('[data-joint-handle]').forEach((handle) => {
        handle.addEventListener('pointerdown', (e) => {
          e.stopPropagation();
          const jointId = handle.dataset.jointHandle as JointId | undefined;
          if (!jointId) return;
          this.activeJointId = jointId;
          this.didDrag = false;

          const rect = handle.getBoundingClientRect();
          const pivotClientX = rect.left + rect.width / 2;
          const pivotClientY = rect.top + rect.height / 2;
          const startPointerAngle = Math.atan2(e.clientY - pivotClientY, e.clientX - pivotClientX);

          this.activeJointDrag = {
            jointId,
            pivotClientX,
            pivotClientY,
            startPointerAngle,
            startJointAngle: this.draftPose.angles[jointId] ?? 0,
          };

          try {
            stage.setPointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        });
      });

      stage.addEventListener('pointerdown', (e) => {
        if ((e.target as Element).closest('[data-joint-handle]')) return;
        if ((e.target as Element).closest('[data-touch-point]')) return;
        this.didDrag = false;
        this.activeOffsetDrag = {
          startClientX: e.clientX,
          startClientY: e.clientY,
          originX: this.draftPose.offsetX,
          originY: this.draftPose.offsetY,
          moved: false,
        };
        try {
          stage.setPointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      });

      stage.addEventListener('pointermove', (e) => {
        if (this.activeJointDrag) {
          this.didDrag = true;
          const { jointId, pivotClientX, pivotClientY, startPointerAngle, startJointAngle } =
            this.activeJointDrag;
          const currentAngle = Math.atan2(e.clientY - pivotClientY, e.clientX - pivotClientX);
          let deltaDeg = ((currentAngle - startPointerAngle) * 180) / Math.PI;
          while (deltaDeg > 180) deltaDeg -= 360;
          while (deltaDeg < -180) deltaDeg += 360;
          const [minDeg, maxDeg] = JOINT_LIMITS[jointId];
          this.draftPose.angles[jointId] = Math.max(
            minDeg,
            Math.min(maxDeg, Math.round(startJointAngle + deltaDeg)),
          );
          this.updateBoneDomTransform(jointId);
        } else if (this.activeOffsetDrag) {
          const dx = e.clientX - this.activeOffsetDrag.startClientX;
          const dy = e.clientY - this.activeOffsetDrag.startClientY;
          if (Math.hypot(dx, dy) > 6) {
            this.activeOffsetDrag.moved = true;
            this.didDrag = true;
          }
          if (!this.activeOffsetDrag.moved) return;
          this.draftPose.offsetX = Math.max(-42, Math.min(42, this.activeOffsetDrag.originX + dx * 0.45));
          this.draftPose.offsetY = Math.max(-24, Math.min(34, this.activeOffsetDrag.originY + dy * 0.45));
          this.updateBoneDomTransform('hips');
        }
      });

      const finishPoseDrag = () => {
        const hadDrag = Boolean(this.activeJointDrag || (this.activeOffsetDrag && this.activeOffsetDrag.moved));
        this.activeJointDrag = null;
        this.activeOffsetDrag = null;
        if (hadDrag && this.draftCharId === char.id) {
          rpStore.updateJointPose(char.id, this.draftPose);
        }
        window.setTimeout(() => {
          this.didDrag = false;
        }, 40);
      };

      stage.addEventListener('pointerup', finishPoseDrag);
      stage.addEventListener('pointercancel', finishPoseDrag);
    }
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
