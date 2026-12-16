import { createInitialUnits, createSector04Map } from '../src/sim/mapLayout';
import {
  generateEnemyPlan,
  generatePlayerBotPlan,
  MAX_TURNS,
  simulateTurn,
} from '../src/sim/wegoEngine';

const NUM_RUNS = 100;

function runSingleRaid(seed: number) {
  const map = createSector04Map();
  let units = createInitialUnits(map);
  let openDoors: string[] = [];
  let outcome: 'ONGOING' | 'VICTORY' | 'DEFEAT' = 'ONGOING';
  let turnsPlayed = 0;

  let totalShots = 0;
  let totalHits = 0;
  let totalCoverBlocks = 0;
  let totalCleaves = 0;
  let totalExplosions = 0;
  let totalHeals = 0;
  let totalDoorsOpened = 0;

  for (let turn = 1; turn <= MAX_TURNS; turn++) {
    const openSet = new Set(openDoors);
    const playerPlan = generatePlayerBotPlan(map, units, openSet, seed, turn);
    const enemyPlan = generateEnemyPlan(map, units, openSet, seed, turn);

    const replay = simulateTurn({
      map,
      units,
      playerPlan,
      enemyPlan,
      openDoors,
      turnNumber: turn,
      seed,
    });

    turnsPlayed = turn;
    units = replay.endUnits;
    openDoors = replay.openDoors;
    outcome = replay.outcome;

    for (const ev of replay.events) {
      if (ev.type === 'SHOT') totalShots++;
      else if (ev.type === 'HIT') totalHits++;
      else if (ev.type === 'COVER_BLOCK') totalCoverBlocks++;
      else if (ev.type === 'MELEE_CLEAVE') totalCleaves++;
      else if (ev.type === 'EXPLOSION') totalExplosions++;
      else if (ev.type === 'HEAL') totalHeals++;
      else if (ev.type === 'DOOR_OPEN') totalDoorsOpened++;
    }

    if (outcome !== 'ONGOING') break;
  }

  const playerSurvivors = units.filter((u) => u.team === 'PLAYER' && u.alive).length;
  const enemySurvivors = units.filter((u) => u.team === 'ENEMY' && u.alive).length;

  return {
    outcome,
    turnsPlayed,
    playerSurvivors,
    enemySurvivors,
    totalShots,
    totalHits,
    totalCoverBlocks,
    totalCleaves,
    totalExplosions,
    totalHeals,
    totalDoorsOpened,
  };
}

function verifyDeterminism(): boolean {
  const map = createSector04Map();
  const unitsA = createInitialUnits(map);
  const unitsB = createInitialUnits(map);
  const seed = 424242;
  const pPlan = generatePlayerBotPlan(map, unitsA, new Set(), seed, 1);
  const ePlan = generateEnemyPlan(map, unitsA, new Set(), seed, 1);

  const replayA = simulateTurn({
    map,
    units: unitsA,
    playerPlan: pPlan,
    enemyPlan: ePlan,
    openDoors: [],
    turnNumber: 1,
    seed,
  });
  const replayB = simulateTurn({
    map,
    units: unitsB,
    playerPlan: pPlan,
    enemyPlan: ePlan,
    openDoors: [],
    turnNumber: 1,
    seed,
  });

  return JSON.stringify(replayA) === JSON.stringify(replayB);
}

const t0 = performance.now();
const isDeterministic = verifyDeterminism();

let victories = 0;
let defeats = 0;
let sumTurns = 0;
let sumPlayerSurvivors = 0;
let sumEnemySurvivors = 0;
let sumShots = 0;
let sumHits = 0;
let sumCoverBlocks = 0;
let sumCleaves = 0;
let sumExplosions = 0;
let sumHeals = 0;
let sumDoors = 0;

for (let i = 0; i < NUM_RUNS; i++) {
  const res = runSingleRaid(10001 + i * 97);
  if (res.outcome === 'VICTORY') victories++;
  else defeats++;
  sumTurns += res.turnsPlayed;
  sumPlayerSurvivors += res.playerSurvivors;
  sumEnemySurvivors += res.enemySurvivors;
  sumShots += res.totalShots;
  sumHits += res.totalHits;
  sumCoverBlocks += res.totalCoverBlocks;
  sumCleaves += res.totalCleaves;
  sumExplosions += res.totalExplosions;
  sumHeals += res.totalHeals;
  sumDoors += res.totalDoorsOpened;
}

const elapsedMs = performance.now() - t0;

console.log('=== Sector Breach WEGO — 100x Headless Bot Balance Sim ===');
console.log(`Determinism Check:     ${isDeterministic ? 'PASS (100% byte-identical TurnReplay)' : 'FAIL'}`);
console.log(`Total Raids Simulated: ${NUM_RUNS} in ${elapsedMs.toFixed(1)} ms (${(elapsedMs / NUM_RUNS).toFixed(2)} ms/raid)`);
console.log(`Player Win Rate:       ${victories}/${NUM_RUNS} (${((victories / NUM_RUNS) * 100).toFixed(1)}%)`);
console.log(`Defeats (Wipe/Timeout):${defeats}/${NUM_RUNS}`);
console.log(`Avg Turns / Raid:      ${(sumTurns / NUM_RUNS).toFixed(2)} / ${MAX_TURNS}`);
console.log(`Avg Player Survivors:  ${(sumPlayerSurvivors / NUM_RUNS).toFixed(2)} / 4`);
console.log(`Avg Enemy Survivors:   ${(sumEnemySurvivors / NUM_RUNS).toFixed(2)} / 4`);
console.log(`Avg Shots / Raid:      ${(sumShots / NUM_RUNS).toFixed(1)} (Hits: ${(sumHits / NUM_RUNS).toFixed(1)})`);
console.log(`Avg Cover Blocks:      ${(sumCoverBlocks / NUM_RUNS).toFixed(1)}`);
console.log(`Avg Melee Cleaves:     ${(sumCleaves / NUM_RUNS).toFixed(1)}`);
console.log(`Avg Frag Explosions:   ${(sumExplosions / NUM_RUNS).toFixed(1)}`);
console.log(`Avg Med-Stim Pulses:   ${(sumHeals / NUM_RUNS).toFixed(1)}`);
console.log(`Avg Doors Breached:    ${(sumDoors / NUM_RUNS).toFixed(2)}`);

if (!isDeterministic) {
  process.exit(1);
}
