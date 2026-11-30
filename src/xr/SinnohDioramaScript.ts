import * as THREE from 'three';
import * as xb from 'xrblocks';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HOUSE_ROOMS, isHouseRoom } from '../constants';
import { BiomeId, RoomId, RpSceneState, SpriteStylePalette, TimeOfDay, WeatherType } from '../types';
import {
  createBiomeTileTexture,
  createBuildingFacadeTexture,
  createEmotionBubbleTexture,
  createRoofTileTexture,
  createSpriteTexture,
} from './pixelSprites';

const _targetColor = new THREE.Color();
const _zenithTarget = new THREE.Color();
const _horizonTarget = new THREE.Color();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _rayHitPoint = new THREE.Vector3();

interface CharacterRig {
  id: string;
  palette: SpriteStylePalette;
  spriteScale: number;
  group: THREE.Group;
  spriteMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  hitboxMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  bubbleMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  shadowMesh: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  ringMesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  lastEmotion: string;
  phase: number;
  targetX: number;
  targetZ: number;
  walkCycle: number;
  walkFrame: 0 | 1 | 2;
  isWalking: boolean;
  hopTimer: number;
}

const BIOME_SKY_COLORS: Record<TimeOfDay, { zenith: number; horizon: number; fog: number }> = {
  dawn: { zenith: 0x3b4d7a, horizon: 0xf4a27e, fog: 0x6c6882 },
  day: { zenith: 0x3888d8, horizon: 0xa8dcf8, fog: 0x7cb8e8 },
  dusk: { zenith: 0x2b2854, horizon: 0xe87b65, fog: 0x5c476b },
  night: { zenith: 0x0b152c, horizon: 0x1e355e, fog: 0x132240 },
};

const LIGHT_CONFIGS: Record<
  TimeOfDay,
  { keyColor: number; keyIntensity: number; hemiSky: number; hemiGround: number; hemiIntensity: number }
> = {
  dawn: { keyColor: 0xffc699, keyIntensity: 1.5, hemiSky: 0xa5c8ff, hemiGround: 0x4b5563, hemiIntensity: 0.95 },
  day: { keyColor: 0xfff8eb, keyIntensity: 1.75, hemiSky: 0xcbe4ff, hemiGround: 0x5b6c7d, hemiIntensity: 1.15 },
  dusk: { keyColor: 0xfca568, keyIntensity: 1.45, hemiSky: 0x8fa4e8, hemiGround: 0x374151, hemiIntensity: 0.88 },
  night: { keyColor: 0x9fc4ff, keyIntensity: 0.95, hemiSky: 0x475e80, hemiGround: 0x1a2436, hemiIntensity: 0.72 },
};

export class SinnohDioramaScript extends xb.Script {
  private dioramaRoot = new THREE.Group();
  private propsGroup = new THREE.Group();
  private horizonGroup = new THREE.Group();
  private skyDome!: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private floorMesh!: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
  private keyLight!: THREE.DirectionalLight;
  private hemiLight!: THREE.HemisphereLight;
  private accentPointLight!: THREE.PointLight;
  private fog = new THREE.FogExp2(0x7cb8e8, 0.032);

  private orbitControls: OrbitControls | null = null;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();

  private draggingCharId: string | null = null;
  private pendingDoorRoom: RoomId | null = null;
  private dragStartClientX = 0;
  private dragStartClientY = 0;
  private hasMovedDuringDrag = false;
  private activePointerId: number | null = null;
  private doorMeshes: THREE.Mesh[] = [];

  private presetAnimating = false;
  private presetGoalPos = new THREE.Vector3();
  private presetGoalTarget = new THREE.Vector3(0, 0.45, 0);

  private characterRigs = new Map<string, CharacterRig>();
  private weatherPoints!: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private weatherPositions!: Float32Array;
  private weatherVelocities!: Float32Array;
  private weatherCount = 260;

  private initialized = false;
  private pendingSync: { state: RpSceneState; selectedCharId: string } | null = null;

  private activeBiome: BiomeId | null = null;
  private activeWeather: WeatherType = 'clear';
  private activeTime: TimeOfDay = 'day';
  private selectedCharId = '';

  private xrStatusCard: xb.UICard | null = null;
  private xrTitleText: xb.UIText | null = null;
  private xrSubText: xb.UIText | null = null;

  private currentFloorTex: THREE.CanvasTexture | null = null;
  private dynamicTextures: THREE.Texture[] = [];
  private sharedPlaneGeo = new THREE.PlaneGeometry(0.76, 0.98);
  private sharedHitboxGeo = new THREE.PlaneGeometry(0.92, 1.15);
  private sharedBubbleGeo = new THREE.PlaneGeometry(0.34, 0.34);
  private sharedShadowGeo = new THREE.CircleGeometry(0.25, 24);
  private sharedRingGeo = new THREE.RingGeometry(0.26, 0.32, 24);
  private clockElapsed = 0;

  private boundPointerDown: ((e: PointerEvent) => void) | null = null;
  private boundPointerMove: ((e: PointerEvent) => void) | null = null;
  private boundPointerUp: ((e: PointerEvent) => void) | null = null;

  public onCharacterSelect?: (charId: string) => void;
  public onCharacterTap?: (charId: string) => void;
  public onCharacterMove?: (charId: string, x: number, z: number) => void;
  public onDoorTap?: (roomId: RoomId) => void;

  init() {
    const renderer = xb.core.renderer as THREE.WebGLRenderer | undefined;
    const scene = xb.core.scene;
    const camera = xb.core.camera as THREE.PerspectiveCamera;

    if (renderer && 'toneMapping' in renderer) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.02;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.setClearColor(BIOME_SKY_COLORS.day.horizon, 1);

      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      pmrem.dispose();
    }

    scene.fog = this.fog;
    scene.background = new THREE.Color(BIOME_SKY_COLORS.day.horizon);

    // Classic Pokémon Platinum 2.5D tilted overview camera
    camera.position.set(0, 3.05, 4.35);
    camera.lookAt(0, 0.45, 0);

    if (renderer) {
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.enablePan = true;
      controls.enableZoom = true;
      controls.screenSpacePanning = false;
      controls.minDistance = 2.0;
      controls.maxDistance = 9.2;
      controls.minPolarAngle = 0.24;
      controls.maxPolarAngle = Math.PI * 0.46;
      controls.target.set(0, 0.45, 0);
      controls.addEventListener('start', () => {
        this.presetAnimating = false;
      });
      controls.update();
      this.orbitControls = controls;

      this.attachPointerListeners(renderer.domElement);
    }

