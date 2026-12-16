import {
  CombatEvent,
  DungeonMap,
  Point2D,
  STANCE_CONFIGS,
  Stance,
  TickFrame,
  TileType,
  TurnPlan,
  TurnReplay,
  UnitAnimState,
  UnitOrder,
  UnitState,
  UnitTickSnapshot,
} from './types';

export const TICK_RATE_HZ = 20 as const;
export const TOTAL_TICKS = 100 as const;
export const DT = 1 / TICK_RATE_HZ; // 0.05s
export const TURN_DURATION_SEC = TOTAL_TICKS * DT; // 5.0s
export const MAX_TURNS = 4;

const MELEE_LUNGE_RANGE = 2.6;
const MELEE_LUNGE_SPEED_MULT = 2.4;
const MELEE_CLEAVE_ARC_DEG = 120;
const HALF_COVER_BONUS = 0.45;
const DOOR_OPEN_TIME_SEC = 0.4;

/**
 * Deterministic seeded PRNG (mulberry32).
 */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function doorKey(tx: number, ty: number): string {
  return `${tx},${ty}`;
}

export function getTile(map: DungeonMap, tx: number, ty: number): TileType {
  if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) return 'VOID';
  return map.tiles[ty][tx];
}

export function isWalkableTile(
  map: DungeonMap,
  tx: number,
  ty: number,
  _openDoors?: Set<string>
): boolean {
  const tile = getTile(map, tx, ty);
  return tile === 'FLOOR' || tile === 'DOOR_CLOSED';
}

export function blocksLOS(
  map: DungeonMap,
  tx: number,
  ty: number,
  openDoors: Set<string>
): boolean {
  const tile = getTile(map, tx, ty);
  if (tile === 'VOID' || tile === 'WALL_BACK' || tile === 'WALL_CUTAWAY') {
    return true;
  }
  if (tile === 'DOOR_CLOSED' && !openDoors.has(doorKey(tx, ty))) {
    return true;
  }
  return false;
}

export function normalizeAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function angleDiffRad(a: number, b: number): number {
  return Math.abs(normalizeAngle(a - b));
}

export function lerpAngle(from: number, to: number, t: number): number {
  const diff = normalizeAngle(to - from);
  return normalizeAngle(from + diff * t);
}

export function dist2D(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

/**
 * Pure 2D DDA grid line-of-sight raycast in flat logical tile space.
 * Returns true if there is clear LOS between (x0, y0) and (x1, y1).
 */
export function hasLineOfSight(
  map: DungeonMap,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  openDoors: Set<string>
): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const totalDist = Math.hypot(dx, dy);
  if (totalDist < 0.001) return true;

  const dirX = dx / totalDist;
  const dirY = dy / totalDist;

  let tileX = Math.floor(x0);
  let tileY = Math.floor(y0);
  const endTileX = Math.floor(x1);
  const endTileY = Math.floor(y1);

  const stepX = dirX >= 0 ? 1 : -1;
  const stepY = dirY >= 0 ? 1 : -1;

  const tDeltaX = dirX !== 0 ? Math.abs(1 / dirX) : 1e9;
  const tDeltaY = dirY !== 0 ? Math.abs(1 / dirY) : 1e9;

  let tMaxX =
    dirX !== 0
      ? ((dirX > 0 ? tileX + 1 - x0 : x0 - tileX) * tDeltaX)
      : 1e9;
  let tMaxY =
    dirY !== 0
      ? ((dirY > 0 ? tileY + 1 - y0 : y0 - tileY) * tDeltaY)
      : 1e9;

  let steps = 0;
  while (steps < 64) {
    if (tileX === endTileX && tileY === endTileY) return true;

    if (tMaxX < tMaxY) {
      if (tMaxX > totalDist) return true;
      tileX += stepX;
      tMaxX += tDeltaX;
    } else {
      if (tMaxY > totalDist) return true;
      tileY += stepY;
      tMaxY += tDeltaY;
    }

    if (blocksLOS(map, tileX, tileY, openDoors)) {
      return false;
    }
    steps++;
  }
  return true;
}

/**
 * Casts a single ray in flat 2D logical tile space for floor-projected vision cones.
 * Returns the exact hit point (tile coordinates) where the ray stops (wall/closed door or maxDist).
 */
export function castVisionRay(
  map: DungeonMap,
  originX: number,
  originY: number,
  angleRad: number,
  maxDist: number,
  openDoors: Set<string>
): Point2D {
  const dirX = Math.cos(angleRad);
  const dirY = Math.sin(angleRad);

  let tileX = Math.floor(originX);
  let tileY = Math.floor(originY);

  const stepX = dirX >= 0 ? 1 : -1;
  const stepY = dirY >= 0 ? 1 : -1;

  const tDeltaX = Math.abs(dirX) > 1e-6 ? Math.abs(1 / dirX) : 1e9;
  const tDeltaY = Math.abs(dirY) > 1e-6 ? Math.abs(1 / dirY) : 1e9;

  let tMaxX =
    Math.abs(dirX) > 1e-6
      ? (dirX > 0 ? tileX + 1 - originX : originX - tileX) * tDeltaX
      : 1e9;
  let tMaxY =
    Math.abs(dirY) > 1e-6
      ? (dirY > 0 ? tileY + 1 - originY : originY - tileY) * tDeltaY
      : 1e9;

  let dist = 0;
  for (let i = 0; i < 64; i++) {
    if (tMaxX < tMaxY) {
      dist = tMaxX;
      tileX += stepX;
      tMaxX += tDeltaX;
    } else {
      dist = tMaxY;
      tileY += stepY;
      tMaxY += tDeltaY;
    }

    if (dist >= maxDist) {
      return {
        x: originX + dirX * maxDist,
        y: originY + dirY * maxDist,
      };
    }

    if (blocksLOS(map, tileX, tileY, openDoors)) {
      return {
        x: originX + dirX * dist,
        y: originY + dirY * dist,
      };
    }
  }

  return {
    x: originX + dirX * maxDist,
    y: originY + dirY * maxDist,
  };
}

/**
 * Checks if a unit at (ux, uy) is adjacent to any HALF_COVER tile.
 */
export function isNearHalfCover(map: DungeonMap, ux: number, uy: number): boolean {
  const cx = Math.floor(ux);
  const cy = Math.floor(uy);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      if (getTile(map, cx + dx, cy + dy) === 'HALF_COVER') {
        const coverCenterX = cx + dx + 0.5;
        const coverCenterY = cy + dy + 0.5;
        if (dist2D(ux, uy, coverCenterX, coverCenterY) <= 1.38) {
          return true;
        }
      }
    }
  }
  return false;
}

/**
 * Checks if a defender at (defX, defY) receives directional half-cover against an attacker at (attX, attY).
 */
