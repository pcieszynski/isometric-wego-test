import {
  Application,
  Assets,
  Container,
  Graphics,
  Sprite,
  Text,
  TextStyle,
  Texture,
} from 'pixi.js';
import { sfx } from '../audio/sfx';
import {
  ISO_H,
  ISO_W,
  isoToTile,
  isoZIndex,
  logicalAngleToScreenVec,
  tileToIso,
} from '../sim/isoMath';
import {
  CombatEvent,
  DungeonMap,
  Point2D,
  STANCE_CONFIGS,
  SkillCode,
  TurnReplay,
  UnitCode,
  UnitOrder,
  UnitState,
} from '../sim/types';
import {
  buildRoutedPath,
  castVisionRay,
  dist2D,
  doorKey,
  estimatePathTiming,
  isWalkableTile,
  lerpAngle,
  TICK_RATE_HZ,
} from '../sim/wegoEngine';

export type GamePhase = 'PLANNING' | 'PLAYBACK' | 'VICTORY' | 'DEFEAT';

export interface RendererCallbacks {
  onSelectUnit: (unitId: string) => void;
  onAddWaypoint: (unitId: string, pt: Point2D) => void;
  onSetAimAngle: (unitId: string, angleRad: number) => void;
  onSetSkillTarget: (unitId: string, pt: Point2D) => void;
  onPopWaypoint: (unitId: string) => void;
}

interface ActiveTracer {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  color: number;
  age: number;
  duration: number;
  isSkill: boolean;
}

interface ActiveCleave {
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  angleRad: number;
  arcDeg: number;
  radiusTiles: number;
  color: number;
  age: number;
  duration: number;
  isSkill: boolean;
}

interface ActiveGrenadeArc {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  radiusTiles: number;
  age: number;
  duration: number;
  color: number;
}

interface ActiveExplosion {
  x: number;
  y: number;
  radiusTiles: number;
  age: number;
  duration: number;
  color: number;
}

interface ActiveHealWave {
  x: number;
  y: number;
  radiusTiles: number;
  age: number;
  duration: number;
  color: number;
}

interface FloatingPopup {
  text: Text;
  startX: number;
  startY: number;
  age: number;
  duration: number;
}

interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  duration: number;
  color: number;
  size: number;
}

interface ScorchDecal {
  x: number;
  y: number;
  radiusTiles: number;
}

const TILE_SCALE = ISO_W / 128; // 84 / 128 = 0.65625
const UNIT_BASE_SCALE = 0.56;

function hexToNum(hex: string): number {
  return parseInt(hex.replace('#', ''), 16);
}

export class IsoRenderer {
  private app: Application;
  private hostEl: HTMLElement;
  private map: DungeonMap;
  private callbacks: RendererCallbacks;

  private world = new Container();
  private floorOverlayGfx = new Graphics();
  private planningGfx = new Graphics();
  private planningLabels = new Container();
  private vfxGfx = new Graphics();
  private vfxLowGfx = new Graphics();
  private lightingGfx = new Graphics();
  private coverBadgeContainer = new Container();
  private popupContainer = new Container();

  private textures: Record<string, Texture> = {};
  private unitSprites = new Map<string, Sprite>();
  private doorSprites = new Map<string, Sprite>();
  private brazierLights: { sx: number; sy: number; phase: number }[] = [];

  // State synced from React
  private phase: GamePhase = 'PLANNING';
  private units: UnitState[] = [];
  private orders: Record<string, UnitOrder> = {};
  private selectedUnitId: string | null = null;
  private armedSkill: SkillCode | null = null;
  private openDoors = new Set<string>();
  private replay: TurnReplay | null = null;
  private playbackTimeSec = 0;
  private lastTriggeredEventIdx = -1;

  // Pointer interaction state
  private hoverTile: Point2D | null = null;
  private isDraggingAim = false;
  private isPanning = false;
  private panMoved = false;
  private panStartScreen = { x: 0, y: 0 };
  private panStartWorld = { x: 0, y: 0 };
  private cameraZoom = 1;
  private cameraOffset = { x: 0, y: 0 };
  private shakeIntensity = 0;
  private clockSec = 0;

  // Active transient combat VFX
  private tracers: ActiveTracer[] = [];
  private cleaves: ActiveCleave[] = [];
  private grenades: ActiveGrenadeArc[] = [];
  private explosions: ActiveExplosion[] = [];
  private healWaves: ActiveHealWave[] = [];
  private popups: FloatingPopup[] = [];
  private particles: DustParticle[] = [];
  private scorches: ScorchDecal[] = [];

  private destroyed = false;
  private ready = false;

  constructor(hostEl: HTMLElement, map: DungeonMap, callbacks: RendererCallbacks) {
    this.hostEl = hostEl;
    this.map = map;
    this.callbacks = callbacks;
    this.app = new Application();
  }

  public async init(): Promise<void> {
    await this.app.init({
      resizeTo: this.hostEl,
      background: '#080b10',
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
    });

    if (this.destroyed) {
      this.app.destroy(true);
      return;
    }

    this.hostEl.appendChild(this.app.canvas);
    this.app.canvas.style.display = 'block';
    this.app.canvas.style.touchAction = 'none';

    await this.loadTextures();
    if (this.destroyed) return;

    this.world.sortableChildren = true;
    this.app.stage.addChild(this.world);

    this.floorOverlayGfx.zIndex = -5000;
    this.vfxLowGfx.zIndex = -4900;
    this.planningGfx.zIndex = -4800;
    this.planningLabels.zIndex = -4700;
    this.vfxGfx.zIndex = 12000;
    this.lightingGfx.zIndex = 15000;
    this.lightingGfx.blendMode = 'add';
    this.coverBadgeContainer.zIndex = 18000;
    this.popupContainer.zIndex = 20000;

    this.world.addChild(
      this.floorOverlayGfx,
      this.vfxLowGfx,
      this.planningGfx,
      this.planningLabels,
      this.vfxGfx,
      this.lightingGfx,
      this.coverBadgeContainer,
      this.popupContainer
    );

    this.buildStaticMap();
    this.centerCamera();
    this.attachPointerListeners();

    this.app.ticker.add((ticker) => {
      this.onTick(ticker.deltaMS / 1000);
    });

    window.addEventListener('resize', this.handleResize);
    this.ready = true;
    this.syncUnitSprites();
  }

  private async loadTextures(): Promise<void> {
    const manifest: Record<string, string> = {
      floor_obsidian: '/sprites/iso/floor_obsidian.png',
      wall_back: '/sprites/iso/wall_back.png',
      wall_cutaway: '/sprites/iso/wall_cutaway.png',
      cover_barricade: '/sprites/iso/cover_barricade.png',
      brazier_torch: '/sprites/iso/brazier_torch.png',
      door_closed: '/sprites/iso/door_closed.png',
    };

    const unitCodes: UnitCode[] = [
      'vanguard_rifle',
      'sentinel_blade',
      'apothecary_medic',
      'recon_rifle',
      'corrupted_trooper',
      'iron_reaver',
      'sector_warden',
    ];
    for (const c of unitCodes) {
      manifest[`${c}_fr`] = `/sprites/iso/units/${c}_fr.png`;
      manifest[`${c}_br`] = `/sprites/iso/units/${c}_br.png`;
    }

    const entries = Object.entries(manifest);
    const loaded = await Promise.all(
      entries.map(async ([k, url]) => [k, await Assets.load<Texture>(url)] as const)
    );
    for (const [k, tex] of loaded) {
      this.textures[k] = tex;
    }
  }

