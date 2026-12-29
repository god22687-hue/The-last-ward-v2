import { useEffect, useMemo, useRef, useState } from 'react';
import { BreakerModal } from './components/BreakerModal';
import { GameHUD } from './components/GameHUD';
import { InventoryModal } from './components/InventoryModal';
import { MainMenu } from './components/MainMenu';
import { MapModal } from './components/MapModal';
import { MissionsModal } from './components/MissionsModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { PauseMenu } from './components/PauseMenu';
import { PreGameFlow } from './components/PreGameFlow';
import { SettingsModal } from './components/SettingsModal';
import { SurveillanceModal } from './components/SurveillanceModal';
import { TouchControls } from './components/TouchControls';
import {
  ElevatorModal,
  InfoModal,
  KeypadModal,
  NoteReaderModal,
} from './components/WorldModals';
import { setupAndroidLifecycle } from './game/androidLifecycle';
import { LastWardEngine } from './game/engine';
import { t } from './game/i18n';
import { loadSaveData, loadSettings, saveSettings } from './game/persistence';
import {
  GameSettings,
  HudSnapshot,
  MultiplayerState,
  RoomZone,
} from './game/types';

type ActiveOverlay =
  | null
  | 'multiplayer'
  | 'missions'
  | 'settings'
  | 'controls'
  | 'about'
  | 'exit'
  | 'map'
  | 'inventory';

const INITIAL_HUD: HudSnapshot = {
  phase: 'menu',
  floor: 'F4',
  roomId: 'F4_R0_W',
  roomNameAr: 'غرفة ٤١٢ — آخر الجناح',
  roomNameEn: 'Room 412 — End of Ward',
  wingNameAr: 'الجناح الأخير — أ',
  wingNameEn: 'Last Ward — West',
  indoor: true,
  stance: 'stand',
  hiding: false,
  hideKind: null,
  sleeping: false,
  trapped: false,
  lives: 5,
  maxLives: 5,
  attemptOverlayTimer: 0,
  attemptLostReasonAr: null,
  attemptLostReasonEn: null,
  hasFlashlight: false,
  flashlightOn: false,
  hasCrowbar: false,
  crowbarEquipped: false,
  sawAssembled: false,
  treeCut: false,
  ladderBuilt: false,
  stats: {
    health: 100,
    stamina: 100,
    hunger: 88,
    thirst: 86,
    fatigue: 90,
    bladder: 85,
    battery: 100,
  },
  inventory: [],
  inventoryCapacity: 16,
  currentMissionId: 'm1_wakeup_f4',
  completedMissions: [],
  discoveredRooms: [],
  foundNotes: [],
  powerRestored: false,
  fusesInstalled: 0,
  keypadUnlocked: false,
  beaconActivated: false,
  playerX: -8.4,
  playerZ: -17.5,
  playerYaw: 0,
  interactPromptAr: null,
  interactPromptEn: null,
  interactKind: null,
  contextActions: [],
  openingStage: 'darkness',
  openingSceneIdx: 0,
  openingNarrationTime: 0,
  computerActive: false,
  breakerOpen: false,
  activeBreakerId: null,
  poweredFloors: [],
  difficulty: 'normal',
  gameMode: 'single',
  subtitleAr: null,
  subtitleEn: null,
  openingTitleVisible: false,
  openingFlash: 0,
  eyelidOpen: 1,
  threatLevel: 0,
  ghostScare: 0,
  activeTheme: 'opening',
  creatureState: 'patrol',
  elapsedSeconds: 0,
  noticeAr: null,
  noticeEn: null,
  pointerLocked: false,
  canSave: false,
  openingProgress: 0,
  openKeypad: false,
  openElevator: false,
  readNoteId: null,
};

