/**
 * Baixa os escudos oficiais PNG apenas dos clubes usados nos 100 craques
 * do arquivo public/descubra-me.json para public/escudos/<slug>.png
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'public', 'escudos');
const descubraPath = path.join(rootDir, 'public', 'descubra-me.json');

// Mapa completo slug -> ESPN team ID para todos os clubes usados pelos 100 jogadores
const CLUB_IDS = {
  // Brasil
  santos: 2674,
  flamengo: 819,
  palmeiras: 2029,
  corinthians: 874,
  'sao-paulo': 2026,
  gremio: 6273,
  internacional: 1936,
  cruzeiro: 2022,
  'atletico-mg': 7632,
  fluminense: 3445,
  vasco: 3454,
  botafogo: 6086,
  avai: 9966,
  'athletico-pr': 3458,
  coritiba: 3456,
  ituano: 10293,
  // América do Sul / México
  'boca-juniors': 5,
  independiente: 11,
  lanus: 18967,
  defensor: 5119,
  tigres: 232,
  // Espanha
  barcelona: 83,
  'real-madrid': 86,
  'atletico-madrid': 1068,
  valencia: 94,
  sevilla: 243,
  villarreal: 102,
  'real-sociedad': 89,
  betis: 244,
  deportivo: 90,
  zaragoza: 91,
  mallorca: 84,
  // Inglaterra
  'manchester-united': 360,
  'manchester-city': 382,
  liverpool: 364,
  chelsea: 363,
  arsenal: 359,
  tottenham: 367,
  leeds: 357,
  newcastle: 361,
  'west-ham': 371,
  everton: 368,
  watford: 395,
  wolves: 380,
  fulham: 370,
  southampton: 376,
  birmingham: 392,
  qpr: 334,
  // Itália
  milan: 103,
  'inter-milao': 110,
  juventus: 111,
  roma: 104,
  napoli: 114,
  palermo: 2923,
  fiorentina: 109,
  parma: 115,
  // Alemanha
  bayern: 132,
  'borussia-dortmund': 124,
  'bayer-leverkusen': 131,
  'rb-leipzig': 11420,
  schalke: 133,
  'werder-bremen': 137,
  hoffenheim: 7911,
  wolfsburg: 138,
  gladbach: 268,
  // França
  psg: 160,
  monaco: 174,
  lyon: 167,
  marselha: 176,
  lille: 166,
  nice: 2502,
  rennes: 169,
  bordeaux: 159,
  // Portugal
  porto: 437,
  sporting: 2250,
  benfica: 1929,
  'rio-ave': 3822,
  // Outros Europa
  ajax: 139,
  psv: 148,
  groningen: 145,
  'rb-salzburg': 2790,
  basel: 969,
  molde: 2180,
  celtic: 256,
  genk: 938,
  olympiacos: 435,
  fenerbahce: 436,
  galatasaray: 432,
  shakhtar: 493,
  zenit: 2533,
  // Arábia / Ásia / EUA
  'al-hilal': 929,
  'al-nassr': 817,
  'al-ahli': 830,
  'al-ittihad': 831,
  'shanghai-port': 16724,
  'vissel-kobe': 4850,
  'inter-miami': 20232,
  'orlando-city': 12011,
  lafc: 18966,
  'la-galaxy': 187,
  'ny-red-bulls': 190,
  'dc-united': 193,
  nycfc: 17606,
};

// Busca automática via API pública de times da ESPN para qualquer slug restante
const ESPN_SEARCH_QUERY = {
  molde: 'Molde',
  basel: 'Basel',
  'shanghai-port': 'Shanghai Port',
  'al-ahli': 'Al Ahli',
  'al-ittihad': 'Al Ittihad',
  ituano: 'Ituano',
  lanus: 'Lanus',
  'vissel-kobe': 'Vissel Kobe',
  'argentinos-juniors': 'Argentinos Juniors',
  feyenoord: 'Feyenoord',
  sampdoria: 'Sampdoria',
  'dynamo-kyiv': 'Dynamo Kyiv',
  'sparta-praga': 'Sparta Prague',
  lazio: 'Lazio',
  udinese: 'Udinese',
  'river-plate': 'River Plate',
  'racing-club': 'Racing Club',
  brighton: 'Brighton',
  penarol: 'Penarol',
  caen: 'Caen',
  leicester: 'Leicester City',
};

async function tryEspnSearch(query, dest) {
  try {
    const res = await fetch(
      `https://site.web.api.espn.com/apis/common/v3/search?query=${encodeURIComponent(query)}&limit=5&type=team&sport=soccer`
    );
    if (!res.ok) return 0;
    const data = await res.json();
    const items = data?.items || [];
    for (const item of items) {
      const id = item?.id;
      if (!id) continue;
      const imgRes = await fetch(`https://a.espncdn.com/i/teamlogos/soccer/500/${id}.png`);
      if (!imgRes.ok) continue;
      const buf = Buffer.from(await imgRes.arrayBuffer());
      if (buf.length < 1000) continue;
      await fs.writeFile(dest, buf);
      return buf.length;
    }
    return 0;
  } catch {
    return 0;
  }
}

async function tryDownload(urls, dest, slug) {
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length < 1000) continue;
      await fs.writeFile(dest, buf);
      return buf.length;
    } catch {
      // tenta próximo
    }
  }
  if (ESPN_SEARCH_QUERY[slug]) {
    return tryEspnSearch(ESPN_SEARCH_QUERY[slug], dest);
  }
  return 0;
}

async function main() {
  await fs.mkdir(outDir, { recursive: true });

  const bank = JSON.parse(await fs.readFile(descubraPath, 'utf-8'));
  const slugsNeeded = new Set();
  for (const j of bank.jogadores) {
    for (const c of j.clubes) {
      slugsNeeded.add(c.slug);
    }
  }

  console.log(`Verificando ${slugsNeeded.size} escudos para ${bank.jogadores.length} jogadores...`);
  let ok = 0;
  let downloaded = 0;
  const missing = [];

  for (const slug of slugsNeeded) {
    const dest = path.join(outDir, `${slug}.png`);
    try {
      const stat = await fs.stat(dest);
      if (stat.size > 1000) {
        ok++;
        continue;
      }
    } catch {
      // baixar
    }

    const urls = [];
    if (CLUB_IDS[slug]) {
      urls.push(`https://a.espncdn.com/i/teamlogos/soccer/500/${CLUB_IDS[slug]}.png`);
    }

    const size = await tryDownload(urls, dest, slug);
    if (size > 0) {
      ok++;
      downloaded++;
      console.log(`  [OK] ${slug}.png (${(size / 1024).toFixed(1)} KB)`);
    } else {
      missing.push(slug);
      console.warn(`  [FALTA] ${slug}`);
    }
  }

  console.log(`\nResumo: ${ok}/${slugsNeeded.size} escudos prontos (${downloaded} baixados agora).`);
  if (missing.length > 0) {
    console.log('Faltando (usando fallback SVG):', missing.join(', '));
  }
}

main();
