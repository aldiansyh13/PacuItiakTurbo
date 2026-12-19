(function (root) {
  'use strict';

  /**
   * Katalog resmi audio bahasa Minangkabau — PACU ITIAK TURBO
   *
   * Kategori situasional (ketat sesuai kondisi balapan):
   * - launch_countdown : Aba-aba 1-2-3-Lapeh (start_lapeh)
   * - launch_perfect   : Lemparan zona emas
   * - launch_normal    : Lemparan biasa
   * - chili_eat        : KHUSUS saat makan cabai/lado (pacah_samba_lado) — TIDAK dipakai acak di luar makan lado!
   * - padi_eat         : Saat ambil padi emas (tambuah_ciek)
   * - updraft          : Saat masuk pusaran angin (ikuik_angin)
   * - turbo            : Saat menyalakan Jurus Turbo (babayo_itiak_den, ondeh_pasawat, indak_ado_lawan)
   * - overtake         : Saat menyalip rival biasa (leyak_itiak_ang, sagiko_se_nyo, tingga_balakang, ma_itiak_ang)
   * - tasangkuik       : Saat nabrak orang-orangan sawah / layangan (ondeh_tasangkuik, bajak_sawah)
   * - fall_ground      : Saat itiak jatuh / menyentuh tanah sawah (launch_agiah_naiak, itiak_lado_mudo)
   * - near_miss        : Saat nyaris menabrak rintangan (tipih_bana)
   * - final_stretch    : 200m terakhir menuju garis mati (sangenek_lai)
   * - finish_win       : Melewati garis finis posisi 1 (manang_juara)
   * - finish_lose      : Melewati garis finis posisi 2-4 (kalah_kuali)
   * - cheer            : Sorakan penyemangat heboh sepanjang lomba (taruih, capek, mantab, kancang_bana)
   * - cutscene         : Suara dialog cutscene panen (terpisah dari balapan)
   */

  const CROWD_SHOUTS = [
    // === 6 TERIAKAN IKONIK WAJIB ===
    {
      id: 'taruih',
      category: 'cheer',
      featured: true,
      displayText: 'Taruih! Taruih! Jan kandua!',
      ttsTextGemini: '<shout> TARUIH! TARUIH! JAN KANDUA!',
      ttsTextBrowser: 'Taruih! Taruih! Jan kandua!',
      meaning: 'Terus! Terus! Jangan kendur!',
      voice: 'Fenrir',
      style: 'shouting loudly, rapidly, and passionately like an excited Minangkabau outdoor race crowd, crisp clear consonants'
    },
    {
      id: 'capek',
      category: 'cheer',
      featured: true,
      displayText: 'Capek! Capek! Capek lah!',
      ttsTextGemini: '<shout> CAPEK! CAPEK! CAPEK LAH!',
      ttsTextBrowser: 'Capék! Capék! Capék lah!',
      meaning: 'Cepat! Cepat! Cepatlah!',
      voice: 'Puck',
      style: 'shouting loudly and urgently with explosive high-energy race excitement in Minangkabau, fast punchy delivery'
    },
    {
      id: 'mantab',
      category: 'cheer',
      featured: true,
      displayText: 'Mantap! Rancak bana!',
      ttsTextGemini: '<shout> MANTAP! RANCAK BANA!',
      ttsTextBrowser: 'Mantap! Rancak bana!',
      meaning: 'Mantap! Keren banget!',
      voice: 'Orus',
      style: 'shouting loudly, proudly, and clearly with hyped outdoor sports celebration energy in Minangkabau, crisp articulation of every word'
    },
    {
      id: 'babayo_itiak_den',
      category: 'turbo',
      featured: true,
      displayText: 'Babayo itiak den, dang!',
      ttsTextGemini: '<shout> BABAYO ITIAK DEN, DANG!',
      ttsTextBrowser: 'Babayo itiak dén, dang!',
      meaning: 'Bahaya/ngeri kali itik gue nih, bang!',
      voice: 'Fenrir',
      style: 'shouting loudly, fast, and explosively with fierce booming pride and intense Minangkabau race hype, zero hesitation'
    },
    {
      id: 'leyak_itiak_ang',
      category: 'overtake',
      featured: true,
      displayText: 'Leyak itiak ang mah!',
      ttsTextGemini: '<shout> LEYAK ITIAK ANG MAH!!',
      ttsTextBrowser: 'Léyak itiak ang mah!',
      meaning: 'Lemah/cupu itik lu tuh! (Semangat & tengil khas Minang)',
      voice: 'Puck',
      style: 'shouting very loudly, super energetic, cocky, cheeky, and mocking with hyped Minangkabau West Sumatran swagger, bold taunting tone like a fired-up supporter roasting a rival at a wild duck race, fast punchy delivery with zero quiet giggling'
    },
    {
      id: 'sagiko_se_nyo',
      category: 'overtake',
      featured: true,
      displayText: 'Sagiko se nyo?!',
      ttsTextGemini: '<shout> SAGIKO SE NYO?!',
      ttsTextBrowser: 'Sagiko sé nyo?!',
      meaning: 'Segini doang nih kemampuannya?!',
      voice: 'Orus',
      style: 'shouting loudly and boldly with hyped competitive sports banter and sharp rising questioning tone in Minangkabau'
    },

    // === FASE START & LEMPARAN AWAL ===
    {
      id: 'start_lapeh',
      category: 'launch_countdown',
      displayText: 'Ciek... duo... tigo... LAPEH!',
      ttsTextGemini: 'CIEK! <short pause> DUO! <short pause> TIGO! <shout> LAPEH!',
      ttsTextBrowser: 'Ciék, duo, tigo, lapéh!',
      meaning: 'Satu... dua... tiga... LEPAS! (Aba-aba start 1-2-3)',
      voice: 'Charon',
      style: 'booming outdoor race starter counting loudly and sharply then shouting release with maximum energy in Minangkabau'
    },
    {
      id: 'launch_itu_nyo',
      category: 'launch_perfect',
      displayText: 'Nah itu nyo! Tabang tinggi!',
      ttsTextGemini: '<shout> NAH ITU NYO! TABANG TINGGI!',
      ttsTextBrowser: 'Nah itu nyo! Tabang tinggi!',
      meaning: 'Nah itu dia! Terbang tinggi!',
      voice: 'Sadachbia',
      style: 'shouting loudly and joyfully with huge outdoor race stadium excitement in Minangkabau, grounded energetic tone'
    },
    {
      id: 'launch_rancak_lemparan',
      category: 'launch_perfect',
      displayText: 'Rancak bana, tabang luruih, dang!',
      ttsTextGemini: '<shout> RANCAK BANA! TABANG LURUIH, DANG!',
      ttsTextBrowser: 'Rancak bana! Tabang luruih, dang!',
      meaning: 'Bagus banget! Terbang lurus, bang!',
      voice: 'Fenrir',
      style: 'shouting loudly and admiringly with booming outdoor excitement in Minangkabau, clear crisp consonants'
    },
    {
      id: 'launch_agiah_naiak',
      category: 'fall_ground',
      displayText: 'Agiah naiak! Jan turun ka sawah!',
      ttsTextGemini: '<shout> AGIAH NAIAK! JAN TURUN KA SAWAH!',
      ttsTextBrowser: 'Agiah naiak! Jan turun ka sawah!',
      meaning: 'Kasih naik! Jangan turun ke sawah! (Saat itik jatuh/rendah atau lemparan kurang tinggi)',
      voice: 'Algenib',
      style: 'shouting loudly and urgently from the edge of a rice field with intense cheering energy in Minangkabau'
    },

    // === PICKUP KHUSUS (LADO, PADI, ANGIN) & SORAKAN SEMANGAT ===
    {
      id: 'pacah_samba_lado',
      category: 'chili_eat',
      displayText: 'Pacah! Makan tu samba lado!',
      ttsTextGemini: '<shout> PACAH! MAKAN TU SAMBA LADO!',
      ttsTextBrowser: 'Pacah! Makan tu samba lado!',
      meaning: 'Pecah/heboh! Makan tuh sambal lado! (KHUSUS saat makan cabai/lado)',
      voice: 'Orus',
      style: 'shouting fiercely and boisterously with fiery high-energy race excitement in Minangkabau'
    },
    {
      id: 'tambuah_ciek',
      category: 'padi_eat',
      displayText: 'Tambuah ciek! Gas taruih!',
      ttsTextGemini: '<shout> TAMBUAH CIEK! GAS TARUIH!',
      ttsTextBrowser: 'Tambuah ciék! Gas taruih!',
      meaning: 'Tambah satu lagi! Gas terus! (Saat ambil padi emas)',
      voice: 'Kore',
      style: 'shouting loudly, punchy, and enthusiastically like an excited Minangkabau spectator cheering hard'
    },
    {
      id: 'ikuik_angin',
      category: 'updraft',
      displayText: 'Ikuik angin! Mambubuang tinggi!',
      ttsTextGemini: '<shout> IKUIK ANGIN! MAMBUBUANG TINGGI!',
      ttsTextBrowser: 'Ikuik angin! Mambubuang tinggi!',
      meaning: 'Ikuti angin! Membubung tinggi! (Saat masuk pusaran angin)',
      voice: 'Sulafat',
      style: 'shouting loudly and excitedly with amazed high outdoor crowd energy in Minangkabau'
    },
    {
      id: 'kancang_bana',
      category: 'cheer',
      displayText: 'Hoi! Hoi! Kancang bana!',
      ttsTextGemini: '<shout> HOI! HOI! KANCANG BANA!',
      ttsTextBrowser: 'Hoi! Hoi! Kancang bana!',
      meaning: 'Woi! Woi! Kencang banget!',
      voice: 'Charon',
      style: 'loud booming outdoor sideline cheering with maximum sports race excitement in Minangkabau'
    },

    // === SAAT TURBO AKTIF ===
    {
      id: 'ondeh_pasawat',
      category: 'turbo',
      displayText: 'Ondeh mandeh! Mode pasawat tabangnyo!',
      ttsTextGemini: '<shout> ONDEH MANDEH! MODE PASAWAT TABANGNYO!',
      ttsTextBrowser: 'Ondéh mandéh! Modé pasawat tabangnyo!',
      meaning: 'Ya ampun! Kayak pesawat terbangnya!',
      voice: 'Sadachbia',
      style: 'shouting loudly in total amazement with explosive fast outdoor sports excitement in Minangkabau'
    },
    {
      id: 'indak_ado_lawan',
      category: 'turbo',
      displayText: 'Indak ado lawan doh!',
      ttsTextGemini: '<shout> INDAK ADO LAWAN DOH!',
      ttsTextBrowser: 'Indak ado lawan doh!',
      meaning: 'Nggak ada lawan nih!',
      voice: 'Algenib',
      style: 'shouting triumphantly and loudly with booming victorious Minangkabau crowd swagger'
    },

    // === SAAT MENYALIP LAWAN ===
    {
      id: 'tingga_balakang',
      category: 'overtake',
      displayText: 'Tingga di balakang ang lai!',
      ttsTextGemini: '<shout> TINGGA DI BALAKANG ANG LAI!',
      ttsTextBrowser: 'Tingga di balakang ang lai!',
      meaning: 'Tinggal di belakang aja lu lagi!',
      voice: 'Sadachbia',
      style: 'shouting loudly and victoriously with energetic fast competitive banter in Minangkabau'
    },
    {
      id: 'ma_itiak_ang',
      category: 'overtake',
      displayText: 'Ma itiak ang tadi? Kok ilang?!',
      ttsTextGemini: '<shout> MA ITIAK ANG TADI? KOK ILANG?!',
      ttsTextBrowser: 'Ma itiak ang tadi? Kok ilang?!',
      meaning: 'Mana itik lu tadi? Kok hilang?!',
      voice: 'Kore',
      style: 'shouting loudly and excitedly with bold hyped crowd teasing energy in Minangkabau'
    },

    // === SAAT TASANGKUIK (NABRAK), JATUH KE SAWAH, & NEAR-MISS ===
    {
      id: 'ondeh_tasangkuik',
      category: 'tasangkuik',
      displayText: 'Ondeh! Tasangkuik pulo!',
      ttsTextGemini: '<shout> ONDEH! TASANGKUIK PULO!',
      ttsTextBrowser: 'Ondéh! Tasangkuik pulo!',
      meaning: 'Aduh! Tersangkut pula! (Saat nabrak layangan / orang-orangan sawah)',
      voice: 'Sulafat',
      style: 'shouting loudly in sudden shocked outdoor crowd reaction in Minangkabau, crisp and fast'
    },
    {
      id: 'bajak_sawah',
      category: 'tasangkuik',
      displayText: 'Oi! Ka pacu apo ka mambajak sawah?!',
      ttsTextGemini: '<shout> OI! KA PACU APO KA MAMBAJAK SAWAH?!',
      ttsTextBrowser: 'Oi! Ka pacu apo ka mambajak sawah?!',
      meaning: 'Woi! Mau balap apa mau membajak sawah?! (Saat nabrak rintangan sawah)',
      voice: 'Algenib',
      style: 'shouting loudly and passionately with lively humorous outdoor farmer crowd energy in Minangkabau'
    },
    {
      id: 'itiak_lado_mudo',
      category: 'fall_ground',
      displayText: 'Capek naiak! Kalah jadi itiak lado mudo ang beko!',
      ttsTextGemini: '<shout> CAPEK NAIAK! KALAH JADI ITIAK LADO MUDO ANG BEKO!',
      ttsTextBrowser: 'Capék naiak! Kalah jadi itiak lado mudo ang béko!',
      meaning: 'Cepat naik! Kalah dimasak jadi itik lado mudo lu nanti! (Saat jatuh ke bawah)',
      voice: 'Fenrir',
      style: 'shouting loudly, rapidly, and dramatically with funny high-energy sideline urgency in Minangkabau'
    },
    {
      id: 'tipih_bana',
      category: 'near_miss',
      displayText: 'Hoi! Tipih bana, dang!',
      ttsTextGemini: '<shout> HOI! TIPIH BANA, DANG!',
      ttsTextBrowser: 'Hoi! Tipih bana, dang!',
      meaning: 'Woi! Tipis banget, bang! (Saat nyaris kena rintangan)',
      voice: 'Puck',
      style: 'shouting loudly in sudden thrilled adrenaline rush after a close dodge in Minangkabau'
    },

    // === 200M TERAKHIR & GARIS MATI / FINIS ===
    {
      id: 'sangenek_lai',
      category: 'final_stretch',
      displayText: 'Sangenek lai! Garis mati di muko!',
      ttsTextGemini: '<shout> SANGENEK LAI! GARIS MATI DI MUKO!',
      ttsTextBrowser: 'Sangénék lai! Garis mati di muko!',
      meaning: 'Sedikit lagi! Garis finis di depan!',
      voice: 'Charon',
      style: 'shouting loudly with intense, breathless final-stretch race climax energy in Minangkabau, clear articulation'
    },
    {
      id: 'manang_juara',
      category: 'finish_win',
      displayText: 'Ondeh! Juara ciek! Bao pulang piala Pikumbuah!',
      ttsTextGemini: '<shout> ONDEH! JUARA CIEK! BAO PULANG PIALA PIKUMBUAH!',
      ttsTextBrowser: 'Ondéh! Juara ciék! Bao pulang piala Pikumbuah!',
      meaning: 'Wah! Juara satu! Bawa pulang piala Payakumbuh!',
      voice: 'Fenrir',
      style: 'shouting ecstatically and loudly in triumphant stadium victory celebration in Minangkabau'
    },
    {
      id: 'kalah_kuali',
      category: 'finish_lose',
      displayText: 'Alahai! Kalah saketek se mah! Ulang baliak!',
      ttsTextGemini: '<shout> ALAHAI! KALAH SAKETEK SE MAH! ULANG BALIAK!',
      ttsTextBrowser: 'Alahai! Kalah sakéték sé mah! Ulang baliak!',
      meaning: 'Aduhai! Kalah tipis doang tuh! Ulang lagi!',
      voice: 'Orus',
      style: 'shouting loudly and energetically with fired-up encouraging rematch spirit in Minangkabau'
    },

    // === VOICE CUTSCENE BUDAYA (TERPISAH DARI BALAPAN) ===
    {
      id: 'cutscene_panen_sorak',
      category: 'cutscene',
      displayText: 'Alhamdulillah! Panen padi awak lancar dan rancak bana!',
      ttsTextGemini: '<shout> ALHAMDULILLAH! PANEN PADI AWAK LANCAR DAN RANCAK BANA!',
      ttsTextBrowser: 'Alhamdulillah! Panen padi awak lancar dan rancak bana!',
      meaning: 'Alhamdulillah! Panen padi kita lancar dan bagus sekali! (Sorak syukur panen)',
      voice: 'Sadachbia',
      style: 'cheering loudly, warmly, and joyfully in celebration of a bountiful harvest in Minangkabau'
    },
    {
      id: 'cutscene_obrol_panen',
      category: 'cutscene',
      displayText: 'Pak Tuo! Panen taun ko melimpah bana, karuang panuah sadonyo!',
      ttsTextGemini: 'Pak Tuo! Panen taun ko melimpah bana, karuang panuah sadonyo!',
      ttsTextBrowser: 'Pak Tuo! Panen taun ko melimpah bana, karuang panuah sadonyo!',
      meaning: 'Pak Tuo! Panen tahun ini melimpah sekali, karung penuh semua! (Dialog Uda Petani)',
      voice: 'Puck',
      style: 'speaking cheerfully, warmly, and excitedly to a village elder in a sunny rice field in Minangkabau'
    },
    {
      id: 'cutscene_ajak_pacu',
      category: 'cutscene',
      displayText: 'Yo bana, sanak! Supayo alek panen makin rami, ayo kito adokan PACU ITIAK!',
      ttsTextGemini: 'Yo bana, sanak! Supayo alek panen makin rami, ayo kito adokan PACU ITIAK!',
      ttsTextBrowser: 'Yo bana, sanak! Supayo alék panen makin rami, ayo kito adokan PACU ITIAK!',
      meaning: 'Benar sekali, sanak! Supaya pesta panen makin meriah, ayo kita adakan Pacu Itiak! (Dialog Pak Tuo)',
      voice: 'Algenib',
      style: 'warm, wise, enthusiastic elder voice announcing a joyful village festival in Minangkabau'
    }
  ];

  // 5 Komentator Gelanggang Ikonik (Dipakai langsung saat balapan & podium!)
  const COMMENTATOR_SAMPLES = [
    {
      id: 'komentator_juara1',
      label: 'Podium Juara 1 (Kemenangan Sempurna)',
      displayText: 'Ondeh mandeh, ndak malawan do ma!',
      text: 'ONDEH MANDEH! NDAK MALAWAN DOH MAH!',
      ttsTextGemini: '<shout> ONDEH MANDEH! NDAK MALAWAN DOH MAH!',
      voice: 'Fenrir',
      style: 'shouting loudly, proudly, and ecstatically like a hyped Minangkabau race commentator celebrating a dominant victory in West Sumatra, bold swagger and fast lively delivery'
    },
    {
      id: 'komentator_podium2',
      label: 'Podium #2 (Kalah Tipis)',
      displayText: 'Aishh, sa angin lai nyo!',
      text: 'AISHH! SA ANGIN LAI NYO!',
      ttsTextGemini: '<shout> AISH! SA ANGIN LAI NYO!',
      voice: 'Puck',
      style: 'shouting dramatically and excitedly with playful Minangkabau frustration over a razor-thin second-place finish, fast energetic expressive delivery'
    },
    {
      id: 'komentator_nabrak',
      label: 'Komentar Lucu (Lambat / Sering Nabrak / Tereliminasi)',
      displayText: 'Ndeh, balambin lo paja ko!',
      text: 'NDEH, BALAMBIN LO PAJA KO!',
      ttsTextGemini: '<shout> NDEH! BALAMBIN LO PAJA KO!',
      voice: 'Algenib',
      style: 'shouting loudly, hilariously, and energetically like a lively Indonesian race announcer from Payakumbuh laughing in disbelief, fast upbeat bouncy rhythm, crisp clear pronunciation of every exact consonant: say "Ndeh" cleanly and say "balambin" strictly ending in a clear "n" sound (ba-lam-bin, never change it to balambiak), lively expressive delivery'
    },
    {
      id: 'komentator_start',
      label: 'Pembukaan Gelanggang Payakumbuh',
      displayText: 'Salamaik datang sanak sadonyo di Gelanggang Pacu Itiak Lembah Harau, Payokumbuah!',
      text: 'Salamaik datang sanak sadonyo di Gelanggang Pacu Itiak Lembah Harau, Payokumbuah!',
      ttsTextGemini: '<shout> SALAMAIK DATANG SANAK SADONYO DI GELANGGANG PACU ITIAK LEMBAH HARAU, PAYOKUMBUAH!',
      voice: 'Charon',
      style: 'booming, joyful, high-energy traditional Minangkabau festival race announcer welcoming a huge crowd loudly over a loudspeaker'
    },
    {
      id: 'komentator_nemesis',
      label: 'Momen Menyalip Rival Nemesis AI',
      displayText: 'BABAYO ITIAK DEN DANG, lambek itiak ang ma!',
      text: 'BABAYO ITIAK DEN DANG! LAMBEK ITIAK ANG MAH!',
      ttsTextGemini: '<shout> BABAYO ITIAK DEN, DANG! LAMBEK ITIAK ANG MAH!',
      voice: 'Fenrir',
      style: 'shouting loudly, cockily, and explosively like a fired-up Minangkabau commentator hyping a huge overtake and mocking the slow rival duck, super energetic and tengil'
    }
  ];

  // Pembersihan simbol telemetri & ejaan wajib (aman untuk Gemini 3.8 Native Minangkabau MAUPUN Browser TTS)
  const SYMBOL_AND_CLEANUP_RULES = [
    [/\bONDAA+I\b/gi, 'Ondeh'],
    [/\bondaai\b/gi, 'ondeh'],
    [/\bmantab\b/gi, 'mantap'],
    [/\bdk\b/gi, 'ndak'],
    [/\bdo\b(?=\s+ma|\s+mah|\s*[!?.,]|$)/gi, 'doh'],
    [/\bma\b(?=\s*[!?.,]|$)/gi, 'mah'],
    [/posisi\s*#\s*1\b/gi, 'posisi pertama'],
    [/posisi\s*#\s*2\b/gi, 'posisi kedua'],
    [/posisi\s*#\s*3\b/gi, 'posisi ketiga'],
    [/posisi\s*#\s*4\b/gi, 'posisi keempat'],
    [/peringkat\s*#\s*1\b/gi, 'peringkat pertama'],
    [/peringkat\s*#\s*2\b/gi, 'peringkat kedua'],
    [/peringkat\s*#\s*3\b/gi, 'peringkat ketiga'],
    [/peringkat\s*#\s*4\b/gi, 'peringkat keempat'],
    [/#\s*(\d+)/g, 'nomor $1'],
    [/(\d+)\s*x\b/gi, '$1 kali'],
    [/(\d+)\.(\d+)/g, '$1,$2'],
    [/(\d+)\s*km\s*\/\s*(?:jam|h)\b/gi, '$1 kilometer per jam'],
    [/(\d+)\s*m\b/gi, '$1 meter']
  ];

  // Aturan aksen "é" KHUSUS Browser Web Speech API (id-ID) agar tidak membaca "e pepet" (/ə/).
  const BROWSER_MINANG_ACCENT_RULES = [
    [/\bondeh\b/gi, 'ondéh'],
    [/\bondeee+h\b/gi, 'ondéééh'],
    [/\bndeh\b/gi, 'ndéh'],
    [/\bndeee+h\b/gi, 'ndéééh'],
    [/\bmandeh\b/gi, 'mandéh'],
    [/\bse\b/gi, 'sé'],
    [/\bden\b/gi, 'dén'],
    [/\bbeko\b/gi, 'béko'],
    [/\bmode\b/gi, 'modé'],
    [/\bkendor\b/gi, 'kéndor'],
    [/\bciek\b/gi, 'ciék'],
    [/\blapeh\b/gi, 'lapéh'],
    [/\bcapek\b/gi, 'capék'],
    [/\bleyak\b/gi, 'léyak'],
    [/\bsangenek\b/gi, 'sangénék'],
    [/\bsaketek\b/gi, 'sakéték'],
    [/\blambek\b/gi, 'lambék'],
    [/\bpanek\b/gi, 'panék'],
    [/\bketek\b/gi, 'kéték'],
    [/\blemparannyo\b/gi, 'lémparannyo']
  ];

  function normalizeMinangForTTS(rawText, mode = 'browser') {
    if (!rawText || typeof rawText !== 'string') return '';
    let out = rawText
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    for (const [pattern, replacement] of SYMBOL_AND_CLEANUP_RULES) {
      out = out.replace(pattern, replacement);
    }
    if (mode === 'browser') {
      for (const [pattern, replacement] of BROWSER_MINANG_ACCENT_RULES) {
        out = out.replace(pattern, replacement);
      }
    }
    return out.replace(/\s+([,!?.])/g, '$1').replace(/\s+/g, ' ').trim();
  }

  function findShoutById(id) {
    return CROWD_SHOUTS.find((s) => s.id === id) || null;
  }

  function findSampleById(id) {
    return COMMENTATOR_SAMPLES.find((s) => s.id === id) || null;
  }

  function getShoutsByCategory(category) {
    return CROWD_SHOUTS.filter((s) => s.category === category);
  }

  const AudioCatalog = {
    CROWD_SHOUTS,
    COMMENTATOR_SAMPLES,
    normalizeMinangForTTS,
    findShoutById,
    findSampleById,
    getShoutsByCategory
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AudioCatalog;
  } else {
    const PacuItiak = (root.PacuItiak = root.PacuItiak || {});
    PacuItiak.AudioCatalog = AudioCatalog;
  }
})(typeof window !== 'undefined' ? window : globalThis);
