import React, { useEffect, useState } from 'react';
import { Check, Copy, RotateCcw, Upload, X } from 'lucide-react';
import { CharacterModelConfig } from '../game/config/characterAssets';
import { WeaponModelConfig } from '../game/config/weaponAssets';
import { Team, WeaponId } from '../game/types';

interface WeaponCalibratorModalProps {
  configs: Record<WeaponId, WeaponModelConfig>;
  characterConfigs: Record<Team, CharacterModelConfig>;
  activeWeapon: WeaponId;
  showMuzzleMarker: boolean;
  onSelectWeapon: (weaponId: WeaponId) => void;
  onUpdateConfig: (weaponId: WeaponId, partial: Partial<WeaponModelConfig>) => void;
  onToggleMuzzleMarker: (visible: boolean) => void;
  onUploadGlb: (weaponId: WeaponId, file: File) => Promise<{ ok: boolean; message: string }>;
  onResetProcedural: (weaponId: WeaponId) => void;
  onUpdateCharacterConfig: (team: Team, partial: Partial<CharacterModelConfig>) => void;
  onUploadCharacterGlb: (team: Team, file: File) => Promise<{ ok: boolean; message: string }>;
  onResetCharacterProcedural: (team: Team) => void;
  onSetCharacterPreview: (team: Team | null) => void;
  onCloseAndResume: () => void;
}

