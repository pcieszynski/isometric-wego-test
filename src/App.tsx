import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sfx } from './audio/sfx';
import { BottomCommandBar } from './components/BottomCommandBar';
import { SquadPanel } from './components/SquadPanel';
import { GamePhase, IsoRenderer } from './render/IsoRenderer';
import { createInitialUnits, createSector04Map } from './sim/mapLayout';
import {
  Point2D,
  SkillCode,
  Stance,
  TurnReplay,
  UnitOrder,
  UnitState,
} from './sim/types';
import {
  createDefaultPlayerPlan,
  generateEnemyPlan,
  generatePlayerBotPlan,
  simulateTurn,
  TURN_DURATION_SEC,
} from './sim/wegoEngine';

export default function App() {
  const map = useMemo(() => createSector04Map(), []);
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<IsoRenderer | null>(null);

  const [seed, setSeed] = useState<number>(() => 202604);
  const [turnNumber, setTurnNumber] = useState<number>(1);
  const [phase, setPhase] = useState<GamePhase>('PLANNING');
  const [units, setUnits] = useState<UnitState[]>(() => createInitialUnits(map));
  const [openDoors, setOpenDoors] = useState<string[]>([]);
  const [orders, setOrders] = useState<Record<string, UnitOrder>>(() =>
    createDefaultPlayerPlan(map, createInitialUnits(map))
  );
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>('player_2'); // Brother Wojtas
  const [armedSkill, setArmedSkill] = useState<SkillCode | null>(null);

  // Playback state
  const [lastReplay, setLastReplay] = useState<TurnReplay | null>(null);
  const [isReplayOnly, setIsReplayOnly] = useState<boolean>(false);
  const [playbackTimeSec, setPlaybackTimeSec] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 0.5>(1);
  const [muted, setMuted] = useState<boolean>(false);
  const [showHelp, setShowHelp] = useState<boolean>(false);

  // Ref mirror so PixiJS callbacks always see latest state
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const armedSkillRef = useRef(armedSkill);
  armedSkillRef.current = armedSkill;

  // Initialize PixiJS 8 IsoRenderer once
  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const renderer = new IsoRenderer(host, map, {
      onSelectUnit: (unitId) => {
        setSelectedUnitId(unitId);
        setArmedSkill(null);
      },
      onAddWaypoint: (unitId, pt: Point2D) => {
        setOrders((prev) => {
          const cur = prev[unitId];
          if (!cur) return prev;
          const nextWps = [...cur.waypoints, pt].slice(-4);
          return {
            ...prev,
            [unitId]: {
              ...cur,
              stance: cur.stance === 'HOLD_COVER' ? 'ADVANCE' : cur.stance,
              waypoints: nextWps,
            },
          };
        });
      },
      onSetAimAngle: (unitId, angleRad) => {
        setOrders((prev) => {
          const cur = prev[unitId];
          if (!cur) return prev;
          return {
            ...prev,
            [unitId]: { ...cur, aimAngleRad: angleRad },
          };
        });
      },
      onSetSkillTarget: (unitId, pt: Point2D) => {
        const skillCode = armedSkillRef.current;
        if (!skillCode) return;
        setOrders((prev) => {
          const cur = prev[unitId];
          if (!cur) return prev;
          return {
            ...prev,
            [unitId]: {
              ...cur,
              skillOrder: {
                skillCode,
                triggerAtWaypointIdx: Math.max(0, cur.waypoints.length - 1),
                targetX: pt.x,
                targetY: pt.y,
              },
            },
          };
        });
        setArmedSkill(null);
      },
      onPopWaypoint: (unitId) => {
        setOrders((prev) => {
          const cur = prev[unitId];
          if (!cur || cur.waypoints.length === 0) return prev;
          return {
            ...prev,
            [unitId]: {
              ...cur,
              waypoints: cur.waypoints.slice(0, -1),
            },
          };
        });
      },
    });

    rendererRef.current = renderer;
    void renderer.init();

    return () => {
      renderer.destroy();
      rendererRef.current = null;
    };
  }, [map]);

  // Sync React state -> PixiJS Renderer
  useEffect(() => {
    rendererRef.current?.syncState({
      phase,
      units,
      orders,
      selectedUnitId,
      armedSkill,
      openDoors,
      replay: lastReplay,
      playbackTimeSec,
    });
  }, [phase, units, orders, selectedUnitId, armedSkill, openDoors, lastReplay, playbackTimeSec]);

  // Playback 60 FPS RAF driver
  useEffect(() => {
    if (phase !== 'PLAYBACK' || !isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dtSec = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      setPlaybackTimeSec((prev) => {
        const next = prev + dtSec * playbackSpeed;
        if (next >= TURN_DURATION_SEC) {
          setIsPlaying(false);
          return TURN_DURATION_SEC;
        }
        return next;
      });
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [phase, isPlaying, playbackSpeed]);

  // Finish playback & transition to Turn N+1 or VICTORY/DEFEAT
  const handleContinueNextTurn = useCallback(() => {
    if (!lastReplay) return;
    sfx.playClick(640);

    if (isReplayOnly) {
      setIsReplayOnly(false);
      setPhase('PLANNING');
      return;
    }

    const nextUnits = lastReplay.endUnits;
    const nextDoors = lastReplay.openDoors;

    setUnits(nextUnits);
    setOpenDoors(nextDoors);

    if (lastReplay.outcome === 'VICTORY') {
      setPhase('VICTORY');
      return;
    }
    if (lastReplay.outcome === 'DEFEAT') {
      setPhase('DEFEAT');
      return;
    }

    setTurnNumber((t) => t + 1);
    const nextOrders = createDefaultPlayerPlan(map, nextUnits);
    setOrders(nextOrders);
    const firstAlive = nextUnits.find((u) => u.team === 'PLAYER' && u.alive);
    setSelectedUnitId(firstAlive?.id ?? null);
    setArmedSkill(null);
    setPhase('PLANNING');
  }, [lastReplay, isReplayOnly, map]);

  // Auto-advance brief pause (1.1s) after playback finishes? Keep user control OR let them watch & click NEXT TURN / Replay!
  // Let's keep explicit NEXT TURN / Replay Turn button when playback completes so slow-mo replays never abruptly vanish.

  const handleExecutePlan = useCallback(() => {
    if (phase !== 'PLANNING') return;
    sfx.playExecute();
    setArmedSkill(null);

    const playerPlan = {
      unit_orders: Object.values(orders),
    };
    const enemyPlan = generateEnemyPlan(map, units, new Set(openDoors), seed, turnNumber);

    const replay = simulateTurn({
      map,
      units,
      playerPlan,
      enemyPlan,
      openDoors,
      turnNumber,
      seed,
    });

    setLastReplay(replay);
    setIsReplayOnly(false);
    setPlaybackTimeSec(0);
    setIsPlaying(true);
    setPhase('PLAYBACK');
    rendererRef.current?.resetPlaybackVfx();
  }, [phase, orders, map, units, openDoors, seed, turnNumber]);

  const handleAutoPlan = useCallback(() => {
    if (phase !== 'PLANNING') return;
    sfx.playClick(740);
    const botPlan = generatePlayerBotPlan(map, units, new Set(openDoors), seed + turnNumber * 13, turnNumber);
    const next: Record<string, UnitOrder> = { ...orders };
    for (const o of botPlan.unit_orders) {
      next[o.unitId] = o;
    }
    setOrders(next);
    setArmedSkill(null);
  }, [phase, map, units, openDoors, seed, turnNumber, orders]);

  const handleReplayLastTurn = useCallback(() => {
    if (!lastReplay) return;
    sfx.playClick(580);
    if (phase === 'PLANNING') {
      setIsReplayOnly(true);
    }
    setPlaybackTimeSec(0);
    setIsPlaying(true);
    setPhase('PLAYBACK');
    rendererRef.current?.resetPlaybackVfx();
  }, [lastReplay, phase]);

  const handleRestartRaid = useCallback(() => {
    sfx.playExecute();
    const freshUnits = createInitialUnits(map);
    const nextSeed = Math.floor(Date.now() % 1000000);
    setSeed(nextSeed);
    setTurnNumber(1);
    setUnits(freshUnits);
    setOpenDoors([]);
    setOrders(createDefaultPlayerPlan(map, freshUnits));
    setSelectedUnitId('player_2');
    setArmedSkill(null);
    setLastReplay(null);
    setIsReplayOnly(false);
    setPlaybackTimeSec(0);
    setIsPlaying(false);
    setPhase('PLANNING');
    rendererRef.current?.resetPlaybackVfx();
    rendererRef.current?.clearScorches();
    rendererRef.current?.centerCamera();
  }, [map]);

  // Keyboard shortcuts (1-4 select soldier, ESC cancel skill, Space execute / play-pause)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setArmedSkill(null);
      } else if (e.key >= '1' && e.key <= '4' && phase === 'PLANNING') {
        const idx = parseInt(e.key, 10) - 1;
        const squad = units.filter((u) => u.team === 'PLAYER');
        if (squad[idx]?.alive) {
          sfx.playClick(680);
          setSelectedUnitId(squad[idx].id);
          setArmedSkill(null);
        }
      } else if (e.key === ' ') {
        e.preventDefault();
        if (phase === 'PLANNING') {
          handleExecutePlan();
        } else if (phase === 'PLAYBACK') {
          if (playbackTimeSec >= TURN_DURATION_SEC - 0.01) {
            handleContinueNextTurn();
          } else {
            setIsPlaying((p) => !p);
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, units, handleExecutePlan, handleContinueNextTurn, playbackTimeSec]);

  // Display live interpolated HP in SquadPanel during PLAYBACK
  const displayedUnits = useMemo(() => {
    if (phase !== 'PLAYBACK' || !lastReplay) return units;
    const tick = Math.min(lastReplay.totalTicks, Math.floor(playbackTimeSec * 20));
    const frame = lastReplay.frames[tick];
    if (!frame) return units;
    return units.map((u) => {
      const snap = frame.units.find((s) => s.id === u.id);
      if (!snap) return u;
      return {
        ...u,
        hp: snap.hp,
        alive: snap.alive,
        inCover: snap.inCover,
        suppressedTimer: snap.suppressed ? 1 : 0,
      };
    });
  }, [phase, lastReplay, playbackTimeSec, units]);

  const selectedUnit = useMemo(
    () => displayedUnits.find((u) => u.id === selectedUnitId) ?? null,
    [displayedUnits, selectedUnitId]
  );

  const enemies = displayedUnits.filter((u) => u.team === 'ENEMY');
  const enemyCountAlive = enemies.filter((u) => u.alive).length;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#080b10]">
      {/* Full-viewport PixiJS 8 Isometric Canvas */}
      <div ref={canvasHostRef} className="absolute inset-0 w-full h-full" />

      {/* Top-Left: Slate & Brass Squad Panel */}
      <div className="absolute top-3 left-3 z-20 pointer-events-none">
        <SquadPanel
          turnNumber={turnNumber}
          units={displayedUnits}
          orders={orders}
          selectedUnitId={selectedUnitId}
          onSelectUnit={(id) => {
            sfx.playClick(680);
            setSelectedUnitId(id);
            setArmedSkill(null);
          }}
          enemyCountAlive={enemyCountAlive}
          enemyCountTotal={enemies.length}
        />
      </div>

      {/* Top-Right: Compact Tactical Utility Bar */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-1.5">
        {phase === 'PLANNING' && (
          <button
            type="button"
            onClick={handleAutoPlan}
            title="Auto-plot tactical waypoints & skills for your squad"
            className="hud-panel px-2.5 py-1.5 rounded-xs text-[11px] font-medium text-[#ebd6a1] hover:brightness-115 cursor-pointer"
          >
            ✦ Auto-Plan
          </button>
        )}
        <button
          type="button"
          onClick={() => rendererRef.current?.centerCamera()}
          title="Recenter Isometric Camera"
          className="hud-panel px-2.5 py-1.5 rounded-xs text-[11px] text-slate-300 hover:text-white cursor-pointer"
        >
          ⌖ Center
        </button>
        <button
          type="button"
          onClick={() => {
            const next = !muted;
            setMuted(next);
            sfx.muted = next;
          }}
          className="hud-panel px-2.5 py-1.5 rounded-xs text-[11px] text-slate-300 hover:text-white cursor-pointer"
        >
          {muted ? '🔇 Muted' : '🔊 SFX'}
        </button>
        <button
          type="button"
          onClick={() => setShowHelp((h) => !h)}
          className="hud-panel px-2.5 py-1.5 rounded-xs text-[11px] text-slate-300 hover:text-white cursor-pointer"
        >
          ? Controls
        </button>
      </div>

      {/* Optional Controls Popover */}
      {showHelp && (
        <div className="absolute top-13 right-3 z-30 hud-panel rounded-sm p-3 w-[290px] text-[11.5px] text-slate-300 space-y-1.5">
          <div className="font-display text-[#e7d3a3] text-xs font-bold tracking-wider border-b border-[#6e5a34]/60 pb-1">
            WEGO TACTICAL CONTROLS
          </div>
          <p><strong className="text-amber-300">Click Soldier / Keys 1–4:</strong> Select squad member</p>
          <p><strong className="text-amber-300">Click Floor Tile:</strong> Add A* waypoint (up to 4)</p>
          <p><strong className="text-amber-300">Drag Aim Orb:</strong> Rotate floor vision cone</p>
          <p><strong className="text-amber-300">Right-Click Floor:</strong> Undo last waypoint</p>
          <p><strong className="text-amber-300">Right-Drag / Scroll:</strong> Pan &amp; Zoom camera</p>
          <p><strong className="text-sky-300">Class Skill Button:</strong> Arm skill, then click floor to target (Brother Wojtas Aura Cleave, Frag Grenade, Med-Stim, Pinning Fire)</p>
          <p><strong className="text-amber-300">Space / Execute Plan:</strong> Simulate 5.0s simultaneously</p>
        </div>
      )}

      {/* Playback Phase Banner */}
      {phase === 'PLAYBACK' && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <div className="hud-panel px-4 py-1 rounded-xs flex items-center gap-2.5 border-[#d4b26a]">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            <span className="font-display text-xs tracking-[0.14em] text-[#f4dfb0] font-bold">
              {isReplayOnly ? 'REPLAYING TURN' : `EXECUTING TURN ${turnNumber}`}
            </span>
            <span className="font-mono-tac text-xs text-sky-300">
              {playbackTimeSec.toFixed(2)}s
            </span>
          </div>
        </div>
      )}

      {/* Bottom: Slate-and-Brass Tactical Command & Timeline Bar */}
      <div className="absolute bottom-0 left-0 right-0 z-20">
        <BottomCommandBar
          map={map}
          phase={phase}
          units={displayedUnits}
          orders={orders}
          selectedUnit={selectedUnit}
          armedSkill={armedSkill}
          playbackTimeSec={playbackTimeSec}
          isPlaying={isPlaying}
          playbackSpeed={playbackSpeed}
          hasLastReplay={Boolean(lastReplay)}
          lastReplay={lastReplay}
          onSetStance={(stance: Stance) => {
            if (!selectedUnitId) return;
            sfx.playClick(600);
            setOrders((prev) => {
              const cur = prev[selectedUnitId];
              if (!cur) return prev;
              return {
                ...prev,
                [selectedUnitId]: {
                  ...cur,
                  stance,
                  waypoints: stance === 'HOLD_COVER' ? [] : cur.waypoints,
                },
              };
            });
          }}
          onSetDelay={(delaySec: 0 | 1 | 2) => {
            if (!selectedUnitId) return;
            sfx.playClick(560);
            setOrders((prev) => {
              const cur = prev[selectedUnitId];
              if (!cur) return prev;
              return {
                ...prev,
                [selectedUnitId]: { ...cur, delaySec },
              };
            });
          }}
          onToggleArmSkill={(code: SkillCode) => {
            if (!selectedUnitId) return;
            sfx.playClick(780);
            if (code === 'MED_STIM') {
              // Med-Stim Pulse immediately arms around unit's final waypoint
              const cur = orders[selectedUnitId];
              const u = units.find((x) => x.id === selectedUnitId);
              if (cur && u) {
                const already = cur.skillOrder?.skillCode === 'MED_STIM';
                const endPt =
                  cur.waypoints.length > 0
                    ? cur.waypoints[cur.waypoints.length - 1]
                    : { x: u.x, y: u.y };
                setOrders((prev) => ({
                  ...prev,
                  [selectedUnitId]: {
                    ...prev[selectedUnitId],
                    skillOrder: already
                      ? null
                      : {
                          skillCode: 'MED_STIM',
                          triggerAtWaypointIdx: Math.max(0, cur.waypoints.length - 1),
                          targetX: endPt.x,
                          targetY: endPt.y,
                        },
                  },
                }));
              }
              setArmedSkill(null);
              return;
            }
            setArmedSkill((prev) => (prev === code ? null : code));
          }}
          onClearPath={() => {
            if (!selectedUnitId) return;
            sfx.playClick(420);
            setArmedSkill(null);
            setOrders((prev) => {
              const cur = prev[selectedUnitId];
              if (!cur) return prev;
              return {
                ...prev,
                [selectedUnitId]: { ...cur, waypoints: [], skillOrder: null },
              };
            });
          }}
          onExecutePlan={handleExecutePlan}
          onTogglePlayPause={() => {
            if (playbackTimeSec >= TURN_DURATION_SEC - 0.01) {
              setPlaybackTimeSec(0);
              rendererRef.current?.resetPlaybackVfx();
              setIsPlaying(true);
            } else {
              setIsPlaying((p) => !p);
            }
          }}
          onToggleSpeed={() => {
            sfx.playClick(640);
            setPlaybackSpeed((s) => (s === 1 ? 0.5 : 1));
          }}
          onScrubPlayback={(t) => {
            setIsPlaying(false);
            if (t < playbackTimeSec) {
              rendererRef.current?.resetPlaybackVfx();
            }
            setPlaybackTimeSec(t);
          }}
          onReplayLastTurn={handleReplayLastTurn}
          onContinueNextTurn={handleContinueNextTurn}
        />
      </div>

      {/* VICTORY / DEFEAT Overlay */}
      {(phase === 'VICTORY' || phase === 'DEFEAT') && (
        <div className="absolute inset-0 z-40 bg-black/70 flex items-center justify-center p-4">
          <div className="hud-panel rounded-sm p-6 max-w-md w-full text-center border-[#d4b26a]">
            <div
              className={`font-display text-3xl font-bold tracking-[0.16em] ${
                phase === 'VICTORY' ? 'text-[#f3d999]' : 'text-red-400'
              }`}
            >
              {phase === 'VICTORY' ? 'SECTOR SECURED' : 'SQUAD LOST'}
            </div>
            <p className="mt-2 text-sm text-slate-300">
              {phase === 'VICTORY'
                ? `Obsidian Citadel Sector 04 cleared in ${turnNumber} simultaneous turn${turnNumber > 1 ? 's' : ''}.`
                : 'Hostile garrison held the inner sanctum. Re-deploy and coordinate your breach.'}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2 text-left bg-[#0c1118] border border-slate-700/70 p-3 rounded-xs text-xs">
              <div>
                <div className="text-slate-400">Squad Survivors</div>
                <div className="font-mono-tac text-base text-sky-300 font-semibold">
                  {units.filter((u) => u.team === 'PLAYER' && u.alive).length} / 4
                </div>
              </div>
              <div>
                <div className="text-slate-400">Hostiles Neutralized</div>
                <div className="font-mono-tac text-base text-amber-300 font-semibold">
                  {units.filter((u) => u.team === 'ENEMY' && !u.alive).length} / 4
                </div>
              </div>
              <div>
                <div className="text-slate-400">Deterministic Seed</div>
                <div className="font-mono-tac text-slate-200">#{seed}</div>
              </div>
              <div>
                <div className="text-slate-400">Turns Elapsed</div>
                <div className="font-mono-tac text-slate-200">{turnNumber} / 4</div>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-center gap-3">
              {lastReplay && (
                <button
                  type="button"
                  onClick={() => {
                    setIsReplayOnly(false);
                    setPlaybackTimeSec(0);
                    setIsPlaying(true);
                    setPhase('PLAYBACK');
                    rendererRef.current?.resetPlaybackVfx();
                  }}
                  className="hud-btn px-4 py-2.5 rounded-xs text-xs font-semibold text-amber-300 cursor-pointer"
                >
                  ↺ Replay Final Turn
                </button>
              )}
              <button
                type="button"
                onClick={handleRestartRaid}
                className="execute-cta px-6 py-2.5 font-display text-xs font-bold tracking-[0.14em] text-[#fdf4d7] uppercase cursor-pointer"
              >
                DEPLOY AGAIN
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
