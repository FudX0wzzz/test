import * as THREE from 'three';
import * as xb from 'xrblocks';
import {
  EMOTION_BADGES,
  HOUSE_ROOMS,
  OPENROUTER_MODEL_PRESETS,
  PRESET_SCENARIOS,
  isHouseRoom,
} from '../constants';
import { soundFx } from '../services/soundFx';
import { generateSillyTavernExtension } from '../services/stExtensionGenerator';
import { rpStore } from '../state/rpStore';
import { AnalyzerProvider, OverlayTab, RoomId, TimeOfDay, WeatherType } from '../types';
import { SinnohDioramaScript } from '../xr/SinnohDioramaScript';
import { renderPlatinumOverworldCanvas } from '../xr/pixelSprites';
import { DetailedBodyInspector } from './DetailedBodyInspector';
import { VectorWorldMap } from './VectorWorldMap';

export class OverlayApp {
  private root: HTMLElement;
  private dioramaScript = new SinnohDioramaScript();
  private vectorMap: VectorWorldMap | null = null;
  private bodyInspector: DetailedBodyInspector | null = null;
  private resizeObserver: ResizeObserver | null = null;

  private overlayX: number | null = null;
  private overlayY: number | null = null;
  private draggingOverlay = false;
  private dragOffsetX = 0;
  private dragOffsetY = 0;
  private controlsCollapsed = false;
  private xrInitialized = false;
  private selectedExtensionFile: 'manifest' | 'index' | 'style' = 'index';
  private copyToast = '';

  constructor(root: HTMLElement) {
    this.root = root;
  }

  public mount() {
    rpStore.init();
    this.dioramaScript.onCharacterTap = (charId) => rpStore.openDialogue(charId);
    this.dioramaScript.onCharacterMove = (charId, x, z) =>
      rpStore.updateCharacterPosition(charId, x, z);
    this.dioramaScript.onDoorTap = (roomId) => rpStore.travelToRoom(roomId);
    this.buildShell();
    this.initXrEngine();

    rpStore.subscribe(() => {
      this.renderState();
    });

    this.renderState();
  }

