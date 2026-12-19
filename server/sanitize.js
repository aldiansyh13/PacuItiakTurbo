'use strict';

const STAT_KEYS = Object.freeze(['launchPower', 'wingAgility', 'stamina', 'windResist']);
const STAT_MIN = 1;
const STAT_VALID_MIN = 3;
const STAT_MAX = 10;
const STAT_TOTAL_MIN = 23;
const STAT_TOTAL_MAX = 27;
const STAT_BAD_MIN = 1;
const STAT_BAD_MAX = 2;
const STAT_BAD_TOTAL_MIN = 4;
const STAT_BAD_TOTAL_MAX = 8;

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

const SAFE_COMPOUND_REPLACEMENTS = [
  [/\bkayu\s+manis\b/gi, 'cengkeh'],
  [/\bgula\s+batu\b/gi, 'gula'],
  [/\bkacang\s+tanah\b/gi, 'kacang'],
  [/\bubi\s+tanah\b/gi, 'ubi'],
  [/\bminyak\s+(?:goreng|kelapa|zaitun|wijen|sayur)\b/gi, 'kelapa'],
  [/\b(?:asam\s+jawa|asam\s+kandis|asam\s+padeh|padi\s+emas|padi\s+ameh|ikan\s+mas|bunga\s+lawang|bunga\s+pepaya)\b/gi, 'garam'],
  [/\b(?:daun\s+(?:jeruk|salam|pandan|bawang|kelor|singkong|pepaya|katuk|mint|kemangi|seledri))\b/gi, 'kelor'],
  [/\b(?:daging\s+(?:sapi|kambing|ayam|bebek|itik)|telur\s+(?:bebek|itik|ayam))\b/gi, 'daging'],
  [/\b(?:es\s+(?:teh|kelapa|cendol|dawet|cincau|jeruk|kopi)|air\s+(?:kelapa|jahe|madu|gula|garam|beras|tajin))\b/gi, 'madu'],
  [/\bes\s+batu\b/gi, ' '],
];

const NON_FOOD_PHRASES_RE = /\b(?:minyak\s+tanah|minyak\s+kayu\s+putih|minyak\s+telon|minyak\s+angin|minyak\s+wangi|obat\s+nyamuk|pasta\s+gigi|asam\s+sulfat|pupuk\s+kimia|air\s+keras|air\s+accu|air\s+aki|sabun\s+cuci|sabun\s+mandi|tisu\s+basah|korek\s+api|abu\s+rokok|kotoran\s+ayam|tai\s+kucing|daun\s+kering|rumput\s+kering|besi\s+tua|gelas\s+kaca|piring\s+pecah|air\s+sabun|pembersih\s+lantai)\b/i;

const HARD_TROLL_PHRASES_RE = /\b(?:asal[\s-]+asalan|gak\s+jelas|ga\s+jelas|ngasal\s+aja|apa\s+aja|apa\s+saja|gak\s+tau|ga\s+tau|tidak\s+tahu)\b/i;

const HARD_TROLL_WORDS = new Set([
  'ngasal', 'ngawur', 'asalan', 'sembarang', 'gajelas', 'troll', 'prank',
]);