  private buildStaticMap(): void {
    const floorDeco = new Graphics();
    floorDeco.zIndex = -9500;
    this.world.addChild(floorDeco);

    for (let ty = 0; ty < this.map.height; ty++) {
      for (let tx = 0; tx < this.map.width; tx++) {
        const tile = this.map.tiles[ty][tx];
        if (tile === 'VOID') continue;

        const iso = tileToIso(tx + 0.5, ty + 0.5);

        // Always lay obsidian floor under walkable, half-cover, and doorways
        if (tile === 'FLOOR' || tile === 'HALF_COVER' || tile === 'DOOR_CLOSED') {
          const floor = new Sprite(this.textures.floor_obsidian);
          floor.anchor.set(0.5, 0.5);
          floor.scale.set(TILE_SCALE);
          floor.position.set(iso.x, iso.y);
          floor.zIndex = -10000 + Math.round((tx + ty) * 10);
          // Subtle natural stone variation per tile
          const hash = ((tx * 73 + ty * 31) % 7) / 7;
          floor.tint = hash > 0.6 ? 0xe5ebf5 : hash < 0.25 ? 0xd2dae6 : 0xffffff;
          this.world.addChild(floor);
        }

        if (tile === 'WALL_BACK') {
          const wall = new Sprite(this.textures.wall_back);
          wall.anchor.set(0.5, 0.8);
          wall.scale.set(TILE_SCALE);
          wall.position.set(iso.x, iso.y);
          wall.zIndex = isoZIndex(tx + 0.5, ty + 0.5);
          this.world.addChild(wall);
        } else if (tile === 'WALL_CUTAWAY') {
          const wall = new Sprite(this.textures.wall_cutaway);
          wall.anchor.set(0.5, 2 / 3);
          wall.scale.set(TILE_SCALE);
          wall.position.set(iso.x, iso.y);
          wall.zIndex = isoZIndex(tx + 0.5, ty + 0.5);
          this.world.addChild(wall);
        } else if (tile === 'HALF_COVER') {
          const cov = new Sprite(this.textures.cover_barricade);
          cov.anchor.set(0.5, 2 / 3);
          cov.scale.set(TILE_SCALE);
          cov.position.set(iso.x, iso.y);
          cov.zIndex = isoZIndex(tx + 0.5, ty + 0.5);
          this.world.addChild(cov);
        } else if (tile === 'DOOR_CLOSED') {
          const door = new Sprite(this.textures.door_closed);
          door.anchor.set(0.5, 0.8);
          door.scale.set(TILE_SCALE);
          door.position.set(iso.x, iso.y);
          door.zIndex = isoZIndex(tx + 0.5, ty + 0.5);
          this.world.addChild(door);
          this.doorSprites.set(doorKey(tx, ty), door);
        }
      }
    }

    // Embedded antique brass floor inlay trim lines (matching mockup corridor borders)
    for (const pt of this.map.brassTrimTiles) {
      const p0 = tileToIso(pt.x + 0.1, pt.y + 0.1);
      const p1 = tileToIso(pt.x + 0.9, pt.y + 0.1);
      const p2 = tileToIso(pt.x + 0.9, pt.y + 0.9);
      const p3 = tileToIso(pt.x + 0.1, pt.y + 0.9);
      floorDeco
        .moveTo(p0.x, p0.y)
        .lineTo(p1.x, p1.y)
        .lineTo(p2.x, p2.y)
        .lineTo(p3.x, p3.y)
        .closePath()
        .stroke({ width: 1.4, color: 0xa6894c, alpha: 0.48 });
    }

    // Glowing cyan floor runes etched on obsidian stone slabs
    for (const rune of this.map.runes) {
      const c = tileToIso(rune.tx + 0.5, rune.ty + 0.5);
      // Outer isometric glyph ring
      floorDeco
        .ellipse(c.x, c.y, 18, 9)
        .stroke({ width: 1.8, color: 0x38bdf8, alpha: 0.65 });
      floorDeco
        .ellipse(c.x, c.y, 11, 5.5)
        .stroke({ width: 1.2, color: 0xbae6fd, alpha: 0.75 });
      // Arcane cross-strokes
      floorDeco
        .moveTo(c.x - 14, c.y)
        .lineTo(c.x + 14, c.y)
        .moveTo(c.x, c.y - 7)
        .lineTo(c.x, c.y + 7)
        .stroke({ width: 1.3, color: 0x7dd3fc, alpha: 0.7 });
      if (rune.variant === 1) {
        floorDeco
          .moveTo(c.x - 9, c.y - 5)
          .lineTo(c.x + 9, c.y + 5)
          .stroke({ width: 1.2, color: 0x38bdf8, alpha: 0.75 });
      }
    }

    // Wall braziers with warm flickering flame halos
    this.map.braziers.forEach((b, idx) => {
      const iso = tileToIso(b.tx + 0.5, b.ty + 0.5);
      const spr = new Sprite(this.textures.brazier_torch);
      spr.anchor.set(0.5, 0.78);
      spr.scale.set(0.55);
      const offsetX = b.wallFace === 'NW' ? 14 : -14;
      const offsetY = -28;
      spr.position.set(iso.x + offsetX, iso.y + offsetY);
      spr.zIndex = isoZIndex(b.tx + 0.5, b.ty + 0.5, 45);
      this.world.addChild(spr);
      this.brazierLights.push({
        sx: iso.x + offsetX,
        sy: iso.y + offsetY - 10,
        phase: idx * 1.7,
      });
    });
  }

  public centerCamera(): void {
    const w = this.hostEl.clientWidth || 1280;
    const h = this.hostEl.clientHeight || 720;

    // Bounding box of playable area in iso screen space, framed to clear the top-left HUD
    const center = tileToIso(10.0, 6.8);
    const fitScale = Math.min((w * 0.88) / 1240, ((h - 92) * 0.92) / 610);
    this.cameraZoom = Math.max(0.62, Math.min(1.18, fitScale));
    this.cameraOffset = {
      x: w * 0.555 - center.x * this.cameraZoom,
      y: (h - 76) * 0.535 - center.y * this.cameraZoom,
    };
    this.applyCameraTransform();
  }

  private applyCameraTransform(): void {
    const shakeX =
      this.shakeIntensity > 0.1 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;
    const shakeY =
      this.shakeIntensity > 0.1 ? (Math.random() - 0.5) * this.shakeIntensity * 2 : 0;
    this.world.scale.set(this.cameraZoom);
    this.world.position.set(this.cameraOffset.x + shakeX, this.cameraOffset.y + shakeY);
  }

  private handleResize = () => {
    this.centerCamera();
  };

  public syncState(state: {
    phase: GamePhase;
    units: UnitState[];
    orders: Record<string, UnitOrder>;
    selectedUnitId: string | null;
    armedSkill: SkillCode | null;
    openDoors: string[];
    replay: TurnReplay | null;
    playbackTimeSec: number;
  }): void {
    const prevPhase = this.phase;
    const prevReplayTurn = this.replay?.turnNumber;

    this.phase = state.phase;
    this.units = state.units;
    this.orders = state.orders;
    this.selectedUnitId = state.selectedUnitId;
    this.armedSkill = state.armedSkill;
    this.openDoors = new Set(state.openDoors);
    this.replay = state.replay;
    this.playbackTimeSec = state.playbackTimeSec;

    if (
      state.phase === 'PLAYBACK' &&
      (prevPhase !== 'PLAYBACK' ||
        prevReplayTurn !== state.replay?.turnNumber ||
        state.playbackTimeSec < 0.05)
    ) {
      if (state.playbackTimeSec < 0.06) {
        this.resetPlaybackVfx();
      }
    }

    if (this.ready) {
      this.syncUnitSprites();
    }
  }

