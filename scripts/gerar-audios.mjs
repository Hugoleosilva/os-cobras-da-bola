/**
 * Gerador opcional de áudios MP3 em lote para as perguntas de "Os Cobras da Bola".
 *
 * O jogo JÁ lê todas as perguntas automaticamente em português no navegador,
 * mas se você quiser arquivos .mp3 pré-gravados com voz neural em public/audios/,
 * basta instalar o pacote `msedge-tts` e rodar:
 *
 *   npm install -D msedge-tts
 *   npm run gerar-audios
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const jsonPath = path.join(rootDir, 'public', 'perguntas.json');
const audiosDir = path.join(rootDir, 'public', 'audios');

async function main() {
  let MsEdgeTTS;
  let OUTPUT_FORMAT;
  try {
    const mod = await import('msedge-tts');
    MsEdgeTTS = mod.MsEdgeTTS;
    OUTPUT_FORMAT = mod.OUTPUT_FORMAT;
  } catch {
    console.error('\n[AVISO] Para gerar os MP3 com voz neural gratuita, instale primeiro:');
    console.error('  npm install -D msedge-tts');
    console.error('\nDepois execute novamente: npm run gerar-audios\n');
    process.exit(1);
  }

  const raw = await fs.readFile(jsonPath, 'utf-8');
  const bank = JSON.parse(raw);
  const perguntas = bank.perguntas || [];

  await fs.mkdir(audiosDir, { recursive: true });

  const tts = new MsEdgeTTS();
  await tts.setMetadata('pt-BR-AntonioNeural', OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

  console.log(`Gerando áudios em PT-BR para ${perguntas.length} cartas...`);
  let created = 0;
  let skipped = 0;

  for (const item of perguntas) {
    const fileName = item.audio
      ? path.basename(item.audio)
      : `pergunta_${String(item.id).padStart(3, '0')}.mp3`;
    const outPath = path.join(audiosDir, fileName);

    try {
      await fs.access(outPath);
      skipped++;
      continue;
    } catch {
      // Arquivo ainda não existe, vamos gerar
    }

    const spokenText = String(item.pergunta).replace(/\s*->\s*/g, ', depois ');
    const { audioStream } = tts.toStream(spokenText);
    const chunks = [];
    for await (const chunk of audioStream) {
      chunks.push(chunk);
    }
    await fs.writeFile(outPath, Buffer.concat(chunks));
    created++;
    console.log(`  [OK] ${fileName}`);
  }

  console.log(`\nConcluído! ${created} gerados, ${skipped} já existiam em public/audios/.`);
}

main().catch((err) => {
  console.error('Erro ao gerar áudios:', err);
  process.exit(1);
});
