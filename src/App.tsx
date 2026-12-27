import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { MainMenu } from './components/MainMenu';
import { MatchEndModal } from './components/MatchEndModal';
import { PauseMenu } from './components/PauseMenu';
import { WeaponCalibratorModal } from './components/WeaponCalibratorModal';
import { CharacterModelConfig, cloneCharacterAssetConfigs } from './game/config/characterAssets';
import { cloneWeaponAssetConfigs, WeaponModelConfig } from './game/config/weaponAssets';
import { GameEngine } from './game/engine/GameEngine';
import { BotDifficulty, GameSettings, HudSnapshot, Team, WeaponId } from './game/types';
import { RadarRect } from './game/world/DesertMap';

const SETTINGS_STORAGE_KEY = 'cs2_desert_settings_v1';

const DEFAULT_SETTINGS: GameSettings = {
  sensitivity: 1.0,
  volume: 0.65,
  muted: false,
  crosshairStyle: 'dynamic',
};

function loadSettings(): GameSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [radarRects, setRadarRects] = useState<RadarRect[]>([]);
  const [tabHeld, setTabHeld] = useState(false);
  const [calibratorOpen, setCalibratorOpen] = useState(false);
  const [showMuzzleMarker, setShowMuzzleMarker] = useState(false);
  const [weaponConfigs, setWeaponConfigs] = useState<Record<WeaponId, WeaponModelConfig>>(() =>
    cloneWeaponAssetConfigs()
  );
  const [characterConfigs, setCharacterConfigs] = useState<Record<Team, CharacterModelConfig>>(() =>
    cloneCharacterAssetConfigs()
  );

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new GameEngine(container, settings, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onToggleCalibrator: () => setCalibratorOpen((prev) => !prev),
      onTabHoldChange: (held) => setTabHeld(held),
    });

    engineRef.current = engine;
    setRadarRects(engine.getMapRadarRects());
    setWeaponConfigs({ ...engine.getWeaponConfigs() });
    setCharacterConfigs({ ...engine.getCharacterConfigs() });

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpdateSettings = useCallback((next: GameSettings) => {
    setSettings(next);
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
    engineRef.current?.updateSettings(next);
  }, []);

  const handleStartMatch = useCallback((team: Team, difficulty: BotDifficulty) => {
    setCalibratorOpen(false);
    setTabHeld(false);
    engineRef.current?.startMatch(team, difficulty);
  }, []);

  const handleOpenCalibrator = useCallback(() => {
    setCalibratorOpen(true);
    engineRef.current?.setCalibratorOpen(true);
    if (engineRef.current) {
      setWeaponConfigs({ ...engineRef.current.getWeaponConfigs() });
      setCharacterConfigs({ ...engineRef.current.getCharacterConfigs() });
    }
  }, []);

  const handleCloseCalibrator = useCallback(() => {
    setCalibratorOpen(false);
    engineRef.current?.resumeGame();
  }, []);

  const handleUpdateWeaponConfig = useCallback(
    (weaponId: WeaponId, partial: Partial<WeaponModelConfig>) => {
      engineRef.current?.updateWeaponConfig(weaponId, partial);
      if (engineRef.current) {
        setWeaponConfigs({ ...engineRef.current.getWeaponConfigs() });
      }
    },
    []
  );

  const handleToggleMuzzleMarker = useCallback((visible: boolean) => {
    setShowMuzzleMarker(visible);
    engineRef.current?.setCalibrationMuzzleMarker(visible);
  }, []);

  const handleUploadGlb = useCallback(async (weaponId: WeaponId, file: File) => {
    if (!engineRef.current) return { ok: false, message: '引擎未就绪' };
    return engineRef.current.uploadCustomWeaponGlb(weaponId, file);
  }, []);

  const handleResetProcedural = useCallback((weaponId: WeaponId) => {
    engineRef.current?.resetWeaponToProcedural(weaponId);
  }, []);

  const handleSelectCalibratorWeapon = useCallback((weaponId: WeaponId) => {
    engineRef.current?.switchCalibrationPreviewWeapon(weaponId);
  }, []);

  const handleUpdateCharacterConfig = useCallback(
    (team: Team, partial: Partial<CharacterModelConfig>) => {
      engineRef.current?.updateCharacterConfig(team, partial);
      if (engineRef.current) {
        setCharacterConfigs({ ...engineRef.current.getCharacterConfigs() });
      }
    },
    []
  );

  const handleUploadCharacterGlb = useCallback(async (team: Team, file: File) => {
    if (!engineRef.current) return { ok: false, message: '引擎未就绪' };
    return engineRef.current.uploadCustomCharacterGlb(team, file);
  }, []);

  const handleResetCharacterProcedural = useCallback((team: Team) => {
    engineRef.current?.resetCharacterToProcedural(team);
  }, []);

  const handleSetCharacterPreview = useCallback((team: Team | null) => {
    engineRef.current?.setCharacterPreview(team);
  }, []);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* Isolated WebGL mount container */}
      <div ref={mountRef} className="w-full h-full" />

      {hud?.phase === 'menu' && (
        <MainMenu
          defaultTeam={hud.playerTeam}
          defaultDifficulty={hud.difficulty}
          onStartMatch={handleStartMatch}
        />
      )}

      {hud && (hud.phase === 'playing' || hud.phase === 'paused') && (
        <GameHud
          hud={hud}
          radarRects={radarRects}
          crosshairStyle={settings.crosshairStyle}
          tabHeld={tabHeld}
          calibratorOpen={calibratorOpen}
          onRequestPointerLock={() => engineRef.current?.requestPointerLock()}
        />
      )}

      {hud?.phase === 'paused' && !calibratorOpen && (
        <PauseMenu
          settings={settings}
          onUpdateSettings={handleUpdateSettings}
          onResume={() => engineRef.current?.resumeGame()}
          onOpenCalibrator={handleOpenCalibrator}
          onReturnToMenu={() => {
            setCalibratorOpen(false);
            engineRef.current?.returnToMenu();
          }}
        />
      )}

      {calibratorOpen && hud && (
        <WeaponCalibratorModal
          configs={weaponConfigs}
          characterConfigs={characterConfigs}
          activeWeapon={hud.activeWeapon}
          showMuzzleMarker={showMuzzleMarker}
          onSelectWeapon={handleSelectCalibratorWeapon}
          onUpdateConfig={handleUpdateWeaponConfig}
          onToggleMuzzleMarker={handleToggleMuzzleMarker}
          onUploadGlb={handleUploadGlb}
          onResetProcedural={handleResetProcedural}
          onUpdateCharacterConfig={handleUpdateCharacterConfig}
          onUploadCharacterGlb={handleUploadCharacterGlb}
          onResetCharacterProcedural={handleResetCharacterProcedural}
          onSetCharacterPreview={handleSetCharacterPreview}
          onCloseAndResume={handleCloseCalibrator}
        />
      )}

      {hud?.phase === 'ended' && (
        <MatchEndModal
          hud={hud}
          onPlayAgain={() => handleStartMatch(hud.playerTeam, hud.difficulty)}
          onSwitchTeam={() => engineRef.current?.returnToMenu()}
        />
      )}
    </div>
  );
}