  private buildShell() {
    this.root.innerHTML = `
      <div id="app-workspace" class="relative w-screen h-screen overflow-hidden select-none">
        <!-- SillyTavern-Style RP Chat Backdrop (hidden when ?overlayOnly=1) -->
        <div id="st-chat-backdrop" class="absolute inset-0 flex flex-col bg-[#0f172a] text-slate-100">
          <!-- Top Bar Contract: 3 clean zones -->
          <header class="flex items-center justify-between gap-8 px-6 py-3.5 border-b border-slate-800 bg-[#11192e]">
            <div class="text-lg font-display font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0">
              SinnohLens
            </div>
            <nav class="hidden md:flex items-center gap-6 text-sm font-medium text-slate-400">
              <button type="button" data-nav-tab="scene" class="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">2.5D Сцена</button>
              <button type="button" data-nav-tab="anatomy" class="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">Осмотр тела</button>
              <button type="button" data-nav-tab="map" class="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">Векторная карта</button>
              <button type="button" data-nav-tab="bridge" class="hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">Расширение ST</button>
            </nav>
            <div class="flex items-center gap-3 shrink-0">
              <button type="button" id="top-enter-xr-btn" class="px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-400 hover:bg-cyan-300 rounded-lg transition-colors whitespace-nowrap shrink-0">
                Запуск XR
              </button>
            </div>
          </header>

          <!-- SillyTavern Chat Column -->
          <div class="flex-1 flex flex-col min-h-0 max-w-3xl w-full px-4 sm:px-6 py-4 gap-3">
            <!-- Quick Preset Scenarios Strip -->
            <div class="flex flex-wrap items-center gap-2 pb-2 border-b border-slate-800/80">
              <span class="text-xs text-slate-400">Быстрые РП-сценарии:</span>
              ${PRESET_SCENARIOS.map(
                (p) => `
                <button type="button" data-preset-id="${p.id}"
                  class="px-2.5 py-1.5 text-xs bg-slate-800/90 hover:bg-slate-700 border border-slate-700 rounded-md text-slate-200 transition-colors whitespace-nowrap">
                  ${p.title}
                </button>`,
              ).join('')}
            </div>

            <!-- Messages Scroll Feed -->
            <div id="st-chat-feed" class="flex-1 min-h-0 overflow-y-auto rp-scroll space-y-3 pr-2"></div>

            <!-- Chat Composer -->
            <form id="st-chat-form" class="bg-[#162038] border border-slate-700 rounded-xl p-3 flex flex-col gap-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="flex items-center gap-2">
                  <label for="st-speaker-select" class="text-xs text-slate-400">От имени:</label>
                  <select id="st-speaker-select" class="bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200">
                    <option value="Narrator">Narrator (ГМ)</option>
                    <option value="Феликс Аргайл">Феликс Аргайл</option>
                    <option value="Рем">Рем</option>
                    <option value="Волканика">Волканика</option>
                  </select>
                </div>
                <span class="text-[11px] text-slate-400">Поддержка обычного РП-текста и тегов [loc:] [mood:] [weather:] [limb:]</span>
              </div>
              <div class="flex gap-2">
                <textarea id="st-chat-input" rows="2" placeholder="Введите реплику или описание сцены для SillyTavern..."
                  class="flex-1 bg-slate-900/90 border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500 resize-none"></textarea>
                <button type="submit" class="px-4 py-2 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm rounded-lg transition-colors self-end whitespace-nowrap">
                  Отправить
                </button>
              </div>
            </form>
          </div>
        </div>

        <!-- Floating Draggable Overlay Panel (Pokémon Platinum DS Bezel) -->
        <aside id="sinnohlens-overlay-panel"
          class="ds-frame rounded-xl flex flex-col overflow-hidden pointer-events-auto z-30"
          style="position: fixed; top: 68px; right: 20px; width: 520px; height: 640px; max-width: calc(100vw - 24px); max-height: calc(100vh - 24px);">
          
          <!-- Draggable Header -->
          <div id="overlay-drag-bar" class="flex items-center justify-between gap-2 px-3 py-2 bg-[#1b2640] border-b border-slate-700 cursor-move shrink-0">
            <div class="flex items-center gap-2 min-w-0">
              <span class="font-display font-bold text-sm text-slate-100 whitespace-nowrap">SinnohLens</span>
              <span id="overlay-bridge-status" class="text-[11px] text-slate-400 truncate font-mono-nums">Локальный режим</span>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" id="btn-mute-audio" title="Звук DS" class="px-2 py-1 text-[11px] bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded text-slate-300">Звук</button>
              <button type="button" id="btn-cycle-size" title="Размер панели" class="px-2 py-1 text-[11px] bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded text-slate-300">Размер</button>
              <button type="button" id="btn-minimize-panel" title="Свернуть" class="px-2 py-1 text-[11px] bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded text-slate-300">_</button>
            </div>
          </div>

          <!-- Navigation Tabs inside Overlay -->
          <div id="overlay-tab-bar" class="grid grid-cols-4 gap-1 p-1.5 bg-[#101729] border-b border-slate-800 shrink-0">
            <button type="button" data-overlay-tab="scene" class="px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap truncate">2.5D Сцена</button>
            <button type="button" data-overlay-tab="anatomy" class="px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap truncate">Осмотр</button>
            <button type="button" data-overlay-tab="map" class="px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap truncate">Карта</button>
            <button type="button" data-overlay-tab="bridge" class="px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap truncate">ST и API</button>
          </div>

          <!-- Overlay Body -->
          <div id="overlay-body" class="flex-1 min-h-0 flex flex-col p-2.5 gap-2.5 overflow-hidden bg-[#121a2d]">
            
            <!-- Error / Analyzer Status Bar (shown only when needed) -->
            <div id="overlay-alert-bar" class="hidden px-2.5 py-1.5 rounded text-xs border"></div>

            <!-- TAB 1: Persistent 2.5D XR/Three.js Scene + Party Strip -->
            <div id="tab-panel-scene" class="flex-1 min-h-0 flex flex-col gap-2">
              <div id="xr-canvas-host" class="relative flex-1 min-h-[250px] rounded-lg overflow-hidden border-2 border-slate-600 bg-[#0b1224]">
                <canvas id="xr-diorama-canvas" class="w-full h-full block" style="touch-action: none;"></canvas>

                <!-- Location Header Badge (Top-Left, minimal) -->
                <div id="scene-location-pill" class="absolute top-2.5 left-2.5 px-2.5 py-1 rounded bg-slate-950/85 border border-slate-600 text-xs text-slate-100 pointer-events-none"></div>

                <!-- Dynamic DS Location Transition Banner -->
                <div id="ds-location-banner" class="hidden absolute top-11 left-3 right-3 ds-card rounded-md px-3 py-2 pointer-events-none animate-ds-banner"></div>

                <!-- Pokémon Platinum DS Character Dialogue Box (opens on tap in 2.5D scene) -->
                <div id="ds-character-dialogue-box" class="hidden absolute bottom-2 left-2 right-2 ds-card rounded-lg p-2.5 z-20 animate-ds-banner"></div>

                <!-- Collapsible Bottom Control Dock (Zero Mid-Screen Occlusion) -->
                <div id="scene-dock-wrapper" class="absolute bottom-2 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 max-w-[96%] z-10">
                  <button type="button" id="btn-toggle-scene-dock"
                    class="px-2.5 py-0.5 text-[10px] font-medium bg-slate-950/90 hover:bg-slate-800 border border-slate-600 rounded text-slate-300 whitespace-nowrap">
                    Скрыть пульт
                  </button>
                  <div id="scene-bottom-dock" class="flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950/90 border border-slate-600">
                    <select id="dock-weather-select" class="bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-slate-200">
                      <option value="clear">Ясно</option>
                      <option value="rain">Дождь</option>
                      <option value="snow">Снег</option>
                      <option value="fog">Туман</option>
                      <option value="distortion">Искажение</option>
                    </select>
                    <select id="dock-time-select" class="bg-slate-900 border border-slate-700 rounded px-1.5 py-1 text-[11px] text-slate-200">
                      <option value="dawn">Рассвет</option>
                      <option value="day">День</option>
                      <option value="dusk">Закат</option>
                      <option value="night">Ночь</option>
                    </select>
                    <button type="button" data-cam-yaw="-0.5" class="px-2 py-1 text-[11px] bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded text-slate-200">Лево</button>
                    <button type="button" data-cam-yaw="0" class="px-2 py-1 text-[11px] bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded text-slate-200">Центр</button>
                    <button type="button" data-cam-yaw="0.5" class="px-2 py-1 text-[11px] bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded text-slate-200">Право</button>
                  </div>
                </div>
              </div>

              <!-- House 5-Zone Room Switcher Strip -->
              <div id="scene-house-rooms" class="flex items-center gap-1 overflow-x-auto rp-scroll pb-0.5 shrink-0"></div>

              <!-- DS Party & Inventory Quick Strip -->
              <div id="scene-party-strip" class="grid grid-cols-3 gap-1.5 shrink-0"></div>
              <div id="scene-bag-strip" class="flex items-center gap-1.5 overflow-x-auto rp-scroll pb-0.5 shrink-0"></div>
            </div>

            <!-- TAB 2: Detailed Anatomy & Casualties-style Treatment -->
            <div id="tab-panel-anatomy" class="hidden flex-1 min-h-0 flex flex-col"></div>

            <!-- TAB 3: Vector World Map -->
            <div id="tab-panel-map" class="hidden flex-1 min-h-0 flex flex-col"></div>

            <!-- TAB 4: SillyTavern Bridge, OpenRouter API & Extension Export -->
            <div id="tab-panel-bridge" class="hidden flex-1 min-h-0 flex flex-col overflow-y-auto rp-scroll pr-1"></div>
          </div>
        </aside>
      </div>
    `;

    const mapPanel = this.root.querySelector<HTMLElement>('#tab-panel-map')!;
    const anatomyPanel = this.root.querySelector<HTMLElement>('#tab-panel-anatomy')!;
    this.vectorMap = new VectorWorldMap(mapPanel);
    this.bodyInspector = new DetailedBodyInspector(anatomyPanel);

    this.bindShellEvents();
  }

