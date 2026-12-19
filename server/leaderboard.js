'use strict';

const fs = require('fs');
const path = require('path');
const { LEADERBOARD_PATH, LEADERBOARD_LIMIT } = require('./config');
const { clampInt, sanitizeText } = require('./sanitize');

function normalizeLeaderboardEntry(raw, idx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  let timeMs = Number(raw.timeMs);
  if (!Number.isFinite(timeMs) || timeMs <= 0) {
    const sec = Number(raw.timeSeconds ?? raw.finishTime);
    if (Number.isFinite(sec) && sec > 0) {
      timeMs = sec < 1000 ? Math.round(sec * 1000) : Math.round(sec);
    }
  } else {
    timeMs = Math.round(timeMs);
  }
  if (!Number.isFinite(timeMs) || timeMs < 500 || timeMs > 600000) return null;

  const duckName = sanitizeText(raw.duckName || raw.namaItiak, 48, '');
  if (!duckName) return null;

  return {
    id: sanitizeText(raw.id, 40, `rec-${Date.now()}-${idx}`),
    playerName: sanitizeText(raw.playerName || raw.pajokiName || raw.namaPajoki, 40, 'Pajoki Minang'),
    duckName,
    recipe: sanitizeText(raw.recipe || raw.resep, 120, 'Racikan Tradisional Payakumbuh'),
    turboName: sanitizeText(raw.turboName, 48, 'Turbo Marawa'),
    timeMs,
    timeSeconds: Number((timeMs / 1000).toFixed(2)),
    rank: clampInt(raw.rank, 1, 4, 1),
    source: sanitizeText(raw.source, 20, 'local-ai'),
    createdAt: sanitizeText(raw.createdAt, 40, new Date().toISOString()),
  };
}

function sortLeaderboard(entries) {
  return [...entries]
    .sort((a, b) => {
      if (a.timeMs !== b.timeMs) return a.timeMs - b.timeMs;
      return String(a.createdAt).localeCompare(String(b.createdAt));
    })
    .slice(0, LEADERBOARD_LIMIT);
}

function readLeaderboard(filePath = LEADERBOARD_PATH) {
  try {
    if (!fs.existsSync(filePath)) return [];
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed.entries) ? parsed.entries : [];
    const valid = list.map((item, idx) => normalizeLeaderboardEntry(item, idx)).filter(Boolean);
    return sortLeaderboard(valid);
  } catch {
    return [];
  }
}

function writeLeaderboard(entries, filePath = LEADERBOARD_PATH) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const sorted = sortLeaderboard(entries);
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, `${JSON.stringify(sorted, null, 2)}\n`, 'utf8');
  fs.renameSync(tmpPath, filePath);
  return sorted;
}

module.exports = {
  normalizeLeaderboardEntry,
  sortLeaderboard,
  readLeaderboard,
  writeLeaderboard,
};
