import React from 'react';
import { PlayerConfig } from '../types';

interface PlayerAvatarProps {
  player: PlayerConfig;
  size?: number;
  active?: boolean;
  className?: string;
}

/**
 * Redimensiona a foto enviada pelo usuário para 256x256 (corte quadrado centralizado)
 * para salvar leve e rápido no localStorage.
 */
export function resizeAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Erro ao ler imagem'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Arquivo de imagem inválido'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/webp', 0.88));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

// Avatares SVG gamer/futebol padrão estilizados (até o usuário enviar as fotos editadas dele)
const DEFAULT_HAIR_COLORS = ['#f59e0b', '#38bdf8', '#f43f5e', '#a855f7'];
const DEFAULT_HEADSET_ACCENTS = ['#ef4444', '#22c55e', '#facc15', '#38bdf8'];

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  player,
  size = 120,
  active = false,
  className = '',
}) => {
  const hair = DEFAULT_HAIR_COLORS[player.id % DEFAULT_HAIR_COLORS.length];
  const accent = DEFAULT_HEADSET_ACCENTS[player.id % DEFAULT_HEADSET_ACCENTS.length];

  return (
    <div
      className={`player-avatar-frame ${active ? 'player-avatar-active' : ''} ${className}`}
      style={
        {
          width: size,
          height: size,
          '--p-color': player.color,
        } as React.CSSProperties
      }
    >
      {player.avatarDataUrl ? (
        <img
          src={player.avatarDataUrl}
          alt={player.name}
          className="player-avatar-img"
        />
      ) : (
        <svg viewBox="0 0 120 120" className="player-avatar-svg" aria-label={player.name}>
          {/* Fundo circular neon */}
          <defs>
            <radialGradient id={`avbg-${player.id}`} cx="50%" cy="35%" r="65%">
              <stop offset="0%" stopColor={player.color} stopOpacity="0.45" />
              <stop offset="100%" stopColor="#0b1222" />
            </radialGradient>
          </defs>
          <circle cx="60" cy="60" r="56" fill={`url(#avbg-${player.id})`} />

          {/* Moletom / ombros */}
          <path
            d="M22 108 C24 84, 38 78, 60 78 C82 78, 96 84, 98 108 Z"
            fill="#1e293b"
            stroke="#0f172a"
            strokeWidth="4"
          />
          <path d="M48 80 L60 95 L72 80" fill="none" stroke={player.color} strokeWidth="4" strokeLinecap="round" />

          {/* Arco do headset */}
          <path
            d="M26 58 C26 24, 94 24, 94 58"
            fill="none"
            stroke="#0f172a"
            strokeWidth="9"
            strokeLinecap="round"
          />
          <path
            d="M28 58 C28 28, 92 28, 92 58"
            fill="none"
            stroke="#334155"
            strokeWidth="4"
            strokeLinecap="round"
          />

          {/* Conchas do fone */}
          <rect x="18" y="48" width="13" height="24" rx="6" fill={accent} stroke="#0f172a" strokeWidth="3.5" />
          <rect x="89" y="48" width="13" height="24" rx="6" fill={accent} stroke="#0f172a" strokeWidth="3.5" />

          {/* Rosto */}
          <rect x="33" y="34" width="54" height="48" rx="22" fill="#fed7aa" stroke="#0f172a" strokeWidth="4" />

          {/* Cabelo espetado estilo gamer */}
          <path
            d="M28 48 L36 22 L49 32 L62 16 L71 30 L85 22 L90 48 C78 39, 42 39, 28 48 Z"
            fill={hair}
            stroke="#0f172a"
            strokeWidth="4"
            strokeLinejoin="round"
          />

          {/* Óculos brilhantes */}
          <rect x="36" y="47" width="21" height="16" rx="5" fill="#e0f2fe" stroke="#0f172a" strokeWidth="3.5" />
          <rect x="63" y="47" width="21" height="16" rx="5" fill="#e0f2fe" stroke="#0f172a" strokeWidth="3.5" />
          <line x1="57" y1="54" x2="63" y2="54" stroke="#0f172a" strokeWidth="3.5" />
          <line x1="40" y1="51" x2="46" y2="59" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="67" y1="51" x2="73" y2="59" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" />

          {/* Sorriso */}
          <path d="M53 71 Q60 76 68 70" fill="none" stroke="#0f172a" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      )}
    </div>
  );
};