export const WeaponCalibratorModal: React.FC<WeaponCalibratorModalProps> = ({
  configs,
  characterConfigs,
  activeWeapon,
  showMuzzleMarker,
  onSelectWeapon,
  onUpdateConfig,
  onToggleMuzzleMarker,
  onUploadGlb,
  onResetProcedural,
  onUpdateCharacterConfig,
  onUploadCharacterGlb,
  onResetCharacterProcedural,
  onSetCharacterPreview,
  onCloseAndResume,
}) => {
  const [mode, setMode] = useState<'weapon' | 'character'>('weapon');
  const [selectedTeam, setSelectedTeam] = useState<Team>('CT');
  const [uploadStatus, setUploadStatus] = useState<string>('');
  const [copied, setCopied] = useState(false);

  const cfg = configs[activeWeapon];
  const charCfg = characterConfigs[selectedTeam];

  useEffect(() => {
    if (mode === 'character') {
      onSetCharacterPreview(selectedTeam);
    } else {
      onSetCharacterPreview(null);
    }
    return () => {
      onSetCharacterPreview(null);
    };
  }, [mode, selectedTeam, onSetCharacterPreview]);

  const updateVec3 = (
    key: 'position' | 'rotation' | 'muzzleOffset' | 'leftHandOffset' | 'rightHandOffset',
    index: 0 | 1 | 2,
    value: number
  ) => {
    const next: [number, number, number] = [...cfg[key]] as [number, number, number];
    next[index] = value;
    onUpdateConfig(activeWeapon, { [key]: next });
  };

  const updateCharVec3 = (
    key: 'position' | 'rotation' | 'weaponOffset' | 'weaponRotation',
    index: 0 | 1 | 2,
    value: number
  ) => {
    const next: [number, number, number] = [...charCfg[key]] as [number, number, number];
    next[index] = value;
    onUpdateCharacterConfig(selectedTeam, { [key]: next });
  };

  const handleWeaponFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadStatus('正在加载并自动归一化枪械模型...');
    const res = await onUploadGlb(activeWeapon, file);
    setUploadStatus(res.message);
    e.target.value = '';
  };

  const handleCharacterFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadStatus('正在加载并自动归一化人物模型...');
    const res = await onUploadCharacterGlb(selectedTeam, file);
    setUploadStatus(res.message);
    e.target.value = '';
  };

  const handleCopyJson = async () => {
    const json = JSON.stringify(mode === 'weapon' ? cfg : charCfg, null, 2);
    try {
      await navigator.clipboard.writeText(json);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setUploadStatus('剪贴板受限，请手动查看控制台或重试');
    }
  };

  const renderWeaponVec3 = (
    title: string,
    key: 'position' | 'rotation' | 'muzzleOffset' | 'leftHandOffset' | 'rightHandOffset',
    labels: [string, string, string],
    min: number,
    max: number,
    step: number
  ) => (
    <div className="bg-slate-950/80 border border-slate-800 rounded p-2.5 space-y-1.5">
      <div className="text-[11px] font-bold text-amber-400">{title}</div>
      {[0, 1, 2].map((idx) => {
        const i = idx as 0 | 1 | 2;
        return (
          <div key={idx} className="flex items-center gap-2 text-[11px]">
            <span className="w-12 text-slate-400 shrink-0">{labels[i]}</span>
            <input
              type="range"
              min={min}
              max={max}
              step={step}
              value={cfg[key][i]}
              onChange={(e) => updateVec3(key, i, parseFloat(e.target.value))}
              className="flex-1 cs-slider"
            />
            <span className="w-12 text-right tabular-nums text-slate-200">{cfg[key][i].toFixed(step >= 1 ? 0 : 3)}</span>
          </div>
        );
      })}
    </div>
  );

  const renderCharVec3 = (
    title: string,
    key: 'position' | 'rotation' | 'weaponOffset' | 'weaponRotation',
    labels: [string, string, string],
    min: number,
    max: number,
    step: number
  ) => (
    <div className="bg-slate-950/80 border border-slate-800 rounded p-2.5 space-y-1.5">
      <div className="text-[11px] font-bold text-amber-400">{title}</div>
      {[0, 1, 2].map((idx) => {
        const i = idx as 0 | 1 | 2;
        return (
          <div key={idx} className="flex items-center gap-2 text-[11px]">
            <span className="w-12 text-slate-400 shrink-0">{labels[i]}</span>
            <input
              type="range"
              min={min}
              max={max}
              step={step}
              value={charCfg[key][i]}
              onChange={(e) => updateCharVec3(key, i, parseFloat(e.target.value))}
              className="flex-1 cs-slider"
            />
            <span className="w-12 text-right tabular-nums text-slate-200">{charCfg[key][i].toFixed(step >= 1 ? 0 : 3)}</span>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="fixed top-3 right-3 bottom-3 w-[380px] max-w-[94vw] z-40 bg-slate-900/98 border border-slate-700 rounded-lg shadow-2xl flex flex-col overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-950 border-b border-slate-800">
        <div>
          <h3 className="text-sm font-black text-white">F8 模型实时校准器</h3>
          <p className="text-[11px] text-slate-400">支持枪械手模与 CT / T 人物 .glb 实时对齐</p>
        </div>
        <button
          type="button"
          onClick={onCloseAndResume}
          className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          title="关闭并继续游戏"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Mode Switcher */}
      <div className="grid grid-cols-2 gap-1.5 px-3 pt-2.5 bg-slate-950/70">
        <button
          type="button"
          onClick={() => {
            setMode('weapon');
            setUploadStatus('');
          }}
          className={`py-1.5 rounded text-xs font-bold border cursor-pointer ${
            mode === 'weapon'
              ? 'bg-sky-600 text-white border-sky-400'
              : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
          }`}
        >
          枪械与手套校准
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('character');
            setUploadStatus('已在前方生成实时人物预览');
          }}
          className={`py-1.5 rounded text-xs font-bold border cursor-pointer ${
            mode === 'character'
              ? 'bg-sky-600 text-white border-sky-400'
              : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
          }`}
        >
          人物模型校准 (CT/T)
        </button>
      </div>

      {mode === 'weapon' ? (
        <>
          {/* Weapon Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-3 bg-slate-950/60 border-b border-slate-800">
            {(
              [
                { id: 'm4', label: 'M4A4' },
                { id: 'ak', label: 'AK-47' },
                { id: 'awm', label: 'AWM' },
              ] as Array<{ id: WeaponId; label: string }>
            ).map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => onSelectWeapon(w.id)}
                className={`py-1.5 rounded text-xs font-bold border cursor-pointer ${
                  activeWeapon === w.id
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            <div className="bg-slate-950/80 border border-slate-800 rounded p-2.5 space-y-2">
              <div className="flex gap-2">
                <label className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  上传本地 .glb 模型
                  <input type="file" accept=".glb,.gltf" onChange={handleWeaponFileChange} className="hidden" />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    onResetProcedural(activeWeapon);
                    setUploadStatus('已恢复内置程序化模型');
                  }}
                  className="px-2.5 py-2 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs flex items-center gap-1 border border-slate-700 cursor-pointer"
                  title="恢复默认程序化低模"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  重置
                </button>
              </div>
              {uploadStatus && <p className="text-[11px] text-emerald-400">{uploadStatus}</p>}

              <div className="flex flex-col gap-1.5 pt-1 border-t border-slate-800/80">
                <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                  <span>显示第一人称手臂与手套</span>
                  <input
                    type="checkbox"
                    checked={!cfg.hideProceduralArms}
                    onChange={(e) => onUpdateConfig(activeWeapon, { hideProceduralArms: !e.target.checked })}
                    className="accent-amber-500"
                  />
                </label>
                <label className="flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                  <span>显示枪口红点基准</span>
                  <input
                    type="checkbox"
                    checked={showMuzzleMarker}
                    onChange={(e) => onToggleMuzzleMarker(e.target.checked)}
                    className="accent-rose-500"
                  />
                </label>
              </div>
            </div>

            <div className="bg-slate-950/80 border border-slate-800 rounded p-2.5">
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="font-bold text-amber-400">整体缩放 Scale</span>
                <span className="tabular-nums text-slate-200">{cfg.scale.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="0.3"
                max="2.5"
                step="0.02"
                value={cfg.scale}
                onChange={(e) => onUpdateConfig(activeWeapon, { scale: parseFloat(e.target.value) })}
                className="w-full cs-slider"
              />
            </div>

            {renderWeaponVec3('模型位置 Position', 'position', ['X 左右', 'Y 上下', 'Z 前后'], -0.8, 0.8, 0.005)}
            {renderWeaponVec3('模型旋转 Rotation (度)', 'rotation', ['Pitch', 'Yaw', 'Roll'], -180, 180, 1)}
            {renderWeaponVec3('枪口基准 Muzzle Offset', 'muzzleOffset', ['X', 'Y', 'Z'], -1.2, 1.2, 0.005)}
            {renderWeaponVec3('左手托举锚点 Left Hand', 'leftHandOffset', ['X', 'Y', 'Z'], -0.5, 0.5, 0.005)}
            {renderWeaponVec3('右手握持锚点 Right Hand', 'rightHandOffset', ['X', 'Y', 'Z'], -0.5, 0.5, 0.005)}
          </div>
        </>
      ) : (
        <>
          {/* Team Tabs */}
          <div className="grid grid-cols-2 gap-1.5 p-3 bg-slate-950/60 border-b border-slate-800">
            {(
              [
                { id: 'CT', label: 'CT 反恐精英 (CT.glb)' },
                { id: 'T', label: 'T 恐怖分子 (T.glb)' },
              ] as Array<{ id: Team; label: string }>
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSelectedTeam(t.id)}
                className={`py-1.5 rounded text-xs font-bold border cursor-pointer ${
                  selectedTeam === t.id
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
            <div className="bg-slate-950/80 border border-slate-800 rounded p-2.5 space-y-2">
              <div className="flex gap-2">
                <label className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  上传本地人物 .glb
                  <input type="file" accept=".glb,.gltf" onChange={handleCharacterFileChange} className="hidden" />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    onResetCharacterProcedural(selectedTeam);
                    setUploadStatus(`已恢复 ${selectedTeam} 默认程序化角色`);
                  }}
                  className="px-2.5 py-2 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs flex items-center gap-1 border border-slate-700 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  重置
                </button>
              </div>
              {uploadStatus && <p className="text-[11px] text-emerald-400">{uploadStatus}</p>}

              <label className="flex items-center justify-between text-xs text-slate-300 pt-1 border-t border-slate-800/80 cursor-pointer">
                <span>隐藏第三方手持步枪/狙击枪</span>
                <input
                  type="checkbox"
                  checked={!!charCfg.hideHeldWeapon}
                  onChange={(e) => onUpdateCharacterConfig(selectedTeam, { hideHeldWeapon: e.target.checked })}
                  className="accent-amber-500"
                />
              </label>
            </div>

            <div className="bg-slate-950/80 border border-slate-800 rounded p-2.5">
              <div className="flex items-center justify-between text-[11px] mb-1">
                <span className="font-bold text-amber-400">人物缩放 Scale</span>
                <span className="tabular-nums text-slate-200">{charCfg.scale.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="1.8"
                step="0.02"
                value={charCfg.scale}
                onChange={(e) => onUpdateCharacterConfig(selectedTeam, { scale: parseFloat(e.target.value) })}
                className="w-full cs-slider"
              />
            </div>

            {renderCharVec3('人物偏移 Position', 'position', ['X 左右', 'Y 高度', 'Z 前后'], -0.6, 0.6, 0.01)}
            {renderCharVec3('人物朝向 Rotation (度)', 'rotation', ['Pitch', 'Yaw', 'Roll'], -180, 180, 1)}
            {renderCharVec3('手持武器位置 Weapon Offset', 'weaponOffset', ['X', 'Y', 'Z'], -0.6, 1.8, 0.01)}
            {renderCharVec3('手持武器旋转 Weapon Rot', 'weaponRotation', ['Pitch', 'Yaw', 'Roll'], -180, 180, 1)}
          </div>
        </>
      )}

      {/* Footer Actions */}
      <div className="p-3 bg-slate-950 border-t border-slate-800 flex gap-2">
        <button
          type="button"
          onClick={handleCopyJson}
          className="flex-1 py-2 rounded bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          {copied ? '已复制 JSON 配置！' : '复制 JSON 配置'}
        </button>
        <button
          type="button"
          onClick={onCloseAndResume}
          className="px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer"
        >
          返回战斗
        </button>
      </div>
    </div>
  );
};