    this.hemiLight = new THREE.HemisphereLight(0xcbe4ff, 0x5b6c7d, 1.15);
    this.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff8eb, 1.75);
    this.keyLight.position.set(4.5, 7.5, 4.2);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -6.5;
    this.keyLight.shadow.camera.right = 6.5;
    this.keyLight.shadow.camera.top = 6.5;
    this.keyLight.shadow.camera.bottom = -6.5;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.add(this.keyLight);

    this.accentPointLight = new THREE.PointLight(0xfbbf24, 1.8, 7.5, 1.4);
    this.accentPointLight.position.set(0, 1.4, -1.2);
    this.add(this.accentPointLight);

    // Gradient sky dome so there is NEVER an empty grey/black void
    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(28, 32, 20),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uZenith: { value: new THREE.Color(BIOME_SKY_COLORS.day.zenith) },
          uHorizon: { value: new THREE.Color(BIOME_SKY_COLORS.day.horizon) },
        },
        vertexShader: `
          varying vec3 vWorldPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            vWorldPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }
        `,
        fragmentShader: `
          uniform vec3 uZenith;
          uniform vec3 uHorizon;
          varying vec3 vWorldPos;
          void main() {
            float h = clamp(normalize(vWorldPos).y * 1.45 + 0.08, 0.0, 1.0);
            vec3 col = mix(uHorizon, uZenith, pow(h, 0.72));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    );
    this.add(this.skyDome);

    this.dioramaRoot.position.set(0, 0, 0);
    this.add(this.dioramaRoot);

    // Continuous 24x24m Sinnoh terrain plane (low envMapIntensity prevents white glare)
    const floorGeo = new THREE.PlaneGeometry(24, 24);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.06,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.position.y = 0;
    this.floorMesh.receiveShadow = true;
    this.dioramaRoot.add(this.floorMesh);

    this.buildHorizonMountains();
    this.dioramaRoot.add(this.horizonGroup);
    this.dioramaRoot.add(this.propsGroup);

    this.initWeatherParticles();
    this.initXrSpatialCard();

    this.initialized = true;
    if (this.pendingSync) {
      const next = this.pendingSync;
      this.pendingSync = null;
      this.syncSceneState(next.state, next.selectedCharId);
    } else {
      this.activeBiome = 'house_living';
      this.rebuildBiomeProps('house_living');
    }
  }

  private buildHorizonMountains() {
    // Low-poly Mt. Coronet / Sinnoh horizon silhouettes around perimeter
    const count = 20;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const dist = 10.6 + (i % 2) * 1.2;
      const height = 2.4 + ((i * 7) % 5) * 0.45;
      const radius = 1.6 + ((i * 3) % 3) * 0.4;
      const mountain = new THREE.Mesh(
        new THREE.ConeGeometry(radius, height, 6),
        new THREE.MeshStandardMaterial({
          color: i % 3 === 0 ? 0x3b4c68 : 0x4b5f7e,
          roughness: 0.95,
          metalness: 0,
          envMapIntensity: 0.05,
        }),
      );
      mountain.position.set(Math.cos(angle) * dist, height * 0.44, Math.sin(angle) * dist);
      mountain.rotation.y = angle * 0.5;
      this.horizonGroup.add(mountain);
    }
  }

  private attachPointerListeners(dom: HTMLElement) {
    this.boundPointerDown = (e: PointerEvent) => {
      const camera = xb.core.camera as THREE.PerspectiveCamera | undefined;
      if (!camera) return;
      const rect = dom.getBoundingClientRect();
      this.pointerNdc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      this.raycaster.setFromCamera(this.pointerNdc, camera);
      const visibleHitboxes = Array.from(this.characterRigs.values())
        .filter((r) => r.group.visible)
        .map((r) => r.hitboxMesh);
      const hits = this.raycaster.intersectObjects(visibleHitboxes, false);

      if (hits.length > 0) {
        const charId = hits[0].object.userData.charId as string | undefined;
        if (!charId) return;
        this.draggingCharId = charId;
        this.pendingDoorRoom = null;
        this.dragStartClientX = e.clientX;
        this.dragStartClientY = e.clientY;
        this.hasMovedDuringDrag = false;
        this.activePointerId = e.pointerId;
        if (this.orbitControls) this.orbitControls.enabled = false;
        try {
          dom.setPointerCapture(e.pointerId);
        } catch {
          // ignore synthetic pointer events
        }
        e.stopPropagation();
        return;
      }

      if (this.doorMeshes.length > 0) {
        const doorHits = this.raycaster.intersectObjects(this.doorMeshes, false);
        if (doorHits.length > 0) {
          const toRoom = doorHits[0].object.userData.toRoom as RoomId | undefined;
          if (toRoom) {
            this.pendingDoorRoom = toRoom;
            this.dragStartClientX = e.clientX;
            this.dragStartClientY = e.clientY;
            this.hasMovedDuringDrag = false;
          }
        }
      }
    };

    this.boundPointerMove = (e: PointerEvent) => {
      if (this.pendingDoorRoom) {
        const dx = e.clientX - this.dragStartClientX;
        const dy = e.clientY - this.dragStartClientY;
        if (Math.hypot(dx, dy) > 8) {
          this.pendingDoorRoom = null;
        }
      }
      if (!this.draggingCharId) return;
      const dx = e.clientX - this.dragStartClientX;
      const dy = e.clientY - this.dragStartClientY;
      if (Math.hypot(dx, dy) > 6) {
        this.hasMovedDuringDrag = true;
      }
      if (!this.hasMovedDuringDrag) return;

      const camera = xb.core.camera as THREE.PerspectiveCamera | undefined;
      if (!camera) return;
      const rect = dom.getBoundingClientRect();
      this.pointerNdc.set(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1,
      );
      this.raycaster.setFromCamera(this.pointerNdc, camera);
      if (this.raycaster.ray.intersectPlane(_groundPlane, _rayHitPoint)) {
        const rig = this.characterRigs.get(this.draggingCharId);
        if (rig) {
          rig.targetX = Math.max(-4.3, Math.min(4.3, _rayHitPoint.x));
          rig.targetZ = Math.max(-3.6, Math.min(4.2, _rayHitPoint.z));
          rig.isWalking = true;
        }
      }
    };

    this.boundPointerUp = (e: PointerEvent) => {
      if (this.pendingDoorRoom) {
        const roomToOpen = this.pendingDoorRoom;
        this.pendingDoorRoom = null;
        this.onDoorTap?.(roomToOpen);
      }

      if (!this.draggingCharId) return;
      const charId = this.draggingCharId;
      const rig = this.characterRigs.get(charId);

      if (this.orbitControls) this.orbitControls.enabled = true;
      if (this.activePointerId !== null) {
        try {
          dom.releasePointerCapture(this.activePointerId);
        } catch {
          // ignore
        }
      }

      if (rig) {
        rig.isWalking = false;
        if (rig.walkFrame !== 0) {
          rig.walkFrame = 0;
          this.refreshRigSpriteTexture(rig, rig.lastEmotion as RpSceneState['characters'][0]['emotion'], 0);
        }
      }

      if (!this.hasMovedDuringDrag) {
        if (rig) rig.hopTimer = 0.32;
        this.onCharacterSelect?.(charId);
        this.onCharacterTap?.(charId);
      } else if (rig) {
        this.onCharacterMove?.(charId, rig.targetX, rig.targetZ);
      }

      this.draggingCharId = null;
      this.activePointerId = null;
      this.hasMovedDuringDrag = false;
      void e;
    };

    dom.addEventListener('pointerdown', this.boundPointerDown);
    dom.addEventListener('pointermove', this.boundPointerMove);
    dom.addEventListener('pointerup', this.boundPointerUp);
    dom.addEventListener('pointercancel', this.boundPointerUp);
  }

  private initWeatherParticles() {
    this.weatherPositions = new Float32Array(this.weatherCount * 3);
    this.weatherVelocities = new Float32Array(this.weatherCount);

    for (let i = 0; i < this.weatherCount; i++) {
      this.weatherPositions[i * 3] = (Math.random() - 0.5) * 11.5;
      this.weatherPositions[i * 3 + 1] = Math.random() * 4.5 + 0.1;
      this.weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 10.5;
      this.weatherVelocities[i] = 0.6 + Math.random() * 1.1;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.weatherPositions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xe2e8f0,
      size: 0.065,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });

    this.weatherPoints = new THREE.Points(geo, mat);
    this.weatherPoints.visible = false;
    this.weatherPoints.frustumCulled = false;
    this.dioramaRoot.add(this.weatherPoints);
  }

  private initXrSpatialCard() {
    this.xrTitleText = new xb.UIText({
      text: 'SinnohLens · Джубилайф',
      style: { fontSize: 22, fontWeight: 'bold' },
    });
    this.xrSubText = new xb.UIText({
      text: 'Погода: Ясно · День',
      style: { fontSize: 15, opacity: 0.8 },
    });

    this.xrStatusCard = new xb.UICard({
      size: { width: 0.66, height: 'auto' },
      manipulation: true,
      edge: true,
      style: {
        flexDirection: 'column',
        gap: 8,
        padding: 16,
        backgroundColor: '#141c2f',
        borderRadius: 14,
      },
      children: [this.xrTitleText, this.xrSubText],
    });
    this.xrStatusCard.position.set(0, 1.55, -1.35);
    this.xrStatusCard.visible = false;
    this.add(this.xrStatusCard);
  }

  public onXRSessionStarted() {
    const renderer = xb.core.renderer as THREE.WebGLRenderer | undefined;
    if (renderer) renderer.setClearColor(0x000000, 0);
    if (this.skyDome) this.skyDome.visible = false;
    this.horizonGroup.visible = false;
    this.dioramaRoot.position.set(0, 0.85, -1.8);
    this.dioramaRoot.scale.setScalar(0.24);
    if (this.xrStatusCard) this.xrStatusCard.visible = true;
  }

  public onXRSessionEnded() {
    const renderer = xb.core.renderer as THREE.WebGLRenderer | undefined;
    if (renderer) renderer.setClearColor(BIOME_SKY_COLORS[this.activeTime].horizon, 1);
    if (this.skyDome) this.skyDome.visible = true;
    this.horizonGroup.visible = true;
    this.dioramaRoot.position.set(0, 0, 0);
    this.dioramaRoot.scale.setScalar(1);
    if (this.xrStatusCard) this.xrStatusCard.visible = false;
  }

  public setCameraPreset(yaw: number, zoom: number) {
    const radius = 4.65 * zoom;
    this.presetGoalPos.set(Math.sin(yaw) * radius, 3.05 * zoom, Math.cos(yaw) * radius);
    this.presetGoalTarget.set(0, 0.45, 0);
    this.presetAnimating = true;
  }

  public syncSceneState(state: RpSceneState, selectedCharId: string) {
    if (!this.initialized) {
      this.pendingSync = { state, selectedCharId };
      return;
    }

    this.selectedCharId = selectedCharId;
    this.activeWeather = state.weather;
    this.activeTime = state.timeOfDay;

    if (this.xrTitleText) this.xrTitleText.text = state.locationName;
    if (this.xrSubText) this.xrSubText.text = `${state.biome} · ${state.weather} · ${state.timeOfDay}`;

    if (this.activeBiome !== state.biome) {
      this.activeBiome = state.biome;
      this.rebuildBiomeProps(state.biome);
    }

    this.updateWeatherAppearance(state.weather);
    this.syncCharacters(state);
  }

  private updateWeatherAppearance(weather: WeatherType) {
    if (!this.weatherPoints) return;
    const mat = this.weatherPoints.material;
    if (weather === 'clear') {
      this.weatherPoints.visible = false;
      return;
    }
    this.weatherPoints.visible = true;
    if (weather === 'snow') {
      mat.color.setHex(0xf1f5f9);
      mat.size = 0.075;
      mat.opacity = 0.92;
    } else if (weather === 'rain') {
      mat.color.setHex(0x7dd3fc);
      mat.size = 0.055;
      mat.opacity = 0.82;
    } else if (weather === 'fog') {
      mat.color.setHex(0xcbd5e1);
      mat.size = 0.16;
      mat.opacity = 0.25;
    } else {
      mat.color.setHex(0xfbbf24);
      mat.size = 0.075;
      mat.opacity = 0.92;
    }
  }

  private clearPropsGroup() {
    this.doorMeshes = [];
    this.dynamicTextures.forEach((t) => t.dispose());
    this.dynamicTextures = [];

    while (this.propsGroup.children.length > 0) {
      const child = this.propsGroup.children[0];
      this.propsGroup.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry?.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else {
            mesh.material?.dispose();
          }
        }
      });
    }
  }

  private createDoorPortal(toRoom: RoomId, label: string, x: number, z: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    // Glowing Gen-4 DS warp mat pad
    const matPad = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.04, 0.56),
      new THREE.MeshStandardMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.75,
        roughness: 0.3,
      }),
    );
    matPad.position.y = 0.025;
    matPad.userData.toRoom = toRoom;
    g.add(matPad);

    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.96, 0.02, 0.68),
      new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.5 }),
    );
    frame.position.y = 0.012;
    g.add(frame);

    // Floating crisp canvas label plaque
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 64;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.fillRect(4, 4, 248, 56);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 56);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = 'bold 24px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`→ ${label}`, 128, 33);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.dynamicTextures.push(tex);

    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.05, 0.27),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }),
    );
    sign.position.set(0, 0.42, 0);
    sign.userData.toRoom = toRoom;
    g.add(sign);

    this.doorMeshes.push(matPad, sign);
    return g;
  }

  private addHouseDoorPortals(roomId: RoomId) {
    const room = HOUSE_ROOMS.find((r) => r.id === roomId);
    if (!room) return;
    for (const anchor of room.doorAnchors) {
      this.propsGroup.add(this.createDoorPortal(anchor.toRoom, anchor.label, anchor.x, anchor.z));
    }
  }

  private createPlatinumBuilding(opts: {
    x: number;
    z: number;
    width: number;
    depth: number;
    height: number;
    wallColor: string;
    trimColor: string;
    accentColor: string;
    roofColor: string;
    roofHighlight: string;
  }): THREE.Group {
    const g = new THREE.Group();
    g.position.set(opts.x, 0, opts.z);

    const facadeTex = createBuildingFacadeTexture(opts.wallColor, opts.trimColor, opts.accentColor);
    const roofTex = createRoofTileTexture(opts.roofColor, opts.roofHighlight);
    this.dynamicTextures.push(facadeTex, roofTex);

    const sideMat = new THREE.MeshStandardMaterial({
      color: opts.wallColor,
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 0.1,
    });
    const frontMat = new THREE.MeshStandardMaterial({
      map: facadeTex,
      roughness: 0.72,
      metalness: 0.04,
      envMapIntensity: 0.12,
    });
    const wallBox = new THREE.Mesh(
      new THREE.BoxGeometry(opts.width, opts.height, opts.depth),
      [sideMat, sideMat, sideMat, sideMat, frontMat, sideMat],
    );
    wallBox.position.y = opts.height / 2;
    wallBox.castShadow = true;
    wallBox.receiveShadow = true;
    g.add(wallBox);

    // Pitched Gen-4 style overhang roof
    const roofMat = new THREE.MeshStandardMaterial({
      map: roofTex,
      roughness: 0.65,
      metalness: 0.08,
      envMapIntensity: 0.15,
    });
    const roofBase = new THREE.Mesh(
      new THREE.BoxGeometry(opts.width + 0.24, 0.16, opts.depth + 0.24),
      roofMat,
    );
    roofBase.position.y = opts.height + 0.08;
    roofBase.castShadow = true;
    g.add(roofBase);

    const roofTop = new THREE.Mesh(
      new THREE.BoxGeometry(opts.width - 0.16, 0.22, opts.depth - 0.16),
      roofMat,
    );
    roofTop.position.y = opts.height + 0.24;
    roofTop.castShadow = true;
    g.add(roofTop);

    // Stone welcome mat
    const mat = new THREE.Mesh(
      new THREE.BoxGeometry(0.68, 0.03, 0.36),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, envMapIntensity: 0.05 }),
    );
    mat.position.set(0, 0.015, opts.depth / 2 + 0.18);
    g.add(mat);

    return g;
  }

  private createPineTree(x: number, z: number, snowCap: boolean, scale = 1): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(scale);

    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.13, 0.38, 8),
      new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.92, envMapIntensity: 0.05 }),
    );
    trunk.position.y = 0.19;
    trunk.castShadow = true;
    g.add(trunk);

    const leafColor = snowCap ? 0x1e4d45 : 0x1f7245;
    const tierRadii = [0.46, 0.35, 0.23];
    const tierY = [0.52, 0.82, 1.08];
    tierRadii.forEach((r, idx) => {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(r, 0.44, 8),
        new THREE.MeshStandardMaterial({ color: leafColor, roughness: 0.82, envMapIntensity: 0.08 }),
      );
      cone.position.y = tierY[idx];
      cone.castShadow = true;
      g.add(cone);

      if (snowCap) {
        const cap = new THREE.Mesh(
          new THREE.ConeGeometry(r * 0.74, 0.17, 8),
          new THREE.MeshStandardMaterial({ color: 0xcbe2f6, roughness: 0.72, envMapIntensity: 0.08 }),
        );
        cap.position.y = tierY[idx] + 0.15;
        g.add(cap);
      }
    });

    return g;
  }

  private createLanternPost(x: number, z: number, glowColor: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, 0, z);

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.11, 0.12, 8),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.5 }),
    );
    base.position.y = 0.06;
    g.add(base);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.045, 0.88, 8),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.65 }),
    );
    pole.position.y = 0.5;
    pole.castShadow = true;
    g.add(pole);

    const lamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.15, 0.18, 0.15),
      new THREE.MeshStandardMaterial({
        color: glowColor,
        emissive: glowColor,
        emissiveIntensity: 1.4,
        roughness: 0.25,
      }),
    );
    lamp.position.y = 0.96;
    g.add(lamp);

    const cap = new THREE.Mesh(
      new THREE.ConeGeometry(0.14, 0.1, 4),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.6 }),
    );
    cap.rotation.y = Math.PI / 4;
    cap.position.y = 1.09;
    g.add(cap);

    return g;
  }

  private createFlowerPatch(x: number, z: number, color: number): THREE.Group {
    const g = new THREE.Group();
    g.position.set(x, 0.02, z);
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.04, 0.4),
      new THREE.MeshStandardMaterial({ color: 0x2f7d41, roughness: 0.9, envMapIntensity: 0.05 }),
    );
    g.add(pad);
    for (let i = -1; i <= 1; i++) {
      const flower = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 0.08, 0.1),
        new THREE.MeshStandardMaterial({ color, roughness: 0.6 }),
      );
      flower.position.set(i * 0.18, 0.05, (i % 2) * 0.08);
      g.add(flower);
    }
    return g;
  }

  private rebuildBiomeProps(biome: BiomeId) {
    this.clearPropsGroup();

    const renderer = xb.core.renderer as THREE.WebGLRenderer | undefined;
    const maxAniso = renderer?.capabilities?.getMaxAnisotropy?.() ?? 4;
    this.currentFloorTex?.dispose();
    this.currentFloorTex = createBiomeTileTexture(biome, maxAniso);
    this.floorMesh.material.map = this.currentFloorTex;
    this.floorMesh.material.needsUpdate = true;

    if (biome === 'house_yard') {
      // Cottage exterior + porch + garden fence + bench
      this.propsGroup.add(
        this.createPlatinumBuilding({
          x: 0,
          z: -2.4,
          width: 3.6,
          depth: 1.6,
          height: 1.5,
          wallColor: '#f1f5f9',
          trimColor: '#ea580c',
          accentColor: '#f59e0b',
          roofColor: '#b91c1c',
          roofHighlight: '#ef4444',
        }),
      );
      // White wooden garden fence
      [-2.6, -1.6, 1.6, 2.6].forEach((fx) => {
        const fence = new THREE.Mesh(
          new THREE.BoxGeometry(0.85, 0.36, 0.08),
          new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 }),
        );
        fence.position.set(fx, 0.18, 2.35);
        fence.castShadow = true;
        this.propsGroup.add(fence);
      });
      // Garden bench
      const bench = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.24, 0.42),
        new THREE.MeshStandardMaterial({ color: 0x925532, roughness: 0.7 }),
      );
      bench.position.set(-2.2, 0.12, -0.4);
      bench.castShadow = true;
      this.propsGroup.add(bench);
      this.propsGroup.add(this.createPineTree(-3.4, -1.9, false, 1.15));
      this.propsGroup.add(this.createPineTree(3.4, -1.8, false, 1.2));
      this.propsGroup.add(this.createFlowerPatch(-1.8, 1.3, 0xf43f5e));
      this.propsGroup.add(this.createFlowerPatch(1.9, 1.3, 0xfacc15));
      this.propsGroup.add(this.createLanternPost(-1.3, -1.35, 0xfde047));
      this.propsGroup.add(this.createLanternPost(1.3, -1.35, 0xfde047));
      this.addHouseDoorPortals('house_yard');
      this.accentPointLight.color.setHex(0xfef08a);
      this.accentPointLight.intensity = 1.6;
    } else if (biome === 'house_living') {
      // Living room back walls + cozy hearth + crimson area rug + sofa + bookshelf
      const backWall = new THREE.Mesh(
        new THREE.BoxGeometry(7.0, 1.9, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x4b3832, roughness: 0.85, envMapIntensity: 0.06 }),
      );
      backWall.position.set(0, 0.95, -2.5);
      this.propsGroup.add(backWall);

      const rug = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.02, 2.1),
        new THREE.MeshStandardMaterial({ color: 0x9f1239, roughness: 0.9, envMapIntensity: 0.04 }),
      );
      rug.position.set(0, 0.015, 0.15);
      rug.receiveShadow = true;
      this.propsGroup.add(rug);

      const hearth = new THREE.Mesh(
        new THREE.BoxGeometry(1.35, 1.4, 0.55),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88 }),
      );
      hearth.position.set(-1.95, 0.7, -2.15);
      this.propsGroup.add(hearth);

      const fire = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.45, 0.15),
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 1.8 }),
      );
      fire.position.set(-1.95, 0.32, -1.88);
      this.propsGroup.add(fire);

      // Sofa + coffee table
      const sofa = new THREE.Mesh(
        new THREE.BoxGeometry(1.9, 0.46, 0.7),
        new THREE.MeshStandardMaterial({ color: 0xbe123c, roughness: 0.75 }),
      );
      sofa.position.set(1.5, 0.23, -1.75);
      sofa.castShadow = true;
      this.propsGroup.add(sofa);

      const table = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 0.28, 0.65),
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.6 }),
      );
      table.position.set(1.5, 0.14, -0.8);
      table.castShadow = true;
      this.propsGroup.add(table);

      this.addHouseDoorPortals('house_living');
      this.accentPointLight.color.setHex(0xfbbf24);
      this.accentPointLight.intensity = 2.2;
    } else if (biome === 'house_kitchen') {
      const backWall = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 1.85, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 }),
      );
      backWall.position.set(0, 0.92, -2.4);
      this.propsGroup.add(backWall);

      // Counter + stove
      const counter = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.65, 0.72),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.55 }),
      );
      counter.position.set(-0.6, 0.325, -1.9);
      counter.castShadow = true;
      this.propsGroup.add(counter);

      const stoveTop = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.06, 0.65),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.3 }),
      );
      stoveTop.position.set(-1.35, 0.68, -1.9);
      this.propsGroup.add(stoveTop);

      // Dining table
      const dining = new THREE.Mesh(
        new THREE.BoxGeometry(1.65, 0.52, 1.05),
        new THREE.MeshStandardMaterial({ color: 0x925532, roughness: 0.6 }),
      );
      dining.position.set(0.3, 0.26, 0.25);
      dining.castShadow = true;
      this.propsGroup.add(dining);

      this.addHouseDoorPortals('house_kitchen');
      this.accentPointLight.color.setHex(0xfef08a);
      this.accentPointLight.intensity = 2.0;
    } else if (biome === 'house_bedroom') {
      const backWall = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 1.85, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x312e81, roughness: 0.88 }),
      );
      backWall.position.set(0, 0.92, -2.4);
      this.propsGroup.add(backWall);

      const rug = new THREE.Mesh(
        new THREE.BoxGeometry(3.4, 0.02, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x6d28d9, roughness: 0.92 }),
      );
      rug.position.set(0, 0.015, 0.1);
      this.propsGroup.add(rug);

      // Bed frame + pillows + blanket
      const bedBase = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, 0.34, 2.1),
        new THREE.MeshStandardMaterial({ color: 0x5c341e, roughness: 0.72 }),
      );
      bedBase.position.set(-1.1, 0.17, -1.15);
      bedBase.castShadow = true;
      this.propsGroup.add(bedBase);

      const blanket = new THREE.Mesh(
        new THREE.BoxGeometry(1.62, 0.14, 1.45),
        new THREE.MeshStandardMaterial({ color: 0xa78bfa, roughness: 0.85 }),
      );
      blanket.position.set(-1.1, 0.38, -0.88);
      this.propsGroup.add(blanket);

      const pillow = new THREE.Mesh(
        new THREE.BoxGeometry(1.2, 0.12, 0.42),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 }),
      );
      pillow.position.set(-1.1, 0.41, -1.85);
      this.propsGroup.add(pillow);

      // Nightstand lamp
      const nightstand = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.44, 0.55),
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 }),
      );
      nightstand.position.set(0.35, 0.22, -1.85);
      this.propsGroup.add(nightstand);
      this.propsGroup.add(this.createLanternPost(0.35, -1.85, 0xf472b6));

      this.addHouseDoorPortals('house_bedroom');
      this.accentPointLight.color.setHex(0xf472b6);
      this.accentPointLight.intensity = 1.9;
    } else if (biome === 'house_medbay') {
      const backWall = new THREE.Mesh(
        new THREE.BoxGeometry(6.4, 1.85, 0.2),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 }),
      );
      backWall.position.set(0, 0.92, -2.4);
      this.propsGroup.add(backWall);

      // Examination cot
      const cot = new THREE.Mesh(
        new THREE.BoxGeometry(1.85, 0.46, 0.92),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 }),
      );
      cot.position.set(0.95, 0.23, -1.25);
      cot.castShadow = true;
      this.propsGroup.add(cot);

      const sheet = new THREE.Mesh(
        new THREE.BoxGeometry(1.72, 0.08, 0.84),
        new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.65 }),
      );
      sheet.position.set(0.95, 0.49, -1.25);
      this.propsGroup.add(sheet);

      // Medical cabinet + glowing cross panel
      const cabinet = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, 1.25, 0.55),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 }),
      );
      cabinet.position.set(-1.3, 0.625, -1.95);
      cabinet.castShadow = true;
      this.propsGroup.add(cabinet);

      const crossH = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.14, 0.05),
        new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 1.2 }),
      );
      crossH.position.set(-1.3, 0.92, -1.65);
      this.propsGroup.add(crossH);

      const crossV = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.42, 0.05),
        new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x10b981, emissiveIntensity: 1.2 }),
      );
      crossV.position.set(-1.3, 0.92, -1.65);
      this.propsGroup.add(crossV);

      this.addHouseDoorPortals('house_medbay');
      this.accentPointLight.color.setHex(0x34d399);
      this.accentPointLight.intensity = 2.1;
    } else if (biome === 'town_square') {
      // Jubilife City 2.5D Plaza: Red-roofed Center + Blue-roofed Guildhall + Fountain + Hedges + Lamps
      this.propsGroup.add(
        this.createPlatinumBuilding({
          x: -2.05,
          z: -2.15,
          width: 2.1,
          depth: 1.55,
          height: 1.35,
          wallColor: '#eef2f7',
          trimColor: '#e11d48',
          accentColor: '#fb7185',
          roofColor: '#dc2626',
          roofHighlight: '#f87171',
        }),
      );
      this.propsGroup.add(
        this.createPlatinumBuilding({
          x: 2.05,
          z: -2.1,
          width: 1.95,
          depth: 1.5,
          height: 1.28,
          wallColor: '#e2e8f0',
          trimColor: '#2563eb',
          accentColor: '#38bdf8',
          roofColor: '#1d4ed8',
          roofHighlight: '#60a5fa',
        }),
      );

      // Central octagonal stone fountain
      const fountain = new THREE.Group();
      fountain.position.set(0, 0, -1.7);
      const basin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.74, 0.24, 8),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.8, envMapIntensity: 0.08 }),
      );
      basin.position.y = 0.12;
      basin.castShadow = true;
      basin.receiveShadow = true;
      fountain.add(basin);

      const water = new THREE.Mesh(
        new THREE.CylinderGeometry(0.56, 0.56, 0.06, 8),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.15, metalness: 0.4 }),
      );
      water.position.y = 0.23;
      fountain.add(water);

      const spout = new THREE.Mesh(
        new THREE.CylinderGeometry(0.12, 0.16, 0.45, 8),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.65 }),
      );
      spout.position.y = 0.42;
      fountain.add(spout);
      this.propsGroup.add(fountain);

      // Town hedges & flowers & lanterns
      [-3.3, 3.3].forEach((hx) => {
        const hedge = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, 0.42, 0.52),
          new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.88, envMapIntensity: 0.05 }),
        );
        hedge.position.set(hx, 0.21, 0.8);
        hedge.castShadow = true;
        this.propsGroup.add(hedge);
      });
      this.propsGroup.add(this.createFlowerPatch(-2.2, 1.55, 0xf43f5e));
      this.propsGroup.add(this.createFlowerPatch(2.2, 1.55, 0xfacc15));
      this.propsGroup.add(this.createLanternPost(-1.05, -0.95, 0xfde047));
      this.propsGroup.add(this.createLanternPost(1.05, -0.95, 0xfde047));
      this.propsGroup.add(this.createPineTree(-3.8, -2.5, false, 1.15));
      this.propsGroup.add(this.createPineTree(3.8, -2.5, false, 1.15));
      this.accentPointLight.color.setHex(0xfde047);
      this.accentPointLight.intensity = 1.6;
    } else if (biome === 'tavern') {
      // Cozy Gen-4 Hearthome Tavern interior diorama
      const backWall = new THREE.Mesh(
        new THREE.BoxGeometry(7.2, 1.85, 0.22),
        new THREE.MeshStandardMaterial({ color: 0x472917, roughness: 0.88, envMapIntensity: 0.05 }),
      );
      backWall.position.set(0, 0.92, -2.35);
      backWall.receiveShadow = true;
      this.propsGroup.add(backWall);

      // Stone fireplace
      const hearth = new THREE.Mesh(
        new THREE.BoxGeometry(1.3, 1.45, 0.65),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9, envMapIntensity: 0.05 }),
      );
      hearth.position.set(-2.05, 0.72, -1.95);
      hearth.castShadow = true;
      this.propsGroup.add(hearth);

      const fireGlow = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.48, 0.2),
        new THREE.MeshStandardMaterial({
          color: 0xf97316,
          emissive: 0xf97316,
          emissiveIntensity: 1.8,
        }),
      );
      fireGlow.position.set(-2.05, 0.34, -1.64);
      this.propsGroup.add(fireGlow);

      // Bar counter
      const barBase = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.55, 0.6),
        new THREE.MeshStandardMaterial({ color: 0x5c341e, roughness: 0.78 }),
      );
      barBase.position.set(0.6, 0.275, -1.55);
      barBase.castShadow = true;
      this.propsGroup.add(barBase);

      const barTop = new THREE.Mesh(
        new THREE.BoxGeometry(2.96, 0.08, 0.72),
        new THREE.MeshStandardMaterial({ color: 0x925532, roughness: 0.5 }),
      );
      barTop.position.set(0.6, 0.58, -1.55);
      this.propsGroup.add(barTop);

      // Round guest table
      const tableTop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, 0.07, 14),
        new THREE.MeshStandardMaterial({ color: 0x854d2b, roughness: 0.6 }),
      );
      tableTop.position.set(-2.2, 0.48, 0.45);
      tableTop.castShadow = true;
      this.propsGroup.add(tableTop);
      const tableLeg = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.14, 0.45, 10),
        new THREE.MeshStandardMaterial({ color: 0x472512, roughness: 0.8 }),
      );
      tableLeg.position.set(-2.2, 0.225, 0.45);
      this.propsGroup.add(tableLeg);

      this.propsGroup.add(this.createLanternPost(-1.1, -1.45, 0xf59e0b));
      this.propsGroup.add(this.createLanternPost(2.35, -1.45, 0xf59e0b));
      this.accentPointLight.color.setHex(0xf59e0b);
      this.accentPointLight.intensity = 2.6;
    } else if (biome === 'snow_peak') {
      // Mt. Coronet Ridge: snow pines, dark slate rocks, glowing ice spire (no harsh white blowouts)
      this.propsGroup.add(this.createPineTree(-2.5, -1.65, true, 1.2));
      this.propsGroup.add(this.createPineTree(2.55, -1.8, true, 1.25));
      this.propsGroup.add(this.createPineTree(-3.2, 1.1, true, 1.0));
      this.propsGroup.add(this.createPineTree(3.2, 0.9, true, 1.05));

      const cliff = new THREE.Mesh(
        new THREE.BoxGeometry(2.8, 0.85, 1.3),
        new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.92, envMapIntensity: 0.06 }),
      );
      cliff.position.set(-0.2, 0.42, -2.25);
      cliff.castShadow = true;
      this.propsGroup.add(cliff);

      const crystalGroup = new THREE.Group();
      crystalGroup.position.set(0.25, 0, -1.3);
      for (let i = 0; i < 3; i++) {
        const shard = new THREE.Mesh(
          new THREE.ConeGeometry(0.2 - i * 0.03, 0.85 - i * 0.16, 6),
          new THREE.MeshStandardMaterial({
            color: 0x7dd3fc,
            emissive: 0x0284c7,
            emissiveIntensity: 0.42,
            roughness: 0.2,
            metalness: 0.25,
          }),
        );
        shard.position.set((i - 1) * 0.2, 0.38, 0);
        shard.rotation.z = (i - 1) * 0.24;
        shard.castShadow = true;
        crystalGroup.add(shard);
      }
      this.propsGroup.add(crystalGroup);
      this.propsGroup.add(this.createLanternPost(-1.35, -1.1, 0x38bdf8));
      this.accentPointLight.color.setHex(0x38bdf8);
      this.accentPointLight.intensity = 1.9;
    } else if (biome === 'harbor') {
      // Canalave Harbor: deep blue water canal, wooden dock, moored ship, lighthouse
      const water = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 3.2),
        new THREE.MeshStandardMaterial({ color: 0x0369a1, roughness: 0.18, metalness: 0.55 }),
      );
      water.rotation.x = -Math.PI / 2;
      water.position.set(0, 0.025, -2.35);
      this.propsGroup.add(water);

      // Boat hull moored beside pier
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 0.42, 0.82),
        new THREE.MeshStandardMaterial({ color: 0x7c3f1d, roughness: 0.8 }),
      );
      hull.position.set(0.35, 0.22, -1.75);
      hull.castShadow = true;
      this.propsGroup.add(hull);

      const mast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.06, 1.65, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c341e, roughness: 0.85 }),
      );
      mast.position.set(0.35, 1.05, -1.75);
      this.propsGroup.add(mast);

      const sail = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.85, 0.05),
        new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.85, envMapIntensity: 0.05 }),
      );
      sail.position.set(0.35, 1.25, -1.72);
      this.propsGroup.add(sail);

      [-2.1, -0.6, 1.1, 2.5].forEach((bx) => {
        const bollard = new THREE.Mesh(
          new THREE.CylinderGeometry(0.09, 0.11, 0.36, 10),
          new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.5 }),
        );
        bollard.position.set(bx, 0.18, -0.78);
        bollard.castShadow = true;
        this.propsGroup.add(bollard);
      });

      this.propsGroup.add(this.createLanternPost(-2.4, -0.75, 0x38bdf8));
      this.propsGroup.add(this.createLanternPost(2.4, -0.75, 0xfbbf24));
      this.accentPointLight.color.setHex(0x38bdf8);
      this.accentPointLight.intensity = 2.1;
    } else if (biome === 'ruins') {
      // Spear Pillar marble columns + floating gold portal
      const pillarPositions = [
        [-2.0, -1.5, 1.75],
        [2.0, -1.5, 1.45],
        [-2.4, 0.6, 1.1],
        [2.4, 0.6, 1.5],
        [-1.1, -2.5, 2.1],
        [1.1, -2.5, 2.1],
      ];
      pillarPositions.forEach(([px, pz, h]) => {
        const pillar = new THREE.Group();
        pillar.position.set(px, 0, pz);
        const plinth = new THREE.Mesh(
          new THREE.BoxGeometry(0.42, 0.18, 0.42),
          new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.78 }),
        );
        plinth.position.y = 0.09;
        pillar.add(plinth);
        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.15, 0.17, h, 10),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.72 }),
        );
        shaft.position.y = 0.18 + h / 2;
        shaft.castShadow = true;
        pillar.add(shaft);
        this.propsGroup.add(pillar);
      });

      const portalRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.55, 0.055, 10, 28),
        new THREE.MeshStandardMaterial({
          color: 0xfbbf24,
          emissive: 0xf59e0b,
          emissiveIntensity: 1.4,
          roughness: 0.25,
          metalness: 0.8,
        }),
      );
      portalRing.position.set(0, 0.9, -1.55);
      this.propsGroup.add(portalRing);
      this.accentPointLight.color.setHex(0xa855f7);
      this.accentPointLight.intensity = 2.8;
    } else {
      // forest_route (Twinleaf / Route 201): Cottage + Pond + Pines + Flowers
      this.propsGroup.add(
        this.createPlatinumBuilding({
          x: -2.2,
          z: -2.15,
          width: 1.9,
          depth: 1.4,
          height: 1.2,
          wallColor: '#f1f5f9',
          trimColor: '#ea580c',
          accentColor: '#f59e0b',
          roofColor: '#b91c1c',
          roofHighlight: '#ef4444',
        }),
      );

      const pond = new THREE.Mesh(
        new THREE.CircleGeometry(0.95, 18),
        new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.18, metalness: 0.45 }),
      );
      pond.rotation.x = -Math.PI / 2;
      pond.position.set(2.05, 0.02, -1.55);
      this.propsGroup.add(pond);

      this.propsGroup.add(this.createPineTree(0.2, -2.35, false, 1.15));
      this.propsGroup.add(this.createPineTree(3.2, -2.0, false, 1.2));
      this.propsGroup.add(this.createPineTree(-3.4, 0.9, false, 1.05));
      this.propsGroup.add(this.createFlowerPatch(-1.2, 1.45, 0xf43f5e));
      this.propsGroup.add(this.createFlowerPatch(1.5, 1.35, 0xfacc15));
      this.propsGroup.add(this.createLanternPost(-0.85, -1.25, 0xfde047));
      this.propsGroup.add(this.createLanternPost(0.85, -1.25, 0xfde047));
      this.accentPointLight.color.setHex(0x34d399);
      this.accentPointLight.intensity = 1.4;
    }
  }

  private refreshRigSpriteTexture(
    rig: CharacterRig,
    emotion: RpSceneState['characters'][0]['emotion'],
    frame: 0 | 1 | 2,
  ) {
    const nextSprite = createSpriteTexture(rig.palette, emotion, frame);
    rig.spriteMesh.material.map?.dispose();
    rig.spriteMesh.material.map = nextSprite;
    rig.spriteMesh.material.needsUpdate = true;
  }

  private syncCharacters(state: RpSceneState) {
    for (const char of state.characters) {
      let rig = this.characterRigs.get(char.id);
      if (!rig) {
        const group = new THREE.Group();
        group.position.set(char.slotX, 0, char.slotZ);

        const spriteTex = createSpriteTexture(char.palette, char.emotion, 0);
        const spriteMat = new THREE.MeshBasicMaterial({
          map: spriteTex,
          transparent: true,
          alphaTest: 0.15,
          side: THREE.DoubleSide,
        });
        const sc = char.spriteScale ?? 1.0;
        const isDragon = char.palette.species === 'dragon' || char.bodyType === 'dragon';
        const widthFactor = isDragon ? 1.25 : 1.0;

        const spriteMesh = new THREE.Mesh(this.sharedPlaneGeo, spriteMat);
        spriteMesh.scale.set(sc * widthFactor, sc, 1);
        spriteMesh.position.y = 0.49 * sc;
        group.add(spriteMesh);

        const hitboxMat = new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        const hitboxMesh = new THREE.Mesh(this.sharedHitboxGeo, hitboxMat);
        hitboxMesh.scale.set(sc * widthFactor, sc, 1);
        hitboxMesh.position.y = 0.54 * sc;
        hitboxMesh.userData.charId = char.id;
        group.add(hitboxMesh);

        const bubbleTex = createEmotionBubbleTexture(char.emotion);
        const bubbleMat = new THREE.MeshBasicMaterial({
          map: bubbleTex,
          transparent: true,
          depthWrite: false,
        });
        const bubbleMesh = new THREE.Mesh(this.sharedBubbleGeo, bubbleMat);
        bubbleMesh.position.set(0.28 * sc, 1.05 * sc, 0.06);
        bubbleMesh.visible = char.emotion !== 'neutral';
        group.add(bubbleMesh);

        const shadowMat = new THREE.MeshBasicMaterial({
          color: 0x020617,
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
        });
        const shadowMesh = new THREE.Mesh(this.sharedShadowGeo, shadowMat);
        shadowMesh.rotation.x = -Math.PI / 2;
        shadowMesh.scale.setScalar(sc * (isDragon ? 1.2 : 1.0));
        shadowMesh.position.y = 0.025;
        group.add(shadowMesh);

        const ringMat = new THREE.MeshBasicMaterial({
          color: 0x06b6d4,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const ringMesh = new THREE.Mesh(this.sharedRingGeo, ringMat);
        ringMesh.rotation.x = -Math.PI / 2;
        ringMesh.scale.setScalar(sc * (isDragon ? 1.2 : 1.0));
        ringMesh.position.y = 0.03;
        group.add(ringMesh);

        this.dioramaRoot.add(group);
        rig = {
          id: char.id,
          palette: char.palette,
          spriteScale: sc,
          group,
          spriteMesh,
          hitboxMesh,
          bubbleMesh,
          shadowMesh,
          ringMesh,
          lastEmotion: char.emotion,
          phase: Math.random() * Math.PI * 2,
          targetX: char.slotX,
          targetZ: char.slotZ,
          walkCycle: 0,
          walkFrame: 0,
          isWalking: false,
          hopTimer: 0,
        };
        this.characterRigs.set(char.id, rig);
      }

      const nextScale = char.spriteScale ?? 1.0;
      const isDragon = char.palette.species === 'dragon' || char.bodyType === 'dragon';
      const widthFactor = isDragon ? 1.25 : 1.0;
      if (rig.spriteScale !== nextScale) {
        rig.spriteScale = nextScale;
        rig.spriteMesh.scale.set(nextScale * widthFactor, nextScale, 1);
        rig.hitboxMesh.scale.set(nextScale * widthFactor, nextScale, 1);
        rig.shadowMesh.scale.setScalar(nextScale * (isDragon ? 1.2 : 1.0));
        rig.ringMesh.scale.setScalar(nextScale * (isDragon ? 1.2 : 1.0));
        rig.bubbleMesh.position.x = 0.28 * nextScale;
        this.refreshRigSpriteTexture(rig, char.emotion, rig.walkFrame);
      }

      if (this.draggingCharId !== char.id) {
        rig.targetX = char.slotX;
        rig.targetZ = char.slotZ;
      }

      const visibleInLocation = isHouseRoom(state.locationId)
        ? char.roomId === state.locationId
        : true;
      rig.group.visible = visibleInLocation;

      if (rig.lastEmotion !== char.emotion) {
        rig.lastEmotion = char.emotion;
        this.refreshRigSpriteTexture(rig, char.emotion, rig.walkFrame);

        const nextBubble = createEmotionBubbleTexture(char.emotion);
        rig.bubbleMesh.material.map?.dispose();
        rig.bubbleMesh.material.map = nextBubble;
        rig.bubbleMesh.material.needsUpdate = true;
        rig.bubbleMesh.visible = char.emotion !== 'neutral';
      }

      const isSelected = char.id === this.selectedCharId;
      rig.ringMesh.visible = visibleInLocation && isSelected;
      rig.shadowMesh.material.opacity = isSelected ? 0.5 : 0.34;
    }
  }

  update() {
    const dt = Math.min(xb.getDeltaTime() || 0.016, 0.05);
    this.clockElapsed += dt;

    const scene = xb.core.scene;
    const camera = xb.core.camera as THREE.PerspectiveCamera;
    const renderer = xb.core.renderer as THREE.WebGLRenderer | undefined;
    const isPresenting = Boolean(renderer?.xr?.isPresenting);

    // Smooth atmospheric lighting & sky shader colors
    const skyPreset = BIOME_SKY_COLORS[this.activeTime];
    const lightPreset = LIGHT_CONFIGS[this.activeTime];

    _zenithTarget.setHex(skyPreset.zenith);
    _horizonTarget.setHex(skyPreset.horizon);
    if (this.skyDome) {
      this.skyDome.material.uniforms.uZenith.value.lerp(_zenithTarget, Math.min(1, dt * 3));
      this.skyDome.material.uniforms.uHorizon.value.lerp(_horizonTarget, Math.min(1, dt * 3));
    }

    _targetColor.setHex(skyPreset.fog);
    if (scene.background instanceof THREE.Color) {
      scene.background.lerp(_targetColor, Math.min(1, dt * 3));
    }
    if (!isPresenting && renderer) {
      renderer.setClearColor(_horizonTarget, 1);
    }

    this.fog.color.copy(_horizonTarget);
    const targetFog = this.activeWeather === 'fog' ? 0.095 : 0.028;
    this.fog.density = THREE.MathUtils.damp(this.fog.density, targetFog, 3.5, dt);

    _targetColor.setHex(lightPreset.keyColor);
    this.keyLight.color.lerp(_targetColor, Math.min(1, dt * 3));
    this.keyLight.intensity = THREE.MathUtils.damp(this.keyLight.intensity, lightPreset.keyIntensity, 3, dt);

    _targetColor.setHex(lightPreset.hemiSky);
    this.hemiLight.color.lerp(_targetColor, Math.min(1, dt * 3));
    this.hemiLight.intensity = THREE.MathUtils.damp(this.hemiLight.intensity, lightPreset.hemiIntensity, 3, dt);

    // Camera OrbitControls + optional one-shot preset glide
    if (!isPresenting && this.orbitControls && camera) {
      if (this.presetAnimating) {
        camera.position.lerp(this.presetGoalPos, Math.min(1, dt * 6));
        this.orbitControls.target.lerp(this.presetGoalTarget, Math.min(1, dt * 6));
        if (camera.position.distanceTo(this.presetGoalPos) < 0.03) {
          this.presetAnimating = false;
        }
      }
      this.orbitControls.update();
    }

    // Billboard character sprites + smooth dragged movement + walk frames + tap hop
    for (const rig of this.characterRigs.values()) {
      rig.group.position.x = THREE.MathUtils.damp(rig.group.position.x, rig.targetX, 14, dt);
      rig.group.position.z = THREE.MathUtils.damp(rig.group.position.z, rig.targetZ, 14, dt);

      const distRemaining = Math.hypot(rig.targetX - rig.group.position.x, rig.targetZ - rig.group.position.z);
      if (rig.isWalking || distRemaining > 0.03) {
        rig.walkCycle += dt * 9;
        const nextFrame: 0 | 1 | 2 = Math.floor(rig.walkCycle) % 2 === 0 ? 1 : 2;
        if (rig.walkFrame !== nextFrame) {
          rig.walkFrame = nextFrame;
          this.refreshRigSpriteTexture(rig, rig.lastEmotion as RpSceneState['characters'][0]['emotion'], nextFrame);
        }
      } else if (rig.walkFrame !== 0) {
        rig.walkFrame = 0;
        this.refreshRigSpriteTexture(rig, rig.lastEmotion as RpSceneState['characters'][0]['emotion'], 0);
      }

      let hopOffset = 0;
      if (rig.hopTimer > 0) {
        rig.hopTimer = Math.max(0, rig.hopTimer - dt);
        hopOffset = Math.sin((rig.hopTimer / 0.32) * Math.PI) * 0.18;
      }

      const sc = rig.spriteScale || 1.0;
      const bob = Math.sin(this.clockElapsed * 3.1 + rig.phase) * 0.022 * Math.min(sc, 1.4);
      rig.spriteMesh.position.y = 0.49 * sc + bob + hopOffset;
      rig.hitboxMesh.position.y = 0.54 * sc + hopOffset;
      rig.bubbleMesh.position.y = 1.05 * sc + bob * 1.3 + hopOffset;

      if (camera) {
        rig.spriteMesh.lookAt(camera.position.x, rig.spriteMesh.position.y, camera.position.z);
        rig.hitboxMesh.lookAt(camera.position.x, rig.hitboxMesh.position.y, camera.position.z);
        rig.bubbleMesh.lookAt(camera.position.x, rig.bubbleMesh.position.y, camera.position.z);
      }
    }

    // Update weather particles
    if (this.weatherPoints?.visible) {
      const posAttr = this.weatherPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < this.weatherCount; i++) {
        const idx = i * 3;
        const speed = this.weatherVelocities[i];
        if (this.activeWeather === 'distortion') {
          this.weatherPositions[idx + 1] += speed * dt * 0.65;
          this.weatherPositions[idx] += Math.sin(this.clockElapsed * 2 + i) * dt * 0.25;
          if (this.weatherPositions[idx + 1] > 4.6) this.weatherPositions[idx + 1] = 0.1;
        } else if (this.activeWeather === 'rain') {
          this.weatherPositions[idx + 1] -= speed * dt * 4.2;
          this.weatherPositions[idx] -= dt * 0.7;
          if (this.weatherPositions[idx + 1] < 0.05) {
            this.weatherPositions[idx + 1] = 4.5;
            this.weatherPositions[idx] = (Math.random() - 0.5) * 11.5;
          }
        } else if (this.activeWeather === 'snow') {
          this.weatherPositions[idx + 1] -= speed * dt * 0.9;
          this.weatherPositions[idx] += Math.sin(this.clockElapsed * 1.5 + i) * dt * 0.28;
          if (this.weatherPositions[idx + 1] < 0.05) {
            this.weatherPositions[idx + 1] = 4.5;
            this.weatherPositions[idx] = (Math.random() - 0.5) * 11.5;
          }
        } else {
          this.weatherPositions[idx] += speed * dt * 0.4;
          if (this.weatherPositions[idx] > 5.7) this.weatherPositions[idx] = -5.7;
        }
      }
      posAttr.needsUpdate = true;
    }

    if (this.activeBiome === 'ruins') {
      const lastChild = this.propsGroup.children[this.propsGroup.children.length - 1];
      if (lastChild) {
        lastChild.rotation.y += dt * 0.85;
        lastChild.position.y = 0.9 + Math.sin(this.clockElapsed * 2) * 0.08;
      }
    }
  }

  dispose() {
    const renderer = xb.core.renderer as THREE.WebGLRenderer | undefined;
    const dom = renderer?.domElement;
    if (dom && this.boundPointerDown && this.boundPointerMove && this.boundPointerUp) {
      dom.removeEventListener('pointerdown', this.boundPointerDown);
      dom.removeEventListener('pointermove', this.boundPointerMove);
      dom.removeEventListener('pointerup', this.boundPointerUp);
      dom.removeEventListener('pointercancel', this.boundPointerUp);
    }
    this.orbitControls?.dispose();

    this.clearPropsGroup();
    this.currentFloorTex?.dispose();
    this.sharedPlaneGeo.dispose();
    this.sharedHitboxGeo.dispose();
    this.sharedBubbleGeo.dispose();
    this.sharedShadowGeo.dispose();
    this.sharedRingGeo.dispose();
    this.skyDome?.geometry.dispose();
    this.skyDome?.material.dispose();
    this.floorMesh?.geometry.dispose();
    this.floorMesh?.material.dispose();
    this.weatherPoints?.geometry.dispose();
    this.weatherPoints?.material.dispose();

    this.horizonGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (!Array.isArray(mesh.material)) mesh.material?.dispose();
      }
    });

    for (const rig of this.characterRigs.values()) {
      rig.spriteMesh.material.map?.dispose();
      rig.spriteMesh.material.dispose();
      rig.hitboxMesh.material.dispose();
      rig.bubbleMesh.material.map?.dispose();
      rig.bubbleMesh.material.dispose();
      rig.shadowMesh.material.dispose();
      rig.ringMesh.material.dispose();
    }
    this.characterRigs.clear();
  }
}
