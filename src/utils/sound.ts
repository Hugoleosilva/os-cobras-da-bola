// Motor de efeitos sonoros (Web Audio API) + Narração (MP3/OGG + fallback PT-BR SpeechSynthesis)

class SoundEngine {
  private ctx: AudioContext | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private muted = false;
  private ttsEnabled = true;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (muted) this.stopNarration();
  }

  isMuted() {
    return this.muted;
  }

  setTtsEnabled(enabled: boolean) {
    this.ttsEnabled = enabled;
    if (!enabled) this.stopNarration();
  }

  isTtsEnabled() {
    return this.ttsEnabled;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.2,
    delay = 0,
    endFreq?: number
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const start = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  playDiceTick() {
    this.playTone(260 + Math.random() * 240, 0.045, 'triangle', 0.14);
  }

  playDiceLand() {
    this.playTone(440, 0.1, 'triangle', 0.22, 0);
    this.playTone(660, 0.16, 'triangle', 0.25, 0.07);
  }

  playStep(stepIndex = 0) {
    const base = 360 + stepIndex * 45;
    this.playTone(base, 0.09, 'sine', 0.2, 0, base * 1.2);
  }

  playStepBack() {
    this.playTone(300, 0.12, 'sawtooth', 0.14, 0, 170);
  }

  playCardFlip() {
    this.playTone(320, 0.12, 'sine', 0.16, 0, 620);
    this.playTone(540, 0.14, 'triangle', 0.14, 0.06, 760);
  }

  playCorrect() {
    // Acorde de gol / acerto estilo programa de TV
    this.playTone(523.25, 0.14, 'triangle', 0.25, 0); // C5
    this.playTone(659.25, 0.14, 'triangle', 0.25, 0.09); // E5
    this.playTone(783.99, 0.18, 'triangle', 0.28, 0.18); // G5
    this.playTone(1046.5, 0.42, 'triangle', 0.3, 0.28); // C6
  }

  playWrong() {
    // Som clássico de erro / torta na cara
    this.playTone(220, 0.24, 'sawtooth', 0.22, 0, 175);
    this.playTone(165, 0.42, 'sawtooth', 0.24, 0.22, 110);
  }

  playPieSplat() {
    // Som cômico de torta na cara
    this.playTone(190, 0.16, 'sawtooth', 0.26, 0, 95);
    this.playTone(130, 0.32, 'square', 0.2, 0.12, 65);
    // Ruído curto para simular "splat"
    const ctx = this.ensureContext();
    if (!ctx) return;
    const bufferSize = ctx.sampleRate * 0.22;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const gain = ctx.createGain();
    gain.gain.value = 0.25;
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start();
  }

  playSiren(playerIndex = 0) {
    // Sirene brilhante estilo Passa ou Repassa (timbre levemente diferente por jogador)
    const high = playerIndex === 0 ? 880 : 987.77;
    const low = playerIndex === 0 ? 620 : 700;
    this.playTone(low, 0.16, 'sawtooth', 0.24, 0, high);
    this.playTone(high, 0.16, 'sawtooth', 0.24, 0.16, low);
    this.playTone(low, 0.22, 'sawtooth', 0.22, 0.32, high * 1.05);
  }

  playCountdownTick(secondsLeft: number) {
    const freq = secondsLeft <= 2 ? 920 : 660;
    this.playTone(freq, 0.11, 'square', 0.18);
  }

  playTimeUp() {
    this.playTone(300, 0.15, 'sawtooth', 0.26, 0, 260);
    this.playTone(220, 0.5, 'sawtooth', 0.28, 0.14, 120);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const times = [0, 0.12, 0.24, 0.38, 0.58, 0.72];
    const durs = [0.12, 0.12, 0.14, 0.18, 0.12, 0.55];
    notes.forEach((n, i) => {
      this.playTone(n, durs[i], 'triangle', 0.26, times[i]);
    });
  }

  stopNarration() {
    if (this.currentAudio) {
      try {
        this.currentAudio.pause();
        this.currentAudio.currentTime = 0;
      } catch {
        // ignore
      }
      this.currentAudio = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  speakQuestion(
    text: string,
    audioUrl?: string,
    callbacks?: { onStart?: () => void; onEnd?: () => void }
  ) {
    this.stopNarration();
    if (this.muted || !this.ttsEnabled) {
      callbacks?.onEnd?.();
      return;
    }

    const speakFallback = () => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        callbacks?.onEnd?.();
        return;
      }
      try {
        window.speechSynthesis.cancel();
        // Melhora a leitura de setas "->" nas cartas de Pontos Corridos
        const spokenText = text.replace(/\s*->\s*/g, ', depois ');
        const utter = new SpeechSynthesisUtterance(spokenText);
        utter.lang = 'pt-BR';
        utter.rate = 1.02;
        utter.pitch = 1.0;

        const voices = window.speechSynthesis.getVoices();
        const ptVoice =
          voices.find((v) => v.lang.toLowerCase().startsWith('pt-br') && /google|microsoft|maria|francisca|antonio/i.test(v.name)) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('pt-br')) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('pt'));
        if (ptVoice) utter.voice = ptVoice;

        utter.onstart = () => callbacks?.onStart?.();
        utter.onend = () => callbacks?.onEnd?.();
        utter.onerror = () => callbacks?.onEnd?.();

        callbacks?.onStart?.();
        window.speechSynthesis.speak(utter);
      } catch {
        callbacks?.onEnd?.();
      }
    };

    // Tenta tocar o áudio MP3/OGG da carta primeiro; se não existir, usa voz PT-BR nativa
    if (audioUrl && !audioUrl.startsWith('res://')) {
      const audio = new Audio(audioUrl);
      this.currentAudio = audio;
      let fellBack = false;

      const doFallback = () => {
        if (fellBack) return;
        fellBack = true;
        if (this.currentAudio === audio) {
          this.currentAudio = null;
          speakFallback();
        }
      };

      audio.onplay = () => callbacks?.onStart?.();
      audio.onended = () => {
        if (this.currentAudio === audio) {
          this.currentAudio = null;
          callbacks?.onEnd?.();
        }
      };
      audio.onerror = doFallback;

      audio.play().catch(doFallback);
    } else {
      speakFallback();
    }
  }
}

export const soundEngine = new SoundEngine();
