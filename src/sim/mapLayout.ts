import { DungeonMap, TileType, UnitState, UNIT_ARCHETYPES } from './types';

/**
 * Obsidian Citadel Corridor — Sector 04 (20x14 Isometric Temple-Ship Hall)
 *
 * Orientation in 2:1 isometric projection:
 *   - Decreasing tx -> North-West (up-left, back wall)
 *   - Decreasing ty -> North-East (up-right, back wall)
 *   - Increasing tx -> South-East (down-right, foreground cutaway wall)
 *   - Increasing ty -> South-West (down-left, foreground cutaway wall)
 *
 * Layout:
 *   - South-West Entry Hall (tx 2..6, ty 7..12): Player squad starting staging area
 *     with glowing cyan floor runes & warm brazier on the NW back wall.
 *   - Central Breach Hall (tx 7..12, ty 5..11): Choke point framed by waist-high
 *     stone barricades (HALF_COVER), brass floor inlays, and an angled doorway.
 *   - North-West Side Bypass Hall (tx 5..12, ty 1..4): Narrow flanking corridor
 *     gated by a brass-framed blast door (DOOR_CLOSED) that opens on breach.
 *   - North-East Inner Sanctum (tx 13..18, ty 1..9): Command chamber anchored by
 *     Citadel Warden, Crimson Reaver, and 2 Void Troopers behind stone cover.
 */
const RAW_GRID: string[] = [
  //01234567890123456789  (tx = 0..19)
  '....BBBBBBBBBBBBBBBB', // ty = 0  (NE Back Wall)
  '....B......B.......C', // ty = 1  (Bypass + Sanctum top; SE edge cutaway)
  '....B..H...D...H...C', // ty = 2  (Bypass doorway + Sanctum cover)
  '....B......B.......C', // ty = 3
  '....BBBB.BBB.......C', // ty = 4  (Interior divider with breach gap)
  '.BBBB......B..H....C', // ty = 5  (NW Back Wall + Sanctum flank)
  '.B.........D.......C', // ty = 6  (Central doorway + corridor)
  '.B.....H...B.......C', // ty = 7  (Main choke barricade)
  '.B.........H....H..C', // ty = 8  (Central cover + Sanctum cover)
  '.B....H............C', // ty = 9  (Entry cover + Sanctum cutaway)
  '.B........H...CCCCCC', // ty = 10 (South foreground cutaway)
  '.B............C.....', // ty = 11 (SW entry hall)
  '.B.....H......C.....', // ty = 12 (SW entry lower cover)
  '.CCCCCCCCCCCCCC.....', // ty = 13 (SW foreground cutaway wall)
];

const CHAR_TO_TILE: Record<string, TileType> = {
  ' ': 'VOID',
  '.': 'FLOOR',
  B: 'WALL_BACK',
  C: 'WALL_CUTAWAY',
  H: 'HALF_COVER',
  D: 'DOOR_CLOSED',
};

function parseMapGrid(): TileType[][] {
  const height = RAW_GRID.length;
  const width = RAW_GRID[0].length;
  const tiles: TileType[][] = [];

  for (let ty = 0; ty < height; ty++) {
    const row: TileType[] = [];
    for (let tx = 0; tx < width; tx++) {
      const ch = RAW_GRID[ty][tx];
      // Outside the corridor silhouette (left of outer walls or right of cutaways)
      let tile = CHAR_TO_TILE[ch] ?? 'VOID';
      if (ch === '.') {
        if (ty <= 4 && tx < 4) tile = 'VOID';
        else if (ty >= 5 && tx < 1) tile = 'VOID';
        else if (ty >= 11 && tx > 14) tile = 'VOID';
      }
      row.push(tile);
    }
    tiles.push(row);
  }
  return tiles;
}

