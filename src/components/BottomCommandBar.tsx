import React from 'react';
import { GamePhase } from '../render/IsoRenderer';
import { DungeonMap, SkillCode, Stance, TurnReplay, UnitOrder, UnitState } from '../sim/types';
import { buildRoutedPath, estimatePathTiming, TURN_DURATION_SEC } from '../sim/wegoEngine';
import { SkillIcon, StanceIcon } from './TacticalIcons';

interface BottomCommandBarProps {
  map: DungeonMap;
  phase: GamePhase;
  units: UnitState[];
  orders: Record<string, UnitOrder>;
  selectedUnit: UnitState | null;
  armedSkill: SkillCode | null;
  playbackTimeSec: number;
  isPlaying: boolean;
  playbackSpeed: 1 | 0.5;
  hasLastReplay: boolean;
  lastReplay: TurnReplay | null;
  onSetStance: (stance: Stance) => void;
  onSetDelay: (delay: 0 | 1 | 2) => void;
  onToggleArmSkill: (code: SkillCode) => void;
  onClearPath: () => void;
  onExecutePlan: () => void;
  onTogglePlayPause: () => void;
  onToggleSpeed: () => void;
  onScrubPlayback: (t: number) => void;
  onReplayLastTurn: () => void;
  onContinueNextTurn: () => void;
}

const STANCE_BUTTONS: { stance: Stance; label: string; hint: string }[] = [
  { stance: 'ADVANCE', label: 'Move', hint: '1.0x speed, balanced fire' },
  { stance: 'SPRINT', label: 'Dash', hint: '1.55x speed, low accuracy' },
  { stance: 'OVERWATCH', label: 'Overwatch', hint: 'Fast reaction, +15° cone' },
  { stance: 'HOLD_COVER', label: 'Cover', hint: 'Hold position, +15% cover DR' },
];

