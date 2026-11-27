import React, { useCallback, useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crown,
  Eye,
  HelpCircle,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { DescubraMePlayer, InputMode, PlayerConfig } from '../types';
import { shuffleArray } from '../utils/deck';
import { soundEngine } from '../utils/sound';
import {
  isVoiceRecognitionSupported,
  matchesSpokenAnswer,
  requestMicrophonePermission,
  voiceRecognizer,
} from '../utils/voiceRecognition';
import { GamepadPressEvent } from '../hooks/useGamepads';
import { X1ElectronicBanner } from './ElectronicScoreboard';
import { ClubCrest } from './ClubCrest';

interface DescubraMeModeProps {
  roster: DescubraMePlayer[];
  players: [PlayerConfig, PlayerConfig];
  targetScore: 15 | 25 | 40;
  inputMode: InputMode;
  muted: boolean;
  lastGamepadEvent: GamepadPressEvent | null;
  gamepadEventSeq: number;
  onToggleMute: () => void;
  onExit: () => void;
}

type DescubraPhase = 'ready' | 'clues' | 'answering' | 'judging' | 'feedback' | 'victory';

const ANSWER_SECONDS = 5;
const SEEN_DESCUBRA_KEY = 'cobras_da_bola_seen_descubra_v1';

function loadSeenDescubra(): Set<number> {
  try {
    const raw = localStorage.getItem(SEEN_DESCUBRA_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return new Set(parsed.filter((n) => typeof n === 'number'));
  } catch {
    // ignore
  }
  return new Set();
}

function saveSeenDescubra(ids: Set<number>) {
  try {
    localStorage.setItem(SEEN_DESCUBRA_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    // ignore
  }
}

export const DescubraMeMode: React.FC<DescubraMeModeProps> = ({
  roster,
  players,
  targetScore,
  inputMode,
  muted,
  lastGamepadEvent,
  gamepadEventSeq,
  onToggleMute,
  onExit,
}) => {
  const seenIdsRef = useRef<Set<number>>(loadSeenDescubra());
  const queueRef = useRef<DescubraMePlayer[]>(
    shuffleArray(roster.filter((p) => !seenIdsRef.current.has(p.id)))
  );
  const cursorRef = useRef<number>(0);

  const [scores, setScores] = useState<[number, number]>([0, 0]);
  const [roundNum, setRoundNum] = useState(0);
  const [phase, setPhase] = useState<DescubraPhase>('ready');

  const [currentMystery, setCurrentMystery] = useState<DescubraMePlayer | null>(null);
  const [revealedCount, setRevealedCount] = useState(1);
  const [showClubNames, setShowClubNames] = useState(false);
  const [showExtraHint, setShowExtraHint] = useState(false);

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
    delta: number;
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

  const drawNextMystery = useCallback((): DescubraMePlayer | null => {
    if (roster.length === 0) return null;
    if (cursorRef.current >= queueRef.current.length) {
      seenIdsRef.current.clear();
      saveSeenDescubra(seenIdsRef.current);
      queueRef.current = shuffleArray(roster);
      cursorRef.current = 0;
    }
    const picked = queueRef.current[cursorRef.current];
    cursorRef.current += 1;
    seenIdsRef.current.add(picked.id);
    saveSeenDescubra(seenIdsRef.current);
    return picked;
  }, [roster]);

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

  // Pontuação inversamente proporcional à quantidade de escudos revelados:
  // Menos escudos = mais pontos! (Ex: 5 clubes -> 1º escudo = 5 pts, 2º = 4 pts ... 5º = 1 pt)
  const pointsAtStake = currentMystery
    ? Math.max(1, currentMystery.clubes.length - revealedCount + 1)
    : 1;

  const startRound = useCallback(() => {
    clearTimers();
    const mystery = drawNextMystery();
    if (!mystery) return;

    setCurrentMystery(mystery);
    setRevealedCount(1);
    setShowExtraHint(false);
    setRoundNum((r) => r + 1);
    setBuzzedPlayer(null);
    setSecondsLeft(ANSWER_SECONDS);
    setTimeExpired(false);
    setFeedbackState(null);
    setPhase('clues');

    soundEngine.playCrestReveal(0);
    nextTimerRef.current = window.setTimeout(() => {
      soundEngine.speakText(
        `Quem sou eu? Eu iniciei minha carreira neste clube! Valendo ${mystery.clubes.length} pontos!`
      );
    }, 280);
  }, [drawNextMystery]);

  const handleRevealNextCrest = useCallback(() => {
    if (phase !== 'clues' || !currentMystery) return;
    if (revealedCount >= currentMystery.clubes.length) return;

    const nextCount = revealedCount + 1;
    const nextPoints = Math.max(1, currentMystery.clubes.length - nextCount + 1);
    setRevealedCount(nextCount);
    soundEngine.playCrestReveal(nextCount - 1);
    soundEngine.speakText(
      `Próximo clube da carreira! Agora valendo ${nextPoints} ${nextPoints === 1 ? 'ponto' : 'pontos'}!`
    );
  }, [phase, currentMystery, revealedCount]);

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
      if (phase !== 'clues') return;

      soundEngine.stopNarration();
      soundEngine.playSiren(playerIdx);

      setBuzzedPlayer(playerIdx);
      setSecondsLeft(ANSWER_SECONDS);
      setTimeExpired(false);
      setHeardText('');
      setMicError('');
      setPhase('answering');

      let resolvedByVoice = false;

      if (voiceEnabled && currentMystery) {
        const expected = [currentMystery.nome, currentMystery.apelido];
        const stake = pointsAtStake;
        const started = voiceRecognizer.start({
          onTranscript: (primary, allAlternatives) => {
            setHeardText(primary);
            const matched = allAlternatives.some((alt) => matchesSpokenAnswer(alt, expected));
            if (!resolvedByVoice && matched) {
              resolvedByVoice = true;
              clearTimers();
              const updated: [number, number] = [...scoresRef.current] as [number, number];
              updated[playerIdx] = updated[playerIdx] + stake;
              setScores(updated);
              soundEngine.playCorrect();
              setFeedbackState({ player: playerIdx, correct: true, delta: stake });
              setPhase('feedback');

              if (updated[playerIdx] >= targetScore) {
                nextTimerRef.current = window.setTimeout(() => {
                  setWinner(playerIdx);
                  setPhase('victory');
                  soundEngine.playVictory();
                  confetti({ particleCount: 180, spread: 105, origin: { y: 0.55 } });
                }, 2000);
              } else {
                nextTimerRef.current = window.setTimeout(() => {
                  startRound();
                }, 2600);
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
    [phase, voiceEnabled, currentMystery, pointsAtStake, targetScore, startRound]
  );

  const submitJudgement = useCallback(
    (correct: boolean) => {
      if (phase !== 'judging' || buzzedPlayer === null) return;

      const updated: [number, number] = [...scores] as [number, number];
      const delta = correct ? pointsAtStake : -1;

      if (correct) {
        updated[buzzedPlayer] = updated[buzzedPlayer] + pointsAtStake;
        soundEngine.playCorrect();
      } else {
        updated[buzzedPlayer] = Math.max(0, updated[buzzedPlayer] - 1);
        soundEngine.playWrong();
      }

      setScores(updated);
      setFeedbackState({ player: buzzedPlayer, correct, delta });
      setPhase('feedback');

      if (updated[buzzedPlayer] >= targetScore) {
        nextTimerRef.current = window.setTimeout(() => {
          setWinner(buzzedPlayer);
          setPhase('victory');
          soundEngine.playVictory();
          confetti({ particleCount: 180, spread: 105, origin: { y: 0.55 } });
          nextTimerRef.current = window.setTimeout(() => {
            confetti({ particleCount: 120, spread: 120, origin: { y: 0.35 } });
          }, 600);
        }, 2000);
      } else {
        nextTimerRef.current = window.setTimeout(() => {
          startRound();
        }, 2600);
      }
    },
    [phase, buzzedPlayer, scores, pointsAtStake, targetScore, startRound]
  );

  const handleRestart = () => {
    clearTimers();
    soundEngine.stopNarration();
    queueRef.current = shuffleArray(roster);
    cursorRef.current = 0;
    setScores([0, 0]);
    setRoundNum(0);
    setCurrentMystery(null);
    setRevealedCount(1);
    setBuzzedPlayer(null);
    setFeedbackState(null);
    setWinner(null);
    setPhase('ready');
  };

  // Joysticks (qualquer botão bate a sirene; direcional + qualquer botão navega/confirma)
  useEffect(() => {
    if (!lastGamepadEvent || gamepadEventSeq === 0) return;
    const { gamepadIndex, action } = lastGamepadEvent;
    const owner = resolvePlayerForGamepad(gamepadIndex);

    if (phase === 'ready') {
      if (action === 'BUZZ' || action === 'START') startRound();
      return;
    }

    if (phase === 'clues') {
      if (action === 'RIGHT' || action === 'DOWN' || action === 'START') {
        handleRevealNextCrest();
      } else if (action === 'UP') {
        setShowExtraHint(true);
      } else if (action === 'BUZZ' && owner !== null) {
        triggerBuzzer(owner);
      }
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

    if (phase === 'victory' && (action === 'BUZZ' || action === 'START')) {
      handleRestart();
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
    handleRevealNextCrest,
    triggerBuzzer,
    openJudgeScreen,
    submitJudgement,
  ]);

  // Teclado (apenas Setas + Enter: ← = Sirene J1 | → = Sirene J2 | Enter/↓ = Próx Escudo | ↑ = Dica)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();

      if (phase === 'ready' && (key === 'enter' || key === ' ')) {
        e.preventDefault();
        startRound();
      } else if (phase === 'clues') {
        if (key === 'arrowleft') {
          e.preventDefault();
          triggerBuzzer(0);
        } else if (key === 'arrowright') {
          e.preventDefault();
          triggerBuzzer(1);
        } else if (key === 'enter' || key === 'arrowdown' || key === ' ') {
          e.preventDefault();
          handleRevealNextCrest();
        } else if (key === 'arrowup') {
          e.preventDefault();
          setShowExtraHint(true);
        }
      } else if (phase === 'answering' && (key === 'enter' || key === ' ')) {
        e.preventDefault();
        openJudgeScreen(timeExpired);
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
  }, [phase, judgeFocus, timeExpired, startRound, triggerBuzzer, handleRevealNextCrest, openJudgeScreen, submitJudgement]);

  const judgePlayerIndex: 0 | 1 | null = buzzedPlayer === null ? null : buzzedPlayer === 0 ? 1 : 0;
  const hasMoreCrests = currentMystery ? revealedCount < currentMystery.clubes.length : false;

  return (
    <div className="buzzer-mode-shell descubra-shell">
      <header className="board-hud-bar buzzer-hud">
        <button type="button" className="icon-pill-btn" onClick={onExit}>
          <ArrowLeft size={18} />
          <span>Menu</span>
        </button>

        <div className="buzzer-show-badge">
          <Shield size={18} color="#38bdf8" />
          <span>DESCUBRA-ME • CARREIRA PELOS ESCUDOS</span>
          <span className="target-pill">META: {targetScore} PONTOS</span>
          {roundNum > 0 && <span className="round-pill">CRAQUE #{roundNum}</span>}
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
          <button
            type="button"
            className={`icon-pill-btn ${showClubNames ? 'pill-active-green' : ''}`}
            onClick={() => setShowClubNames((v) => !v)}
          >
            <span>Nomes dos Clubes: {showClubNames ? 'ON' : 'OFF'}</span>
          </button>
          <button type="button" className="icon-pill-btn" onClick={handleRestart} title="Reiniciar placar">
            <RotateCcw size={18} />
          </button>
          <button type="button" className="icon-pill-btn" onClick={onToggleMute} title="Som">
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
        </div>
      </header>

      {/* Placar Eletrônico LED Neon */}
      <X1ElectronicBanner
        players={players}
        scores={scores}
        targetScore={targetScore}
        litPlayer={buzzedPlayer}
        modeSubtitle={`ATÉ ${targetScore} PTS`}
      />

      {/* Arena com 2 Sirenes + Palco de Escudos */}
      <main className="buzzer-arena">
        {/* SIRENE J1 */}
        <div
          className={`siren-pedestal ${
            buzzedPlayer === 0
              ? 'siren-lit'
              : buzzedPlayer === 1
                ? 'siren-locked'
                : phase === 'clues'
                  ? 'siren-armed'
                  : ''
          }`}
          style={{ '--p-color': players[0].color } as React.CSSProperties}
        >
          <div className="siren-player-title">{players[0].name}</div>
          <button
            type="button"
            className="siren-dome-btn"
            disabled={phase !== 'clues'}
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
                    : phase === 'clues'
                      ? 'EU SEI!'
                      : 'PRONTO'}
              </span>
            </div>
            <div className="siren-base-ring" />
          </button>
          <div className="siren-control-hint">{inputMode === 'keyboard' ? 'Seta ←' : 'Joystick 1'}</div>

          {phase === 'feedback' && feedbackState?.player === 0 && (
            <div className={`${feedbackState.correct ? 'point-plus-badge' : 'pie-splat-badge'} animate-pop`}>
              {feedbackState.correct ? `⚽ +${feedbackState.delta} PTS!` : '👎 -1 PONTO!'}
            </div>
          )}
        </div>

        {/* PALCO CENTRAL DE ESCUDOS */}
        <div className="buzzer-center-stage">
          {phase === 'ready' && (
            <div className="center-ready-card animate-pop">
              <div className="ready-emoji">🛡️⚽</div>
              <h2>Quem é o jogador pelos escudos?</h2>
              <p>
                Os escudos dos clubes aparecem <strong>um por um</strong> na ordem da carreira.
                <br />
                <strong>Quanto menos escudos precisarem, mais pontos você ganha!</strong>
              </p>
              <button type="button" className="btn-start-mode btn-start-descubra" onClick={startRound}>
                <Play size={22} fill="currentColor" />
                REVELAR 1º ESCUDO
              </button>
              <span className="tiny-hint">
                {inputMode === 'keyboard'
                  ? 'Enter começa / mostra próximo escudo • Setas ← e → batem as sirenes'
                  : 'Qualquer botão no joystick começa • Direcional → revela o próximo escudo'}
              </span>
            </div>
          )}

          {phase === 'clues' && currentMystery && (
            <div className="descubra-clues-card animate-card-in">
              <div className="descubra-top-bar">
                <span className="descubra-intro-text">
                  {revealedCount === 1
                    ? '🔥 EU INICIEI NO:'
                    : `⚡ EU PASSEI POR ESSES ${revealedCount} CLUBES:`}
                </span>
                <span className="points-stake-pill">
                  VALENDO +{pointsAtStake} {pointsAtStake === 1 ? 'PONTO' : 'PONTOS'}
                </span>
              </div>

              {/* Linha de escudos revelados + slots misteriosos restantes */}
              <div className="crests-timeline">
                {currentMystery.clubes.map((club, idx) => {
                  const isRevealed = idx < revealedCount;
                  return (
                    <React.Fragment key={`${club.slug}-${idx}`}>
                      {idx > 0 && (
                        <span className={`crest-arrow ${isRevealed ? 'arrow-lit' : ''}`}>→</span>
                      )}
                      {isRevealed ? (
                        <ClubCrest
                          club={club}
                          stepNumber={idx + 1}
                          isLatest={idx === revealedCount - 1}
                          showName={showClubNames}
                          size={currentMystery.clubes.length >= 6 ? 'md' : 'lg'}
                        />
                      ) : (
                        <div
                          className={`club-crest-locked crest-${
                            currentMystery.clubes.length >= 6 ? 'md' : 'lg'
                          }`}
                        >
                          <span className="crest-step-badge">{idx + 1}º</span>
                          <span className="locked-qmark">?</span>
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>

              {showExtraHint && (
                <div className="extra-hint-banner animate-pop">
                  💡 <strong>Dica:</strong> {currentMystery.nacionalidade} • {currentMystery.posicao} — {currentMystery.dica}
                </div>
              )}

              <div className="descubra-controls-row">
                {hasMoreCrests ? (
                  <button
                    type="button"
                    className="dock-primary-btn"
                    onClick={handleRevealNextCrest}
                  >
                    <span>PRÓXIMO ESCUDO</span>
                    <ArrowRight size={20} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="mini-pill-action"
                    onClick={startRound}
                  >
                    Ninguém acertou — Pular jogador
                  </button>
                )}

                {!showExtraHint && (
                  <button
                    type="button"
                    className="mini-pill-action"
                    onClick={() => setShowExtraHint(true)}
                  >
                    <HelpCircle size={16} /> Mostrar Dica Extra
                  </button>
                )}
              </div>

              <span className="tiny-hint">
                {inputMode === 'keyboard'
                  ? 'Sabe quem é? Setas ← ou →! Ninguém sabe? Aperte Enter ou ↓ para o próximo escudo.'
                  : 'Sabe quem é? Aperte qualquer botão no joystick! Ninguém sabe? Direcional → para o próximo escudo.'}
              </span>
            </div>
          )}

          {phase === 'answering' && buzzedPlayer !== null && (
            <div
              className="center-countdown-card animate-pop"
              style={{ '--p-color': players[buzzedPlayer].color } as React.CSSProperties}
            >
              <span className="buzzed-who-pill" style={{ background: players[buzzedPlayer].color }}>
                🚨 {players[buzzedPlayer].name.toUpperCase()} BATEU! (VALENDO +{pointsAtStake} PTS)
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
                  ? 'Tempo encerrado! Clique abaixo para revelar o jogador.'
                  : 'Fale o nome do jogador em voz alta!'}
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
                  {timeExpired ? 'REVELAR JOGADOR' : 'JÁ RESPONDEU — REVELAR JOGADOR'}
                </span>
              </button>
            </div>
          )}

          {phase === 'judging' && currentMystery && buzzedPlayer !== null && judgePlayerIndex !== null && (
            <div className="center-judge-card animate-pop">
              {timeExpired && <div className="time-expired-banner">⏰ TEMPO ESGOTADO (5s)!</div>}
              {heardText && (
                <div className="mic-recap-pill">🎙️ Microfone ouviu: "{heardText}"</div>
              )}

              <div className="judge-correct-box">
                <span className="judge-correct-label">O JOGADOR MISTERIOSO É:</span>
                <div className="judge-correct-answer">{currentMystery.nome}</div>
                <div className="mystery-submeta">
                  {currentMystery.apelido} • {currentMystery.nacionalidade} • {currentMystery.posicao}
                </div>
              </div>

              {/* Carreira completa revelada com nomes */}
              <div className="crests-timeline compact-timeline">
                {currentMystery.clubes.map((club, idx) => (
                  <React.Fragment key={`rev-${club.slug}-${idx}`}>
                    {idx > 0 && <span className="crest-arrow arrow-lit">→</span>}
                    <ClubCrest club={club} stepNumber={idx + 1} showName size="sm" />
                  </React.Fragment>
                ))}
              </div>

              <div className="judge-prompt">
                <span className="judge-ref-badge" style={{ background: players[judgePlayerIndex].color }}>
                  {players[judgePlayerIndex].name} CONFIRMA:
                </span>
                <strong>
                  {players[buzzedPlayer].name} acertou? (Vale +{pointsAtStake} pts)
                </strong>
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
                    <span>+{pointsAtStake} {pointsAtStake === 1 ? 'ponto' : 'pontos'}</span>
                  </div>
                </button>

                <button
                  type="button"
                  className={`judge-btn judge-btn-no ${judgeFocus === 'no' ? 'judge-btn-focused' : ''}`}
                  onClick={() => submitJudgement(false)}
                >
                  <XCircle size={28} />
                  <div>
                    <strong>ERROU</strong>
                    <span>-1 ponto</span>
                  </div>
                </button>
              </div>
            </div>
          )}

          {phase === 'feedback' && feedbackState && currentMystery && (
            <div
              className={`center-feedback-card animate-pop ${
                feedbackState.correct ? 'fb-correct' : 'fb-wrong'
              }`}
            >
              <div className="fb-emoji">{feedbackState.correct ? '👏🏆' : '👎😅'}</div>
              <h2>{players[feedbackState.player].name}</h2>
              <div className="fb-reason">
                {feedbackState.correct
                  ? `+${feedbackState.delta} ${feedbackState.delta === 1 ? 'PONTO' : 'PONTOS'}! ERA ${currentMystery.nome.toUpperCase()}!`
                  : `ERROU! -1 PONTO! ERA ${currentMystery.nome.toUpperCase()}!`}
              </div>
              <p>Carregando próximo craque...</p>
            </div>
          )}
        </div>

        {/* SIRENE J2 */}
        <div
          className={`siren-pedestal ${
            buzzedPlayer === 1
              ? 'siren-lit'
              : buzzedPlayer === 0
                ? 'siren-locked'
                : phase === 'clues'
                  ? 'siren-armed'
                  : ''
          }`}
          style={{ '--p-color': players[1].color } as React.CSSProperties}
        >
          <div className="siren-player-title">{players[1].name}</div>
          <button
            type="button"
            className="siren-dome-btn"
            disabled={phase !== 'clues'}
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
                    : phase === 'clues'
                      ? 'EU SEI!'
                      : 'PRONTO'}
              </span>
            </div>
            <div className="siren-base-ring" />
          </button>
          <div className="siren-control-hint">{inputMode === 'keyboard' ? 'Seta →' : 'Joystick 2'}</div>

          {phase === 'feedback' && feedbackState?.player === 1 && (
            <div className={`${feedbackState.correct ? 'point-plus-badge' : 'pie-splat-badge'} animate-pop`}>
              {feedbackState.correct ? `⚽ +${feedbackState.delta} PTS!` : '👎 -1 PONTO!'}
            </div>
          )}
        </div>
      </main>

      {phase === 'victory' && winner !== null && (
        <div className="victory-overlay">
          <div className="victory-card animate-pop">
            <Crown size={76} color="#facc15" fill="#fde047" />
            <span className="victory-eyebrow">CAMPEÃO DO DESCUBRA-ME!</span>
            <h1 style={{ color: players[winner].color }}>{players[winner].name}</h1>
            <p>
              Placar Final: <strong>{scores[0]}</strong> x <strong>{scores[1]}</strong> (Meta: {targetScore} pts)
            </p>
            <div className="victory-actions">
              <button type="button" className="btn-start-mode btn-start-descubra" onClick={handleRestart}>
                JOGAR DE NOVO!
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
