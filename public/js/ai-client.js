(function attachAIClientModule(rootFactory) {
  'use strict';

  const globalScope =
    typeof window !== 'undefined'
      ? window
      : typeof globalThis !== 'undefined'
        ? globalThis
        : this;

  const exported = rootFactory(globalScope);

  if (typeof module === 'object' && module && module.exports) {
    module.exports = exported;
  }
  if (globalScope && typeof globalScope === 'object') {
    globalScope.PacuItiak = globalScope.PacuItiak || {};
    globalScope.PacuItiak.AIClient = exported;
  }
})(function createAIClientNamespace(globalScope) {
  'use strict';

  const DEFAULT_TIMEOUT_MS = 8500;
  const LEADERBOARD_CACHE_KEY = 'pacu_itiak_leaderboard_cache_v1';

  const FALLBACK_RACIK = Object.freeze({
    ok: true,
    source: 'local-ai',
    model: 'client-offline-fallback',
    fallback: true,
    duckName: 'Si Kumbang Harau',
    title: 'Sang Penembus Angin Lembah',
    appearance: {
      primaryColor: '#1f2937',
      accentColor: '#eab308',
      accessory: 'Syal Marawa Tiga Warna',
    },
    stats: {
      launchPower: 7,
      wingAgility: 6,
      stamina: 6,
      windResist: 6,
    },
    turboSkill: {
      name: 'Kilek Lado Payakumbuh',
      effect: 'speed',
      description: 'Melejitkan kecepatan terbang seketika di atas pematang sawah.',
    },
    weather: {
      condition: 'cerah',
      label: 'Cerah Pagi Lembah Harau',
      windStrength: 3,
      description: 'Langit biru jernih dengan angin tipis yang ramah untuk sprint lurus.',
    },
    coachQuote: 'Onde mande! Racikan ko sabana padu, siap tabang tinggi di Payakumbuh!',
    rival: {
      name: 'Si Putiang Beliung',
      title: 'Juara Bertahan Balai Panjang',
      strategy: 'Melesat agresif di awal lalu menjaga ketinggian stabil melewati layangan.',
      taunt: 'Lai talok malawan itiak juara Payakumbuh, sanak?',
      stats: { launchPower: 7, wingAgility: 6, stamina: 6, windResist: 6 },
      turboEffect: 'speed',
    },
    meta: { maxFlaps: 8, statTotal: 25, latencyMs: 0 },
  });

  function clampStat(val, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(1, Math.min(10, Math.round(n)));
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

  const HARD_TROLL_WORDS = new Set(['ngasal', 'ngawur', 'asalan', 'sembarang', 'gajelas', 'troll', 'prank']);

  const NON_FOOD_WORDS = new Set([
    'batu', 'kerikil', 'pasir', 'tanah', 'lumpur', 'semen', 'beton', 'bata', 'aspal', 'besi', 'baja', 'timah',
    'tembaga', 'aluminium', 'seng', 'kaca', 'beling', 'paku', 'baut', 'mur', 'kawat', 'rantai', 'pipa', 'kayu',
    'papan', 'triplek', 'genteng', 'keramik', 'marmer', 'granit', 'stone', 'rock', 'sand', 'cement', 'concrete',
    'brick', 'iron', 'steel', 'metal', 'glass', 'nail', 'screw', 'wire', 'wood', 'dirt', 'mud', 'ranting', 'dahan',
    'lumut', 'jerami', 'sekam',
    'oli', 'bensin', 'solar', 'pertamax', 'pertalite', 'avtur', 'alkohol', 'spirtus', 'racun', 'baygon',
    'deterjen', 'sabun', 'sampo', 'shampoo', 'odol', 'pemutih', 'karbol', 'cat', 'thinner', 'lem', 'tinta',
    'baterai', 'aki', 'merkuri', 'sianida', 'pestisida', 'kaporit', 'parfum', 'lotion', 'formalin', 'boraks',
    'wipol', 'rinso', 'sunlight', 'molto', 'downy', 'bayclin', 'autan', 'bodrex', 'paracetamol', 'obat', 'pil',
    'kapsul', 'suntik', 'betadine', 'balsem', 'bedak', 'lipstik', 'maskara', 'skincare', 'sunscreen', 'deodoran',
    'pepsodent', 'dettol', 'oil', 'gasoline', 'petrol', 'diesel', 'poison', 'bleach', 'soap', 'detergent', 'paint',
    'glue', 'battery', 'kompos', 'pupuk',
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

  function hashClientSeed(text) {
    let h = 2166136261;
    const str = String(text || '');
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function evaluateRecipeQuality(rawRecipe) {
    const clean = typeof rawRecipe === 'string' ? rawRecipe.trim().toLowerCase() : '';
    if (!clean) {
      return { quality: 'nonsense_or_inedible', isHardInvalid: true, isInvalidForLocal: true, reason: 'empty', matchedFood: [], matchedBad: [] };
    }

    let masked = clean;
    for (let i = 0; i < SAFE_COMPOUND_REPLACEMENTS.length; i += 1) {
      masked = masked.replace(SAFE_COMPOUND_REPLACEMENTS[i][0], ` ${SAFE_COMPOUND_REPLACEMENTS[i][1]} `);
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

    for (let i = 0; i < tokens.length; i += 1) {
      const tok = tokens[i];
      if (FOOD_WORDS.has(tok) && !matchedFood.includes(tok)) matchedFood.push(tok);
      if (NON_FOOD_WORDS.has(tok) && !matchedBad.includes(tok)) matchedBad.push(tok);
      if (HARD_TROLL_WORDS.has(tok)) hardTrollTokens.push(tok);
      if (FILLER_WORDS.has(tok)) fillerTokens.push(tok);
      if (isGibberishToken(tok)) gibberishTokens.push(tok);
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

  function resolveFetch(customFetch) {
    if (typeof customFetch === 'function') return customFetch;
    if (globalScope && typeof globalScope.fetch === 'function') {
      return globalScope.fetch.bind(globalScope);
    }
    return null;
  }

  async function requestJson(url, options = {}, { fetchImpl, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    const fn = resolveFetch(fetchImpl);
    if (!fn) throw new Error('Fetch API tidak tersedia');

    const hasAbort = typeof AbortController === 'function';
    const controller = hasAbort ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const res = await fn(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...(options.headers || {}),
        },
        ...(controller ? { signal: controller.signal } : {}),
      });

      const rawText = typeof res.text === 'function' ? await res.text() : JSON.stringify(await res.json());
      let data = null;
      if (rawText && rawText.trim()) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }
      }

      if (!res.ok) {
        const err = new Error((data && data.error) || `HTTP ${res.status}`);
        err.status = res.status;
        err.payload = data;
        throw err;
      }

      if (!data || typeof data !== 'object') {
        throw new Error('Respons server bukan objek JSON valid');
      }
      return data;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function buildOfflineCommentary(rawTelemetry) {
    const telemetry = rawTelemetry && typeof rawTelemetry === 'object' ? rawTelemetry : {};
    const duckName = telemetry.duckName || 'Si Itiak Pacu';
    const eliminated = Boolean(telemetry.eliminated || telemetry.status === 'eliminated');
    const rank = eliminated ? 4 : Math.max(1, Math.min(4, Number(telemetry.rank) || 1));
    const sec = Number(telemetry.timeMs) > 0 ? (Number(telemetry.timeMs) / 1000).toFixed(2) : '0.00';
    const dist = Math.round(Number(telemetry.distance) || 0);
    const stuns = Math.max(0, Number(telemetry.obstaclesHit) || 0);
    const padi = Math.max(0, Number(telemetry.padiCollected) || 0);

    if (eliminated) {
      return {
        ok: true,
        source: 'local-ai',
        model: 'client-offline-fallback',
        fallback: true,
        title: 'Mandarat Darurat di Pematang',
        commentary: `Onde mande! ${duckName} kehabisan stamina lalu mendarat di sawah Payakumbuh pada jarak ${dist}m. Bangkit lagi jo racikan baru, sanak!`,
        tuoItiakTip: 'Ambil Padi Emas dan Updraft agar stamina kepakan tidak sampai habis sebelum finish.',
        mood: 'tereliminasi',
        highlights: [
          `Terhenti di jarak ${dist} meter`,
          stuns > 0 ? `Terkena stun rintangan ${stuns} kali` : 'Stamina habis sebelum garis finish Marawa',
        ],
      };
    }

    if (rank === 1) {
      return {
        ok: true,
        source: 'local-ai',
        model: 'client-offline-fallback',
        fallback: true,
        title: 'Rajo Langik Payakumbuh',
        commentary: `Rancak bana! ${duckName} finis juara #1 dalam ${sec} detik melewati garis Marawa!`,
        tuoItiakTip: 'Pertahankan lemparan di zona emas dan simpan Turbo untuk akselerasi akhir.',
        mood: 'juara',
        highlights: [
          `Finis peringkat #1 dalam ${sec} detik`,
          padi > 0 ? `Mengumpulkan ${padi} Padi Emas` : 'Terbang agresif hingga garis finish',
        ],
      };
    }

    if (rank <= 3) {
      return {
        ok: true,
        source: 'local-ai',
        model: 'client-offline-fallback',
        fallback: true,
        title: 'Pendekar Podium Lembah Harau',
        commentary: `Sabana mantap, sanak! ${duckName} mengamankan podium #${rank} (${sec} detik) di atas sawah Payakumbuh.`,
        tuoItiakTip:
          stuns > 0
            ? 'Hindari orang-orangan sawah & layangan agar tidak kena stun 1 detik.'
            : 'Aktifkan Turbo saat jalur lurus untuk menyalip pemuncak klasemen.',
        mood: 'podium',
        highlights: [`Finis podium #${rank} dalam ${sec} detik`],
      };
    }

    return {
      ok: true,
      source: 'local-ai',
      model: 'client-offline-fallback',
      fallback: true,
      title: 'Pejuang Sawah Balai Panjang',
      commentary: `Semangat pantang suruik! ${duckName} tetap tuntas ke garis finish di posisi #${rank} (${sec} detik).`,
      tuoItiakTip: 'Coba racikan kaya stamina (beras pulut, jagung, madu) agar kapasitas kepakan lebih panjang.',
      mood: 'berjuang',
      highlights: [`Finis peringkat #${rank} dalam ${sec} detik`],
    };
  }

  function normalizeRacikPayload(raw, req = {}) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const fb = FALLBACK_RACIK;
    const rawStats = src.stats && typeof src.stats === 'object' ? src.stats : {};
    const stats = {
      launchPower: clampStat(rawStats.launchPower, fb.stats.launchPower),
      wingAgility: clampStat(rawStats.wingAgility, fb.stats.wingAgility),
      stamina: clampStat(rawStats.stamina, fb.stats.stamina),
      windResist: clampStat(rawStats.windResist, fb.stats.windResist),
    };
    const rawApp = src.appearance && typeof src.appearance === 'object' ? src.appearance : {};
    const rawTurbo = src.turboSkill && typeof src.turboSkill === 'object' ? src.turboSkill : {};
    const rawWeather = src.weather && typeof src.weather === 'object' ? src.weather : {};
    const rawRival = src.rival && typeof src.rival === 'object' ? src.rival : {};
    const rawRivalStats = rawRival.stats && typeof rawRival.stats === 'object' ? rawRival.stats : {};
    const recipeStr = typeof src.recipe === 'string' ? src.recipe : typeof req.recipe === 'string' ? req.recipe : null;
    const rawStatTotal = stats.launchPower + stats.wingAgility + stats.stamina + stats.windResist;
    const clientAssessment = recipeStr !== null ? evaluateRecipeQuality(recipeStr) : null;
    const backendMarkedBad = src.recipeQuality === 'invalid' || rawStatTotal <= 12;
    const clientHardInvalid = Boolean(clientAssessment && clientAssessment.isHardInvalid);
    const clientUnrecognized = Boolean(
      clientAssessment &&
        clientAssessment.quality === 'unrecognized' &&
        (src.recipeQuality !== 'valid' || rawStatTotal <= 16 || (src.source || 'local-ai') === 'local-ai')
    );
    const isInvalidRecipe = backendMarkedBad || clientHardInvalid || clientUnrecognized;

    let finalStats = stats;
    let finalTitle = (typeof src.title === 'string' && src.title.trim()) || fb.title;
    let finalAppearance = {
      primaryColor: rawApp.primaryColor || fb.appearance.primaryColor,
      accentColor: rawApp.accentColor || fb.appearance.accentColor,
      accessory: rawApp.accessory || fb.appearance.accessory,
    };
    let finalTurbo = {
      name: rawTurbo.name || fb.turboSkill.name,
      effect: ['speed', 'shield', 'lift'].includes(String(rawTurbo.effect || '').toLowerCase())
        ? String(rawTurbo.effect).toLowerCase()
        : fb.turboSkill.effect,
      description: rawTurbo.description || fb.turboSkill.description,
    };
    let finalQuote = (typeof src.coachQuote === 'string' && src.coachQuote.trim()) || fb.coachQuote;

    if (isInvalidRecipe && rawStatTotal > 8) {
      const seed = hashClientSeed(recipeStr || 'invalid');
      finalStats = {
        launchPower: 1 + (seed % 2),
        wingAgility: 1 + ((seed >> 2) % 2),
        stamina: 1 + ((seed >> 4) % 2),
        windResist: 1 + ((seed >> 6) % 2),
      };
      if (finalStats.launchPower + finalStats.wingAgility + finalStats.stamina + finalStats.windResist < 5) {
        finalStats.windResist = 2;
      }
      finalTitle = seed % 2 === 0 ? 'Itiak Lemas Salah Pakan' : 'Itiak Mual Racikan Ngasal';
      finalAppearance = { primaryColor: '#52525b', accentColor: '#a1a1aa', accessory: 'Perban Perut Itiak' };
      finalTurbo = {
        name: 'Batuk Pakan Ngasal',
        effect: finalTurbo.effect,
        description: 'Tenaga itik drop parah karena pakan tidak layak makan.',
      };
      const snippet = recipeStr && recipeStr.trim() ? recipeStr.trim().slice(0, 40) : '(kosong)';
      finalQuote =
        clientAssessment && clientAssessment.reason === 'non_food_item'
          ? `Onde mande! "${snippet}" bukan makanan itiak, sanak! Stat langsung anjlok, indak ka mungkin manang malawan rival!`
          : `Aduh sanak! Racikan "${snippet}" ngasal dan indak ado gizi pakan itiak—stat langsung jatuh, pasti kalah jauah!`;
    }

    const finalStatTotal =
      finalStats.launchPower + finalStats.wingAgility + finalStats.stamina + finalStats.windResist;
    const recipeQuality = isInvalidRecipe ? 'invalid' : 'valid';
    const recipeReason =
      typeof src.recipeReason === 'string' && src.recipeReason !== 'ok'
        ? src.recipeReason
        : clientAssessment && clientAssessment.isInvalidForLocal
          ? clientAssessment.reason
          : isInvalidRecipe
            ? 'ai_rejected_recipe'
            : 'ok';
    const recipeWarning = isInvalidRecipe
      ? (typeof src.recipeWarning === 'string' && src.recipeWarning.trim()) ||
        buildRecipeWarningMessage(
          clientAssessment && clientAssessment.isInvalidForLocal ? clientAssessment : { reason: recipeReason },
          recipeStr || ''
        )
      : '';

    const normalizedRivalStats = {
      launchPower: clampStat(rawRivalStats.launchPower, fb.rival.stats.launchPower),
      wingAgility: clampStat(rawRivalStats.wingAgility, fb.rival.stats.wingAgility),
      stamina: clampStat(rawRivalStats.stamina, fb.rival.stats.stamina),
      windResist: clampStat(rawRivalStats.windResist, fb.rival.stats.windResist),
    };
    const rivalSum =
      normalizedRivalStats.launchPower +
      normalizedRivalStats.wingAgility +
      normalizedRivalStats.stamina +
      normalizedRivalStats.windResist;
    const safeRivalStats = isInvalidRecipe && rivalSum < 24 ? { ...fb.rival.stats } : normalizedRivalStats;

    return {
      ok: true,
      source: typeof src.source === 'string' && src.source.trim() ? src.source : 'local-ai',
      model: typeof src.model === 'string' && src.model.trim() ? src.model : 'local-heuristic-v1',
      fallback: Boolean(src.fallback),
      ...(src.fallbackReason ? { fallbackReason: src.fallbackReason } : {}),
      recipe: recipeStr !== null ? recipeStr : 'Dedak padi emas Payakumbuh',
      recipeQuality,
      recipeReason,
      recipeWarning,
      matchedBad: isInvalidRecipe
        ? Array.isArray(src.matchedBad) && src.matchedBad.length > 0
          ? src.matchedBad
          : clientAssessment
            ? clientAssessment.matchedBad
            : []
        : [],
      duckName: (typeof src.duckName === 'string' && src.duckName.trim()) || req.duckName || fb.duckName,
      title: finalTitle,
      appearance: finalAppearance,
      stats: finalStats,
      turboSkill: finalTurbo,
      weather: {
        condition: ['cerah', 'berangin', 'gerimis', 'kabut'].includes(String(rawWeather.condition || '').toLowerCase())
          ? String(rawWeather.condition).toLowerCase()
          : fb.weather.condition,
        label: rawWeather.label || fb.weather.label,
        windStrength: Number.isFinite(Number(rawWeather.windStrength)) ? Number(rawWeather.windStrength) : fb.weather.windStrength,
        description: rawWeather.description || fb.weather.description,
      },
      coachQuote: finalQuote,
      rival: {
        name: rawRival.name || fb.rival.name,
        title: rawRival.title || fb.rival.title,
        strategy: rawRival.strategy || fb.rival.strategy,
        taunt: rawRival.taunt || fb.rival.taunt,
        stats: safeRivalStats,
        turboEffect: ['speed', 'shield', 'lift'].includes(String(rawRival.turboEffect || '').toLowerCase())
          ? String(rawRival.turboEffect).toLowerCase()
          : fb.rival.turboEffect,
      },
      meta: {
        ...(src.meta && typeof src.meta === 'object' ? src.meta : {}),
        maxFlaps: finalStats.stamina + 2,
        statTotal: finalStatTotal,
        recipeQuality,
        recipeReason,
        recipeWarning,
      },
    };
  }

  function normalizeKomentatorPayload(raw, telemetry = {}) {
    const fb = buildOfflineCommentary(telemetry);
    const src = raw && typeof raw === 'object' ? raw : {};
    const validMoods = new Set(['juara', 'podium', 'berjuang', 'tereliminasi']);
    const moodRaw = String(src.mood || '').trim().toLowerCase();
    const highlights = Array.isArray(src.highlights)
      ? src.highlights.filter((h) => typeof h === 'string' && h.trim()).slice(0, 3)
      : [];

    return {
      ok: true,
      source: typeof src.source === 'string' && src.source.trim() ? src.source : fb.source,
      model: typeof src.model === 'string' && src.model.trim() ? src.model : fb.model,
      fallback: Boolean(src.fallback),
      ...(src.fallbackReason ? { fallbackReason: src.fallbackReason } : {}),
      title: (typeof src.title === 'string' && src.title.trim()) || fb.title,
      commentary: (typeof src.commentary === 'string' && src.commentary.trim()) || fb.commentary,
      tuoItiakTip: (typeof src.tuoItiakTip === 'string' && src.tuoItiakTip.trim()) || fb.tuoItiakTip,
      mood: validMoods.has(moodRaw) ? moodRaw : fb.mood,
      highlights: highlights.length > 0 ? highlights : fb.highlights,
      meta: src.meta && typeof src.meta === 'object' ? src.meta : { latencyMs: 0 },
    };
  }

  function normalizeLeaderboardEntries(entries) {
    if (!Array.isArray(entries)) return [];
    return entries
      .filter((item) => item && typeof item === 'object' && item.duckName)
      .map((item) => {
        const timeMs = Number(item.timeMs) > 0 ? Math.round(Number(item.timeMs)) : Math.round((Number(item.timeSeconds) || 0) * 1000);
        return {
          ...item,
          timeMs,
          timeSeconds: Number.isFinite(Number(item.timeSeconds))
            ? Number(item.timeSeconds)
            : Number((timeMs / 1000).toFixed(2)),
        };
      })
      .filter((item) => item.timeMs > 0)
      .sort((a, b) => a.timeMs - b.timeMs)
      .slice(0, 5);
  }

  function createAIClient(options = {}) {
    const baseUrl = String(options.baseUrl || '').replace(/\/+$/, '');
    const reqOpts = { fetchImpl: options.fetchImpl, timeoutMs: options.timeoutMs || DEFAULT_TIMEOUT_MS };
    const storage =
      options.storage ||
      (() => {
        try {
          return globalScope && globalScope.localStorage ? globalScope.localStorage : null;
        } catch {
          return null;
        }
      })();

    function readCachedEntries() {
      if (!storage || typeof storage.getItem !== 'function') return [];
      try {
        const raw = storage.getItem(LEADERBOARD_CACHE_KEY);
        return raw ? normalizeLeaderboardEntries(JSON.parse(raw)) : [];
      } catch {
        return [];
      }
    }

    function writeCachedEntries(entries) {
      if (!storage || typeof storage.setItem !== 'function') return;
      try {
        storage.setItem(LEADERBOARD_CACHE_KEY, JSON.stringify(normalizeLeaderboardEntries(entries)));
      } catch {
        // Ignore storage quota/private mode errors
      }
    }

    const state = {
      lastConfig: null,
      lastRacik: null,
      lastKomentator: null,
      lastLeaderboard: null,
      cachedEntries: readCachedEntries(),
    };

    async function getConfig() {
      try {
        const data = await requestJson(`${baseUrl}/api/config`, { method: 'GET' }, reqOpts);
        state.lastConfig = data;
        return data;
      } catch {
        const fallback = {
          ok: true,
          mode: 'local-ai',
          provider: 'local-ai',
          model: 'client-offline-fallback',
          fallbackReady: true,
        };
        state.lastConfig = fallback;
        return fallback;
      }
    }

    async function racikItiak(req = {}) {
      const payload = req && typeof req === 'object' ? req : {};
      try {
        const data = await requestJson(
          `${baseUrl}/api/racik-itiak`,
          {
            method: 'POST',
            body: JSON.stringify({
              recipe: payload.recipe,
              duckName: payload.duckName,
              playerName: payload.playerName,
            }),
          },
          reqOpts
        );
        const normalized = normalizeRacikPayload(data, payload);
        state.lastRacik = normalized;
        return normalized;
      } catch {
        const fallback = normalizeRacikPayload(
          {
            ...FALLBACK_RACIK,
            fallback: true,
            fallbackReason: 'client_offline',
          },
          payload
        );
        state.lastRacik = fallback;
        return fallback;
      }
    }

    async function getKomentator(telemetry = {}) {
      const safeTelemetry = telemetry && typeof telemetry === 'object' ? telemetry : {};
      try {
        const data = await requestJson(
          `${baseUrl}/api/komentator`,
          {
            method: 'POST',
            body: JSON.stringify(safeTelemetry),
          },
          reqOpts
        );
        const normalized = normalizeKomentatorPayload(data, safeTelemetry);
        state.lastKomentator = normalized;
        return normalized;
      } catch {
        const fallback = {
          ...buildOfflineCommentary(safeTelemetry),
          fallbackReason: 'client_offline',
        };
        state.lastKomentator = fallback;
        return fallback;
      }
    }

    async function getLeaderboard() {
      try {
        const data = await requestJson(`${baseUrl}/api/leaderboard`, { method: 'GET' }, reqOpts);
        const entries = normalizeLeaderboardEntries(data.entries);
        state.cachedEntries = entries;
        writeCachedEntries(entries);
        const normalized = {
          ok: true,
          limit: 5,
          count: entries.length,
          entries,
          fromCache: false,
        };
        state.lastLeaderboard = normalized;
        return normalized;
      } catch {
        const entries = state.cachedEntries.length > 0 ? state.cachedEntries : readCachedEntries();
        const fallback = {
          ok: false,
          limit: 5,
          count: entries.length,
          entries,
          fromCache: entries.length > 0,
        };
        state.lastLeaderboard = fallback;
        return fallback;
      }
    }

    async function submitLeaderboard(entry = {}) {
      const safeEntry = entry && typeof entry === 'object' ? entry : {};
      try {
        const data = await requestJson(
          `${baseUrl}/api/leaderboard`,
          {
            method: 'POST',
            body: JSON.stringify(safeEntry),
          },
          reqOpts
        );
        const entries = normalizeLeaderboardEntries(data.entries);
        state.cachedEntries = entries;
        writeCachedEntries(entries);
        const normalized = {
          ...data,
          ok: true,
          entries,
          count: entries.length,
          fromCache: false,
        };
        state.lastLeaderboard = normalized;
        return normalized;
      } catch (err) {
        const entries =
          state.cachedEntries.length > 0
            ? state.cachedEntries
            : (state.lastLeaderboard && state.lastLeaderboard.entries) || readCachedEntries();
        return {
          ok: false,
          saved: false,
          madeTop5: false,
          position: null,
          error: (err && err.message) || 'Gagal menyimpan papan skor',
          entries,
          count: entries.length,
          fromCache: entries.length > 0,
        };
      }
    }

    return {
      getConfig,
      racikItiak,
      getKomentator,
      getLeaderboard,
      submitLeaderboard,
      getSnapshots: () => ({
        lastConfig: state.lastConfig,
        lastRacik: state.lastRacik,
        lastKomentator: state.lastKomentator,
        lastLeaderboard: state.lastLeaderboard,
      }),
    };
  }

  return {
    createAIClient,
    FALLBACK_RACIK,
    evaluateRecipeQuality,
    buildRecipeWarningMessage,
    buildOfflineCommentary,
    normalizeRacikPayload,
    normalizeKomentatorPayload,
    normalizeLeaderboardEntries,
  };
});
