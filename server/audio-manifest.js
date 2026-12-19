'use strict';

const fs = require('fs');
const path = require('path');
const { PUBLIC_DIR } = require('./config');

const AUDIO_EXTS = new Set(['.wav', '.mp3', '.ogg', '.webm', '.m4a']);
const DEFAULT_BGM_CONFIG = Object.freeze({
  startSec: 1.5,
  endSec: 0,
  volume: 1.45,
  duckVolume: 0.88,
  playbackRate: 1.0,
});

function clampNumber(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function scanAudioDir(dirPath, urlPrefix) {
  const result = {};
  if (!fs.existsSync(dirPath)) return result;
  let names;
  try {
    names = fs.readdirSync(dirPath);
  } catch {
    return result;
  }

  for (const name of names) {
    const ext = path.extname(name).toLowerCase();
    if (!AUDIO_EXTS.has(ext)) continue;
    const fullPath = path.join(dirPath, name);
    try {
      const stat = fs.statSync(fullPath);
      if (!stat.isFile() || stat.size <= 0) continue;
      const id = path.basename(name, ext);
      result[id] = {
        id,
        file: name,
        size: stat.size,
        url: `${urlPrefix}/${encodeURIComponent(name)}?v=${Math.floor(stat.mtimeMs)}`,
      };
    } catch {
      // Skip unreadable file
    }
  }
  return result;
}

function readBgmConfig(bgmDir) {
  const cfgPath = path.join(bgmDir, 'config.json');
  if (!fs.existsSync(cfgPath)) return { ...DEFAULT_BGM_CONFIG };
  try {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    return {
      startSec: clampNumber(raw.startSec, 0, 600, DEFAULT_BGM_CONFIG.startSec),
      endSec: clampNumber(raw.endSec, 0, 600, DEFAULT_BGM_CONFIG.endSec),
      volume: clampNumber(raw.volume, 0.05, 2.5, DEFAULT_BGM_CONFIG.volume),
      duckVolume: clampNumber(raw.duckVolume, 0.03, 1.8, DEFAULT_BGM_CONFIG.duckVolume),
      playbackRate: clampNumber(raw.playbackRate, 0.85, 1.25, DEFAULT_BGM_CONFIG.playbackRate),
    };
  } catch {
    return { ...DEFAULT_BGM_CONFIG };
  }
}

function scanBgmTrack(bgmDir) {
  const config = readBgmConfig(bgmDir);
  if (!fs.existsSync(bgmDir)) {
    return { available: false, url: null, file: null, config };
  }
  let names;
  try {
    names = fs.readdirSync(bgmDir).sort();
  } catch {
    return { available: false, url: null, file: null, config };
  }
  for (const name of names) {
    const ext = path.extname(name).toLowerCase();
    if (!AUDIO_EXTS.has(ext)) continue;
    const fullPath = path.join(bgmDir, name);
    try {
      const stat = fs.statSync(fullPath);
      if (!stat.isFile() || stat.size <= 0) continue;
      return {
        available: true,
        file: name,
        size: stat.size,
        url: `/audio/bgm/${encodeURIComponent(name)}?v=${Math.floor(stat.mtimeMs)}`,
        config,
      };
    } catch {
      // Try next file
    }
  }
  return { available: false, url: null, file: null, config };
}

function getAudioManifest(publicDir = PUBLIC_DIR) {
  const audioRoot = path.join(publicDir, 'audio');
  return {
    ok: true,
    ttsMode: 'browser-tts',
    ttsModel: 'web-speech-id',
    shouts: scanAudioDir(path.join(audioRoot, 'shouts'), '/audio/shouts'),
    samples: scanAudioDir(path.join(audioRoot, 'samples'), '/audio/samples'),
    bgm: scanBgmTrack(path.join(audioRoot, 'bgm')),
  };
}

module.exports = {
  AUDIO_EXTS,
  DEFAULT_BGM_CONFIG,
  getAudioManifest,
  readBgmConfig,
};
