import React from 'react';

interface Dice3DProps {
  value: number;
  rolling: boolean;
  onClick?: () => void;
  disabled?: boolean;
  accentColor?: string;
}

// Posições dos pontos em grade 3x3 (0..8)
const PIP_MAP: Record<number, number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export const Dice3D: React.FC<Dice3DProps> = ({
  value,
  rolling,
  onClick,
  disabled,
  accentColor = '#facc15',
}) => {
  const pips = PIP_MAP[value] || PIP_MAP[1];

  return (
    <button
      type="button"
      className={`dice-button ${rolling ? 'dice-rolling' : ''} ${disabled ? 'dice-disabled' : ''}`}
      onClick={onClick}
      disabled={disabled}
      style={{ '--dice-accent': accentColor } as React.CSSProperties}
      aria-label="Jogar o dado"
    >
      <div className="dice-face">
        {Array.from({ length: 9 }).map((_, idx) => (
          <span
            key={idx}
            className={`dice-pip ${pips.includes(idx) ? 'dice-pip-on' : ''}`}
          />
        ))}
      </div>
    </button>
  );
};
