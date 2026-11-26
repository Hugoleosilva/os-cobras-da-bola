import { useEffect, useRef, useState } from 'react';

export interface ConnectedGamepad {
  index: number;
  id: string;
  label: string;
}

export type GamepadAction =
  | 'A' // Botão face Sul (PS ✕ / Xbox A) — index 0 -> Opção D ou Confirmar
  | 'B' // Botão face Leste (PS ○ / Xbox B) — index 1 -> Opção C ou Cancelar/Errado
  | 'X' // Botão face Oeste (PS □ / Xbox X) — index 2 -> Opção A
  | 'Y' // Botão face Norte (PS △ / Xbox Y) — index 3 -> Opção B
  | 'UP'
  | 'DOWN'
  | 'LEFT'
  | 'RIGHT'
  | 'BUZZ' // Qualquer botão de ação/ombro/gatilho para bater na sirene
  | 'START';

export interface GamepadPressEvent {
  gamepadIndex: number;
  action: GamepadAction;
  rawButton?: number;
}

function cleanGamepadLabel(id: string, index: number): string {
  const lower = id.toLowerCase();
  if (lower.includes('dualsense') || lower.includes('054c')) return `Controle PlayStation #${index + 1}`;
  if (lower.includes('dualshock') || lower.includes('wireless controller')) return `Controle PS4 #${index + 1}`;
  if (lower.includes('xbox') || lower.includes('xinput')) return `Controle Xbox #${index + 1}`;
  if (lower.includes('pro controller') || lower.includes('nintendo')) return `Controle Nintendo #${index + 1}`;
  const short = id.split('(')[0].trim();
  return short ? `${short.slice(0, 22)} #${index + 1}` : `Joystick #${index + 1}`;
}

export function useGamepads(onPress?: (event: GamepadPressEvent) => void) {
  const [gamepads, setGamepads] = useState<ConnectedGamepad[]>([]);
  const onPressRef = useRef(onPress);
  onPressRef.current = onPress;

  const prevButtonsRef = useRef<Map<number, boolean[]>>(new Map());
  const prevDirsRef = useRef<Map<number, { up: boolean; down: boolean; left: boolean; right: boolean }>>(new Map());
  const lastPadSigRef = useRef<string>('');

  useEffect(() => {
    let rafId = 0;

    const scan = () => {
      const rawPads = navigator.getGamepads ? navigator.getGamepads() : [];
      const connected: ConnectedGamepad[] = [];

      for (let i = 0; i < rawPads.length; i++) {
        const gp = rawPads[i];
        if (!gp || !gp.connected) continue;

        connected.push({
          index: gp.index,
          id: gp.id,
          label: cleanGamepadLabel(gp.id, gp.index),
        });

        const prevBtns = prevButtonsRef.current.get(gp.index) || [];
        const currBtns = gp.buttons.map((b) => b.pressed || b.value > 0.5);

        const justPressed = (btnIdx: number) => currBtns[btnIdx] && !prevBtns[btnIdx];

        let buzzFiredThisFrame = false;

        const emit = (action: GamepadAction, rawButton?: number) => {
          onPressRef.current?.({ gamepadIndex: gp.index, action, rawButton });
        };

        // Botões principais de face
        if (justPressed(0)) {
          emit('A', 0);
          buzzFiredThisFrame = true;
        }
        if (justPressed(1)) {
          emit('B', 1);
          buzzFiredThisFrame = true;
        }
        if (justPressed(2)) {
          emit('X', 2);
          buzzFiredThisFrame = true;
        }
        if (justPressed(3)) {
          emit('Y', 3);
          buzzFiredThisFrame = true;
        }

        // Ombros / Gatilhos (L1=4, R1=5, L2=6, R2=7) também funcionam como BUZZ para sirene
        for (const shoulderIdx of [4, 5, 6, 7]) {
          if (justPressed(shoulderIdx)) {
            buzzFiredThisFrame = true;
          }
        }

        if (justPressed(9)) {
          emit('START', 9);
        }

        if (buzzFiredThisFrame) {
          emit('BUZZ');
        }

        // D-Pad + Analógico esquerdo
        const axX = gp.axes[0] ?? 0;
        const axY = gp.axes[1] ?? 0;
        const deadzone = 0.58;

        const currDirs = {
          up: Boolean(currBtns[12]) || axY < -deadzone,
          down: Boolean(currBtns[13]) || axY > deadzone,
          left: Boolean(currBtns[14]) || axX < -deadzone,
          right: Boolean(currBtns[15]) || axX > deadzone,
        };

        const prevDirs = prevDirsRef.current.get(gp.index) || {
          up: false,
          down: false,
          left: false,
          right: false,
        };

        if (currDirs.up && !prevDirs.up) emit('UP');
        if (currDirs.down && !prevDirs.down) emit('DOWN');
        if (currDirs.left && !prevDirs.left) emit('LEFT');
        if (currDirs.right && !prevDirs.right) emit('RIGHT');

        prevButtonsRef.current.set(gp.index, currBtns);
        prevDirsRef.current.set(gp.index, currDirs);
      }

      const sig = connected.map((c) => `${c.index}:${c.id}`).join('|');
      if (sig !== lastPadSigRef.current) {
        lastPadSigRef.current = sig;
        setGamepads(connected);
      }

      rafId = requestAnimationFrame(scan);
    };

    rafId = requestAnimationFrame(scan);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return gamepads;
}
