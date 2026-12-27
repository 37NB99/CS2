import React from 'react';
import { Award, RotateCcw, Users } from 'lucide-react';
import { HudSnapshot } from '../game/types';
import { ScoreboardModal } from './ScoreboardModal';

interface MatchEndModalProps {
  hud: HudSnapshot;
  onPlayAgain: () => void;
  onSwitchTeam: () => void;
}

export const MatchEndModal: React.FC<MatchEndModalProps> = ({
  hud,
  onPlayAgain,
  onSwitchTeam,
}) => {
  const playerWon = hud.winnerTeam === hud.playerTeam;
  const winnerLabel = hud.winnerTeam === 'CT' ? 'CT 反恐精英获胜' : 'T 恐怖分子获胜';

  return (
    <div className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-slate-950/88 p-4 overflow-y-auto">
      <div className="w-full max-w-4xl space-y-4">
        {/* Victory / Defeat Header */}
        <div
          className={`p-5 rounded-lg border text-center ${
            playerWon
              ? 'bg-emerald-950/70 border-emerald-500/70'
              : 'bg-rose-950/70 border-rose-500/70'
          }`}
        >
          <div className="text-3xl font-black tracking-wide text-white">
            {playerWon ? '胜利' : '败北'}
          </div>
          <div className="text-sm font-bold text-slate-200 mt-1">
            {winnerLabel} · 最终比分 CT {hud.ctScore} : {hud.tScore} T
          </div>

          {hud.mvpRow && (
            <div className="inline-flex items-center gap-2 mt-3 px-4 py-1.5 rounded bg-amber-500/20 border border-amber-400/60 text-amber-200 text-xs font-bold">
              <Award className="w-4 h-4 text-amber-400" />
              本局 MVP：{hud.mvpRow.name}（{hud.mvpRow.kills} 击杀 / {hud.mvpRow.score} 分）
            </div>
          )}
        </div>

        {/* Full 5v5 Scoreboard */}
        <ScoreboardModal
          rows={hud.scoreboard}
          ctScore={hud.ctScore}
          tScore={hud.tScore}
          playerTeam={hud.playerTeam}
          mvpId={hud.mvpRow?.id}
        />

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={onPlayAgain}
            className="px-6 py-3 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm flex items-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            再来一局
          </button>
          <button
            type="button"
            onClick={onSwitchTeam}
            className="px-6 py-3 rounded bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm border border-slate-600 flex items-center gap-2 cursor-pointer"
          >
            <Users className="w-4 h-4" />
            切换阵营
          </button>
        </div>
      </div>
    </div>
  );
};
