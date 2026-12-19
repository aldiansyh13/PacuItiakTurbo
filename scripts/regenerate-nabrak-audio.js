'use strict';

/**
 * Regenerate public/audio/samples/komentator_nabrak.wav ("Ndeh, balambin lo paja ko!")
 * menggunakan Gemini 3.8 Flash TTS (voice: Algenib) agar irama & logat Minangkabau-nya
 * sama heboh, kocak, dan lantangnya dengan klip komentator lainnya.
 *
 * Cara pakai:
 *   1. Pastikan GEMINI_API_KEY terisi di .env (atau $env:GEMINI_API_KEY="...")
 *   2. Jalankan: node scripts/regenerate-nabrak-audio.js
 */

const fs = require('fs');
const path = require('path');
const { loadDotEnv, getConfig, ROOT_DIR } = require('../server/config');
const catalog = require('../public/js/audio-catalog');

async function main() {
  loadDotEnv();
  const cfg = getConfig();
  if (!cfg.geminiApiKey) {
    console.error('ERROR: GEMINI_API_KEY belum terisi di .env atau environment variable.');
    console.error('Isi GEMINI_API_KEY di .env lalu jalankan ulang: node scripts/regenerate-nabrak-audio.js');
    process.exit(1);
  }

  const sample = catalog.findSampleById('komentator_nabrak');
  if (!sample) {
    console.error('ERROR: Sample komentator_nabrak tidak ditemukan di audio-catalog.js');
    process.exit(1);
  }

  const url = 'https://generativelanguage.googleapis.com/v1beta/interactions';
  const payload = {
    model: 'gemini-3.8-flash-tts',
    input: [
      {
        type: 'user_input',
        content: [
          {
            type: 'text',
            text: sample.ttsTextGemini || sample.text,
            annotations: [
              {
                type: 'speech_metadata',
                style: sample.style,
              },
            ],
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [{ voice: sample.voice || 'Algenib' }],
    },
  };

  console.log(`Menghasilkan audio "${sample.displayText}" dengan voice ${sample.voice} (gemini-3.8-flash-tts)...`);
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': cfg.geminiApiKey,
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error(`HTTP ${res.status}: ${errText.slice(0, 400)}`);
    process.exit(1);
  }

  const data = await res.json();
  let b64Audio = data?.output_audio?.data || null;
  if (!b64Audio && Array.isArray(data?.steps)) {
    for (let i = data.steps.length - 1; i >= 0; i -= 1) {
      const step = data.steps[i];
      if (step?.type !== 'model_output' || !Array.isArray(step.content)) continue;
      for (let j = step.content.length - 1; j >= 0; j -= 1) {
        if (step.content[j]?.type === 'audio' && step.content[j]?.data) {
          b64Audio = step.content[j].data;
          break;
        }
      }
      if (b64Audio) break;
    }
  }

  if (!b64Audio) {
    console.error('ERROR: Respons Gemini tidak berisi data audio base64.');
    process.exit(1);
  }

  const outPath = path.join(ROOT_DIR, 'public', 'audio', 'samples', 'komentator_nabrak.wav');
  const buf = Buffer.from(b64Audio, 'base64');
  fs.writeFileSync(outPath, buf);
  console.log(`BERHASIL! Disimpan ke ${outPath} (${buf.length} bytes)`);
}

main().catch((err) => {
  console.error('GAGAL:', err.message || err, err.cause ? `(${err.cause.code || ''} ${err.cause.message || ''})` : '');
  process.exit(1);
});
