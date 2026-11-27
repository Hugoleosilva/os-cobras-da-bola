import React from 'react';
import { PlayerConfig } from '../types';
import { PlayerAvatar } from './PlayerAvatar';

// Mapa clássico dos 7 segmentos (a, b, c, d, e, f, g)
const SEGMENT_MAP: Record<string, boolean[]> = {
  '0': [true, true, true, true, true, true, false],
  '1': [false, true, true, false, false, false, false],
  '2': [true, true, false, true, true, false, true],
  '3': [true, true, true, true, false, false, true],
  '4': [false, true, true, false, false, true, true],
  '5': [true, false, true, true, false, true, true],
  '6': [true, false, true, true, true, true, true],
  '7': [true, true, true, false, false, false, false],
  '8': [true, true, true, true, true, true, true],
  '9': [true, true, true, true, false, true, true],
};

interface LedDigitProps {
  char: string;
  height?: number;
  color?: string;
}

const LedDigit: React.FC<LedDigitProps> = ({ char, height = 74, color = '#00ff3c' }) => {
  const segs = SEGMENT_MAP[char] || SEGMENT_MAP['0'];
  const width = Math.round(height * 0.62);
  const offColor = 'rgba(0, 255, 60, 0.08)';

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 60 100"
      className="led-digit-svg"
      aria-hidden="true"
    >
      {/* A - topo */}
      <polygon points="10,6 50,6 44,15 16,15" fill={segs[0] ? color : offColor} />
      {/* B - superior direita */}
      <polygon points="52,9 56,14 54,46 47,42 46,16" fill={segs[1] ? color : offColor} />
      {/* C - inferior direita */}
      <polygon points="54,54 52,88 46,84 47,58 51,51" fill={segs[2] ? color : offColor} />
      {/* D - base */}
      <polygon points="10,94 50,94 44,85 16,85" fill={segs[3] ? color : offColor} />
      {/* E - inferior esquerda */}
      <polygon points="6,54 9,51 13,58 14,84 8,88" fill={segs[4] ? color : offColor} />
      {/* F - superior esquerda */}
      <polygon points="8,9 14,16 13,42 6,46 4,14" fill={segs[5] ? color : offColor} />
      {/* G - meio */}
      <polygon points="10,50 16,45 44,45 50,50 44,55 16,55" fill={segs[6] ? color : offColor} />
    </svg>
  );
};

interface LedScoreDisplayProps {
  value: number;
  minDigits?: number;
  height?: number;
  color?: string;
  label?: string;
}

export const LedScoreDisplay: React.FC<LedScoreDisplayProps> = ({
  value,
  minDigits = 1,
  height = 72,
  color = '#00ff3c',
  label,
}) => {
  const safe = Math.max(0, Math.min(99, Math.floor(value)));
  const str = String(safe).padStart(minDigits, '0');

  return (
    <div className="led-display-box" aria-label={`Placar ${safe}`}>
      <div className="led-digits-row">
        {str.split('').map((ch, idx) => (
          <LedDigit key={idx} char={ch} height={height} color={color} />
        ))}
      </div>
      {label && <span className="led-display-caption">{label}</span>}
    </div>
  );
};

/* ==================== PLACAR ELETRÔNICO DE TOPO (X1 e DESCUBRA-ME) ==================== */
interface X1ElectronicBannerProps {
  players: [PlayerConfig, PlayerConfig];
  scores: [number, number];
  targetScore: number;
  litPlayer?: 0 | 1 | null;
  modeSubtitle?: string;
  challengesLeft?: [number, number] | null;
}

export const X1ElectronicBanner: React.FC<X1ElectronicBannerProps> = ({
  players,
  scores,
  targetScore,
  litPlayer = null,
  modeSubtitle,
  challengesLeft = null,
}) => {
  const p0Pct = Math.min(100, (scores[0] / targetScore) * 100);
  const p1Pct = Math.min(100, (scores[1] / targetScore) * 100);

  return (
    <section className="electronic-banner-wrap">
      {/* Linha Superior: Jogador 1 no canto esquerdo e Jogador 2 no canto direito, SEMPRE na mesma linha */}
      <div className="eb-players-top-row">
        <div
          className={`eb-player-side eb-left ${litPlayer === 0 ? 'eb-side-lit' : ''}`}
          style={{ '--p-color': players[0].color } as React.CSSProperties}
        >
          <PlayerAvatar player={players[0]} size={76} active={litPlayer === 0} />
          <div className="eb-player-name-block">
            <div className="eb-name-row">
              <span className="eb-arcade-name eb-name-left">{players[0].name}</span>
              {challengesLeft && (
                <span
                  className={`challenge-counter-pill ${challengesLeft[0] === 0 ? 'depleted' : ''}`}
                  title="Desafios restantes"
                >
                  ⚡ {challengesLeft[0]}/3
                </span>
              )}
            </div>
            <div className="eb-mini-bar">
              <div className="eb-mini-bar-fill" style={{ width: `${p0Pct}%`, background: players[0].color }} />
            </div>
          </div>
        </div>

        <div
          className={`eb-player-side eb-right ${litPlayer === 1 ? 'eb-side-lit' : ''}`}
          style={{ '--p-color': players[1].color } as React.CSSProperties}
        >
          <div className="eb-player-name-block eb-align-right">
            <div className="eb-name-row eb-name-row-right">
              {challengesLeft && (
                <span
                  className={`challenge-counter-pill ${challengesLeft[1] === 0 ? 'depleted' : ''}`}
                  title="Desafios restantes"
                >
                  ⚡ {challengesLeft[1]}/3
                </span>
              )}
              <span className="eb-arcade-name eb-name-right">{players[1].name}</span>
            </div>
            <div className="eb-mini-bar">
              <div className="eb-mini-bar-fill" style={{ width: `${p1Pct}%`, background: players[1].color }} />
            </div>
          </div>
          <PlayerAvatar player={players[1]} size={76} active={litPlayer === 1} />
        </div>
      </div>

      {/* Placar Eletrônico LED Neon Verde centralizado logo abaixo dos jogadores */}
      <div className="eb-stadium-screen">
        <svg className="eb-pitch-bg" viewBox="0 0 600 110" preserveAspectRatio="none" aria-hidden="true">
          <ellipse cx="300" cy="55" rx="284" ry="48" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="2.4" />
          <line x1="20" y1="98" x2="580" y2="98" stroke="#00ff3c" strokeWidth="1.5" opacity="0.45" />
          <line x1="300" y1="80" x2="300" y2="108" stroke="#00ff3c" strokeWidth="1.8" opacity="0.55" />
          <ellipse cx="300" cy="98" rx="54" ry="9" fill="none" stroke="#00ff3c" strokeWidth="1.6" opacity="0.5" />
        </svg>

        <div className="eb-center-content">
          <LedScoreDisplay
            value={scores[0]}
            minDigits={scores[0] >= 10 || scores[1] >= 10 ? 2 : 1}
            height={64}
          />

          <div className="eb-vs-emblem">
            <div className="eb-vs-ball">⚽</div>
            <span className="eb-vs-text">VS</span>
            <span className="eb-vs-meta">{modeSubtitle || `META ${targetScore}`}</span>
          </div>

          <LedScoreDisplay
            value={scores[1]}
            minDigits={scores[0] >= 10 || scores[1] >= 10 ? 2 : 1}
            height={64}
          />
        </div>
      </div>
    </section>
  );
};

