import React, { useCallback, useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Eye,
  Flame,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  XCircle,
  Zap,
} from 'lucide-react';
import { InputMode, PlayerConfig, Question, THEME_META, ThemeId } from '../types';
import { QuestionDeck } from '../utils/deck';
import { soundEngine } from '../utils/sound';
import {
  isVoiceRecognitionSupported,
  matchesSpokenAnswer,
  requestMicrophonePermission,
  voiceRecognizer,
} from '../utils/voiceRecognition';
import { GamepadPressEvent } from '../hooks/useGamepads';
import { ThemeBadgeIcon } from './QuestionCard';
import { X1ElectronicBanner } from './ElectronicScoreboard';

interface BuzzerModeProps {
  questions: Question[];
  players: [PlayerConfig, PlayerConfig];
  targetScore: 10 | 15 | 20;
  challengesEnabled: boolean;
  inputMode: InputMode;
  muted: boolean;
  lastGamepadEvent: GamepadPressEvent | null;
  gamepadEventSeq: number;
  onToggleMute: () => void;
  onExit: () => void;
}

type BuzzerPhase =
  | 'ready'
  | 'pick_challenge'
  | 'listening'
  | 'answering'
  | 'judging'
  | 'feedback'
  | 'victory';

interface ActiveChallenge {
  challenger: 0 | 1;
  target: 0 | 1;
  theme: ThemeId;
  bonusPoints: number;
}

const ANSWER_SECONDS = 5;
const CHALLENGE_BONUS_BY_TARGET: Record<10 | 15 | 20, number> = {
  10: 3,
  15: 5,
  20: 7,
};

