'use strict';

const STAT_KEYS = Object.freeze(['launchPower', 'wingAgility', 'stamina', 'windResist']);
const STAT_MIN = 3;
const STAT_MAX = 10;
const STAT_TOTAL_MIN = 23;
const STAT_TOTAL_MAX = 27;

const VALID_TURBO_EFFECTS = new Set(['speed', 'shield', 'lift']);
const VALID_WEATHER_CONDITIONS = new Set(['cerah', 'berangin', 'gerimis', 'kabut']);

function clampInt(value, min, max, fallback) {
  const safeFallback = Number.isFinite(Number(fallback))
    ? Math.max(min, Math.min(max, Math.round(Number(fallback))))
    : min;
  if (value === null || value === undefined || typeof value === 'boolean' || typeof value === 'object') {
    return safeFallback;
  }
  if (typeof value === 'string' && value.trim() === '') {
    return safeFallback;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) return safeFallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function sanitizeText(value, maxLen = 180, fallback = '') {
  if (value === null || value === undefined || typeof value === 'object' || typeof value === 'boolean') {
    return fallback;
  }
  const raw = typeof value === 'string' ? value : Number.isFinite(value) ? String(value) : '';
  if (!raw) return fallback;

  const cleaned = raw
    .normalize('NFC')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF\uFFFD]/g, ' ')
    .replace(/[\u0300-\u036F]{2,}/g, '')
    .replace(/[<>{}`\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return fallback;
  const chars = Array.from(cleaned);
  return chars.length > maxLen ? chars.slice(0, maxLen).join('').trim() : cleaned;
}

function sanitizePromptInput(value, maxLen = 200, fallback = '') {
  return sanitizeText(value, maxLen, fallback).replace(/["']/g, ' ').replace(/\s+/g, ' ').trim() || fallback;
}

function sanitizeHexColor(value, fallback) {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [r, g, b] = trimmed.slice(1).toLowerCase().split('');
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return fallback;
}

function normalizeTurboEffect(effect, fallback = 'speed') {
  const lower = String(effect || '').trim().toLowerCase();
  if (VALID_TURBO_EFFECTS.has(lower)) return lower;
  if (lower.includes('tameng') || lower.includes('perisai') || lower.includes('kebal')) return 'shield';
  if (lower.includes('terbang') || lower.includes('angin') || lower.includes('angkat') || lower.includes('tinggi')) {
    return 'lift';
  }
  return VALID_TURBO_EFFECTS.has(fallback) ? fallback : 'speed';
}

function normalizeWeatherCondition(condition, fallback = 'cerah') {
  const lower = String(condition || '').trim().toLowerCase();
  if (VALID_WEATHER_CONDITIONS.has(lower)) return lower;
  if (lower.includes('angin') || lower.includes('badai') || lower.includes('kencang')) return 'berangin';
  if (lower.includes('hujan') || lower.includes('gerimis')) return 'gerimis';
  if (lower.includes('kabut') || lower.includes('embun') || lower.includes('mendung')) return 'kabut';
  return fallback;
}

/**
 * Clamp and balance the 4 core duck physics stats so gameplay stays fair and meaningful.
 * Each stat is bounded to [3, 10], and total stays within [minTotal, maxTotal] (default [23, 27])
 * with fair round-robin tie-breaking.
 */
function normalizeStats(rawStats, fallbackStats = { launchPower: 6, wingAgility: 6, stamina: 6, windResist: 6 }, options = {}) {
  const src = rawStats && typeof rawStats === 'object' && !Array.isArray(rawStats) ? rawStats : {};
  const fb = fallbackStats && typeof fallbackStats === 'object' ? fallbackStats : {};
  const minTotal = clampInt(options && options.minTotal, STAT_MIN * 4, STAT_MAX * 4, STAT_TOTAL_MIN);
  const maxTotal = clampInt(options && options.maxTotal, minTotal, STAT_MAX * 4, STAT_TOTAL_MAX);
  const stats = {
    launchPower: clampInt(src.launchPower, STAT_MIN, STAT_MAX, clampInt(fb.launchPower, STAT_MIN, STAT_MAX, 6)),
    wingAgility: clampInt(src.wingAgility, STAT_MIN, STAT_MAX, clampInt(fb.wingAgility, STAT_MIN, STAT_MAX, 6)),
    stamina: clampInt(src.stamina, STAT_MIN, STAT_MAX, clampInt(fb.stamina, STAT_MIN, STAT_MAX, 6)),
    windResist: clampInt(src.windResist, STAT_MIN, STAT_MAX, clampInt(fb.windResist, STAT_MIN, STAT_MAX, 6)),
  };

  let total = STAT_KEYS.reduce((sum, k) => sum + stats[k], 0);
  let cursor = 0;

  let guard = 0;
  while (total > maxTotal && guard < 40) {
    guard += 1;
    let highestKey = null;
    let highestVal = STAT_MIN;
    for (let i = 0; i < STAT_KEYS.length; i += 1) {
      const k = STAT_KEYS[(cursor + i) % STAT_KEYS.length];
      if (stats[k] > highestVal) {
        highestVal = stats[k];
        highestKey = k;
      }
    }
    if (!highestKey) break;
    stats[highestKey] -= 1;
    total -= 1;
    cursor = (cursor + 1) % STAT_KEYS.length;
  }

  guard = 0;
  while (total < minTotal && guard < 40) {
    guard += 1;
    let lowestKey = null;
    let lowestVal = STAT_MAX;
    for (let i = 0; i < STAT_KEYS.length; i += 1) {
      const k = STAT_KEYS[(cursor + i) % STAT_KEYS.length];
      if (stats[k] < lowestVal) {
        lowestVal = stats[k];
        lowestKey = k;
      }
    }
    if (!lowestKey) break;
    stats[lowestKey] += 1;
    total += 1;
    cursor = (cursor + 1) % STAT_KEYS.length;
  }

  return stats;
}

module.exports = {
  STAT_KEYS,
  STAT_MIN,
  STAT_MAX,
  STAT_TOTAL_MIN,
  STAT_TOTAL_MAX,
  VALID_TURBO_EFFECTS,
  VALID_WEATHER_CONDITIONS,
  clampInt,
  sanitizeText,
  sanitizePromptInput,
  sanitizeHexColor,
  normalizeTurboEffect,
  normalizeWeatherCondition,
  normalizeStats,
};