export function hasDirectionalHalfCover(
  map: DungeonMap,
  attX: number,
  attY: number,
  defX: number,
  defY: number
): boolean {
  const toAttX = attX - defX;
  const toAttY = attY - defY;
  const distToAtt = Math.hypot(toAttX, toAttY);
  if (distToAtt < 1.2) return false; // point-blank flanks cover
  const dirX = toAttX / distToAtt;
  const dirY = toAttY / distToAtt;

  const cx = Math.floor(defX);
  const cy = Math.floor(defY);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      if (getTile(map, cx + dx, cy + dy) === 'HALF_COVER') {
        const covX = cx + dx + 0.5;
        const covY = cy + dy + 0.5;
        const dCov = dist2D(defX, defY, covX, covY);
        if (dCov <= 1.38) {
          const toCovX = (covX - defX) / Math.max(0.001, dCov);
          const toCovY = (covY - defY) / Math.max(0.001, dCov);
          const dot = toCovX * dirX + toCovY * dirY;
          if (dot > 0.15) return true;
        }
      }
    }
  }
  return false;
}

/**
 * Grid A* pathfinding in flat 2D logical tile coordinates (8-directional with corner-cut prevention).
 * Returns tile-center waypoints starting after the start tile.
 */
export function findPathAStar(
  map: DungeonMap,
  startX: number,
  startY: number,
  goalX: number,
  goalY: number
): Point2D[] {
  const sx = Math.max(0, Math.min(map.width - 1, Math.floor(startX)));
  const sy = Math.max(0, Math.min(map.height - 1, Math.floor(startY)));
  let gx = Math.max(0, Math.min(map.width - 1, Math.floor(goalX)));
  let gy = Math.max(0, Math.min(map.height - 1, Math.floor(goalY)));

  if (!isWalkableTile(map, gx, gy)) {
    // Snap to closest walkable neighbor
    let bestD = 999;
    let bestPt: Point2D | null = null;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = gx + dx;
        const ny = gy + dy;
        if (isWalkableTile(map, nx, ny)) {
          const d = dist2D(goalX, goalY, nx + 0.5, ny + 0.5);
          if (d < bestD) {
            bestD = d;
            bestPt = { x: nx, y: ny };
          }
        }
      }
    }
    if (!bestPt) return [];
    gx = bestPt.x;
    gy = bestPt.y;
  }

  if (sx === gx && sy === gy) {
    return [{ x: gx + 0.5, y: gy + 0.5 }];
  }

  const key = (x: number, y: number) => y * map.width + x;
  const startK = key(sx, sy);
  const goalK = key(gx, gy);

  const openSet = new Set<number>([startK]);
  const closedSet = new Set<number>();
  const cameFrom = new Map<number, number>();
  const gScore = new Map<number, number>([[startK, 0]]);
  const fScore = new Map<number, number>([[startK, Math.hypot(gx - sx, gy - sy)]]);

  const dirs = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, 1.414],
    [-1, 1, 1.414],
    [1, -1, 1.414],
    [-1, -1, 1.414],
  ] as const;

  while (openSet.size > 0) {
    let current = -1;
    let bestF = Infinity;
    for (const k of openSet) {
      const f = fScore.get(k) ?? Infinity;
      if (f < bestF) {
        bestF = f;
        current = k;
      }
    }

    if (current === goalK) {
      const rev: Point2D[] = [];
      let cur: number | undefined = current;
      while (cur !== undefined && cur !== startK) {
        const cx = cur % map.width;
        const cy = Math.floor(cur / map.width);
        rev.push({ x: cx + 0.5, y: cy + 0.5 });
        cur = cameFrom.get(cur);
      }
      rev.reverse();
      return simplifyCollinearPath(rev);
    }

    openSet.delete(current);
    closedSet.add(current);

    const cx = current % map.width;
    const cy = Math.floor(current / map.width);
    const curG = gScore.get(current) ?? Infinity;

    for (const [dx, dy, cost] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (!isWalkableTile(map, nx, ny)) continue;

      // Prevent diagonal corner clipping through walls or cover
      if (dx !== 0 && dy !== 0) {
        if (!isWalkableTile(map, cx + dx, cy) || !isWalkableTile(map, cx, cy + dy)) {
          continue;
        }
      }

      const nk = key(nx, ny);
      if (closedSet.has(nk)) continue;

      const tentativeG = curG + cost;
      if (tentativeG < (gScore.get(nk) ?? Infinity)) {
        cameFrom.set(nk, current);
        gScore.set(nk, tentativeG);
        fScore.set(nk, tentativeG + Math.hypot(gx - nx, gy - ny));
        openSet.add(nk);
      }
    }
  }

  return [];
}