const NON_FOOD_WORDS = new Set([
  // Minerals / construction / metals
  'batu', 'kerikil', 'pasir', 'tanah', 'lumpur', 'semen', 'beton', 'bata', 'aspal', 'besi', 'baja', 'timah',
  'tembaga', 'aluminium', 'seng', 'kaca', 'beling', 'paku', 'baut', 'mur', 'kawat', 'rantai', 'pipa', 'kayu',
  'papan', 'triplek', 'genteng', 'keramik', 'marmer', 'granit', 'stone', 'rock', 'sand', 'cement', 'concrete',
  'brick', 'iron', 'steel', 'metal', 'glass', 'nail', 'screw', 'wire', 'wood', 'dirt', 'mud', 'ranting', 'dahan',
  'lumut', 'jerami', 'sekam',
  // Fuel / chemicals / poison / cleaning / medicine
  'oli', 'bensin', 'solar', 'pertamax', 'pertalite', 'avtur', 'alkohol', 'spirtus', 'racun', 'baygon',
  'deterjen', 'sabun', 'sampo', 'shampoo', 'odol', 'pemutih', 'karbol', 'cat', 'thinner', 'lem', 'tinta',
  'baterai', 'aki', 'merkuri', 'sianida', 'pestisida', 'kaporit', 'parfum', 'lotion', 'formalin', 'boraks',
  'wipol', 'rinso', 'sunlight', 'molto', 'downy', 'bayclin', 'autan', 'bodrex', 'paracetamol', 'obat', 'pil',
  'kapsul', 'suntik', 'betadine', 'balsem', 'bedak', 'lipstik', 'maskara', 'skincare', 'sunscreen', 'deodoran',
  'pepsodent', 'dettol', 'oil', 'gasoline', 'petrol', 'diesel', 'poison', 'bleach', 'soap', 'detergent', 'paint',
  'glue', 'battery', 'kompos', 'pupuk',
  // Plastic / trash / electronics / objects / clothing / vehicles / weapons / body / places
  'plastik', 'kresek', 'botol', 'kaleng', 'sampah', 'limbah', 'kotoran', 'tahi', 'tai', 'pup', 'tinja',
  'kertas', 'kardus', 'koran', 'tisu', 'buku', 'pensil', 'pulpen', 'pena', 'penghapus', 'penggaris', 'spidol',
  'crayon', 'krayon', 'gunting', 'pisau', 'garpu', 'sendok', 'piring', 'gelas', 'mangkok', 'panci', 'wajan',
  'kompor', 'blender', 'mixer', 'hp', 'handphone', 'ponsel', 'smartphone', 'laptop', 'komputer', 'pc', 'mouse',
  'keyboard', 'kabel', 'charger', 'tv', 'kulkas', 'kipas', 'ac', 'lampu', 'kursi', 'meja', 'lemari', 'kasur',
  'bantal', 'guling', 'selimut', 'sepatu', 'sandal', 'sendal', 'baju', 'celana', 'topi', 'jaket', 'kaos', 'kaus',
  'jeans', 'tas', 'dompet', 'uang', 'duit', 'koin', 'kunci', 'ban', 'velg', 'knalpot', 'busi', 'motor', 'mobil',
  'sepeda', 'helm', 'bola', 'boneka', 'mainan', 'lego', 'karet', 'busa', 'sterofoam', 'styrofoam', 'gabus',
  'kapur', 'lilin', 'abu', 'debu', 'asap', 'rokok', 'puntung', 'vape', 'korek', 'lpg', 'elpiji', 'bom', 'granat',
  'peluru', 'senjata', 'pedang', 'tombak', 'tameng', 'perisai', 'palu', 'obeng', 'tang', 'cangkul', 'sapu',
  'pel', 'ember', 'sikat', 'sisir', 'kacamata', 'cincin', 'kalung', 'gelang', 'earphone', 'headset', 'kain',
  'benang', 'jarum', 'kancing', 'selang', 'gayung', 'handuk', 'keset', 'karpet', 'gorden', 'sprei', 'setrika',
  'popok', 'pampers', 'pembalut', 'kasa', 'plester', 'hansaplast', 'pesawat', 'kapal', 'kereta', 'truk', 'bus',
  'roket', 'petasan', 'listrik', 'petir', 'jalan', 'rumah', 'gedung', 'tembok', 'dinding', 'pintu', 'jendela',
  'atap', 'lantai', 'ubin', 'toilet', 'wc', 'kloset', 'selokan', 'got', 'comberan', 'bangkai', 'ingus', 'ludah',
  'keringat', 'darah', 'rambut', 'kuku', 'gigi', 'bulu', 'plastic', 'trash', 'garbage', 'paper', 'shoe', 'shirt',
  'chair', 'table', 'phone', 'car', 'tire', 'rubber', 'poop', 'cigarette', 'smoke', 'weapon', 'sword', 'bomb',
  'hammer', 'knife', 'spoon', 'fork', 'plate', 'cup', 'bottle', 'can',
]);

const FILLER_PHRASES_RE = /\b(?:apa\s+aja|apa\s+saja|gak\s+tau|ga\s+tau|tidak\s+tahu|tidak\s+ada)\b/i;

const FILLER_WORDS = new Set([
  'tes', 'test', 'testing', 'coba', 'asal', 'ngasal', 'ngawur', 'asalan', 'acak', 'sembarang', 'terserah',
  'bebas', 'entah', 'gatau', 'gajelas', 'kosong', 'nothing', 'none', 'random', 'blah', 'blabla', 'lorem',
  'ipsum', 'halo', 'hai', 'hello', 'abc', 'abcd', 'xyz', 'xxx', 'zzz',
]);

