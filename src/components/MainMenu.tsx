import React, { useEffect, useState } from 'react';
import { Crosshair, Shield, Swords } from 'lucide-react';
import { BotDifficulty, Team } from '../game/types';

interface MainMenuProps {
  defaultTeam: Team;
  defaultDifficulty: BotDifficulty;
  onStartMatch: (team: Team, difficulty: BotDifficulty) => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  defaultTeam,
  defaultDifficulty,
  onStartMatch,
}) => {
  const [team, setTeam] = useState<Team>(defaultTeam);
  const [difficulty, setDifficulty] = useState<BotDifficulty>(defaultDifficulty);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        onStartMatch(team, difficulty);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [team, difficulty, onStartMatch]);

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-6 md:p-10 bg-slate-950/55">
      {/* Top tactical emblem & title lockup */}
      <div className="flex flex-col gap-2 max-w-xl">
        <div className="flex items-center gap-3">
          <svg width="44" height="44" viewBox="0 0 44 44" className="shrink-0">
            <rect x="2" y="2" width="40" height="40" rx="6" fill="#0f172a" stroke="#f59e0b" strokeWidth="2" />
            <circle cx="22" cy="22" r="10" fill="none" stroke="#38bdf8" strokeWidth="2" />
            <line x1="22" y1="6" x2="22" y2="15" stroke="#f59e0b" strokeWidth="2.4" />
            <line x1="22" y1="29" x2="22" y2="38" stroke="#f59e0b" strokeWidth="2.4" />
            <line x1="6" y1="22" x2="15" y2="22" stroke="#f59e0b" strokeWidth="2.4" />
            <line x1="29" y1="22" x2="38" y2="22" stroke="#f59e0b" strokeWidth="2.4" />
            <circle cx="22" cy="22" r="2.2" fill="#f8fafc" />
          </svg>
          <div>
            <p className="text-xs font-bold tracking-[0.22em] text-amber-400">5v5 团队死斗 · 50 击杀制</p>
            <h1 className="text-3xl md:text-4xl font-black tracking-tight text-white">沙尘行动</h1>
          </div>
        </div>
        <p className="text-sm text-slate-300 leading-relaxed">
          明朗日光沙漠竞技场，体验急停点射、分部位爆头判定、AWM 瞬狙切枪节奏与实时模型校准。
        </p>
      </div>

      {/* Center tactical deployment card */}
      <div className="w-full max-w-2xl bg-slate-900/95 border border-slate-700/80 rounded-lg p-6 shadow-2xl space-y-5">
        {/* Faction Selection */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-400 tracking-wider">选择参战阵营（1 玩家 + 4 队友 AI 对战 5 敌方 AI）</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setTeam('CT')}
              className={`text-left p-4 rounded border-2 transition-colors cursor-pointer ${
                team === 'CT'
                  ? 'border-sky-400 bg-sky-950/75 text-white'
                  : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-500'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-extrabold text-base flex items-center gap-2 text-sky-300">
                  <Shield className="w-4 h-4" />
                  CT 反恐精英
                </span>
                {team === 'CT' && <span className="text-[11px] bg-sky-500 text-slate-950 font-bold px-2 py-0.5 rounded">已选</span>}
              </div>
              <p className="text-xs text-slate-300">专属主武器：M4A4 战术步枪 + AWM 狙击枪</p>
              <p className="text-[11px] text-slate-400 mt-1">高射速低后坐力，护甲穿透稳健精准</p>
            </button>

            <button
              type="button"
              onClick={() => setTeam('T')}
              className={`text-left p-4 rounded border-2 transition-colors cursor-pointer ${
                team === 'T'
                  ? 'border-amber-400 bg-amber-950/75 text-white'
                  : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-500'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="font-extrabold text-base flex items-center gap-2 text-amber-300">
                  <Swords className="w-4 h-4" />
                  T 恐怖分子
                </span>
                {team === 'T' && <span className="text-[11px] bg-amber-500 text-slate-950 font-bold px-2 py-0.5 rounded">已选</span>}
              </div>
              <p className="text-xs text-slate-300">专属主武器：AK-47 突击步枪 + AWM 狙击枪</p>
              <p className="text-[11px] text-slate-400 mt-1">高爆发伤害，无视头盔一枪爆头击杀</p>
            </button>
          </div>
        </div>

        {/* Bot Difficulty */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-400 tracking-wider">AI 对手难度</div>
          <div className="grid grid-cols-3 gap-2.5">
            {(
              [
                { id: 'easy', label: '简单', desc: '反应较慢 · 轻松练枪' },
                { id: 'normal', label: '普通', desc: '标准竞技 · 推荐体验' },
                { id: 'hard', label: '困难', desc: '快速急停 · 高爆头率' },
              ] as const
            ).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setDifficulty(d.id)}
                className={`p-2.5 rounded border text-center transition-colors cursor-pointer ${
                  difficulty === d.id
                    ? 'border-amber-400 bg-amber-500/20 text-white'
                    : 'border-slate-700 bg-slate-950/60 text-slate-300 hover:border-slate-500'
                }`}
              >
                <div className="text-sm font-bold">{d.label}</div>
                <div className="text-[11px] text-slate-400">{d.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Primary Start Button */}
        <button
          type="button"
          onClick={() => onStartMatch(team, difficulty)}
          className="w-full py-3.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-base tracking-wide flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-lg"
        >
          <Crosshair className="w-5 h-5" />
          进入战斗（Enter）
        </button>
      </div>

      {/* Bottom single-line control hint */}
      <div className="text-xs text-slate-300 bg-slate-900/90 border border-slate-800 px-4 py-2 rounded self-start">
        WASD 移动 · Shift 静步 · Ctrl 下蹲 · Space 跳跃 · 1/2/Q 切枪 · 右键 AWM 开镜 · R 换弹 · F8 枪械校准 · Tab 战绩
      </div>
    </div>
  );
};
