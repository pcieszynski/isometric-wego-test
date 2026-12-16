export type TileType =
  | 'VOID'
  | 'FLOOR'
  | 'WALL_BACK'
  | 'WALL_CUTAWAY'
  | 'HALF_COVER'
  | 'DOOR_CLOSED';

export type Team = 'PLAYER' | 'ENEMY';

export type Stance = 'ADVANCE' | 'SPRINT' | 'OVERWATCH' | 'HOLD_COVER';

export type SkillCode =
  | 'FRAG_GRENADE'
  | 'BLADE_CLEAVE'
  | 'SUPPRESSIVE_BURST'
  | 'MED_STIM';

export type UnitCode =
  | 'vanguard_rifle'
  | 'sentinel_blade'
  | 'apothecary_medic'
  | 'recon_rifle'
  | 'corrupted_trooper'
  | 'iron_reaver'
  | 'sector_warden';

export interface WeaponSpec {
  type: 'RANGED' | 'MELEE';
  rangeTiles: number;
  coneHalfDeg: number;
  damage: number;
  fireIntervalSec: number;
  baseHitChance: number;
}

export interface SkillSpec {
  code: SkillCode;
  name: string;
  shortName: string;
  cooldownTurns: number;
  radiusTiles?: number;
  dashTiles?: number;
  arcDeg?: number;
  damage?: number;
  healAmount?: number;
  ignoresCover?: boolean;
  clearsSuppression?: boolean;
  fuseSec?: number;
  durationSec?: number;
  suppressionAdd?: number;
  damagePerShot?: number;
  vfxColor?: string;
}

export interface UnitArchetype {
  code: UnitCode;
  name: string;
  role: string;
  team: Team;
  color: string;
  hp: number;
  armor: number;
  moveTilesPerSec: number;
  weapon: WeaponSpec;
  skill?: SkillSpec;
}