const FOOD_WORDS = new Set([
  'padi', 'dedak', 'bekatul', 'beras', 'nasi', 'pulut', 'ketan', 'jagung', 'gandum', 'oat', 'sagu',
  'singkong', 'ubi', 'kentang', 'talas', 'tepung', 'roti', 'mie', 'mi', 'bihun', 'bakso', 'soto', 'sate',
  'rendang', 'randang', 'gulai', 'cubadak', 'kalio', 'dendeng', 'balado', 'sambal', 'lado', 'cabai', 'cabe',
  'rawit', 'paprika', 'merica', 'lada', 'ketumbar', 'kemiri', 'jintan', 'adas', 'pala', 'cengkeh',
  'kapulaga', 'kunyit', 'jahe', 'lengkuas', 'laos', 'kencur', 'temulawak', 'serai', 'sereh', 'pandan',
  'kemangi', 'seledri', 'bawang', 'brambang', 'petai', 'jengkol', 'terasi', 'kecap', 'saus', 'cuka',
  'garam', 'gula', 'aren', 'madu', 'sirup', 'selai', 'cokelat', 'coklat', 'keju', 'susu', 'yogurt',
  'mentega', 'margarin', 'santan', 'kelapa', 'kopra', 'telur', 'talua', 'daging', 'ayam', 'ikan', 'lele',
  'patin', 'gurame', 'tongkol', 'tuna', 'salmon', 'teri', 'bilih', 'lauak', 'sala', 'udang', 'kepiting',
  'cumi', 'kerang', 'keong', 'tutut', 'bekicot', 'cacing', 'jangkrik', 'ulat', 'belalang', 'maggot',
  'pelet', 'pur', 'voor', 'konsentrat', 'tahu', 'tempe', 'oncom', 'kacang', 'kedelai', 'wijen', 'kuaci',
  'almond', 'mete', 'kenari', 'kangkung', 'bayam', 'sawi', 'kol', 'kubis', 'brokoli', 'wortel', 'buncis',
  'timun', 'mentimun', 'tomat', 'terong', 'labu', 'oyong', 'pare', 'tauge', 'toge', 'kecambah', 'rebung',
  'rabuang', 'kelor', 'katuk', 'pepaya', 'pisang', 'mangga', 'jeruk', 'apel', 'anggur', 'semangka',
  'melon', 'nanas', 'alpukat', 'durian', 'rambutan', 'salak', 'duku', 'manggis', 'jambu', 'nangka',
  'sirsak', 'stroberi', 'kurma', 'kismis', 'teh', 'kopi', 'espresso', 'jamu', 'bandrek', 'bajigur',
  'cendol', 'cincau', 'dawet', 'jus', 'sari', 'kaldu', 'kuah', 'sup', 'sop', 'bubur', 'kampiun',
  'lontong', 'ketupat', 'lemang', 'lamang', 'tapai', 'tape', 'pical', 'pangek', 'kerupuk', 'keripik',
  'sanjai', 'karupuak', 'emping', 'biskuit', 'kue', 'bolu', 'donat', 'puding', 'agar', 'jeli', 'jelly',
  'permen', 'ragi', 'vitamin', 'probiotik', 'mineral', 'suplemen', 'herbal', 'mint', 'oregano', 'basil',
  'thyme', 'ginger', 'honey', 'chili', 'pepper', 'rice', 'corn', 'wheat', 'seed', 'grain', 'bran',
  'pellet', 'egg', 'milk', 'meat', 'fish', 'shrimp', 'worm', 'snail', 'herb', 'spice', 'banana',
  'coconut', 'sugar', 'salt', 'garlic', 'onion', 'turmeric', 'coffee', 'tea', 'soup', 'bread', 'noodle',
  'nut', 'bean', 'soy', 'tofu', 'vegetable', 'spinach', 'carrot', 'tomato',
]);

function isGibberishToken(token) {
  if (!token || token.length < 4) return false;
  if (!/[aeiouy]/.test(token)) return true;
  const collapsed = token.replace(/(?:ng|ny|sy|kh|ch|sh|th)/g, 'q');
  return /[bcdfghjklmnpqrstvwxz]{5,}/.test(collapsed);
}

/**
 * Evaluate whether a duck feed recipe is valid edible food/feed/herbs or nonsense/non-food.
 */