export const BottomCommandBar: React.FC<BottomCommandBarProps> = ({
  map,
  phase,
  units,
  orders,
  selectedUnit,
  armedSkill,
  playbackTimeSec,
  isPlaying,
  playbackSpeed,
  hasLastReplay,
  lastReplay,
  onSetStance,
  onSetDelay,
  onToggleArmSkill,
  onClearPath,
  onExecutePlan,
  onTogglePlayPause,
  onToggleSpeed,
  onScrubPlayback,
  onReplayLastTurn,
  onContinueNextTurn,
}) => {
  const squad = units.filter((u) => u.team === 'PLAYER');
  const selectedOrder = selectedUnit ? orders[selectedUnit.id] : null;
  const skill = selectedUnit?.skill;
  const skillOnCd = (selectedUnit?.skillCooldown ?? 0) > 0;
  const skillPlanned = Boolean(selectedOrder?.skillOrder?.skillCode);
  const playbackEnded = phase === 'PLAYBACK' && playbackTimeSec >= TURN_DURATION_SEC - 0.01;

  return (
    <div className="hud-panel border-x-0 border-b-0 w-full px-3 py-2 flex items-center gap-3 pointer-events-auto select-none">
      {/* LEFT: Stance + Class Skill square buttons (matching tactical_mockup_isometric_2d.jpg) */}
      <div className="flex items-center gap-1.5 shrink-0">
        {STANCE_BUTTONS.map(({ stance, label, hint }) => {
          const active = phase === 'PLANNING' && selectedOrder?.stance === stance;
          return (
            <button
              key={stance}
              type="button"
              title={hint}
              disabled={phase !== 'PLANNING' || !selectedUnit?.alive}
              onClick={() => onSetStance(stance)}
              className={`w-[58px] h-[54px] rounded-xs flex flex-col items-center justify-center gap-1 disabled:opacity-40 ${
                active ? 'hud-btn-active text-[#f3dca0]' : 'hud-btn text-slate-300'
              }`}
            >
              <StanceIcon stance={stance} className="w-[20px] h-[20px]" />
              <span className="text-[10px] font-medium tracking-wide leading-none">{label}</span>
            </button>
          );
        })}

        {/* Active Unit's Class Skill button */}
        {skill && (
          <button
            type="button"
            disabled={phase !== 'PLANNING' || !selectedUnit?.alive || skillOnCd}
            onClick={() => onToggleArmSkill(skill.code)}
            title={
              skillOnCd
                ? `${skill.name} on cooldown (${selectedUnit?.skillCooldown}t)`
                : `${skill.name} — Click floor to target`
            }
            className={`relative w-[64px] h-[54px] rounded-xs flex flex-col items-center justify-center gap-1 disabled:opacity-40 ${
              armedSkill === skill.code
                ? 'bg-sky-950/90 border border-sky-400 text-sky-200 shadow-[0_0_12px_rgba(56,189,248,0.45)]'
                : skillPlanned
                  ? 'hud-btn-active text-sky-300'
                  : 'hud-btn text-sky-300/90'
            }`}
          >
            <SkillIcon skillCode={skill.code} className="w-[20px] h-[20px]" />
            <span className="text-[10px] font-semibold tracking-wide leading-none">
              {skill.shortName}
            </span>
            {skillOnCd && (
              <span className="absolute top-0.5 right-1 text-[9px] font-mono-tac text-amber-400">
                {selectedUnit?.skillCooldown}T
              </span>
            )}
            {skillPlanned && !skillOnCd && (
              <span className="absolute top-0.5 right-1 w-1.5 h-1.5 rounded-full bg-sky-400" />
            )}
          </button>
        )}

        {/* Start Delay (0s / 1s / 2s) + Clear Path */}
        {phase === 'PLANNING' && selectedUnit?.alive && selectedOrder && (
          <div className="ml-1 pl-2 border-l border-[#5b4b2d]/60 flex flex-col gap-1">
            <div className="flex items-center gap-1">
              <span className="text-[9.5px] uppercase tracking-wider text-slate-400 mr-0.5">
                Delay
              </span>
              {([0, 1, 2] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onSetDelay(d)}
                  className={`px-1.5 py-0.5 text-[10px] font-mono-tac rounded-xs border ${
                    selectedOrder.delaySec === d
                      ? 'bg-[#362c19] border-[#d4b26a] text-[#f5dfaa]'
                      : 'bg-[#121822] border-slate-700 text-slate-400 hover:border-slate-500'
                  }`}
                >
                  {d}s
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onClearPath}
              disabled={selectedOrder.waypoints.length === 0 && !selectedOrder.skillOrder}
              className="px-2 py-0.5 text-[10px] rounded-xs border border-slate-700 bg-[#121822] text-slate-300 hover:border-amber-600/70 disabled:opacity-35"
            >
              Clear Path ({selectedOrder.waypoints.length}/4)
            </button>
          </div>
        )}
      </div>

      {/* CENTER: 0.0s -> 5.0s Timeline Bar (Planning Tracks OR Playback Scrubber) */}
      <div className="flex-1 min-w-[220px] flex flex-col justify-center px-2">
        {/* Time Ticks Header */}
        <div className="flex items-center justify-between text-[10.5px] font-mono-tac text-slate-300/90 mb-1">
          {[0, 1, 2, 3, 4, 5].map((sec) => (
            <span key={sec}>{sec}.0s</span>
          ))}
        </div>

        {/* Timeline Track Box */}
        <div className="relative h-[30px] bg-[#0c1119] border border-[#4a3e28]/70 rounded-xs px-1 flex flex-col justify-center gap-[3px] overflow-hidden">
          {/* Vertical 0.5s grid ticks */}
          <div className="absolute inset-0 flex justify-between pointer-events-none px-0.5">
            {Array.from({ length: 11 }).map((_, idx) => (
              <div
                key={idx}
                className={`h-full w-px ${idx % 2 === 0 ? 'bg-slate-600/40' : 'bg-slate-700/25'}`}
              />
            ))}
          </div>

          {phase === 'PLANNING' ? (
            /* Per-soldier planned movement/delay timeline bars (matching mockup!) */
            squad.map((u) => {
              const o = orders[u.id];
              if (!u.alive || !o) return null;
              const routed =
                o.stance === 'HOLD_COVER'
                  ? []
                  : buildRoutedPath(map, { x: u.x, y: u.y }, o.waypoints);
              const timing = estimatePathTiming(
                { x: u.x, y: u.y },
                routed,
                u.moveTilesPerSec,
                o.stance,
                o.delaySec
              );
              const startPct = (o.delaySec / TURN_DURATION_SEC) * 100;
              const endPct = Math.max(
                startPct + 3,
                (timing.totalTimeSec / TURN_DURATION_SEC) * 100
              );

              return (
                <div key={u.id} className="relative h-[4px] w-full">
                  <div
                    className="absolute top-0 h-full rounded-full opacity-90"
                    style={{
                      left: `${startPct}%`,
                      width: `${Math.min(100 - startPct, endPct - startPct)}%`,
                      backgroundColor: u.color,
                    }}
                  />
                  {/* Start & end circular nodes */}
                  <span
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2 h-2 rounded-full border border-black"
                    style={{ left: `${startPct}%`, backgroundColor: u.color }}
                  />
                  {o.waypoints.length > 0 && (
                    <span
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2 h-2 rounded-full border border-white/80"
                      style={{ left: `${Math.min(99, endPct)}%`, backgroundColor: u.color }}
                    />
                  )}
                </div>
              );
            })
          ) : (
            /* PLAYBACK progress bar + combat event pips + scrubber */
            <div className="relative w-full h-full flex items-center">
              {/* Filled progress */}
              <div
                className="h-2 rounded-full bg-gradient-to-r from-amber-600 via-amber-400 to-sky-400"
                style={{ width: `${(playbackTimeSec / TURN_DURATION_SEC) * 100}%` }}
              />
              {/* Event markers (explosions / cleaves / kills) */}
              {lastReplay?.events.map((ev, idx) => {
                if (
                  ev.type !== 'EXPLOSION' &&
                  ev.type !== 'MELEE_CLEAVE' &&
                  ev.type !== 'UNIT_DOWN' &&
                  ev.type !== 'HEAL'
                ) {
                  return null;
                }
                const pct = (ev.timeSec / TURN_DURATION_SEC) * 100;
                const dotColor =
                  ev.type === 'UNIT_DOWN'
                    ? '#ef4444'
                    : ev.type === 'EXPLOSION'
                      ? '#fb923c'
                      : ev.type === 'HEAL'
                        ? '#2dd4bf'
                        : '#38bdf8';
                return (
                  <span
                    key={idx}
                    className="absolute top-1/2 -translate-y-1/2 w-1.5 h-3.5 rounded-xs pointer-events-none"
                    style={{ left: `${pct}%`, backgroundColor: dotColor }}
                  />
                );
              })}
              {/* Interactive scrubber range input */}
              <input
                type="range"
                min={0}
                max={TURN_DURATION_SEC}
                step={0.05}
                value={playbackTimeSec}
                onChange={(e) => onScrubPlayback(parseFloat(e.target.value))}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                aria-label="Playback timeline scrubber"
              />
            </div>
          )}
        </div>

        {/* Sub-bar: Playback Controls (Play/Pause, 0.5x Slow-Mo, Replay Last Turn) */}
        <div className="mt-1 flex items-center justify-between text-[10.5px]">
          <div className="flex items-center gap-1.5">
            {phase === 'PLAYBACK' ? (
              <>
                <button
                  type="button"
                  onClick={onTogglePlayPause}
                  className="px-2 py-0.5 rounded-xs hud-btn text-slate-200 font-medium"
                >
                  {isPlaying ? '⏸ Pause' : '▶ Play'}
                </button>
                <button
                  type="button"
                  onClick={onToggleSpeed}
                  className={`px-2 py-0.5 rounded-xs font-mono-tac border ${
                    playbackSpeed === 0.5
                      ? 'bg-sky-950 border-sky-400 text-sky-300'
                      : 'hud-btn text-slate-300'
                  }`}
                >
                  {playbackSpeed === 0.5 ? '0.5x SLOW-MO' : '1.0x NORMAL'}
                </button>
                <button
                  type="button"
                  onClick={onReplayLastTurn}
                  className="px-2 py-0.5 rounded-xs hud-btn text-amber-300"
                >
                  ↺ Replay Turn
                </button>
              </>
            ) : (
              <>
                {hasLastReplay && (
                  <button
                    type="button"
                    onClick={onReplayLastTurn}
                    className="px-2 py-0.5 rounded-xs hud-btn text-amber-300"
                  >
                    ↺ Replay Last Turn
                  </button>
                )}
                <span className="text-slate-400 hidden lg:inline">
                  {armedSkill
                    ? 'Click isometric floor to place skill target (ESC to cancel)'
                    : 'Click floor: Add waypoint • Drag orb: Aim cone • Right-click: Undo'}
                </span>
              </>
            )}
          </div>

          <span className="font-mono-tac text-[#d4b26a]">
            {phase === 'PLAYBACK'
              ? `T = ${playbackTimeSec.toFixed(2)}s / 5.00s`
              : selectedUnit
                ? `${selectedUnit.name} (${selectedOrder?.stance ?? 'ADVANCE'})`
                : 'Select Soldier'}
          </span>
        </div>
      </div>

      {/* RIGHT: Ornate Brass-and-Gold EXECUTE PLAN CTA (matching mockup!) */}
      <div className="shrink-0">
        {phase === 'PLANNING' ? (
          <button
            type="button"
            onClick={onExecutePlan}
            className="execute-cta px-6 h-[50px] font-display text-[14px] font-bold tracking-[0.12em] text-[#fdf4d7] uppercase cursor-pointer"
          >
            EXECUTE PLAN
          </button>
        ) : phase === 'PLAYBACK' ? (
          <button
            type="button"
            onClick={onContinueNextTurn}
            className="execute-cta px-6 h-[50px] font-display text-[13px] font-bold tracking-[0.1em] text-[#fdf4d7] uppercase cursor-pointer"
          >
            {playbackEnded ? 'NEXT TURN ▸' : 'SKIP TO END ⏭'}
          </button>
        ) : (
          <button
            type="button"
            disabled
            className="execute-cta px-6 h-[50px] font-display text-[13px] font-bold tracking-[0.1em] text-[#fdf4d7]/60 uppercase opacity-60"
          >
            RAID ENDED
          </button>
        )}
      </div>
    </div>
  );
};