  private async initXrEngine() {
    if (this.xrInitialized) return;
    this.xrInitialized = true;

    const canvas = this.root.querySelector<HTMLCanvasElement>('#xr-diorama-canvas');
    const host = this.root.querySelector<HTMLElement>('#xr-canvas-host');
    if (!canvas || !host) return;

    const options = new xb.Options();
    options.canvas = canvas;
    options.xrButton.enabled = false;
    options.reticles.enabled = false;
    options.controllers.visualizeRays = false;
    options.setAppTitle('SinnohLens');

    xb.add(this.dioramaScript);
    await xb.init(options);

    const syncCanvasSize = () => {
      const renderer = xb.core.renderer as THREE.WebGLRenderer | undefined;
      const camera = xb.core.camera as THREE.PerspectiveCamera | undefined;
      if (!renderer || !camera) return;
      if (renderer.xr?.isPresenting) return;
      const rect = host.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setSize(rect.width, rect.height, false);
        camera.aspect = rect.width / rect.height;
        camera.updateProjectionMatrix();
      }
    };

    this.resizeObserver = new ResizeObserver(() => syncCanvasSize());
    this.resizeObserver.observe(host);
    syncCanvasSize();

    this.dioramaScript.syncSceneState(rpStore.scene, rpStore.selectedCharacterId);
  }

  private bindShellEvents() {
    // Top bar navigation links
    this.root.querySelectorAll<HTMLButtonElement>('[data-nav-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.navTab as OverlayTab | undefined;
        if (tab) {
          rpStore.setMinimized(false);
          rpStore.setTab(tab);
        }
      });
    });

    // Overlay tabs
    this.root.querySelectorAll<HTMLButtonElement>('[data-overlay-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.overlayTab as OverlayTab | undefined;
        if (tab) rpStore.setTab(tab);
      });
    });

    // Launch XR or Simulator
    const xrBtn = this.root.querySelector<HTMLButtonElement>('#top-enter-xr-btn');
    xrBtn?.addEventListener('click', async () => {
      soundFx.playMenuBlip();
      const mgr = xb.core.webXRSessionManager;
      if (mgr?.isXRSupported()) {
        mgr.startSession();
      } else {
        await xb.core.startSimulator?.();
      }
    });

    // Quick preset scenarios
    this.root.querySelectorAll<HTMLButtonElement>('[data-preset-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = PRESET_SCENARIOS.find((p) => p.id === btn.dataset.presetId);
        if (!preset) return;
        soundFx.playMenuBlip();
        void rpStore.processIncomingMessage({
          speaker: preset.speaker,
          text: preset.text,
          isUser: false,
        });
      });
    });

    // Chat form submit
    const form = this.root.querySelector<HTMLFormElement>('#st-chat-form');
    const input = this.root.querySelector<HTMLTextAreaElement>('#st-chat-input');
    const speakerSelect = this.root.querySelector<HTMLSelectElement>('#st-speaker-select');

    form?.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = input?.value.trim();
      if (!text) return;
      const speaker = speakerSelect?.value || 'Narrator';
      if (input) input.value = '';
      void rpStore.processIncomingMessage({
        speaker,
        text,
        isUser: speaker === 'Феликс Аргайл' || speaker === 'Рем',
      });
    });

    input?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        form?.requestSubmit();
      }
    });

    // Mute, Size, Minimize buttons
    const muteBtn = this.root.querySelector<HTMLButtonElement>('#btn-mute-audio');
    muteBtn?.addEventListener('click', () => {
      soundFx.muted = !soundFx.muted;
      muteBtn.textContent = soundFx.muted ? 'Без зв.' : 'Звук';
    });

    const sizeBtn = this.root.querySelector<HTMLButtonElement>('#btn-cycle-size');
    sizeBtn?.addEventListener('click', () => {
      const order: Array<'compact' | 'standard' | 'wide'> = ['compact', 'standard', 'wide'];
      const next = order[(order.indexOf(rpStore.overlaySize) + 1) % order.length];
      rpStore.setOverlaySize(next);
    });

    const minBtn = this.root.querySelector<HTMLButtonElement>('#btn-minimize-panel');
    minBtn?.addEventListener('click', () => {
      rpStore.setMinimized(!rpStore.isMinimized);
    });

    // Scene bottom dock controls
    const toggleDockBtn = this.root.querySelector<HTMLButtonElement>('#btn-toggle-scene-dock');
    const sceneDock = this.root.querySelector<HTMLElement>('#scene-bottom-dock');
    toggleDockBtn?.addEventListener('click', () => {
      this.controlsCollapsed = !this.controlsCollapsed;
      if (sceneDock) sceneDock.classList.toggle('hidden', this.controlsCollapsed);
      toggleDockBtn.textContent = this.controlsCollapsed ? 'Показать пульт' : 'Скрыть пульт';
    });

    const weatherSelect = this.root.querySelector<HTMLSelectElement>('#dock-weather-select');
    weatherSelect?.addEventListener('change', () => {
      rpStore.setWeather(weatherSelect.value as WeatherType);
    });

    const timeSelect = this.root.querySelector<HTMLSelectElement>('#dock-time-select');
    timeSelect?.addEventListener('change', () => {
      rpStore.setTimeOfDay(timeSelect.value as TimeOfDay);
    });

    this.root.querySelectorAll<HTMLButtonElement>('[data-cam-yaw]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const yaw = Number.parseFloat(btn.dataset.camYaw || '0');
        this.dioramaScript.setCameraPreset(yaw, 1);
      });
    });

    // Overlay dragging
    const panel = this.root.querySelector<HTMLElement>('#sinnohlens-overlay-panel');
    const dragBar = this.root.querySelector<HTMLElement>('#overlay-drag-bar');
    if (panel && dragBar) {
      dragBar.addEventListener('pointerdown', (e) => {
        if ((e.target as HTMLElement).closest('button')) return;
        this.draggingOverlay = true;
        const rect = panel.getBoundingClientRect();
        this.dragOffsetX = e.clientX - rect.left;
        this.dragOffsetY = e.clientY - rect.top;
        dragBar.setPointerCapture(e.pointerId);
      });

      dragBar.addEventListener('pointermove', (e) => {
        if (!this.draggingOverlay) return;
        this.overlayX = Math.max(8, Math.min(window.innerWidth - 180, e.clientX - this.dragOffsetX));
        this.overlayY = Math.max(8, Math.min(window.innerHeight - 64, e.clientY - this.dragOffsetY));
        panel.style.right = 'auto';
        panel.style.left = `${this.overlayX}px`;
        panel.style.top = `${this.overlayY}px`;
      });

      dragBar.addEventListener('pointerup', () => {
        this.draggingOverlay = false;
      });
    }
  }

  private renderState() {
    const backdrop = this.root.querySelector<HTMLElement>('#st-chat-backdrop');
    if (backdrop) {
      backdrop.classList.toggle('hidden', rpStore.isOverlayOnly);
    }

    const panel = this.root.querySelector<HTMLElement>('#sinnohlens-overlay-panel');
    const tabBar = this.root.querySelector<HTMLElement>('#overlay-tab-bar');
    const overlayBody = this.root.querySelector<HTMLElement>('#overlay-body');
    const minBtn = this.root.querySelector<HTMLButtonElement>('#btn-minimize-panel');

    if (panel) {
      if (rpStore.isOverlayOnly && this.overlayX === null) {
        panel.style.top = '0px';
        panel.style.left = '0px';
        panel.style.right = '0px';
        panel.style.width = '100vw';
        panel.style.height = '100vh';
        panel.style.maxWidth = '100vw';
        panel.style.maxHeight = '100vh';
        panel.style.borderRadius = '0px';
      } else if (rpStore.isMinimized) {
        panel.style.height = '42px';
        panel.style.width = '320px';
      } else {
        const sizeMap = {
          compact: { w: '400px', h: '540px' },
          standard: { w: '520px', h: '640px' },
          wide: { w: '720px', h: '680px' },
        };
        const dims = sizeMap[rpStore.overlaySize];
        panel.style.width = dims.w;
        panel.style.height = dims.h;
      }
    }

    tabBar?.classList.toggle('hidden', rpStore.isMinimized);
    overlayBody?.classList.toggle('hidden', rpStore.isMinimized);
    if (minBtn) minBtn.textContent = rpStore.isMinimized ? '+' : '_';

    // Bridge status line (clean static typography, zero pulsing dots)
    const bridgeLabel = this.root.querySelector<HTMLElement>('#overlay-bridge-status');
    if (bridgeLabel) {
      if (rpStore.bridgeStatus.analyzing) {
        bridgeLabel.textContent = 'Анализ сцены…';
      } else if (rpStore.bridgeStatus.externalClients > 0) {
        bridgeLabel.textContent = `ST подключён (${rpStore.bridgeStatus.externalClients})`;
      } else if (rpStore.bridgeStatus.wsConnected) {
        bridgeLabel.textContent = 'Мост готов';
      } else {
        bridgeLabel.textContent = 'Локальный режим';
      }
    }

    // Alert bar for analyzer diagnostics
    const alertBar = this.root.querySelector<HTMLElement>('#overlay-alert-bar');
    if (alertBar) {
      if (rpStore.bridgeStatus.lastError) {
        alertBar.classList.remove('hidden');
        alertBar.className =
          'px-2.5 py-1.5 rounded text-xs border bg-amber-950/70 border-amber-600/60 text-amber-200 shrink-0';
        alertBar.textContent = rpStore.bridgeStatus.lastError;
      } else {
        alertBar.classList.add('hidden');
      }
    }

    // Tab highlighting & visibility
    this.root.querySelectorAll<HTMLButtonElement>('[data-overlay-tab]').forEach((btn) => {
      const isActive = btn.dataset.overlayTab === rpStore.activeTab;
      btn.className = `px-2 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap truncate ${
        isActive
          ? 'bg-cyan-500 text-slate-950 font-semibold'
          : 'bg-slate-900/70 text-slate-300 hover:bg-slate-800'
      }`;
    });

    const panels: Record<OverlayTab, string> = {
      scene: '#tab-panel-scene',
      anatomy: '#tab-panel-anatomy',
      map: '#tab-panel-map',
      bridge: '#tab-panel-bridge',
    };

    (Object.keys(panels) as OverlayTab[]).forEach((tab) => {
      const el = this.root.querySelector<HTMLElement>(panels[tab]);
      if (el) el.classList.toggle('hidden', tab !== rpStore.activeTab);
    });

    // Update 3D diorama state
    this.dioramaScript.syncSceneState(rpStore.scene, rpStore.selectedCharacterId);

    // Update Scene Tab widgets
    this.renderChatFeed();
    this.renderSceneTabMeta();

    if (rpStore.activeTab === 'anatomy') {
      this.bodyInspector?.render(
        rpStore.scene,
        rpStore.selectedCharacterId,
        rpStore.selectedLimbId,
        rpStore.activeTool,
        rpStore.interactionMode,
      );
    } else {
      this.bodyInspector?.stopAnimations();
      if (rpStore.activeTab === 'map') {
        this.vectorMap?.render(rpStore.scene);
      } else if (rpStore.activeTab === 'bridge') {
        this.renderBridgeTab();
      }
    }
  }

  private renderChatFeed() {
    const feed = this.root.querySelector<HTMLElement>('#st-chat-feed');
    if (!feed || rpStore.isOverlayOnly) return;

    feed.innerHTML = rpStore.messages
      .map((msg) => {
        const tagLine =
          msg.tagsDetected.length > 0
            ? `<div class="mt-1.5 text-[11px] font-mono-nums text-cyan-300/90">${msg.tagsDetected.join(' · ')}</div>`
            : '';
        const aiLine = msg.aiSummary
          ? `<div class="mt-1 text-[11px] text-slate-400">Анализатор: ${msg.aiSummary}</div>`
          : '';
        return `
          <article class="p-3.5 rounded-xl border ${
            msg.isUser
              ? 'bg-[#1a2540] border-slate-700'
              : 'bg-[#141c31] border-slate-800'
          }">
            <div class="flex items-center justify-between gap-2 text-xs mb-1">
              <span class="font-display font-semibold ${msg.isUser ? 'text-cyan-300' : 'text-amber-300'}">${msg.speaker}</span>
              <span class="font-mono-nums text-[11px] text-slate-500">${new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
            <p class="text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">${this.escapeHtml(msg.text)}</p>
            ${tagLine}
            ${aiLine}
          </article>
        `;
      })
      .join('');

    feed.scrollTop = feed.scrollHeight;
  }

  private renderSceneTabMeta() {
    const locPill = this.root.querySelector<HTMLElement>('#scene-location-pill');
    if (locPill) {
      locPill.textContent = `${rpStore.scene.locationName} · ${rpStore.scene.weather} · ${rpStore.scene.timeOfDay}`;
    }

    const weatherSelect = this.root.querySelector<HTMLSelectElement>('#dock-weather-select');
    if (weatherSelect) weatherSelect.value = rpStore.scene.weather;

    const timeSelect = this.root.querySelector<HTMLSelectElement>('#dock-time-select');
    if (timeSelect) timeSelect.value = rpStore.scene.timeOfDay;

    const bannerEl = this.root.querySelector<HTMLElement>('#ds-location-banner');
    if (bannerEl) {
      if (rpStore.locationBanner) {
        bannerEl.classList.remove('hidden');
        bannerEl.innerHTML = `
          <div class="text-[11px] text-slate-600 font-medium">Переход локации</div>
          <div class="font-display font-bold text-sm text-slate-900">${rpStore.locationBanner.title}</div>
          <div class="text-xs text-slate-700">${rpStore.locationBanner.subtitle}</div>
        `;
      } else {
        bannerEl.classList.add('hidden');
      }
    }

    // House 5-Room quick switcher + Autonomous Roam toggle
    const houseStrip = this.root.querySelector<HTMLElement>('#scene-house-rooms');
    if (houseStrip) {
      houseStrip.innerHTML = `
        ${HOUSE_ROOMS.map((r) => {
          const isHere = rpStore.scene.locationId === r.id;
          const count = rpStore.scene.characters.filter((c) => c.roomId === r.id).length;
          return `
            <button type="button" data-quick-room="${r.id}"
              class="px-2 py-1 text-[11px] rounded border transition-colors whitespace-nowrap shrink-0 ${
                isHere
                  ? 'bg-cyan-500 text-slate-950 border-cyan-300 font-semibold'
                  : 'bg-slate-900/90 hover:bg-slate-800 text-slate-300 border-slate-700'
              }">
              ${r.name.split(' ')[0]}${count > 0 ? ` (${count})` : ''}
            </button>
          `;
        }).join('')}
        <label class="ml-auto flex items-center gap-1 px-2 py-1 text-[10.5px] rounded bg-slate-900 border border-slate-700 text-slate-300 cursor-pointer whitespace-nowrap shrink-0">
          <input type="checkbox" id="toggle-scene-roam" class="accent-cyan-500" ${rpStore.scene.autonomousRoam ? 'checked' : ''} />
          <span>Авто-жизнь</span>
        </label>
      `;

      houseStrip.querySelectorAll<HTMLButtonElement>('[data-quick-room]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const roomId = btn.dataset.quickRoom as RoomId | undefined;
          if (roomId) rpStore.travelToRoom(roomId);
        });
      });
      houseStrip.querySelector<HTMLInputElement>('#toggle-scene-roam')?.addEventListener('change', (e) => {
        rpStore.toggleAutonomousRoam((e.target as HTMLInputElement).checked);
      });
    }

    // DS Character Dialogue Window inside 2.5D Viewport
    const dialogueEl = this.root.querySelector<HTMLElement>('#ds-character-dialogue-box');
    const dockWrapper = this.root.querySelector<HTMLElement>('#scene-dock-wrapper');
    const activeDialogChar =
      rpStore.dialogueBoxOpen && rpStore.activeDialogueCharacterId
        ? rpStore.scene.characters.find((c) => c.id === rpStore.activeDialogueCharacterId)
        : undefined;

    if (dialogueEl) {
      if (activeDialogChar) {
        dockWrapper?.classList.add('hidden');
        dialogueEl.classList.remove('hidden');
        const emo = EMOTION_BADGES[activeDialogChar.emotion] ?? EMOTION_BADGES.neutral;
        const charRoom = HOUSE_ROOMS.find((r) => r.id === activeDialogChar.roomId);
        const inDifferentRoom =
          isHouseRoom(rpStore.scene.locationId) && activeDialogChar.roomId !== rpStore.scene.locationId;
        dialogueEl.innerHTML = `
          <div class="flex items-start gap-2.5">
            <div class="w-12 h-14 bg-slate-200 border border-slate-400 rounded flex items-center justify-center shrink-0">
              <canvas id="ds-dialogue-portrait" width="48" height="64" class="w-10 h-13 pixel-canvas"></canvas>
            </div>
            <div class="flex-1 min-w-0">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-1.5 min-w-0">
                  <span class="font-display font-bold text-sm text-slate-900 truncate">${activeDialogChar.name}</span>
                  <span class="text-[11px] font-mono-nums font-semibold" style="color:${emo.color}">${emo.symbol} ${emo.label}</span>
                </div>
                <div class="flex items-center gap-2 text-[11px] font-mono-nums shrink-0">
                  <span class="text-rose-600 font-bold">♥${activeDialogChar.affection}%</span>
                  <span class="text-emerald-700 font-semibold">HP ${activeDialogChar.hp}/${activeDialogChar.maxHp}</span>
                </div>
              </div>
              <div class="text-[10px] text-slate-600 font-mono-nums">
                ${activeDialogChar.relations.stageLabel} · Дов. ${activeDialogChar.relations.trust}% · Напр. ${activeDialogChar.relations.tension}% · ${charRoom?.name ?? ''}
              </div>
              <p class="mt-1 text-xs text-slate-800 leading-snug">${this.escapeHtml(activeDialogChar.dialogueLine)}</p>
              <div class="mt-2 flex flex-wrap items-center gap-1.5">
                <button type="button" id="btn-dlg-inspect" class="px-2.5 py-1 text-[11px] font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded">
                  Потрогать / Поза
                </button>
                ${
                  inDifferentRoom
                    ? `<button type="button" id="btn-dlg-goto" class="px-2 py-1 text-[11px] font-semibold bg-amber-400 hover:bg-amber-300 text-slate-950 rounded">Перейти к ним</button>
                       <button type="button" id="btn-dlg-summon" class="px-2 py-1 text-[11px] font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded">Позвать сюда</button>`
                    : `<button type="button" id="btn-dlg-reply" class="px-2.5 py-1 text-[11px] font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 rounded">Ответить в РП</button>`
                }
                <button type="button" id="btn-dlg-close" class="ml-auto px-2 py-1 text-[11px] bg-slate-200 hover:bg-slate-300 text-slate-800 rounded">
                  Закрыть
                </button>
              </div>
            </div>
          </div>
        `;

        const portraitCanvas = dialogueEl.querySelector<HTMLCanvasElement>('#ds-dialogue-portrait');
        const ctx = portraitCanvas?.getContext('2d');
        if (ctx) {
          const sprite = renderPlatinumOverworldCanvas(
            activeDialogChar.palette,
            activeDialogChar.emotion,
            0,
          );
          ctx.clearRect(0, 0, 48, 64);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(sprite, 0, 0, 48, 64);
        }

        dialogueEl.querySelector('#btn-dlg-inspect')?.addEventListener('click', () => {
          rpStore.selectCharacter(activeDialogChar.id);
          rpStore.closeDialogue();
          rpStore.setTab('anatomy');
        });
        dialogueEl.querySelector('#btn-dlg-goto')?.addEventListener('click', () => {
          rpStore.travelToRoom(activeDialogChar.roomId);
        });
        dialogueEl.querySelector('#btn-dlg-summon')?.addEventListener('click', () => {
          if (isHouseRoom(rpStore.scene.locationId)) {
            rpStore.moveCharacterToRoom(activeDialogChar.id, rpStore.scene.locationId);
          }
        });
        dialogueEl.querySelector('#btn-dlg-reply')?.addEventListener('click', () => {
          const chatInput = this.root.querySelector<HTMLTextAreaElement>('#st-chat-input');
          if (chatInput && !rpStore.isOverlayOnly) {
            chatInput.value = `*Обращается к ${activeDialogChar.name}:* `;
            chatInput.focus();
          } else {
            rpStore.selectCharacter(activeDialogChar.id);
            rpStore.setTab('anatomy');
          }
        });
        dialogueEl.querySelector('#btn-dlg-close')?.addEventListener('click', () => {
          rpStore.closeDialogue();
        });
      } else {
        dialogueEl.classList.add('hidden');
        dockWrapper?.classList.remove('hidden');
      }
    }

    // Party DS cards
    const partyStrip = this.root.querySelector<HTMLElement>('#scene-party-strip');
    if (partyStrip) {
      partyStrip.innerHTML = rpStore.scene.characters
        .map((c) => {
          const hpPct = Math.round((c.hp / c.maxHp) * 100);
          const hpColor = hpPct > 50 ? '#22c55e' : hpPct > 20 ? '#eab308' : '#ef4444';
          const emo = EMOTION_BADGES[c.emotion] ?? EMOTION_BADGES.neutral;
          const isSel = c.id === rpStore.selectedCharacterId;
          const roomName = HOUSE_ROOMS.find((r) => r.id === c.roomId)?.name.split(' ')[0] ?? c.roomId;
          const isHere = !isHouseRoom(rpStore.scene.locationId) || c.roomId === rpStore.scene.locationId;
          return `
            <button type="button" data-party-card="${c.id}"
              class="ds-dark-card rounded-lg p-2 text-left transition-colors ${
                isSel ? 'ring-2 ring-cyan-400' : 'hover:border-slate-500'
              }">
              <div class="flex items-center justify-between gap-1">
                <span class="font-display font-bold text-xs text-slate-100 truncate">${c.name}</span>
                <span class="text-[10px] font-mono-nums ${isHere ? 'text-cyan-300' : 'text-slate-400'}">${roomName}</span>
              </div>
              <div class="mt-1 w-full h-1.5 bg-slate-950 rounded overflow-hidden border border-slate-700">
                <div class="h-full transition-all duration-200" style="width:${hpPct}%;background:${hpColor}"></div>
              </div>
              <div class="mt-1 flex items-center justify-between text-[10px] font-mono-nums text-slate-400">
                <span>HP ${c.hp}/${c.maxHp}</span>
                <span class="text-rose-400">♥${c.affection} <span style="color:${emo.color}">${emo.symbol}</span></span>
              </div>
            </button>
          `;
        })
        .join('');

      partyStrip.querySelectorAll<HTMLButtonElement>('[data-party-card]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.partyCard;
          if (id) rpStore.openDialogue(id);
        });
      });
    }

    // Bag quick strip
    const bagStrip = this.root.querySelector<HTMLElement>('#scene-bag-strip');
    if (bagStrip) {
      bagStrip.innerHTML = rpStore.scene.inventory
        .map(
          (item) => `
          <button type="button" data-bag-tool="${item.linkedTool ?? ''}"
            class="px-2 py-1 text-[11px] bg-slate-900 border border-slate-700 hover:border-cyan-500 rounded text-slate-300 whitespace-nowrap shrink-0 font-mono-nums">
            ${item.name} ×${item.quantity}
          </button>`,
        )
        .join('');

      bagStrip.querySelectorAll<HTMLButtonElement>('[data-bag-tool]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tool = btn.dataset.bagTool;
          if (tool) {
            rpStore.setTool(tool as typeof rpStore.activeTool);
            rpStore.setTab('anatomy');
          }
        });
      });
    }
  }

  private renderBridgeTab() {
    const container = this.root.querySelector<HTMLElement>('#tab-panel-bridge');
    if (!container) return;

    const origin = window.location.origin;
    const bundle = generateSillyTavernExtension(origin);
    const fileContent =
      this.selectedExtensionFile === 'manifest'
        ? bundle.manifestJson
        : this.selectedExtensionFile === 'index'
          ? bundle.indexJs
          : bundle.styleCss;
    const fileName =
      this.selectedExtensionFile === 'manifest'
        ? 'manifest.json'
        : this.selectedExtensionFile === 'index'
          ? 'index.js'
          : 'style.css';

    const avail = rpStore.providerAvailability;
    const cfg = rpStore.analyzerConfig;

    container.innerHTML = `
      <div class="space-y-3 text-xs">
        <!-- API Provider Section (Zero API key inputs in UI — configured via Server Secrets) -->
        <section class="ds-dark-card rounded-lg p-3 space-y-2.5">
          <div class="flex items-center justify-between">
            <h3 class="font-display font-bold text-sm text-slate-100">Анализатор РП-диалога (API)</h3>
            <span class="font-mono-nums text-[11px] text-slate-400">
              OpenRouter: ${avail?.openrouterConfigured ? 'Готов' : 'Нет ключа'} · Gemini: ${avail?.geminiConfigured ? 'Готов' : 'Нет ключа'}
            </span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <div>
              <label for="cfg-provider" class="block text-[11px] text-slate-400 mb-1">Провайдер анализа</label>
              <select id="cfg-provider" class="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100">
                <option value="auto" ${cfg.provider === 'auto' ? 'selected' : ''}>Авто (OpenRouter / Gemini)</option>
                <option value="openrouter" ${cfg.provider === 'openrouter' ? 'selected' : ''}>OpenRouter (Сервер)</option>
                <option value="gemini" ${cfg.provider === 'gemini' ? 'selected' : ''}>Gemini Flash (Сервер)</option>
                <option value="local_openai" ${cfg.provider === 'local_openai' ? 'selected' : ''}>Локальный OpenAI (Ollama/Kobold)</option>
                <option value="tag_only" ${cfg.provider === 'tag_only' ? 'selected' : ''}>Только парсер тегов (Мгновенно)</option>
              </select>
            </div>

            <div>
              <label for="cfg-model" class="block text-[11px] text-slate-400 mb-1">Модель OpenRouter</label>
              <input id="cfg-model" list="openrouter-models" value="${this.escapeHtml(cfg.openrouterModel)}"
                class="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100 font-mono-nums" />
              <datalist id="openrouter-models">
                ${OPENROUTER_MODEL_PRESETS.map((m) => `<option value="${m}"></option>`).join('')}
              </datalist>
            </div>
          </div>

          ${
            cfg.provider === 'local_openai'
              ? `<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label for="cfg-local-url" class="block text-[11px] text-slate-400 mb-1">Локальный URL</label>
                    <input id="cfg-local-url" value="${this.escapeHtml(cfg.customLocalUrl)}"
                      class="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100 font-mono-nums" />
                  </div>
                  <div>
                    <label for="cfg-local-model" class="block text-[11px] text-slate-400 mb-1">Имя локальной модели</label>
                    <input id="cfg-local-model" value="${this.escapeHtml(cfg.customLocalModel)}"
                      class="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100 font-mono-nums" />
                  </div>
                </div>`
              : ''
          }

          <div class="flex items-center justify-between pt-1">
            <label class="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input id="cfg-auto-analyze" type="checkbox" class="accent-cyan-500" ${cfg.autoAnalyzeMessages ? 'checked' : ''} />
              <span>Автоматически анализировать новые реплики ИИ</span>
            </label>
            <span class="text-[11px] text-slate-400">Ключи OPENROUTER_API_KEY / GEMINI_API_KEY задаются в Settings &gt; Secrets</span>
          </div>
        </section>

        <!-- SillyTavern Extension Export Section -->
        <section class="ds-dark-card rounded-lg p-3 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h3 class="font-display font-bold text-sm text-slate-100">Расширение для SillyTavern</h3>
              <p class="text-[11px] text-slate-400">Подключает эту панель поверх чата SillyTavern в реальном времени (eventSource + WebSocket).</p>
            </div>
            <button type="button" id="btn-download-all-st" class="px-3 py-1.5 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold rounded transition-colors whitespace-nowrap shrink-0">
              Скачать 3 файла
            </button>
          </div>

          <div class="flex items-center justify-between gap-2">
            <div class="flex gap-1">
              <button type="button" data-ext-file="manifest" class="px-2.5 py-1 rounded border ${this.selectedExtensionFile === 'manifest' ? 'bg-cyan-500 text-slate-950 border-cyan-300 font-semibold' : 'bg-slate-900 text-slate-300 border-slate-700'}">manifest.json</button>
              <button type="button" data-ext-file="index" class="px-2.5 py-1 rounded border ${this.selectedExtensionFile === 'index' ? 'bg-cyan-500 text-slate-950 border-cyan-300 font-semibold' : 'bg-slate-900 text-slate-300 border-slate-700'}">index.js</button>
              <button type="button" data-ext-file="style" class="px-2.5 py-1 rounded border ${this.selectedExtensionFile === 'style' ? 'bg-cyan-500 text-slate-950 border-cyan-300 font-semibold' : 'bg-slate-900 text-slate-300 border-slate-700'}">style.css</button>
            </div>
            <div class="flex items-center gap-2">
              ${this.copyToast ? `<span class="text-emerald-400 text-[11px]">${this.copyToast}</span>` : ''}
              <button type="button" id="btn-copy-ext-file" class="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded text-slate-200">Копировать ${fileName}</button>
            </div>
          </div>

          <pre class="bg-slate-950 border border-slate-800 rounded p-2.5 text-[11px] font-mono-nums text-slate-300 overflow-x-auto max-h-44 rp-scroll">${this.escapeHtml(fileContent)}</pre>

          <ol class="list-decimal list-inside space-y-1 text-[11px] text-slate-300 leading-relaxed">
            <li>Создайте папку <code class="text-cyan-300">SillyTavern/public/scripts/extensions/third-party/sinnohlens-overlay/</code></li>
            <li>Сохраните туда <code class="text-cyan-300">manifest.json</code>, <code class="text-cyan-300">index.js</code> и <code class="text-cyan-300">style.css</code></li>
            <li>Перезагрузите страницу SillyTavern — поверх чата появится перетаскиваемая панель SinnohLens с живой синхронизацией сообщений.</li>
          </ol>
        </section>
      </div>
    `;

    // Bind Bridge tab events
    const providerSel = container.querySelector<HTMLSelectElement>('#cfg-provider');
    providerSel?.addEventListener('change', () => {
      rpStore.updateAnalyzerConfig({ provider: providerSel.value as AnalyzerProvider });
    });

    const modelInput = container.querySelector<HTMLInputElement>('#cfg-model');
    modelInput?.addEventListener('change', () => {
      rpStore.updateAnalyzerConfig({ openrouterModel: modelInput.value.trim() });
    });

    const localUrlInput = container.querySelector<HTMLInputElement>('#cfg-local-url');
    localUrlInput?.addEventListener('change', () => {
      rpStore.updateAnalyzerConfig({ customLocalUrl: localUrlInput.value.trim() });
    });

    const localModelInput = container.querySelector<HTMLInputElement>('#cfg-local-model');
    localModelInput?.addEventListener('change', () => {
      rpStore.updateAnalyzerConfig({ customLocalModel: localModelInput.value.trim() });
    });

    const autoCheck = container.querySelector<HTMLInputElement>('#cfg-auto-analyze');
    autoCheck?.addEventListener('change', () => {
      rpStore.updateAnalyzerConfig({ autoAnalyzeMessages: autoCheck.checked });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-ext-file]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.selectedExtensionFile = btn.dataset.extFile as 'manifest' | 'index' | 'style';
        this.renderBridgeTab();
      });
    });

    const copyBtn = container.querySelector<HTMLButtonElement>('#btn-copy-ext-file');
    copyBtn?.addEventListener('click', async () => {
      await navigator.clipboard.writeText(fileContent);
      this.copyToast = 'Скопировано';
      this.renderBridgeTab();
      window.setTimeout(() => {
        this.copyToast = '';
        if (rpStore.activeTab === 'bridge') this.renderBridgeTab();
      }, 2000);
    });

    const downloadAllBtn = container.querySelector<HTMLButtonElement>('#btn-download-all-st');
    downloadAllBtn?.addEventListener('click', () => {
      soundFx.playMenuBlip();
      this.downloadTextFile('manifest.json', bundle.manifestJson);
      window.setTimeout(() => this.downloadTextFile('index.js', bundle.indexJs), 180);
      window.setTimeout(() => this.downloadTextFile('style.css', bundle.styleCss), 360);
    });
  }

  private downloadTextFile(filename: string, content: string) {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
