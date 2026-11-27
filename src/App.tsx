import React, { useCallback, useEffect, useState } from 'react';
import {
  DescubraMeBank,
  DescubraMePlayer,
  GameMode,
  InputMode,
  PLAYER_PRESETS,
  PlayerConfig,
  Question,
  QuestionBank,
} from './types';
import { GamepadPressEvent, useGamepads } from './hooks/useGamepads';
import { soundEngine } from './utils/sound';
import { MenuScreen } from './components/MenuScreen';
import { BoardMode } from './components/BoardMode';
import { BuzzerMode } from './components/BuzzerMode';
import { DescubraMeMode } from './components/DescubraMeMode';
import { SoloX1Mode } from './components/SoloX1Mode';
import { SoloDescubraMode } from './components/SoloDescubraMode';
import { CardsManager } from './components/CardsManager';

const CUSTOM_CARDS_KEY = 'cobras_da_bola_custom_cards_v1';
const SAVED_PLAYERS_KEY = 'cobras_da_bola_players_v2';

const DEFAULT_PLAYERS: PlayerConfig[] = [
  { ...PLAYER_PRESETS[0], name: 'Jogador 1', gamepadIndex: 0, avatarDataUrl: null },
  { ...PLAYER_PRESETS[1], name: 'Jogador 2', gamepadIndex: 1, avatarDataUrl: null },
  { ...PLAYER_PRESETS[2], name: 'Jogador 3', gamepadIndex: null, avatarDataUrl: null },
  { ...PLAYER_PRESETS[3], name: 'Jogador 4', gamepadIndex: null, avatarDataUrl: null },
];

function loadSavedPlayers(): PlayerConfig[] {
  try {
    const raw = localStorage.getItem(SAVED_PLAYERS_KEY);
    if (!raw) return DEFAULT_PLAYERS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length < 4) return DEFAULT_PLAYERS;
    return DEFAULT_PLAYERS.map((def, idx) => ({
      ...def,
      name: typeof parsed[idx]?.name === 'string' && parsed[idx].name.trim() ? parsed[idx].name : def.name,
      gamepadIndex:
        parsed[idx]?.gamepadIndex === null || typeof parsed[idx]?.gamepadIndex === 'number'
          ? parsed[idx].gamepadIndex
          : def.gamepadIndex,
      avatarDataUrl:
        typeof parsed[idx]?.avatarDataUrl === 'string' ? parsed[idx].avatarDataUrl : null,
    }));
  } catch {
    return DEFAULT_PLAYERS;
  }
}

