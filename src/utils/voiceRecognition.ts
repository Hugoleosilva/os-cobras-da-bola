// Motor de Reconhecimento de Voz em Português (Web Speech API) + comparação tolerante

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isVoiceRecognitionSupported(): boolean {
  return getRecognitionCtor() !== null;
}

/**
 * Solicita permissão do microfone antecipadamente (ao clicar em "Voz (Mic): ON")
 * para o popup do navegador não atrapalhar os 5 segundos da rodada.
 */
export async function requestMicrophonePermission(): Promise<{ ok: boolean; error?: string }> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    return { ok: true }; // Deixa o próprio SpeechRecognition pedir se getUserMedia não existir
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    return { ok: true };
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return { ok: false, error: 'Microfone bloqueado! Permita no ícone de cadeado da barra de endereço.' };
    }
    if (name === 'NotFoundError') {
      return { ok: false, error: 'Nenhum microfone encontrado neste notebook.' };
    }
    return { ok: false, error: 'Não foi possível acessar o microfone.' };
  }
}

const NUMBER_WORDS: Record<string, string> = {
  zero: '0',
  um: '1',
  uma: '1',
  dois: '2',
  duas: '2',
  tres: '3',
  quatro: '4',
  cinco: '5',
  seis: '6',
  sete: '7',
  oito: '8',
  nove: '9',
  dez: '10',
  onze: '11',
  doze: '12',
  vinte: '20',
  trinta: '30',
  'trinta e quatro': '34',
  'trinta e seis': '36',
  'trinta e oito': '38',
  quarenta: '40',
  'mil novecentos e trinta': '1930',
  'mil novecentos e noventa': '1990',
  'dois mil e dois': '2002',
  'dois mil e tres': '2003',
  'dois mil e dezesseis': '2016',
};