function evaluateRecipeQuality(rawRecipe) {
  const clean = typeof rawRecipe === 'string' ? rawRecipe.trim().toLowerCase() : '';
  if (!clean) {
    return { quality: 'nonsense_or_inedible', isHardInvalid: true, isInvalidForLocal: true, reason: 'empty', matchedFood: [], matchedBad: [] };
  }

  let masked = clean;
  for (const [pattern, replacement] of SAFE_COMPOUND_REPLACEMENTS) {
    masked = masked.replace(pattern, ` ${replacement} `);
  }

  const lettersOnly = clean.replace(/[^a-z]/g, '');
  if (!lettersOnly) {
    return { quality: 'nonsense_or_inedible', isHardInvalid: true, isInvalidForLocal: true, reason: 'numeric_or_symbols', matchedFood: [], matchedBad: [] };
  }
  if (lettersOnly.length < 3) {
    return { quality: 'nonsense_or_inedible', isHardInvalid: true, isInvalidForLocal: true, reason: 'too_short', matchedFood: [], matchedBad: [] };
  }

  const tokens = masked.match(/[a-z]+/g) || [];
  const matchedFood = [];
  const matchedBad = [];
  const fillerTokens = [];
  const hardTrollTokens = [];
  const gibberishTokens = [];

  for (const tok of tokens) {
    if (FOOD_WORDS.has(tok) && !matchedFood.includes(tok)) {
      matchedFood.push(tok);
    }
    if (NON_FOOD_WORDS.has(tok) && !matchedBad.includes(tok)) {
      matchedBad.push(tok);
    }
    if (HARD_TROLL_WORDS.has(tok)) {
      hardTrollTokens.push(tok);
    }
    if (FILLER_WORDS.has(tok)) {
      fillerTokens.push(tok);
    }
    if (isGibberishToken(tok)) {
      gibberishTokens.push(tok);
    }
  }

  if (
    /(.)\1{3,}/i.test(clean) ||
    /\b([a-z]{2,3})\1{2,}\b/i.test(clean) ||
    /(wk){2,}|(ha){3,}|(he){3,}|(hi){3,}/i.test(clean)
  ) {
    return { quality: 'nonsense_or_inedible', isHardInvalid: true, isInvalidForLocal: true, reason: 'spam_repetition', matchedFood, matchedBad };
  }

  if (/(asdf|qwer|zxcv|hjkl|jklm|uiop|tyui|fghj|dfgh|vbnm|ghjk|wert|sdfg|xcvb|poiu|lkjh|mnbv)/i.test(clean)) {
    return { quality: 'nonsense_or_inedible', isHardInvalid: true, isInvalidForLocal: true, reason: 'keyboard_smash', matchedFood, matchedBad };
  }

  const badPhraseMatch = masked.match(NON_FOOD_PHRASES_RE);
  if (badPhraseMatch && !matchedBad.includes(badPhraseMatch[0].trim())) {
    matchedBad.push(badPhraseMatch[0].trim());
  }
  if (matchedBad.length > 0) {
    return { quality: 'nonsense_or_inedible', isHardInvalid: true, isInvalidForLocal: true, reason: 'non_food_item', matchedFood, matchedBad };
  }

  if (hardTrollTokens.length > 0 || HARD_TROLL_PHRASES_RE.test(masked)) {
    return { quality: 'nonsense_or_inedible', isHardInvalid: true, isInvalidForLocal: true, reason: 'filler_nonsense', matchedFood, matchedBad };
  }

  if (gibberishTokens.length > 0) {
    return { quality: 'nonsense_or_inedible', isHardInvalid: true, isInvalidForLocal: true, reason: 'gibberish', matchedFood, matchedBad };
  }

  if (matchedFood.length === 0 && (fillerTokens.length > 0 || FILLER_PHRASES_RE.test(masked))) {
    return { quality: 'nonsense_or_inedible', isHardInvalid: true, isInvalidForLocal: true, reason: 'filler_nonsense', matchedFood, matchedBad };
  }

  if (matchedFood.length > 0) {
    return { quality: 'valid_food', isHardInvalid: false, isInvalidForLocal: false, reason: 'ok', matchedFood, matchedBad: [] };
  }

  return { quality: 'unrecognized', isHardInvalid: false, isInvalidForLocal: true, reason: 'no_food_detected', matchedFood: [], matchedBad: [] };
}

/**
 * Build a clear user-facing Indonesian warning message for invalid/nonsense/non-food recipes.
 */
