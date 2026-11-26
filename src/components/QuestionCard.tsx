import React from 'react';
import { Trophy, Volume2 } from 'lucide-react';
import {
  ControllerLayout,
  OPTION_BUTTON_LABELS,
  OptionKey,
  Question,
  THEME_META,
  ThemeId,
} from '../types';

interface QuestionCardProps {
  question: Question;
  controllerLayout: ControllerLayout;
  selectedOption: OptionKey | null;
  focusedIndex: number;
  revealed: boolean;
  isSpeaking?: boolean;
  onSelectOption?: (option: OptionKey) => void;
  onReplayAudio?: () => void;
  hideOptions?: boolean;
}

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D'];

export function ThemeBadgeIcon({ theme }: { theme: ThemeId }) {
  if (theme === 1) {
    // Bandeira do Brasil estilizada (Futebol Nacional)
    return (
      <svg viewBox="0 0 48 48" className="theme-icon-svg">
        <circle cx="24" cy="24" r="22" fill="#16a34a" stroke="#fff" strokeWidth="3" />
        <polygon points="24,9 40,24 24,39 8,24" fill="#facc15" />
        <circle cx="24" cy="24" r="7.5" fill="#1d4ed8" />
        <path d="M17.2 22.8 Q24 20.5 30.8 25.2" stroke="#fff" strokeWidth="1.8" fill="none" />
      </svg>
    );
  }
  if (theme === 2) {
    // Bola + chuteira / estrela (Futebol Internacional)
    return (
      <svg viewBox="0 0 48 48" className="theme-icon-svg">
        <circle cx="24" cy="24" r="22" fill="#dc2626" stroke="#fff" strokeWidth="3" />
        <circle cx="24" cy="25" r="12" fill="#fff" stroke="#111827" strokeWidth="1.8" />
        <polygon points="24,18 29,22 27,28 21,28 19,22" fill="#111827" />
        <path d="M24 13 L24 18 M34 21 L29 22 M31 33 L27 28 M17 33 L21 28 M14 21 L19 22" stroke="#111827" strokeWidth="1.6" />
        <path d="M14 13 Q24 7 34 13" stroke="#facc15" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      </svg>
    );
  }
  if (theme === 3) {
    // Troféu (Futebol de Seleções)
    return (
      <div className="theme-icon-trophy">
        <Trophy size={26} color="#78350f" fill="#fde047" strokeWidth={2.3} />
      </div>
    );
  }
  // Placar 2:1 (Pontos Corridos)
  return (
    <svg viewBox="0 0 48 48" className="theme-icon-svg">
      <circle cx="24" cy="24" r="22" fill="#0284c7" stroke="#fff" strokeWidth="3" />
      <rect x="9" y="15" width="30" height="18" rx="4" fill="#0f172a" stroke="#e2e8f0" strokeWidth="2" />
      <text x="24" y="28" textAnchor="middle" fill="#fde047" fontSize="12" fontWeight="900" fontFamily="monospace">
        2:1
      </text>
    </svg>
  );
}

export const QuestionCard: React.FC<QuestionCardProps> = ({
  question,
  controllerLayout,
  selectedOption,
  focusedIndex,
  revealed,
  isSpeaking,
  onSelectOption,
  onReplayAudio,
  hideOptions = false,
}) => {
  const meta = THEME_META[question.tema];
  const btnMap = OPTION_BUTTON_LABELS[controllerLayout];

  return (
    <div
      className="quiz-card animate-card-in"
      style={
        {
          '--theme-dark': meta.bgDark,
          '--theme-mid': meta.bgMid,
          '--theme-color': meta.color,
          '--theme-badge': meta.badgeBg,
        } as React.CSSProperties
      }
    >
      {/* Cabeçalho fiel à carta física */}
      <div className="quiz-card-header">
        <div className="quiz-card-badge-wrap">
          <ThemeBadgeIcon theme={question.tema} />
        </div>

        <div className="quiz-card-ribbon">
          <span className="quiz-card-ribbon-top">{meta.shortTop}</span>
          <span className="quiz-card-ribbon-bottom">{meta.shortBottom}</span>
        </div>

        <div className="quiz-card-meta-right">
          <span className="quiz-card-number">#{question.id}</span>
          {onReplayAudio && (
            <button
              type="button"
              className={`audio-replay-btn ${isSpeaking ? 'speaking' : ''}`}
              onClick={onReplayAudio}
              title="Ouvir pergunta novamente"
            >
              <Volume2 size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Corpo degradê na cor do tema */}
      <div className="quiz-card-body">
        <p className="quiz-card-question">{question.pergunta}</p>

        {!hideOptions && (
          <div className="quiz-options-list">
            {OPTION_KEYS.map((key, idx) => {
              const isCorrect = question.correta === key;
              const isSelected = selectedOption === key;
              const isFocused = !revealed && focusedIndex === idx;

              let stateClass = '';
              if (revealed) {
                if (isCorrect) stateClass = 'option-correct';
                else if (isSelected) stateClass = 'option-wrong';
                else stateClass = 'option-dim';
              } else if (isFocused) {
                stateClass = 'option-focused';
              }

              const padBtn = btnMap[key];

              return (
                <button
                  key={key}
                  type="button"
                  disabled={revealed}
                  onClick={() => onSelectOption?.(key)}
                  className={`quiz-option-row ${stateClass}`}
                >
                  <span className="quiz-option-letter">{key}</span>
                  <span className="quiz-option-text">{question.opcoes[key]}</span>
                  <span
                    className="quiz-option-gamepad-pill"
                    style={{ borderColor: padBtn.color, color: padBtn.color }}
                  >
                    {padBtn.symbol}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {revealed && (
          <div className="quiz-answer-reveal animate-pop">
            <div className="quiz-answer-tag">RESPOSTA CERTA:</div>
            <div className="quiz-answer-value">
              {question.correta}) {question.opcoes[question.correta]}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