export function normalizeText(raw: string): string {
  let s = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Converte números falados por extenso para dígitos
  for (const [word, digit] of Object.entries(NUMBER_WORDS)) {
    const re = new RegExp(`\\b${word}\\b`, 'g');
    s = s.replace(re, digit);
  }
  return s;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

// Sinônimos comuns no futebol falado em PT-BR
const ALIAS_EXPANSIONS: Record<string, string[]> = {
  'atletico mg': ['atletico mineiro', 'galo', 'atletico'],
  'athletico pr': ['atletico paranaense', 'furacao'],
  psg: ['paris saint germain', 'paris'],
  'paris saint germain': ['psg', 'paris'],
  'manchester city': ['city', 'man city'],
  'manchester united': ['united', 'man united'],
  'bayern de munique': ['bayern', 'bayer de munique', 'bayer'],
  'inter de milao': ['inter', 'internazionale'],
  'borussia dortmund': ['borussia', 'dortmund'],
  'real madrid': ['real'],
  'vinicius junior': ['vini junior', 'vini jr', 'vinicius jr', 'vini'],
  'cristiano ronaldo': ['cr7', 'cristiano'],
  'ronaldo fenomeno': ['ronaldo', 'fenomeno', 'r9'],
  'ronaldinho gaucho': ['ronaldinho', 'bruxo'],
  'adriano imperador': ['adriano', 'imperador'],
  'lionel messi': ['messi'],
  'kylian mbappe': ['mbappe'],
  'erling haaland': ['haaland', 'haland'],
  neymar: ['neymar junior', 'neymar jr'],
  'alisson becker': ['alisson', 'alison'],
  'philippe coutinho': ['coutinho', 'felipe coutinho'],
  'robert lewandowski': ['lewandowski', 'lewa'],
  'mohamed salah': ['salah'],
  'luis suarez': ['suarez'],
  'luka modric': ['modric'],
  'zlatan ibrahimovic': ['ibrahimovic', 'ibra', 'zlatan'],
  'angel di maria': ['di maria'],
  'giorgian de arrascaeta': ['arrascaeta', 'arrasca'],
  'diego maradona': ['maradona'],
  'johan cruyff': ['cruyff', 'cruijff'],
  'zinedine zidane': ['zidane', 'zizou'],
  'andres iniesta': ['iniesta'],
  'sergio aguero': ['aguero', 'kun aguero'],
  'edinson cavani': ['cavani'],
  'paulo dybala': ['dybala'],
  'lautaro martinez': ['lautaro'],
  'julian alvarez': ['julian alvarez', 'alvarez'],
  'federico valverde': ['valverde'],
  'kevin de bruyne': ['de bruyne', 'kdb'],
  'jude bellingham': ['bellingham'],
  'karim benzema': ['benzema'],
  'harry kane': ['kane'],
  'toni kroos': ['kroos'],
  'sergio ramos': ['ramos'],
  'gareth bale': ['bale'],
  'eden hazard': ['hazard'],
  'antoine griezmann': ['griezmann'],
  'sadio mane': ['mane'],
  'virgil van dijk': ['van dijk'],
  'thibaut courtois': ['courtois'],
  'manuel neuer': ['neuer'],
  'gianluigi buffon': ['buffon'],
  'thierry henry': ['henry'],
  'david beckham': ['beckham'],
  'wayne rooney': ['rooney'],
  'didier drogba': ['drogba'],
  'samuel etoo': ['etoo', 'eto'],
  'andrea pirlo': ['pirlo'],
  'ngolo kante': ['kante'],
  'riyad mahrez': ['mahrez'],
  'achraf hakimi': ['hakimi'],
  'ousmane dembele': ['dembele'],
  'paul pogba': ['pogba'],
  'memphis depay': ['depay', 'memphis'],
  'james rodriguez': ['james rodriguez', 'rames rodriguez', 'james'],
  'arturo vidal': ['vidal'],
  'dimitri payet': ['payet'],
  'arjen robben': ['robben'],
  'franck ribery': ['ribery'],
  'mesut ozil': ['ozil'],
  'cesc fabregas': ['fabregas'],
  'xabi alonso': ['xabi alonso', 'chabi alonso'],
  'frank lampard': ['lampard'],
  'steven gerrard': ['gerrard'],
  'michael owen': ['owen'],
  'pavel nedved': ['nedved'],
  'andriy shevchenko': ['shevchenko'],
  'marco van basten': ['van basten'],
  'ruud gullit': ['gullit'],
  'radamel falcao': ['falcao', 'falcao garcia'],
  'alexis sanchez': ['alexis sanchez', 'sanchez'],
  'alexis mac allister': ['mac allister', 'macalister'],
  'enzo fernandez': ['enzo fernandez'],
  'emiliano martinez': ['dibu martinez', 'dibu', 'emiliano martinez'],
  'miroslav klose': ['klose'],
  'roberto dinamite': ['dinamite', 'roberto dinamite'],
  'abel ferreira': ['abel'],
  'la bombonera': ['bombonera'],
  '3 pontos': ['3', 'tres pontos'],
  '38 rodadas': ['38', 'trinta e oito'],
};

const STOP_WORDS = new Set([
  'o',
  'a',
  'os',
  'as',
  'de',
  'do',
  'da',
  'dos',
  'das',
  'e',
  'em',
  'no',
  'na',
  'foi',
  'eh',
  'time',
  'clube',
  'jogador',
  'selecao',
  'pontos',
  'rodadas',
]);

export function matchesSpokenAnswer(spoken: string, expectedList: string[]): boolean {
  const normSpoken = normalizeText(spoken);
  if (!normSpoken) return false;

  const candidates = new Set<string>();
  for (const exp of expectedList) {
    const n = normalizeText(exp);
    if (!n) continue;
    candidates.add(n);
    if (ALIAS_EXPANSIONS[n]) {
      ALIAS_EXPANSIONS[n].forEach((al) => candidates.add(normalizeText(al)));
    }
    const parts = n.split(' ').filter((w) => w.length >= 5 && !STOP_WORDS.has(w));
    if (parts.length >= 2) {
      candidates.add(parts[parts.length - 1]);
    }
  }

  for (const cand of candidates) {
    if (!cand) continue;
    if (normSpoken === cand) return true;
    // Para respostas numéricas curtas ("3", "6", "38", "2002"), checa token exato
    if (/^\d+$/.test(cand) && normSpoken.split(' ').includes(cand)) return true;
    if (cand.length >= 4 && normSpoken.includes(cand)) return true;
    if (normSpoken.length >= 4 && cand.includes(normSpoken) && normSpoken.length >= cand.length * 0.65) {
      return true;
    }

    const dist = levenshtein(normSpoken, cand);
    const maxLen = Math.max(normSpoken.length, cand.length);
    if (maxLen >= 4 && 1 - dist / maxLen >= 0.76) {
      return true;
    }

    const spokenWords = normSpoken.split(' ');
    for (const sw of spokenWords) {
      if (sw.length >= 4 && cand.length >= 4) {
        const wd = levenshtein(sw, cand);
        const wl = Math.max(sw.length, cand.length);
        if (1 - wd / wl >= 0.78) return true;
      }
    }
  }

  return false;
}

class VoiceRecognizer {
  private recognition: SpeechRecognitionLike | null = null;

  stop() {
    if (this.recognition) {
      try {
        this.recognition.onresult = null;
        this.recognition.onerror = null;
        this.recognition.onend = null;
        this.recognition.abort();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
  }

  start(callbacks: {
    onTranscript: (primaryText: string, allAlternatives: string[], isFinal: boolean) => void;
    onError?: (friendlyMsg: string) => void;
    onEnd?: () => void;
  }): boolean {
    this.stop();
    const Ctor = getRecognitionCtor();
    if (!Ctor) return false;

    try {
      const rec = new Ctor();
      rec.lang = 'pt-BR';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 3;

      rec.onresult = (event) => {
        let primaryCombined = '';
        const altSet = new Set<string>();
        let anyFinal = false;

        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const best = res[0]?.transcript || '';
          primaryCombined += (primaryCombined ? ' ' : '') + best;
          if (res.isFinal) anyFinal = true;

          for (let a = 0; a < res.length; a++) {
            const t = (res[a]?.transcript || '').trim();
            if (t) altSet.add(t);
          }
        }

        const primary = primaryCombined.trim();
        if (primary) {
          altSet.add(primary);
          callbacks.onTranscript(primary, Array.from(altSet), anyFinal);
        }
      };

      rec.onerror = (e) => {
        const map: Record<string, string> = {
          'not-allowed': 'Microfone bloqueado pelo navegador. Libere no ícone de cadeado!',
          'service-not-allowed': 'Serviço de voz bloqueado neste navegador. Use Chrome ou Edge.',
          network: 'Reconhecimento de voz precisa de internet (Chrome/Edge).',
          'audio-capture': 'Nenhum microfone ativo encontrado.',
          'no-speech': '',
          aborted: '',
        };
        const msg = map[e.error] ?? `Erro no microfone (${e.error})`;
        if (msg) callbacks.onError?.(msg);
      };

      rec.onend = () => {
        if (this.recognition === rec) {
          this.recognition = null;
          callbacks.onEnd?.();
        }
      };

      this.recognition = rec;
      rec.start();
      return true;
    } catch {
      return false;
    }
  }
}

export const voiceRecognizer = new VoiceRecognizer();