function buildRecipeWarningMessage(assessment, rawRecipe) {
  const info = assessment && typeof assessment === 'object' ? assessment : {};
  const reason = info.reason || 'no_food_detected';
  const badList = Array.isArray(info.matchedBad) && info.matchedBad.length > 0
    ? info.matchedBad.slice(0, 4).join(', ')
    : '';
  const snippet = typeof rawRecipe === 'string' && rawRecipe.trim() ? `"${rawRecipe.trim().slice(0, 42)}"` : '';

  if (reason === 'empty') {
    return 'Resep pakan masih kosong! Masukkan bahan makanan atau pakan itiak asli (contoh: dedak padi, jagung, beras pulut, jahe merah, madu) agar statistik itik tidak anjlok.';
  }
  if (reason === 'non_food_item') {
    return `Peringatan! Racikan mengandung bahan bukan makanan / tidak layak makan (${badList || snippet || 'benda non-pakan'}). Statistik itik jatuh sangat buruk dan tidak akan bisa menang melawan itik lawan!`;
  }
  if (
    reason === 'keyboard_smash' ||
    reason === 'gibberish' ||
    reason === 'spam_repetition' ||
    reason === 'too_short' ||
    reason === 'numeric_or_symbols'
  ) {
    return 'Peringatan! Racikan terdeteksi teks ngasal / acak, bukan resep makanan itik. Statistik itik anjlok drastis dan tidak akan kuat melawan itik lain!';
  }
  if (reason === 'filler_nonsense') {
    return 'Peringatan! Input racikan asal-asalan terdeteksi. Tulis bahan makanan/pakan itik yang nyata (mis. beras, jagung, dedak, jahe, madu, cabai, kangkung)!';
  }
  return 'Peringatan! Sistem tidak menemukan bahan makanan/pakan itik pada racikan tersebut. Statistik itik menjadi sangat buruk—ganti dengan bahan makanan asli agar bisa bersaing!';
}

/**
 * Clamp and balance the 4 core duck physics stats so gameplay stays fair and meaningful.
 * Each stat is bounded to [minStat, maxStat] (default [3, 10]), and total stays within [minTotal, maxTotal]
 * (default [23, 27]) with fair round-robin tie-breaking.
 */
function normalizeStats(rawStats, fallbackStats = { launchPower: 6, wingAgility: 6, stamina: 6, windResist: 6 }, options = {}) {
  const src = rawStats && typeof rawStats === 'object' && !Array.isArray(rawStats) ? rawStats : {};
  const fb = fallbackStats && typeof fallbackStats === 'object' ? fallbackStats : {};
  const minStat = clampInt(options && options.minStat, STAT_MIN, STAT_MAX, STAT_VALID_MIN);
  const maxStat = clampInt(options && options.maxStat, minStat, STAT_MAX, STAT_MAX);
  const minTotal = clampInt(options && options.minTotal, minStat * 4, maxStat * 4, STAT_TOTAL_MIN);
  const maxTotal = clampInt(options && options.maxTotal, minTotal, maxStat * 4, STAT_TOTAL_MAX);
  const stats = {
    launchPower: clampInt(src.launchPower, minStat, maxStat, clampInt(fb.launchPower, minStat, maxStat, 6)),
    wingAgility: clampInt(src.wingAgility, minStat, maxStat, clampInt(fb.wingAgility, minStat, maxStat, 6)),
    stamina: clampInt(src.stamina, minStat, maxStat, clampInt(fb.stamina, minStat, maxStat, 6)),
    windResist: clampInt(src.windResist, minStat, maxStat, clampInt(fb.windResist, minStat, maxStat, 6)),
  };

  let total = STAT_KEYS.reduce((sum, k) => sum + stats[k], 0);
  let cursor = 0;

  let guard = 0;
  while (total > maxTotal && guard < 40) {
    guard += 1;
    let highestKey = null;
    let highestVal = minStat;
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
    let lowestVal = maxStat;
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
  STAT_VALID_MIN,
  STAT_MAX,
  STAT_TOTAL_MIN,
  STAT_TOTAL_MAX,
  STAT_BAD_MIN,
  STAT_BAD_MAX,
  STAT_BAD_TOTAL_MIN,
  STAT_BAD_TOTAL_MAX,
  VALID_TURBO_EFFECTS,
  VALID_WEATHER_CONDITIONS,
  clampInt,
  sanitizeText,
  sanitizePromptInput,
  sanitizeHexColor,
  normalizeTurboEffect,
  normalizeWeatherCondition,
  evaluateRecipeQuality,
  buildRecipeWarningMessage,
  normalizeStats,
};
