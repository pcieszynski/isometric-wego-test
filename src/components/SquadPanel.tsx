import React from 'react';
import { UnitOrder, UnitState } from '../sim/types';
import { MAX_TURNS } from '../sim/wegoEngine';

interface SquadPanelProps {
  turnNumber: number;
  units: UnitState[];
  orders: Record<string, UnitOrder>;
  selectedUnitId: string | null;
  onSelectUnit: (id: string) => void;
  enemyCountAlive: number;
  enemyCountTotal: number;
}

export const SquadPanel: React.FC<SquadPanelProps> = ({
  turnNumber,
  units,
  orders,
  selectedUnitId,
  onSelectUnit,
  enemyCountAlive,
  enemyCountTotal,
}) => {
  const squad = units.filter((u) => u.team === 'PLAYER');

  return (
    <div className="hud-panel rounded-sm p-2.5 w-[262px] pointer-events-auto select-none">
      {/* Header matching tactical_mockup_isometric_2d.jpg */}
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#6e5a34]/70">
        <h1 className="font-display text-[13px] font-bold tracking-[0.08em] text-[#e7d3a3]">
          CITADEL RAID — TURN {turnNumber} / {MAX_TURNS}
        </h1>
      </div>

      {/* Squad Cards */}
      <div className="flex flex-col gap-1.5">
        {squad.map((u, idx) => {
          const isSelected = u.id === selectedUnitId;
          const order = orders[u.id];
          const hpPct = Math.max(0, Math.min(100, (u.hp / u.maxHp) * 100));
          const hasSkillArmed = Boolean(order?.skillOrder?.skillCode);

          return (
            <button
              key={u.id}
              type="button"
              onClick={() => u.alive && onSelectUnit(u.id)}
              disabled={!u.alive}
              className={`group flex items-center gap-2.5 p-1.5 rounded-xs text-left transition-all border ${
                !u.alive
                  ? 'opacity-45 bg-[#0e131b] border-slate-800 cursor-not-allowed'
                  : isSelected
                    ? 'bg-[#1c2838] border-[#d4b26a] shadow-[inset_0_0_12px_rgba(212,178,106,0.16)]'
                    : 'bg-[#121923]/90 border-[#364152]/70 hover:border-[#8c7344]'
              }`}
            >
              {/* Cropped Head/Shoulders Portrait Thumbnail */}
              <div
                className="relative w-10 h-10 shrink-0 rounded-xs overflow-hidden bg-[#0c1118] border"
                style={{ borderColor: isSelected ? '#d4b26a' : '#4a5568' }}
              >
                <img
                  src={`/sprites/iso/units/${u.code}_fr.png`}
                  alt={u.name}
                  className="w-[74px] h-[74px] max-w-none object-cover -translate-x-[17px] -translate-y-[8px] pointer-events-none"
                />
                <span className="absolute bottom-0 right-0 px-1 text-[9px] font-mono-tac bg-black/75 text-slate-300 leading-tight">
                  {idx + 1}
                </span>
              </div>

              {/* Info + HP Bar */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: u.color }}
                    />
                    <span className="text-[12px] font-semibold text-slate-100 truncate">
                      {u.role}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono-tac text-slate-400 shrink-0">
                    {u.alive ? `${Math.round(u.hp)}/${u.maxHp}` : 'DOWN'}
                  </span>
                </div>

                {/* Colored HP Bar */}
                <div className="mt-1 h-[6px] w-full bg-[#090d14] border border-slate-700/70 rounded-[1px] overflow-hidden">
                  <div
                    className="h-full transition-all duration-150"
                    style={{
                      width: `${hpPct}%`,
                      backgroundColor: u.color,
                    }}
                  />
                </div>

                {/* Compact tactical status strip */}
                <div className="mt-1 flex items-center justify-between text-[9.5px] text-slate-400">
                  <span className="truncate text-slate-300/90">{u.name}</span>
                  <div className="flex items-center gap-1 shrink-0">
                    {order && order.delaySec > 0 && u.alive && (
                      <span className="px-1 rounded-xs bg-amber-950/80 border border-amber-600/50 text-amber-300 font-mono-tac">
                        +{order.delaySec}s
                      </span>
                    )}
                    {hasSkillArmed && u.alive && (
                      <span className="px-1 rounded-xs bg-sky-950/90 border border-sky-500/60 text-sky-300 font-semibold">
                        SKILL
                      </span>
                    )}
                    {u.inCover && u.alive && (
                      <span className="px-1 rounded-xs bg-slate-800 border border-slate-500/60 text-slate-200">
                        COV
                      </span>
                    )}
                    {u.suppressedTimer > 0 && u.alive && (
                      <span className="px-1 rounded-xs bg-yellow-950 border border-yellow-500/70 text-yellow-300">
                        PIN
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Hostiles Remaining Footer */}
      <div className="mt-2 pt-1.5 border-t border-[#4b3f28]/70 flex items-center justify-between text-[10.5px]">
        <span className="text-slate-400 uppercase tracking-wider">Hostiles</span>
        <div className="flex items-center gap-1.5">
          {Array.from({ length: enemyCountTotal }).map((_, i) => (
            <span
              key={i}
              className={`w-2 h-2 rounded-full border ${
                i < enemyCountAlive
                  ? 'bg-red-500 border-red-300 shadow-[0_0_6px_rgba(239,68,68,0.8)]'
                  : 'bg-slate-900 border-slate-700'
              }`}
            />
          ))}
          <span className="ml-1 font-mono-tac text-red-400 font-semibold">
            {enemyCountAlive}/{enemyCountTotal}
          </span>
        </div>
      </div>
    </div>
  );
};