  public resetPlaybackVfx(): void {
    this.lastTriggeredEventIdx = -1;
    this.tracers = [];
    this.cleaves = [];
    this.grenades = [];
    this.explosions = [];
    this.healWaves = [];
    this.particles = [];
    for (const p of this.popups) {
      this.popupContainer.removeChild(p.text);
      p.text.destroy();
    }
    this.popups = [];
  }

  public clearScorches(): void {
    this.scorches = [];
  }

  private syncUnitSprites(): void {
    const activeIds = new Set(this.units.map((u) => u.id));
    for (const [id, spr] of this.unitSprites) {
      if (!activeIds.has(id)) {
        this.world.removeChild(spr);
        spr.destroy();
        this.unitSprites.delete(id);
      }
    }

    for (const u of this.units) {
      if (!this.unitSprites.has(u.id)) {
        const spr = new Sprite(this.textures[`${u.code}_fr`]);
        spr.anchor.set(0.5, 0.86);
        spr.scale.set(UNIT_BASE_SCALE);
        this.world.addChild(spr);
        this.unitSprites.set(u.id, spr);
      }
    }
  }

  private screenToWorld(clientX: number, clientY: number): Point2D {
    const rect = this.app.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    return {
      x: (sx - this.cameraOffset.x) / this.cameraZoom,
      y: (sy - this.cameraOffset.y) / this.cameraZoom,
    };
  }

  private getAimHandleWorldPos(unit: UnitState, order: UnitOrder): Point2D {
    const endPt =
      order.waypoints.length > 0
        ? order.waypoints[order.waypoints.length - 1]
        : { x: unit.x, y: unit.y };
    const ang = order.aimAngleRad ?? unit.rot;
    const handleTileX = endPt.x + Math.cos(ang) * 1.9;
    const handleTileY = endPt.y + Math.sin(ang) * 1.9;
    return tileToIso(handleTileX, handleTileY);
  }

