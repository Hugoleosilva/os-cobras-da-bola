import React, { useCallback, useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Eye,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  PlayerConfig,
  Question,
  THEME_META,
} from '../types';
import { QuestionDeck } from '../utils/deck';
import { soundEngine } from '../utils/sound';
import { GamepadPressEvent } from '../hooks/useGamepads';
import { ThemeBadgeIcon } from './QuestionCard';

interface BuzzerModeProps {
  questions: Question[];
  players: [PlayerConfig, PlayerConfig];
  targetScore: 10 | 15 | 20;
  muted: boolean;
  lastGamepadEvent: GamepadPressEvent | null;
  gamepadEventSeq: number;
  onToggleMute: () => void;
  onExit: () => void;
}

type BuzzerPhase =
  | 'ready' // Aguardando iniciar próxima pergunta
  | 'listening' // Áudio tocando, sirenes armadas!
  | 'answering' // Um jogador bateu a sirene: áudio pausado + 5s na tela
  | 'judging' // Resposta certa revelada na tela: outro jogador confirma Acertou/Errou
  | 'feedback' // Animação de +1 ponto ou Torta na Cara (-1 ponto)
  | 'victory';

const ANSWER_SECONDS = 5;

export const BuzzerMode: React.FC<BuzzerModeProps> = ({
  questions,
  players,
  targetScore,
  muted,
  lastGamepadEvent,
  gamepadEventSeq,
  onToggleMute,
  onExit,
}) => {
  const deckRef = useRef<QuestionDeck>(new QuestionDeck(questions));

  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [roundNum, setRoundNum] = useState(0);
  const [phase, setPhase] = useState<BuzzerPhase>('ready');
  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const [buzzedPlayer, setBuzzedPlayer] = useState<0 | 1 | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(ANSWER_SECONDS);
  const [timeExpired, setTimeExpired] = useState(false);
  const [feedbackState, setFeedbackState] = useState<{
    player: 0 | 1;
    correct: boolean;
    reason: string;
  } | null>(null);
  const [winner, setWinner] = useState<0 | 1 | null>(null);

  const countdownRef = useRef<number | null>(null);
  const nextTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    if (countdownRef.current) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    if (nextTimerRef.current) {
      window.clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearTimers();
      soundEngine.stopNarration();
    };
  }, []);

  // Identifica qual jogador (0 ou 1) pertence ao gamepadIndex
  const resolvePlayerForGamepad = useCallback(
    (padIndex: number): 0 | 1 | null => {
      if (players[0].gamepadIndex === padIndex) return 0;
      if (players[1].gamepadIndex === padIndex) return 1;
      // Fallback automático: Joystick 0 -> Jogador 1, Joystick 1 -> Jogador 2
      if (players[0].gamepadIndex === null && padIndex === 0) return 0;
      if (players[1].gamepadIndex === null && padIndex === 1) return 1;
      return padIndex % 2 === 0 ? 0 : 1;
    },
    [players]
  );

  // Iniciar rodada (sorteia carta e toca o áudio!)
  const startRound = useCallback(() => {
    clearTimers();
    const card = deckRef.current.drawAny();
    if (!card) return;

    setCurrentQuestion(card);
    setRoundNum((r) => r + 1);
    setBuzzedPlayer(null);
    setSecondsLeft(ANSWER_SECONDS);
    setTimeExpired(false);
    setFeedbackState(null);
    setPhase('listening');

    soundEngine.playCardFlip();
    nextTimerRef.current = window.setTimeout(() => {
      soundEngine.speakQuestion(card.pergunta, card.audio, {
        onStart: () => setIsSpeaking(true),
        onEnd: () => setIsSpeaking(false),
      });
    }, 300);
  }, []);

  // Revelar resposta certa para o outro jogador confirmar
  const openJudgeScreen = useCallback((expired = false) => {
    if (countdownRef.current) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    setTimeExpired(expired);
    setPhase('judging');
  }, []);

  // Bater a sirene!
  const triggerBuzzer = useCallback(
    (playerIdx: 0 | 1) => {
      if (phase !== 'listening') return;

      // PAUSA IMEDIATAMENTE O ÁUDIO DA PERGUNTA!
      soundEngine.stopNarration();
      setIsSpeaking(false);

      // Toca sirene estilo Passa ou Repassa
      soundEngine.playSiren(playerIdx);

      setBuzzedPlayer(playerIdx);
      setSecondsLeft(ANSWER_SECONDS);
      setTimeExpired(false);
      setPhase('answering');

      let remaining = ANSWER_SECONDS;
      countdownRef.current = window.setInterval(() => {
        remaining -= 1;
        setSecondsLeft(remaining);
        if (remaining > 0) {
          soundEngine.playCountdownTick(remaining);
        } else {
          if (countdownRef.current) {
            window.clearInterval(countdownRef.current);
            countdownRef.current = null;
          }
          soundEngine.playTimeUp();
          openJudgeScreen(true);
        }
      }, 1000);
    },
    [phase, openJudgeScreen]
  );

  // Outro jogador confirma: Acertou (+1) ou Errou (-1)
  const submitJudgement = useCallback(
    (correct: boolean) => {
      if (phase !== 'judging' || buzzedPlayer === null) return;

      const updated: [number, number] = [...scores] as [number, number];
      if (correct) {
        updated[buzzedPlayer] = updated[buzzedPlayer] + 1;
        soundEngine.playCorrect();
      } else {
        updated[buzzedPlayer] = Math.max(0, updated[buzzedPlayer] - 1);
        soundEngine.playPieSplat();
      }

      setScores(updated);
      setFeedbackState({
        player: buzzedPlayer,
        correct,
        reason: correct
          ? '+1 PONTO!'
          : timeExpired
            ? 'TEMPO ESGOTADO! -1 PONTO!'
            : 'TORTA NA CARA! -1 PONTO!',
      });
      setPhase('feedback');

      if (updated[buzzedPlayer] >= targetScore) {
        nextTimerRef.current = window.setTimeout(() => {
          setWinner(buzzedPlayer);
          setPhase('victory');
          soundEngine.playVictory();
          confetti({ particleCount: 170, spread: 100, origin: { y: 0.55 } });
          nextTimerRef.current = window.setTimeout(() => {
            confetti({ particleCount: 110, spread: 120, origin: { y: 0.35 } });
          }, 600);
        }, 1800);
      } else {
        nextTimerRef.current = window.setTimeout(() => {
          startRound();
        }, 2400);
      }
    },
    [phase, buzzedPlayer, scores, targetScore, timeExpired, startRound]
  );

  // Pular pergunta se ninguém souber
  const handleSkipQuestion = useCallback(() => {
    if (phase !== 'listening') return;
    soundEngine.stopNarration();
    setIsSpeaking(false);
    startRound();
  }, [phase, startRound]);

  // Reiniciar partida
  const handleRestart = () => {
    clearTimers();
    soundEngine.stopNarration();
    deckRef.current.reset();
    setScores([0, 0]);
    setRoundNum(0);
    setCurrentQuestion(null);
    setBuzzedPlayer(null);
    setFeedbackState(null);
    setWinner(null);
    setPhase('ready');
  };

  // Eventos dos 2 joysticks Bluetooth
  useEffect(() => {
    if (!lastGamepadEvent || gamepadEventSeq === 0) return;

    const { gamepadIndex, action } = lastGamepadEvent;
    const owner = resolvePlayerForGamepad(gamepadIndex);

    if (phase === 'ready') {
      if (action === 'BUZZ' || action === 'START' || action === 'A') {
        startRound();
      }
      return;
    }

    if (phase === 'listening') {
      if (action === 'BUZZ' && owner !== null) {
        triggerBuzzer(owner);
      } else if (action === 'START') {
        handleSkipQuestion();
      }
      return;
    }

    if (phase === 'answering') {
      // Ao terminar de falar a resposta em voz alta, aperta START ou o adversário aperta para revelar resposta
      if (action === 'START' || (buzzedPlayer !== null && owner !== null && owner !== buzzedPlayer && action === 'A')) {
        openJudgeScreen(false);
      }
      return;
    }

    if (phase === 'judging' && buzzedPlayer !== null) {
      // O OUTRO jogador confirma se acertou ou errou!
      const judgePlayer: 0 | 1 = buzzedPlayer === 0 ? 1 : 0;
      if (owner === judgePlayer) {
        if (action === 'A' || action === 'Y' || action === 'UP') {
          submitJudgement(true);
        } else if (action === 'B' || action === 'X' || action === 'DOWN') {
          submitJudgement(false);
        }
      }
      return;
    }

    if (phase === 'victory') {
      if (action === 'A' || action === 'START') {
        handleRestart();
      }
    }
  }, [
    gamepadEventSeq,
    lastGamepadEvent,
    phase,
    buzzedPlayer,
    resolvePlayerForGamepad,
    startRound,
    triggerBuzzer,
    handleSkipQuestion,
    openJudgeScreen,
    submitJudgement,
  ]);

  // Eventos de Teclado (Q/ShiftEsq = Sirene J1 | P/ShiftDir = Sirene J2 | 1 = Acertou | 2 = Errou)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();

      if (phase === 'ready' && (key === ' ' || key === 'enter')) {
        e.preventDefault();
        startRound();
      } else if (phase === 'listening') {
        if (key === 'q' || key === 'a' || e.code === 'ShiftLeft') {
          e.preventDefault();
          triggerBuzzer(0);
        } else if (key === 'p' || key === 'l' || e.code === 'ShiftRight') {
          e.preventDefault();
          triggerBuzzer(1);
        } else if (key === 'n') {
          handleSkipQuestion();
        }
      } else if (phase === 'answering') {
        if (key === ' ' || key === 'enter') {
          e.preventDefault();
          openJudgeScreen(false);
        }
      } else if (phase === 'judging') {
        if (key === '1' || key === 'arrowup' || key === 'enter') {
          e.preventDefault();
          submitJudgement(true);
        } else if (key === '2' || key === 'arrowdown' || key === 'backspace') {
          e.preventDefault();
          submitJudgement(false);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, startRound, triggerBuzzer, handleSkipQuestion, openJudgeScreen, submitJudgement]);

  const judgePlayerIndex: 0 | 1 | null = buzzedPlayer === null ? null : buzzedPlayer === 0 ? 1 : 0;
  const themeMeta = currentQuestion ? THEME_META[currentQuestion.tema] : null;

  return (
    <div className="buzzer-mode-shell">
      {/* Barra superior estilo programa de TV */}
      <header className="board-hud-bar buzzer-hud">
        <button type="button" className="icon-pill-btn" onClick={onExit}>
          <ArrowLeft size={18} />
          <span>Menu</span>
        </button>

        <div className="buzzer-show-badge">
          <Zap size={18} fill="#facc15" color="#facc15" />
          <span>TORTA NA CARA • X1</span>
          <span className="target-pill">META: {targetScore} PONTOS</span>
          {roundNum > 0 && <span className="round-pill">RODADA {roundNum}</span>}
        </div>

        <div className="topbar-right">
          <button type="button" className="icon-pill-btn" onClick={handleRestart} title="Reiniciar placar">
            <RotateCcw size={18} />
          </button>
          <button type="button" className="icon-pill-btn" onClick={onToggleMute} title="Som">
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
        </div>
      </header>

      {/* Placar Gigante X1 */}
      <section className="buzzer-scoreboard">
        {([0, 1] as const).map((idx) => {
          const p = players[idx];
          const isLit = buzzedPlayer === idx;
          const pct = Math.min(100, (scores[idx] / targetScore) * 100);
          return (
            <div
              key={p.id}
              className={`x1-score-card ${isLit ? 'x1-score-lit' : ''}`}
              style={{ '--p-color': p.color } as React.CSSProperties}
            >
              <div className="x1-score-top">
                <span className="x1-player-name">{p.name}</span>
                <span className="x1-score-value">{scores[idx]}</span>
              </div>
              <div className="x1-progress-track">
                <div className="x1-progress-fill" style={{ width: `${pct}%`, background: p.color }} />
              </div>
            </div>
          );
        })}
      </section>

      {/* Palco principal com as 2 SIRENES DE GAME SHOW + Centro */}
      <main className="buzzer-arena">
        {/* SIRENE JOGADOR 1 */}
        <div
          className={`siren-pedestal ${
            buzzedPlayer === 0
              ? 'siren-lit'
              : buzzedPlayer === 1
                ? 'siren-locked'
                : phase === 'listening'
                  ? 'siren-armed'
                  : ''
          }`}
          style={{ '--p-color': players[0].color } as React.CSSProperties}
        >
          <div className="siren-player-title">{players[0].name}</div>
          <button
            type="button"
            className="siren-dome-btn"
            disabled={phase !== 'listening'}
            onClick={() => triggerBuzzer(0)}
          >
            <div className="siren-beacon-rays" />
            <div className="siren-dome-glass">
              <div className="siren-dome-core" />
              <span className="siren-dome-label">
                {buzzedPlayer === 0
                  ? 'BATEU!'
                  : buzzedPlayer === 1
                    ? 'TRAVADO'
                    : phase === 'listening'
                      ? 'BATER!'
                      : 'PRONTO'}
              </span>
            </div>
            <div className="siren-base-ring" />
          </button>
          <div className="siren-control-hint">Joystick 1 • Tecla Q</div>

          {phase === 'feedback' && feedbackState?.player === 0 && !feedbackState.correct && (
            <div className="pie-splat-badge animate-pop">🥧 TORTA NA CARA! -1</div>
          )}
          {phase === 'feedback' && feedbackState?.player === 0 && feedbackState.correct && (
            <div className="point-plus-badge animate-pop">⚽ +1 PONTO!</div>
          )}
        </div>

        {/* PAINEL CENTRAL (Áudio / Cronômetro 5s / Conferência) */}
        <div className="buzzer-center-stage">
          {phase === 'ready' && (
            <div className="center-ready-card animate-pop">
              <div className="ready-emoji">🎙️</div>
              <h2>Preparados para o X1?</h2>
              <p>
                A pergunta vai tocar no áudio <strong>sem mostrar as opções</strong>.
                <br />
                Quem bater a sirene primeiro pausa o áudio e tem <strong>5 segundos</strong> para responder!
              </p>
              <button type="button" className="btn-start-mode btn-start-buzzer" onClick={startRound}>
                <Play size={22} fill="currentColor" />
                SOLTAR PERGUNTA NO ÁUDIO
              </button>
              <span className="tiny-hint">Aperte qualquer botão no controle ou Espaço para começar</span>
            </div>
          )}

          {phase === 'listening' && currentQuestion && themeMeta && (
            <div
              className="center-audio-card animate-card-in"
              style={{ '--theme-color': themeMeta.color, '--theme-dark': themeMeta.bgDark } as React.CSSProperties}
            >
              <div className="audio-theme-header">
                <ThemeBadgeIcon theme={currentQuestion.tema} />
                <div>
                  <span className="audio-card-tag">CARTA #{currentQuestion.id}</span>
                  <h3>{themeMeta.name}</h3>
                </div>
              </div>

              <div className={`soundwave-box ${isSpeaking ? 'active' : ''}`}>
                {Array.from({ length: 14 }).map((_, i) => (
                  <span key={i} className="wave-bar" style={{ animationDelay: `${i * 0.08}s` }} />
                ))}
              </div>

              <div className="listening-cta">
                {isSpeaking ? '🔊 OUVINDO A PERGUNTA... BATA A SIRENE!' : '⚡ SIRENES LIBERADAS! QUEM SABE BATE PRIMEIRO!'}
              </div>

              <div className="listening-sub-actions">
                <button
                  type="button"
                  className="mini-pill-action"
                  onClick={() =>
                    soundEngine.speakQuestion(currentQuestion.pergunta, currentQuestion.audio, {
                      onStart: () => setIsSpeaking(true),
                      onEnd: () => setIsSpeaking(false),
                    })
                  }
                >
                  <Volume2 size={16} /> Ouvir de novo
                </button>
                <button type="button" className="mini-pill-action" onClick={handleSkipQuestion}>
                  Pular carta (ninguém sabe)
                </button>
              </div>
            </div>
          )}

          {phase === 'answering' && buzzedPlayer !== null && (
            <div
              className="center-countdown-card animate-pop"
              style={{ '--p-color': players[buzzedPlayer].color } as React.CSSProperties}
            >
              <span className="buzzed-who-pill" style={{ background: players[buzzedPlayer].color }}>
                🚨 {players[buzzedPlayer].name.toUpperCase()} BATEU PRIMEIRO!
              </span>

              <div className={`countdown-ring ${secondsLeft <= 2 ? 'countdown-danger' : ''}`}>
                <span className="countdown-number">{secondsLeft}</span>
                <span className="countdown-unit">SEGUNDOS</span>
              </div>

              <p className="countdown-instruction">
                Áudio pausado! Responda em voz alta agora!
              </p>

              <button
                type="button"
                className="action-btn-primary reveal-early-btn"
                onClick={() => openJudgeScreen(false)}
              >
                <Eye size={20} />
                <span>JÁ RESPONDEU — MOSTRAR RESPOSTA CERTA</span>
              </button>
            </div>
          )}

          {phase === 'judging' && currentQuestion && buzzedPlayer !== null && judgePlayerIndex !== null && (
            <div className="center-judge-card animate-pop">
              {timeExpired && (
                <div className="time-expired-banner">⏰ TEMPO ESGOTADO (5s)!</div>
              )}

              <div className="judge-question-recap">
                <span className="recap-label">PERGUNTA:</span>
                <p>{currentQuestion.pergunta}</p>
              </div>

              <div className="judge-correct-box">
                <span className="judge-correct-label">RESPOSTA CERTA:</span>
                <div className="judge-correct-answer">
                  {currentQuestion.opcoes[currentQuestion.correta]}
                </div>
              </div>

              <div className="judge-prompt">
                <span
                  className="judge-ref-badge"
                  style={{ background: players[judgePlayerIndex].color }}
                >
                  {players[judgePlayerIndex].name} CONFIRMA:
                </span>
                <strong>{players[buzzedPlayer].name} acertou a resposta?</strong>
              </div>

              <div className="judge-buttons-row">
                <button
                  type="button"
                  className="judge-btn judge-btn-yes"
                  onClick={() => submitJudgement(true)}
                >
                  <CheckCircle2 size={28} />
                  <div>
                    <strong>ACERTOU</strong>
                    <span>+1 ponto (Botão Verde / ✕ / A / Tecla 1)</span>
                  </div>
                </button>

                <button
                  type="button"
                  className="judge-btn judge-btn-no"
                  onClick={() => submitJudgement(false)}
                >
                  <XCircle size={28} />
                  <div>
                    <strong>ERROU / ESTOUROU</strong>
                    <span>-1 ponto (Botão Vermelho / ○ / B / Tecla 2)</span>
                  </div>
                </button>
              </div>
            </div>
          )}

          {phase === 'feedback' && feedbackState && (
            <div
              className={`center-feedback-card animate-pop ${
                feedbackState.correct ? 'fb-correct' : 'fb-wrong'
              }`}
            >
              <div className="fb-emoji">{feedbackState.correct ? '🎉⚽' : '🥧💥'}</div>
              <h2>{players[feedbackState.player].name}</h2>
              <div className="fb-reason">{feedbackState.reason}</div>
              <p>Preparando próxima pergunta...</p>
            </div>
          )}
        </div>

        {/* SIRENE JOGADOR 2 */}
        <div
          className={`siren-pedestal ${
            buzzedPlayer === 1
              ? 'siren-lit'
              : buzzedPlayer === 0
                ? 'siren-locked'
                : phase === 'listening'
                  ? 'siren-armed'
                  : ''
          }`}
          style={{ '--p-color': players[1].color } as React.CSSProperties}
        >
          <div className="siren-player-title">{players[1].name}</div>
          <button
            type="button"
            className="siren-dome-btn"
            disabled={phase !== 'listening'}
            onClick={() => triggerBuzzer(1)}
          >
            <div className="siren-beacon-rays" />
            <div className="siren-dome-glass">
              <div className="siren-dome-core" />
              <span className="siren-dome-label">
                {buzzedPlayer === 1
                  ? 'BATEU!'
                  : buzzedPlayer === 0
                    ? 'TRAVADO'
                    : phase === 'listening'
                      ? 'BATER!'
                      : 'PRONTO'}
              </span>
            </div>
            <div className="siren-base-ring" />
          </button>
          <div className="siren-control-hint">Joystick 2 • Tecla P</div>

          {phase === 'feedback' && feedbackState?.player === 1 && !feedbackState.correct && (
            <div className="pie-splat-badge animate-pop">🥧 TORTA NA CARA! -1</div>
          )}
          {phase === 'feedback' && feedbackState?.player === 1 && feedbackState.correct && (
            <div className="point-plus-badge animate-pop">⚽ +1 PONTO!</div>
          )}
        </div>
      </main>

      {/* Modal de Vitória */}
      {phase === 'victory' && winner !== null && (
        <div className="victory-overlay">
          <div className="victory-card animate-pop">
            <Crown size={76} color="#facc15" fill="#fde047" />
            <span className="victory-eyebrow">CAMPEÃO DO TORTA NA CARA!</span>
            <h1 style={{ color: players[winner].color }}>{players[winner].name}</h1>
            <p>
              Placar Final: <strong>{scores[0]}</strong> x <strong>{scores[1]}</strong> (Meta: {targetScore} pts)
            </p>
            <div className="victory-actions">
              <button type="button" className="btn-start-mode btn-start-buzzer" onClick={handleRestart}>
                REVANCHE!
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
