import React, { useState } from 'react';
import {
  Camera,
  Dices,
  Flame,
  Gamepad2,
  Keyboard,
  Layers,
  Maximize,
  MessageSquareText,
  Minimize,
  Play,
  Shield,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  InputMode,
  PlayerConfig,
  Question,
  THEME_META,
  ThemeId,
} from '../types';
import { ConnectedGamepad } from '../hooks/useGamepads';
import { soundEngine } from '../utils/sound';
import { getBestBoardSoloTurns, getBestSoloScore } from '../utils/records';
import { PlayerAvatar, resizeAvatarFile } from './PlayerAvatar';

interface MenuScreenProps {
  questions: Question[];
  descubraCount: number;
  gamepads: ConnectedGamepad[];
  lastPressedPad: number | null;
  players: PlayerConfig[];
  playerCount: number;
  soloPlayerIndex: number;
  descubraSolo: boolean;
  x1Solo: boolean;
  inputMode: InputMode;
  x1TargetScore: 10 | 15 | 20;
  x1ChallengesEnabled: boolean;
  descubraTargetScore: 15 | 25 | 40;
  muted: boolean;
  readOptionsAudio: boolean;
  isFullscreen: boolean;
  onPlayerCountChange: (count: number) => void;
  onSoloPlayerIndexChange: (index: number) => void;
  onDescubraSoloChange: (solo: boolean) => void;
  onX1SoloChange: (solo: boolean) => void;
  onUpdatePlayer: (index: number, patch: Partial<PlayerConfig>) => void;
  onInputModeChange: (mode: InputMode) => void;
  onX1TargetChange: (target: 10 | 15 | 20) => void;
  onToggleX1Challenges: () => void;
  onDescubraTargetChange: (target: 15 | 25 | 40) => void;
  onToggleMute: () => void;
  onToggleReadOptions: () => void;
  onToggleFullscreen: () => void;
  onStartBoard: () => void;
  onStartDescubra: () => void;
  onStartX1: () => void;
  onOpenCards: () => void;
}