  private attachPointerListeners(): void {
    const canvas = this.app.canvas;

    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const beforeX = (mx - this.cameraOffset.x) / this.cameraZoom;
      const beforeY = (my - this.cameraOffset.y) / this.cameraZoom;

      const factor = e.deltaY < 0 ? 1.1 : 0.91;
      this.cameraZoom = Math.max(0.6, Math.min(1.75, this.cameraZoom * factor));
      this.cameraOffset.x = mx - beforeX * this.cameraZoom;
      this.cameraOffset.y = my - beforeY * this.cameraZoom;
      this.applyCameraTransform();
    });

    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      const worldPt = this.screenToWorld(e.clientX, e.clientY);

      if (e.button === 2 || e.button === 1) {
        this.isPanning = true;
        this.panMoved = false;
        this.panStartScreen = { x: e.clientX, y: e.clientY };
        this.panStartWorld = { ...this.cameraOffset };
        return;
      }

      if (this.phase !== 'PLANNING') return;

      // 1. Check aim handle drag for currently selected player unit
      if (this.selectedUnitId && !this.armedSkill) {
        const selUnit = this.units.find((u) => u.id === this.selectedUnitId && u.alive);
        const selOrder = selUnit ? this.orders[selUnit.id] : null;
        if (selUnit && selOrder) {
          const handleIso = this.getAimHandleWorldPos(selUnit, selOrder);
          if (Math.hypot(worldPt.x - handleIso.x, worldPt.y - handleIso.y) <= 22) {
            this.isDraggingAim = true;
            sfx.playClick(760);
            return;
          }
        }
      }

      // 2. If a skill is armed, clicking places the skill target
      const tilePt = isoToTile(worldPt.x, worldPt.y);
      if (this.selectedUnitId && this.armedSkill) {
        const clampedX = Math.max(1.2, Math.min(this.map.width - 1.2, tilePt.x));
        const clampedY = Math.max(1.2, Math.min(this.map.height - 1.2, tilePt.y));
        sfx.playClick(820);
        this.callbacks.onSetSkillTarget(this.selectedUnitId, {
          x: Number(clampedX.toFixed(2)),
          y: Number(clampedY.toFixed(2)),
        });
        return;
      }

      // 3. Check if clicking a living player squad sprite (standing hitbox above foot iso pos)
      for (const u of this.units) {
        if (u.team !== 'PLAYER' || !u.alive) continue;
        const iso = tileToIso(u.x, u.y);
        const dx = Math.abs(worldPt.x - iso.x);
        const dy = iso.y - worldPt.y;
        if (dx <= 26 && dy >= -14 && dy <= 76) {
          sfx.playClick(680);
          this.callbacks.onSelectUnit(u.id);
          return;
        }
      }

      // 4. Otherwise, clicking a walkable floor tile plots a waypoint for the selected unit
      if (this.selectedUnitId) {
        const tx = Math.floor(tilePt.x);
        const ty = Math.floor(tilePt.y);
        if (isWalkableTile(this.map, tx, ty, this.openDoors)) {
          sfx.playClick(540);
          this.callbacks.onAddWaypoint(this.selectedUnitId, {
            x: tx + 0.5,
            y: ty + 0.5,
          });
        }
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      const worldPt = this.screenToWorld(e.clientX, e.clientY);
      const tilePt = isoToTile(worldPt.x, worldPt.y);
      this.hoverTile = tilePt;

      if (this.isPanning) {
        const dx = e.clientX - this.panStartScreen.x;
        const dy = e.clientY - this.panStartScreen.y;
        if (Math.hypot(dx, dy) > 5) this.panMoved = true;
        this.cameraOffset.x = this.panStartWorld.x + dx;
        this.cameraOffset.y = this.panStartWorld.y + dy;
        this.applyCameraTransform();
        return;
      }

      if (this.isDraggingAim && this.selectedUnitId && this.phase === 'PLANNING') {
        const selUnit = this.units.find((u) => u.id === this.selectedUnitId && u.alive);
        const selOrder = selUnit ? this.orders[selUnit.id] : null;
        if (selUnit && selOrder) {
          const endPt =
            selOrder.waypoints.length > 0
              ? selOrder.waypoints[selOrder.waypoints.length - 1]
              : { x: selUnit.x, y: selUnit.y };
          const ang = Math.atan2(tilePt.y - endPt.y, tilePt.x - endPt.x);
          this.callbacks.onSetAimAngle(selUnit.id, ang);
        }
      }
    });

    canvas.addEventListener('pointerup', (e) => {
      if (this.isPanning) {
        if (!this.panMoved && e.button === 2 && this.phase === 'PLANNING' && this.selectedUnitId) {
          // Quick right-click removes last waypoint
          sfx.playClick(420);
          this.callbacks.onPopWaypoint(this.selectedUnitId);
        }
        this.isPanning = false;
      }
      this.isDraggingAim = false;
    });
  }

  private getInterpolatedUnits(): {
    id: string;
    code: UnitCode;
    team: 'PLAYER' | 'ENEMY';
    color: string;
    x: number;
    y: number;
    rot: number;
    hp: number;
    maxHp: number;
    alive: boolean;
    suppressed: boolean;
    inCover: boolean;
    state: string;
    stance: UnitState['stance'];
    weapon: UnitState['weapon'];
  }[] {
    if (this.phase === 'PLAYBACK' && this.replay && this.replay.frames.length > 0) {
      const exactTick = Math.max(
        0,
        Math.min(this.replay.totalTicks, this.playbackTimeSec * TICK_RATE_HZ)
      );
      const tickA = Math.floor(exactTick);
      const tickB = Math.min(this.replay.totalTicks, tickA + 1);
      const frac = exactTick - tickA;

      const frameA = this.replay.frames[tickA];
      const frameB = this.replay.frames[tickB];

      // Update door visibility from frameA
      this.openDoors = new Set(frameA.openDoors);

      return frameA.units.map((ua, idx) => {
        const ub = frameB.units[idx] ?? ua;
        const base = this.units.find((u) => u.id === ua.id);
        return {
          id: ua.id,
          code: base?.code ?? 'vanguard_rifle',
          team: base?.team ?? 'PLAYER',
          color: base?.color ?? '#38bdf8',
          x: ua.x + (ub.x - ua.x) * frac,
          y: ua.y + (ub.y - ua.y) * frac,
          rot: lerpAngle(ua.rot, ub.rot, frac),
          hp: ua.hp,
          maxHp: base?.maxHp ?? 100,
          alive: ua.alive,
          suppressed: ua.suppressed,
          inCover: ua.inCover,
          state: ua.state,
          stance: ua.stance,
          weapon: base?.weapon ?? {
            type: 'RANGED',
            rangeTiles: 7,
            coneHalfDeg: 35,
            damage: 16,
            fireIntervalSec: 0.5,
            baseHitChance: 0.75,
          },
        };
      });
    }

    return this.units.map((u) => ({
      id: u.id,
      code: u.code,
      team: u.team,
      color: u.color,
      x: u.x,
      y: u.y,
      rot:
        u.team === 'PLAYER' && this.orders[u.id]?.aimAngleRad !== null && this.orders[u.id]?.waypoints.length === 0
          ? (this.orders[u.id].aimAngleRad ?? u.rot)
          : u.rot,
      hp: u.hp,
      maxHp: u.maxHp,
      alive: u.alive,
      suppressed: u.suppressedTimer > 0,
      inCover: u.inCover,
      state: u.alive ? 'IDLE' : 'DOWN',
      stance: this.orders[u.id]?.stance ?? u.stance,
      weapon: u.weapon,
    }));
  }

  private processPlaybackEvents(): void {
    if (this.phase !== 'PLAYBACK' || !this.replay) return;

    const events = this.replay.events;
    for (let i = this.lastTriggeredEventIdx + 1; i < events.length; i++) {
      const ev = events[i];
      if (ev.timeSec > this.playbackTimeSec) break;
      this.lastTriggeredEventIdx = i;
      this.spawnEventVfx(ev);
    }
  }

  private spawnEventVfx(ev: CombatEvent): void {
    const colorNum = hexToNum(ev.color ?? '#fbbf24');

    if (ev.type === 'SHOT' && ev.fromX !== undefined && ev.toX !== undefined) {
      this.tracers.push({
        fromX: ev.fromX,
        fromY: ev.fromY!,
        toX: ev.toX,
        toY: ev.toY!,
        color: colorNum,
        age: 0,
        duration: 0.16,
        isSkill: Boolean(ev.isSkill),
      });
      sfx.playShot(Boolean(ev.isSkill));
    } else if (ev.type === 'MELEE_CLEAVE' && ev.toX !== undefined && ev.toY !== undefined) {
      this.cleaves.push({
        x: ev.toX,
        y: ev.toY,
        fromX: ev.fromX ?? ev.toX,
        fromY: ev.fromY ?? ev.toY,
        angleRad: ev.angleRad ?? 0,
        arcDeg: ev.arcDeg ?? 120,
        radiusTiles: ev.radiusTiles ?? 2.6,
        color: colorNum,
        age: 0,
        duration: ev.isSkill ? 0.45 : 0.28,
        isSkill: Boolean(ev.isSkill),
      });
      if (ev.isSkill) {
        this.shakeIntensity = Math.max(this.shakeIntensity, 6);
        this.spawnPopup(ev.toX, ev.toY, 'AURA CLEAVE!', '#38bdf8', 15);
      }
      sfx.playBladeCleave(Boolean(ev.isSkill));
    } else if (ev.type === 'GRENADE_THROW' && ev.fromX !== undefined && ev.toX !== undefined) {
      this.grenades.push({
        fromX: ev.fromX,
        fromY: ev.fromY!,
        toX: ev.toX,
        toY: ev.toY!,
        radiusTiles: ev.radiusTiles ?? 2.2,
        age: 0,
        duration: ev.amount ?? 1.0,
        color: colorNum,
      });
      this.spawnPopup(ev.fromX, ev.fromY!, 'FRAG OUT!', '#fb923c', 13);
      sfx.playClick(340);
    } else if (ev.type === 'EXPLOSION' && ev.toX !== undefined && ev.toY !== undefined) {
      this.explosions.push({
        x: ev.toX,
        y: ev.toY,
        radiusTiles: ev.radiusTiles ?? 2.2,
        age: 0,
        duration: 0.55,
        color: 0xfb923c,
      });
      this.scorches.push({
        x: ev.toX,
        y: ev.toY,
        radiusTiles: (ev.radiusTiles ?? 2.2) * 0.75,
      });
      this.shakeIntensity = Math.max(this.shakeIntensity, 10);
      sfx.playExplosion();
    } else if (ev.type === 'HIT' && ev.toX !== undefined && ev.toY !== undefined) {
      this.spawnPopup(
        ev.toX,
        ev.toY,
        `-${ev.amount ?? 0}`,
        ev.label ? '#38bdf8' : '#fef08a',
        ev.label ? 16 : 14
      );
      // Impact sparks
      const iso = tileToIso(ev.toX, ev.toY);
      for (let k = 0; k < 5; k++) {
        this.particles.push({
          x: iso.x,
          y: iso.y - 28,
          vx: (Math.random() - 0.5) * 90,
          vy: (Math.random() - 0.8) * 80,
          age: 0,
          duration: 0.28,
          color: 0xfde047,
          size: 2.5,
        });
      }
    } else if (ev.type === 'COVER_BLOCK' && ev.toX !== undefined && ev.toY !== undefined) {
      this.spawnPopup(ev.toX, ev.toY, 'COVER', '#e2e8f0', 12);
      sfx.playCoverBlock();
    } else if (ev.type === 'MISS' && ev.toX !== undefined && ev.toY !== undefined) {
      this.spawnPopup(ev.toX, ev.toY, 'MISS', '#94a3b8', 11);
    } else if (ev.type === 'HEAL' && ev.toX !== undefined && ev.toY !== undefined) {
      if (ev.isSkill) {
        this.healWaves.push({
          x: ev.toX,
          y: ev.toY,
          radiusTiles: ev.radiusTiles ?? 3.0,
          age: 0,
          duration: 0.65,
          color: 0x2dd4bf,
        });
        sfx.playHeal();
      }
      this.spawnPopup(
        ev.toX,
        ev.toY,
        ev.isSkill ? 'MED-STIM' : `+${ev.amount ?? 0}`,
        '#5eead4',
        13
      );
    } else if (ev.type === 'DOOR_OPEN' && ev.toX !== undefined && ev.toY !== undefined) {
      this.spawnPopup(ev.toX, ev.toY, 'BREACHED', '#facc15', 13);
      sfx.playDoorOpen();
    } else if (ev.type === 'UNIT_DOWN' && ev.toX !== undefined && ev.toY !== undefined) {
      this.spawnPopup(ev.toX, ev.toY, 'DOWN!', '#f87171', 15);
      this.shakeIntensity = Math.max(this.shakeIntensity, 4);
    }
  }

  private spawnPopup(tx: number, ty: number, label: string, color: string, size = 14): void {
    const iso = tileToIso(tx, ty);
    const style = new TextStyle({
      fontFamily: 'Inter, system-ui, sans-serif',
      fontSize: size,
      fontWeight: '700',
      fill: color,
      stroke: { color: '#05070b', width: 3.5 },
    });
    const text = new Text({ text: label, style });
    text.anchor.set(0.5, 0.5);
    const jx = (Math.random() - 0.5) * 14;
    // Vertically stagger simultaneous popups near the same unit so they never collide
    let stackOffset = 0;
    for (const existing of this.popups) {
      if (existing.age < 0.35 && Math.hypot(existing.startX - iso.x, existing.startY - (iso.y - 54)) < 36) {
        stackOffset += 16;
      }
    }
    const startY = iso.y - 54 - stackOffset;
    text.position.set(iso.x + jx, startY);
    this.popupContainer.addChild(text);
    this.popups.push({
      text,
      startX: iso.x + jx,
      startY,
      age: 0,
      duration: 0.95,
    });
  }

  private drawFloorVisionCone(
    gfx: Graphics,
    originX: number,
    originY: number,
    centerAngle: number,
    halfConeDeg: number,
    rangeTiles: number,
    colorHex: number,
    fillAlpha: number,
    strokeAlpha: number
  ): void {
    const halfRad = (halfConeDeg * Math.PI) / 180;
    const steps = 26;
    const oIso = tileToIso(originX, originY);
    const pts: number[] = [oIso.x, oIso.y];

    for (let i = 0; i <= steps; i++) {
      const ang = centerAngle - halfRad + (i / steps) * (halfRad * 2);
      const hit = castVisionRay(this.map, originX, originY, ang, rangeTiles, this.openDoors);
      const hitIso = tileToIso(hit.x, hit.y);
      pts.push(hitIso.x, hitIso.y);
    }

    gfx.poly(pts, true).fill({ color: colorHex, alpha: fillAlpha });
    gfx.poly(pts, true).stroke({ width: 1.5, color: colorHex, alpha: strokeAlpha });
  }

  private drawIsoCircle(
    gfx: Graphics,
    cx: number,
    cy: number,
    radiusTiles: number,
    colorHex: number,
    fillAlpha: number,
    strokeAlpha: number,
    strokeWidth = 1.8
  ): void {
    const pts: number[] = [];
    const steps = 32;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const iso = tileToIso(cx + Math.cos(a) * radiusTiles, cy + Math.sin(a) * radiusTiles);
      pts.push(iso.x, iso.y);
    }
    if (fillAlpha > 0) {
      gfx.poly(pts, true).fill({ color: colorHex, alpha: fillAlpha });
    }
    if (strokeAlpha > 0) {
      gfx.poly(pts, true).stroke({ width: strokeWidth, color: colorHex, alpha: strokeAlpha });
    }
  }

  private onTick(dt: number): void {
    this.clockSec += dt;
    if (this.shakeIntensity > 0) {
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 28);
      this.applyCameraTransform();
    }

    this.processPlaybackEvents();

    const liveUnits = this.getInterpolatedUnits();

    // Sync closed/open doors
    for (const [dk, spr] of this.doorSprites) {
      spr.visible = !this.openDoors.has(dk);
    }

    // Clear dynamic graphics layers
    this.floorOverlayGfx.clear();
    this.vfxLowGfx.clear();
    this.planningGfx.clear();
    this.vfxGfx.clear();
    this.lightingGfx.clear();

    // Clear old planning labels
    while (this.planningLabels.children.length > 0) {
      const ch = this.planningLabels.children[0];
      this.planningLabels.removeChild(ch);
      ch.destroy();
    }
    while (this.coverBadgeContainer.children.length > 0) {
      const ch = this.coverBadgeContainer.children[0];
      this.coverBadgeContainer.removeChild(ch);
      ch.destroy();
    }

    // 1. Scorch decals flat on floor
    for (const sc of this.scorches) {
      this.drawIsoCircle(this.vfxLowGfx, sc.x, sc.y, sc.radiusTiles, 0x05070a, 0.52, 0.25, 1);
      this.drawIsoCircle(this.vfxLowGfx, sc.x, sc.y, sc.radiusTiles * 0.5, 0x1c1410, 0.45, 0, 0);
    }

    // 2. Hover floor tile indicator in PLANNING phase
    if (this.phase === 'PLANNING' && this.hoverTile) {
      const hx = Math.floor(this.hoverTile.x);
      const hy = Math.floor(this.hoverTile.y);
      if (isWalkableTile(this.map, hx, hy, this.openDoors)) {
        const p0 = tileToIso(hx, hy);
        const p1 = tileToIso(hx + 1, hy);
        const p2 = tileToIso(hx + 1, hy + 1);
        const p3 = tileToIso(hx, hy + 1);
        const color = this.armedSkill ? 0x38bdf8 : 0xeab308;
        this.planningGfx
          .poly([p0.x, p0.y, p1.x, p1.y, p2.x, p2.y, p3.x, p3.y], true)
          .fill({ color, alpha: 0.14 })
          .stroke({ width: 1.8, color, alpha: 0.72 });
      }
    }

    // 3. Unit ground rings, vision cones, sprites, and cover shield icons
    const coveredBarricades = new Set<string>();

    for (const u of liveUnits) {
      const spr = this.unitSprites.get(u.id);
      if (!spr) continue;

      const iso = tileToIso(u.x, u.y);
      const colorNum = hexToNum(u.color);

      if (!u.alive) {
        spr.alpha = 0.28;
        spr.rotation = u.team === 'PLAYER' ? -1.1 : 1.1;
        spr.position.set(iso.x, iso.y + 8);
        spr.zIndex = isoZIndex(u.x, u.y, -20);
        continue;
      }

      spr.alpha = 1;
      spr.rotation = 0;

      // 4-way isometric facing (front-right/front-left/back-right/back-left)
      const screenDir = logicalAngleToScreenVec(u.rot);
      const poseKey = screenDir.y < -3 ? `${u.code}_br` : `${u.code}_fr`;
      const tex = this.textures[poseKey];
      if (tex && spr.texture !== tex) {
        spr.texture = tex;
      }
      spr.scale.x = screenDir.x < -1 ? -UNIT_BASE_SCALE : UNIT_BASE_SCALE;
      spr.scale.y = UNIT_BASE_SCALE;

      // Stride bob + boot dust while moving
      const isMoving = u.state === 'MOVING' || u.state === 'DASHING';
      const bob = isMoving ? Math.abs(Math.sin(this.clockSec * 16)) * 5.5 : Math.sin(this.clockSec * 2.5 + u.x) * 1.1;
      spr.position.set(iso.x, iso.y - bob);
      spr.zIndex = isoZIndex(u.x, u.y, 10);

      if (isMoving && Math.random() < 0.25) {
        this.particles.push({
          x: iso.x + (Math.random() - 0.5) * 12,
          y: iso.y + 2,
          vx: (Math.random() - 0.5) * 18,
          vy: -10 - Math.random() * 14,
          age: 0,
          duration: 0.35,
          color: u.state === 'DASHING' ? 0x38bdf8 : 0x64748b,
          size: u.state === 'DASHING' ? 3 : 2.2,
        });
      }

      const isSelected = this.phase === 'PLANNING' && this.selectedUnitId === u.id;
      const pulse = 1 + Math.sin(this.clockSec * 5) * 0.05;

      // Soft contact shadow
      this.floorOverlayGfx.ellipse(iso.x, iso.y + 2, 18, 9).fill({ color: 0x04060a, alpha: 0.55 });

      // Crisp 2:1 glowing elliptical floor ring (matching tactical_mockup_isometric_2d.jpg)
      this.floorOverlayGfx
        .ellipse(iso.x, iso.y, isSelected ? 24 * pulse : 21, isSelected ? 12 * pulse : 10.5)
        .fill({ color: colorNum, alpha: isSelected ? 0.24 : 0.12 })
        .stroke({ width: isSelected ? 3.2 : 2.2, color: colorNum, alpha: isSelected ? 0.98 : 0.85 });

      if (isSelected) {
        this.floorOverlayGfx
          .ellipse(iso.x, iso.y, 29 * pulse, 14.5 * pulse)
          .stroke({ width: 1.2, color: 0xffffff, alpha: 0.45 });
      }

      // Compact floor-projected HP bar under unit ring
      const hpRatio = Math.max(0, Math.min(1, u.hp / u.maxHp));
      const barW = 34;
      const barY = iso.y + 13;
      this.floorOverlayGfx
        .rect(iso.x - barW / 2, barY, barW, 4)
        .fill({ color: 0x090d14, alpha: 0.85 })
        .stroke({ width: 1, color: 0x334155, alpha: 0.7 });
      this.floorOverlayGfx
        .rect(iso.x - barW / 2 + 0.5, barY + 0.5, (barW - 1) * hpRatio, 3)
        .fill({ color: colorNum, alpha: 0.95 });

      // Suppressed warning ring
      if (u.suppressed) {
        this.floorOverlayGfx
          .ellipse(iso.x, iso.y, 26, 13)
          .stroke({ width: 2, color: 0xfacc15, alpha: 0.85 });
      }

      // Floor-projected raycast vision cone
      if (this.phase === 'PLANNING') {
        const order = this.orders[u.id];
        if (u.team === 'PLAYER' && order) {
          const endPt =
            order.waypoints.length > 0
              ? order.waypoints[order.waypoints.length - 1]
              : { x: u.x, y: u.y };
          const aimAng = order.aimAngleRad ?? u.rot;
          const halfCone =
            u.weapon.coneHalfDeg + STANCE_CONFIGS[order.stance].cone_bonus_deg;
          const coneRange = Math.min(u.weapon.rangeTiles, 6.2);
          this.drawFloorVisionCone(
            this.floorOverlayGfx,
            endPt.x,
            endPt.y,
            aimAng,
            halfCone,
            coneRange,
            colorNum,
            isSelected ? 0.22 : 0.11,
            isSelected ? 0.78 : 0.4
          );
        } else if (u.team === 'ENEMY') {
          // Subtle crimson awareness cone for hostiles
          this.drawFloorVisionCone(
            this.floorOverlayGfx,
            u.x,
            u.y,
            u.rot,
            u.weapon.coneHalfDeg,
            Math.min(u.weapon.rangeTiles, 5.2),
            0xef4444,
            0.09,
            0.34
          );
        }
      } else if (this.phase === 'PLAYBACK') {
        // Live compact vision cone during firefight
        const halfCone =
          u.weapon.coneHalfDeg + STANCE_CONFIGS[u.stance].cone_bonus_deg;
        this.drawFloorVisionCone(
          this.floorOverlayGfx,
          u.x,
          u.y,
          u.rot,
          halfCone,
          Math.min(u.weapon.rangeTiles, 4.5),
          colorNum,
          0.07,
          0.22
        );
      }

      // Mark adjacent HALF_COVER blocks for crisp white shield icons
      if (u.inCover) {
        const cx = Math.floor(u.x);
        const cy = Math.floor(u.y);
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (
              nx >= 0 &&
              ny >= 0 &&
              nx < this.map.width &&
              ny < this.map.height &&
              this.map.tiles[ny][nx] === 'HALF_COVER'
            ) {
              coveredBarricades.add(`${nx},${ny}`);
            }
          }
        }
      }
    }

    // Also show subtle cover shields on central cover blocks during planning (like the mockup!)
    for (let ty = 0; ty < this.map.height; ty++) {
      for (let tx = 0; tx < this.map.width; tx++) {
        if (this.map.tiles[ty][tx] === 'HALF_COVER') {
          const isOccupied = coveredBarricades.has(`${tx},${ty}`);
          if (isOccupied || this.phase === 'PLANNING') {
            this.drawCoverShieldBadge(tx, ty, isOccupied);
          }
        }
      }
    }

    // 4. PLANNING mode waypoint lines, circular nodes, aim handles, and skill previews
    if (this.phase === 'PLANNING') {
      this.drawPlanningOverlays();
    }

    // 5. Update & draw transient combat VFX (tracers, cleaves, grenades, explosions, heals, particles)
    this.updateAndDrawCombatVfx(dt);

    // 6. Warm flickering brazier radial light halos & cyan rune glow
    this.drawAtmosphericLights();
  }

  private drawCoverShieldBadge(tx: number, ty: number, occupied: boolean): void {
    const iso = tileToIso(tx + 0.5, ty + 0.5);
    const g = new Graphics();
    const x = iso.x;
    const y = iso.y - 34;
    const s = occupied ? 1.0 : 0.78;
    const alpha = occupied ? 0.96 : 0.52;

    // Heraldic white tactical shield icon (matching tactical_mockup_isometric_2d.jpg)
    g.poly(
      [
        x,
        y - 10 * s,
        x + 8 * s,
        y - 7 * s,
        x + 7 * s,
        y + 3 * s,
        x,
        y + 10 * s,
        x - 7 * s,
        y + 3 * s,
        x - 8 * s,
        y - 7 * s,
      ],
      true
    )
      .fill({ color: occupied ? 0xf8fafc : 0x94a3b8, alpha })
      .stroke({ width: 2, color: 0x0b0f17, alpha: 0.95 });

    // Split dark right half for crisp contrast
    g.poly(
      [x, y - 8 * s, x + 6 * s, y - 5.5 * s, x + 5 * s, y + 2 * s, x, y + 7.5 * s],
      true
    ).fill({ color: 0x334155, alpha: occupied ? 0.85 : 0.45 });

    this.coverBadgeContainer.addChild(g);
  }

  private drawPlanningOverlays(): void {
    for (const u of this.units) {
      if (u.team !== 'PLAYER' || !u.alive) continue;
      const order = this.orders[u.id];
      if (!order) continue;

      const isSelected = u.id === this.selectedUnitId;
      const colorNum = hexToNum(u.color);
      const startPt = { x: u.x, y: u.y };

      // Draw A* routed floor path
      if (order.waypoints.length > 0 && order.stance !== 'HOLD_COVER') {
        const routed = buildRoutedPath(this.map, startPt, order.waypoints);
        if (routed.length > 0) {
          const startIso = tileToIso(u.x, u.y);
          this.planningGfx.moveTo(startIso.x, startIso.y);
          for (const pt of routed) {
            const pIso = tileToIso(pt.x, pt.y);
            this.planningGfx.lineTo(pIso.x, pIso.y);
          }
          // Outer soft glow line
          this.planningGfx.stroke({
            width: isSelected ? 6 : 4,
            color: colorNum,
            alpha: isSelected ? 0.25 : 0.14,
          });

          // Crisp inner line
          this.planningGfx.moveTo(startIso.x, startIso.y);
          for (const pt of routed) {
            const pIso = tileToIso(pt.x, pt.y);
            this.planningGfx.lineTo(pIso.x, pIso.y);
          }
          this.planningGfx.stroke({
            width: isSelected ? 2.6 : 1.9,
            color: colorNum,
            alpha: isSelected ? 0.95 : 0.65,
          });

          // Circular node markers & arrival times at each user waypoint
          const timing = estimatePathTiming(
            startPt,
            routed,
            u.moveTilesPerSec,
            order.stance,
            order.delaySec
          );
          order.waypoints.forEach((wp) => {
            const wpIso = tileToIso(wp.x, wp.y);
            this.planningGfx
              .ellipse(wpIso.x, wpIso.y, 7, 3.8)
              .fill({ color: 0x0b1018, alpha: 0.95 })
              .stroke({ width: 2.2, color: colorNum, alpha: 0.95 });
          });

          // Arrival timestamp badge at final waypoint
          const lastIso = tileToIso(
            routed[routed.length - 1].x,
            routed[routed.length - 1].y
          );
          const lbl = new Text({
            text: `${timing.totalTimeSec.toFixed(1)}s`,
            style: new TextStyle({
              fontFamily: 'JetBrains Mono, monospace',
              fontSize: 10,
              fontWeight: '600',
              fill: u.color,
              stroke: { color: '#05080d', width: 3 },
            }),
          });
          lbl.anchor.set(0.5, 1);
          lbl.position.set(lastIso.x, lastIso.y - 8);
          this.planningLabels.addChild(lbl);
        }
      }

      // Draw planned skill indicator (locked target)
      const plannedSkillCode = order.skillOrder?.skillCode;
      if (order.skillOrder && plannedSkillCode) {
        const sk = order.skillOrder;
        const endPt =
          order.waypoints.length > 0
            ? order.waypoints[order.waypoints.length - 1]
            : startPt;
        this.drawSkillPreview(u, endPt, { x: sk.targetX, y: sk.targetY }, plannedSkillCode, 0.95);
      }

      // Draw interactive directional aim handle for the selected unit
      if (isSelected && !this.armedSkill) {
        const endPt =
          order.waypoints.length > 0
            ? order.waypoints[order.waypoints.length - 1]
            : startPt;
        const endIso = tileToIso(endPt.x, endPt.y);
        const handleIso = this.getAimHandleWorldPos(u, order);

        this.planningGfx
          .moveTo(endIso.x, endIso.y)
          .lineTo(handleIso.x, handleIso.y)
          .stroke({ width: 2, color: colorNum, alpha: 0.7 });

        this.planningGfx
          .circle(handleIso.x, handleIso.y, 8)
          .fill({ color: 0x0d131d, alpha: 0.95 })
          .stroke({ width: 2.4, color: colorNum, alpha: 1 });
        this.planningGfx.circle(handleIso.x, handleIso.y, 3).fill({ color: 0xffffff, alpha: 0.95 });
      }
    }

    // Live cursor preview when a skill is armed
    if (this.selectedUnitId && this.armedSkill && this.hoverTile) {
      const selUnit = this.units.find((u) => u.id === this.selectedUnitId && u.alive);
      const selOrder = selUnit ? this.orders[selUnit.id] : null;
      if (selUnit && selOrder) {
        const endPt =
          selOrder.waypoints.length > 0
            ? selOrder.waypoints[selOrder.waypoints.length - 1]
            : { x: selUnit.x, y: selUnit.y };
        this.drawSkillPreview(selUnit, endPt, this.hoverTile, this.armedSkill, 0.7);
      }
    }
  }

  private drawSkillPreview(
    unit: UnitState,
    origin: Point2D,
    target: Point2D,
    skillCode: SkillCode,
    alpha: number
  ): void {
    const oIso = tileToIso(origin.x, origin.y);
    const tIso = tileToIso(target.x, target.y);

    if (skillCode === 'FRAG_GRENADE') {
      // Parabolic throw trajectory + isometric blast oval
      const midX = (oIso.x + tIso.x) / 2;
      const midY = (oIso.y + tIso.y) / 2 - 58;
      this.planningGfx
        .moveTo(oIso.x, oIso.y - 24)
        .quadraticCurveTo(midX, midY, tIso.x, tIso.y)
        .stroke({ width: 2.2, color: 0xfb923c, alpha });
      this.drawIsoCircle(this.planningGfx, target.x, target.y, 2.2, 0xfb923c, 0.18 * alpha, alpha, 2);
    } else if (skillCode === 'BLADE_CLEAVE') {
      // Brother Wojtas cyan dash vector + 130° sweeping crescent cleave preview arc!
      const ang = Math.atan2(target.y - origin.y, target.x - origin.x);
      const dist = Math.min(3.2, Math.max(0.5, dist2D(origin.x, origin.y, target.x, target.y) - 0.5));
      const dashX = origin.x + Math.cos(ang) * dist;
      const dashY = origin.y + Math.sin(ang) * dist;
      const dIso = tileToIso(dashX, dashY);

      this.planningGfx
        .moveTo(oIso.x, oIso.y)
        .lineTo(dIso.x, dIso.y)
        .stroke({ width: 3.5, color: 0x38bdf8, alpha: alpha * 0.9 });

      // Sweeping cyan crescent arc projected in isometric space
      this.drawIsometricCleaveArc(
        this.planningGfx,
        dashX,
        dashY,
        ang,
        130,
        2.7,
        0x38bdf8,
        alpha * 0.85,
        0
      );
    } else if (skillCode === 'MED_STIM') {
      this.drawIsoCircle(this.planningGfx, origin.x, origin.y, 3.0, 0x2dd4bf, 0.16 * alpha, alpha, 2);
    } else if (skillCode === 'SUPPRESSIVE_BURST') {
      const ang = Math.atan2(target.y - origin.y, target.x - origin.x);
      this.drawFloorVisionCone(
        this.planningGfx,
        origin.x,
        origin.y,
        ang,
        18,
        Math.min(unit.weapon.rangeTiles, 8.5),
        0x4ade80,
        0.16 * alpha,
        alpha * 0.85
      );
    }
  }

  private drawIsometricCleaveArc(
    gfx: Graphics,
    cx: number,
    cy: number,
    centerAngle: number,
    arcDeg: number,
    radiusTiles: number,
    color: number,
    alpha: number,
    heightOffsetPx = 22
  ): void {
    const halfRad = ((arcDeg / 2) * Math.PI) / 180;
    const steps = 20;
    const outerPts: number[] = [];
    const innerPts: number[] = [];

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = centerAngle - halfRad + t * halfRad * 2;
      const bulge = Math.sin(t * Math.PI); // thick crescent center, tapered tips
      const rOut = radiusTiles;
      const rIn = radiusTiles * (1 - 0.38 * bulge);

      const pOut = tileToIso(cx + Math.cos(a) * rOut, cy + Math.sin(a) * rOut);
      const pIn = tileToIso(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      outerPts.push(pOut.x, pOut.y - heightOffsetPx);
      innerPts.unshift(pIn.x, pIn.y - heightOffsetPx);
    }

    const crescent = [...outerPts, ...innerPts];
    gfx.poly(crescent, true).fill({ color, alpha: alpha * 0.55 });
    gfx.poly(crescent, true).stroke({ width: 2.2, color: 0xe0f2fe, alpha: alpha * 0.95 });
  }

  private updateAndDrawCombatVfx(dt: number): void {
    // 1. Chest-height bullet tracers & star muzzle flashes
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const tr = this.tracers[i];
      tr.age += dt;
      if (tr.age >= tr.duration) {
        this.tracers.splice(i, 1);
        continue;
      }
      const alpha = 1 - tr.age / tr.duration;
      const a = tileToIso(tr.fromX, tr.fromY);
      const b = tileToIso(tr.toX, tr.toY);
      const ay = a.y - 28;
      const by = b.y - 28;

      // Outer tracer glow
      this.vfxGfx
        .moveTo(a.x, ay)
        .lineTo(b.x, by)
        .stroke({ width: tr.isSkill ? 5 : 3.6, color: tr.color, alpha: alpha * 0.45 });
      // White-hot core beam
      this.vfxGfx
        .moveTo(a.x, ay)
        .lineTo(b.x, by)
        .stroke({ width: 1.6, color: 0xfffbeb, alpha: alpha * 0.95 });

      // Muzzle flash star near origin during first 0.08s
      if (tr.age < 0.08) {
        const mx = a.x + (b.x - a.x) * 0.14;
        const my = ay + (by - ay) * 0.14;
        this.vfxGfx.circle(mx, my, 7 * alpha).fill({ color: 0xfef08a, alpha });
        this.vfxGfx.circle(mx, my, 3.5 * alpha).fill({ color: 0xffffff, alpha });
      }
    }

    // 2. Brother Wojtas & Reaver sweeping crescent cleave arcs + dash trail
    for (let i = this.cleaves.length - 1; i >= 0; i--) {
      const cl = this.cleaves[i];
      cl.age += dt;
      if (cl.age >= cl.duration) {
        this.cleaves.splice(i, 1);
        continue;
      }
      const prog = cl.age / cl.duration;
      const alpha = 1 - prog;

      // Dash afterimage streak if dashed
      if (dist2D(cl.fromX, cl.fromY, cl.x, cl.y) > 0.3) {
        const a = tileToIso(cl.fromX, cl.fromY);
        const b = tileToIso(cl.x, cl.y);
        this.vfxGfx
          .moveTo(a.x, a.y - 24)
          .lineTo(b.x, b.y - 24)
          .stroke({ width: 10 * alpha, color: cl.color, alpha: alpha * 0.45 });
      }

      this.drawIsometricCleaveArc(
        this.vfxGfx,
        cl.x,
        cl.y,
        cl.angleRad,
        cl.arcDeg,
        cl.radiusTiles * (0.85 + prog * 0.25),
        cl.color,
        alpha,
        24
      );
    }

    // 3. Parabolic grenade flight arcs
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.age += dt;
      if (g.age >= g.duration) {
        this.grenades.splice(i, 1);
        continue;
      }
      const t = g.age / g.duration;
      const a = tileToIso(g.fromX, g.fromY);
      const b = tileToIso(g.toX, g.toY);
      const gx = a.x + (b.x - a.x) * t;
      const gy = a.y - 24 + (b.y - (a.y - 24)) * t - Math.sin(t * Math.PI) * 72;

      // Ground target warning oval pulsing faster as fuse nears 0
      const pulse = 0.22 + 0.16 * Math.sin(t * 24);
      this.drawIsoCircle(this.vfxLowGfx, g.toX, g.toY, g.radiusTiles, 0xef4444, pulse, 0.85, 1.8);

      // Flying grenade orb
      this.vfxGfx.circle(gx, gy, 5).fill({ color: 0xfb923c, alpha: 1 });
      this.vfxGfx.circle(gx, gy, 2.5).fill({ color: 0xfffbeb, alpha: 1 });
    }

    // 4. Expanding isometric blast ovals
    for (let i = this.explosions.length - 1; i >= 0; i--) {
      const ex = this.explosions[i];
      ex.age += dt;
      if (ex.age >= ex.duration) {
        this.explosions.splice(i, 1);
        continue;
      }
      const p = ex.age / ex.duration;
      const alpha = 1 - p;
      const curR = ex.radiusTiles * (0.3 + p * 0.85);
      this.drawIsoCircle(this.vfxGfx, ex.x, ex.y, curR, 0xf97316, alpha * 0.45, alpha, 3.5);
      this.drawIsoCircle(this.vfxGfx, ex.x, ex.y, curR * 0.55, 0xfef08a, alpha * 0.7, 0, 0);
    }

    // 5. Med-Stim healing wave
    for (let i = this.healWaves.length - 1; i >= 0; i--) {
      const hw = this.healWaves[i];
      hw.age += dt;
      if (hw.age >= hw.duration) {
        this.healWaves.splice(i, 1);
        continue;
      }
      const p = hw.age / hw.duration;
      const alpha = 1 - p;
      this.drawIsoCircle(
        this.vfxLowGfx,
        hw.x,
        hw.y,
        hw.radiusTiles * (0.25 + p * 0.8),
        hw.color,
        alpha * 0.22,
        alpha * 0.95,
        2.6
      );
    }

    // 6. Dust & spark particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.age += dt;
      if (pt.age >= pt.duration) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      const alpha = 1 - pt.age / pt.duration;
      this.vfxGfx.circle(pt.x, pt.y, pt.size * alpha).fill({ color: pt.color, alpha: alpha * 0.85 });
    }

    // 7. Floating damage / COVER / MISS popups
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.age += dt;
      if (pop.age >= pop.duration) {
        this.popupContainer.removeChild(pop.text);
        pop.text.destroy();
        this.popups.splice(i, 1);
        continue;
      }
      const p = pop.age / pop.duration;
      pop.text.position.set(pop.startX, pop.startY - p * 32);
      pop.text.alpha = p < 0.7 ? 1 : 1 - (p - 0.7) / 0.3;
    }
  }

  private drawAtmosphericLights(): void {
    // Flickering warm additive halos around wall braziers
    for (const b of this.brazierLights) {
      const flick = 0.88 + Math.sin(this.clockSec * 9 + b.phase) * 0.08 + Math.cos(this.clockSec * 15 + b.phase) * 0.04;
      this.lightingGfx
        .circle(b.sx, b.sy, 68 * flick)
        .fill({ color: 0xea580c, alpha: 0.11 * flick });
      this.lightingGfx
        .circle(b.sx, b.sy, 32 * flick)
        .fill({ color: 0xfb923c, alpha: 0.17 * flick });
    }

    // Soft pulsing cyan floor rune radiance
    const runePulse = 0.8 + Math.sin(this.clockSec * 2.6) * 0.2;
    for (const r of this.map.runes) {
      const c = tileToIso(r.tx + 0.5, r.ty + 0.5);
      this.lightingGfx
        .ellipse(c.x, c.y, 32, 16)
        .fill({ color: 0x38bdf8, alpha: 0.1 * runePulse });
    }
  }

  public destroy(): void {
    this.destroyed = true;
    window.removeEventListener('resize', this.handleResize);
    if (this.ready) {
      this.app.destroy(true, { children: true });
    }
  }
}
