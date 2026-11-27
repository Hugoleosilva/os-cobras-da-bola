import React, { useCallback, useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  ArrowRight,
  Crown,
  HelpCircle,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Shield,
  Trophy,
  Volume2,
  VolumeX,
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
import {
  getBestSoloScore,
  getSoloRecords,
  saveSoloRecord,
  SoloRecordEntry,
} from '../utils/records';
import { GamepadPressEvent } from '../hooks/useGamepads';
import { SoloElectronicBanner } from './ElectronicScoreboard';
import { ClubCrest } from './ClubCrest';

interface SoloDescubraModeProps {
  roster: DescubraMePlayer[];
  player: PlayerConfig;
  inputMode: InputMode;
  muted: boolean;
  lastGamepadEvent: GamepadPressEvent | null;
  gamepadEventSeq: number;
  onToggleMute: () => void;
  onExit: () => void;
}

type SoloDescubraPhase = 'ready' | 'clues' | 'choosing' | 'result' | 'gameover';

const MAX_LIVES = 3;

export const SoloDescubraMode: React.FC<SoloDescubraModeProps> = ({
  roster,
  player,
  inputMode,
  muted,
  lastGamepadEvent,
  gamepadEventSeq,
  onToggleMute,
  onExit,
}) => {
  const queueRef = useRef<DescubraMePlayer[]>(shuffleArray(roster));
  const cursorRef = useRef<number>(0);

  const [phase, setPhase] = useState<SoloDescubraPhase>('ready');
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => getBestSoloScore('descubra_solo'));
  const [lives, setLives] = useState(MAX_LIVES);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [hits, setHits] = useState(0);
  const [totalPlayed, setTotalPlayed] = useState(0);

  const [currentMystery, setCurrentMystery] = useState<DescubraMePlayer | null>(null);
  const [revealedCount, setRevealedCount] = useState(1);
  const [showClubNames, setShowClubNames] = useState(false);
  const [showExtraHint, setShowExtraHint] = useState(false);

  const [choiceOptions, setChoiceOptions] = useState<DescubraMePlayer[]>([]);
  const [focusedChoice, setFocusedChoice] = useState(0);
  const [chosenId, setChosenId] = useState<number | null>(null);
  const [wasCorrect, setWasCorrect] = useState<boolean | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState('');

  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [heardText, setHeardText] = useState('');
  const [micActive, setMicActive] = useState(false);
  const voiceSupported = isVoiceRecognitionSupported();

  const [isNewRecord, setIsNewRecord] = useState(false);
  const [hallOfFame, setHallOfFame] = useState<SoloRecordEntry[]>(() =>
    getSoloRecords('descubra_solo')
  );

  const timerRef = useRef<number | null>(null);
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const streakRef = useRef(streak);
  streakRef.current = streak;
  const bestStreakRef = useRef(bestStreak);
  bestStreakRef.current = bestStreak;
  const hitsRef = useRef(hits);
  hitsRef.current = hits;
  const totalRef = useRef(totalPlayed);
  totalRef.current = totalPlayed;
  const livesRef = useRef(lives);
  livesRef.current = lives;

  const clearTimers = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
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

  const drawNext = useCallback((): DescubraMePlayer | null => {
    if (roster.length === 0) return null;
    if (cursorRef.current >= queueRef.current.length) {
      queueRef.current = shuffleArray(roster);
      cursorRef.current = 0;
    }
    const picked = queueRef.current[cursorRef.current];
    cursorRef.current += 1;
    return picked;
  }, [roster]);

  const pointsAtStake = currentMystery
    ? Math.max(1, currentMystery.clubes.length - revealedCount + 1)
    : 1;

  const finishGame = useCallback(
    (finalScore: number, finalBestStreak: number, finalHits: number, finalTotal: number) => {
      clearTimers();
      soundEngine.stopNarration();
      const saved = saveSoloRecord('descubra_solo', {
        playerName: player.name,
        avatarDataUrl: player.avatarDataUrl,
        playerColor: player.color,
        score: finalScore,
        bestStreak: finalBestStreak,
        hits: finalHits,
        total: finalTotal,
      });
      setIsNewRecord(saved.isNewRecord);
      setHallOfFame(saved.topRecords);
      setBestScore(getBestSoloScore('descubra_solo'));
      setPhase('gameover');

      if (saved.isNewRecord) {
        soundEngine.playVictory();
        confetti({ particleCount: 160, spread: 100, origin: { y: 0.55 } });
      }
    },
    [player]
  );

  const resolveAnswer = useCallback(
    (pickedPlayerId: number, viaVoice?: string) => {
      if ((phase !== 'choosing' && phase !== 'clues') || !currentMystery) return;
      clearTimers();
      soundEngine.stopNarration();

      const ok = pickedPlayerId === currentMystery.id;
      setChosenId(pickedPlayerId);
      setWasCorrect(ok);
      setPhase('result');

      const nextTotal = totalRef.current + 1;
      setTotalPlayed(nextTotal);

      if (ok) {
        const gain = pointsAtStake;
        const nextScore = scoreRef.current + gain;
        const nextStreak = streakRef.current + 1;
        const nextBestStreak = Math.max(bestStreakRef.current, nextStreak);
        const nextHits = hitsRef.current + 1;

        setScore(nextScore);
        setStreak(nextStreak);
        setBestStreak(nextBestStreak);
        setHits(nextHits);
        soundEngine.playCorrect();
        setFeedbackBanner(
          viaVoice
            ? `🎙️ ACERTOU POR VOZ ("${viaVoice}")! ERA ${currentMystery.nome.toUpperCase()}! +${gain} PTS!`
            : `⚽ ACERTOU! ERA ${currentMystery.nome.toUpperCase()}! +${gain} ${gain === 1 ? 'PONTO' : 'PONTOS'}!`
        );

        timerRef.current = window.setTimeout(() => {
          startRound();
        }, 2600);
      } else {
        const nextLives = Math.max(0, livesRef.current - 1);
        setLives(nextLives);
        setStreak(0);
        soundEngine.playWrong();
        setFeedbackBanner(
          nextLives === 0
            ? `ERROU! ERA ${currentMystery.nome.toUpperCase()} — FIM DE JOGO!`
            : `ERROU! ERA ${currentMystery.nome.toUpperCase()}! Restam ${nextLives} ${nextLives === 1 ? 'vida' : 'vidas'}.`
        );

        timerRef.current = window.setTimeout(() => {
          if (nextLives <= 0) {
            finishGame(scoreRef.current, bestStreakRef.current, hitsRef.current, nextTotal);
          } else {
            startRound();
          }
        }, 2800);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [phase, currentMystery, pointsAtStake, finishGame]
  );

  const startRound = useCallback(() => {
    clearTimers();
    const mystery = drawNext();
    if (!mystery) return;

    setCurrentMystery(mystery);
    setRevealedCount(1);
    setShowExtraHint(false);
    setChosenId(null);
    setWasCorrect(null);
    setFeedbackBanner('');
    setHeardText('');
    setPhase('clues');

    soundEngine.playCrestReveal(0);
    timerRef.current = window.setTimeout(() => {
      soundEngine.speakText(
        `Quem sou eu? Eu iniciei minha carreira neste clube! Valendo ${mystery.clubes.length} pontos!`
      );

      if (voiceEnabled) {
        const expected = [mystery.nome, mystery.apelido];
        let matched = false;
        const started = voiceRecognizer.start({
          onTranscript: (primary, alts) => {
            setHeardText(primary);
            if (!matched && alts.some((a) => matchesSpokenAnswer(a, expected))) {
              matched = true;
              resolveAnswer(mystery.id, primary);
            }
          },
          onEnd: () => setMicActive(false),
        });
        setMicActive(started);
      }
    }, 260);
  }, [drawNext, voiceEnabled, resolveAnswer]);

  const handleRevealNextCrest = useCallback(() => {
    if (phase !== 'clues' || !currentMystery) return;
    if (revealedCount >= currentMystery.clubes.length) return;

    const nextCount = revealedCount + 1;
    const nextPts = Math.max(1, currentMystery.clubes.length - nextCount + 1);
    setRevealedCount(nextCount);
    soundEngine.playCrestReveal(nextCount - 1);
    soundEngine.speakText(
      `Próximo clube da carreira! Agora valendo ${nextPts} ${nextPts === 1 ? 'ponto' : 'pontos'}!`
    );
  }, [phase, currentMystery, revealedCount]);

  // Abre 4 opções (o craque certo + 3 distratores da base de 130 craques) para jogar 100% sozinho!
  const openChoiceOptions = useCallback(() => {
    if (phase !== 'clues' || !currentMystery) return;
    soundEngine.stopNarration();
    soundEngine.playSiren(0);

    const others = shuffleArray(roster.filter((p) => p.id !== currentMystery.id)).slice(0, 3);
    const options = shuffleArray([currentMystery, ...others]);
    setChoiceOptions(options);
    setFocusedChoice(0);
    setPhase('choosing');
  }, [phase, currentMystery, roster]);

  const handleRestart = () => {
    clearTimers();
    soundEngine.stopNarration();
    queueRef.current = shuffleArray(roster);
    cursorRef.current = 0;
    setScore(0);
    setLives(MAX_LIVES);
    setStreak(0);
    setBestStreak(0);
    setHits(0);
    setTotalPlayed(0);
    setCurrentMystery(null);
    setIsNewRecord(false);
    setPhase('ready');
  };

  // Gamepad
  useEffect(() => {
    if (!lastGamepadEvent || gamepadEventSeq === 0) return;
    const { action } = lastGamepadEvent;

    if (phase === 'ready' && (action === 'BUZZ' || action === 'START')) {
      startRound();
    } else if (phase === 'clues') {
      if (action === 'RIGHT' || action === 'DOWN') handleRevealNextCrest();
      else if (action === 'UP') setShowExtraHint(true);
      else if (action === 'BUZZ' || action === 'START') openChoiceOptions();
    } else if (phase === 'choosing') {
      if (action === 'UP' || action === 'LEFT') setFocusedChoice((i) => (i + 3) % 4);
      else if (action === 'DOWN' || action === 'RIGHT') setFocusedChoice((i) => (i + 1) % 4);
      else if ((action === 'BUZZ' || action === 'START') && choiceOptions[focusedChoice]) {
        resolveAnswer(choiceOptions[focusedChoice].id);
      }
    } else if (phase === 'gameover' && (action === 'BUZZ' || action === 'START')) {
      handleRestart();
    }
  }, [
    gamepadEventSeq,
    lastGamepadEvent,
    phase,
    focusedChoice,
    choiceOptions,
    startRound,
    handleRevealNextCrest,
    openChoiceOptions,
    resolveAnswer,
  ]);

  // Teclado (apenas Setas + Enter)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();

      if (phase === 'ready' && (key === 'enter' || key === ' ')) {
        e.preventDefault();
        startRound();
      } else if (phase === 'clues') {
        if (key === 'arrowright' || key === 'arrowdown') {
          e.preventDefault();
          handleRevealNextCrest();
        } else if (key === 'arrowup') {
          e.preventDefault();
          setShowExtraHint(true);
        } else if (key === 'enter' || key === ' ') {
          e.preventDefault();
          openChoiceOptions();
        }
      } else if (phase === 'choosing') {
        if (key === 'arrowup' || key === 'arrowleft') {
          e.preventDefault();
          setFocusedChoice((i) => (i + 3) % 4);
        } else if (key === 'arrowdown' || key === 'arrowright') {
          e.preventDefault();
          setFocusedChoice((i) => (i + 1) % 4);
        } else if (key === 'enter' && choiceOptions[focusedChoice]) {
          e.preventDefault();
          resolveAnswer(choiceOptions[focusedChoice].id);
        }
      } else if (phase === 'gameover' && key === 'enter') {
        e.preventDefault();
        handleRestart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    phase,
    focusedChoice,
    choiceOptions,
    startRound,
    handleRevealNextCrest,
    openChoiceOptions,
    resolveAnswer,
  ]);

  const hasMoreCrests = currentMystery ? revealedCount < currentMystery.clubes.length : false;
  const accuracy = totalPlayed > 0 ? Math.round((hits / totalPlayed) * 100) : 0;

  return (
    <div className="buzzer-mode-shell descubra-shell">
      <header className="board-hud-bar buzzer-hud">
        <button type="button" className="icon-pill-btn" onClick={onExit}>
          <ArrowLeft size={18} />
          <span>Menu</span>
        </button>

        <div className="buzzer-show-badge">
          <Shield size={18} color="#38bdf8" />
          <span>DESCUBRA-ME SOLO • RECORDE</span>
          <span className="target-pill">3 VIDAS • MENOS ESCUDOS = MAIS PTS</span>
        </div>

        <div className="topbar-right">
          {voiceSupported && (
            <button
              type="button"
              className={`icon-pill-btn ${voiceEnabled ? 'pill-active-green' : ''}`}
              onClick={async () => {
                if (voiceEnabled) {
                  setVoiceEnabled(false);
                  voiceRecognizer.stop();
                  return;
                }
                const perm = await requestMicrophonePermission();
                if (perm.ok) setVoiceEnabled(true);
              }}
            >
              {voiceEnabled ? <Mic size={16} /> : <MicOff size={16} />}
              <span>Voz: {voiceEnabled ? 'ON' : 'OFF'}</span>
            </button>
          )}
          <button
            type="button"
            className={`icon-pill-btn ${showClubNames ? 'pill-active-green' : ''}`}
            onClick={() => setShowClubNames((v) => !v)}
          >
            <span>Nomes dos Clubes: {showClubNames ? 'ON' : 'OFF'}</span>
          </button>
          <button type="button" className="icon-pill-btn" onClick={handleRestart} title="Reiniciar">
            <RotateCcw size={18} />
          </button>
          <button type="button" className="icon-pill-btn" onClick={onToggleMute} title="Som">
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
        </div>
      </header>

      <SoloElectronicBanner
        player={player}
        score={score}
        bestScore={bestScore}
        lives={lives}
        maxLives={MAX_LIVES}
        streak={streak}
        modeSubtitle="DESCUBRA-ME SOLO"
      />

      <main className="solo-stage-main">
        {phase === 'ready' && (
          <div className="solo-ready-layout">
            <div className="center-ready-card animate-pop">
              <div className="ready-emoji">🛡️🏆</div>
              <h2>Descubra-me Solo de {player.name}!</h2>
              <p>
                Os escudos dos clubes aparecem <strong>um por um</strong>. Quanto menos escudos
                você precisar, <strong>mais pontos</strong> acumula para bater o recorde!
                <br />
                Você tem <strong>3 vidas (❤️❤️❤️)</strong>.
              </p>
              <button type="button" className="btn-start-mode btn-start-descubra" onClick={startRound}>
                <Play size={22} fill="currentColor" />
                REVELAR 1º ESCUDO
              </button>
              <span className="tiny-hint">
                {inputMode === 'keyboard'
                  ? 'Enter responde • Seta → ou ↓ revela o próximo escudo • Seta ↑ mostra dica'
                  : 'Qualquer botão responde • Direcional → revela o próximo escudo'}
              </span>
            </div>

            {hallOfFame.length > 0 && (
              <aside className="hall-of-fame-card">
                <h3>
                  <Trophy size={20} color="#facc15" /> Hall da Fama — Descubra-me
                </h3>
                <div className="hof-list">
                  {hallOfFame.map((rec, i) => (
                    <div key={rec.id} className={`hof-row ${i === 0 ? 'hof-first' : ''}`}>
                      <span className="hof-rank">#{i + 1}</span>
                      <span className="hof-name">{rec.playerName}</span>
                      <span className="hof-streak">🔥 {rec.bestStreak}x</span>
                      <strong className="hof-score">{rec.score} pts</strong>
                    </div>
                  ))}
                </div>
              </aside>
            )}
          </div>
        )}

        {(phase === 'clues' || phase === 'choosing' || phase === 'result') && currentMystery && (
          <div className="descubra-clues-card solo-descubra-card animate-card-in">
            <div className="descubra-top-bar">
              <span className="descubra-intro-text">
                {phase === 'result'
                  ? `CARREIRA DE ${currentMystery.nome.toUpperCase()}:`
                  : revealedCount === 1
                    ? '🔥 EU INICIEI NO:'
                    : `⚡ EU PASSEI POR ESSES ${revealedCount} CLUBES:`}
              </span>
              <span className="points-stake-pill">
                VALENDO +{pointsAtStake} {pointsAtStake === 1 ? 'PONTO' : 'PONTOS'}
              </span>
            </div>

            <div className="crests-timeline">
              {currentMystery.clubes.map((club, idx) => {
                const isRevealed = phase === 'result' || idx < revealedCount;
                return (
                  <React.Fragment key={`${club.slug}-${idx}`}>
                    {idx > 0 && <span className={`crest-arrow ${isRevealed ? 'arrow-lit' : ''}`}>→</span>}
                    {isRevealed ? (
                      <ClubCrest
                        club={club}
                        stepNumber={idx + 1}
                        isLatest={phase !== 'result' && idx === revealedCount - 1}
                        showName={showClubNames || phase === 'result'}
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

            {showExtraHint && phase !== 'result' && (
              <div className="extra-hint-banner animate-pop">
                💡 <strong>Dica:</strong> {currentMystery.nacionalidade} • {currentMystery.posicao} —{' '}
                {currentMystery.dica}
              </div>
            )}

            {phase === 'clues' && (
              <>
                {voiceEnabled && (
                  <div className={`mic-live-box ${micActive ? 'mic-listening' : ''}`}>
                    <Mic size={17} />
                    <span>{heardText ? `Ouvido: "${heardText}"` : 'Pode falar o nome do craque ou clicar abaixo!'}</span>
                  </div>
                )}

                <div className="descubra-controls-row">
                  <button
                    type="button"
                    className="btn-start-mode btn-start-descubra"
                    onClick={openChoiceOptions}
                  >
                    <span>EU SEI! ESCOLHER JOGADOR (+{pointsAtStake} PTS)</span>
                  </button>

                  {hasMoreCrests && (
                    <button type="button" className="dock-primary-btn" onClick={handleRevealNextCrest}>
                      <span>PRÓXIMO ESCUDO</span>
                      <ArrowRight size={20} />
                    </button>
                  )}

                  {!showExtraHint && (
                    <button
                      type="button"
                      className="mini-pill-action"
                      onClick={() => setShowExtraHint(true)}
                    >
                      <HelpCircle size={16} /> Dica Extra
                    </button>
                  )}
                </div>
              </>
            )}

            {(phase === 'choosing' || phase === 'result') && (
              <>
                {phase === 'result' && (
                  <div className={`solo-feedback-strip ${wasCorrect ? 'ok' : 'err'} animate-pop`}>
                    {feedbackBanner}
                  </div>
                )}

                {choiceOptions.length > 0 && (
                  <div className="solo-choices-grid">
                    {choiceOptions.map((opt, idx) => {
                      const isRight = opt.id === currentMystery.id;
                      const isPicked = opt.id === chosenId;
                      let cls = '';
                      if (phase === 'result') {
                        if (isRight) cls = 'option-correct';
                        else if (isPicked) cls = 'option-wrong';
                        else cls = 'option-dim';
                      } else if (focusedChoice === idx) {
                        cls = 'option-focused';
                      }

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={phase === 'result'}
                          className={`solo-choice-btn ${cls}`}
                          onClick={() => resolveAnswer(opt.id)}
                        >
                          <span className="solo-choice-letter">{['A', 'B', 'C', 'D'][idx]}</span>
                          <div className="solo-choice-info">
                            <strong>{opt.nome}</strong>
                            <span>{opt.nacionalidade} • {opt.posicao}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </main>

      {phase === 'gameover' && (
        <div className="victory-overlay">
          <div className="victory-card animate-pop solo-gameover-card">
            {isNewRecord ? (
              <Crown size={70} color="#facc15" fill="#fde047" />
            ) : (
              <Trophy size={64} color="#38bdf8" />
            )}
            <span className="victory-eyebrow">
              {isNewRecord ? '🔥 NOVO RECORDE NO DESCUBRA-ME!' : 'FIM DO DESCUBRA-ME SOLO'}
            </span>
            <h1 style={{ color: player.color }}>{score} PONTOS</h1>
            <p>
              <strong>{player.name}</strong> descobriu <strong>{hits}</strong> de{' '}
              <strong>{totalPlayed}</strong> craques ({accuracy}%) • Maior Combo: <strong>🔥 {bestStreak}x</strong>
            </p>

            {hallOfFame.length > 0 && (
              <div className="hof-list hof-modal-list">
                {hallOfFame.map((rec, i) => (
                  <div key={rec.id} className={`hof-row ${i === 0 ? 'hof-first' : ''}`}>
                    <span className="hof-rank">#{i + 1}</span>
                    <span className="hof-name">{rec.playerName}</span>
                    <span className="hof-streak">🔥 {rec.bestStreak}x</span>
                    <strong className="hof-score">{rec.score} pts</strong>
                  </div>
                ))}
              </div>
            )}

            <div className="victory-actions">
              <button type="button" className="btn-start-mode btn-start-descubra" onClick={handleRestart}>
                TENTAR BATER O RECORDE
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
