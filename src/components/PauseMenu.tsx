import React from 'react';
import { Sliders, Volume2, VolumeX } from 'lucide-react';
import { CrosshairStyle, GameSettings } from '../game/types';

interface PauseMenuProps {
  settings: GameSettings;
  onUpdateSettings: (next: GameSettings) => void;
  onResume: () => void;
  onOpenCalibrator: () => void;
  onReturnToMenu: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  settings,
  onUpdateSettings,
  onResume,
  onOpenCalibrator,
  onReturnToMenu,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-lg p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h2 className="text-xl font-black text-white">游戏已暂停</h2>
          <span className="text-xs text-slate-400">按 ESC 释放鼠标 · F8 校准</span>
        </div>

        {/* Settings */}
        <div className="space-y-4">
          <div>
            <div className="flex justify-between text-xs font-bold text-slate-300 mb-1.5">
              <span>鼠标灵敏度</span>
              <span className="tabular-nums text-amber-400">{settings.sensitivity.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min="0.2"
              max="2.5"
              step="0.05"
              value={settings.sensitivity}
              onChange={(e) => onUpdateSettings({ ...settings, sensitivity: parseFloat(e.target.value) })}
              className="w-full cs-slider"
            />
          </div>

          <div>
            <div className="text-xs font-bold text-slate-300 mb-1.5">准心样式</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'dynamic', label: '动态十字' },
                  { id: 'static', label: '静态十字' },
                  { id: 'dot', label: '中心点' },
                ] as Array<{ id: CrosshairStyle; label: string }>
              ).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, crosshairStyle: c.id })}
                  className={`py-2 px-2 rounded border text-xs font-bold cursor-pointer ${
                    settings.crosshairStyle === c.id
                      ? 'border-amber-400 bg-amber-500/20 text-white'
                      : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-500'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-bold text-slate-300 mb-1.5">
              <span>游戏总音量</span>
              <div className="flex items-center gap-2">
                <span className="tabular-nums text-amber-400">{Math.round(settings.volume * 100)}%</span>
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ ...settings, muted: !settings.muted })}
                  className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  title={settings.muted ? '取消静音' : '静音'}
                >
                  {settings.muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
                </button>
              </div>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.02"
              value={settings.volume}
              onChange={(e) => onUpdateSettings({ ...settings, volume: parseFloat(e.target.value) })}
              className="w-full cs-slider"
            />
          </div>
        </div>

        {/* Actions */}
        <div className="space-y-2.5 pt-2">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-2.5 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm cursor-pointer"
          >
            继续战斗
          </button>
          <button
            type="button"
            onClick={onOpenCalibrator}
            className="w-full py-2.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-sm flex items-center justify-center gap-2 border border-slate-600 cursor-pointer"
          >
            <Sliders className="w-4 h-4 text-amber-400" />
            打开 F8 枪械模型与手套校准面板
          </button>
          <button
            type="button"
            onClick={onReturnToMenu}
            className="w-full py-2 rounded bg-slate-950 hover:bg-slate-800 text-slate-300 font-semibold text-xs border border-slate-800 cursor-pointer"
          >
            返回主菜单 / 切换阵营
          </button>
        </div>
      </div>
    </div>
  );
};