export const BuzzerMode: React.FC<BuzzerModeProps> = ({
  questions,
  players,
  targetScore,
  challengesEnabled,
  inputMode,
  muted,
  lastGamepadEvent,
  gamepadEventSeq,
  onToggleMute,
  onExit,
}) => {
  const deckRef = useRef<QuestionDeck>(new QuestionDeck(questions));

  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [challengesLeft, setChallengesLeft] = useState<[number, number]>([3, 3]);
  const [pendingChallenger, setPendingChallenger] = useState<0 | 1 | null>(null);
  const [activeChallenge, setActiveChallenge] = useState<ActiveChallenge | null>(null);
  const [roundNum, setRoundNum] = useState(0);
  const [phase, setPhase] = useState<BuzzerPhase>('ready');
  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const challengeBonus = CHALLENGE_BONUS_BY_TARGET[targetScore];

  const [buzzedPlayer, setBuzzedPlayer] = useState<0 | 1 | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(ANSWER_SECONDS);
  const [timeExpired, setTimeExpired] = useState(false);
  const [judgeFocus, setJudgeFocus] = useState<'yes' | 'no'>('yes');
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(false);
  const [heardText, setHeardText] = useState<string>('');
  const [micActive, setMicActive] = useState<boolean>(false);
  const [micError, setMicError] = useState<string>('');
  const [feedbackState, setFeedbackState] = useState<{
    player: 0 | 1;
    correct: boolean;
    reason: string;
  } | null>(null);
  const [winner, setWinner] = useState<0 | 1 | null>(null);

  const voiceSupported = isVoiceRecognitionSupported();
  const countdownRef = useRef<number | null>(null);
  const nextTimerRef = useRef<number | null>(null);
  const scoresRef = useRef(scores);
  scoresRef.current = scores;

  const clearTimers = () => {
    if (countdownRef.current) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    if (nextTimerRef.current) {
      window.clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
    voiceRecognizer.stop();
    setMicActive(false);
  };

  useEffect(() => {
    return () => {
      clearTimers();
      soundEngine.stopNarration();
    };
  }, []);

  const resolvePlayerForGamepad = useCallback(
    (padIndex: number): 0 | 1 | null => {
      if (players[0].gamepadIndex === padIndex) return 0;
      if (players[1].gamepadIndex === padIndex) return 1;
      if (players[0].gamepadIndex === null && padIndex === 0) return 0;
      if (players[1].gamepadIndex === null && padIndex === 1) return 1;
      return padIndex % 2 === 0 ? 0 : 1;
    },
    [players]
  );

  const startRound = useCallback((challenge: ActiveChallenge | null = null) => {
    clearTimers();
    const card = challenge
      ? deckRef.current.drawByTheme(challenge.theme)
      : deckRef.current.drawAny();
    if (!card) return;

    setActiveChallenge(challenge);
    setPendingChallenger(null);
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

  const openChallengePicker = useCallback(
    (challenger: 0 | 1) => {
      if (!challengesEnabled || challengesLeft[challenger] <= 0) return;
      clearTimers();
      soundEngine.stopNarration();
      setPendingChallenger(challenger);
      setPhase('pick_challenge');
    },
    [challengesEnabled, challengesLeft]
  );

  const launchChallengeWithTheme = useCallback(
    (theme: ThemeId) => {
      if (pendingChallenger === null) return;
      const challenger = pendingChallenger;
      const target: 0 | 1 = challenger === 0 ? 1 : 0;

      setChallengesLeft((prev) => {
        const copy: [number, number] = [...prev] as [number, number];
        copy[challenger] = Math.max(0, copy[challenger] - 1);
        return copy;
      });

      startRound({
        challenger,
        target,
        theme,
        bonusPoints: challengeBonus,
      });
    },
    [pendingChallenger, challengeBonus, startRound]
  );

  const openJudgeScreen = useCallback((expired = false) => {
    if (countdownRef.current) {
      window.clearInterval(countdownRef.current);
      countdownRef.current = null;
    }
    voiceRecognizer.stop();
    setMicActive(false);
    setTimeExpired(expired);
    setJudgeFocus(expired ? 'no' : 'yes');
    setPhase('judging');
  }, []);

  const triggerBuzzer = useCallback(
    (playerIdx: 0 | 1) => {
      if (phase !== 'listening') return;
      // Em rodada de DESAFIO, somente o jogador desafiado pode bater a sirene!
      if (activeChallenge && playerIdx !== activeChallenge.target) return;

      // PAUSA IMEDIATAMENTE O ÁUDIO DA PERGUNTA!
      soundEngine.stopNarration();
      setIsSpeaking(false);
      soundEngine.playSiren(playerIdx);

      setBuzzedPlayer(playerIdx);
      setSecondsLeft(ANSWER_SECONDS);
      setTimeExpired(false);
      setHeardText('');
      setMicError('');
      setPhase('answering');

      let resolvedByVoice = false;
      const pointsForCorrect = activeChallenge ? activeChallenge.bonusPoints : 1;

      if (voiceEnabled && currentQuestion) {
        const expected = [currentQuestion.opcoes[currentQuestion.correta]];
        const started = voiceRecognizer.start({
          onTranscript: (primary, allAlternatives) => {
            setHeardText(primary);
            const matched = allAlternatives.some((alt) => matchesSpokenAnswer(alt, expected));
            if (!resolvedByVoice && matched) {
              resolvedByVoice = true;
              clearTimers();
              const updated: [number, number] = [...scoresRef.current] as [number, number];
              updated[playerIdx] = updated[playerIdx] + pointsForCorrect;
              setScores(updated);
              soundEngine.playCorrect();
              setFeedbackState({
                player: playerIdx,
                correct: true,
                reason: activeChallenge
                  ? `⚡ DESAFIO VENCIDO POR VOZ ("${primary}")! +${pointsForCorrect} PONTOS!`
                  : `🎙️ ACERTOU POR VOZ ("${primary}")! +1 PONTO!`,
              });
              setPhase('feedback');

              if (updated[playerIdx] >= targetScore) {
                nextTimerRef.current = window.setTimeout(() => {
                  setWinner(playerIdx);
                  setPhase('victory');
                  soundEngine.playVictory();
                  confetti({ particleCount: 170, spread: 100, origin: { y: 0.55 } });
                }, 1900);
              } else {
                nextTimerRef.current = window.setTimeout(() => {
                  if (challengesEnabled) {
                    setActiveChallenge(null);
                    setPhase('ready');
                  } else {
                    startRound(null);
                  }
                }, 2400);
              }
            }
          },
          onError: (msg) => setMicError(msg),
          onEnd: () => setMicActive(false),
        });
        setMicActive(started);
      }

      let remaining = ANSWER_SECONDS;
      countdownRef.current = window.setInterval(() => {
        if (resolvedByVoice) return;
        remaining -= 1;
        setSecondsLeft(remaining);
        if (remaining > 0) {
          soundEngine.playCountdownTick(remaining);
        } else {
          if (countdownRef.current) {
            window.clearInterval(countdownRef.current);
            countdownRef.current = null;
          }
          voiceRecognizer.stop();
          setMicActive(false);
          setTimeExpired(true);
          soundEngine.playTimeUp();
        }
      }, 1000);
    },
    [phase, activeChallenge, voiceEnabled, currentQuestion, targetScore, challengesEnabled, startRound]
  );

  const submitJudgement = useCallback(
    (correct: boolean) => {
      if (phase !== 'judging' || buzzedPlayer === null) return;

      const pointsGain = activeChallenge ? activeChallenge.bonusPoints : 1;
      const updated: [number, number] = [...scores] as [number, number];
      if (correct) {
        updated[buzzedPlayer] = updated[buzzedPlayer] + pointsGain;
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
          ? activeChallenge
            ? `⚡ DESAFIO SUPERADO! +${pointsGain} PONTOS!`
            : '+1 PONTO! A TORCIDA VAI AO DELÍRIO!'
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
        }, 1900);
      } else {
        nextTimerRef.current = window.setTimeout(() => {
          if (challengesEnabled) {
            setActiveChallenge(null);
            setPhase('ready');
          } else {
            startRound(null);
          }
        }, 2400);
      }
    },
    [phase, buzzedPlayer, activeChallenge, scores, targetScore, timeExpired, challengesEnabled, startRound]
  );

  const handleSkipQuestion = useCallback(() => {
    if (phase !== 'listening') return;
    soundEngine.stopNarration();
    setIsSpeaking(false);
    startRound(activeChallenge);
  }, [phase, activeChallenge, startRound]);

  const handleRestart = () => {
    clearTimers();
    soundEngine.stopNarration();
    deckRef.current.reset();
    setScores([0, 0]);
    setChallengesLeft([3, 3]);
    setPendingChallenger(null);
    setActiveChallenge(null);
    setRoundNum(0);
    setCurrentQuestion(null);
    setBuzzedPlayer(null);
    setFeedbackState(null);
    setWinner(null);
    setPhase('ready');
  };

  // Joysticks (qualquer botão bate a sirene; direcional + qualquer botão confirma)
  useEffect(() => {
    if (!lastGamepadEvent || gamepadEventSeq === 0) return;

    const { gamepadIndex, action } = lastGamepadEvent;
    const owner = resolvePlayerForGamepad(gamepadIndex);

    if (phase === 'ready') {
      if (action === 'BUZZ' || action === 'START') startRound();
      return;
    }

    if (phase === 'listening') {
      if (action === 'BUZZ' && owner !== null) triggerBuzzer(owner);
      else if (action === 'START') handleSkipQuestion();
      return;
    }

    if (phase === 'answering') {
      if (
        action === 'START' ||
        (timeExpired && action === 'BUZZ') ||
        (buzzedPlayer !== null && owner !== null && owner !== buzzedPlayer && action === 'BUZZ')
      ) {
        openJudgeScreen(timeExpired);
      }
      return;
    }

    if (phase === 'judging' && buzzedPlayer !== null) {
      const judgePlayer: 0 | 1 = buzzedPlayer === 0 ? 1 : 0;
      if (owner === judgePlayer) {
        if (action === 'LEFT' || action === 'UP') setJudgeFocus('yes');
        else if (action === 'RIGHT' || action === 'DOWN') setJudgeFocus('no');
        else if (action === 'BUZZ' || action === 'START') submitJudgement(judgeFocus === 'yes');
      }
      return;
    }

    if (phase === 'victory') {
      if (action === 'BUZZ' || action === 'START') handleRestart();
    }
  }, [
    gamepadEventSeq,
    lastGamepadEvent,
    phase,
    buzzedPlayer,
    judgeFocus,
    timeExpired,
    resolvePlayerForGamepad,
    startRound,
    triggerBuzzer,
    handleSkipQuestion,
    openJudgeScreen,
    submitJudgement,
  ]);

  // Teclado (apenas Setas + Enter: ← = Sirene J1 | → = Sirene J2 | ←/→ + Enter confirma)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();

      if (phase === 'ready' && (key === 'enter' || key === ' ')) {
        e.preventDefault();
        startRound();
      } else if (phase === 'listening') {
        if (key === 'arrowleft') {
          e.preventDefault();
          triggerBuzzer(0);
        } else if (key === 'arrowright') {
          e.preventDefault();
          triggerBuzzer(1);
        } else if (key === 'arrowdown') {
          e.preventDefault();
          handleSkipQuestion();
        }
      } else if (phase === 'answering') {
        if (key === 'enter' || key === ' ') {
          e.preventDefault();
          openJudgeScreen(timeExpired);
        }
      } else if (phase === 'judging') {
        if (key === 'arrowleft' || key === 'arrowup') {
          e.preventDefault();
          setJudgeFocus('yes');
        } else if (key === 'arrowright' || key === 'arrowdown') {
          e.preventDefault();
          setJudgeFocus('no');
        } else if (key === 'enter') {
          e.preventDefault();
          submitJudgement(judgeFocus === 'yes');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, judgeFocus, timeExpired, startRound, triggerBuzzer, handleSkipQuestion, openJudgeScreen, submitJudgement]);

  const judgePlayerIndex: 0 | 1 | null = buzzedPlayer === null ? null : buzzedPlayer === 0 ? 1 : 0;
  const themeMeta = currentQuestion ? THEME_META[currentQuestion.tema] : null;

  return (
    <div className="buzzer-mode-shell">
      <header className="board-hud-bar buzzer-hud">
        <button type="button" className="icon-pill-btn" onClick={onExit}>
          <ArrowLeft size={18} />
          <span>Menu</span>
        </button>

        <div className="buzzer-show-badge">
          <Zap size={18} fill="#facc15" color="#facc15" />
          <span>MODO X1 • PASSA OU REPASSA</span>
          <span className="target-pill">META: {targetScore} PTS</span>
          {challengesEnabled && (
            <span className="challenge-bonus-pill">⚡ DESAFIO: +{challengeBonus} PTS</span>
          )}
          {roundNum > 0 && <span className="round-pill">RODADA {roundNum}</span>}
        </div>

        <div className="topbar-right">
          {voiceSupported && (
            <button
              type="button"
              className={`icon-pill-btn ${voiceEnabled ? 'pill-active-green' : ''}`}
              onClick={async () => {
                if (voiceEnabled) {
                  setVoiceEnabled(false);
                  setMicError('');
                  voiceRecognizer.stop();
                  return;
                }
                const perm = await requestMicrophonePermission();
                if (perm.ok) {
                  setMicError('');
                  setVoiceEnabled(true);
                } else {
                  setMicError(perm.error || 'Erro ao liberar microfone.');
                }
              }}
              title="Ativar reconhecimento de voz pelo microfone nos 5 segundos"
            >
              {voiceEnabled ? <Mic size={17} /> : <MicOff size={17} />}
              <span>Voz (Mic): {voiceEnabled ? 'ON' : 'OFF'}</span>
            </button>
          )}
          <button type="button" className="icon-pill-btn" onClick={handleRestart} title="Reiniciar placar">
            <RotateCcw size={18} />
          </button>
          <button type="button" className="icon-pill-btn" onClick={onToggleMute} title="Som">
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
        </div>
      </header>

      {/* Placar Eletrônico LED Neon com Avatares dos 2 jogadores */}
      <X1ElectronicBanner
        players={players}
        scores={scores}
        targetScore={targetScore}
        litPlayer={buzzedPlayer}
        modeSubtitle={`X1 • ATÉ ${targetScore}`}
        challengesLeft={challengesEnabled ? challengesLeft : null}
      />

      {/* Arena com 2 Sirenes + Painel Central */}
      <main className="buzzer-arena">
        {/* SIRENE JOGADOR 1 */}
        <div
          className={`siren-pedestal ${
            buzzedPlayer === 0
              ? 'siren-lit'
              : buzzedPlayer === 1 || (phase === 'listening' && activeChallenge?.target === 1)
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
            disabled={phase !== 'listening' || activeChallenge?.target === 1}
            onClick={() => triggerBuzzer(0)}
          >
            <div className="siren-beacon-rays" />
            <div className="siren-dome-glass">
              <div className="siren-dome-core" />
              <span className="siren-dome-label">
                {buzzedPlayer === 0
                  ? 'BATEU!'
                  : buzzedPlayer === 1 || (phase === 'listening' && activeChallenge?.target === 1)
                    ? 'TRAVADO'
                    : phase === 'listening'
                      ? activeChallenge?.target === 0
                        ? 'DESAFIADO!'
                        : 'BATER!'
                      : 'PRONTO'}
              </span>
            </div>
            <div className="siren-base-ring" />
          </button>
          <div className="siren-control-hint">{inputMode === 'keyboard' ? 'Seta ←' : 'Joystick 1'}</div>

          {phase === 'feedback' && feedbackState?.player === 0 && !feedbackState.correct && (
            <div className="pie-splat-badge animate-pop">🥧 TORTA NA CARA! -1</div>
          )}
          {phase === 'feedback' && feedbackState?.player === 0 && feedbackState.correct && (
            <div className="point-plus-badge animate-pop">
              ⚽ +{activeChallenge ? activeChallenge.bonusPoints : 1} PTS!
            </div>
          )}
        </div>

        {/* CENTRO */}
        <div className="buzzer-center-stage">
          {phase === 'ready' && (
            <div className="center-ready-card animate-pop">
              <div className="ready-emoji">{roundNum === 0 ? '🎙️' : '⚡'}</div>
              <h2>{roundNum === 0 ? 'Preparados para o X1?' : `Próxima Rodada (#${roundNum + 1})`}</h2>
              <p>
                A pergunta toca no áudio <strong>sem mostrar as opções</strong>. Quem bater a sirene
                primeiro pausa o áudio e tem <strong>5 segundos</strong> para responder!
              </p>

              <button
                type="button"
                className="btn-start-mode btn-start-buzzer"
                onClick={() => startRound(null)}
              >
                <Play size={22} fill="currentColor" />
                SOLTAR PERGUNTA NORMAL (+1 PT)
              </button>

              {challengesEnabled && (
                <div className="challenge-launch-row">
                  <button
                    type="button"
                    className="challenge-trigger-btn"
                    disabled={challengesLeft[0] <= 0}
                    style={{ '--p-color': players[0].color } as React.CSSProperties}
                    onClick={() => openChallengePicker(0)}
                  >
                    <Flame size={18} />
                    <span>
                      {players[0].name} Desafiar ({challengesLeft[0]}/3)
                    </span>
                  </button>

                  <button
                    type="button"
                    className="challenge-trigger-btn"
                    disabled={challengesLeft[1] <= 0}
                    style={{ '--p-color': players[1].color } as React.CSSProperties}
                    onClick={() => openChallengePicker(1)}
                  >
                    <Flame size={18} />
                    <span>
                      {players[1].name} Desafiar ({challengesLeft[1]}/3)
                    </span>
                  </button>
                </div>
              )}

              <span className="tiny-hint">
                {challengesEnabled
                  ? `No Desafio, o oponente escolhe o tema: acertou +${challengeBonus} pts, errou -1 pt!`
                  : inputMode === 'keyboard'
                    ? 'Aperte Enter para começar • Setas ← e → batem as sirenes'
                    : 'Aperte qualquer botão no controle para começar'}
              </span>
            </div>
          )}

          {phase === 'pick_challenge' && pendingChallenger !== null && (
            <div className="center-ready-card challenge-picker-card animate-pop">
              <span
                className="buzzed-who-pill"
                style={{ background: players[pendingChallenger].color }}
              >
                ⚡ DESAFIO DE {players[pendingChallenger].name.toUpperCase()}!
              </span>
              <h2>
                Escolha o tema para {players[pendingChallenger === 0 ? 1 : 0].name} responder:
              </h2>
              <p>
                Se acertar ganha <strong>+{challengeBonus} pontos</strong> • Se errar perde{' '}
                <strong>1 ponto</strong>!
              </p>

              <div className="challenge-themes-grid">
                {([1, 2, 3, 4] as ThemeId[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    className="challenge-theme-btn"
                    style={
                      {
                        '--theme-color': THEME_META[t].color,
                        '--theme-dark': THEME_META[t].bgDark,
                      } as React.CSSProperties
                    }
                    onClick={() => launchChallengeWithTheme(t)}
                  >
                    <ThemeBadgeIcon theme={t} />
                    <strong>{THEME_META[t].name}</strong>
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="mini-pill-action"
                onClick={() => {
                  setPendingChallenger(null);
                  setPhase('ready');
                }}
              >
                Cancelar Desafio
              </button>
            </div>
          )}

          {phase === 'listening' && currentQuestion && themeMeta && (
            <div
              className="center-audio-card animate-card-in"
              style={{ '--theme-color': themeMeta.color, '--theme-dark': themeMeta.bgDark } as React.CSSProperties}
            >
              {activeChallenge && (
                <div className="active-challenge-banner">
                  ⚡ DESAFIO! {players[activeChallenge.target].name.toUpperCase()} RESPONDE VALENDO +
                  {activeChallenge.bonusPoints} PONTOS!
                </div>
              )}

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
                {activeChallenge
                  ? `⚡ SÓ ${players[activeChallenge.target].name.toUpperCase()} BATE A SIRENE PARA RESPONDER!`
                  : isSpeaking
                    ? '🔊 OUVINDO A PERGUNTA... BATA A SIRENE!'
                    : '⚡ SIRENES LIBERADAS! QUEM SABE BATE PRIMEIRO!'}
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

              {timeExpired && (
                <div className="time-expired-banner">⏰ TEMPO ESGOTADO (5s)!</div>
              )}

              <div className={`countdown-ring ${secondsLeft <= 2 ? 'countdown-danger' : ''}`}>
                <span className="countdown-number">{secondsLeft}</span>
                <span className="countdown-unit">{timeExpired ? 'ESGOTADO' : 'SEGUNDOS'}</span>
              </div>

              <p className="countdown-instruction">
                {timeExpired
                  ? 'Tempo encerrado! Clique abaixo para revelar a resposta certa.'
                  : 'Áudio pausado! Responda em voz alta agora!'}
              </p>

              {voiceEnabled && (
                <div className={`mic-live-box ${micActive ? 'mic-listening' : ''}`}>
                  <Mic size={18} />
                  <span>
                    {micError
                      ? `⚠️ ${micError}`
                      : heardText
                        ? `Ouvido: "${heardText}"`
                        : timeExpired
                          ? 'Microfone encerrado.'
                          : micActive
                            ? 'Microfone ouvindo sua resposta...'
                            : 'Aguardando microfone...'}
                  </span>
                </div>
              )}
              {!voiceEnabled && !timeExpired && voiceSupported && (
                <div className="mic-recap-pill">
                  Dica: ative <strong>Voz (Mic): ON</strong> no topo para validar automaticamente pelo microfone
                </div>
              )}

              <button
                type="button"
                className="action-btn-primary reveal-early-btn"
                onClick={() => openJudgeScreen(timeExpired)}
              >
                <Eye size={20} />
                <span>
                  {timeExpired
                    ? 'MOSTRAR RESPOSTA CERTA'
                    : 'JÁ RESPONDEU — MOSTRAR RESPOSTA CERTA'}
                </span>
              </button>
            </div>
          )}

          {phase === 'judging' && currentQuestion && buzzedPlayer !== null && judgePlayerIndex !== null && (
            <div className="center-judge-card animate-pop">
              {timeExpired && <div className="time-expired-banner">⏰ TEMPO ESGOTADO (5s)!</div>}
              {heardText && (
                <div className="mic-recap-pill">🎙️ Microfone ouviu: "{heardText}"</div>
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
                <span className="judge-ref-badge" style={{ background: players[judgePlayerIndex].color }}>
                  {players[judgePlayerIndex].name} CONFIRMA:
                </span>
                <strong>{players[buzzedPlayer].name} acertou a resposta?</strong>
              </div>

              <div className="judge-buttons-row">
                <button
                  type="button"
                  className={`judge-btn judge-btn-yes ${judgeFocus === 'yes' ? 'judge-btn-focused' : ''}`}
                  onClick={() => submitJudgement(true)}
                >
                  <CheckCircle2 size={28} />
                  <div>
                    <strong>ACERTOU</strong>
                    <span>
                      +{activeChallenge ? activeChallenge.bonusPoints : 1}{' '}
                      {activeChallenge ? 'pontos (Desafio!)' : 'ponto'}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  className={`judge-btn judge-btn-no ${judgeFocus === 'no' ? 'judge-btn-focused' : ''}`}
                  onClick={() => submitJudgement(false)}
                >
                  <XCircle size={28} />
                  <div>
                    <strong>ERROU / ESTOUROU</strong>
                    <span>-1 ponto</span>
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
              <div className="fb-emoji">{feedbackState.correct ? '👏⚽' : '🥧👎'}</div>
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
              : buzzedPlayer === 0 || (phase === 'listening' && activeChallenge?.target === 0)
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
            disabled={phase !== 'listening' || activeChallenge?.target === 0}
            onClick={() => triggerBuzzer(1)}
          >
            <div className="siren-beacon-rays" />
            <div className="siren-dome-glass">
              <div className="siren-dome-core" />
              <span className="siren-dome-label">
                {buzzedPlayer === 1
                  ? 'BATEU!'
                  : buzzedPlayer === 0 || (phase === 'listening' && activeChallenge?.target === 0)
                    ? 'TRAVADO'
                    : phase === 'listening'
                      ? activeChallenge?.target === 1
                        ? 'DESAFIADO!'
                        : 'BATER!'
                      : 'PRONTO'}
              </span>
            </div>
            <div className="siren-base-ring" />
          </button>
          <div className="siren-control-hint">{inputMode === 'keyboard' ? 'Seta →' : 'Joystick 2'}</div>

          {phase === 'feedback' && feedbackState?.player === 1 && !feedbackState.correct && (
            <div className="pie-splat-badge animate-pop">🥧 TORTA NA CARA! -1</div>
          )}
          {phase === 'feedback' && feedbackState?.player === 1 && feedbackState.correct && (
            <div className="point-plus-badge animate-pop">
              ⚽ +{activeChallenge ? activeChallenge.bonusPoints : 1} PTS!
            </div>
          )}
        </div>
      </main>

      {phase === 'victory' && winner !== null && (
        <div className="victory-overlay">
          <div className="victory-card animate-pop">
            <Crown size={76} color="#facc15" fill="#fde047" />
            <span className="victory-eyebrow">CAMPEÃO DO X1!</span>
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
