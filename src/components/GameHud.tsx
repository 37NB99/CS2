import React from 'react';
import { Shield } from 'lucide-react';
import { WEAPON_SPECS } from '../game/config/weapons';
import { CrosshairStyle, HudSnapshot } from '../game/types';
import { RadarRect } from '../game/world/DesertMap';
import { RadarMinimap } from './RadarMinimap';
import { ScoreboardModal } from './ScoreboardModal';

interface GameHudProps {
  hud: HudSnapshot;
  radarRects: RadarRect[];
  crosshairStyle: CrosshairStyle;
  tabHeld: boolean;
  calibratorOpen: boolean;
  onRequestPointerLock: () => void;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  radarRects,
  crosshairStyle,
  tabHeld,
  calibratorOpen,
  onRequestPointerLock,
}) => {
  const lowHpAlpha = hud.alive && hud.hp <= 35 ? ((35 - hud.hp) / 35) * 0.42 : 0;
  const edgeFlash = Math.max(hud.damageFlashAlpha, lowHpAlpha);

  const isScoped = hud.scopeStage > 0;
  const scopeMoveBlur = isScoped && hud.moveSpeed > 1.0;
  const gap = crosshairStyle === 'static' ? 4 : Math.round(hud.spreadRadiusPx);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* Low-HP / Damage Edge Vignette */}
      {edgeFlash > 0.01 && (
        <div
          className="absolute inset-0"
          style={{
            boxShadow: `inset 0 0 110px rgba(220, 38, 38, ${edgeFlash.toFixed(3)})`,
          }}
        />
      )}

      {/* AWM Scope Mask & Crosshair Overlay */}
      {isScoped && hud.alive && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at center, transparent 32%, rgba(5, 7, 10, 0.96) 35%, rgba(2, 4, 6, 0.99) 100%)',
            }}
          />
          {/* Horizontal & vertical precision scope lines */}
          <div
            className="absolute left-0 right-0 bg-black/95"
            style={{ height: scopeMoveBlur ? '3px' : '1.5px', opacity: scopeMoveBlur ? 0.55 : 0.95 }}
          />
          <div
            className="absolute top-0 bottom-0 bg-black/95"
            style={{ width: scopeMoveBlur ? '3px' : '1.5px', opacity: scopeMoveBlur ? 0.55 : 0.95 }}
          />
          {/* Center mil-dot */}
          <div
            className="rounded-full bg-red-500"
            style={{
              width: scopeMoveBlur ? '7px' : '4px',
              height: scopeMoveBlur ? '7px' : '4px',
              opacity: scopeMoveBlur ? 0.65 : 1,
            }}
          />
          <div className="absolute bottom-[28%] text-xs font-bold text-slate-300 bg-black/80 px-2.5 py-0.5 rounded border border-slate-700">
            {hud.scopeStage === 1 ? '1x 光学瞄准' : '2x 精密倍镜'}
            {scopeMoveBlur && <span className="text-amber-400 ml-2">移动中（弹道扩散）</span>}
          </div>
        </div>
      )}

      {/* Unscoped Crosshair */}
      {!isScoped && hud.alive && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="relative w-0 h-0">
            {/* Center dot */}
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                width: crosshairStyle === 'dot' ? '4px' : '2px',
                height: crosshairStyle === 'dot' ? '4px' : '2px',
                backgroundColor: '#22ff55',
                boxShadow: '0 0 2px #000',
              }}
            />
            {crosshairStyle !== 'dot' && (
              <>
                <div
                  className="absolute left-1/2 -translate-x-1/2"
                  style={{
                    bottom: `${gap}px`,
                    width: '2px',
                    height: '9px',
                    backgroundColor: '#22ff55',
                    boxShadow: '0 0 2px #000',
                  }}
                />
                <div
                  className="absolute left-1/2 -translate-x-1/2"
                  style={{
                    top: `${gap}px`,
                    width: '2px',
                    height: '9px',
                    backgroundColor: '#22ff55',
                    boxShadow: '0 0 2px #000',
                  }}
                />
                <div
                  className="absolute top-1/2 -translate-y-1/2"
                  style={{
                    right: `${gap}px`,
                    width: '9px',
                    height: '2px',
                    backgroundColor: '#22ff55',
                    boxShadow: '0 0 2px #000',
                  }}
                />
                <div
                  className="absolute top-1/2 -translate-y-1/2"
                  style={{
                    left: `${gap}px`,
                    width: '9px',
                    height: '2px',
                    backgroundColor: '#22ff55',
                    boxShadow: '0 0 2px #000',
                  }}
                />
              </>
            )}
          </div>
        </div>
      )}

      {/* Hitmarker X */}
      {hud.hitmarker.active && hud.hitmarker.alpha > 0.02 && (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{ opacity: hud.hitmarker.alpha }}
        >
          <svg width="36" height="36" viewBox="0 0 36 36">
            <g
              stroke={hud.hitmarker.isHeadshot || hud.hitmarker.isKill ? '#fbbf24' : '#ffffff'}
              strokeWidth={hud.hitmarker.isHeadshot ? '2.8' : '2'}
              strokeLinecap="round"
            >
              <line x1="7" y1="7" x2="13" y2="13" />
              <line x1="29" y1="7" x2="23" y2="13" />
              <line x1="7" y1="29" x2="13" y2="23" />
              <line x1="29" y1="29" x2="23" y2="23" />
            </g>
          </svg>
        </div>
      )}

      {/* Directional Damage Arc Indicators */}
      {hud.damageIndicators.map((ind) => (
        <div
          key={ind.id}
          className="absolute inset-0 flex items-center justify-center"
          style={{ opacity: ind.alpha }}
        >
          <div
            className="w-44 h-44 flex items-start justify-center"
            style={{ transform: `rotate(${ind.angleRad}rad)` }}
          >
            <div className="w-16 h-2.5 rounded-full bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.9)]" />
          </div>
        </div>
      ))}

      {/* Kill Confirmation Banner */}
      {hud.killBannerText && (
        <div className="absolute top-[60%] left-1/2 -translate-x-1/2 bg-slate-950/90 border border-amber-500/70 text-amber-300 text-xs font-bold px-3.5 py-1 rounded">
          {hud.killBannerText}
        </div>
      )}

      {/* Top Center Scoreboard Bar */}
      <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-slate-950/90 border border-slate-700/80 rounded px-3 py-1.5 shadow-lg">
        <div className="flex items-center gap-2 pr-2 border-r border-slate-800">
          <span className="text-xs font-bold text-sky-400">CT 反恐</span>
          <span className="text-xl font-black text-sky-300 tabular-nums">{hud.ctScore}</span>
        </div>
        <div className="flex flex-col items-center px-2">
          <span className="text-xs font-bold text-slate-200 tabular-nums">{formatClock(hud.matchElapsed)}</span>
          <span className="text-[10px] text-amber-400 font-semibold">目标 {hud.targetScore} 击杀</span>
        </div>
        <div className="flex items-center gap-2 pl-2 border-l border-slate-800">
          <span className="text-xl font-black text-amber-300 tabular-nums">{hud.tScore}</span>
          <span className="text-xs font-bold text-amber-400">T 匪徒</span>
        </div>
      </div>

      {/* Spawn Protection / Death Countdown Status */}
      {hud.alive && hud.spawnProtected && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-sky-950/90 border border-sky-400/70 text-sky-200 text-xs font-bold px-3 py-1 rounded">
          <Shield className="w-3.5 h-3.5" />
          重生保护生效中（开火或移动即解除）
        </div>
      )}

      {!hud.alive && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 bg-slate-950/92 border border-rose-500/70 px-6 py-4 rounded text-center shadow-xl">
          <p className="text-lg font-black text-rose-400">已阵亡</p>
          <p className="text-sm text-slate-200 mt-1 tabular-nums">
            正在重新部署：{hud.respawnRemaining.toFixed(1)} 秒
          </p>
        </div>
      )}

      {/* Top Left Radar Minimap */}
      <div className="absolute top-3 left-3">
        <RadarMinimap
          rects={radarRects}
          entities={hud.radarEntities}
          playerPos={hud.playerPos}
          playerTeam={hud.playerTeam}
        />
      </div>

      {/* Top Right Kill Feed */}
      <div className="absolute top-3 right-3 flex flex-col items-end gap-1.5 max-w-sm">
        {hud.killFeed.map((item) => (
          <div
            key={item.id}
            className="flex items-center gap-1.5 text-xs bg-slate-950/90 border border-slate-800 px-2.5 py-1 rounded shadow"
          >
            <span className={item.killerTeam === 'CT' ? 'text-sky-300 font-bold' : 'text-amber-300 font-bold'}>
              {item.killerName}
            </span>
            <span className="text-slate-400 px-1 bg-slate-900 rounded text-[11px]">
              [{WEAPON_SPECS[item.weapon].shortLabel}]
            </span>
            {item.isHeadshot && (
              <span className="text-[10px] font-black text-rose-400 border border-rose-500/60 px-1 rounded">
                爆头
              </span>
            )}
            <span className={item.victimTeam === 'CT' ? 'text-sky-300 font-bold' : 'text-amber-300 font-bold'}>
              {item.victimName}
            </span>
          </div>
        ))}
      </div>

      {/* Bottom Left HP & Armor */}
      <div className="absolute bottom-4 left-4 flex items-center gap-4 bg-slate-950/90 border border-slate-700/80 rounded px-4 py-2.5 shadow-lg">
        <div className="flex flex-col">
          <span className="text-[10px] font-bold text-slate-400">生命值 HP</span>
          <div className="flex items-baseline gap-2">
            <span
              className={`text-2xl font-black tabular-nums ${
                hud.hp <= 30 ? 'text-rose-400' : 'text-emerald-400'
              }`}
            >
              {hud.hp}
            </span>
            <div className="w-24 h-2 bg-slate-800 rounded overflow-hidden">
              <div
                className={`h-full ${hud.hp <= 30 ? 'bg-rose-500' : 'bg-emerald-400'}`}
                style={{ width: `${Math.max(0, Math.min(100, hud.hp))}%` }}
              />
            </div>
          </div>
        </div>

        <div className="h-8 w-px bg-slate-800" />

        <div className="flex flex-col">
          <span className="text-[10px] font-bold text-slate-400">
            护甲 {hud.hasHelmet ? '（含头盔）' : ''}
          </span>
          <div className="flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-sky-400" />
            <span className="text-xl font-black text-sky-300 tabular-nums">{hud.armor}</span>
          </div>
        </div>
      </div>

      {/* Bottom Right Weapon & Ammo */}
      <div className="absolute bottom-4 right-4 flex flex-col items-end gap-1.5">
        <div className="flex items-center gap-1.5 text-[11px]">
          <span
            className={`px-2 py-0.5 rounded border ${
              hud.activeWeapon === hud.primaryWeapon
                ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                : 'bg-slate-950/90 text-slate-400 border-slate-800'
            }`}
          >
            [1] {WEAPON_SPECS[hud.primaryWeapon].shortLabel}
          </span>
          <span
            className={`px-2 py-0.5 rounded border ${
              hud.activeWeapon === hud.secondaryWeapon
                ? 'bg-amber-500 text-slate-950 border-amber-400 font-bold'
                : 'bg-slate-950/90 text-slate-400 border-slate-800'
            }`}
          >
            [2] AWM
          </span>
          <span className="px-2 py-0.5 rounded bg-slate-950/90 text-slate-400 border border-slate-800">
            [Q] 瞬切
          </span>
        </div>

        <div className="bg-slate-950/90 border border-slate-700/80 rounded px-4 py-2.5 flex items-baseline gap-3 shadow-lg">
          <span className="text-xs font-bold text-slate-300">{WEAPON_SPECS[hud.activeWeapon].name}</span>
          <div className="flex items-baseline gap-1 tabular-nums">
            <span className={`text-2xl font-black ${hud.ammoInMag === 0 ? 'text-rose-400' : 'text-white'}`}>
              {hud.ammoInMag}
            </span>
            <span className="text-sm text-slate-400">/ {hud.reserveAmmo}</span>
          </div>
        </div>

        {hud.isReloading && (
          <div className="w-52 bg-slate-950/95 border border-amber-500/70 rounded px-3 py-1.5">
            <div className="flex justify-between text-[11px] text-amber-300 font-bold mb-1">
              <span>正在更换弹匣...</span>
              <span className="tabular-nums">{Math.round(hud.reloadProgress * 100)}%</span>
            </div>
            <div className="w-full h-1.5 bg-slate-800 rounded overflow-hidden">
              <div
                className="h-full bg-amber-400"
                style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Click-to-Lock Prompt when Playing without PointerLock */}
      {hud.phase === 'playing' && !hud.pointerLocked && !calibratorOpen && (
        <div
          onClick={onRequestPointerLock}
          className="pointer-events-auto absolute top-24 left-1/2 -translate-x-1/2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-sm px-5 py-2 rounded shadow-xl cursor-pointer"
        >
          点击画面锁定鼠标视角开始射击
        </div>
      )}

      {/* Tab Scoreboard Overlay */}
      {tabHeld && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-950/55 p-4">
          <ScoreboardModal
            rows={hud.scoreboard}
            ctScore={hud.ctScore}
            tScore={hud.tScore}
            playerTeam={hud.playerTeam}
          />
        </div>
      )}
    </div>
  );
};
