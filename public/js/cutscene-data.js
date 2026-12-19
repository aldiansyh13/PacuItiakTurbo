(function attachCutsceneDataModule(rootFactory) {
  'use strict';

  const globalScope =
    typeof window !== 'undefined'
      ? window
      : typeof globalThis !== 'undefined'
        ? globalThis
        : this;

  const exported = rootFactory();

  if (typeof module === 'object' && module && module.exports) {
    module.exports = exported;
  }
  if (globalScope && typeof globalScope === 'object') {
    globalScope.PacuItiak = globalScope.PacuItiak || {};
    globalScope.PacuItiak.CutsceneData = exported;
  }
})(function createCutsceneDataNamespace() {
  'use strict';

  /**
   * Audit resmi aset proyek existing yang dipakai ulang oleh Cutscene Budaya
   * (STRICT REUSE: 100% mengacu pada file yang sudah ada di public/images/game & public/audio).
   */
  const EXISTING_ASSETS_AUDIT = Object.freeze({
    sprites: {
      bgHarau: '/images/game/bg-harau.png',
      npc1: '/images/game/npc-1.png',
      npc2: '/images/game/npc-2.png',
      npc3: '/images/game/npc-3.png',
      npc4: '/images/game/npc-4.png',
      npc5: '/images/game/npc-5.png',
      pajoki1: '/images/game/pajoki-1.png',
      pajoki2: '/images/game/pajoki-2.png',
      pajoki3: '/images/game/pajoki-3.png',
      pajoki4: '/images/game/pajoki-4.png',
      itik1: '/images/game/itik-1.png',
      itik2: '/images/game/itik-2.png',
      itik3: '/images/game/itik-3.png',
      itik4: '/images/game/itik-4.png',
      chili: '/images/game/item-chili.png',
      kite: '/images/game/item-kite.png',
      scarecrow: '/images/game/item-scarecrow.png',
    },
    audio: {
      cutscene_panen_sorak: '/audio/shouts/cutscene_panen_sorak.wav',
      cutscene_obrol_panen: '/audio/shouts/cutscene_obrol_panen.wav',
      cutscene_ajak_pacu: '/audio/shouts/cutscene_ajak_pacu.wav',
      komentator_start: '/audio/samples/komentator_start.wav',
      launch_itu_nyo: '/audio/shouts/launch_itu_nyo.wav',
    },
    sfx: [
      'startCutsceneBgm',
      'playHarvestCheer',
      'playPadi',
      'playChili',
      'playGongAccent',
      'playLaunch',
      'playQuack',
      'playCrowdRoar',
    ],
  });

  /**
   * Daftar beat cutscene berbasis data deklaratif (terpisah dari eksekutor timeline).
   * Setiap beat mengatur: speaker, ekspresi bertahap (pre -> active -> post), gesture,
   * reaksi karakter non-pembicara, kamera + easing, focusTarget, contextHighlight, sfx, dan dialog.
   */
  const CUTSCENE_BEATS = Object.freeze([
    {
      id: 'harvest_celebration',
      backdrop: 'sawah',
      speakerId: 'uda_panen',
      focusTarget: { x: 520, y: 540, radius: 220 },
      camera: {
        from: { x: 640, y: 425, zoom: 1.02 },
        to: { x: 590, y: 465, zoom: 1.24 },
        easing: 'easeInOutCubic',
      },
      emotions: {
        pre: 'smile',
        active: 'joy_shout',
        post: 'happy_squint',
      },
      gesture: 'lift_harvest',
      listenerReactions: {
        pak_tuo: 'cheer_echo',
        warga_biru: 'cheer_echo',
        warga_kuning: 'cheer_echo',
        warga_ungu: 'cheer_echo',
      },
      contextHighlight: {
        propId: 'harvest_baskets_front',
        startSec: 1.35,
        durationSec: 2.05,
        camera: { x: 640, y: 510, zoom: 1.44 },
        anchor: { x: 642, y: 610 },
        calloutOffset: { x: 240, y: -235 },
        spotlightRadius: 175,
        iconKey: 'chili',
        badgeIcon: '🌾',
        title: 'HASIL PANEN RAYA',
        value: 'MELIMPAH 100%',
        sublabel: 'Padi emas & hasil bumi Payakumbuh penuh sesak!',
        sfx: 'playPadi',
      },
      audio: {
        id: 'cutscene_panen_sorak',
        kind: 'shouts',
        minDurationSec: 4.5,
        fallbackDurationSec: 4.9,
      },
      sfx: [
        { atSec: 0.1, method: 'playHarvestCheer', args: [] },
      ],
      dialogue: {
        badge: '🌾 PESTA PANEN PAYAKUMBUH',
        speakerLabel: 'Warga Sawah',
        minang: 'Alhamdulillah! Panen padi awak lancar dan rancak bana!',
        indo: 'Alhamdulillah! Panen padi kita lancar dan melimpah sekali!',
      },
    },

    {
      id: 'sawah_talk_farmer',
      backdrop: 'sawah_talk',
      speakerId: 'uda_petani',
      focusTarget: { x: 475, y: 530, radius: 190 },
      camera: {
        from: { x: 560, y: 465, zoom: 1.28 },
        to: { x: 455, y: 485, zoom: 1.56 },
        easing: 'easeInOutCubic',
      },
      emotions: {
        pre: 'curious',
        active: 'excited_talk',
        post: 'proud_smile',
      },
      gesture: 'point_harvest',
      listenerReactions: {
        pak_tuo: 'glance_prop',
        warga_belakang_kiri: 'micro_nod',
        warga_belakang_kanan: 'listen_tilt',
      },
      contextHighlight: {
        propId: 'sacks_cluster_left',
        startSec: 2.45,
        durationSec: 2.45,
        camera: { x: 350, y: 540, zoom: 1.66 },
        anchor: { x: 326, y: 584 },
        spotlightRadius: 155,
        iconKey: 'scarecrow',
        badgeIcon: '📦',
        title: 'KARUANG PANUAH SADONYO',
        value: '24+ KARUNG PADI',
        sublabel: 'Lumbung Rangkiang siap diisi hasil panen tahun ini',
        sfx: 'playPadi',
      },
      audio: {
        id: 'cutscene_obrol_panen',
        kind: 'shouts',
        minDurationSec: 5.5,
        fallbackDurationSec: 6.2,
      },
      sfx: [],
      dialogue: {
        badge: '🌾 UDA PETANI',
        speakerLabel: 'Uda Petani',
        minang: 'Pak Tuo! Panen taun ko melimpah bana, karuang panuah sadonyo!',
        indo: 'Pak Tuo! Panen tahun ini melimpah sekali, karung penuh semuanya!',
      },
    },

    {
      id: 'sawah_talk_paktuo',
      backdrop: 'sawah_talk',
      speakerId: 'pak_tuo',
      focusTarget: { x: 770, y: 525, radius: 195 },
      camera: {
        from: { x: 785, y: 470, zoom: 1.56 },
        to: { x: 625, y: 458, zoom: 1.18 },
        easing: 'easeInOutCubic',
        pullOutAtSec: 2.45,
      },
      emotions: {
        pre: 'nod_warm',
        active: 'proud_announce',
        post: 'happy_squint',
      },
      gesture: 'invite_grand',
      listenerReactions: {
        uda_petani: 'amazed_smile',
        warga_belakang_kiri: 'cheer_echo',
        warga_belakang_kanan: 'cheer_echo',
      },
      contextHighlight: {
        propId: 'rangkiang_festive',
        startSec: 1.55,
        durationSec: 1.65,
        camera: { x: 825, y: 405, zoom: 1.30 },
        anchor: { x: 1085, y: 278 },
        calloutOffset: { x: -305, y: 24 },
        spotlightRadius: 155,
        iconKey: 'itik1',
        badgeIcon: '🦆',
        title: 'ALEK PACU ITIAK!',
        value: 'TRADISI MUSIM PANEN',
        sublabel: 'Pesta rakyat terbang itik kebanggaan Payakumbuh',
        sfx: 'playGongAccent',
      },
      audio: {
        id: 'cutscene_ajak_pacu',
        kind: 'shouts',
        minDurationSec: 4.0,
        fallbackDurationSec: 4.5,
      },
      sfx: [
        { atSec: 2.55, method: 'playCrowdRoar', args: ['cheer'] },
      ],
      dialogue: {
        badge: '👑 PAK TUO ITIAK',
        speakerLabel: 'Pak Tuo',
        minang: 'Yo bana, sanak! Supayo alek panen makin rami, ayo kito adokan PACU ITIAK!',
        indo: 'Benar sekali, sanak! Supaya pesta panen makin meriah, ayo kita adakan PACU ITIAK!',
      },
    },

    {
      id: 'arena_prep',
      backdrop: 'arena',
      speakerId: 'penonton_arena',
      focusTarget: { x: 350, y: 510, radius: 240 },
      camera: {
        from: { x: 775, y: 492, zoom: 1.36 },
        to: { x: 385, y: 492, zoom: 1.24 },
        easing: 'easeInOutCubic',
      },
      emotions: {
        pre: 'excited_talk',
        active: 'joy_shout',
        post: 'happy_squint',
      },
      gesture: 'prepare_duck',
      listenerReactions: {
        pajoki_all: 'nod_ready',
      },
      contextHighlight: {
        propId: 'arena_start_gate',
        startSec: 2.3,
        durationSec: 2.2,
        camera: { x: 455, y: 465, zoom: 1.42 },
        anchor: { x: 255, y: 525 },
        calloutOffset: { x: 335, y: -185 },
        spotlightRadius: 190,
        iconKey: 'pajoki4',
        badgeIcon: '⛰️',
        title: 'GELANGGANG LEMBAH HARAU',
        value: '4 PAJOKI • 1000m',
        sublabel: 'Para pajoki bersiap dengan itiak pacu andalan!',
        sfx: 'playGongAccent',
      },
      audio: {
        id: 'komentator_start',
        kind: 'samples',
        minDurationSec: 5.2,
        fallbackDurationSec: 5.6,
      },
      sfx: [
        { atSec: 0.25, method: 'playCrowdRoar', args: ['cheer'] },
      ],
      dialogue: {
        badge: '🎙️ KOMENTATOR GELANGGANG',
        speakerLabel: 'Komentator',
        minang: 'Salamaik datang sanak sadonyo di Gelanggang Pacu Itiak Lembah Harau, Payokumbuah!',
        indo: 'Selamat datang saudara semua di Gelanggang Pacu Itiak Lembah Harau, Payakumbuh!',
      },
    },

    {
      id: 'opening_throw',
      backdrop: 'arena_throw',
      speakerId: 'pajoki_all',
      focusTarget: { x: 360, y: 500, radius: 220 },
      camera: {
        from: { x: 350, y: 508, zoom: 1.42 },
        to: { x: 640, y: 395, zoom: 1.12 },
        easing: 'easeOutCubic',
      },
      emotions: {
        pre: 'focus_ready',
        active: 'joy_shout',
        post: 'happy_squint',
      },
      gesture: 'throw_release',
      listenerReactions: {
        crowd_all: 'cheer_echo',
      },
      contextHighlight: {
        propId: 'ducks_in_flight',
        startSec: 1.05,
        durationSec: 1.55,
        camera: { x: 620, y: 390, zoom: 1.18 },
        anchor: { x: 560, y: 375 },
        spotlightRadius: 210,
        iconKey: 'itik2',
        badgeIcon: '🪽',
        title: 'ITIAK MELUNCUR!',
        value: 'SIAP BERPACU!',
        sublabel: 'Giliran kamu memimpin di arena Payakumbuh!',
        sfx: 'playChili',
      },
      audio: {
        id: 'launch_itu_nyo',
        kind: 'shouts',
        minDurationSec: 3.0,
        fallbackDurationSec: 3.2,
      },
      sfx: [
        { atSec: 0.96, method: 'playLaunch', args: [true] },
        { atSec: 0.98, method: 'playQuack', args: [] },
      ],
      dialogue: {
        badge: '🦆 LEMPARAN PEMBUKA!',
        speakerLabel: 'Penonton Gelanggang',
        minang: 'Nah itu nyo! Tabang tinggi!',
        indo: 'Nah itu dia! Terbang tinggi menuju garis Marawa!',
      },
    },
  ]);

  return {
    EXISTING_ASSETS_AUDIT,
    CUTSCENE_BEATS,
  };
});
