import React, { useCallback, useEffect, useState } from 'react';
import {
  ControllerLayout,
  GameMode,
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
import { CardsManager } from './components/CardsManager';

const CUSTOM_CARDS_KEY = 'cobras_da_bola_custom_cards_v1';

const DEFAULT_PLAYERS: PlayerConfig[] = [
  { ...PLAYER_PRESETS[0], name: 'Jogador 1', gamepadIndex: 0 },
  { ...PLAYER_PRESETS[1], name: 'Jogador 2', gamepadIndex: 1 },
  { ...PLAYER_PRESETS[2], name: 'Jogador 3', gamepadIndex: null },
  { ...PLAYER_PRESETS[3], name: 'Jogador 4', gamepadIndex: null },
];

export default function App() {
  const [mode, setMode] = useState<GameMode>('menu');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [defaultQuestions, setDefaultQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);

  const [players, setPlayers] = useState<PlayerConfig[]>(DEFAULT_PLAYERS);
  const [playerCount, setPlayerCount] = useState<number>(2);
  const [controllerLayout, setControllerLayout] = useState<ControllerLayout>('playstation');
  const [buzzerTargetScore, setBuzzerTargetScore] = useState<10 | 15 | 20>(10);
  const [muted, setMuted] = useState(false);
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

  // Limpa o brilho do controle testado no menu após 800ms
  useEffect(() => {
    if (lastPressedPad === null) return;
    const t = window.setTimeout(() => setLastPressedPad(null), 800);
    return () => window.clearTimeout(t);
  }, [lastPressedPad, gamepadEventSeq]);

  // Carrega o perguntas.json padrão + cartas importadas salvas localmente
  useEffect(() => {
    let active = true;
    fetch('/perguntas.json')
      .then((res) => res.json())
      .then((bank: QuestionBank) => {
        if (!active) return;
        const base = bank.perguntas || [];
        setDefaultQuestions(base);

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
          // ignore corrupted storage
        }

        setQuestions(base);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    // Pré-carrega lista de vozes do SpeechSynthesis
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }

    return () => {
      active = false;
    };
  }, []);

  // Acompanha mudança de tela cheia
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
      // ignore storage quota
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
    const boardPlayers = players.slice(0, playerCount).map((p) => ({
      ...p,
      // No modo tabuleiro, se não houver controles suficientes conectados, permite qualquer controle/teclado
      gamepadIndex: gamepads.length >= playerCount ? p.gamepadIndex : null,
    }));

    return (
      <BoardMode
        questions={questions}
        players={boardPlayers}
        controllerLayout={controllerLayout}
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

  if (mode === 'buzzer') {
    const x1Players: [PlayerConfig, PlayerConfig] = [players[0], players[1]];
    return (
      <BuzzerMode
        questions={questions}
        players={x1Players}
        targetScore={buzzerTargetScore}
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
      gamepads={gamepads}
      lastPressedPad={lastPressedPad}
      players={players}
      playerCount={playerCount}
      controllerLayout={controllerLayout}
      buzzerTargetScore={buzzerTargetScore}
      muted={muted}
      isFullscreen={isFullscreen}
      onPlayerCountChange={setPlayerCount}
      onUpdatePlayer={handleUpdatePlayer}
      onControllerLayoutChange={setControllerLayout}
      onBuzzerTargetChange={setBuzzerTargetScore}
      onToggleMute={toggleMute}
      onToggleFullscreen={toggleFullscreen}
      onStartBoard={() => setMode('board')}
      onStartBuzzer={() => setMode('buzzer')}
      onOpenCards={() => setMode('cards')}
    />
  );
}
