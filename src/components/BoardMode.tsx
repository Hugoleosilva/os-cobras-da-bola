import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  Crown,
  Dices,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ControllerLayout,
  OptionKey,
  PlayerConfig,
  Question,
  THEME_META,
  ThemeId,
} from '../types';
import { BOARD_SPACES, FINISH_INDEX } from '../data/boardPath';
import { QuestionDeck } from '../utils/deck';
import { soundEngine } from '../utils/sound';
import { GamepadPressEvent } from '../hooks/useGamepads';
import { Dice3D } from './Dice3D';
import { QuestionCard } from './QuestionCard';

interface BoardModeProps {
  questions: Question[];
  players: PlayerConfig[];
  controllerLayout: ControllerLayout;
  muted: boolean;
  lastGamepadEvent: GamepadPressEvent | null;
  gamepadEventSeq: number;
  onToggleMute: () => void;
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
  controllerLayout,
  muted,
  lastGamepadEvent,
  gamepadEventSeq,
  onToggleMute,
  onExit,
}) => {
  const deckRef = useRef<QuestionDeck>(new QuestionDeck(questions));
  const [positions, setPositions] = useState<number[]>(() => players.map(() => 0));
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

  // Verifica se um gamepad pertence ao jogador da vez (ou se jogador aceita qualquer controle)
  const isGamepadAllowedForTurn = useCallback(
    (padIndex: number) => {
      if (currentPlayer.gamepadIndex === null) return true;
      return currentPlayer.gamepadIndex === padIndex;
    },
    [currentPlayer]
  );

  // Abrir carta da casa destino
  const openQuestionForSpace = useCallback((spaceIndex: number) => {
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
      soundEngine.speakQuestion(card.pergunta, card.audio, {
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      });
    }, 350);
  }, []);

  // Rolar dado animado
  const handleRollDice = useCallback(() => {
    if (phase !== 'ready_roll') return;
    setPhase('rolling');
    setBannerMsg('Girando o dado...');

    let ticks = 0;
    const totalTicks = 13;
    const finalRoll = Math.floor(Math.random() * 6) + 1;

    const tickLoop = () => {
      ticks++;
      if (ticks < totalTicks) {
        setDiceValue(Math.floor(Math.random() * 6) + 1);
        soundEngine.playDiceTick();
        schedule(tickLoop, 65 + ticks * 8);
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
          `Tirou ${finalRoll}! Use o joystick para avançar ${actualSteps} ${actualSteps === 1 ? 'casa' : 'casas'}!`
        );
      }
    };

    tickLoop();
  }, [phase, positions, turnIndex]);

  // Avançar 1 casa com o joystick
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
      }, 550);
    } else {
      setBannerMsg(
        `Faltam ${nextRemaining} ${nextRemaining === 1 ? 'casa' : 'casas'}! Continue avançando no joystick`
      );
    }
  }, [phase, stepsRemaining, positions, turnIndex, diceValue, openQuestionForSpace]);

  // Avançar todas as casas restantes rapidamente (atalho se quiser)
  const handleConfirmAnswer = useCallback(
    (opt: OptionKey) => {
      if (phase !== 'question' || !activeQuestion) return;

      soundEngine.stopNarration();
      setIsSpeaking(false);
      setSelectedOption(opt);
      const ok = opt === activeQuestion.correta;
      setWasCorrect(ok);
      setPhase('result');

      if (ok) {
        soundEngine.playCorrect();
        const arrivedAtFinish = positions[turnIndex] >= FINISH_INDEX;
        if (arrivedAtFinish) {
          setBannerMsg(`GOL DE TÍTULO! ${currentPlayer.name} É CAMPEÃO!`);
          schedule(() => {
            setWinnerIndex(turnIndex);
            setPhase('victory');
            soundEngine.playVictory();
            confetti({ particleCount: 160, spread: 95, origin: { y: 0.55 } });
            schedule(() => confetti({ particleCount: 100, spread: 120, origin: { y: 0.4 } }), 650);
          }, 1800);
        } else {
          setBannerMsg(`ACERTOU! ${currentPlayer.name} permanece na casa ${positions[turnIndex]}!`);
          schedule(() => {
            setActiveQuestion(null);
            setTurnIndex((prev) => (prev + 1) % players.length);
            setPhase('ready_roll');
            setBannerMsg('');
          }, 2300);
        }
      } else {
        soundEngine.playWrong();
        setBannerMsg(
          `ERROU! ${currentPlayer.name} volta automaticamente para a casa ${originPos === 0 ? 'Largada' : originPos}!`
        );
        schedule(() => {
          setActiveQuestion(null);
          setPhase('returning');

          // Volta animada casa por casa até originPos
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
              schedule(stepBackLoop, 220);
            } else {
              schedule(() => {
                setTurnIndex((prev) => (prev + 1) % players.length);
                setPhase('ready_roll');
                setBannerMsg('');
              }, 500);
            }
          };
          stepBackLoop();
        }, 2500);
      }
    },
    [phase, activeQuestion, positions, turnIndex, currentPlayer, originPos, players.length]
  );

  // Reiniciar partida
  const handleRestart = () => {
    clearAllTimers();
    soundEngine.stopNarration();
    deckRef.current.reset();
    setPositions(players.map(() => 0));
    setTurnIndex(0);
    setPhase('ready_roll');
    setDiceValue(1);
    setStepsRemaining(0);
    setActiveQuestion(null);
    setWinnerIndex(null);
    setBannerMsg('');
  };

  // Controle por Gamepad Bluetooth
  useEffect(() => {
    if (!lastGamepadEvent || gamepadEventSeq === 0) return;
    if (phase === 'victory') {
      if (lastGamepadEvent.action === 'A' || lastGamepadEvent.action === 'START') {
        handleRestart();
      }
      return;
    }

    if (!isGamepadAllowedForTurn(lastGamepadEvent.gamepadIndex)) return;

    const { action } = lastGamepadEvent;

    if (phase === 'ready_roll') {
      if (action === 'A' || action === 'X' || action === 'START') {
        handleRollDice();
      }
      return;
    }

    if (phase === 'moving') {
      if (
        action === 'RIGHT' ||
        action === 'UP' ||
        action === 'DOWN' ||
        action === 'LEFT' ||
        action === 'A'
      ) {
        handleStepForward();
      }
      return;
    }

    if (phase === 'question') {
      // Mapeamento direto dos 4 botões coloridos: □/X = A, △/Y = B, ○/B = C, ✕/A = D
      if (action === 'X') handleConfirmAnswer('A');
      else if (action === 'Y') handleConfirmAnswer('B');
      else if (action === 'B') handleConfirmAnswer('C');
      else if (action === 'A') handleConfirmAnswer('D');
      else if (action === 'UP') setFocusedOptIndex((i) => (i + 3) % 4);
      else if (action === 'DOWN') setFocusedOptIndex((i) => (i + 1) % 4);
      else if (action === 'START') handleConfirmAnswer(OPTION_KEYS[focusedOptIndex]);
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

  // Controle por Teclado (backup e testes rápidos no notebook)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();

      if (phase === 'ready_roll' && (key === ' ' || key === 'enter')) {
        e.preventDefault();
        handleRollDice();
      } else if (
        phase === 'moving' &&
        (key === ' ' ||
          key === 'enter' ||
          key === 'arrowright' ||
          key === 'arrowup' ||
          key === 'arrowdown' ||
          key === 'arrowleft')
      ) {
        e.preventDefault();
        handleStepForward();
      } else if (phase === 'question') {
        if (key === '1' || key === 'a') handleConfirmAnswer('A');
        else if (key === '2' || key === 'b') handleConfirmAnswer('B');
        else if (key === '3' || key === 'c') handleConfirmAnswer('C');
        else if (key === '4' || key === 'd') handleConfirmAnswer('D');
        else if (key === 'arrowup') {
          e.preventDefault();
          setFocusedOptIndex((i) => (i + 3) % 4);
        } else if (key === 'arrowdown') {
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

  // Caminho SVG ligando todas as casas
  const trackPathD = useMemo(() => {
    return BOARD_SPACES.map((sp, i) => `${i === 0 ? 'M' : 'L'} ${sp.x} ${sp.y}`).join(' ');
  }, []);

  // Agrupa pinos por casa para não sobrepor totalmente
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

  return (
    <div className="board-mode-shell">
      {/* Barra superior com placar dos jogadores */}
      <header className="board-hud-bar">
        <button type="button" className="icon-pill-btn" onClick={onExit}>
          <ArrowLeft size={18} />
          <span>Menu</span>
        </button>

        <div className="board-players-strip">
          {players.map((p, idx) => {
            const active = idx === turnIndex && phase !== 'victory';
            const pos = positions[idx];
            return (
              <div
                key={p.id}
                className={`hud-player-pill ${active ? 'hud-player-active' : ''}`}
                style={{ '--p-color': p.color } as React.CSSProperties}
              >
                <span className="hud-pin-dot" style={{ background: p.color }} />
                <div className="hud-player-info">
                  <span className="hud-player-name">{p.name}</span>
                  <span className="hud-player-pos">
                    {pos === 0 ? 'Largada' : pos >= FINISH_INDEX ? 'CHEGADA!' : `Casa ${pos}/${FINISH_INDEX}`}
                  </span>
                </div>
                {active && <span className="turn-tag">SUA VEZ</span>}
              </div>
            );
          })}
        </div>

        <div className="topbar-right">
          <button type="button" className="icon-pill-btn" onClick={handleRestart} title="Reiniciar partida">
            <RotateCcw size={18} />
          </button>
          <button type="button" className="icon-pill-btn" onClick={onToggleMute} title="Som">
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
        </div>
      </header>

      {/* Área principal: Tabuleiro + Painel de Ação lateral/inferior */}
      <div className="board-stage">
        <div className="stadium-board-wrap">
          <svg
            viewBox="0 0 1000 560"
            className="stadium-svg"
            role="img"
            aria-label="Tabuleiro de Futebol Os Cobras da Bola"
          >
            <defs>
              <linearGradient id="pitchBase" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#14532d" />
                <stop offset="50%" stopColor="#166534" />
                <stop offset="100%" stopColor="#14532d" />
              </linearGradient>
              <radialGradient id="stadiumGlow" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor="#22c55e" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#052e16" stopOpacity="0" />
              </radialGradient>
              <filter id="pinShadow" x="-40%" y="-40%" width="180%" height="180%">
                <feDropShadow dx="0" dy="4" stdDeviation="3" floodColor="#000" floodOpacity="0.55" />
              </filter>
            </defs>

            {/* Arquibancada escura ao redor */}
            <rect x="0" y="0" width="1000" height="560" rx="26" fill="#0f172a" />
            <rect x="14" y="14" width="972" height="532" rx="22" fill="#1e293b" stroke="#334155" strokeWidth="3" />

            {/* Pontinhos estilizados de torcida na borda */}
            {Array.from({ length: 46 }).map((_, i) => (
              <g key={`crowd-${i}`} opacity="0.65">
                <circle cx={34 + i * 20.5} cy={24} r={3.2} fill={['#facc15', '#ef4444', '#38bdf8', '#4ade80', '#fff'][i % 5]} />
                <circle cx={34 + i * 20.5} cy={536} r={3.2} fill={['#4ade80', '#fff', '#facc15', '#38bdf8', '#ef4444'][i % 5]} />
              </g>
            ))}

            {/* Gramado principal com listras de campo */}
            <rect x="38" y="38" width="924" height="484" rx="14" fill="url(#pitchBase)" />
            {Array.from({ length: 12 }).map((_, i) => (
              <rect
                key={`stripe-${i}`}
                x={38 + i * 77}
                y={38}
                width={38.5}
                height={484}
                fill="#22c55e"
                opacity="0.11"
              />
            ))}
            <rect x="38" y="38" width="924" height="484" rx="14" fill="url(#stadiumGlow)" />

            {/* Marcações brancas oficiais do campo */}
            <g stroke="#ffffff" strokeWidth="3" fill="none" opacity="0.52">
              <rect x="54" y="54" width="892" height="452" rx="4" />
              <line x1="500" y1="54" x2="500" y2="506" />
              <circle cx="500" cy="280" r="68" />
              <circle cx="500" cy="280" r="4" fill="#fff" />
              {/* Área Esquerda (Largada) */}
              <rect x="54" y="168" width="115" height="224" />
              <rect x="54" y="218" width="46" height="124" />
              {/* Área Direita (Chegada) */}
              <rect x="831" y="168" width="115" height="224" />
              <rect x="900" y="218" width="46" height="124" />
            </g>

            {/* Mini Estádio decorativo central (homenagem ao tabuleiro físico!) */}
            <g transform="translate(382, 232)">
              <ellipse cx="0" cy="6" rx="74" ry="42" fill="#020617" opacity="0.45" />
              <ellipse cx="0" cy="0" rx="70" ry="38" fill="#cbd5e1" stroke="#475569" strokeWidth="3" />
              <ellipse cx="0" cy="-2" rx="58" ry="30" fill="#64748b" />
              <ellipse cx="0" cy="-2" rx="44" ry="21" fill="#16a34a" stroke="#e2e8f0" strokeWidth="1.5" />
              <line x1="0" y1="-23" x2="0" y2="19" stroke="#fff" strokeWidth="1.2" opacity="0.8" />
              <circle cx="0" cy="-2" r="7" fill="none" stroke="#fff" strokeWidth="1.2" opacity="0.8" />
            </g>

            {/* Trilha escura ligando as casas */}
            <path
              d={trackPathD}
              fill="none"
              stroke="#020617"
              strokeWidth="22"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.72"
            />
            <path
              d={trackPathD}
              fill="none"
              stroke="#ffffff"
              strokeWidth="2"
              strokeDasharray="6 8"
              opacity="0.35"
            />

            {/* Casas do tabuleiro */}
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
                      <circle r="36" fill="none" stroke="#fde047" strokeWidth="5" className="svg-pulse-ring" />
                    )}
                    <rect
                      x="-26"
                      y="-46"
                      width="52"
                      height="92"
                      rx="10"
                      fill={isStart ? '#0f172a' : '#f59e0b'}
                      stroke="#ffffff"
                      strokeWidth="3.5"
                    />
                    <text
                      x="0"
                      y="4"
                      textAnchor="middle"
                      fill={isStart ? '#f8fafc' : '#111827'}
                      fontSize="12"
                      fontWeight="900"
                      transform={`rotate(${isStart ? -90 : 90})`}
                      letterSpacing="1.4"
                    >
                      {isStart ? 'LARGADA' : 'CHEGADA'}
                    </text>
                  </g>
                );
              }

              return (
                <g key={space.index} transform={`translate(${space.x}, ${space.y})`}>
                  {isInMoveRange && (
                    <circle r="24" fill="#fde047" opacity="0.28" />
                  )}
                  {isNextStep && (
                    <circle r="27" fill="none" stroke="#fde047" strokeWidth="4.5" className="svg-pulse-ring" />
                  )}
                  <circle
                    r="16.5"
                    fill={fill}
                    stroke={isNextStep ? '#fde047' : '#ffffff'}
                    strokeWidth={isNextStep ? '4' : '3'}
                  />
                  <text
                    x="0"
                    y="4.5"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="10.5"
                    fontWeight="800"
                    opacity="0.92"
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
              const spread = totalSiblings > 1 ? 13 : 0;
              const px = space.x + Math.cos(offsetAngle) * spread;
              const py = space.y + Math.sin(offsetAngle) * spread - 10;
              const isTurn = pIdx === turnIndex;

              return (
                <g
                  key={`pin-${p.id}`}
                  style={{
                    transform: `translate(${px}px, ${py}px)`,
                    transition: 'transform 220ms cubic-bezier(0.34, 1.56, 0.64, 1)',
                  }}
                  filter="url(#pinShadow)"
                >
                  {isTurn && (
                    <circle cx="0" cy="8" r="18" fill="none" stroke="#ffffff" strokeWidth="3" opacity="0.85" />
                  )}
                  {/* Cone / Pino estilo tabuleiro */}
                  <path
                    d="M -11 12 L -5 -12 Q 0 -18 5 -12 L 11 12 Q 0 18 -11 12 Z"
                    fill={p.color}
                    stroke="#ffffff"
                    strokeWidth="2.4"
                  />
                  <circle cx="0" cy="-12" r="6.5" fill={p.color} stroke="#ffffff" strokeWidth="2.2" />
                  <text
                    x="0"
                    y="7"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="9.5"
                    fontWeight="900"
                  >
                    {pIdx + 1}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Barra de controle inferior fixa para a TV */}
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
                    ? 'Aperte o botão no joystick (ou Espaço) para jogar o dado!'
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
                {THEME_META[t].shortBottom}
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
                  Escolha <strong>A, B, C ou D</strong> no joystick para garantir a casa {positions[turnIndex]}!
                </span>
              ) : (
                <span className={wasCorrect ? 'banner-correct-text' : 'banner-wrong-text'}>
                  {bannerMsg}
                </span>
              )}
            </div>

            <QuestionCard
              question={activeQuestion}
              controllerLayout={controllerLayout}
              selectedOption={selectedOption}
              focusedIndex={focusedOptIndex}
              revealed={phase === 'result'}
              isSpeaking={isSpeaking}
              onSelectOption={handleConfirmAnswer}
              onReplayAudio={() =>
                soundEngine.speakQuestion(activeQuestion.pergunta, activeQuestion.audio, {
                  onStart: () => setIsSpeaking(true),
                  onEnd: () => setIsSpeaking(false),
                })
              }
            />
          </div>
        </div>
      )}

      {/* Modal de Vitória */}
      {phase === 'victory' && winnerIndex !== null && (
        <div className="victory-overlay">
          <div className="victory-card animate-pop">
            <Crown size={76} color="#facc15" fill="#fde047" />
            <span className="victory-eyebrow">CAMPEÃO DO TABULEIRO</span>
            <h1 style={{ color: players[winnerIndex].color }}>{players[winnerIndex].name}</h1>
            <p>Chegou ao gol final e provou que entende tudo de futebol!</p>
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
