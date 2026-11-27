import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  Crown,
  Dices,
  MessageSquareText,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  InputMode,
  OptionKey,
  PlayerConfig,
  Question,
  THEME_META,
  ThemeId,
} from '../types';
import { BOARD_SPACES, FINISH_INDEX, TOTAL_NUMBERED_SPACES } from '../data/boardPath';
import { QuestionDeck, rollFairDice } from '../utils/deck';
import { soundEngine } from '../utils/sound';
import {
  BoardSoloRecordEntry,
  getBestBoardSoloTurns,
  getBoardSoloRecords,
  saveBoardSoloRecord,
} from '../utils/records';
import { GamepadPressEvent } from '../hooks/useGamepads';
import { Dice3D } from './Dice3D';
import { QuestionCard } from './QuestionCard';
import { BoardSidePlayerCard, LedScoreDisplay } from './ElectronicScoreboard';

interface BoardModeProps {
  questions: Question[];
  players: PlayerConfig[];
  inputMode: InputMode;
  muted: boolean;
  readOptionsAudio: boolean;
  lastGamepadEvent: GamepadPressEvent | null;
  gamepadEventSeq: number;
  onToggleMute: () => void;
  onToggleReadOptions: () => void;
  onExit: () => void;
}

type BoardPhase =
  | 'ready_roll'
  | 'rolling'
  | 'moving'
  | 'question'
  | 'result'
  | 'returning'
  | 'victory';

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D'];

