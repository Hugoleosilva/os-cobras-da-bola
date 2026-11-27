import React, { useCallback, useEffect, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowLeft,
  Crown,
  MessageSquareText,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { InputMode, OptionKey, PlayerConfig, Question } from '../types';
import { QuestionDeck } from '../utils/deck';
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
import { QuestionCard } from './QuestionCard';

interface SoloX1ModeProps {
  questions: Question[];
  player: PlayerConfig;
  inputMode: InputMode;
  muted: boolean;
  readOptionsAudio: boolean;
  lastGamepadEvent: GamepadPressEvent | null;
  gamepadEventSeq: number;
  onToggleMute: () => void;
  onToggleReadOptions: () => void;
  onExit: () => void;
}

type SoloPhase = 'ready' | 'question' | 'result' | 'gameover';

const MAX_LIVES = 3;
const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D'];

export const SoloX1Mode: React.FC<SoloX1ModeProps> = ({
  questions,
  player,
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

  const [phase, setPhase] = useState<SoloPhase>('ready');
  const [score, setScore] = useState(0);
  const [bestScore, setBestScore] = useState(() => getBestSoloScore('x1_solo'));
  const [lives, setLives] = useState(MAX_LIVES);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [hits, setHits] = useState(0);
  const [totalAnswered, setTotalAnswered] = useState(0);

  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null);
  const [selectedOption, setSelectedOption] = useState<OptionKey | null>(null);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const [wasCorrect, setWasCorrect] = useState<boolean | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);

  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [heardText, setHeardText] = useState('');
  const [micActive, setMicActive] = useState(false);
  const voiceSupported = isVoiceRecognitionSupported();

  const [isNewRecord, setIsNewRecord] = useState(false);
  const [hallOfFame, setHallOfFame] = useState<SoloRecordEntry[]>(() => getSoloRecords('x1_solo'));

  const timerRef = useRef<number | null>(null);
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const streakRef = useRef(streak);
  streakRef.current = streak;
  const bestStreakRef = useRef(bestStreak);
  bestStreakRef.current = bestStreak;
  const hitsRef = useRef(hits);
  hitsRef.current = hits;
  const totalRef = useRef(totalAnswered);
  totalRef.current = totalAnswered;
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

  const finishGame = useCallback(
    (finalScore: number, finalBestStreak: number, finalHits: number, finalTotal: number) => {
      clearTimers();
      soundEngine.stopNarration();
      const saved = saveSoloRecord('x1_solo', {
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
      setBestScore(getBestSoloScore('x1_solo'));
      setPhase('gameover');

      if (saved.isNewRecord) {
        soundEngine.playVictory();
        confetti({ particleCount: 160, spread: 100, origin: { y: 0.55 } });
      }
    },
    [player]
  );

  const handleConfirm = useCallback(
    (opt: OptionKey, viaVoiceText?: string) => {
      if (phase !== 'question' || !currentQuestion) return;
      clearTimers();
      soundEngine.stopNarration();
      setIsSpeaking(false);

      setSelectedOption(opt);
      const ok = opt === currentQuestion.correta;
      setWasCorrect(ok);
      setPhase('result');

      const nextTotal = totalRef.current + 1;
      setTotalAnswered(nextTotal);

      if (ok) {
        const nextStreak = streakRef.current + 1;
        const nextBestStreak = Math.max(bestStreakRef.current, nextStreak);
        const comboBonus = nextStreak >= 3 ? 1 : 0;
        const gain = 1 + comboBonus;
        const nextScore = scoreRef.current + gain;
        const nextHits = hitsRef.current + 1;

        setStreak(nextStreak);
        setBestStreak(nextBestStreak);
        setScore(nextScore);
        setHits(nextHits);
        soundEngine.playCorrect();
        setFeedbackBanner(
          viaVoiceText
            ? `🎙️ ACERTOU POR VOZ ("${viaVoiceText}")! +${gain} ${gain > 1 ? 'PONTOS (COMBO 🔥)' : 'PONTO'}!`
            : comboBonus > 0
              ? `🔥 COMBO ${nextStreak}x! +${gain} PONTOS!`
              : '⚽ ACERTOU! +1 PONTO!'
        );

        timerRef.current = window.setTimeout(() => {
          nextRound();
        }, 2100);
      } else {
        const nextLives = Math.max(0, livesRef.current - 1);
        setLives(nextLives);
        setStreak(0);
        soundEngine.playWrong();
        setFeedbackBanner(
          nextLives === 0
            ? 'FIM DE JOGO! Sem vidas restantes!'
            : `ERROU! Restam ${nextLives} ${nextLives === 1 ? 'vida' : 'vidas'}!`
        );

        timerRef.current = window.setTimeout(() => {
          if (nextLives <= 0) {
            finishGame(scoreRef.current, bestStreakRef.current, hitsRef.current, nextTotal);
          } else {
            nextRound();
          }
        }, 2300);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [phase, currentQuestion, finishGame]
  );

  const nextRound = useCallback(() => {
    clearTimers();
    const card = deckRef.current.drawAny();
    if (!card) return;

    setCurrentQuestion(card);
    setSelectedOption(null);
    setFocusedIndex(0);
    setWasCorrect(null);
    setFeedbackBanner('');
    setHeardText('');
    setPhase('question');
    soundEngine.playCardFlip();

    timerRef.current = window.setTimeout(() => {
      soundEngine.speakQuestion(
        card.pergunta,
        card.audio,
        {
          onStart: () => setIsSpeaking(true),
          onEnd: () => setIsSpeaking(false),
        },
        readOptionsAudio ? card.opcoes : null
      );

      if (voiceEnabled) {
        const expected = [card.opcoes[card.correta]];
        let matchedAlready = false;
        const started = voiceRecognizer.start({
          onTranscript: (primary, alts) => {
            setHeardText(primary);
            if (!matchedAlready && alts.some((a) => matchesSpokenAnswer(a, expected))) {
              matchedAlready = true;
              handleConfirm(card.correta, primary);
            }
          },
          onEnd: () => setMicActive(false),
        });
        setMicActive(started);
      }
    }, 300);
  }, [readOptionsAudio, voiceEnabled, handleConfirm]);

  const handleRestart = () => {
    clearTimers();
    soundEngine.stopNarration();
    deckRef.current.reset();
    setScore(0);
    setLives(MAX_LIVES);
    setStreak(0);
    setBestStreak(0);
    setHits(0);
    setTotalAnswered(0);
    setCurrentQuestion(null);
    setIsNewRecord(false);
    setPhase('ready');
  };

  // Gamepad
  useEffect(() => {
    if (!lastGamepadEvent || gamepadEventSeq === 0) return;
    const { action } = lastGamepadEvent;

    if (phase === 'ready' && (action === 'BUZZ' || action === 'START')) {
      nextRound();
    } else if (phase === 'question') {
      if (action === 'UP' || action === 'LEFT') setFocusedIndex((i) => (i + 3) % 4);
      else if (action === 'DOWN' || action === 'RIGHT') setFocusedIndex((i) => (i + 1) % 4);
      else if (action === 'BUZZ' || action === 'START') handleConfirm(OPTION_KEYS[focusedIndex]);
    } else if (phase === 'gameover' && (action === 'BUZZ' || action === 'START')) {
      handleRestart();
    }
  }, [gamepadEventSeq, lastGamepadEvent, phase, focusedIndex, nextRound, handleConfirm]);

  // Teclado (Setas + Enter)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();

      if (phase === 'ready' && (key === 'enter' || key === ' ')) {
        e.preventDefault();
        nextRound();
      } else if (phase === 'question') {
        if (key === 'arrowup' || key === 'arrowleft') {
          e.preventDefault();
          setFocusedIndex((i) => (i + 3) % 4);
        } else if (key === 'arrowdown' || key === 'arrowright') {
          e.preventDefault();
          setFocusedIndex((i) => (i + 1) % 4);
        } else if (key === 'enter') {
          e.preventDefault();
          handleConfirm(OPTION_KEYS[focusedIndex]);
        }
      } else if (phase === 'gameover' && key === 'enter') {
        e.preventDefault();
        handleRestart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, focusedIndex, nextRound, handleConfirm]);

  const accuracy = totalAnswered > 0 ? Math.round((hits / totalAnswered) * 100) : 0;

  return (
    <div className="buzzer-mode-shell">
      <header className="board-hud-bar buzzer-hud">
        <button type="button" className="icon-pill-btn" onClick={onExit}>
          <ArrowLeft size={18} />
          <span>Menu</span>
        </button>

        <div className="buzzer-show-badge">
          <Zap size={18} fill="#facc15" color="#facc15" />
          <span>X1 SOLO • RECORDE</span>
          <span className="target-pill">3 VIDAS • COMBO 🔥</span>
          {totalAnswered > 0 && <span className="round-pill">PERGUNTA #{totalAnswered + (phase === 'question' ? 1 : 0)}</span>}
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
            className={`icon-pill-btn ${readOptionsAudio ? 'pill-active-green' : ''}`}
            onClick={onToggleReadOptions}
          >
            <MessageSquareText size={16} />
            <span>Áudio Opções: {readOptionsAudio ? 'ON' : 'OFF'}</span>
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
        modeSubtitle="X1 SOLO • 3 VIDAS"
      />

      <main className="solo-stage-main">
        {phase === 'ready' && (
          <div className="solo-ready-layout">
            <div className="center-ready-card animate-pop">
              <div className="ready-emoji">🏆⚽</div>
              <h2>Desafio Solo de {player.name}!</h2>
              <p>
                Você começa com <strong>3 vidas (❤️❤️❤️)</strong>. Cada acerto vale <strong>+1 ponto</strong> e,
                a partir de <strong>3 acertos seguidos</strong>, você ganha <strong>+1 ponto extra de Combo 🔥</strong>!
              </p>
              <button type="button" className="btn-start-mode btn-start-buzzer" onClick={nextRound}>
                <Play size={22} fill="currentColor" />
                COMEÇAR DESAFIO SOLO
              </button>
              <span className="tiny-hint">
                {inputMode === 'keyboard'
                  ? 'Aperte Enter para começar • Setas ↑↓ e Enter escolhem A–D'
                  : 'Aperte qualquer botão no joystick para começar'}
              </span>
            </div>

            {hallOfFame.length > 0 && (
              <aside className="hall-of-fame-card">
                <h3>
                  <Trophy size={20} color="#facc15" /> Hall da Fama — X1 Solo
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

        {(phase === 'question' || phase === 'result') && currentQuestion && (
          <div className="solo-card-wrap">
            {phase === 'result' && (
              <div className={`solo-feedback-strip ${wasCorrect ? 'ok' : 'err'} animate-pop`}>
                {feedbackBanner}
              </div>
            )}

            {phase === 'question' && voiceEnabled && (
              <div className={`mic-live-box ${micActive ? 'mic-listening' : ''}`}>
                <Mic size={17} />
                <span>{heardText ? `Ouvido: "${heardText}"` : 'Microfone ouvindo...'}</span>
              </div>
            )}

            <QuestionCard
              question={currentQuestion}
              selectedOption={selectedOption}
              focusedIndex={focusedIndex}
              revealed={phase === 'result'}
              isSpeaking={isSpeaking}
              onSelectOption={(opt) => handleConfirm(opt)}
              onReplayAudio={() =>
                soundEngine.speakQuestion(
                  currentQuestion.pergunta,
                  currentQuestion.audio,
                  {
                    onStart: () => setIsSpeaking(true),
                    onEnd: () => setIsSpeaking(false),
                  },
                  readOptionsAudio ? currentQuestion.opcoes : null
                )
              }
            />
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
              {isNewRecord ? '🔥 NOVO RECORDE NO X1 SOLO!' : 'FIM DO DESAFIO SOLO'}
            </span>
            <h1 style={{ color: player.color }}>{score} PONTOS</h1>
            <p>
              <strong>{player.name}</strong> acertou <strong>{hits}</strong> de{' '}
              <strong>{totalAnswered}</strong> ({accuracy}%) • Maior Combo: <strong>🔥 {bestStreak}x</strong>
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
              <button type="button" className="btn-start-mode btn-start-buzzer" onClick={handleRestart}>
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