export interface UnitState {
  id: string;
  code: UnitCode;
  name: string;
  role: string;
  team: Team;
  color: string;
  x: number;
  y: number;
  rot: number; // radians in flat logical (tx, ty) space
  hp: number;
  maxHp: number;
  armor: number;
  moveTilesPerSec: number;
  weapon: WeaponSpec;
  skill?: SkillSpec;
  skillCooldown: number;
  alive: boolean;
  suppression: number; // 0..100
  suppressedTimer: number;
  inCover: boolean;
  stance: Stance;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface SkillOrder {
  skillCode: SkillCode | null;
  triggerAtWaypointIdx: number;
  targetX: number;
  targetY: number;
}

export interface UnitOrder {
  unitId: string;
  delaySec: 0 | 1 | 2;
  stance: Stance;
  waypoints: Point2D[];
  aimAngleRad: number | null;
  skillOrder: SkillOrder | null;
}

export interface TurnPlan {
  unit_orders: UnitOrder[];
}

export type UnitAnimState =
  | 'IDLE'
  | 'MOVING'
  | 'FIRING'
  | 'MELEE'
  | 'DASHING'
  | 'THROWING'
  | 'HEALING'
  | 'SUPPRESSED'
  | 'DOWN';

export interface UnitTickSnapshot {
  id: string;
  x: number;
  y: number;
  rot: number;
  hp: number;
  alive: boolean;
  suppression: number;
  suppressed: boolean;
  inCover: boolean;
  state: UnitAnimState;
  stance: Stance;
}

export interface TickFrame {
  tick: number;
  timeSec: number;
  units: UnitTickSnapshot[];
  openDoors: string[]; // "tx,ty"
}

export type CombatEventType =
  | 'SHOT'
  | 'HIT'
  | 'MISS'
  | 'COVER_BLOCK'
  | 'MELEE_CLEAVE'
  | 'GRENADE_THROW'
  | 'EXPLOSION'
  | 'HEAL'
  | 'DOOR_OPEN'
  | 'UNIT_DOWN';

export interface CombatEvent {
  tick: number;
  timeSec: number;
  type: CombatEventType;
  actorId?: string;
  targetId?: string;
  fromX?: number;
  fromY?: number;
  toX?: number;
  toY?: number;
  angleRad?: number;
  arcDeg?: number;
  radiusTiles?: number;
  amount?: number;
  color?: string;
  isSkill?: boolean;
  label?: string;
}

export interface TurnReplay {
  turnNumber: number;
  seed: number;
  tickRateHz: 20;
  totalTicks: 100;
  frames: TickFrame[];
  events: CombatEvent[];
  endUnits: UnitState[];
  openDoors: string[];
  outcome: 'ONGOING' | 'VICTORY' | 'DEFEAT';
}

export interface MapBrazier {
  tx: number;
  ty: number;
  wallFace: 'NW' | 'NE';
}

export interface MapRune {
  tx: number;
  ty: number;
  variant: number;
}

export interface DungeonMap {
  name: string;
  width: number;
  height: number;
  tiles: TileType[][]; // tiles[ty][tx]
  braziers: MapBrazier[];
  runes: MapRune[];
  brassTrimTiles: Point2D[];
  playerSpawns: { code: UnitCode; x: number; y: number; rot: number }[];
  enemySpawns: { code: UnitCode; id: string; name: string; x: number; y: number; rot: number }[];
}

export interface StanceConfig {
  speed_mult: number;
  reaction_sec: number;
  accuracy_mult: number;
  cone_bonus_deg: number;
  extra_cover_dr: number;
}

export const STANCE_CONFIGS: Record<Stance, StanceConfig> = {
  ADVANCE: {
    speed_mult: 1.0,
    reaction_sec: 0.35,
    accuracy_mult: 0.9,
    cone_bonus_deg: 0,
    extra_cover_dr: 0,
  },
  SPRINT: {
    speed_mult: 1.55,
    reaction_sec: 0.7,
    accuracy_mult: 0.55,
    cone_bonus_deg: -10,
    extra_cover_dr: 0,
  },
  OVERWATCH: {
    speed_mult: 0.55,
    reaction_sec: 0.18,
    accuracy_mult: 1.15,
    cone_bonus_deg: 15,
    extra_cover_dr: 0,
  },
  HOLD_COVER: {
    speed_mult: 0.0,
    reaction_sec: 0.25,
    accuracy_mult: 1.05,
    cone_bonus_deg: 5,
    extra_cover_dr: 0.15,
  },
};

export const UNIT_ARCHETYPES: Record<UnitCode, UnitArchetype> = {
  vanguard_rifle: {
    code: 'vanguard_rifle',
    name: 'Sgt. Kaelen',
    role: 'Vanguard Rifle',
    team: 'PLAYER',
    color: '#f59e0b',
    hp: 110,
    armor: 15,
    moveTilesPerSec: 2.5,
    weapon: {
      type: 'RANGED',
      rangeTiles: 8.0,
      coneHalfDeg: 36,
      damage: 18,
      fireIntervalSec: 0.45,
      baseHitChance: 0.78,
    },
    skill: {
      code: 'FRAG_GRENADE',
      name: 'Frag Grenade',
      shortName: 'Grenade',
      cooldownTurns: 2,
      radiusTiles: 2.2,
      damage: 55,
      ignoresCover: true,
      fuseSec: 1.0,
      vfxColor: '#fb923c',
    },
  },
  sentinel_blade: {
    code: 'sentinel_blade',
    name: 'Brother Wojtas',
    role: 'Sentinel Blade',
    team: 'PLAYER',
    color: '#38bdf8',
    hp: 135,
    armor: 25,
    moveTilesPerSec: 3.1,
    weapon: {
      type: 'MELEE',
      rangeTiles: 2.6,
      coneHalfDeg: 65,
      damage: 42,
      fireIntervalSec: 0.75,
      baseHitChance: 0.95,
    },
    skill: {
      code: 'BLADE_CLEAVE',
      name: 'Aura Cleave',
      shortName: 'Cleave',
      cooldownTurns: 1,
      dashTiles: 3.2,
      arcDeg: 130,
      damage: 68,
      ignoresCover: true,
      vfxColor: '#38bdf8',
    },
  },
  apothecary_medic: {
    code: 'apothecary_medic',
    name: 'Medic Jarek',
    role: 'Apothecary Medic',
    team: 'PLAYER',
    color: '#2dd4bf',
    hp: 100,
    armor: 12,
    moveTilesPerSec: 2.6,
    weapon: {
      type: 'RANGED',
      rangeTiles: 6.5,
      coneHalfDeg: 42,
      damage: 13,
      fireIntervalSec: 0.35,
      baseHitChance: 0.74,
    },
    skill: {
      code: 'MED_STIM',
      name: 'Med-Stim Pulse',
      shortName: 'Med-Stim',
      cooldownTurns: 2,
      radiusTiles: 3.0,
      healAmount: 45,
      clearsSuppression: true,
      vfxColor: '#2dd4bf',
    },
  },
  recon_rifle: {
    code: 'recon_rifle',
    name: 'Pvt. Thorne',
    role: 'Recon Rifle',
    team: 'PLAYER',
    color: '#22c55e',
    hp: 90,
    armor: 10,
    moveTilesPerSec: 2.7,
    weapon: {
      type: 'RANGED',
      rangeTiles: 10.5,
      coneHalfDeg: 28,
      damage: 32,
      fireIntervalSec: 0.95,
      baseHitChance: 0.88,
    },
    skill: {
      code: 'SUPPRESSIVE_BURST',
      name: 'Pinning Fire',
      shortName: 'Pin Fire',
      cooldownTurns: 1,
      durationSec: 2.0,
      suppressionAdd: 75,
      damagePerShot: 14,
      vfxColor: '#4ade80',
    },
  },
  corrupted_trooper: {
    code: 'corrupted_trooper',
    name: 'Void Trooper',
    role: 'Hostile Rifle',
    team: 'ENEMY',
    color: '#ef4444',
    hp: 85,
    armor: 10,
    moveTilesPerSec: 2.3,
    weapon: {
      type: 'RANGED',
      rangeTiles: 7.5,
      coneHalfDeg: 38,
      damage: 16,
      fireIntervalSec: 0.55,
      baseHitChance: 0.7,
    },
  },
  iron_reaver: {
    code: 'iron_reaver',
    name: 'Crimson Reaver',
    role: 'Hostile Berserker',
    team: 'ENEMY',
    color: '#f43f5e',
    hp: 115,
    armor: 20,
    moveTilesPerSec: 2.9,
    weapon: {
      type: 'MELEE',
      rangeTiles: 2.2,
      coneHalfDeg: 60,
      damage: 34,
      fireIntervalSec: 0.8,
      baseHitChance: 0.9,
    },
  },
  sector_warden: {
    code: 'sector_warden',
    name: 'Citadel Warden',
    role: 'Elite Commander',
    team: 'ENEMY',
    color: '#dc2626',
    hp: 165,
    armor: 28,
    moveTilesPerSec: 2.0,
    weapon: {
      type: 'RANGED',
      rangeTiles: 9.0,
      coneHalfDeg: 45,
      damage: 22,
      fireIntervalSec: 0.45,
      baseHitChance: 0.76,
    },
  },
};