/* ==================== CARD LATERAL DE JOGADOR (MODO TABULEIRO) ==================== */
interface BoardSidePlayerCardProps {
  player: PlayerConfig;
  playerNumber: number;
  position: number;
  totalSpaces: number;
  correctCount: number;
  isTurn: boolean;
  side: 'left' | 'right';
  compact?: boolean;
}

export const BoardSidePlayerCard: React.FC<BoardSidePlayerCardProps> = ({
  player,
  playerNumber,
  position,
  totalSpaces,
  correctCount,
  isTurn,
  side,
  compact = false,
}) => {
  return (
    <div
      className={`board-side-card ${isTurn ? 'board-side-card-active' : ''} ${compact ? 'compact' : ''}`}
      style={{ '--p-color': player.color } as React.CSSProperties}
    >
      {isTurn && <div className="side-turn-pill">SUA VEZ!</div>}

      <PlayerAvatar player={player} size={compact ? 82 : 114} active={isTurn} />

      <div className={`side-arcade-name ${side === 'left' ? 'eb-name-left' : 'eb-name-right'}`}>
        {player.name}
      </div>

      <div className="side-led-panel">
        <LedScoreDisplay
          value={position}
          minDigits={2}
          height={compact ? 48 : 66}
          label={`CASA / ${totalSpaces}`}
        />
      </div>

      <div className="side-stats-row">
        <span className="side-pin-tag" style={{ background: player.color }}>
          Pino {playerNumber}
        </span>
        <span className="side-hits-tag">⚽ {correctCount} {correctCount === 1 ? 'acerto' : 'acertos'}</span>
      </div>
    </div>
  );
};

/* ==================== PLACAR ELETRÔNICO SOLO (1P RECORDE) ==================== */
interface SoloElectronicBannerProps {
  player: PlayerConfig;
  score: number;
  bestScore: number;
  lives: number;
  maxLives: number;
  streak: number;
  modeSubtitle: string;
}

export const SoloElectronicBanner: React.FC<SoloElectronicBannerProps> = ({
  player,
  score,
  bestScore,
  lives,
  maxLives,
  streak,
  modeSubtitle,
}) => {
  const beatingRecord = score > 0 && score > bestScore;

  return (
    <section className="electronic-banner-wrap">
      <div className="solo-banner-grid">
        {/* Esquerda: Avatar + Nome + Vidas + Combo */}
        <div
          className="eb-player-side eb-left solo-player-card"
          style={{ '--p-color': player.color } as React.CSSProperties}
        >
          <PlayerAvatar player={player} size={82} active />
          <div className="eb-player-name-block">
            <div className="eb-name-row">
              <span className="eb-arcade-name eb-name-left">{player.name}</span>
              {streak >= 2 && <span className="solo-streak-pill">🔥 {streak}x</span>}
            </div>
            <div className="solo-lives-row" aria-label={`${lives} de ${maxLives} vidas`}>
              {Array.from({ length: maxLives }).map((_, i) => (
                <span key={i} className={`life-heart ${i < lives ? 'life-full' : 'life-lost'}`}>
                  {i < lives ? '❤️' : '🖤'}
                </span>
              ))}
              <span className="solo-mode-tag">{modeSubtitle}</span>
            </div>
          </div>
        </div>

        {/* Direita: Placar LED (Pontos Atuais vs Recorde) */}
        <div className={`eb-stadium-screen solo-led-screen ${beatingRecord ? 'record-beating' : ''}`}>
          <div className="solo-led-pair">
            <LedScoreDisplay
              value={score}
              minDigits={2}
              height={64}
              color="#00ff3c"
              label="PONTOS"
            />
            <div className="solo-record-divider">
              <span>{beatingRecord ? '🏆 NOVO!' : '🏆'}</span>
            </div>
            <LedScoreDisplay
              value={Math.max(score, bestScore)}
              minDigits={2}
              height={64}
              color="#facc15"
              label="RECORDE"
            />
          </div>
        </div>
      </div>
    </section>
  );
};
