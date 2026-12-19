'use strict';

const crypto = require('crypto');
const { clampInt, sanitizeText, normalizeStats } = require('./sanitize');

function hashSeed(input) {
  const digest = crypto.createHash('sha256').update(String(input || '')).digest();
  return digest.readUInt32BE(0);
}

function pickFrom(list, seed, offset = 0) {
  return list[(seed + offset) % list.length];
}

function buildLocalRacik({ recipe, duckNameInput, playerName }) {
  const cleanRecipe = sanitizeText(
    recipe,
    240,
    'Dedak padi emas Payakumbuh, jahe merah, dan madu lembah Harau'
  );
  const lower = cleanRecipe.toLowerCase();
  const seed = hashSeed(`${lower}|${duckNameInput || ''}`);

  let launchPower = 5 + (seed % 3);
  let wingAgility = 5 + ((seed >> 3) % 3);
  let stamina = 5 + ((seed >> 6) % 3);
  let windResist = 5 + ((seed >> 9) % 3);
  let turboEffect = pickFrom(['speed', 'shield', 'lift'], seed, 1);

  if (/(lado|cabai|cabe|pedas|jahe|kopi|espresso|merica|sambal|roket|turbo|petir|api|randang|rendang)/.test(lower)) {
    launchPower += 2;
    turboEffect = 'speed';
  }
  if (/(angin|sayap|daun|kelor|serai|mint|es|ringan|kapas|bambu|elang|kupu|awan)/.test(lower)) {
    wingAgility += 2;
    turboEffect = 'lift';
  }
  if (/(padi|beras|pulut|jagung|madu|gula|aren|kelapa|santan|telur|kacang|pisang|ketan)/.test(lower)) {
    stamina += 2;
  }
  if (/(kunyit|temulawak|garam|asam|batu|harau|tebing|besi|baja|tameng|perisai|keripik|sanjai|dedak)/.test(lower)) {
    windResist += 2;
    if (/(besi|baja|tameng|perisai|batu|tebing|keripik|kelapa)/.test(lower)) {
      turboEffect = 'shield';
    }
  }

  const stats = normalizeStats({ launchPower, wingAgility, stamina, windResist }, undefined, { minTotal: 24, maxTotal: 27 });

  const duckPrefixes = [
    'Si Kumbang Harau',
    'Si Lado Kilat',
    'Si Marawa Terbang',
    'Si Pucuak Angin',
    'Si Balang Ngalau',
    'Si Sati Payakumbuh',
    'Si Padi Ameh',
    'Si Gadih Sawah',
  ];
  const duckTitles = [
    'Sang Penembus Angin Lembah',
    'Pendekar Pematang Payakumbuh',
    'Kilat Sawah Balai Panjang',
    'Jawara Langit Ngalau Indah',
    'Sayap Emas Minangkabau',
    'Pecut Badai Pagi Harau',
  ];
  const palettes = [
    { primaryColor: '#1f2937', accentColor: '#eab308', accessory: 'Syal Marawa Tiga Warna' },
    { primaryColor: '#991b1b', accentColor: '#f59e0b', accessory: 'Ikat Kepala Deta Mini' },
    { primaryColor: '#065f46', accentColor: '#fbbf24', accessory: 'Pita Motif Pucuak Rabuang' },
    { primaryColor: '#78350f', accentColor: '#ef4444', accessory: 'Kalung Lonceng Talempong' },
    { primaryColor: '#1e3a8a', accentColor: '#facc15', accessory: 'Kacamata Terbang Pajoki' },
  ];
  const turboCatalog = {
    speed: {
      name: pickFrom(['Lajang Randang Kilat', 'Kilek Lado Payakumbuh', 'Pecut Angin Harau'], seed, 2),
      effect: 'speed',
      description: 'Melejitkan kecepatan terbang seketika bak petir di atas pematang sawah.',
    },
    shield: {
      name: pickFrom(['Tameng Marawa Sati', 'Perisai Tebing Harau', 'Benteng Gonjong'], seed, 3),
      effect: 'shield',
      description: 'Menyelimuti itik dengan perisai adat untuk menepis rintangan tanpa stun.',
    },
    lift: {
      name: pickFrom(['Sayok Elang Singgalang', 'Angin Pucuak Rabuang', 'Luncuran Ngalau'], seed, 4),
      effect: 'lift',
      description: 'Mengangkat itik lebih tinggi sambil menghemat kepakan di arus angin sawah.',
    },
  };
  const weatherCatalog = [
    {
      condition: 'cerah',
      label: 'Cerah Pagi Lembah Harau',
      windStrength: 3,
      description: 'Langit biru jernih dengan angin tipis yang ramah untuk sprint lurus.',
    },
    {
      condition: 'berangin',
      label: 'Angin Kencang Pematang',
      windStrength: 7,
      description: 'Hembusan angin tebing menguji ketahanan sayap dan kendali ketinggian.',
    },
    {
      condition: 'gerimis',
      label: 'Gerimis Tipis Payakumbuh',
      windStrength: 5,
      description: 'Rintik hujan menambah bobot bulu, stamina dan windResist jadi penentu.',
    },
    {
      condition: 'kabut',
      label: 'Kabut Embun Bukit Barisan',
      windStrength: 4,
      description: 'Kabut sejuk pagi hari menyimpan banyak updraft hangat di atas sawah.',
    },
  ];
  const coachQuotes = [
    `Onde mande! Racikan "${cleanRecipe.slice(0, 48)}" ko sabana padu, siap tabang tinggi di Payakumbuh!`,
    `Rancak bana racikan ${playerName ? sanitizeText(playerName, 32, 'sanak') : 'sanak'}! Sayok itiak ko bakal babunyi bak baliang-baliang!`,
    'Jan ragu malempa di garis start, stamina mantap, jago ritme kepakan sampai garis Marawa!',
    'Racikan ko mambuek itiak tambah gagah—ambiak Padi Emas lalu bukak Turbo pas tikungan angin!',
  ];
  const rivalCatalog = [
    {
      name: 'Si Putiang Beliung',
      title: 'Juara Bertahan Balai Panjang',
      strategy: 'Melesat agresif di awal lalu menjaga ketinggian stabil melewati layangan.',
      taunt: 'Lai talok malawan itiak juara Payakumbuh, sanak?',
      turboEffect: 'speed',
      statBias: { launchPower: 7, wingAgility: 7, stamina: 6, windResist: 6 },
    },
    {
      name: 'Si Gagak Ngalau',
      title: 'Penguasa Tebing Harau',
      strategy: 'Hemat kepakan di paruh awal lalu meledakkan Turbo menjelang garis finish.',
      taunt: 'Hati-hati jo angin tebing, jan sampai jatuah ka sawah yo!',
      turboEffect: 'lift',
      statBias: { launchPower: 6, wingAgility: 7, stamina: 7, windResist: 6 },
    },
    {
      name: 'Si Baja Marawa',
      title: 'Benteng Terbang Luak Limopuluah',
      strategy: 'Menerobos jalur rintangan secara nekat dengan perlindungan perisai penuh.',
      taunt: 'Orang-orangan sawah indak ka mampu manahan laju denai!',
      turboEffect: 'shield',
      statBias: { launchPower: 6, wingAgility: 6, stamina: 6, windResist: 8 },
    },
  ];

  const chosenPalette = pickFrom(palettes, seed, 5);
  const chosenWeather = pickFrom(weatherCatalog, seed, 6);
  const chosenRivalBase = pickFrom(rivalCatalog, seed, 7);
  const playerTotal = stats.launchPower + stats.wingAgility + stats.stamina + stats.windResist;
  const rivalStats = normalizeStats(
    {
      launchPower: clampInt(chosenRivalBase.statBias.launchPower + ((seed % 3) - 1), 4, 9, 7),
      wingAgility: clampInt(chosenRivalBase.statBias.wingAgility + (((seed >> 2) % 3) - 1), 4, 9, 7),
      stamina: clampInt(chosenRivalBase.statBias.stamina + (((seed >> 4) % 3) - 1), 4, 9, 6),
      windResist: clampInt(chosenRivalBase.statBias.windResist + (((seed >> 6) % 3) - 1), 4, 9, 6),
    },
    chosenRivalBase.statBias,
    { minTotal: playerTotal, maxTotal: playerTotal }
  );

  return {
    duckName: sanitizeText(duckNameInput, 48, pickFrom(duckPrefixes, seed, 0)),
    title: pickFrom(duckTitles, seed, 3),
    appearance: { ...chosenPalette },
    stats,
    turboSkill: { ...turboCatalog[turboEffect] },
    weather: { ...chosenWeather },
    coachQuote: pickFrom(coachQuotes, seed, 8),
    rival: {
      name: chosenRivalBase.name,
      title: chosenRivalBase.title,
      strategy: chosenRivalBase.strategy,
      taunt: chosenRivalBase.taunt,
      stats: rivalStats,
      turboEffect: chosenRivalBase.turboEffect,
    },
  };
}

