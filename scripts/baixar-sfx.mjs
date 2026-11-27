/**
 * Baixa efeitos sonoros reais (livres / CC0 do Wikimedia Commons) para public/sfx/:
 * - torcida-aplausos.ogg (aplausos e comemoração de multidão)
 * - torcida-vaias.ogg (vaias de multidão)
 * - sirene-game.ogg (sirene / alarme de game show)
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sfxDir = path.resolve(__dirname, '..', 'public', 'sfx');

const SEARCHES = [
  {
    file: 'torcida-aplausos',
    queries: ['crowd applause cheer', 'stadium cheering applause', 'applause crowd'],
  },
  {
    file: 'torcida-vaias',
    queries: ['crowd boo', 'booing crowd', 'audience boo'],
  },
  {
    file: 'sirene-game',
    queries: ['game show buzzer', 'klaxon siren', 'air raid siren short', 'alarm buzzer'],
  },
];

async function searchWikimediaAudio(query) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&list=search&srnamespace=6&srsearch=${encodeURIComponent(
    query + ' filetype:audio'
  )}&srlimit=8&format=json`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'OsCobrasDaBola/1.0 (local game setup)' },
  });
  if (!res.ok) return [];
  const data = await res.json();
  return (data?.query?.search || []).map((s) => s.title);
}

async function getFileInfo(title) {
  const url = `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(
    title
  )}&prop=imageinfo&iiprop=url|size|mime&format=json`;
  const res = await fetch(url, {
    headers: { 'User-Agent': 'OsCobrasDaBola/1.0 (local game setup)' },
  });
  if (!res.ok) return null;
  const data = await res.json();
  const pages = Object.values(data?.query?.pages || {});
  const info = pages[0]?.imageinfo?.[0];
  return info || null;
}

async function main() {
  await fs.mkdir(sfxDir, { recursive: true });

  for (const target of SEARCHES) {
    let saved = false;
    for (const q of target.queries) {
      if (saved) break;
      const titles = await searchWikimediaAudio(q);
      for (const title of titles) {
        if (!/\.(ogg|mp3|wav)$/i.test(title)) continue;
        const info = await getFileInfo(title);
        if (!info?.url) continue;
        // Queremos arquivos leves de efeito sonoro (entre 10 KB e 1.2 MB)
        if (info.size < 8000 || info.size > 1_200_000) continue;

        const ext = path.extname(title).toLowerCase() || '.ogg';
        const imgRes = await fetch(info.url, {
          headers: { 'User-Agent': 'OsCobrasDaBola/1.0 (local game setup)' },
        });
        if (!imgRes.ok) continue;
        const buf = Buffer.from(await imgRes.arrayBuffer());
        if (buf.length < 8000) continue;

        const outPath = path.join(sfxDir, `${target.file}${ext}`);
        await fs.writeFile(outPath, buf);
        console.log(`  [OK] ${target.file}${ext} <- ${title} (${(buf.length / 1024).toFixed(1)} KB)`);
        saved = true;
        break;
      }
    }
    if (!saved) {
      console.warn(`  [FALLBACK] ${target.file} não baixado (usará sintetizador reforçado)`);
    }
  }
}

main().catch((e) => console.error(e));