const INITIAL_MP: MultiplayerState = {
  status: 'disconnected',
  roomCode: null,
  playerId: null,
  playerName: 'ناجٍ',
  players: [],
  error: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<LastWardEngine | null>(null);
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [mp, setMp] = useState<MultiplayerState>(INITIAL_MP);
  const [overlay, setOverlay] = useState<ActiveOverlay>(null);
  const [showSetup, setShowSetup] = useState<boolean>(() => !loadSettings().onboardingDone);
  const [hasSave, setHasSave] = useState<boolean>(() => Boolean(loadSaveData()));
  const [rooms, setRooms] = useState<RoomZone[]>([]);

  const isTouchDevice = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return (
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0 ||
      window.matchMedia('(pointer: coarse)').matches
    );
  }, []);

  useEffect(() => {
    document.documentElement.lang = settings.language;
    document.documentElement.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
  }, [settings.language]);

  useEffect(() => {
    if (!mountRef.current) return;
    const engine = new LastWardEngine(
      mountRef.current,
      settings,
      (snap) => setHud(snap),
      (mpState) => setMp(mpState)
    );
    engineRef.current = engine;
    setRooms(engine.getRooms());
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const overlayRef = useRef<ActiveOverlay>(overlay);
  const phaseRef = useRef(hud.phase);
  const compRef = useRef(hud.computerActive);
  useEffect(() => {
    overlayRef.current = overlay;
    phaseRef.current = hud.phase;
    compRef.current = hud.computerActive;
  }, [overlay, hud.phase, hud.computerActive]);

  useEffect(() => {
    return setupAndroidLifecycle({
      onBackButton: () => {
        if (overlayRef.current) {
          setOverlay(null);
          return true;
        }
        if (compRef.current) {
          engineRef.current?.closeComputer();
          return true;
        }
        if (phaseRef.current === 'playing') {
          engineRef.current?.pause();
          return true;
        }
        if (phaseRef.current === 'paused') {
          engineRef.current?.resume();
          return true;
        }
        if (phaseRef.current === 'opening') {
          engineRef.current?.skipOpening();
          return true;
        }
        return false;
      },
      onPauseBackground: () => {
        if (phaseRef.current === 'playing') {
          engineRef.current?.saveProgress();
          engineRef.current?.pause();
        }
      },
    });
  }, []);

  // Keyboard shortcuts for Inventory (I) & Map (M)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (hud.phase !== 'playing' && hud.phase !== 'paused') return;
      if (e.code === 'KeyI') {
        setOverlay((prev) => (prev === 'inventory' ? null : 'inventory'));
      } else if (e.code === 'KeyM') {
        setOverlay((prev) => (prev === 'map' ? null : 'map'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud.phase]);

  const handleSettingsChange = (next: GameSettings) => {
    setSettings(next);
    saveSettings(next);
    engineRef.current?.updateSettings(next);
  };

  const handleToggleLanguage = () => {
    const nextLang = settings.language === 'ar' ? 'en' : 'ar';
    handleSettingsChange({ ...settings, language: nextLang });
  };

  const handleNewGame = () => {
    setOverlay(null);
    engineRef.current?.startNewGame();
  };

  const handleContinue = () => {
    const ok = engineRef.current?.continueFromSave();
    if (ok) {
      setOverlay(null);
    } else {
      setHasSave(false);
    }
  };

  const handleSave = () => {
    engineRef.current?.saveProgress();
    setHasSave(true);
  };

  const handleReturnMenu = () => {
    setOverlay(null);
    engineRef.current?.returnToMenu();
    setHasSave(Boolean(loadSaveData()));
  };

  const tr = t(settings.language);
  const showTouch =
    hud.phase === 'playing' &&
    !overlay &&
    !hud.openKeypad &&
    !hud.openElevator &&
    !hud.readNoteId &&
    !hud.computerActive &&
    !hud.breakerOpen &&
    (settings.showTouchControls === 'always' ||
      (settings.showTouchControls === 'auto' && isTouchDevice));

  return (
    <div
      dir={settings.language === 'ar' ? 'rtl' : 'ltr'}
      className="fixed inset-0 w-screen h-screen overflow-hidden bg-[#040709] text-[#eef2f1] font-sans"
    >
      {/* WebGL Mount */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {/* Subtle atmospheric vignette + grain */}
      <div className="fixed inset-0 pointer-events-none vignette-heavy z-[5]" />
      {hud.phase === 'playing' && (
        <div className="fixed inset-0 pointer-events-none horror-grain z-[6]" />
      )}

      {/* 4-Screen Pre-Game Wizard (Language -> Profile -> Mode -> Difficulty) */}
      {hud.phase === 'menu' && showSetup && (
        <PreGameFlow
          settings={settings}
          onComplete={(patch) => {
            handleSettingsChange({ ...settings, ...patch, onboardingDone: true });
            setShowSetup(false);
          }}
          onCancel={settings.onboardingDone ? () => setShowSetup(false) : undefined}
        />
      )}

      {/* Main Menu (approved design preserved with horror artwork) */}
      {hud.phase === 'menu' && !overlay && !showSetup && (
        <MainMenu
          lang={settings.language}
          hasSave={hasSave}
          difficulty={settings.difficulty}
          gameMode={settings.gameMode}
          profile={settings.profile}
          onNewGame={handleNewGame}
          onContinue={handleContinue}
          onEditSetup={() => setShowSetup(true)}
          onOpenMultiplayer={() => setOverlay('multiplayer')}
          onOpenMissions={() => setOverlay('missions')}
          onOpenSettings={() => setOverlay('settings')}
          onOpenControls={() => setOverlay('controls')}
          onToggleLanguage={handleToggleLanguage}
          onOpenAbout={() => setOverlay('about')}
          onExit={() => {
            saveSettings(settings);
            setOverlay('exit');
          }}
        />
      )}

      {/* Gameplay HUD & Opening Cinematic */}
      <GameHUD
        hud={hud}
        settings={settings}
        isTouch={showTouch}
        onSkipOpening={() => engineRef.current?.skipOpening()}
        onInteract={() => engineRef.current?.interact()}
        onContextAction={(id) => engineRef.current?.performContextAction(id)}
        onPlayAgain={handleNewGame}
        onReturnMenu={handleReturnMenu}
      />

      {/* Compact Mobile Touch Controls */}
      {showTouch && (
        <TouchControls
          settings={settings}
          stance={hud.stance}
          hasFlashlight={hud.hasFlashlight}
          flashlightOn={hud.flashlightOn}
          hasCrowbar={hud.hasCrowbar}
          hiding={hud.hiding}
          contextActions={hud.contextActions}
          onMove={(x, z) => engineRef.current?.setTouchMove(x, z)}
          onLook={(dx, dy) => engineRef.current?.addLookDelta(dx, dy)}
          onSprint={(v) => engineRef.current?.setTouchSprint(v)}
          onJump={() => engineRef.current?.jump()}
          onStance={(st) => engineRef.current?.setStance(st)}
          onContextAction={(id) => engineRef.current?.performContextAction(id)}
          onToggleFlashlight={() => engineRef.current?.toggleFlashlight()}
          onAttack={() => engineRef.current?.performAttack()}
          onOpenInventory={() => setOverlay('inventory')}
          onOpenMap={() => setOverlay('map')}
          onOpenSettings={() => setOverlay('settings')}
          onPause={() => engineRef.current?.pause()}
        />
      )}

      {/* Pause Menu */}
      {hud.phase === 'paused' && !overlay && (
        <PauseMenu
          lang={settings.language}
          onResume={() => engineRef.current?.resume()}
          onSave={handleSave}
          onOpenSettings={() => setOverlay('settings')}
          onOpenMap={() => setOverlay('map')}
          onOpenInventory={() => setOverlay('inventory')}
          onOpenMissions={() => setOverlay('missions')}
          onMainMenu={handleReturnMenu}
        />
      )}

      {/* Overlay Modals */}
      {overlay === 'settings' && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay === 'missions' && (
        <MissionsModal
          lang={settings.language}
          currentMissionId={hud.currentMissionId}
          completedMissions={hud.completedMissions}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay === 'inventory' && (
        <InventoryModal
          lang={settings.language}
          items={hud.inventory}
          capacity={hud.inventoryCapacity}
          stats={hud.stats}
          lives={hud.lives}
          maxLives={hud.maxLives}
          floor={hud.floor}
          hasFlashlight={hud.hasFlashlight}
          onUseItem={(id) => {
            engineRef.current?.useInventoryItem(id);
            const item = hud.inventory.find((x) => x.id === id);
            if (item?.noteId) setOverlay(null);
          }}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay === 'map' && (
        <MapModal
          lang={settings.language}
          rooms={rooms}
          currentFloor={hud.floor}
          discoveredRooms={hud.discoveredRooms}
          playerX={hud.playerX}
          playerZ={hud.playerZ}
          playerYaw={hud.playerYaw}
          currentMissionId={hud.currentMissionId}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay === 'multiplayer' && (
        <MultiplayerModal
          lang={settings.language}
          mp={mp}
          serverAvailable={engineRef.current?.getMultiplayer().isServerAvailable() ?? false}
          onCreateRoom={(name) => engineRef.current?.getMultiplayer().createRoom(name)}
          onJoinRoom={(code, name) =>
            engineRef.current?.getMultiplayer().joinRoom(code, name)
          }
          onLeaveRoom={() => engineRef.current?.getMultiplayer().leaveRoom()}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay === 'controls' && (
        <InfoModal
          lang={settings.language}
          title={tr.controls}
          body={tr.controlsDesc}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay === 'about' && (
        <InfoModal
          lang={settings.language}
          title={tr.about}
          body={tr.aboutDesc}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay === 'exit' && (
        <InfoModal
          lang={settings.language}
          title={tr.exit}
          body={tr.exitConfirm}
          onClose={() => setOverlay(null)}
        />
      )}

      {/* World Interaction Modals */}
      {hud.openKeypad && (
        <KeypadModal
          lang={settings.language}
          onSubmit={(code) => engineRef.current?.submitKeypad(code) ?? false}
          onClose={() => engineRef.current?.closeModals()}
        />
      )}

      {hud.openElevator && (
        <ElevatorModal
          lang={settings.language}
          currentFloor={hud.floor}
          powerRestored={hud.powerRestored}
          onSelect={(floor) => engineRef.current?.selectElevatorFloor(floor)}
          onClose={() => engineRef.current?.closeModals()}
        />
      )}

      {hud.readNoteId && (
        <NoteReaderModal
          lang={settings.language}
          noteId={hud.readNoteId}
          onClose={() => engineRef.current?.closeModals()}
        />
      )}

      {hud.computerActive && (
        <SurveillanceModal
          lang={settings.language}
          onExit={() => engineRef.current?.closeComputer()}
        />
      )}

      {hud.breakerOpen && (
        <BreakerModal
          lang={settings.language}
          floor={hud.floor}
          hasKey={hud.inventory.some((i) => i.id === 'key_electrical')}
          powered={hud.poweredFloors.includes(hud.floor)}
          onTogglePower={() => engineRef.current?.toggleBreakerFloor()}
          onClose={() => engineRef.current?.closeBreaker()}
        />
      )}
    </div>
  );
}