export const MenuScreen: React.FC<MenuScreenProps> = ({
  questions,
  descubraCount,
  gamepads,
  lastPressedPad,
  players,
  playerCount,
  soloPlayerIndex,
  descubraSolo,
  x1Solo,
  inputMode,
  x1TargetScore,
  x1ChallengesEnabled,
  descubraTargetScore,
  muted,
  readOptionsAudio,
  isFullscreen,
  onPlayerCountChange,
  onSoloPlayerIndexChange,
  onDescubraSoloChange,
  onX1SoloChange,
  onUpdatePlayer,
  onInputModeChange,
  onX1TargetChange,
  onToggleX1Challenges,
  onDescubraTargetChange,
  onToggleMute,
  onToggleReadOptions,
  onToggleFullscreen,
  onStartBoard,
  onStartDescubra,
  onStartX1,
  onOpenCards,
}) => {
  const [selectedTab, setSelectedTab] = useState<'board' | 'descubra' | 'x1'>('board');
  const [editingAvatarIdx, setEditingAvatarIdx] = useState<number | null>(null);

  const countsByTheme: Record<ThemeId, number> = {
    1: questions.filter((q) => q.tema === 1).length,
    2: questions.filter((q) => q.tema === 2).length,
    3: questions.filter((q) => q.tema === 3).length,
    4: questions.filter((q) => q.tema === 4).length,
  };

  const bestX1Solo = getBestSoloScore('x1_solo');
  const bestDescubraSolo = getBestSoloScore('descubra_solo');
  const bestBoardSolo = getBestBoardSoloTurns();

  const isSoloSelected =
    (selectedTab === 'board' && playerCount === 1) ||
    (selectedTab === 'x1' && x1Solo) ||
    (selectedTab === 'descubra' && descubraSolo);
  const isTwoPlayerMode =
    (selectedTab === 'x1' && !x1Solo) || (selectedTab === 'descubra' && !descubraSolo);
  const activePlayers = isSoloSelected
    ? players
    : isTwoPlayerMode
      ? players.slice(0, 2)
      : players.slice(0, playerCount);

  const handleAvatarUpload = async (idx: number, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeAvatarFile(file);
      onUpdatePlayer(idx, { avatarDataUrl: dataUrl });
      setEditingAvatarIdx(null);
    } catch {
      // ignore invalid file
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="menu-shell">
      {/* Barra superior limpa e sem repetição */}
      <header className="tv-topbar">
        <div className="topbar-left">
          <div className="layout-toggle">
            <button
              type="button"
              className={inputMode === 'joystick' ? 'active' : ''}
              onClick={() => onInputModeChange('joystick')}
            >
              <Gamepad2 size={15} /> Joystick
            </button>
            <button
              type="button"
              className={inputMode === 'keyboard' ? 'active' : ''}
              onClick={() => onInputModeChange('keyboard')}
            >
              <Keyboard size={15} /> Teclado
            </button>
          </div>

          {gamepads.map((gp) => (
            <span
              key={gp.index}
              className={`pad-chip ${lastPressedPad === gp.index ? 'pad-chip-active' : ''}`}
            >
              J{gp.index + 1} conectado
            </span>
          ))}
        </div>

        <div className="topbar-right">
          <button
            type="button"
            className={`icon-pill-btn ${readOptionsAudio ? 'pill-active-green' : ''}`}
            onClick={onToggleReadOptions}
            title="Ativar ou desativar leitura em áudio das opções A, B, C, D"
          >
            <MessageSquareText size={16} />
            <span>Áudio Opções: {readOptionsAudio ? 'ON' : 'OFF'}</span>
          </button>

          <button type="button" className="icon-pill-btn" onClick={onOpenCards}>
            <Layers size={16} />
            <span>Cartas ({questions.length})</span>
          </button>

          <button
            type="button"
            className="icon-pill-btn"
            onClick={onToggleMute}
            title={muted ? 'Ativar som' : 'Silenciar'}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>

          <button
            type="button"
            className="icon-pill-btn"
            onClick={onToggleFullscreen}
            title="Tela Cheia na TV"
          >
            {isFullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
            <span>{isFullscreen ? 'Sair' : 'Tela Cheia'}</span>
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
              <span className="crest-eyebrow">QUIZ DE FUTEBOL NA TV • JOYSTICK & TECLADO</span>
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

        {/* Escolha dos 3 Modos Oficiais: TABULEIRO, DESCUBRA-ME e X1 */}
        <section className="modes-grid modes-grid-3">
          {/* MODO 1: TABULEIRO */}
          <div
            className={`mode-card mode-board ${selectedTab === 'board' ? 'mode-selected' : ''}`}
            onClick={() => {
              setSelectedTab('board');
              soundEngine.playStep(1);
            }}
          >
            <div className="mode-card-top">
              <div className="mode-icon-box board-icon">
                <Dices size={32} />
              </div>
              <div>
                <span className="mode-badge">MODO 1 • 60 CASAS • 1 A 4 JOGADORES</span>
                <h2>TABULEIRO</h2>
              </div>
            </div>
            <p className="mode-desc">
              Gire o dado na tela, avance casa por casa no joystick ou teclado pelo campo de 60 casas e
              responda cartas A–D com áudio. Acertou fica, errou volta automático!
            </p>
            <div className="mode-config-row" onClick={(e) => e.stopPropagation()}>
              <span className="config-label">
                <Users size={15} /> Jogadores:
              </span>
              <div className="segmented-btns">
                {[1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    className={playerCount === n ? 'active' : ''}
                    onClick={() => {
                      setSelectedTab('board');
                      onPlayerCountChange(n);
                    }}
                  >
                    {n === 1 ? '1P Solo' : `${n}P`}
                  </button>
                ))}
              </div>
            </div>
            {playerCount === 1 && (
              <div className="mode-config-row" onClick={(e) => e.stopPropagation()}>
                <span className="config-label">
                  <Trophy size={15} color="#facc15" /> Recorde Solo:
                </span>
                <span className="record-mini-badge">
                  {bestBoardSolo !== null ? `${bestBoardSolo} jogadas` : 'Sem recorde'}
                </span>
              </div>
            )}
            <button
              type="button"
              className="btn-start-mode btn-start-board"
              onClick={(e) => {
                e.stopPropagation();
                onStartBoard();
              }}
            >
              <Play size={20} fill="currentColor" />
              {playerCount === 1 ? 'JOGAR TABULEIRO SOLO' : 'JOGAR TABULEIRO'}
            </button>
          </div>

          {/* MODO 2: DESCUBRA-ME */}
          <div
            className={`mode-card mode-descubra ${selectedTab === 'descubra' ? 'mode-selected' : ''}`}
            onClick={() => {
              setSelectedTab('descubra');
              soundEngine.playCrestReveal(1);
            }}
          >
            <div className="mode-card-top">
              <div className="mode-icon-box descubra-icon">
                <Shield size={32} />
              </div>
              <div>
                <span className="mode-badge descubra-badge">MODO 2 • {descubraCount} CRAQUES • ESCUDOS</span>
                <h2>DESCUBRA-ME</h2>
              </div>
            </div>
            <p className="mode-desc">
              Os escudos dos clubes aparecem um por um na tela! Quem bater a sirene e adivinhar o jogador
              com menos escudos revelados ganha muito mais pontos!
            </p>
            <div className="mode-config-row" onClick={(e) => e.stopPropagation()}>
              <span className="config-label">
                <User size={15} /> Formato:
              </span>
              <div className="segmented-btns">
                <button
                  type="button"
                  className={descubraSolo ? 'active' : ''}
                  onClick={() => {
                    setSelectedTab('descubra');
                    onDescubraSoloChange(true);
                  }}
                >
                  1P Solo
                </button>
                <button
                  type="button"
                  className={!descubraSolo ? 'active' : ''}
                  onClick={() => {
                    setSelectedTab('descubra');
                    onDescubraSoloChange(false);
                  }}
                >
                  2P X1
                </button>
              </div>
            </div>

            {descubraSolo ? (
              <div className="mode-config-row" onClick={(e) => e.stopPropagation()}>
                <span className="config-label">
                  <Trophy size={15} color="#facc15" /> Recorde Solo:
                </span>
                <span className="record-mini-badge">
                  {bestDescubraSolo > 0 ? `${bestDescubraSolo} pts` : 'Sem recorde'}
                </span>
              </div>
            ) : (
              <div className="mode-config-row" onClick={(e) => e.stopPropagation()}>
                <span className="config-label">
                  <Shield size={15} /> Meta:
                </span>
                <div className="segmented-btns">
                  {([15, 25, 40] as const).map((pts) => (
                    <button
                      key={pts}
                      type="button"
                      className={descubraTargetScore === pts ? 'active' : ''}
                      onClick={() => {
                        setSelectedTab('descubra');
                        onDescubraTargetChange(pts);
                      }}
                    >
                      {pts} pts
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              className="btn-start-mode btn-start-descubra"
              onClick={(e) => {
                e.stopPropagation();
                onStartDescubra();
              }}
            >
              <Shield size={20} />
              {descubraSolo ? 'JOGAR DESCUBRA-ME SOLO' : 'JOGAR DESCUBRA-ME'}
            </button>
          </div>

          {/* MODO 3: X1 */}
          <div
            className={`mode-card mode-buzzer ${selectedTab === 'x1' ? 'mode-selected' : ''}`}
            onClick={() => {
              setSelectedTab('x1');
              soundEngine.playSiren(0);
            }}
          >
            <div className="mode-card-top">
              <div className="mode-icon-box buzzer-icon">
                <Flame size={32} />
              </div>
              <div>
                <span className="mode-badge buzzer-badge">MODO 3 • PASSA OU REPASSA</span>
                <h2>X1</h2>
              </div>
            </div>
            <p className="mode-desc">
              Pergunta só no áudio! Quem bater a sirene primeiro pausa o áudio e tem 5 segundos para
              responder. Acertou +1 ponto com torcida, errou -1 ponto com torta na cara!
            </p>
            <div className="mode-config-row" onClick={(e) => e.stopPropagation()}>
              <span className="config-label">
                <User size={15} /> Formato:
              </span>
              <div className="segmented-btns">
                <button
                  type="button"
                  className={x1Solo ? 'active' : ''}
                  onClick={() => {
                    setSelectedTab('x1');
                    onX1SoloChange(true);
                  }}
                >
                  1P Solo
                </button>
                <button
                  type="button"
                  className={!x1Solo ? 'active' : ''}
                  onClick={() => {
                    setSelectedTab('x1');
                    onX1SoloChange(false);
                  }}
                >
                  2P X1
                </button>
              </div>
            </div>

            {x1Solo ? (
              <div className="mode-config-row" onClick={(e) => e.stopPropagation()}>
                <span className="config-label">
                  <Trophy size={15} color="#facc15" /> Recorde Solo:
                </span>
                <span className="record-mini-badge">
                  {bestX1Solo > 0 ? `${bestX1Solo} pts` : 'Sem recorde'}
                </span>
              </div>
            ) : (
              <>
                <div className="mode-config-row" onClick={(e) => e.stopPropagation()}>
                  <span className="config-label">
                    <Zap size={15} /> Meta:
                  </span>
                  <div className="segmented-btns">
                    {([10, 15, 20] as const).map((pts) => (
                      <button
                        key={pts}
                        type="button"
                        className={x1TargetScore === pts ? 'active' : ''}
                        onClick={() => {
                          setSelectedTab('x1');
                          onX1TargetChange(pts);
                        }}
                      >
                        {pts} pts
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mode-config-row" onClick={(e) => e.stopPropagation()}>
                  <span className="config-label">
                    <Flame size={15} /> 3 Desafios (+{x1TargetScore === 10 ? 3 : x1TargetScore === 15 ? 5 : 7} pts):
                  </span>
                  <div className="segmented-btns">
                    <button
                      type="button"
                      className={x1ChallengesEnabled ? 'active' : ''}
                      onClick={() => {
                        if (!x1ChallengesEnabled) onToggleX1Challenges();
                      }}
                    >
                      ON
                    </button>
                    <button
                      type="button"
                      className={!x1ChallengesEnabled ? 'active' : ''}
                      onClick={() => {
                        if (x1ChallengesEnabled) onToggleX1Challenges();
                      }}
                    >
                      OFF
                    </button>
                  </div>
                </div>
              </>
            )}

            <button
              type="button"
              className="btn-start-mode btn-start-buzzer"
              onClick={(e) => {
                e.stopPropagation();
                onStartX1();
              }}
            >
              <Zap size={20} fill="currentColor" />
              {x1Solo ? 'JOGAR X1 SOLO' : 'JOGAR X1'}
            </button>
          </div>
        </section>

        {/* Configuração dos Jogadores, Avatares e Joysticks */}
        <section className="players-setup-panel">
          <div className="setup-header">
            <h3>
              {isSoloSelected
                ? `Escolha quem vai jogar Solo (Selecionado: ${players[soloPlayerIndex]?.name})`
                : `Jogadores, Avatares e Controles (${isTwoPlayerMode ? '2 Jogadores' : `${playerCount} Jogadores`})`}
            </h3>
            <span className="setup-hint">
              {isSoloSelected
                ? 'Clique no card de quem vai jogar o Desafio de Recorde — ou clique na foto para trocar o avatar.'
                : 'Clique na foto para enviar o avatar personalizado de cada jogador (salvo automaticamente!).'}
            </span>
          </div>

          <div className="players-cards-grid">
            {activePlayers.map((p, idx) => {
              const isFlashing = p.gamepadIndex !== null && lastPressedPad === p.gamepadIndex;
              const isSoloActive = isSoloSelected && soloPlayerIndex === idx;
              return (
                <div
                  key={p.id}
                  onClick={isSoloSelected ? () => onSoloPlayerIndexChange(idx) : undefined}
                  className={`player-setup-card ${isFlashing ? 'player-pad-flash' : ''} ${
                    isSoloSelected ? 'player-solo-pickable' : ''
                  } ${isSoloActive ? 'player-solo-selected' : ''}`}
                  style={{ '--p-color': p.color } as React.CSSProperties}
                >
                  <button
                    type="button"
                    className="avatar-clickable-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingAvatarIdx(idx);
                    }}
                    title={`Clique para trocar ou remover o avatar de ${p.name}`}
                  >
                    <PlayerAvatar player={p} size={66} active={isSoloActive} />
                  </button>

                  <div className="player-setup-fields">
                    <input
                      type="text"
                      value={p.name}
                      maxLength={16}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => onUpdatePlayer(idx, { name: e.target.value })}
                      className="player-name-input"
                      aria-label={`Nome do Jogador ${idx + 1}`}
                    />
                    {isSoloSelected ? (
                      <div className={`player-keyboard-badge ${isSoloActive ? 'solo-picked-pill' : ''}`}>
                        <Trophy size={14} />
                        <span>{isSoloActive ? 'Jogando Solo!' : 'Clique para jogar Solo'}</span>
                      </div>
                    ) : inputMode === 'keyboard' ? (
                      <div className="player-keyboard-badge">
                        <Keyboard size={14} />
                        <span>
                          {isTwoPlayerMode
                            ? `Teclado: Seta ${idx === 0 ? '←' : '→'} + Enter`
                            : 'Teclado: Setas + Enter'}
                        </span>
                      </div>
                    ) : (
                      <select
                        className="player-pad-select"
                        value={p.gamepadIndex === null ? 'any' : String(p.gamepadIndex)}
                        onChange={(e) =>
                          onUpdatePlayer(idx, {
                            gamepadIndex: e.target.value === 'any' ? null : Number(e.target.value),
                          })
                        }
                      >
                        <option value="any">Qualquer Joystick</option>
                        {Array.from({ length: activePlayers.length }).map((_, padIdx) => {
                          const found = gamepads.find((g) => g.index === padIdx);
                          return (
                            <option key={padIdx} value={padIdx}>
                              Joystick {padIdx + 1} {found ? '(conectado)' : '(aguardando)'}
                            </option>
                          );
                        })}
                      </select>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>

      {/* Modal limpo ao clicar na foto do jogador */}
      {editingAvatarIdx !== null && players[editingAvatarIdx] && (
        <div className="victory-overlay" onClick={() => setEditingAvatarIdx(null)}>
          <div
            className="victory-card animate-pop avatar-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <PlayerAvatar player={players[editingAvatarIdx]} size={126} active />
            <h2 style={{ fontSize: '1.6rem', fontWeight: 900 }}>
              Avatar de {players[editingAvatarIdx].name}
            </h2>
            <p style={{ fontSize: '0.95rem' }}>
              Envie uma foto ou avatar personalizado (salvo automaticamente neste navegador).
            </p>
            <div className="victory-actions">
              <label className="action-btn-primary" style={{ cursor: 'pointer', padding: '12px 20px' }}>
                <Camera size={18} />
                <span>{players[editingAvatarIdx].avatarDataUrl ? 'Trocar Foto' : 'Escolher Foto'}</span>
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) => handleAvatarUpload(editingAvatarIdx, e)}
                />
              </label>

              {players[editingAvatarIdx].avatarDataUrl && (
                <button
                  type="button"
                  className="icon-pill-btn danger"
                  style={{ padding: '12px 18px' }}
                  onClick={() => {
                    onUpdatePlayer(editingAvatarIdx, { avatarDataUrl: null });
                    setEditingAvatarIdx(null);
                  }}
                >
                  <X size={17} />
                  <span>Remover Foto</span>
                </button>
              )}

              <button
                type="button"
                className="icon-pill-btn"
                style={{ padding: '12px 18px' }}
                onClick={() => setEditingAvatarIdx(null)}
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
