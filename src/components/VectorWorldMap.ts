import { HOUSE_ROOMS, MAP_NODES, isHouseRoom } from '../constants';
import { rpStore } from '../state/rpStore';
import { RoomId, RpSceneState } from '../types';

export class VectorWorldMap {
  private container: HTMLElement;
  private viewMode: 'auto' | 'house' | 'world' = 'auto';
  private zoom = 1;
  private panX = 0;
  private panY = 0;
  private dragging = false;
  private dragStartX = 0;
  private dragStartY = 0;

  constructor(container: HTMLElement) {
    this.container = container;
  }

  public render(scene: RpSceneState) {
    const showHouse =
      this.viewMode === 'house' || (this.viewMode === 'auto' && isHouseRoom(scene.locationId));

    if (showHouse) {
      this.renderHouseBlueprint(scene);
    } else {
      this.renderWorldAtlas(scene);
    }
  }

  private renderHouseBlueprint(scene: RpSceneState) {
    const activeRoom = HOUSE_ROOMS.find((r) => r.id === scene.locationId) ?? HOUSE_ROOMS[1];
    const selectedChar =
      scene.characters.find((c) => c.id === rpStore.selectedCharacterId) ?? scene.characters[0];

    // Deduplicate doorway connections between rooms
    const connections: Array<[typeof activeRoom, typeof activeRoom]> = [];
    const seen = new Set<string>();
    for (const r of HOUSE_ROOMS) {
      for (const nId of r.neighbors) {
        const key = [r.id, nId].sort().join('--');
        if (seen.has(key)) continue;
        seen.add(key);
        const target = HOUSE_ROOMS.find((x) => x.id === nId);
        if (target) connections.push([r, target]);
      }
    }

    this.container.innerHTML = `
      <div class="flex flex-col h-full gap-2">
        <div class="flex flex-wrap items-center justify-between gap-2 px-1">
          <div class="flex items-center gap-1 p-0.5 rounded bg-slate-900 border border-slate-700">
            <button type="button" data-map-view="house" class="px-2.5 py-1 text-[11px] font-display font-semibold rounded bg-cyan-500 text-slate-950 whitespace-nowrap">План Дома (5 зон)</button>
            <button type="button" data-map-view="world" class="px-2.5 py-1 text-[11px] font-display font-semibold rounded text-slate-300 hover:text-white whitespace-nowrap">Атлас Синно</button>
          </div>
          <label class="flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
            <input type="checkbox" id="map-auto-roam" class="accent-cyan-500" ${scene.autonomousRoam ? 'checked' : ''} />
            <span>Авто-перемещение отряда</span>
          </label>
        </div>

        <div class="relative flex-1 min-h-[240px] rounded-lg overflow-hidden border-2 border-slate-600 bg-[#0b1526]">
          <svg viewBox="0 0 640 465" class="w-full h-full select-none">
            <defs>
              <pattern id="house-grid" width="24" height="24" patternUnits="userSpaceOnUse">
                <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(148,163,184,0.1)" stroke-width="1"/>
              </pattern>
            </defs>
            <rect width="640" height="465" fill="#0d182b" />
            <rect width="640" height="465" fill="url(#house-grid)" />

            <!-- Outer Plot Border -->
            <rect x="24" y="16" width="592" height="436" rx="12" fill="none" stroke="#1e293b" stroke-width="2" />

            <!-- Doorway Passage Lines -->
            ${connections
              .map(([a, b]) => {
                const ax = a.rect.x + a.rect.w / 2;
                const ay = a.rect.y + a.rect.h / 2;
                const bx = b.rect.x + b.rect.w / 2;
                const by = b.rect.y + b.rect.h / 2;
                return `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="#38bdf8" stroke-width="3" stroke-dasharray="6 5" stroke-opacity="0.45" />`;
              })
              .join('')}

            <!-- 5 Interactive House Rooms -->
            ${HOUSE_ROOMS.map((room) => {
              const isCurrent = room.id === activeRoom.id;
              const occupants = scene.characters.filter((c) => c.roomId === room.id);
              const fill =
                room.id === 'house_yard'
                  ? 'rgba(22, 101, 52, 0.35)'
                  : room.id === 'house_medbay'
                    ? 'rgba(6, 95, 70, 0.35)'
                    : room.id === 'house_bedroom'
                      ? 'rgba(76, 29, 149, 0.35)'
                      : 'rgba(30, 41, 59, 0.72)';
              const stroke = isCurrent ? '#38bdf8' : '#475569';
              return `
                <g data-house-room="${room.id}" class="cursor-pointer">
                  <rect x="${room.rect.x}" y="${room.rect.y}" width="${room.rect.w}" height="${room.rect.h}" rx="10"
                    fill="${fill}" stroke="${stroke}" stroke-width="${isCurrent ? 3 : 1.6}" />
                  <text x="${room.rect.x + 14}" y="${room.rect.y + 24}" fill="${isCurrent ? '#67e8f9' : '#f1f5f9'}"
                    font-size="14" font-family="Chakra Petch, sans-serif" font-weight="700">${room.name}</text>
                  <text x="${room.rect.x + 14}" y="${room.rect.y + 40}" fill="#94a3b8"
                    font-size="10.5" font-family="Plus Jakarta Sans, sans-serif">${room.bonusNote}</text>

                  <!-- Characters currently in this room -->
                  ${occupants
                    .map((occ, idx) => {
                      const cx = room.rect.x + 30 + idx * 78;
                      const cy = room.rect.y + room.rect.h - 28;
                      const isSelChar = occ.id === selectedChar.id;
                      return `
                        <g>
                          <circle cx="${cx}" cy="${cy}" r="14" fill="${occ.palette.outfitPrimary}"
                            stroke="${isSelChar ? '#facc15' : '#f8fafc'}" stroke-width="${isSelChar ? 2.6 : 1.5}" />
                          <text x="${cx}" y="${cy + 4}" text-anchor="middle" fill="#ffffff"
                            font-size="11" font-family="Chakra Petch, sans-serif" font-weight="700">${occ.name.slice(0, 2)}</text>
                          <text x="${cx + 19}" y="${cy + 4}" fill="#e2e8f0"
                            font-size="10.5" font-family="Plus Jakarta Sans, sans-serif">${occ.name}</text>
                        </g>
                      `;
                    })
                    .join('')}
                </g>
              `;
            }).join('')}
          </svg>
        </div>

        <!-- Move selected character between rooms -->
        <div class="ds-dark-card rounded-lg p-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div class="flex items-center gap-1.5">
            <span class="text-slate-400">Переместить:</span>
            ${scene.characters
              .map(
                (c) => `<button type="button" data-map-char="${c.id}"
                class="px-2 py-0.5 rounded border whitespace-nowrap ${
                  c.id === selectedChar.id
                    ? 'bg-cyan-500 text-slate-950 border-cyan-300 font-semibold'
                    : 'bg-slate-900 text-slate-300 border-slate-700'
                }">${c.name}</button>`,
              )
              .join('')}
          </div>
          <div class="flex flex-wrap items-center gap-1">
            ${HOUSE_ROOMS.map(
              (r) => `<button type="button" data-move-char-room="${r.id}"
                class="px-2 py-0.5 rounded border whitespace-nowrap ${
                  selectedChar.roomId === r.id
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200 font-semibold'
                    : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-300'
                }">→ ${r.name.split(' ')[0]}</button>`,
            ).join('')}
          </div>
        </div>
      </div>
    `;

    this.bindHouseEvents(selectedChar.id);
  }

  private renderWorldAtlas(scene: RpSceneState) {
    const activeNode = MAP_NODES.find((n) => n.id === scene.locationId) ?? MAP_NODES[0];
    const visitedSet = new Set(scene.visitedNodeIds);

    const edges: Array<[typeof activeNode, typeof activeNode, boolean]> = [];
    const seen = new Set<string>();
    for (const node of MAP_NODES) {
      for (const nId of node.neighbors) {
        const key = [node.id, nId].sort().join('--');
        if (seen.has(key)) continue;
        seen.add(key);
        const target = MAP_NODES.find((n) => n.id === nId);
        if (target) {
          const explored = visitedSet.has(node.id) && visitedSet.has(target.id);
          edges.push([node, target, explored]);
        }
      }
    }

    const trailPoints = scene.trailHistory
      .map((id) => MAP_NODES.find((n) => n.id === id))
      .filter((n): n is NonNullable<typeof n> => Boolean(n))
      .map((n) => `${n.x},${n.y}`)
      .join(' ');

    this.container.innerHTML = `
      <div class="flex flex-col h-full gap-2">
        <div class="flex flex-wrap items-center justify-between gap-2 px-1">
          <div class="flex items-center gap-1 p-0.5 rounded bg-slate-900 border border-slate-700">
            <button type="button" data-map-view="house" class="px-2.5 py-1 text-[11px] font-display font-semibold rounded text-slate-300 hover:text-white whitespace-nowrap">План Дома (5 зон)</button>
            <button type="button" data-map-view="world" class="px-2.5 py-1 text-[11px] font-display font-semibold rounded bg-cyan-500 text-slate-950 whitespace-nowrap">Атлас Синно</button>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" data-map-zoom="in" class="px-2 py-1 text-xs font-mono-nums bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded text-slate-200">+</button>
            <button type="button" data-map-zoom="out" class="px-2 py-1 text-xs font-mono-nums bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded text-slate-200">-</button>
            <button type="button" data-map-zoom="reset" class="px-2 py-1 text-xs bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded text-slate-200">Сброс</button>
          </div>
        </div>

        <div class="relative flex-1 min-h-[240px] rounded-lg overflow-hidden border-2 border-slate-600 bg-[#0b1b2e]" id="vector-map-viewport">
          <svg id="vector-map-svg" viewBox="0 0 640 480" class="w-full h-full select-none cursor-grab active:cursor-grabbing">
            <defs>
              <pattern id="atlas-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(148,163,184,0.12)" stroke-width="1"/>
              </pattern>
              <pattern id="mountain-hatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="12" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>
              </pattern>
            </defs>

            <g transform="translate(${this.panX} ${this.panY}) scale(${this.zoom})">
              <rect x="-120" y="-120" width="880" height="720" fill="#0d2238" />
              <rect x="-120" y="-120" width="880" height="720" fill="url(#atlas-grid)" />

              <path d="M 55 190 Q 110 110 230 95 L 365 40 Q 495 30 565 115 Q 605 235 585 375 Q 505 445 340 445 Q 170 465 80 420 Q 35 310 55 190 Z"
                fill="none" stroke="#1e4d6b" stroke-width="3" stroke-dasharray="6 4" />

              <path d="M 75 215 Q 125 135 245 120 L 385 52 Q 485 45 545 128 Q 578 240 560 360 Q 490 420 345 420 Q 185 438 100 400 Q 60 305 75 215 Z"
                fill="#1d3b36" stroke="#86efac" stroke-opacity="0.35" stroke-width="2.5" />

              <path d="M 355 55 L 495 58 L 485 210 L 455 310 L 365 265 L 340 165 Z"
                fill="#293548" stroke="#94a3b8" stroke-width="1.5" />
              <path d="M 355 55 L 495 58 L 485 210 L 455 310 L 365 265 L 340 165 Z"
                fill="url(#mountain-hatch)" />
              <polyline points="385,155 420,105 455,150" fill="none" stroke="#e2e8f0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />

              <path d="M 92 235 Q 185 245 250 285 T 315 418" fill="none" stroke="#38bdf8" stroke-opacity="0.42" stroke-width="8" stroke-linecap="round" />

              ${edges
                .map(([a, b, explored]) => {
                  const mx = (a.x + b.x) / 2;
                  const my = (a.y + b.y) / 2 - 14;
                  return `<path d="M ${a.x} ${a.y} Q ${mx} ${my} ${b.x} ${b.y}"
                    fill="none"
                    stroke="${explored ? '#06b6d4' : '#64748b'}"
                    stroke-width="${explored ? 3 : 2}"
                    stroke-dasharray="${explored ? 'none' : '5 5'}"
                    stroke-opacity="${explored ? 0.85 : 0.55}" />`;
                })
                .join('')}

              ${
                trailPoints
                  ? `<polyline points="${trailPoints}" fill="none" stroke="#f59e0b" stroke-width="2.2" stroke-dasharray="3 4" stroke-opacity="0.9" />`
                  : ''
              }

              ${MAP_NODES.map((node) => {
                const isActive = node.id === scene.locationId || (isHouseRoom(scene.locationId) && node.id === 'house_yard');
                const isVisited = visitedSet.has(node.id);
                const fill = isActive ? '#06b6d4' : isVisited ? '#f8fafc' : '#475569';
                const stroke = isActive ? '#fef08a' : '#0f172a';
                const radius = node.kind === 'town' ? 11 : node.kind === 'ruins' ? 12 : 9.5;
                return `
                  <g data-map-node="${node.id}" class="cursor-pointer">
                    ${isActive ? `<circle cx="${node.x}" cy="${node.y}" r="20" fill="rgba(6,182,212,0.18)" stroke="#06b6d4" stroke-width="1.5" />` : ''}
                    ${
                      node.kind === 'peak'
                        ? `<polygon points="${node.x},${node.y - 13} ${node.x + 12},${node.y + 9} ${node.x - 12},${node.y + 9}" fill="${fill}" stroke="${stroke}" stroke-width="2.5" />`
                        : node.kind === 'ruins'
                          ? `<rect x="${node.x - 10}" y="${node.y - 10}" width="20" height="20" transform="rotate(45 ${node.x} ${node.y})" fill="${fill}" stroke="${stroke}" stroke-width="2.5" />`
                          : `<circle cx="${node.x}" cy="${node.y}" r="${radius}" fill="${fill}" stroke="${stroke}" stroke-width="2.5" />`
                    }
                    <rect x="${node.x - 58}" y="${node.y + 15}" width="116" height="20" rx="4" fill="rgba(15,23,42,0.88)" stroke="${isActive ? '#06b6d4' : '#334155'}" stroke-width="1" />
                    <text x="${node.x}" y="${node.y + 28}" text-anchor="middle" fill="${isActive ? '#67e8f9' : '#e2e8f0'}" font-size="10.5" font-family="Chakra Petch, sans-serif" font-weight="600">${node.name}</text>
                  </g>
                `;
              }).join('')}
            </g>
          </svg>
        </div>

        <div class="flex items-center justify-between text-[11px] text-slate-400 px-1 font-mono-nums">
          <span>${activeNode.name}: ${activeNode.subtitle}</span>
          <span>Открыто узлов: ${scene.visitedNodeIds.length}</span>
        </div>
      </div>
    `;

    this.bindWorldEvents(scene);
  }

  private bindHouseEvents(selectedCharId: string) {
    this.container.querySelectorAll<HTMLButtonElement>('[data-map-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.viewMode = (btn.dataset.mapView as 'house' | 'world') || 'house';
        this.render(rpStore.scene);
      });
    });

    this.container.querySelector<HTMLInputElement>('#map-auto-roam')?.addEventListener('change', (e) => {
      rpStore.toggleAutonomousRoam((e.target as HTMLInputElement).checked);
    });

    this.container.querySelectorAll<SVGElement>('[data-house-room]').forEach((el) => {
      el.addEventListener('click', () => {
        const roomId = el.dataset.houseRoom as RoomId | undefined;
        if (roomId) rpStore.travelToRoom(roomId);
      });
    });

    this.container.querySelectorAll<HTMLButtonElement>('[data-map-char]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.mapChar;
        if (id) rpStore.selectCharacter(id);
      });
    });

    this.container.querySelectorAll<HTMLButtonElement>('[data-move-char-room]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const roomId = btn.dataset.moveCharRoom as RoomId | undefined;
        if (roomId) rpStore.moveCharacterToRoom(selectedCharId, roomId);
      });
    });
  }

  private bindWorldEvents(scene: RpSceneState) {
    this.container.querySelectorAll<HTMLButtonElement>('[data-map-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.viewMode = (btn.dataset.mapView as 'house' | 'world') || 'world';
        this.render(rpStore.scene);
      });
    });

    this.container.querySelectorAll<HTMLElement>('[data-map-node]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        const nodeId = el.dataset.mapNode;
        if (nodeId) rpStore.travelToNode(nodeId);
      });
    });

    this.container.querySelectorAll<HTMLButtonElement>('[data-map-zoom]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mapZoom;
        if (mode === 'in') this.zoom = Math.min(2.2, this.zoom + 0.2);
        else if (mode === 'out') this.zoom = Math.max(0.75, this.zoom - 0.2);
        else {
          this.zoom = 1;
          this.panX = 0;
          this.panY = 0;
        }
        this.render(scene);
      });
    });

    const svg = this.container.querySelector<SVGSVGElement>('#vector-map-svg');
    if (!svg) return;

    svg.addEventListener('pointerdown', (e) => {
      if ((e.target as Element).closest('[data-map-node]')) return;
      this.dragging = true;
      this.dragStartX = e.clientX - this.panX;
      this.dragStartY = e.clientY - this.panY;
    });

    window.addEventListener(
      'pointermove',
      (e) => {
        if (!this.dragging) return;
        this.panX = Math.max(-160, Math.min(160, e.clientX - this.dragStartX));
        this.panY = Math.max(-120, Math.min(120, e.clientY - this.dragStartY));
        const g = svg.querySelector('g');
        if (g) g.setAttribute('transform', `translate(${this.panX} ${this.panY}) scale(${this.zoom})`);
      },
      { passive: true },
    );

    window.addEventListener('pointerup', () => {
      this.dragging = false;
    });
  }
}