export function createSector04Map(): DungeonMap {
  const tiles = parseMapGrid();
  const height = tiles.length;
  const width = tiles[0].length;

  return {
    name: 'Obsidian Citadel Corridor — Sector 04',
    width,
    height,
    tiles,
    braziers: [
      { tx: 1, ty: 8, wallFace: 'NW' },
      { tx: 4, ty: 2, wallFace: 'NW' },
      { tx: 8, ty: 0, wallFace: 'NE' },
      { tx: 15, ty: 0, wallFace: 'NE' },
      { tx: 11, ty: 4, wallFace: 'NE' },
    ],
    runes: [
      { tx: 3, ty: 9, variant: 0 },
      { tx: 4, ty: 10, variant: 1 },
      { tx: 7, ty: 9, variant: 2 },
      { tx: 9, ty: 8, variant: 0 },
      { tx: 13, ty: 6, variant: 1 },
      { tx: 15, ty: 4, variant: 2 },
    ],
    brassTrimTiles: [
      { x: 5, y: 8 },
      { x: 6, y: 8 },
      { x: 8, y: 7 },
      { x: 9, y: 7 },
      { x: 10, y: 7 },
      { x: 12, y: 6 },
      { x: 13, y: 6 },
      { x: 14, y: 5 },
    ],
    // Player squad enters from the SW hall, facing NE/E toward the central choke
    playerSpawns: [
      { code: 'vanguard_rifle', x: 3.5, y: 10.5, rot: -0.35 },
      { code: 'sentinel_blade', x: 5.5, y: 8.5, rot: -0.25 },
      { code: 'apothecary_medic', x: 3.5, y: 8.5, rot: -0.2 },
      { code: 'recon_rifle', x: 4.5, y: 11.5, rot: -0.4 },
    ],
    // 2 Void Troopers, 1 Crimson Reaver, 1 Citadel Warden in central/NE chamber
    enemySpawns: [
      {
        code: 'corrupted_trooper',
        id: 'enemy_trooper_1',
        name: 'Void Trooper Alpha',
        x: 11.5,
        y: 8.5,
        rot: Math.PI - 0.15,
      },
      {
        code: 'corrupted_trooper',
        id: 'enemy_trooper_2',
        name: 'Void Trooper Beta',
        x: 13.5,
        y: 3.5,
        rot: Math.PI + 0.2,
      },
      {
        code: 'iron_reaver',
        id: 'enemy_reaver_1',
        name: 'Crimson Reaver',
        x: 12.5,
        y: 6.5,
        rot: Math.PI,
      },
      {
        code: 'sector_warden',
        id: 'enemy_warden_1',
        name: 'Citadel Warden',
        x: 16.5,
        y: 5.5,
        rot: Math.PI + 0.1,
      },
    ],
  };
}

export function createInitialUnits(map: DungeonMap): UnitState[] {
  const units: UnitState[] = [];

  map.playerSpawns.forEach((sp, idx) => {
    const arch = UNIT_ARCHETYPES[sp.code];
    units.push({
      id: `player_${idx + 1}`,
      code: arch.code,
      name: arch.name,
      role: arch.role,
      team: 'PLAYER',
      color: arch.color,
      x: sp.x,
      y: sp.y,
      rot: sp.rot,
      hp: arch.hp,
      maxHp: arch.hp,
      armor: arch.armor,
      moveTilesPerSec: arch.moveTilesPerSec,
      weapon: { ...arch.weapon },
      skill: arch.skill ? { ...arch.skill } : undefined,
      skillCooldown: 0,
      alive: true,
      suppression: 0,
      suppressedTimer: 0,
      inCover: false,
      stance: arch.code === 'sentinel_blade' ? 'ADVANCE' : 'OVERWATCH',
    });
  });

  map.enemySpawns.forEach((sp) => {
    const arch = UNIT_ARCHETYPES[sp.code];
    units.push({
      id: sp.id,
      code: arch.code,
      name: sp.name,
      role: arch.role,
      team: 'ENEMY',
      color: arch.color,
      x: sp.x,
      y: sp.y,
      rot: sp.rot,
      hp: arch.hp,
      maxHp: arch.hp,
      armor: arch.armor,
      moveTilesPerSec: arch.moveTilesPerSec,
      weapon: { ...arch.weapon },
      skill: undefined,
      skillCooldown: 0,
      alive: true,
      suppression: 0,
      suppressedTimer: 0,
      inCover: false,
      stance: arch.code === 'iron_reaver' ? 'ADVANCE' : 'OVERWATCH',
    });
  });

  return units;
}
