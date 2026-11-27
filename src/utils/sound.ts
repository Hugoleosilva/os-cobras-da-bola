// Motor de efeitos sonoros (Web Audio API: torcida aplaudindo, vaias, sirenes, dado)
// + Narração estilo apresentador de TV (MP3 pré-gravado + fallback SpeechSynthesis PT-BR + leitura de opções A-D)

import { OptionKey } from '../types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private currentAudio: HTMLAudioElement | null = null;
  private activeSfx: HTMLAudioElement[] = [];
  private muted = false;
  private ttsEnabled = true;
  private speechToken = 0;

  private playSfxFile(url: string, volume = 0.85, maxDurationMs = 2600, fallback?: () => void) {
    if (this.muted || typeof window === 'undefined') return;
    try {
      const audio = new Audio(url);
      audio.volume = volume;
      this.activeSfx.push(audio);

      const cleanup = () => {
        this.activeSfx = this.activeSfx.filter((a) => a !== audio);
      };

      audio.onended = cleanup;
      audio.onerror = () => {
        cleanup();
        fallback?.();
      };

      audio
        .play()
        .then(() => {
          // Fade-out suave perto do limite de duração para não atropelar a próxima rodada
          window.setTimeout(() => {
            if (audio.paused) return;
            const fadeInterval = window.setInterval(() => {
              if (audio.volume > 0.08) {
                audio.volume = Math.max(0, audio.volume - 0.1);
              } else {
                window.clearInterval(fadeInterval);
                audio.pause();
                cleanup();
              }
            }, 45);
          }, Math.max(400, maxDurationMs - 380));
        })
        .catch(() => {
          cleanup();
          fallback?.();
        });
    } catch {
      fallback?.();
    }
  }

  private stopAllSfx() {
    this.activeSfx.forEach((a) => {
      try {
        a.pause();
        a.currentTime = 0;
      } catch {
        // ignore
      }
    });
    this.activeSfx = [];
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    if (muted) {
      this.stopNarration();
      this.stopAllSfx();
    }
  }

  isMuted() {
    return this.muted;
  }

  setTtsEnabled(enabled: boolean) {
    this.ttsEnabled = enabled;
    if (!enabled) this.stopNarration();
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
    osc.stop(start + duration + 0.03);
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /**
   * Som de torcida aplaudindo e comemorando (estádio + palmas + acorde festivo de TV)
   */
  playCrowdApplause() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    // 1) Coro / vibração de torcida (roar de estádio em bandpass)
    const roarSrc = ctx.createBufferSource();
    roarSrc.buffer = this.createNoiseBuffer(ctx, 2.2);
    const roarFilter = ctx.createBiquadFilter();
    roarFilter.type = 'bandpass';
    roarFilter.frequency.setValueAtTime(750, now);
    roarFilter.frequency.linearRampToValueAtTime(1450, now + 0.45);
    roarFilter.frequency.linearRampToValueAtTime(980, now + 2.0);
    roarFilter.Q.value = 1.4;

    const roarGain = ctx.createGain();
    roarGain.gain.setValueAtTime(0.001, now);
    roarGain.gain.linearRampToValueAtTime(0.24, now + 0.2);
    roarGain.gain.setValueAtTime(0.22, now + 1.15);
    roarGain.gain.exponentialRampToValueAtTime(0.001, now + 2.15);

    roarSrc.connect(roarFilter);
    roarFilter.connect(roarGain);
    roarGain.connect(ctx.destination);
    roarSrc.start(now);

    // 2) Camada de aplausos (múltiplas palmas rápidas deslocadas no tempo)
    const clapCount = 26;
    for (let i = 0; i < clapCount; i++) {
      const offset = 0.05 + i * 0.068 + (Math.random() * 0.03);
      const clapSrc = ctx.createBufferSource();
      clapSrc.buffer = this.createNoiseBuffer(ctx, 0.055);

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1300 + Math.random() * 1400;
      bp.Q.value = 2.0;

      const env = ctx.createGain();
      const fadeEnvelope = Math.sin((i / clapCount) * Math.PI);
      const peak = 0.14 * (0.45 + 0.55 * fadeEnvelope);
      env.gain.setValueAtTime(0.0001, now + offset);
      env.gain.linearRampToValueAtTime(peak, now + offset + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.05);

      clapSrc.connect(bp);
      bp.connect(env);
      env.connect(ctx.destination);
      clapSrc.start(now + offset);
    }
  }

  /**
   * Som de vaias da torcida ("UUUUUUH!") no erro
   */
  playCrowdBoo() {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = 1.65;

    // Coro vocal de vaias: várias vozes graves ligeiramente desafinadas descendo o tom ("uuuuuh")
    const baseFreqs = [156, 169, 184, 198, 218, 236];
    baseFreqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      const startF = f * (0.98 + Math.random() * 0.04);
      osc.frequency.setValueAtTime(startF * 1.06, now);
      osc.frequency.exponentialRampToValueAtTime(startF * 0.84, now + duration);

      // Filtro formante vocal "U" (~420Hz)
      const formant = ctx.createBiquadFilter();
      formant.type = 'bandpass';
      formant.frequency.value = 390 + idx * 35;
      formant.Q.value = 3.2;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.065, now + 0.16);
      gain.gain.setValueAtTime(0.058, now + 0.95);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(formant);
      formant.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.015);
      osc.stop(now + duration + 0.05);
    });

    // Murmúrio / vaia difusa de arquibancada
    const crowdSrc = ctx.createBufferSource();
    crowdSrc.buffer = this.createNoiseBuffer(ctx, duration);
    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(520, now);
    lp.frequency.linearRampToValueAtTime(340, now + duration);
    lp.Q.value = 2.0;

    const crowdGain = ctx.createGain();
    crowdGain.gain.setValueAtTime(0.001, now);
    crowdGain.gain.linearRampToValueAtTime(0.16, now + 0.18);
    crowdGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    crowdSrc.connect(lp);
    lp.connect(crowdGain);
    crowdGain.connect(ctx.destination);
    crowdSrc.start(now);
  }

  playDiceTick() {
    // Clique orgânico de dado rolando na mesa (sem bip agudo de videogame)
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 0.032);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1450 + Math.random() * 750;
    bp.Q.value = 2.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  playDiceLand() {
    // Dado assentando na mesa com dois toques rápidos de madeira/acrílico
    this.playDiceTick();
    window.setTimeout(() => this.playDiceTick(), 65);
  }

  /**
   * Som orgânico de passe / bola de futebol quicando ao avançar cada casa!
   */
  playStep(stepIndex = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Pequena variação natural para cada toque na bola soar diferente
    const jitter = 0.94 + Math.random() * 0.12;
    const stepBoost = 1 + Math.min(stepIndex, 6) * 0.025;

    // 1) Corpo oco e grave da bola cheia ("PUM / TUC")
    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(165 * jitter * stepBoost, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(58 * jitter, now + 0.095);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.46, now + 0.006);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.115);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.125);

    // 2) Transiente curto do contato da chuteira / couro da bola
    const slapSrc = ctx.createBufferSource();
    slapSrc.buffer = this.createNoiseBuffer(ctx, 0.04);
    const slapFilter = ctx.createBiquadFilter();
    slapFilter.type = 'bandpass';
    slapFilter.frequency.value = 720 * jitter;
    slapFilter.Q.value = 1.6;

    const slapGain = ctx.createGain();
    slapGain.gain.setValueAtTime(0.001, now);
    slapGain.gain.linearRampToValueAtTime(0.28, now + 0.004);
    slapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.038);

    slapSrc.connect(slapFilter);
    slapFilter.connect(slapGain);
    slapGain.connect(ctx.destination);
    slapSrc.start(now);
  }

  /**
   * Som mais abafado/grave de bola recuando na grama ao voltar casas
   */
  playStepBack() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const jitter = 0.95 + Math.random() * 0.1;

    const bodyOsc = ctx.createOscillator();
    bodyOsc.type = 'sine';
    bodyOsc.frequency.setValueAtTime(122 * jitter, now);
    bodyOsc.frequency.exponentialRampToValueAtTime(42 * jitter, now + 0.11);

    const bodyGain = ctx.createGain();
    bodyGain.gain.setValueAtTime(0.001, now);
    bodyGain.gain.linearRampToValueAtTime(0.36, now + 0.008);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    bodyOsc.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    bodyOsc.start(now);
    bodyOsc.stop(now + 0.13);

    const grassSrc = ctx.createBufferSource();
    grassSrc.buffer = this.createNoiseBuffer(ctx, 0.045);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 480;

    const grassGain = ctx.createGain();
    grassGain.gain.setValueAtTime(0.001, now);
    grassGain.gain.linearRampToValueAtTime(0.18, now + 0.005);
    grassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.042);

    grassSrc.connect(lp);
    lp.connect(grassGain);
    grassGain.connect(ctx.destination);
    grassSrc.start(now);
  }

  /**
   * Som suave de carta virando / deslizando (sem bip sintético)
   */
  playCardFlip() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 0.14);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(3400, now + 0.12);
    bp.Q.value = 1.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  /**
   * Swoosh suave + sino curto de TV ao revelar um novo escudo no DESCUBRA-ME
   */
  playCrestReveal(stepIdx = 0) {
    this.playCardFlip();
    const base = 587.33 + stepIdx * 55;
    this.playTone(base, 0.22, 'sine', 0.14, 0.03);
    this.playTone(base * 2, 0.16, 'sine', 0.06, 0.03);
  }

  /**
   * Som curto de sino cristalino de TV (estilo programa de auditório)
   */
  private playTvChime(delay = 0) {
    this.playTone(880, 0.32, 'sine', 0.16, delay);
    this.playTone(1318.51, 0.42, 'sine', 0.18, delay + 0.09);
    this.playTone(1760, 0.35, 'sine', 0.09, delay + 0.09);
  }

  /**
   * Som orgânico de bola batendo na trave / impacto grave abafado (sem onda 8-bit)
   */
  private playPostThud() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(195, now);
    osc.frequency.exponentialRampToValueAtTime(78, now + 0.18);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  /**
   * Apito realista de árbitro de futebol (com vibrato de bolinha do apito!)
   */
  private playRefereeWhistle(delay = 0, duration = 0.22) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const start = ctx.currentTime + delay;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2850, start);

    const trill = ctx.createOscillator();
    trill.type = 'sine';
    trill.frequency.setValueAtTime(34, start);
    const trillGain = ctx.createGain();
    trillGain.gain.value = 115;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.16, start + 0.02);
    gain.gain.setValueAtTime(0.15, start + duration - 0.04);
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    trill.connect(trillGain);
    trillGain.connect(osc.frequency);
    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    trill.start(start);
    osc.stop(start + duration + 0.03);
    trill.stop(start + duration + 0.03);
  }

  playCorrect() {
    // Sino cristalino de programa de TV + Torcida aplaudindo real!
    this.playTvChime(0);
    this.playSfxFile('/sfx/torcida-aplausos.ogg', 0.88, 2600, () => this.playCrowdApplause());
  }

  playWrong() {
    // Impacto de bola na trave + Vaias reais da torcida!
    this.playPostThud();
    this.playSfxFile('/sfx/torcida-vaias.wav', 0.94, 2600, () => this.playCrowdBoo());
  }

  playPieSplat() {
    // Som abafado de impacto da torta + Vaias reais da torcida!
    this.playPostThud();
    const ctx = this.ensureContext();
    if (ctx) {
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 0.16);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(950, now);
      lp.frequency.exponentialRampToValueAtTime(260, now + 0.15);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      src.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      src.start(now);
    }
    this.playSfxFile('/sfx/torcida-vaias.wav', 0.96, 2600, () => this.playCrowdBoo());
  }

  /**
   * Som marcante de SIRENE DE GAME SHOW / PASSA OU REPASSA ao bater o botão!
   */
  playSiren(playerIndex = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const duration = 1.15;

    // 1) Batida / campainha metálica inicial (ataque instantâneo de game show)
    const dingFreq = playerIndex === 0 ? 1174.66 : 1318.51;
    this.playTone(dingFreq, 0.22, 'triangle', 0.34, 0);
    this.playTone(dingFreq * 1.5, 0.16, 'sine', 0.22, 0);

    // 2) Sirene modulada por LFO (efeito "UÓÓÓ-UÓÓÓ-UÓÓÓ" vibrante de auditório)
    const carrier = ctx.createOscillator();
    const harmonic = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const lfoGain2 = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const masterGain = ctx.createGain();

    const centerFreq = playerIndex === 0 ? 780 : 860;
    carrier.type = 'sawtooth';
    carrier.frequency.setValueAtTime(centerFreq, now);

    harmonic.type = 'square';
    harmonic.frequency.setValueAtTime(centerFreq * 1.5, now);

    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(3.6, now); // ~4 oscilações de sirene em 1.15s
    lfoGain.gain.value = 260;
    lfoGain2.gain.value = 390;

    lfo.connect(lfoGain);
    lfo.connect(lfoGain2);
    lfoGain.connect(carrier.frequency);
    lfoGain2.connect(harmonic.frequency);

    filter.type = 'bandpass';
    filter.frequency.value = 1400;
    filter.Q.value = 1.1;

    masterGain.gain.setValueAtTime(0.001, now);
    masterGain.gain.linearRampToValueAtTime(0.28, now + 0.04);
    masterGain.gain.setValueAtTime(0.26, now + duration - 0.18);
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    const hGain = ctx.createGain();
    hGain.gain.value = 0.35;

    carrier.connect(filter);
    harmonic.connect(hGain);
    hGain.connect(filter);
    filter.connect(masterGain);
    masterGain.connect(ctx.destination);

    carrier.start(now);
    harmonic.start(now);
    lfo.start(now);

    carrier.stop(now + duration + 0.04);
    harmonic.stop(now + duration + 0.04);
    lfo.stop(now + duration + 0.04);
  }

  playCountdownTick(secondsLeft: number) {
    // Tique-taque seco de cronômetro de TV (sem onda quadrada 8-bit)
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.createNoiseBuffer(ctx, 0.03);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = secondsLeft <= 2 ? 2400 : 1700;
    bp.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.028);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);

    if (secondsLeft <= 2) {
      this.playTone(980, 0.06, 'sine', 0.11);
    }
  }

  playTimeUp() {
    // Apito curto de tempo esgotado!
    this.playRefereeWhistle(0, 0.42);
  }

  playVictory() {
    // Apito final de árbitro (PIII — PIII — PIIIIII!) + Torcida aplaudindo!
    this.playRefereeWhistle(0, 0.16);
    this.playRefereeWhistle(0.24, 0.16);
    this.playRefereeWhistle(0.48, 0.55);
    this.playSfxFile('/sfx/torcida-aplausos.ogg', 0.92, 3400, () => this.playCrowdApplause());
  }

  stopNarration() {
    this.speechToken++;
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

  private pickAnnouncerVoice(): SpeechSynthesisVoice | null {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;

    // Prioriza vozes neurais / apresentador masculino animado em PT-BR (Edge/Chrome Windows)
    const preferred = [
      (v: SpeechSynthesisVoice) => /pt[-_]br/i.test(v.lang) && /antonio|fabio|julio|nicolau/i.test(v.name),
      (v: SpeechSynthesisVoice) => /pt[-_]br/i.test(v.lang) && /natural|online|google/i.test(v.name),
      (v: SpeechSynthesisVoice) => /pt[-_]br/i.test(v.lang) && /daniel|microsoft/i.test(v.name),
      (v: SpeechSynthesisVoice) => /pt[-_]br/i.test(v.lang),
      (v: SpeechSynthesisVoice) => /^pt/i.test(v.lang),
    ];

    for (const matcher of preferred) {
      const found = voices.find(matcher);
      if (found) return found;
    }
    return null;
  }

  /**
   * Fala um texto livre em estilo apresentador de TV (usado no DESCUBRA-ME e anúncios)
   */
  speakText(
    text: string,
    callbacks?: { onStart?: () => void; onEnd?: () => void; rate?: number; pitch?: number }
  ) {
    this.stopNarration();
    if (this.muted || !this.ttsEnabled) {
      callbacks?.onEnd?.();
      return;
    }
    const token = this.speechToken;
    this.speakUtterance(text, token, callbacks);
  }

  private speakUtterance(
    text: string,
    token: number,
    callbacks?: { onStart?: () => void; onEnd?: () => void; rate?: number; pitch?: number }
  ) {
    if (token !== this.speechToken) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      callbacks?.onEnd?.();
      return;
    }
    try {
      const spokenText = text.replace(/\s*->\s*/g, ', depois ');
      const utter = new SpeechSynthesisUtterance(spokenText);
      utter.lang = 'pt-BR';
      utter.rate = callbacks?.rate ?? 1.07; // Ritmo vivo de apresentador de TV
      utter.pitch = callbacks?.pitch ?? 1.04;

      const voice = this.pickAnnouncerVoice();
      if (voice) utter.voice = voice;

      utter.onstart = () => {
        if (token === this.speechToken) callbacks?.onStart?.();
      };
      utter.onend = () => {
        if (token === this.speechToken) callbacks?.onEnd?.();
      };
      utter.onerror = () => {
        if (token === this.speechToken) callbacks?.onEnd?.();
      };

      window.speechSynthesis.speak(utter);
    } catch {
      callbacks?.onEnd?.();
    }
  }

  /**
   * Lê a pergunta (MP3 se existir ou voz de apresentador) e, opcionalmente, lê também as respostas A, B, C, D!
   */
  speakQuestion(
    text: string,
    audioUrl?: string,
    callbacks?: { onStart?: () => void; onEnd?: () => void },
    options?: Record<OptionKey, string> | null
  ) {
    this.stopNarration();
    if (this.muted || !this.ttsEnabled) {
      callbacks?.onEnd?.();
      return;
    }

    const token = this.speechToken;

    const speakOptionsChain = () => {
      if (token !== this.speechToken) return;
      if (!options) {
        callbacks?.onEnd?.();
        return;
      }
      const optsText = `Letra A: ${options.A}. Letra B: ${options.B}. Letra C: ${options.C}. Letra D: ${options.D}.`;
      this.speakUtterance(optsText, token, {
        rate: 1.06,
        pitch: 1.02,
        onEnd: () => callbacks?.onEnd?.(),
      });
    };

    const speakQuestionFallback = () => {
      if (token !== this.speechToken) return;
      this.speakUtterance(text, token, {
        rate: 1.06,
        pitch: 1.05,
        onStart: () => callbacks?.onStart?.(),
        onEnd: speakOptionsChain,
      });
    };

    if (audioUrl && !audioUrl.startsWith('res://')) {
      const audio = new Audio(audioUrl);
      this.currentAudio = audio;
      let fellBack = false;

      const doFallback = () => {
        if (fellBack || token !== this.speechToken) return;
        fellBack = true;
        if (this.currentAudio === audio) {
          this.currentAudio = null;
          speakQuestionFallback();
        }
      };

      audio.onplay = () => {
        if (token === this.speechToken) callbacks?.onStart?.();
      };
      audio.onended = () => {
        if (this.currentAudio === audio) {
          this.currentAudio = null;
          speakOptionsChain();
        }
      };
      audio.onerror = doFallback;

      audio.play().catch(doFallback);
    } else {
      speakQuestionFallback();
    }
  }
}

export const soundEngine = new SoundEngine();