export default function App() {
  const [mode, setMode] = useState<GameMode>('menu');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [defaultQuestions, setDefaultQuestions] = useState<Question[]>([]);
  const [descubraRoster, setDescubraRoster] = useState<DescubraMePlayer[]>([]);
  const [loading, setLoading] = useState(true);

  const [players, setPlayers] = useState<PlayerConfig[]>(loadSavedPlayers);
  const [playerCount, setPlayerCount] = useState<number>(2);
  const [soloPlayerIndex, setSoloPlayerIndex] = useState<number>(0);
  const [descubraSolo, setDescubraSolo] = useState<boolean>(false);
  const [x1Solo, setX1Solo] = useState<boolean>(false);
  const [inputMode, setInputMode] = useState<InputMode>('joystick');
  const [x1TargetScore, setX1TargetScore] = useState<10 | 15 | 20>(10);
  const [x1ChallengesEnabled, setX1ChallengesEnabled] = useState<boolean>(true);
  const [descubraTargetScore, setDescubraTargetScore] = useState<15 | 25 | 40>(25);
  const [muted, setMuted] = useState(false);
  const [readOptionsAudio, setReadOptionsAudio] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [lastGamepadEvent, setLastGamepadEvent] = useState<GamepadPressEvent | null>(null);
  const [gamepadEventSeq, setGamepadEventSeq] = useState(0);
  const [lastPressedPad, setLastPressedPad] = useState<number | null>(null);

  const handleGamepadPress = useCallback((evt: GamepadPressEvent) => {
    setLastGamepadEvent(evt);
    setGamepadEventSeq((s) => s + 1);
    setLastPressedPad(evt.gamepadIndex);
  }, []);

  const gamepads = useGamepads(handleGamepadPress);

  useEffect(() => {
    if (lastPressedPad === null) return;
    const t = window.setTimeout(() => setLastPressedPad(null), 800);
    return () => window.clearTimeout(t);
  }, [lastPressedPad, gamepadEventSeq]);

  // Salva nomes e avatares personalizados no localStorage
  useEffect(() => {
    try {
      localStorage.setItem(SAVED_PLAYERS_KEY, JSON.stringify(players));
    } catch {
      // ignore quota
    }
  }, [players]);

  // Carrega perguntas.json + descubra-me.json
  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/perguntas.json').then((r) => r.json() as Promise<QuestionBank>),
      fetch('/descubra-me.json')
        .then((r) => r.json() as Promise<DescubraMeBank>)
        .catch(() => ({ jogadores: [] })),
    ])
      .then(([bank, descubraBank]) => {
        if (!active) return;
        const base = bank.perguntas || [];
        setDefaultQuestions(base);
        setDescubraRoster(descubraBank.jogadores || []);

        try {
          const saved = localStorage.getItem(CUSTOM_CARDS_KEY);
          if (saved) {
            const parsed = JSON.parse(saved);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setQuestions(parsed);
              setLoading(false);
              return;
            }
          }
        } catch {
          // ignore
        }

        setQuestions(base);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    soundEngine.setMuted(next);
  };

  const handleUpdatePlayer = (index: number, patch: Partial<PlayerConfig>) => {
    setPlayers((prev) => prev.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  };

  const handleImportQuestions = (incoming: Question[], importMode: 'merge' | 'replace') => {
    let next: Question[];
    if (importMode === 'replace') {
      next = incoming;
    } else {
      const byId = new Map<number, Question>();
      questions.forEach((q) => byId.set(q.id, q));
      incoming.forEach((q) => byId.set(q.id, q));
      next = Array.from(byId.values());
    }
    setQuestions(next);
    try {
      localStorage.setItem(CUSTOM_CARDS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleResetDefaultQuestions = () => {
    localStorage.removeItem(CUSTOM_CARDS_KEY);
    setQuestions(defaultQuestions);
  };

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-ball">⚽</div>
        <h2>Carregando Os Cobras da Bola...</h2>
      </div>
    );
  }

  if (mode === 'board') {
    const selectedBoardPlayers =
      playerCount === 1
        ? [players[soloPlayerIndex] || players[0]]
        : players.slice(0, playerCount);

    const boardPlayers = selectedBoardPlayers.map((p) => ({
      ...p,
      gamepadIndex: gamepads.length >= playerCount ? p.gamepadIndex : null,
    }));

    return (
      <BoardMode
        questions={questions}
        players={boardPlayers}
        inputMode={inputMode}
        muted={muted}
        readOptionsAudio={readOptionsAudio}
        lastGamepadEvent={lastGamepadEvent}
        gamepadEventSeq={gamepadEventSeq}
        onToggleMute={toggleMute}
        onToggleReadOptions={() => setReadOptionsAudio((v) => !v)}
        onExit={() => {
          soundEngine.stopNarration();
          setMode('menu');
        }}
      />
    );
  }

  if (mode === 'descubra') {
    const x1Players: [PlayerConfig, PlayerConfig] = [players[0], players[1]];
    return (
      <DescubraMeMode
        roster={descubraRoster}
        players={x1Players}
        targetScore={descubraTargetScore}
        inputMode={inputMode}
        muted={muted}
        lastGamepadEvent={lastGamepadEvent}
        gamepadEventSeq={gamepadEventSeq}
        onToggleMute={toggleMute}
        onExit={() => {
          soundEngine.stopNarration();
          setMode('menu');
        }}
      />
    );
  }

  if (mode === 'x1') {
    const x1Players: [PlayerConfig, PlayerConfig] = [players[0], players[1]];
    return (
      <BuzzerMode
        questions={questions}
        players={x1Players}
        targetScore={x1TargetScore}
        challengesEnabled={x1ChallengesEnabled}
        inputMode={inputMode}
        muted={muted}
        lastGamepadEvent={lastGamepadEvent}
        gamepadEventSeq={gamepadEventSeq}
        onToggleMute={toggleMute}
        onExit={() => {
          soundEngine.stopNarration();
          setMode('menu');
        }}
      />
    );
  }

  if (mode === 'descubra_solo') {
    const soloPlayer = players[soloPlayerIndex] || players[0];
    return (
      <SoloDescubraMode
        roster={descubraRoster}
        player={soloPlayer}
        inputMode={inputMode}
        muted={muted}
        lastGamepadEvent={lastGamepadEvent}
        gamepadEventSeq={gamepadEventSeq}
        onToggleMute={toggleMute}
        onExit={() => {
          soundEngine.stopNarration();
          setMode('menu');
        }}
      />
    );
  }

  if (mode === 'x1_solo') {
    const soloPlayer = players[soloPlayerIndex] || players[0];
    return (
      <SoloX1Mode
        questions={questions}
        player={soloPlayer}
        inputMode={inputMode}
        muted={muted}
        readOptionsAudio={readOptionsAudio}
        lastGamepadEvent={lastGamepadEvent}
        gamepadEventSeq={gamepadEventSeq}
        onToggleMute={toggleMute}
        onToggleReadOptions={() => setReadOptionsAudio((v) => !v)}
        onExit={() => {
          soundEngine.stopNarration();
          setMode('menu');
        }}
      />
    );
  }

  if (mode === 'cards') {
    return (
      <CardsManager
        questions={questions}
        onImportQuestions={handleImportQuestions}
        onResetDefault={handleResetDefaultQuestions}
        onBack={() => setMode('menu')}
      />
    );
  }

  return (
    <MenuScreen
      questions={questions}
      descubraCount={descubraRoster.length}
      gamepads={gamepads}
      lastPressedPad={lastPressedPad}
      players={players}
      playerCount={playerCount}
      soloPlayerIndex={soloPlayerIndex}
      descubraSolo={descubraSolo}
      x1Solo={x1Solo}
      inputMode={inputMode}
      x1TargetScore={x1TargetScore}
      x1ChallengesEnabled={x1ChallengesEnabled}
      descubraTargetScore={descubraTargetScore}
      muted={muted}
      readOptionsAudio={readOptionsAudio}
      isFullscreen={isFullscreen}
      onPlayerCountChange={setPlayerCount}
      onSoloPlayerIndexChange={setSoloPlayerIndex}
      onDescubraSoloChange={setDescubraSolo}
      onX1SoloChange={setX1Solo}
      onUpdatePlayer={handleUpdatePlayer}
      onInputModeChange={setInputMode}
      onX1TargetChange={setX1TargetScore}
      onToggleX1Challenges={() => setX1ChallengesEnabled((v) => !v)}
      onDescubraTargetChange={setDescubraTargetScore}
      onToggleMute={toggleMute}
      onToggleReadOptions={() => setReadOptionsAudio((v) => !v)}
      onToggleFullscreen={toggleFullscreen}
      onStartBoard={() => setMode('board')}
      onStartDescubra={() => setMode(descubraSolo ? 'descubra_solo' : 'descubra')}
      onStartX1={() => setMode(x1Solo ? 'x1_solo' : 'x1')}
      onOpenCards={() => setMode('cards')}
    />
  );
}