function buildLocalKomentator(telemetry) {
  const duckName = telemetry.duckName;
  const rank = telemetry.rank;
  const eliminated = telemetry.status === 'eliminated';
  const timeSec = telemetry.timeMs > 0 ? (telemetry.timeMs / 1000).toFixed(2) : null;
  const highlights = [];

  if (eliminated) {
    highlights.push(`Terhenti di jarak ${Math.round(telemetry.distance)} meter`);
  } else if (timeSec) {
    highlights.push(`Finis peringkat #${rank} dalam ${timeSec} detik`);
  } else {
    highlights.push(`Menyelesaikan balapan di peringkat #${rank}`);
  }

  if (telemetry.obstaclesHit === 0 && !eliminated) {
    highlights.push('Terbang mulus tanpa satu pun tabrakan rintangan');
  } else if (telemetry.obstaclesHit > 0) {
    highlights.push(`Terkena stun rintangan sebanyak ${telemetry.obstaclesHit} kali`);
  }

  if (telemetry.padiCollected > 0) {
    highlights.push(`Berhasil menyambar ${telemetry.padiCollected} Padi Emas penambah stamina`);
  }

  if (eliminated) {
    return {
      title: 'Mandarat Darurat di Pematang',
      commentary: `Onde mande! ${duckName} kehabisan napas lalu mendarat darurat di lumpur sawah Payakumbuh. Indak baa sanak, pajoki sejati bangkit lagi jo racikan baru!`,
      tuoItiakTip:
        'Sisakan kepakan untuk menanjak saat ketinggian turun, lalu kejar Padi Emas atau Updraft agar stamina tidak habis.',
      mood: 'tereliminasi',
      highlights: highlights.slice(0, 3),
    };
  }

  if (rank === 1) {
    return {
      title: 'Rajo Langik Payakumbuh',
      commentary: `Rancak bana! ${duckName} melesat bak kilek melewati garis Marawa${timeSec ? ` dalam ${timeSec} detik` : ''}, membuat ${telemetry.rivalName} cuma bisa melihat kepakan ekornya!`,
      tuoItiakTip:
        'Pertahankan timing lemparan awal dan simpan Turbo untuk bagian akhir lintasan agar rekor Top 5 makin sulit dikejar.',
      mood: 'juara',
      highlights: highlights.slice(0, 3),
    };
  }

  if (rank <= 3) {
    return {
      title: 'Pendekar Podium Lembah Harau',
      commentary: `Sabana mantap, sanak! ${duckName} berhasil mengamankan podium #${rank}${timeSec ? ` dengan catatan ${timeSec} detik` : ''} meski duel sengit melawan ${telemetry.rivalName}.`,
      tuoItiakTip:
        telemetry.obstaclesHit > 0
          ? 'Hindari orang-orangan sawah dan layangan karena stun 1 detik cukup membuat lawan menyalip.'
          : 'Racik bahan penambah launchPower atau aktifkan Turbo tepat saat meluncur lurus untuk merebut juara 1.',
      mood: 'podium',
      highlights: highlights.slice(0, 3),
    };
  }

  return {
    title: 'Pejuang Sawah Balai Panjang',
    commentary: `Semangat pantang suruik! ${duckName} tetap gigih terbang sampai garis finish di posisi #${rank}, walau ${telemetry.rivalName} hari ini sedikit lebih licin di udara.`,
    tuoItiakTip:
      'Coba racikan kaya stamina (beras pulut, jagung, madu) agar kapasitas kepakan lebih banyak sepanjang lintasan.',
    mood: 'berjuang',
    highlights: highlights.slice(0, 3),
  };
}

module.exports = {
  hashSeed,
  pickFrom,
  buildLocalRacik,
  buildLocalKomentator,
};
