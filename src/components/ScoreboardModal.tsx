import React from 'react';
import { CombatantScoreRow, Team } from '../game/types';

interface ScoreboardModalProps {
  rows: CombatantScoreRow[];
  ctScore: number;
  tScore: number;
  playerTeam: Team;
  mvpId?: string | null;
}

export const ScoreboardModal: React.FC<ScoreboardModalProps> = ({
  rows,
  ctScore,
  tScore,
  playerTeam,
  mvpId,
}) => {
  const ctRows = rows.filter((r) => r.team === 'CT');
  const tRows = rows.filter((r) => r.team === 'T');

  const renderTeamTable = (team: Team, teamRows: CombatantScoreRow[], score: number) => {
    const isCT = team === 'CT';
    return (
      <div className="bg-slate-900/95 border border-slate-700/80 rounded overflow-hidden">
        <div
          className={`flex items-center justify-between px-4 py-2 border-b ${
            isCT
              ? 'bg-sky-950/80 border-sky-700/60 text-sky-300'
              : 'bg-amber-950/80 border-amber-700/60 text-amber-300'
          }`}
        >
          <div className="flex items-center gap-2 font-bold text-sm">
            <span>{isCT ? 'CT 反恐精英' : 'T 恐怖分子'}</span>
            {playerTeam === team && (
              <span className="text-[11px] bg-white/15 px-1.5 py-0.5 rounded text-white">我方阵营</span>
            )}
          </div>
          <div className="text-lg font-extrabold tabular-nums">{score} 击杀</div>
        </div>

        <table className="w-full text-xs text-left">
          <thead>
            <tr className="text-slate-400 border-b border-slate-800 bg-slate-950/50">
              <th className="py-1.5 px-3">玩家 / AI</th>
              <th className="py-1.5 px-2 text-center">武器</th>
              <th className="py-1.5 px-2 text-right">击杀 K</th>
              <th className="py-1.5 px-2 text-right">死亡 D</th>
              <th className="py-1.5 px-2 text-right">爆头率 HS%</th>
              <th className="py-1.5 px-3 text-right">分数</th>
            </tr>
          </thead>
          <tbody>
            {teamRows.map((row) => {
              const hsPct = row.kills > 0 ? Math.round((row.headshots / row.kills) * 100) : 0;
              const isMvp = mvpId === row.id;
              return (
                <tr
                  key={row.id}
                  className={`border-b border-slate-800/70 last:border-b-0 ${
                    row.isPlayer ? 'bg-emerald-950/45 text-emerald-200 font-semibold' : 'text-slate-200'
                  }`}
                >
                  <td className="py-1.5 px-3 flex items-center gap-1.5">
                    <span className={row.alive ? '' : 'opacity-45 line-through'}>{row.name}</span>
                    {!row.alive && <span className="text-[10px] text-rose-400">阵亡</span>}
                    {isMvp && (
                      <span className="text-[10px] bg-amber-500 text-slate-950 font-bold px-1.5 rounded">
                        MVP
                      </span>
                    )}
                  </td>
                  <td className="py-1.5 px-2 text-center uppercase text-slate-400">
                    {row.weapon === 'm4' ? 'M4A4' : row.weapon === 'ak' ? 'AK-47' : 'AWM'}
                  </td>
                  <td className="py-1.5 px-2 text-right tabular-nums">{row.kills}</td>
                  <td className="py-1.5 px-2 text-right tabular-nums">{row.deaths}</td>
                  <td className="py-1.5 px-2 text-right tabular-nums">{hsPct}%</td>
                  <td className="py-1.5 px-3 text-right font-bold tabular-nums">{row.score}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-3">
      {renderTeamTable('CT', ctRows, ctScore)}
      {renderTeamTable('T', tRows, tScore)}
    </div>
  );
};
