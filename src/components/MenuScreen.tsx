import React, { useState } from 'react';
import {
  Dices,
  Flame,
  Gamepad2,
  Layers,
  Maximize,
  Minimize,
  Play,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import {
  ControllerLayout,
  PlayerConfig,
  Question,
  THEME_META,
  ThemeId,
} from '../types';
import { ConnectedGamepad } from '../hooks/useGamepads';
import { soundEngine } from '../utils/sound';

interface MenuScreenProps {
  questions: Question[];
  gamepads: ConnectedGamepad[];
  lastPressedPad: number | null;
  players: PlayerConfig[];
  playerCount: number;
  controllerLayout: ControllerLayout;
  buzzerTargetScore: 10 | 15 | 20;
  muted: boolean;
  isFullscreen: boolean;
  onPlayerCountChange: (count: number) => void;
  onUpdatePlayer: (index: number, patch: Partial<PlayerConfig>) => void;
  onControllerLayoutChange: (layout: ControllerLayout) => void;
  onBuzzerTargetChange: (target: 10 | 15 | 20) => void;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onStartBoard: () => void;
  onStartBuzzer: () => void;
  onOpenCards: () => void;
}

export const MenuScreen: React.FC<MenuScreenProps> = ({
  questions,
  gamepads,
  lastPressedPad,
  players,
  playerCount,
  controllerLayout,
  buzzerTargetScore,
  muted,
  isFullscreen,
  onPlayerCountChange,
  onUpdatePlayer,
  onControllerLayoutChange,
  onBuzzerTargetChange,
  onToggleMute,
  onToggleFullscreen,
  onStartBoard,
  onStartBuzzer,
  onOpenCards,
}) => {
  const [selectedTab, setSelectedTab] = useState<'board' | 'buzzer'>('board');

  const countsByTheme: Record<ThemeId, number> = {
    1: questions.filter((q) => q.tema === 1).length,
    2: questions.filter((q) => q.tema === 2).length,
    3: questions.filter((q) => q.tema === 3).length,
    4: questions.filter((q) => q.tema === 4).length,
  };

  const activePlayers = selectedTab === 'buzzer' ? players.slice(0, 2) : players.slice(0, playerCount);

  return (
    <div className="menu-shell">
      {/* Barra superior */}
      <header className="tv-topbar">
        <div className="topbar-left">
          <div className="gamepad-status-pill">
            <Gamepad2 size={18} />
            <span>
              {gamepads.length === 0
                ? 'Nenhum joystick detectado (aperte um botão ou use o teclado)'
                : `${gamepads.length} joystick${gamepads.length > 1 ? 's' : ''} Bluetooth pronto${gamepads.length > 1 ? 's' : ''}`}
            </span>
          </div>
          {gamepads.map((gp) => (
            <span
              key={gp.index}
              className={`pad-chip ${lastPressedPad === gp.index ? 'pad-chip-active' : ''}`}
            >
              P{gp.index + 1}: {gp.label}
            </span>
          ))}
        </div>

        <div className="topbar-right">
          <div className="layout-toggle">
            <button
              type="button"
              className={controllerLayout === 'playstation' ? 'active' : ''}
              onClick={() => onControllerLayoutChange('playstation')}
            >
              PS □ △ ○ ✕
            </button>
            <button
              type="button"
              className={controllerLayout === 'xbox' ? 'active' : ''}
              onClick={() => onControllerLayoutChange('xbox')}
            >
              Xbox X Y B A
            </button>
          </div>

          <button type="button" className="icon-pill-btn" onClick={onOpenCards}>
            <Layers size={18} />
            <span>Cartas ({questions.length})</span>
          </button>

          <button
            type="button"
            className="icon-pill-btn"
            onClick={onToggleMute}
            title={muted ? 'Ativar som' : 'Silenciar'}
          >
            {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>

          <button
            type="button"
            className="icon-pill-btn"
            onClick={onToggleFullscreen}
            title="Tela Cheia na TV"
          >
            {isFullscreen ? <Minimize size={18} /> : <Maximize size={18} />}
            <span>{isFullscreen ? 'Sair Tela Cheia' : 'Tela Cheia TV'}</span>
          </button>
        </div>
      </header>

      {/* Conteúdo principal */}
      <main className="menu-main">
        {/* Escudo / Logo */}
        <section className="hero-banner">
          <div className="hero-crest">
            <div className="crest-ball">⚽</div>
            <div className="crest-titles">
              <span className="crest-eyebrow">QUIZ DE FUTEBOL NA TV</span>
              <h1 className="crest-name">OS COBRAS DA BOLA</h1>
            </div>
          </div>

          <div className="theme-pills-row">
            {([1, 2, 3, 4] as ThemeId[]).map((t) => (
              <div
                key={t}
                className="theme-mini-pill"
                style={{ borderColor: THEME_META[t].color, background: `${THEME_META[t].bgDark}cc` }}
              >
                <span className="theme-dot" style={{ background: THEME_META[t].color }} />
                <span>{THEME_META[t].name}</span>
                <strong>{countsByTheme[t]}</strong>
              </div>
            ))}
          </div>
        </section>

        {/* Escolha dos 2 Modos */}
        <section className="modes-grid">
          <div
            className={`mode-card mode-board ${selectedTab === 'board' ? 'mode-selected' : ''}`}
            onClick={() => {
              setSelectedTab('board');
              soundEngine.playStep(1);
            }}
          >
            <div className="mode-card-top">
              <div className="mode-icon-box board-icon">
                <Dices size={34} />
              </div>
              <div>
                <span className="mode-badge">MODO 1 • 2 A 4 JOGADORES</span>
                <h2>Modo Tabuleiro</h2>
              </div>
            </div>
            <p className="mode-desc">
              Gire o dado na tela, avance o pino casa por casa com o joystick pelo campo de futebol e
              responda cartas A/B/C/D do tema da casa. Acertou, fica! Errou, volta automático!
            </p>
            <div className="mode-config-row" onClick={(e) => e.stopPropagation()}>
              <span className="config-label">
                <Users size={16} /> Jogadores:
              </span>
              <div className="segmented-btns">
                {[2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={playerCount === n ? 'active' : ''}
                    onClick={() => {
                      setSelectedTab('board');
                      onPlayerCountChange(n);
                    }}
                  >
                    {n} Jogadores
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="btn-start-mode btn-start-board"
              onClick={(e) => {
                e.stopPropagation();
                onStartBoard();
              }}
            >
              <Play size={22} fill="currentColor" />
              JOGAR TABULEIRO
            </button>
          </div>

          <div
            className={`mode-card mode-buzzer ${selectedTab === 'buzzer' ? 'mode-selected' : ''}`}
            onClick={() => {
              setSelectedTab('buzzer');
              soundEngine.playSiren(0);
            }}
          >
            <div className="mode-card-top">
              <div className="mode-icon-box buzzer-icon">
                <Flame size={34} />
              </div>
              <div>
                <span className="mode-badge buzzer-badge">MODO 2 • X1 COM SIRENES</span>
                <h2>Torta na Cara (X1)</h2>
              </div>
            </div>
            <p className="mode-desc">
              Estilo Passa ou Repassa! A pergunta toca no áudio, quem apertar a sirene primeiro
              pausa o áudio e tem 5 segundos para responder. Acertou +1 ponto, errou ou estourou -1!
            </p>
            <div className="mode-config-row" onClick={(e) => e.stopPropagation()}>
              <span className="config-label">
                <Zap size={16} /> Quem fizer primeiro:
              </span>
              <div className="segmented-btns">
                {([10, 15, 20] as const).map((pts) => (
                  <button
                    key={pts}
                    type="button"
                    className={buzzerTargetScore === pts ? 'active' : ''}
                    onClick={() => {
                      setSelectedTab('buzzer');
                      onBuzzerTargetChange(pts);
                    }}
                  >
                    {pts} Pontos
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="btn-start-mode btn-start-buzzer"
              onClick={(e) => {
                e.stopPropagation();
                onStartBuzzer();
              }}
            >
              <Zap size={22} fill="currentColor" />
              JOGAR TORTA NA CARA
            </button>
          </div>
        </section>

        {/* Configuração dos Jogadores e Joysticks */}
        <section className="players-setup-panel">
          <div className="setup-header">
            <h3>Jogadores e Controles ({selectedTab === 'buzzer' ? 'X1 — 2 Jogadores' : `${playerCount} Jogadores`})</h3>
            <span className="setup-hint">
              Dica: aperte qualquer botão nos joysticks Bluetooth para o navegador reconhecê-los e testar qual controle é de cada jogador.
            </span>
          </div>

          <div className="players-cards-grid">
            {activePlayers.map((p, idx) => {
              const isFlashing = p.gamepadIndex !== null && lastPressedPad === p.gamepadIndex;
              return (
                <div
                  key={p.id}
                  className={`player-setup-card ${isFlashing ? 'player-pad-flash' : ''}`}
                  style={{ '--p-color': p.color } as React.CSSProperties}
                >
                  <div className="player-pin-preview" style={{ background: p.color }}>
                    J{idx + 1}
                  </div>
                  <div className="player-setup-fields">
                    <input
                      type="text"
                      value={p.name}
                      maxLength={16}
                      onChange={(e) => onUpdatePlayer(idx, { name: e.target.value })}
                      className="player-name-input"
                      aria-label={`Nome do Jogador ${idx + 1}`}
                    />
                    <select
                      className="player-pad-select"
                      value={p.gamepadIndex === null ? 'any' : String(p.gamepadIndex)}
                      onChange={(e) =>
                        onUpdatePlayer(idx, {
                          gamepadIndex: e.target.value === 'any' ? null : Number(e.target.value),
                        })
                      }
                    >
                      <option value="any">
                        {selectedTab === 'buzzer'
                          ? `Controle #${idx + 1} (Tecla ${idx === 0 ? 'Q' : 'P'})`
                          : 'Qualquer controle / Teclado'}
                      </option>
                      {[0, 1, 2, 3].map((padIdx) => {
                        const found = gamepads.find((g) => g.index === padIdx);
                        return (
                          <option key={padIdx} value={padIdx}>
                            Joystick {padIdx + 1} {found ? `(${found.label})` : '(aguardando)'}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
};