export const BoardMode: React.FC<BoardModeProps> = ({
  questions,
  players,
  inputMode,
  muted,
  readOptionsAudio,
  lastGamepadEvent,
  gamepadEventSeq,
  onToggleMute,
  onToggleReadOptions,
  onExit,
}) => {
  const deckRef = useRef<QuestionDeck>(new QuestionDeck(questions));
  const isSolo = players.length === 1;
  const [positions, setPositions] = useState<number[]>(() => players.map(() => 0));
  const [correctCounts, setCorrectCounts] = useState<number[]>(() => players.map(() => 0));
  const [soloTurns, setSoloTurns] = useState(0);
  const [soloTotalQuestions, setSoloTotalQuestions] = useState(0);
  const [bestBoardTurns, setBestBoardTurns] = useState<number | null>(() => getBestBoardSoloTurns());
  const [soloBoardRecords, setSoloBoardRecords] = useState<BoardSoloRecordEntry[]>(() =>
    getBoardSoloRecords()
  );
  const [isNewSoloRecord, setIsNewSoloRecord] = useState(false);
  const [turnIndex, setTurnIndex] = useState(0);
  const [phase, setPhase] = useState<BoardPhase>('ready_roll');

  const [diceValue, setDiceValue] = useState(1);
  const [stepsRemaining, setStepsRemaining] = useState(0);
  const [originPos, setOriginPos] = useState(0);
  const [targetPos, setTargetPos] = useState(0);

  const [activeQuestion, setActiveQuestion] = useState<Question | null>(null);
  const [selectedOption, setSelectedOption] = useState<OptionKey | null>(null);
  const [focusedOptIndex, setFocusedOptIndex] = useState(0);
  const [wasCorrect, setWasCorrect] = useState<boolean | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [winnerIndex, setWinnerIndex] = useState<number | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string>('');

  const timersRef = useRef<number[]>([]);
  const clearAllTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  };
  const schedule = (fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  };

  useEffect(() => {
    return () => {
      clearAllTimers();
      soundEngine.stopNarration();
    };
  }, []);

  const currentPlayer = players[turnIndex];
  const currentPos = positions[turnIndex] ?? 0;

  const isGamepadAllowedForTurn = useCallback(
    (padIndex: number) => {
      if (currentPlayer.gamepadIndex === null) return true;
      return currentPlayer.gamepadIndex === padIndex;
    },
    [currentPlayer]
  );

  // Abrir carta da casa destino (com narração da pergunta + opções A-D!)
  const openQuestionForSpace = useCallback(
    (spaceIndex: number) => {
      const space = BOARD_SPACES[spaceIndex];
      const theme: ThemeId = space.theme ?? 1;
      const card = deckRef.current.drawByTheme(theme);
      if (!card) return;

      setActiveQuestion(card);
      setSelectedOption(null);
      setFocusedOptIndex(0);
      setWasCorrect(null);
      setPhase('question');
      soundEngine.playCardFlip();

      schedule(() => {
        soundEngine.speakQuestion(
          card.pergunta,
          card.audio,
          {
            onStart: () => setIsSpeaking(true),
            onEnd: () => setIsSpeaking(false),
          },
          readOptionsAudio ? card.opcoes : null
        );
      }, 320);
    },
    [readOptionsAudio]
  );

  // Rolar dado animado
  const handleRollDice = useCallback(() => {
    if (phase !== 'ready_roll') return;
    if (isSolo) setSoloTurns((t) => t + 1);
    setPhase('rolling');
    setBannerMsg('Girando o dado...');

    let ticks = 0;
    const totalTicks = 13;
    const finalRoll = rollFairDice();

    const tickLoop = () => {
      ticks++;
      if (ticks < totalTicks) {
        setDiceValue(rollFairDice());
        soundEngine.playDiceTick();
        schedule(tickLoop, 62 + ticks * 8);
      } else {
        setDiceValue(finalRoll);
        soundEngine.playDiceLand();
        const startPos = positions[turnIndex];
        const destPos = Math.min(FINISH_INDEX, startPos + finalRoll);
        const actualSteps = Math.max(1, destPos - startPos);

        setOriginPos(startPos);
        setTargetPos(destPos);
        setStepsRemaining(actualSteps);
        setPhase('moving');
        setBannerMsg(
          `Tirou ${finalRoll}! Use o joystick ou teclado para avançar ${actualSteps} ${actualSteps === 1 ? 'casa' : 'casas'}!`
        );
      }
    };

    tickLoop();
  }, [phase, positions, turnIndex]);

  // Avançar 1 casa com o joystick / teclado
  const handleStepForward = useCallback(() => {
    if (phase !== 'moving' || stepsRemaining <= 0) return;

    const nextPos = Math.min(FINISH_INDEX, positions[turnIndex] + 1);
    const nextRemaining = stepsRemaining - 1;

    setPositions((prev) => {
      const copy = [...prev];
      copy[turnIndex] = nextPos;
      return copy;
    });
    setStepsRemaining(nextRemaining);
    soundEngine.playStep(diceValue - nextRemaining);

    if (nextRemaining === 0) {
      setBannerMsg(
        nextPos === FINISH_INDEX
          ? 'CHEGOU AO GOL! Acerte a pergunta final para ser CAMPEÃO!'
          : `Casa ${nextPos} — Preparando carta...`
      );
      schedule(() => {
        openQuestionForSpace(nextPos);
      }, 520);
    } else {
      setBannerMsg(
        `Faltam ${nextRemaining} ${nextRemaining === 1 ? 'casa' : 'casas'}! Continue avançando`
      );
    }
  }, [phase, stepsRemaining, positions, turnIndex, diceValue, openQuestionForSpace]);

  // Confirmar resposta (A, B, C ou D)
  const handleConfirmAnswer = useCallback(
    (opt: OptionKey) => {
      if (phase !== 'question' || !activeQuestion) return;

      soundEngine.stopNarration();
      setIsSpeaking(false);
      setSelectedOption(opt);
      const ok = opt === activeQuestion.correta;
      setWasCorrect(ok);
      setPhase('result');

      const correctAnswerText = activeQuestion.opcoes[activeQuestion.correta];
      const nextSoloTotal = soloTotalQuestions + 1;
      if (isSolo) setSoloTotalQuestions(nextSoloTotal);

      if (ok) {
        soundEngine.playCorrect();
        const nextHits = (correctCounts[turnIndex] ?? 0) + 1;
        setCorrectCounts((prev) => prev.map((c, i) => (i === turnIndex ? c + 1 : c)));

        const arrivedAtFinish = positions[turnIndex] >= FINISH_INDEX;
        if (arrivedAtFinish) {
          setBannerMsg(`GOL DE TÍTULO! ${currentPlayer.name} É CAMPEÃO!`);
          schedule(() => {
            if (isSolo) {
              const acc = nextSoloTotal > 0 ? Math.round((nextHits / nextSoloTotal) * 100) : 100;
              const saved = saveBoardSoloRecord({
                playerName: currentPlayer.name,
                turns: Math.max(1, soloTurns),
                hits: nextHits,
                totalQuestions: nextSoloTotal,
                accuracy: acc,
              });
              setIsNewSoloRecord(saved.isNewRecord);
              setSoloBoardRecords(saved.topRecords);
              setBestBoardTurns(getBestBoardSoloTurns());
            }
            setWinnerIndex(turnIndex);
            setPhase('victory');
            soundEngine.playVictory();
            confetti({ particleCount: 160, spread: 95, origin: { y: 0.55 } });
            schedule(() => confetti({ particleCount: 100, spread: 120, origin: { y: 0.4 } }), 650);
          }, 2000);
        } else {
          setBannerMsg(`ACERTOU! ${currentPlayer.name} garante a casa ${positions[turnIndex]}!`);
          schedule(() => {
            setActiveQuestion(null);
            setTurnIndex((prev) => (prev + 1) % players.length);
            setPhase('ready_roll');
            setBannerMsg('');
          }, 2500);
        }
      } else {
        soundEngine.playWrong();
        setBannerMsg(
          `ERROU! Resposta certa: ${correctAnswerText}. Voltando para ${originPos === 0 ? 'a Largada' : `a casa ${originPos}`}!`
        );
        schedule(() => {
          setActiveQuestion(null);
          setPhase('returning');

          let cursor = positions[turnIndex];
          const stepBackLoop = () => {
            if (cursor > originPos) {
              cursor--;
              const snapshot = cursor;
              setPositions((prev) => {
                const copy = [...prev];
                copy[turnIndex] = snapshot;
                return copy;
              });
              soundEngine.playStepBack();
              schedule(stepBackLoop, 200);
            } else {
              schedule(() => {
                setTurnIndex((prev) => (prev + 1) % players.length);
                setPhase('ready_roll');
                setBannerMsg('');
              }, 480);
            }
          };
          stepBackLoop();
        }, 2600);
      }
    },
    [
      phase,
      activeQuestion,
      positions,
      turnIndex,
      currentPlayer,
      originPos,
      players.length,
      isSolo,
      soloTurns,
      soloTotalQuestions,
      correctCounts,
    ]
  );

  const handleRestart = () => {
    clearAllTimers();
    soundEngine.stopNarration();
    deckRef.current.reset();
    setPositions(players.map(() => 0));
    setCorrectCounts(players.map(() => 0));
    setSoloTurns(0);
    setSoloTotalQuestions(0);
    setIsNewSoloRecord(false);
    setTurnIndex(0);
    setPhase('ready_roll');
    setDiceValue(1);
    setStepsRemaining(0);
    setActiveQuestion(null);
    setWinnerIndex(null);
    setBannerMsg('');
  };

  // Controle por Gamepad (direcional navega e qualquer botão confirma)
  useEffect(() => {
    if (!lastGamepadEvent || gamepadEventSeq === 0) return;
    const { action } = lastGamepadEvent;

    if (phase === 'victory') {
      if (action === 'BUZZ' || action === 'START') handleRestart();
      return;
    }

    if (!isGamepadAllowedForTurn(lastGamepadEvent.gamepadIndex)) return;

    if (phase === 'ready_roll') {
      if (action === 'BUZZ' || action === 'START') handleRollDice();
      return;
    }

    if (phase === 'moving') {
      if (
        action === 'RIGHT' ||
        action === 'UP' ||
        action === 'DOWN' ||
        action === 'LEFT' ||
        action === 'BUZZ'
      ) {
        handleStepForward();
      }
      return;
    }

    if (phase === 'question') {
      if (action === 'UP' || action === 'LEFT') setFocusedOptIndex((i) => (i + 3) % 4);
      else if (action === 'DOWN' || action === 'RIGHT') setFocusedOptIndex((i) => (i + 1) % 4);
      else if (action === 'BUZZ' || action === 'START') handleConfirmAnswer(OPTION_KEYS[focusedOptIndex]);
    }
  }, [
    gamepadEventSeq,
    lastGamepadEvent,
    phase,
    isGamepadAllowedForTurn,
    handleRollDice,
    handleStepForward,
    handleConfirmAnswer,
    focusedOptIndex,
  ]);

  // Controle por Teclado (apenas Setas + Enter)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();

      if (phase === 'ready_roll' && (key === 'enter' || key === ' ')) {
        e.preventDefault();
        handleRollDice();
      } else if (
        phase === 'moving' &&
        (key === 'enter' ||
          key === ' ' ||
          key === 'arrowright' ||
          key === 'arrowup' ||
          key === 'arrowdown' ||
          key === 'arrowleft')
      ) {
        e.preventDefault();
        handleStepForward();
      } else if (phase === 'question') {
        if (key === 'arrowup' || key === 'arrowleft') {
          e.preventDefault();
          setFocusedOptIndex((i) => (i + 3) % 4);
        } else if (key === 'arrowdown' || key === 'arrowright') {
          e.preventDefault();
          setFocusedOptIndex((i) => (i + 1) % 4);
        } else if (key === 'enter') {
          e.preventDefault();
          handleConfirmAnswer(OPTION_KEYS[focusedOptIndex]);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, handleRollDice, handleStepForward, handleConfirmAnswer, focusedOptIndex]);

  const trackPathD = useMemo(() => {
    return BOARD_SPACES.map((sp, i) => `${i === 0 ? 'M' : 'L'} ${sp.x} ${sp.y}`).join(' ');
  }, []);

  const pinsBySpace = useMemo(() => {
    const map = new Map<number, number[]>();
    positions.forEach((pos, pIdx) => {
      const list = map.get(pos) || [];
      list.push(pIdx);
      map.set(pos, list);
    });
    return map;
  }, [positions]);

  const nextStepIndex = phase === 'moving' ? Math.min(FINISH_INDEX, currentPos + 1) : -1;

  // Divide jogadores entre lado esquerdo (índices pares: J1, J3) e direito (índices ímpares: J2, J4)
  const leftPlayers = players
    .map((player, index) => ({ player, index }))
    .filter(({ index }) => index % 2 === 0);
  const rightPlayers = players
    .map((player, index) => ({ player, index }))
    .filter(({ index }) => index % 2 === 1);

  return (
    <div className="board-mode-shell">
      {/* Barra superior limpa */}
      <header className="board-hud-bar">
        <button type="button" className="icon-pill-btn" onClick={onExit}>
          <ArrowLeft size={18} />
          <span>Menu</span>
        </button>

        <div className="buzzer-show-badge">
          <Dices size={18} color="#4ade80" />
          <span>TABULEIRO</span>
          <span className="target-pill">{TOTAL_NUMBERED_SPACES} CASAS</span>
          <span className="round-pill">VEZ: {currentPlayer.name.toUpperCase()}</span>
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className={`icon-pill-btn ${readOptionsAudio ? 'pill-active-green' : ''}`}
            onClick={onToggleReadOptions}
            title="Ler opções A, B, C, D em áudio"
          >
            <MessageSquareText size={17} />
            <span>Áudio Opções: {readOptionsAudio ? 'ON' : 'OFF'}</span>
          </button>
          <button type="button" className="icon-pill-btn" onClick={handleRestart} title="Reiniciar partida">
            <RotateCcw size={18} />
          </button>
          <button type="button" className="icon-pill-btn" onClick={onToggleMute} title="Som">
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
        </div>
      </header>

      {/* Palco principal: Avatar/LED Esquerda + Tabuleiro 60 Casas + Avatar/LED Direita */}
      <div className="board-stage">
        <div className="board-arena-3col">
          {/* Coluna Esquerda (Jogador 1 / Jogador 3) */}
          <aside className="board-side-column">
            {leftPlayers.map(({ player, index }) => (
              <BoardSidePlayerCard
                key={player.id}
                player={player}
                playerNumber={index + 1}
                position={positions[index]}
                totalSpaces={FINISH_INDEX}
                correctCount={correctCounts[index]}
                isTurn={index === turnIndex && phase !== 'victory'}
                side="left"
                compact={players.length > 2}
              />
            ))}
          </aside>

          {/* Campo de Futebol Central com 60 Casas */}
          <div className="stadium-board-wrap">
            <svg
              viewBox="0 0 1000 560"
              className="stadium-svg"
              role="img"
              aria-label="Tabuleiro de Futebol Os Cobras da Bola com 60 casas"
            >
              <defs>
                <linearGradient id="pitchBase" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#14532d" />
                  <stop offset="50%" stopColor="#166534" />
                  <stop offset="100%" stopColor="#14532d" />
                </linearGradient>
                <radialGradient id="stadiumGlow" cx="50%" cy="50%" r="55%">
                  <stop offset="0%" stopColor="#22c55e" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#052e16" stopOpacity="0" />
                </radialGradient>
                <filter id="pinShadow" x="-40%" y="-40%" width="180%" height="180%">
                  <feDropShadow dx="0" dy="4" stdDeviation="3" floodColor="#000" floodOpacity="0.6" />
                </filter>
              </defs>

              {/* Arquibancada escura ao redor */}
              <rect x="0" y="0" width="1000" height="560" rx="26" fill="#0f172a" />
              <rect x="14" y="14" width="972" height="532" rx="22" fill="#1e293b" stroke="#334155" strokeWidth="3" />

              {/* Torcida nas arquibancadas */}
              {Array.from({ length: 46 }).map((_, i) => (
                <g key={`crowd-${i}`} opacity="0.72">
                  <circle cx={34 + i * 20.5} cy={24} r={3.2} fill={['#facc15', '#ef4444', '#38bdf8', '#4ade80', '#fff'][i % 5]} />
                  <circle cx={34 + i * 20.5} cy={536} r={3.2} fill={['#4ade80', '#fff', '#facc15', '#38bdf8', '#ef4444'][i % 5]} />
                </g>
              ))}

              {/* Gramado com listras */}
              <rect x="34" y="36" width="932" height="488" rx="14" fill="url(#pitchBase)" />
              {Array.from({ length: 12 }).map((_, i) => (
                <rect
                  key={`stripe-${i}`}
                  x={34 + i * 77.6}
                  y={36}
                  width={38.8}
                  height={488}
                  fill="#22c55e"
                  opacity="0.11"
                />
              ))}
              <rect x="34" y="36" width="932" height="488" rx="14" fill="url(#stadiumGlow)" />

              {/* Marcações do campo */}
              <g stroke="#ffffff" strokeWidth="2.8" fill="none" opacity="0.48">
                <rect x="48" y="48" width="904" height="464" rx="4" />
                <line x1="500" y1="48" x2="500" y2="512" />
                <circle cx="500" cy="280" r="68" />
                <circle cx="500" cy="280" r="4" fill="#fff" />
                <rect x="48" y="168" width="110" height="224" />
                <rect x="48" y="218" width="42" height="124" />
                <rect x="842" y="168" width="110" height="224" />
                <rect x="910" y="218" width="42" height="124" />
              </g>

              {/* Mini Estádio central (livre entre os corredores 182 e 486!) */}
              <g transform="translate(500, 326)">
                <ellipse cx="0" cy="7" rx="92" ry="50" fill="#020617" opacity="0.46" />
                <ellipse cx="0" cy="0" rx="88" ry="46" fill="#cbd5e1" stroke="#475569" strokeWidth="3.5" />
                <ellipse cx="0" cy="-2" rx="72" ry="36" fill="#64748b" />
                <ellipse cx="0" cy="-2" rx="54" ry="25" fill="#16a34a" stroke="#e2e8f0" strokeWidth="1.6" />
                <line x1="0" y1="-27" x2="0" y2="23" stroke="#fff" strokeWidth="1.3" opacity="0.82" />
                <circle cx="0" cy="-2" r="8" fill="none" stroke="#fff" strokeWidth="1.3" opacity="0.82" />
              </g>

              {/* Trilha escura ligando as 60 casas */}
              <path
                d={trackPathD}
                fill="none"
                stroke="#020617"
                strokeWidth="19"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity="0.72"
              />
              <path
                d={trackPathD}
                fill="none"
                stroke="#ffffff"
                strokeWidth="1.8"
                strokeDasharray="6 8"
                opacity="0.34"
              />

              {/* Casas 1..60 + LARGADA + CHEGADA */}
              {BOARD_SPACES.map((space) => {
                const isStart = space.type === 'start';
                const isFinish = space.type === 'finish';
                const isNextStep = space.index === nextStepIndex;
                const isInMoveRange =
                  phase === 'moving' && space.index > currentPos && space.index <= targetPos;
                const fill = isStart
                  ? '#0f172a'
                  : isFinish
                    ? '#facc15'
                    : space.theme
                      ? THEME_META[space.theme].color
                      : '#64748b';

                if (isStart || isFinish) {
                  return (
                    <g key={space.index} transform={`translate(${space.x}, ${space.y})`}>
                      {isNextStep && (
                        <circle r="34" fill="none" stroke="#fde047" strokeWidth="5" className="svg-pulse-ring" />
                      )}
                      <rect
                        x="-22"
                        y="-46"
                        width="44"
                        height="92"
                        rx="9"
                        fill={isStart ? '#0f172a' : '#f59e0b'}
                        stroke="#ffffff"
                        strokeWidth="3.2"
                      />
                      <text
                        x="0"
                        y="4"
                        textAnchor="middle"
                        fill={isStart ? '#f8fafc' : '#111827'}
                        fontSize="11.5"
                        fontWeight="900"
                        transform={`rotate(${isStart ? -90 : 90})`}
                        letterSpacing="1.3"
                      >
                        {isStart ? 'LARGADA' : 'CHEGADA'}
                      </text>
                    </g>
                  );
                }

                return (
                  <g key={space.index} transform={`translate(${space.x}, ${space.y})`}>
                    {isInMoveRange && <circle r="21" fill="#fde047" opacity="0.3" />}
                    {isNextStep && (
                      <circle r="23" fill="none" stroke="#fde047" strokeWidth="4.2" className="svg-pulse-ring" />
                    )}
                    <circle
                      r="14.5"
                      fill={fill}
                      stroke={isNextStep ? '#fde047' : '#ffffff'}
                      strokeWidth={isNextStep ? '3.5' : '2.4'}
                    />
                    <text
                      x="0"
                      y="4"
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="9.8"
                      fontWeight="900"
                      opacity="0.95"
                    >
                      {space.index}
                    </text>
                  </g>
                );
              })}

              {/* Pinos dos jogadores */}
              {players.map((p, pIdx) => {
                const pos = positions[pIdx];
                const space = BOARD_SPACES[pos] || BOARD_SPACES[0];
                const siblings = pinsBySpace.get(pos) || [pIdx];
                const slot = siblings.indexOf(pIdx);
                const totalSiblings = siblings.length;
                const offsetAngle = (slot / Math.max(1, totalSiblings)) * Math.PI * 2;
                const spread = totalSiblings > 1 ? 11 : 0;
                const px = space.x + Math.cos(offsetAngle) * spread;
                const py = space.y + Math.sin(offsetAngle) * spread - 9;
                const isTurn = pIdx === turnIndex;

                return (
                  <g
                    key={`pin-${p.id}`}
                    style={{
                      transform: `translate(${px}px, ${py}px)`,
                      transition: 'transform 200ms cubic-bezier(0.34, 1.56, 0.64, 1)',
                    }}
                    filter="url(#pinShadow)"
                  >
                    {isTurn && (
                      <circle cx="0" cy="7" r="16" fill="none" stroke="#ffffff" strokeWidth="2.8" opacity="0.88" />
                    )}
                    <path
                      d="M -10 11 L -4.5 -11 Q 0 -16 4.5 -11 L 10 11 Q 0 16 -10 11 Z"
                      fill={p.color}
                      stroke="#ffffff"
                      strokeWidth="2.2"
                    />
                    <circle cx="0" cy="-11" r="5.8" fill={p.color} stroke="#ffffff" strokeWidth="2" />
                    <text x="0" y="6" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="900">
                      {pIdx + 1}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Coluna Direita (Jogador 2 / Jogador 4 — ou Painel de Recorde no Modo 1P Solo!) */}
          <aside className="board-side-column">
            {isSolo ? (
              <div className="board-side-card board-solo-record-card">
                <div className="side-turn-pill" style={{ background: '#f59e0b', color: '#0f172a' }}>
                  MODO SOLO
                </div>
                <div className="side-arcade-name eb-name-right" style={{ marginTop: 6 }}>
                  DESAFIO
                </div>
                <div className="side-led-panel">
                  <LedScoreDisplay value={soloTurns} minDigits={2} height={60} label="JOGADAS" />
                </div>
                <div className="side-led-panel">
                  <LedScoreDisplay
                    value={bestBoardTurns ?? 0}
                    minDigits={2}
                    height={52}
                    color="#facc15"
                    label={bestBoardTurns ? '🏆 RECORDE' : 'SEM RECORDE'}
                  />
                </div>
                <div className="side-stats-row">
                  <span className="side-hits-tag">
                    🎯{' '}
                    {soloTotalQuestions > 0
                      ? `${Math.round(((correctCounts[0] ?? 0) / soloTotalQuestions) * 100)}% acertos`
                      : '0% acertos'}
                  </span>
                </div>
              </div>
            ) : (
              rightPlayers.map(({ player, index }) => (
                <BoardSidePlayerCard
                  key={player.id}
                  player={player}
                  playerNumber={index + 1}
                  position={positions[index]}
                  totalSpaces={FINISH_INDEX}
                  correctCount={correctCounts[index]}
                  isTurn={index === turnIndex && phase !== 'victory'}
                  side="right"
                  compact={players.length > 2}
                />
              ))
            )}
          </aside>
        </div>

        {/* Dock inferior do Dado e Avanço */}
        <div className="board-action-dock" style={{ '--p-color': currentPlayer.color } as React.CSSProperties}>
          <div className="dock-left">
            <div className="dock-turn-avatar" style={{ background: currentPlayer.color }}>
              J{turnIndex + 1}
            </div>
            <div>
              <div className="dock-turn-label">VEZ DE {currentPlayer.name.toUpperCase()}</div>
              <div className="dock-turn-hint">
                {bannerMsg ||
                  (phase === 'ready_roll'
                    ? inputMode === 'keyboard'
                      ? 'Aperte Enter para jogar o dado!'
                      : 'Aperte qualquer botão no joystick para jogar o dado!'
                    : 'Acompanhe a jogada!')}
              </div>
            </div>
          </div>

          <div className="dock-center">
            <Dice3D
              value={diceValue}
              rolling={phase === 'rolling'}
              disabled={phase !== 'ready_roll'}
              onClick={handleRollDice}
              accentColor={currentPlayer.color}
            />

            {phase === 'ready_roll' && (
              <button type="button" className="dock-primary-btn" onClick={handleRollDice}>
                <Dices size={22} />
                <span>JOGAR DADO</span>
              </button>
            )}

            {phase === 'moving' && (
              <button
                type="button"
                className="dock-primary-btn dock-step-btn animate-pulse-soft"
                onClick={handleStepForward}
              >
                <ArrowRight size={22} />
                <span>AVANÇAR CASA ({stepsRemaining} restante{stepsRemaining > 1 ? 's' : ''})</span>
              </button>
            )}
          </div>

          <div className="dock-legend">
            {([1, 2, 3, 4] as ThemeId[]).map((t) => (
              <span key={t} className="legend-chip">
                <i style={{ background: THEME_META[t].color }} />
                {THEME_META[t].legendLabel}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Modal da Carta de Pergunta */}
      {activeQuestion && (phase === 'question' || phase === 'result') && (
        <div className="card-modal-backdrop">
          <div className="card-modal-container">
            <div className="card-modal-banner" style={{ borderColor: currentPlayer.color }}>
              <span className="modal-player-badge" style={{ background: currentPlayer.color }}>
                {currentPlayer.name}
              </span>
              {phase === 'question' ? (
                <span>
                  {inputMode === 'keyboard'
                    ? `Use as Setas ↑↓ e Enter para responder e garantir a casa ${positions[turnIndex]}!`
                    : `Use o direcional e qualquer botão para responder e garantir a casa ${positions[turnIndex]}!`}
                </span>
              ) : (
                <span className={wasCorrect ? 'banner-correct-text' : 'banner-wrong-text'}>
                  {bannerMsg}
                </span>
              )}
            </div>

            <QuestionCard
              question={activeQuestion}
              selectedOption={selectedOption}
              focusedIndex={focusedOptIndex}
              revealed={phase === 'result'}
              isSpeaking={isSpeaking}
              onSelectOption={handleConfirmAnswer}
              onReplayAudio={() =>
                soundEngine.speakQuestion(
                  activeQuestion.pergunta,
                  activeQuestion.audio,
                  {
                    onStart: () => setIsSpeaking(true),
                    onEnd: () => setIsSpeaking(false),
                  },
                  readOptionsAudio ? activeQuestion.opcoes : null
                )
              }
            />
          </div>
        </div>
      )}

      {/* Modal de Vitória */}
      {phase === 'victory' && winnerIndex !== null && (
        <div className="victory-overlay">
          <div className="victory-card animate-pop solo-gameover-card">
            <Crown size={76} color="#facc15" fill="#fde047" />
            <span className="victory-eyebrow">
              {isSolo
                ? isNewSoloRecord
                  ? '🔥 NOVO RECORDE NO TABULEIRO SOLO!'
                  : 'TABULEIRO SOLO CONCLUÍDO!'
                : 'CAMPEÃO DO TABULEIRO'}
            </span>
            <h1 style={{ color: players[winnerIndex].color }}>{players[winnerIndex].name}</h1>
            <p>
              {isSolo
                ? `Completou as ${TOTAL_NUMBERED_SPACES} casas em ${soloTurns} jogadas (${correctCounts[0]}/${soloTotalQuestions} acertos)!`
                : `Chegou ao gol final após ${TOTAL_NUMBERED_SPACES} casas e provou que é Cobra da Bola!`}
            </p>
            {isSolo && soloBoardRecords.length > 0 && (
              <div className="hof-list hof-modal-list">
                {soloBoardRecords.map((rec, i) => (
                  <div key={rec.id} className={`hof-row ${i === 0 ? 'hof-first' : ''}`}>
                    <span className="hof-rank">#{i + 1}</span>
                    <span className="hof-name">{rec.playerName}</span>
                    <span className="hof-streak">🎯 {rec.accuracy}%</span>
                    <strong className="hof-score">{rec.turns} jog.</strong>
                  </div>
                ))}
              </div>
            )}
            <div className="victory-actions">
              <button type="button" className="btn-start-mode btn-start-board" onClick={handleRestart}>
                JOGAR NOVAMENTE
              </button>
              <button type="button" className="icon-pill-btn large" onClick={onExit}>
                VOLTAR AO MENU
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