function simplifyCollinearPath(pts: Point2D[]): Point2D[] {
  if (pts.length <= 2) return pts;
  const out: Point2D[] = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const prev = out[out.length - 1];
    const cur = pts[i];
    const next = pts[i + 1];
    const dx1 = cur.x - prev.x;
    const dy1 = cur.y - prev.y;
    const dx2 = next.x - cur.x;
    const dy2 = next.y - cur.y;
    const cross = Math.abs(dx1 * dy2 - dy1 * dx2);
    if (cross > 0.01) {
      out.push(cur);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/**
 * Expands a player's high-level waypoints (up to 4) into a collision-free A* polyline.
 */
export function buildRoutedPath(
  map: DungeonMap,
  start: Point2D,
  waypoints: Point2D[]
): Point2D[] {
  if (waypoints.length === 0) return [];
  const full: Point2D[] = [];
  let cur = start;
  for (const wp of waypoints) {
    const seg = findPathAStar(map, cur.x, cur.y, wp.x, wp.y);
    for (const pt of seg) {
      const prev = full[full.length - 1];
      if (!prev || dist2D(prev.x, prev.y, pt.x, pt.y) > 0.05) {
        full.push(pt);
      }
    }
    if (seg.length > 0) {
      cur = seg[seg.length - 1];
    }
  }
  return full;
}

/**
 * Estimates arrival times for a unit's planned path (used in planning HUD & floor node labels).
 */
export function estimatePathTiming(
  start: Point2D,
  routedPath: Point2D[],
  moveTilesPerSec: number,
  stance: Stance,
  delaySec: number
): { points: { x: number; y: number; timeSec: number }[]; totalTimeSec: number } {
  const speed = moveTilesPerSec * STANCE_CONFIGS[stance].speed_mult;
  const points: { x: number; y: number; timeSec: number }[] = [];
  let t = delaySec;
  let cur = start;

  if (speed <= 0.001) {
    return { points, totalTimeSec: delaySec };
  }

  for (const pt of routedPath) {
    const d = dist2D(cur.x, cur.y, pt.x, pt.y);
    t += d / speed;
    points.push({ x: pt.x, y: pt.y, timeSec: Math.min(TURN_DURATION_SEC, t) });
    cur = pt;
  }

  return { points, totalTimeSec: Math.min(TURN_DURATION_SEC, t) };
}

/**
 * Creates sensible default opening orders for the player squad so the first turn is immediately clear & exciting.
 */
export function createDefaultPlayerPlan(
  map: DungeonMap,
  units: UnitState[]
): Record<string, UnitOrder> {
  const orders: Record<string, UnitOrder> = {};
  const enemies = units.filter((u) => u.team === 'ENEMY' && u.alive);

  for (const u of units) {
    if (u.team !== 'PLAYER') continue;
    let aimAngle = u.rot;
    if (enemies.length > 0) {
      let nearest = enemies[0];
      let bestD = Infinity;
      for (const e of enemies) {
        const d = dist2D(u.x, u.y, e.x, e.y);
        if (d < bestD) {
          bestD = d;
          nearest = e;
        }
      }
      aimAngle = Math.atan2(nearest.y - u.y, nearest.x - u.x);
    }

    orders[u.id] = {
      unitId: u.id,
      delaySec: 0,
      stance: u.code === 'sentinel_blade' ? 'ADVANCE' : 'OVERWATCH',
      waypoints: [],
      aimAngleRad: aimAngle,
      skillOrder: null,
    };
  }

  // On turn 1 (if units are at spawn), pre-plot an inspiring default tactical setup?
  // Keep waypoints empty so player has clean control, except facing toward the breach!
  void map;
  return orders;
}

/**
 * Generates deterministic tactical orders for the Enemy AI based on archetype behaviors.
 */
export function generateEnemyPlan(
  map: DungeonMap,
  units: UnitState[],
  openDoors: Set<string>,
  seed: number,
  turnNumber: number
): TurnPlan {
  const rng = mulberry32(seed ^ (turnNumber * 7919) ^ 0x51a9c3);
  const players = units.filter((u) => u.team === 'PLAYER' && u.alive);
  const enemies = units.filter((u) => u.team === 'ENEMY' && u.alive);
  const unit_orders: UnitOrder[] = [];

  if (players.length === 0) return { unit_orders };

  const coverSpots: Point2D[] = [];
  for (let ty = 1; ty < map.height - 1; ty++) {
    for (let tx = 1; tx < map.width - 1; tx++) {
      if (getTile(map, tx, ty) === 'FLOOR' && isNearHalfCover(map, tx + 0.5, ty + 0.5)) {
        coverSpots.push({ x: tx + 0.5, y: ty + 0.5 });
      }
    }
  }

  for (const enemy of enemies) {
    // Pick nearest living player
    let target = players[0];
    let bestD = Infinity;
    for (const p of players) {
      const d = dist2D(enemy.x, enemy.y, p.x, p.y);
      if (d < bestD) {
        bestD = d;
        target = p;
      }
    }

    const angleToTarget = Math.atan2(target.y - enemy.y, target.x - enemy.x);

    if (enemy.code === 'iron_reaver') {
      // Waits briefly behind flank cover on turn 1, then charges nearest exposed player
      const delaySec: 0 | 1 | 2 = turnNumber === 1 && bestD > 5 ? 1 : 0;
      const goalX = Math.max(2.5, Math.min(map.width - 2.5, target.x + (rng() - 0.5) * 1.0));
      const goalY = Math.max(2.5, Math.min(map.height - 2.5, target.y + (rng() - 0.5) * 1.0));
      unit_orders.push({
        unitId: enemy.id,
        delaySec,
        stance: bestD > 5.5 ? 'SPRINT' : 'ADVANCE',
        waypoints: [{ x: goalX, y: goalY }],
        aimAngleRad: angleToTarget,
        skillOrder: null,
      });
    } else if (enemy.code === 'sector_warden') {
      // Anchors the inner NE sanctum chamber behind cover, stepping into LOS if blocked
      const hasLosNow = hasLineOfSight(map, enemy.x, enemy.y, target.x, target.y, openDoors);
      let wp: Point2D[] = [];
      let stance: Stance = 'HOLD_COVER';

      if (!hasLosNow || bestD > enemy.weapon.rangeTiles - 0.5) {
        // Find sanctum cover tile closer to player (tx >= 12)
        let bestSpot: Point2D | null = null;
        let bestScore = -999;
        for (const spot of coverSpots) {
          if (spot.x < 12) continue;
          const dEnemy = dist2D(enemy.x, enemy.y, spot.x, spot.y);
          const dPlayer = dist2D(target.x, target.y, spot.x, spot.y);
          if (dEnemy > 5.5) continue;
          const losBonus = hasLineOfSight(map, spot.x, spot.y, target.x, target.y, openDoors)
            ? 10
            : 0;
          const score = losBonus - Math.abs(dPlayer - 6.5) - dEnemy * 0.4;
          if (score > bestScore) {
            bestScore = score;
            bestSpot = spot;
          }
        }
        if (bestSpot) {
          wp = [bestSpot];
          stance = 'OVERWATCH';
        } else {
          wp = [{ x: Math.max(12.5, target.x + 3.5), y: target.y }];
          stance = 'ADVANCE';
        }
      }

      const endPos = wp.length > 0 ? wp[wp.length - 1] : { x: enemy.x, y: enemy.y };
      unit_orders.push({
        unitId: enemy.id,
        delaySec: 0,
        stance,
        waypoints: wp,
        aimAngleRad: Math.atan2(target.y - endPos.y, target.x - endPos.x),
        skillOrder: null,
      });
    } else {
      // Void Trooper: takes HALF_COVER behind barricades and sets OVERWATCH toward main corridor
      let bestSpot: Point2D | null = null;
      let bestScore = -999;
      for (const spot of coverSpots) {
        const dEnemy = dist2D(enemy.x, enemy.y, spot.x, spot.y);
        const dPlayer = dist2D(target.x, target.y, spot.x, spot.y);
        if (dEnemy > 6.0 || dPlayer < 3.0) continue;
        const losBonus = hasLineOfSight(map, spot.x, spot.y, target.x, target.y, openDoors)
          ? 8
          : 0;
        const covBonus = hasDirectionalHalfCover(map, target.x, target.y, spot.x, spot.y)
          ? 6
          : 0;
        const jitter = rng() * 1.5;
        const score = losBonus + covBonus - Math.abs(dPlayer - 5.5) - dEnemy * 0.5 + jitter;
        if (score > bestScore) {
          bestScore = score;
          bestSpot = spot;
        }
      }

      const wp: Point2D[] =
        bestSpot && dist2D(enemy.x, enemy.y, bestSpot.x, bestSpot.y) > 0.8 ? [bestSpot] : [];
      const endPos = wp.length > 0 ? wp[wp.length - 1] : { x: enemy.x, y: enemy.y };

      unit_orders.push({
        unitId: enemy.id,
        delaySec: 0,
        stance: wp.length > 0 ? 'OVERWATCH' : 'HOLD_COVER',
        waypoints: wp,
        aimAngleRad: Math.atan2(target.y - endPos.y, target.x - endPos.x),
        skillOrder: null,
      });
    }
  }

  return { unit_orders };
}

/**
 * Generates smart tactical player bot orders for the 100x Monte Carlo headless balance test.
 */
export function generatePlayerBotPlan(
  map: DungeonMap,
  units: UnitState[],
  openDoors: Set<string>,
  seed: number,
  turnNumber: number
): TurnPlan {
  const rng = mulberry32(seed ^ (turnNumber * 3571) ^ 0x1b873593);
  const players = units.filter((u) => u.team === 'PLAYER' && u.alive);
  const enemies = units.filter((u) => u.team === 'ENEMY' && u.alive);
  const unit_orders: UnitOrder[] = [];

  if (enemies.length === 0) return { unit_orders };

  const coverSpots: Point2D[] = [];
  for (let ty = 1; ty < map.height - 1; ty++) {
    for (let tx = 1; tx < map.width - 1; tx++) {
      if (getTile(map, tx, ty) === 'FLOOR' && isNearHalfCover(map, tx + 0.5, ty + 0.5)) {
        coverSpots.push({ x: tx + 0.5, y: ty + 0.5 });
      }
    }
  }

  for (const p of players) {
    // Nearest living enemy
    let target = enemies[0];
    let bestD = Infinity;
    for (const e of enemies) {
      const d = dist2D(p.x, p.y, e.x, e.y);
      if (d < bestD) {
        bestD = d;
        target = e;
      }
    }

    const angleToTarget = Math.atan2(target.y - p.y, target.x - p.x);

    if (p.code === 'sentinel_blade') {
      // Brother Wojtas: aggressively advances/sprints & triggers Aura Cleave when near hostiles!
      const useCleave = p.skillCooldown === 0 && bestD <= 6.2;
      const wp: Point2D[] = [
        {
          x: Math.max(1.5, Math.min(map.width - 1.5, target.x - Math.cos(angleToTarget) * 0.9)),
          y: Math.max(1.5, Math.min(map.height - 1.5, target.y - Math.sin(angleToTarget) * 0.9)),
        },
      ];
      unit_orders.push({
        unitId: p.id,
        delaySec: 0,
        stance: bestD > 5.0 ? 'SPRINT' : 'ADVANCE',
        waypoints: wp,
        aimAngleRad: angleToTarget,
        skillOrder: useCleave
          ? {
              skillCode: 'BLADE_CLEAVE',
              triggerAtWaypointIdx: 0,
              targetX: target.x,
              targetY: target.y,
            }
          : null,
      });
    } else if (p.code === 'apothecary_medic') {
      // Medic Jarek: stays near wounded allies, uses Med-Stim Pulse if any ally < 75% HP
      const wounded = players.find((a) => a.hp < a.maxHp * 0.78);
      const useHeal = p.skillCooldown === 0 && !!wounded;
      let wp: Point2D[] = [];
      if (wounded && dist2D(p.x, p.y, wounded.x, wounded.y) > 2.4) {
        wp = [{ x: wounded.x, y: wounded.y }];
      } else if (bestD > 6.0) {
        wp = [{ x: (p.x + target.x) * 0.5, y: (p.y + target.y) * 0.5 }];
      }
      const endPos = wp.length > 0 ? wp[0] : { x: p.x, y: p.y };
      unit_orders.push({
        unitId: p.id,
        delaySec: 0,
        stance: 'ADVANCE',
        waypoints: wp,
        aimAngleRad: Math.atan2(target.y - endPos.y, target.x - endPos.x),
        skillOrder: useHeal && wounded
          ? {
              skillCode: 'MED_STIM',
              triggerAtWaypointIdx: 0,
              targetX: wounded.x,
              targetY: wounded.y,
            }
          : null,
      });
    } else if (p.code === 'vanguard_rifle') {
      // Sgt. Kaelen: pushes forward to cover and lobs Frag Grenade at grouped/covered enemy
      let bestSpot: Point2D | null = null;
      let bestScore = -999;
      for (const spot of coverSpots) {
        const dp = dist2D(p.x, p.y, spot.x, spot.y);
        const de = dist2D(target.x, target.y, spot.x, spot.y);
        if (dp > 7.0 || de < 2.5) continue;
        const los = hasLineOfSight(map, spot.x, spot.y, target.x, target.y, openDoors) ? 8 : 0;
        const score = los - Math.abs(de - 5.2) - dp * 0.35 + rng();
        if (score > bestScore) {
          bestScore = score;
          bestSpot = spot;
        }
      }
      const wp = bestSpot ? [bestSpot] : [{ x: (p.x + target.x) * 0.55, y: (p.y + target.y) * 0.55 }];
      const endPos = wp[0];
      const useNade = p.skillCooldown === 0 && dist2D(endPos.x, endPos.y, target.x, target.y) <= 7.8;
      unit_orders.push({
        unitId: p.id,
        delaySec: 0,
        stance: 'ADVANCE',
        waypoints: wp,
        aimAngleRad: Math.atan2(target.y - endPos.y, target.x - endPos.x),
        skillOrder: useNade
          ? {
              skillCode: 'FRAG_GRENADE',
              triggerAtWaypointIdx: 0,
              targetX: target.x,
              targetY: target.y,
            }
          : null,
      });
    } else {
      // Pvt. Thorne (Recon Rifle): grabs sniper sightline behind cover and uses Pinning Fire
      let bestSpot: Point2D | null = null;
      let bestScore = -999;
      for (const spot of coverSpots) {
        const dp = dist2D(p.x, p.y, spot.x, spot.y);
        const de = dist2D(target.x, target.y, spot.x, spot.y);
        if (dp > 7.5 || de < 4.0) continue;
        const los = hasLineOfSight(map, spot.x, spot.y, target.x, target.y, openDoors) ? 12 : 0;
        const score = los - Math.abs(de - 7.5) - dp * 0.3 + rng();
        if (score > bestScore) {
          bestScore = score;
          bestSpot = spot;
        }
      }
      const wp = bestSpot && dist2D(p.x, p.y, bestSpot.x, bestSpot.y) > 0.7 ? [bestSpot] : [];
      const endPos = wp.length > 0 ? wp[0] : { x: p.x, y: p.y };
      const useBurst = p.skillCooldown === 0 && dist2D(endPos.x, endPos.y, target.x, target.y) <= 9.5;
      unit_orders.push({
        unitId: p.id,
        delaySec: 0,
        stance: wp.length > 0 ? 'ADVANCE' : 'OVERWATCH',
        waypoints: wp,
        aimAngleRad: Math.atan2(target.y - endPos.y, target.x - endPos.x),
        skillOrder: useBurst
          ? {
              skillCode: 'SUPPRESSIVE_BURST',
              triggerAtWaypointIdx: 0,
              targetX: target.x,
              targetY: target.y,
            }
          : null,
      });
    }
  }

  return { unit_orders };
}

interface ActiveGrenade {
  actorId: string;
  team: 'PLAYER' | 'ENEMY';
  fromX: number;
  fromY: number;
  targetX: number;
  targetY: number;
  explodeAtSec: number;
  radiusTiles: number;
  damage: number;
  color: string;
}

interface SimUnitRuntime {
  unit: UnitState;
  order: UnitOrder;
  path: Point2D[];
  pathIdx: number;
  fireCooldown: number;
  reactionTimers: Map<string, number>;
  skillUsed: boolean;
  pinningRemainingSec: number;
  pinningShotTimer: number;
  pinningTargetX: number;
  pinningTargetY: number;
  animState: UnitAnimState;
  animHoldTimer: number;
}

/**
 * Pure deterministic 5.0-second WEGO turn simulator (100 ticks at 20 Hz).
 * Zero React, PixiJS, or DOM dependencies.
 */
export function simulateTurn(params: {
  map: DungeonMap;
  units: UnitState[];
  playerPlan: TurnPlan;
  enemyPlan: TurnPlan;
  openDoors: string[];
  turnNumber: number;
  seed: number;
}): TurnReplay {
  const { map, playerPlan, enemyPlan, turnNumber, seed } = params;
  const rng = mulberry32(seed ^ (turnNumber * 2654435761));
  const openDoorSet = new Set<string>(params.openDoors);
  const doorBreachTimers = new Map<string, number>();

  const orderMap = new Map<string, UnitOrder>();
  for (const o of playerPlan.unit_orders) orderMap.set(o.unitId, o);
  for (const o of enemyPlan.unit_orders) orderMap.set(o.unitId, o);

  const runtimes: SimUnitRuntime[] = params.units.map((u) => {
    const clone: UnitState = {
      ...u,
      weapon: { ...u.weapon },
      skill: u.skill ? { ...u.skill } : undefined,
    };
    const order: UnitOrder = orderMap.get(u.id) ?? {
      unitId: u.id,
      delaySec: 0,
      stance: clone.stance,
      waypoints: [],
      aimAngleRad: clone.rot,
      skillOrder: null,
    };
    clone.stance = order.stance;
    const routed =
      clone.alive && order.stance !== 'HOLD_COVER'
        ? buildRoutedPath(map, { x: clone.x, y: clone.y }, order.waypoints)
        : [];
    return {
      unit: clone,
      order,
      path: routed,
      pathIdx: 0,
      fireCooldown: 0,
      reactionTimers: new Map<string, number>(),
      skillUsed: false,
      pinningRemainingSec: 0,
      pinningShotTimer: 0,
      pinningTargetX: clone.x,
      pinningTargetY: clone.y,
      animState: clone.alive ? 'IDLE' : 'DOWN',
      animHoldTimer: 0,
    };
  });

  const activeGrenades: ActiveGrenade[] = [];
  const events: CombatEvent[] = [];
  const frames: TickFrame[] = [];

  const captureFrame = (tick: number) => {
    const timeSec = Number((tick * DT).toFixed(2));
    const snaps: UnitTickSnapshot[] = runtimes.map((r) => ({
      id: r.unit.id,
      x: Number(r.unit.x.toFixed(3)),
      y: Number(r.unit.y.toFixed(3)),
      rot: Number(r.unit.rot.toFixed(3)),
      hp: Math.max(0, Math.round(r.unit.hp)),
      alive: r.unit.alive,
      suppression: Math.round(r.unit.suppression),
      suppressed: r.unit.suppressedTimer > 0,
      inCover: r.unit.inCover,
      state: r.unit.alive ? r.animState : 'DOWN',
      stance: r.unit.stance,
    }));
    frames.push({
      tick,
      timeSec,
      units: snaps,
      openDoors: Array.from(openDoorSet),
    });
  };

  // Update initial cover flags
  for (const r of runtimes) {
    r.unit.inCover = r.unit.alive && isNearHalfCover(map, r.unit.x, r.unit.y);
  }
  captureFrame(0);

  const applyDamage = (
    targetRt: SimUnitRuntime,
    rawDmg: number,
    ignoresCover: boolean,
    attackerRt: SimUnitRuntime | null,
    tick: number,
    timeSec: number,
    label?: string
  ) => {
    if (!targetRt.unit.alive) return;
    const armorMult = 1 - targetRt.unit.armor / (targetRt.unit.armor + 100);
    const holdCoverDr =
      !ignoresCover && targetRt.unit.stance === 'HOLD_COVER' && targetRt.unit.inCover
        ? STANCE_CONFIGS.HOLD_COVER.extra_cover_dr
        : 0;
    const dmg = Math.max(1, Math.round(rawDmg * armorMult * (1 - holdCoverDr)));
    targetRt.unit.hp = Math.max(0, targetRt.unit.hp - dmg);

    events.push({
      tick,
      timeSec,
      type: 'HIT',
      actorId: attackerRt?.unit.id,
      targetId: targetRt.unit.id,
      fromX: attackerRt?.unit.x,
      fromY: attackerRt?.unit.y,
      toX: targetRt.unit.x,
      toY: targetRt.unit.y,
      amount: dmg,
      color: attackerRt?.unit.color ?? '#f97316',
      label,
    });

    if (targetRt.unit.hp <= 0) {
      targetRt.unit.alive = false;
      targetRt.animState = 'DOWN';
      events.push({
        tick,
        timeSec,
        type: 'UNIT_DOWN',
        actorId: attackerRt?.unit.id,
        targetId: targetRt.unit.id,
        toX: targetRt.unit.x,
        toY: targetRt.unit.y,
        color: targetRt.unit.color,
      });
    }
  };

  const addSuppression = (targetRt: SimUnitRuntime, amount: number) => {
    if (!targetRt.unit.alive) return;
    targetRt.unit.suppression = Math.min(100, targetRt.unit.suppression + amount);
    if (targetRt.unit.suppression >= 50) {
      targetRt.unit.suppressedTimer = 1.5;
    }
  };

  for (let tick = 1; tick <= TOTAL_TICKS; tick++) {
    const timeSec = Number((tick * DT).toFixed(2));

    // 1. Update active grenades
    for (let i = activeGrenades.length - 1; i >= 0; i--) {
      const g = activeGrenades[i];
      if (timeSec >= g.explodeAtSec) {
        activeGrenades.splice(i, 1);
        events.push({
          tick,
          timeSec,
          type: 'EXPLOSION',
          actorId: g.actorId,
          toX: g.targetX,
          toY: g.targetY,
          radiusTiles: g.radiusTiles,
          amount: g.damage,
          color: g.color,
          isSkill: true,
        });
        const actorRt = runtimes.find((r) => r.unit.id === g.actorId) ?? null;
        for (const r of runtimes) {
          if (!r.unit.alive) continue;
          const d = dist2D(g.targetX, g.targetY, r.unit.x, r.unit.y);
          if (d <= g.radiusTiles) {
            const falloff = 1 - (d / g.radiusTiles) * 0.35;
            applyDamage(r, g.damage * falloff, true, actorRt, tick, timeSec, 'BLAST');
            addSuppression(r, 45);
          }
        }
      }
    }

    // 2. Per-unit movement, doors, skills, and auto-engagement
    for (const r of runtimes) {
      const u = r.unit;
      if (!u.alive) {
        r.animState = 'DOWN';
        continue;
      }

      if (r.fireCooldown > 0) r.fireCooldown = Math.max(0, r.fireCooldown - DT);
      if (r.animHoldTimer > 0) r.animHoldTimer = Math.max(0, r.animHoldTimer - DT);

      if (u.suppressedTimer > 0) {
        u.suppressedTimer = Math.max(0, u.suppressedTimer - DT);
      }
      u.suppression = Math.max(0, u.suppression - 14 * DT);

      const stanceCfg = STANCE_CONFIGS[u.stance];
      const suppressed = u.suppressedTimer > 0;
      const moveSpeed =
        u.moveTilesPerSec * stanceCfg.speed_mult * (suppressed ? 0.7 : 1.0);

      let movedThisTick = false;

      // Movement starts after order.delaySec
      if (timeSec >= r.order.delaySec) {
        // Check for melee lunge target first if melee unit
        let lungeTarget: SimUnitRuntime | null = null;
        if (u.weapon.type === 'MELEE') {
          let bestDist = MELEE_LUNGE_RANGE;
          for (const other of runtimes) {
            if (!other.unit.alive || other.unit.team === u.team) continue;
            const d = dist2D(u.x, u.y, other.unit.x, other.unit.y);
            if (
              d <= bestDist &&
              d > 0.85 &&
              hasLineOfSight(map, u.x, u.y, other.unit.x, other.unit.y, openDoorSet)
            ) {
              bestDist = d;
              lungeTarget = other;
            }
          }
        }

        if (lungeTarget) {
          const dx = lungeTarget.unit.x - u.x;
          const dy = lungeTarget.unit.y - u.y;
          const d = Math.hypot(dx, dy);
          const step = Math.min(d - 0.75, u.moveTilesPerSec * MELEE_LUNGE_SPEED_MULT * DT);
          if (step > 0.001) {
            const nx = u.x + (dx / d) * step;
            const ny = u.y + (dy / d) * step;
            if (isWalkableTile(map, Math.floor(nx), Math.floor(ny), openDoorSet)) {
              u.x = nx;
              u.y = ny;
              u.rot = Math.atan2(dy, dx);
              movedThisTick = true;
              r.animState = 'DASHING';
            }
          }
        } else if (r.pathIdx < r.path.length && moveSpeed > 0.001) {
          const wp = r.path[r.pathIdx];
          const dx = wp.x - u.x;
          const dy = wp.y - u.y;
          const d = Math.hypot(dx, dy);

          // Check if next tile is a closed door blocking immediate step
          const nextTx = Math.floor(u.x + (dx / Math.max(0.001, d)) * 0.55);
          const nextTy = Math.floor(u.y + (dy / Math.max(0.001, d)) * 0.55);
          const dk = doorKey(nextTx, nextTy);
          if (getTile(map, nextTx, nextTy) === 'DOOR_CLOSED' && !openDoorSet.has(dk)) {
            const prevTimer = doorBreachTimers.get(dk) ?? 0;
            const nextTimer = prevTimer + DT;
            if (nextTimer >= DOOR_OPEN_TIME_SEC) {
              openDoorSet.add(dk);
              doorBreachTimers.delete(dk);
              events.push({
                tick,
                timeSec,
                type: 'DOOR_OPEN',
                actorId: u.id,
                toX: nextTx + 0.5,
                toY: nextTy + 0.5,
                color: '#eab308',
              });
            } else {
              doorBreachTimers.set(dk, nextTimer);
            }
          } else {
            const step = moveSpeed * DT;
            if (d <= step) {
              u.x = wp.x;
              u.y = wp.y;
              r.pathIdx++;
            } else {
              u.x += (dx / d) * step;
              u.y += (dy / d) * step;
            }
            if (d > 0.01) {
              const moveAngle = Math.atan2(dy, dx);
              u.rot = lerpAngle(u.rot, moveAngle, 0.35);
            }
            movedThisTick = true;
          }
        } else if (r.order.aimAngleRad !== null) {
          // Turn smoothly toward ordered overwatch/aim angle
          u.rot = lerpAngle(u.rot, r.order.aimAngleRad, 0.25);
        }

        // Also breach any adjacent closed door within 1.15 tiles
        const utx = Math.floor(u.x);
        const uty = Math.floor(u.y);
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const tx = utx + ox;
            const ty = uty + oy;
            if (getTile(map, tx, ty) === 'DOOR_CLOSED') {
              const dk = doorKey(tx, ty);
              if (!openDoorSet.has(dk) && dist2D(u.x, u.y, tx + 0.5, ty + 0.5) <= 1.25) {
                const nextTimer = (doorBreachTimers.get(dk) ?? 0) + DT;
                if (nextTimer >= DOOR_OPEN_TIME_SEC) {
                  openDoorSet.add(dk);
                  doorBreachTimers.delete(dk);
                  events.push({
                    tick,
                    timeSec,
                    type: 'DOOR_OPEN',
                    actorId: u.id,
                    toX: tx + 0.5,
                    toY: ty + 0.5,
                    color: '#eab308',
                  });
                } else {
                  doorBreachTimers.set(dk, nextTimer);
                }
              }
            }
          }
        }

        // 3. Skill trigger check
        if (
          !r.skillUsed &&
          u.skill &&
          u.skillCooldown === 0 &&
          r.order.skillOrder &&
          r.order.skillOrder.skillCode === u.skill.code
        ) {
          const sk = r.order.skillOrder;
          const reachedEnd = r.pathIdx >= r.path.length;
          const distToTarget = dist2D(u.x, u.y, sk.targetX, sk.targetY);

          const shouldTrigger =
            (u.skill.code === 'FRAG_GRENADE' &&
              (reachedEnd || distToTarget <= 7.2) &&
              timeSec >= r.order.delaySec + 0.2) ||
            (u.skill.code === 'BLADE_CLEAVE' &&
              (distToTarget <= (u.skill.dashTiles ?? 3.2) + 1.4 || reachedEnd)) ||
            (u.skill.code === 'MED_STIM' &&
              (reachedEnd || timeSec >= r.order.delaySec + 0.35)) ||
            (u.skill.code === 'SUPPRESSIVE_BURST' &&
              (reachedEnd ||
                (distToTarget <= u.weapon.rangeTiles &&
                  hasLineOfSight(map, u.x, u.y, sk.targetX, sk.targetY, openDoorSet))));

          if (shouldTrigger) {
            r.skillUsed = true;
            u.skillCooldown = u.skill.cooldownTurns + 1; // ticks down by 1 at turn end

            if (u.skill.code === 'FRAG_GRENADE') {
              u.rot = Math.atan2(sk.targetY - u.y, sk.targetX - u.x);
              const fuse = u.skill.fuseSec ?? 1.0;
              activeGrenades.push({
                actorId: u.id,
                team: u.team,
                fromX: u.x,
                fromY: u.y,
                targetX: sk.targetX,
                targetY: sk.targetY,
                explodeAtSec: Math.min(TURN_DURATION_SEC - 0.05, timeSec + fuse),
                radiusTiles: u.skill.radiusTiles ?? 2.2,
                damage: u.skill.damage ?? 55,
                color: u.skill.vfxColor ?? '#fb923c',
              });
              r.animState = 'THROWING';
              r.animHoldTimer = 0.35;
              events.push({
                tick,
                timeSec,
                type: 'GRENADE_THROW',
                actorId: u.id,
                fromX: u.x,
                fromY: u.y,
                toX: sk.targetX,
                toY: sk.targetY,
                radiusTiles: u.skill.radiusTiles ?? 2.2,
                amount: fuse,
                color: u.skill.vfxColor ?? '#fb923c',
                isSkill: true,
              });
            } else if (u.skill.code === 'BLADE_CLEAVE') {
              // Brother Wojtas: cyan dash lunge + 130° Aura Miecza cleave!
              const fromX = u.x;
              const fromY = u.y;
              const dashAngle = Math.atan2(sk.targetY - u.y, sk.targetX - u.x);
              const maxDash = Math.min(
                u.skill.dashTiles ?? 3.2,
                Math.max(0.4, distToTarget - 0.65)
              );
              const steps = 10;
              let destX = u.x;
              let destY = u.y;
              for (let s = 1; s <= steps; s++) {
                const px = u.x + Math.cos(dashAngle) * ((maxDash * s) / steps);
                const py = u.y + Math.sin(dashAngle) * ((maxDash * s) / steps);
                if (isWalkableTile(map, Math.floor(px), Math.floor(py), openDoorSet)) {
                  destX = px;
                  destY = py;
                } else {
                  break;
                }
              }
              u.x = destX;
              u.y = destY;
              u.rot = dashAngle;
              r.animState = 'MELEE';
              r.animHoldTimer = 0.45;
              const arcDeg = u.skill.arcDeg ?? 130;
              const halfArcRad = ((arcDeg / 2) * Math.PI) / 180;

              events.push({
                tick,
                timeSec,
                type: 'MELEE_CLEAVE',
                actorId: u.id,
                fromX,
                fromY,
                toX: u.x,
                toY: u.y,
                angleRad: dashAngle,
                arcDeg,
                radiusTiles: 2.75,
                color: u.skill.vfxColor ?? '#38bdf8',
                isSkill: true,
                label: 'AURA CLEAVE',
              });

              for (const other of runtimes) {
                if (!other.unit.alive || other.unit.team === u.team) continue;
                const d = dist2D(u.x, u.y, other.unit.x, other.unit.y);
                if (d <= 2.85) {
                  const ang = Math.atan2(other.unit.y - u.y, other.unit.x - u.x);
                  if (d <= 1.2 || angleDiffRad(dashAngle, ang) <= halfArcRad) {
                    applyDamage(
                      other,
                      u.skill.damage ?? 68,
                      true,
                      r,
                      tick,
                      timeSec,
                      'AURA CLEAVE'
                    );
                  }
                }
              }
            } else if (u.skill.code === 'MED_STIM') {
              const rad = u.skill.radiusTiles ?? 3.0;
              const healAmt = u.skill.healAmount ?? 45;
              r.animState = 'HEALING';
              r.animHoldTimer = 0.45;
              events.push({
                tick,
                timeSec,
                type: 'HEAL',
                actorId: u.id,
                toX: u.x,
                toY: u.y,
                radiusTiles: rad,
                amount: healAmt,
                color: u.skill.vfxColor ?? '#2dd4bf',
                isSkill: true,
              });
              for (const ally of runtimes) {
                if (!ally.unit.alive || ally.unit.team !== u.team) continue;
                if (dist2D(u.x, u.y, ally.unit.x, ally.unit.y) <= rad) {
                  const healed = Math.min(ally.unit.maxHp - ally.unit.hp, healAmt);
                  ally.unit.hp += healed;
                  ally.unit.suppression = 0;
                  ally.unit.suppressedTimer = 0;
                  if (healed > 0 && ally.unit.id !== u.id) {
                    events.push({
                      tick,
                      timeSec,
                      type: 'HEAL',
                      actorId: u.id,
                      targetId: ally.unit.id,
                      toX: ally.unit.x,
                      toY: ally.unit.y,
                      amount: Math.round(healed),
                      color: '#2dd4bf',
                    });
                  }
                }
              }
            } else if (u.skill.code === 'SUPPRESSIVE_BURST') {
              r.pinningRemainingSec = u.skill.durationSec ?? 2.0;
              r.pinningShotTimer = 0;
              r.pinningTargetX = sk.targetX;
              r.pinningTargetY = sk.targetY;
              u.rot = Math.atan2(sk.targetY - u.y, sk.targetX - u.x);
            }
          }
        }
      }

      // Update cover status
      u.inCover = isNearHalfCover(map, u.x, u.y);

      // 4. Suppressive Burst (Pinning Fire) active stream
      if (r.pinningRemainingSec > 0) {
        r.pinningRemainingSec = Math.max(0, r.pinningRemainingSec - DT);
        r.pinningShotTimer -= DT;
        if (r.pinningShotTimer <= 0) {
          r.pinningShotTimer = 0.25; // 8 shots over 2.0s
          // Pick closest visible enemy near pinning target
          let targetRt: SimUnitRuntime | null = null;
          let bestD = Infinity;
          for (const other of runtimes) {
            if (!other.unit.alive || other.unit.team === u.team) continue;
            const dToPin = dist2D(r.pinningTargetX, r.pinningTargetY, other.unit.x, other.unit.y);
            const dToMe = dist2D(u.x, u.y, other.unit.x, other.unit.y);
            if (
              dToPin <= 4.2 &&
              dToMe <= u.weapon.rangeTiles &&
              hasLineOfSight(map, u.x, u.y, other.unit.x, other.unit.y, openDoorSet) &&
              dToPin < bestD
            ) {
              bestD = dToPin;
              targetRt = other;
            }
          }

          const aimX = targetRt ? targetRt.unit.x : r.pinningTargetX;
          const aimY = targetRt ? targetRt.unit.y : r.pinningTargetY;
          u.rot = Math.atan2(aimY - u.y, aimX - u.x);
          r.animState = 'FIRING';
          r.animHoldTimer = 0.2;

          events.push({
            tick,
            timeSec,
            type: 'SHOT',
            actorId: u.id,
            targetId: targetRt?.unit.id,
            fromX: u.x,
            fromY: u.y,
            toX: aimX,
            toY: aimY,
            color: '#4ade80',
            isSkill: true,
          });

          if (targetRt) {
            addSuppression(targetRt, 24);
            const inCov = hasDirectionalHalfCover(map, u.x, u.y, targetRt.unit.x, targetRt.unit.y);
            const hitChance = Math.max(0.15, 0.62 - (inCov ? HALF_COVER_BONUS * 0.65 : 0));
            const roll = rng();
            if (roll <= hitChance) {
              applyDamage(targetRt, u.skill?.damagePerShot ?? 14, false, r, tick, timeSec);
            } else if (inCov && roll <= hitChance + HALF_COVER_BONUS * 0.65) {
              events.push({
                tick,
                timeSec,
                type: 'COVER_BLOCK',
                actorId: u.id,
                targetId: targetRt.unit.id,
                toX: targetRt.unit.x,
                toY: targetRt.unit.y,
              });
            }
          }
        }
      }

      // 5. Auto-engagement within vision cone & weapon range
      if (r.pinningRemainingSec <= 0) {
        const coneHalfRad =
          (((u.weapon.coneHalfDeg + stanceCfg.cone_bonus_deg) * Math.PI) / 180);

        let chosenTarget: SimUnitRuntime | null = null;
        let chosenScore = Infinity;

        for (const other of runtimes) {
          if (!other.unit.alive || other.unit.team === u.team) continue;
          const d = dist2D(u.x, u.y, other.unit.x, other.unit.y);
          const ang = Math.atan2(other.unit.y - u.y, other.unit.x - u.x);
          const withinCone = d <= 1.6 || angleDiffRad(u.rot, ang) <= coneHalfRad;
          const canSee =
            d <= u.weapon.rangeTiles &&
            withinCone &&
            hasLineOfSight(map, u.x, u.y, other.unit.x, other.unit.y, openDoorSet);

          if (canSee) {
            const prevTimer = r.reactionTimers.get(other.unit.id) ?? 0;
            r.reactionTimers.set(other.unit.id, prevTimer + DT);
            if (prevTimer + DT >= stanceCfg.reaction_sec && d < chosenScore) {
              chosenScore = d;
              chosenTarget = other;
            }
          } else {
            r.reactionTimers.delete(other.unit.id);
          }
        }

        if (chosenTarget && r.fireCooldown <= 0) {
          const target = chosenTarget;
          const ang = Math.atan2(target.unit.y - u.y, target.unit.x - u.x);
          u.rot = ang;
          r.fireCooldown = u.weapon.fireIntervalSec;

          if (u.weapon.type === 'MELEE') {
            r.animState = 'MELEE';
            r.animHoldTimer = 0.35;
            const halfCleave = ((MELEE_CLEAVE_ARC_DEG / 2) * Math.PI) / 180;
            events.push({
              tick,
              timeSec,
              type: 'MELEE_CLEAVE',
              actorId: u.id,
              targetId: target.unit.id,
              fromX: u.x,
              fromY: u.y,
              toX: target.unit.x,
              toY: target.unit.y,
              angleRad: ang,
              arcDeg: MELEE_CLEAVE_ARC_DEG,
              radiusTiles: u.weapon.rangeTiles,
              color: u.color,
            });

            for (const other of runtimes) {
              if (!other.unit.alive || other.unit.team === u.team) continue;
              const d = dist2D(u.x, u.y, other.unit.x, other.unit.y);
              if (d <= u.weapon.rangeTiles + 0.15) {
                const a2 = Math.atan2(other.unit.y - u.y, other.unit.x - u.x);
                if (d <= 1.2 || angleDiffRad(ang, a2) <= halfCleave) {
                  if (rng() <= u.weapon.baseHitChance) {
                    applyDamage(other, u.weapon.damage, true, r, tick, timeSec);
                  } else {
                    events.push({
                      tick,
                      timeSec,
                      type: 'MISS',
                      actorId: u.id,
                      targetId: other.unit.id,
                      toX: other.unit.x,
                      toY: other.unit.y,
                    });
                  }
                }
              }
            }
          } else {
            // RANGED SHOT
            r.animState = 'FIRING';
            r.animHoldTimer = 0.22;
            const dist = dist2D(u.x, u.y, target.unit.x, target.unit.y);
            const inCov = hasDirectionalHalfCover(map, u.x, u.y, target.unit.x, target.unit.y);
            const distPenalty = Math.max(0, (dist - 3.5) * 0.03);
            const rawHit =
              u.weapon.baseHitChance *
                stanceCfg.accuracy_mult *
                (suppressed ? 0.75 : 1.0) -
              distPenalty;
            const coverAdjustedHit = Math.max(0.1, Math.min(0.96, rawHit - (inCov ? HALF_COVER_BONUS * 0.65 : 0)));
            const uncovHit = Math.max(0.1, Math.min(0.96, rawHit));

            events.push({
              tick,
              timeSec,
              type: 'SHOT',
              actorId: u.id,
              targetId: target.unit.id,
              fromX: u.x,
              fromY: u.y,
              toX: target.unit.x,
              toY: target.unit.y,
              color: u.color,
            });

            addSuppression(target, 16);

            const roll = rng();
            if (roll <= coverAdjustedHit) {
              applyDamage(target, u.weapon.damage, false, r, tick, timeSec);
            } else if (inCov && roll <= uncovHit) {
              events.push({
                tick,
                timeSec,
                type: 'COVER_BLOCK',
                actorId: u.id,
                targetId: target.unit.id,
                toX: target.unit.x,
                toY: target.unit.y,
              });
            } else {
              events.push({
                tick,
                timeSec,
                type: 'MISS',
                actorId: u.id,
                targetId: target.unit.id,
                toX: target.unit.x,
                toY: target.unit.y,
              });
            }
          }
        }
      }

      if (r.animHoldTimer <= 0) {
        if (suppressed && !movedThisTick) {
          r.animState = 'SUPPRESSED';
        } else if (movedThisTick) {
          if (r.animState !== 'DASHING') r.animState = 'MOVING';
        } else {
          r.animState = 'IDLE';
        }
      }
    }

    captureFrame(tick);
  }

  // End-of-turn cooldown tick & outcome check
  const endUnits: UnitState[] = runtimes.map((r) => ({
    ...r.unit,
    skillCooldown: Math.max(0, r.unit.skillCooldown - 1),
    suppression: Math.round(r.unit.suppression * 0.35),
    suppressedTimer: 0,
  }));

  const playersAlive = endUnits.some((u) => u.team === 'PLAYER' && u.alive);
  const enemiesAlive = endUnits.some((u) => u.team === 'ENEMY' && u.alive);

  let outcome: 'ONGOING' | 'VICTORY' | 'DEFEAT' = 'ONGOING';
  if (!enemiesAlive) {
    outcome = 'VICTORY';
  } else if (!playersAlive || turnNumber >= MAX_TURNS) {
    outcome = 'DEFEAT';
  }

  return {
    turnNumber,
    seed,
    tickRateHz: TICK_RATE_HZ,
    totalTicks: TOTAL_TICKS,
    frames,
    events,
    endUnits,
    openDoors: Array.from(openDoorSet),
    outcome,
  };
}
