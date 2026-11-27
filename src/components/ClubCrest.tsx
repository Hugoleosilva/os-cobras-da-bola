import React, { useState } from 'react';
import { ClubCrestInfo } from '../types';

interface ClubCrestProps {
  club: ClubCrestInfo;
  stepNumber: number;
  isLatest?: boolean;
  showName?: boolean;
  size?: 'lg' | 'md' | 'sm';
}

export const ClubCrest: React.FC<ClubCrestProps> = ({
  club,
  stepNumber,
  isLatest = false,
  showName = false,
  size = 'lg',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`club-crest-card crest-${size} ${isLatest ? 'crest-latest animate-pop' : ''}`}
      style={{ '--club-color': club.cor } as React.CSSProperties}
    >
      <span className="crest-step-badge">{stepNumber}º</span>

      <div className="crest-image-wrap">
        {!imgFailed ? (
          <img
            src={`/escudos/${club.slug}.png`}
            alt={club.nome}
            className="crest-png"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <svg viewBox="0 0 100 112" className="crest-fallback-svg" aria-label={club.nome}>
            <path
              d="M50 4 L92 18 L86 70 C82 90 66 102 50 108 C34 102 18 90 14 70 L8 18 Z"
              fill={club.cor}
              stroke="#ffffff"
              strokeWidth="5"
            />
            <path
              d="M50 14 L82 24 L77 67 C74 82 62 92 50 97 C38 92 26 82 23 67 L18 24 Z"
              fill="rgba(0,0,0,0.28)"
            />
            <text
              x="50"
              y="64"
              textAnchor="middle"
              fill="#ffffff"
              fontSize="24"
              fontWeight="900"
              fontFamily="Chakra Petch, sans-serif"
            >
              {club.sigla}
            </text>
          </svg>
        )}
      </div>

      {showName && <span className="crest-club-name">{club.nome}</span>}
    </div>
  );
};
