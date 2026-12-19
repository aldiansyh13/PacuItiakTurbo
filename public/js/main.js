(function attachMainModule(rootFactory) {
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
    globalScope.PacuItiak.Main = exported;
  }
})(function createMainNamespace(globalScope) {
  'use strict';

  const ENCYCLOPEDIA_STORAGE_KEY = 'pacu_itiak_custom_encyclopedia_v1';
  const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
  const ALLOWED_IMAGE_MIME = /^image\/(svg\+xml|png|jpeg|jpg|webp|gif)$/i;

  const ENCYCLOPEDIA_TOPICS = [
    {
      id: 'pacu-itiak',
      tag: 'Tradisi',
      title: 'Pacu Itiak Payakumbuh',
      image: '/images/encyclopedia/pacu-itiak.jpg',
      description: 'Tradisi balapan itik terbang khas Payakumbuh dan Kabupaten Lima Puluh Kota yang digelar di atas hamparan sawah.',
      fact: 'Dikenal sejak 1928 sebagai hiburan rakyat pasca-panen dan kini menjadi ikon wisata budaya Sumatera Barat.',
    },
    {
      id: 'itiak-dareh',
      tag: 'Satwa',
      title: 'Itiak Dareh (Itik Muda)',
      image: '/images/encyclopedia/itiak-dareh.jpg',
      description: 'Itik betina muda berumur 4–6 bulan yang belum bertelur, ringan, lincah, dan mampu terbang ratusan meter.',
      fact: 'Pajoki melatih itiak dareh mengenali arah lemparan dan suara sorakan agar tetap lurus menuju garis finish.',
    },
    {
      id: 'marawa',
      tag: 'Adat',
      title: 'Bendera Adat Marawa',
      image: '/images/encyclopedia/marawa.jpg',
      description: 'Panji kebesaran Minangkabau tiga warna: Hitam (tahan tapo/keteguhan), Merah (keberanian), dan Kuning (keagungan).',
      fact: 'Tiga warna Marawa juga melambangkan Luhak Nan Tigo: Luhak Tanah Datar, Agam, dan Lima Puluh Kota.',
    },
    {
      id: 'lembah-harau',
      tag: 'Geografi',
      title: 'Tebing Lembah Harau',
      image: '/images/encyclopedia/lembah-harau.jpg',
      description: 'Lembah hijau subur diapit tebing granit menjulang di Lima Puluh Kota yang menjadi latar ikonik arena balapan.',
      fact: 'Dinding tebing curam setinggi 100–200 meter menciptakan arus angin lembah yang menantang penerbangan itik.',
    },
    {
      id: 'rumah-gadang',
      tag: 'Arsitektur',
      title: 'Rumah Gadang Atap Gonjong',
      image: '/images/encyclopedia/rumah-gadang.jpg',
      description: 'Rumah adat Minangkabau beratap melengkung runcing (gonjong) yang melambangkan kearifan dan kebersamaan kaum.',
      fact: 'Bentuk gonjong yang melengkung ke langit kerap dikaitkan dengan tanduk kerbau dan haluan kapal nenek moyang.',
    },
    {
      id: 'pucuak-rabuang',
      tag: 'Ornamen',
      title: 'Motif Pucuak Rabuang',
      image: '/images/encyclopedia/pucuak-rabuang.jpg',
      description: 'Ornamen ukiran pucuk rebung bambu yang melambangkan pertumbuhan, manfaat sepanjang hayat, dan keseimbangan hidup.',
      fact: 'Bambu muda berguna sebagai bahan pangan, saat dewasa menjadi bangunan, dan selalu lentur diterpa angin.',
    },
    {
      id: 'alam-takambang',
      tag: 'Falsafah',
      title: 'Alam Takambang Jadi Guru',
      image: '/images/encyclopedia/alam-takambang.jpg',
      description: 'Falsafah Minangkabau bahwa alam semesta—angin, sawah, dan gerak satwa—adalah sumber ilmu dan kebijaksanaan.',
      fact: 'Dalam Pacu Itiak, pajoki membaca arah angin sawah dan karakter itik sebelum menentukan momen lemparan terbaik.',
    },
  ];

  const VOICE_TURBO_PATTERN = /\b(turbo|turbu|terbo|gas|kencang|kancang|laju|kilat|maju|boost)\b/i;

  function buildMarawaFallbackSvg(title, tag = 'Budaya Minang') {
    const safeTitle = String(title || 'Budaya Minangkabau').replace(/[<>&"]/g, '').slice(0, 40);
    const safeTag = String(tag || 'Budaya Minang').replace(/[<>&"]/g, '').slice(0, 24);
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 400">` +
      `<rect width="640" height="400" fill="#18181b"/>` +
      `<rect x="0" y="0" width="213" height="22" fill="#18181b"/>` +
      `<rect x="213" y="0" width="214" height="22" fill="#dc2626"/>` +
      `<rect x="427" y="0" width="213" height="22" fill="#eab308"/>` +
      `<path d="M0 295 Q160 225 320 278 T640 265 L640 400 L0 400 Z" fill="#065f46" opacity="0.82"/>` +
      `<polygon points="220,235 320,120 420,235" fill="#dc2626" stroke="#eab308" stroke-width="5"/>` +
      `<polygon points="265,235 320,165 375,235" fill="#18181b" stroke="#fde047" stroke-width="3"/>` +
      `<rect x="240" y="52" width="160" height="30" rx="15" fill="#dc2626"/>` +
      `<text x="320" y="72" text-anchor="middle" fill="#fef9c3" font-family="sans-serif" font-size="14" font-weight="bold">${safeTag}</text>` +
      `<text x="320" y="318" text-anchor="middle" fill="#fde047" font-family="sans-serif" font-size="25" font-weight="bold">${safeTitle}</text>` +
      `<text x="320" y="352" text-anchor="middle" fill="#e2e8f0" font-family="sans-serif" font-size="14">Tema Marawa • Budaya Minangkabau</text>` +
      `</svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  function isSafeImageSrc(url) {
    const val = String(url || '').trim();
    if (!val) return false;
    return /^(https?:\/\/|\/|data:image\/(svg\+xml|png|jpeg|jpg|webp|gif);)/i.test(val);
  }

  function getSpeechRecognitionCtor(scope) {
    if (!scope || typeof scope !== 'object') return null;
    return scope.SpeechRecognition || scope.webkitSpeechRecognition || null;
  }

  function createAppController(options = {}) {
    const doc = options.document || (globalScope && globalScope.document);
    const scope = options.globalScope || globalScope;
    const PacuItiak = (scope && scope.PacuItiak) || {};

    if (!doc) {
      return null;
    }

    const $ = (id) => doc.getElementById(id);

    const els = {
      btnBrandHome: $('btn-brand-home'),
      btnTopbarHome: $('btn-topbar-home'),
      aiModeBadge: $('ai-mode-badge'),
      btnOpenEncyclopedia: $('btn-open-encyclopedia'),
      btnOpenLeaderboard: $('btn-open-leaderboard'),
      btnOpenJson: $('btn-open-json'),
      btnMute: $('btn-mute'),
      muteLabel: $('mute-label'),

      screenHome: $('screen-home'),
      homeMainView: $('home-main-view'),
      homeExitConfirm: $('home-exit-confirm'),
      homeExitDone: $('home-exit-done'),
      btnHomeEnter: $('btn-home-enter'),
      btnHomeExit: $('btn-home-exit'),
      btnHomeHowto: $('btn-home-howto'),
      btnHomeLeaderboard: $('btn-home-leaderboard'),
      btnHomeEncyclopedia: $('btn-home-encyclopedia'),
      btnExitConfirm: $('btn-exit-confirm'),
      btnExitCancel: $('btn-exit-cancel'),
      btnExitReenter: $('btn-exit-reenter'),

      screenPrep: $('screen-prep'),
      screenRace: $('screen-race'),
      screenPodium: $('screen-podium'),

      prepForm: $('prep-form'),
      inputPlayerName: $('input-player-name'),
      inputDuckName: $('input-duck-name'),
      inputRecipe: $('input-recipe'),
      btnVoiceRecipe: $('btn-voice-recipe'),
      btnVoiceRecipeLabel: $('voice-recipe-label'),
      voiceRecipeStatus: $('voice-recipe-status'),
      btnRacik: $('btn-racik'),
      prepStatus: $('prep-status'),
      prepRecipeAlert: $('prep-recipe-alert'),
      prepRecipeAlertTitle: $('prep-recipe-alert-title'),
      prepRecipeAlertMsg: $('prep-recipe-alert-msg'),
      appToast: $('app-toast'),
      prepPreviewCard: doc.querySelector('.card-prep-preview'),

      prepDuckSwatch: $('prep-duck-swatch'),
      prepDuckName: $('prep-duck-name'),
      prepSourceBadge: $('prep-source-badge'),
      prepDuckTitle: $('prep-duck-title'),
      prepDuckAccessory: $('prep-duck-accessory'),
      statValLaunch: $('stat-val-launch'),
      statBarLaunch: $('stat-bar-launch'),
      statValAgility: $('stat-val-agility'),
      statBarAgility: $('stat-bar-agility'),
      statValStamina: $('stat-val-stamina'),
      statBarStamina: $('stat-bar-stamina'),
      statMaxFlaps: $('stat-max-flaps'),
      statValWind: $('stat-val-wind'),
      statBarWind: $('stat-bar-wind'),
      physMaxFlaps: $('phys-max-flaps'),
      physBaseSpeed: $('phys-base-speed'),
      physTurboDur: $('phys-turbo-dur'),
      physWindStab: $('phys-wind-stab'),
      prepTurboEffect: $('prep-turbo-effect'),
      prepTurboName: $('prep-turbo-name'),
      prepTurboDesc: $('prep-turbo-desc'),
      prepWeatherLabel: $('prep-weather-label'),
      prepWeatherDesc: $('prep-weather-desc'),
      prepCoachQuote: $('prep-coach-quote'),
      prepRivalName: $('prep-rival-name'),
      prepRivalTitle: $('prep-rival-title'),
      prepRivalTaunt: $('prep-rival-taunt'),
      btnStartRace: $('btn-start-race'),

      raceCanvas: $('race-canvas'),
      crowdShoutPill: $('crowd-shout-pill'),
      hudRank: $('hud-rank'),
      hudDuckName: $('hud-duck-name'),
      hudWeather: $('hud-weather'),
      hudDistance: $('hud-distance'),
      hudTimer: $('hud-timer'),
      hudProgressFill: $('hud-progress-fill'),
      hudPhaseBanner: $('hud-phase-banner'),
      hudFlaps: $('hud-flaps'),
      hudFlapsFill: $('hud-flaps-fill'),
      hudTurboLabel: $('hud-turbo-label'),
      hudTurboCharge: $('hud-turbo-charge'),
      hudTurboFill: $('hud-turbo-fill'),
      hudAltitude: $('hud-altitude'),
      hudSpeed: $('hud-speed'),
      btnVoiceTurbo: $('btn-voice-turbo'),
      voiceTurboStatus: $('voice-turbo-status'),
      btnRaceRestart: $('btn-race-restart'),
      btnRaceBack: $('btn-race-back'),
      btnTouchFlap: $('btn-touch-flap'),
      btnTouchFlapLabel: $('btn-touch-flap-label'),
      btnTouchTurbo: $('btn-touch-turbo'),

      podiumBadge: $('podium-badge'),
      podiumDuckSwatch: $('podium-duck-swatch'),
      podiumTitle: $('podium-title'),
      podiumSubtitle: $('podium-subtitle'),
      podiumRank: $('podium-rank'),
      podiumTime: $('podium-time'),
      podiumDistance: $('podium-distance'),
      podiumFlaps: $('podium-flaps'),
      podiumPadi: $('podium-padi'),
      podiumStuns: $('podium-stuns'),
      podiumAiSource: $('podium-ai-source'),
      podiumCommentary: $('podium-commentary'),
      podiumTip: $('podium-tip'),
      podiumHighlights: $('podium-highlights'),
      podiumStandings: $('podium-standings'),
      podiumLeaderboard: $('podium-leaderboard'),
      podiumRecordBadge: $('podium-record-badge'),
      btnRematch: $('btn-rematch'),
      btnReprep: $('btn-reprep'),
      btnPodiumJson: $('btn-podium-json'),

      modalBackdrop: $('modal-backdrop'),
      modalHowto: $('modal-howto'),
      btnHowtoPlay: $('btn-howto-play'),
      modalJson: $('modal-json'),
      modalLeaderboard: $('modal-leaderboard'),
      modalEncyclopedia: $('modal-encyclopedia'),
      jsonMetaSummary: $('json-meta-summary'),
      jsonCopyStatus: $('json-copy-status'),
      btnCopyJson: $('btn-copy-json'),
      jsonInspectorOutput: $('json-inspector-output'),
      modalLbStatus: $('modal-lb-status'),
      btnRefreshLeaderboard: $('btn-refresh-leaderboard'),
      modalLeaderboardList: $('modal-leaderboard-list'),
      encImage: $('enc-image'),
      encCounter: $('enc-counter'),
      encTopicTag: $('enc-topic-tag'),
      encImageBadge: $('enc-image-badge'),
      encDots: $('enc-dots'),
      encTopicTitle: $('enc-topic-title'),
      encTopicDesc: $('enc-topic-desc'),
      encTopicFact: $('enc-topic-fact'),
      btnEncPrev: $('btn-enc-prev'),
      btnEncNext: $('btn-enc-next'),
      btnEncToggleAdd: $('btn-enc-toggle-add'),
      btnEncDeleteCustom: $('btn-enc-delete-custom'),
      encAddPanel: $('enc-add-panel'),
      encAddForm: $('enc-add-form'),
      encInputTitle: $('enc-input-title'),
      encInputTag: $('enc-input-tag'),
      encInputDesc: $('enc-input-desc'),
      encInputFact: $('enc-input-fact'),
      encDropzone: $('enc-dropzone'),
      encInputFile: $('enc-input-file'),
      encInputUrl: $('enc-input-url'),
      encUploadStatus: $('enc-upload-status'),
      encPreviewWrap: $('enc-preview-wrap'),
      encUploadPreview: $('enc-upload-preview'),
      btnEncSave: $('btn-enc-save'),
      btnEncCancel: $('btn-enc-cancel'),

      cutsceneOverlay: $('cutscene-overlay'),
      cutsceneCanvas: $('cutscene-canvas'),
      cutsceneSpeakerBadge: $('cutscene-speaker-badge'),
      cutsceneStatusIndicator: $('cutscene-status-indicator'),
      cutsceneLineMinang: $('cutscene-line-minang'),
      cutsceneLineIndo: $('cutscene-line-indo'),
      cutsceneDots: $('cutscene-dots'),
      btnFfCutscene: $('btn-ff-cutscene'),
      btnSkipCutscene: $('btn-skip-cutscene'),
    };

    const aiClient =
      options.aiClient ||
      (PacuItiak.AIClient && typeof PacuItiak.AIClient.createAIClient === 'function'
        ? PacuItiak.AIClient.createAIClient()
        : null);

    const audio =
      options.audio ||
      (PacuItiak.Audio && typeof PacuItiak.Audio.createAudioEngine === 'function'
        ? PacuItiak.Audio.createAudioEngine()
        : null);

    if (audio && typeof audio.setVolume === 'function') {
      audio.setVolume(1.0);
    }

    function ensureAudioUnlocked() {
      if (!audio) return;
      if (typeof audio.unlock === 'function') audio.unlock();
      if (typeof audio.setVolume === 'function') audio.setVolume(1.0);
    }

    function playAudioSafe(method, ...args) {
      if (!audio || typeof audio[method] !== 'function') return;
      try {
        audio[method](...args);
      } catch {
        // Ignore audio errors in headless environments
      }
    }

    const state = {
      activeScreen: 'home',
      homeView: 'main',
      activeModal: null,
      activeJsonTab: 'racik',
      encIndex: 0,
      encTopics: [],
      pendingUploadDataUrl: '',
      isRaciking: false,
      currentProfile:
        PacuItiak.AIClient && PacuItiak.AIClient.FALLBACK_RACIK
          ? { ...PacuItiak.AIClient.FALLBACK_RACIK }
          : null,
      engine: null,
      podiumDelayTimer: null,
      toastTimer: null,
      podiumRunId: 0,
      recipeRecognition: null,
      recipeListening: false,
      turboRecognition: null,
      turboListening: false,
      lastTouchFlapTs: 0,
      lastTouchTurboTs: 0,
      lastLaunchTickTs: 0,
      shoutHideTimer: null,
      cutsceneActive: false,
      cutscenePlayer: null,
    };

    function getStorage() {
      if (options.storage) return options.storage;
      try {
        return scope && scope.localStorage ? scope.localStorage : null;
      } catch {
        return null;
      }
    }

    function loadCustomEncyclopedia() {
      const storage = getStorage();
      if (!storage || typeof storage.getItem !== 'function') return [];
      try {
        const raw = storage.getItem(ENCYCLOPEDIA_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed
          .filter((t) => t && typeof t === 'object' && typeof t.title === 'string' && typeof t.description === 'string')
          .map((t) => ({
            id: String(t.id || `custom-${Date.now()}`),
            tag: String(t.tag || 'Budaya Minang').slice(0, 28),
            title: String(t.title).slice(0, 64),
            description: String(t.description).slice(0, 320),
            fact: String(t.fact || '').slice(0, 160),
            image: isSafeImageSrc(t.image) ? t.image : '',
            custom: true,
          }));
      } catch {
        return [];
      }
    }

    function saveCustomEncyclopedia(topics) {
      const storage = getStorage();
      if (!storage || typeof storage.setItem !== 'function') return false;
      try {
        const customOnly = topics.filter((t) => t && t.custom);
        storage.setItem(ENCYCLOPEDIA_STORAGE_KEY, JSON.stringify(customOnly));
        return true;
      } catch {
        return false;
      }
    }

    state.encTopics = [...ENCYCLOPEDIA_TOPICS.map((t) => ({ ...t, custom: false })), ...loadCustomEncyclopedia()];

    function setText(el, text) {
      if (el) el.textContent = text;
    }

    function hideToast() {
      if (state.toastTimer !== null) {
        clearTimeout(state.toastTimer);
        state.toastTimer = null;
      }
      if (els.appToast) {
        els.appToast.hidden = true;
        els.appToast.classList.remove('is-danger');
      }
    }

    function showToast(message, variant = 'danger', durationMs = 5200) {
      if (!els.appToast || !message) return;
      hideToast();
      els.appToast.textContent = message;
      els.appToast.classList.toggle('is-danger', variant === 'danger');
      els.appToast.hidden = false;
      state.toastTimer = setTimeout(() => {
        state.toastTimer = null;
        if (els.appToast) {
          els.appToast.hidden = true;
          els.appToast.classList.remove('is-danger');
        }
      }, durationMs);
    }

    function updateRecipeWarningUi(profile) {
      const stats = (profile && profile.stats) || { launchPower: 6, wingAgility: 6, stamina: 6, windResist: 6 };
      const statTotal =
        (profile && profile.meta && Number.isFinite(profile.meta.statTotal) ? profile.meta.statTotal : null) ??
        stats.launchPower + stats.wingAgility + stats.stamina + stats.windResist;
      const maxFlaps = stats.stamina + 2;
      const isBadRecipe = Boolean(profile && (profile.recipeQuality === 'invalid' || statTotal <= 10));

      if (isBadRecipe) {
        const warningText =
          (profile && typeof profile.recipeWarning === 'string' && profile.recipeWarning.trim()) ||
          `Peringatan! Racikan ngasal atau bukan makanan membuat total statistik itik jatuh ke ${statTotal}/27 (${maxFlaps} kepak) dan tidak akan bisa menang melawan itik lawan!`;
        if (els.prepRecipeAlert) els.prepRecipeAlert.hidden = false;
        setText(els.prepRecipeAlertTitle, 'Peringatan Tuo Itiak: Racikan Ngasal / Bukan Makanan');
        setText(els.prepRecipeAlertMsg, `${warningText} (Total stat: ${statTotal}/27 • Kepak: ${maxFlaps})`);
        if (els.inputRecipe) els.inputRecipe.classList.add('is-invalid');
        if (els.prepStatus) els.prepStatus.classList.add('is-danger');
        if (els.prepPreviewCard) els.prepPreviewCard.classList.add('is-poor-build');
      } else {
        if (els.prepRecipeAlert) els.prepRecipeAlert.hidden = true;
        if (els.inputRecipe) els.inputRecipe.classList.remove('is-invalid');
        if (els.prepStatus) els.prepStatus.classList.remove('is-danger');
        if (els.prepPreviewCard) els.prepPreviewCard.classList.remove('is-poor-build');
      }
      return { isBadRecipe, statTotal, maxFlaps };
    }

    function clearPendingPodiumTimer() {
      if (state.podiumDelayTimer !== null) {
        clearTimeout(state.podiumDelayTimer);
        state.podiumDelayTimer = null;
      }
    }

    function shouldPlayMenuBgm() {
      if (state.cutsceneActive) return false;
      if (state.activeScreen === 'home') return state.homeView !== 'done';
      return state.activeScreen === 'prep';
    }

    function syncMenuBgm() {
      if (shouldPlayMenuBgm()) {
        playAudioSafe('startMenuBgm');
      } else {
        playAudioSafe('stopMenuBgm', 400);
      }
    }

    function setHomeView(mode = 'main') {
      const valid = mode === 'confirm' || mode === 'done' ? mode : 'main';
      state.homeView = valid;
      if (els.homeMainView) els.homeMainView.hidden = valid !== 'main';
      if (els.homeExitConfirm) els.homeExitConfirm.hidden = valid !== 'confirm';
      if (els.homeExitDone) els.homeExitDone.hidden = valid !== 'done';
      return valid;
    }

    function showScreen(screenName) {
      const map = {
        home: els.screenHome,
        prep: els.screenPrep,
        race: els.screenRace,
        podium: els.screenPodium,
      };
      if (!map[screenName]) return false;

      if (screenName !== 'podium') {
        clearPendingPodiumTimer();
      }
      if (screenName !== 'race') {
        stopTurboVoice();
        if (els.crowdShoutPill) els.crowdShoutPill.hidden = true;
        if (state.engine) {
          state.engine.stop();
        }
        playAudioSafe('stopRaceBgm');
        if (screenName === 'prep' || screenName === 'home') {
          playAudioSafe('clearVoiceQueue', true);
        }
      }
      if (screenName !== 'prep') {
        stopRecipeVoice();
      }
      if (screenName === 'home') {
        setHomeView('main');
      }
      if (els.btnTopbarHome) {
        els.btnTopbarHome.hidden = screenName === 'home';
      }

      Object.entries(map).forEach(([key, node]) => {
        if (!node) return;
        const active = key === screenName;
        node.classList.toggle('active', active);
        node.hidden = !active;
      });

      state.activeScreen = screenName;
      syncMenuBgm();
      return true;
    }

    function enterGameFromHome() {
      ensureAudioUnlocked();
      playAudioSafe('playQuack');
      closeAllModals();
      return showScreen('prep');
    }

    function confirmExitGame() {
      closeAllModals();
      if (state.engine) {
        state.engine.stop();
      }
      playAudioSafe('stopMenuBgm', 350);
      playAudioSafe('stopRaceBgm');
      playAudioSafe('clearVoiceQueue', true);
      setHomeView('done');
      if (scope && typeof scope.close === 'function') {
        try {
          scope.close();
        } catch {
          // Browsers often block closing non-script-opened tabs; farewell view stays visible
        }
      }
      return true;
    }

    function renderDuckAvatar(containerEl, profile) {
      if (!containerEl || !profile) return;
      const stats = profile.stats || { launchPower: 6, wingAgility: 6, stamina: 6, windResist: 6 };
      const turbo = profile.turboSkill || { name: 'Turbo Marawa', effect: 'speed' };
      const app = profile.appearance || { primaryColor: '#1f2937', accentColor: '#eab308' };
      containerEl.style.background = app.primaryColor || '#1f2937';
      containerEl.style.borderColor = app.accentColor || '#eab308';
      if (
        PacuItiak.Renderer &&
        PacuItiak.Renderer.SPRITE_MANIFEST &&
        typeof PacuItiak.Renderer.resolvePlayerDuckSpriteKey === 'function'
      ) {
        const spriteKey = PacuItiak.Renderer.resolvePlayerDuckSpriteKey({
          primaryColor: app.primaryColor,
          turboEffect: turbo.effect,
          stats,
        });
        const spriteSrc = PacuItiak.Renderer.SPRITE_MANIFEST[spriteKey];
        if (spriteSrc) {
          containerEl.innerHTML = '';
          const imgEl = doc.createElement('img');
          imgEl.className = 'duck-swatch-img';
          imgEl.src = spriteSrc;
          imgEl.alt = profile.duckName || 'Itiak Pacu';
          imgEl.onerror = () => {
            containerEl.textContent = 'Itiak';
          };
          containerEl.appendChild(imgEl);
          return;
        }
      }
      containerEl.innerHTML = '';
      const fallbackImg = doc.createElement('img');
      fallbackImg.className = 'duck-swatch-img';
      fallbackImg.src = '/images/game/itik-2.png';
      fallbackImg.alt = profile.duckName || 'Itiak Pacu';
      fallbackImg.onerror = () => {
        containerEl.textContent = 'Itiak';
      };
      containerEl.appendChild(fallbackImg);
    }

    function renderProfilePreview(profile) {
      if (!profile) return;
      state.currentProfile = profile;
      const stats = profile.stats || { launchPower: 6, wingAgility: 6, stamina: 6, windResist: 6 };
      const turbo = profile.turboSkill || { name: 'Turbo Marawa', effect: 'speed', description: '' };
      const weather = profile.weather || { condition: 'cerah', label: 'Cerah Pagi Lembah Harau', windStrength: 3, description: '' };
      const app = profile.appearance || { primaryColor: '#1f2937', accentColor: '#eab308', accessory: 'Syal Marawa' };
      const rival = profile.rival || { name: 'Si Putiang Beliung', title: 'Rival Payakumbuh', taunt: '' };

      renderDuckAvatar(els.prepDuckSwatch, profile);

      setText(els.prepDuckName, profile.duckName || 'Si Kumbang Harau');
      setText(els.prepDuckTitle, profile.title || 'Sang Penembus Angin Lembah');
      setText(els.prepDuckAccessory, `Aksesori: ${app.accessory || 'Syal Marawa'}`);
      setText(
        els.prepSourceBadge,
        profile.source === 'gemini'
          ? 'Gemini Live'
          : profile.source === 'openai'
            ? 'OpenAI Live'
            : 'Local AI'
      );

      setText(els.statValLaunch, `${stats.launchPower} / 10`);
      if (els.statBarLaunch) els.statBarLaunch.style.width = `${stats.launchPower * 10}%`;
      setText(els.statValAgility, `${stats.wingAgility} / 10`);
      if (els.statBarAgility) els.statBarAgility.style.width = `${stats.wingAgility * 10}%`;
      setText(els.statValStamina, `${stats.stamina} / 10`);
      if (els.statBarStamina) els.statBarStamina.style.width = `${stats.stamina * 10}%`;
      setText(els.statValWind, `${stats.windResist} / 10`);
      if (els.statBarWind) els.statBarWind.style.width = `${stats.windResist * 10}%`;

      const maxFlaps = stats.stamina + 2;
      setText(els.statMaxFlaps, String(maxFlaps));
      setText(els.physMaxFlaps, String(maxFlaps));

      if (PacuItiak.Game && typeof PacuItiak.Game.computePhysicsProfile === 'function') {
        const phys = PacuItiak.Game.computePhysicsProfile(stats, weather);
        setText(els.physMaxFlaps, String(phys.maxFlaps));
        setText(els.physBaseSpeed, `${phys.baseSpeed.toFixed(1)} m/s`);
        setText(els.physTurboDur, `${phys.turboDuration.toFixed(1)} dtk`);
        setText(els.physWindStab, `${Math.round(phys.windStability * 100)}%`);
      }

      setText(els.prepTurboEffect, String(turbo.effect || 'speed').toUpperCase());
      setText(els.prepTurboName, turbo.name || 'Turbo Marawa');
      setText(els.prepTurboDesc, turbo.description || '');
      setText(els.prepWeatherLabel, weather.label || 'Cerah Pagi Lembah Harau');
      setText(els.prepWeatherDesc, weather.description || '');
      setText(els.prepCoachQuote, `“${profile.coachQuote || 'Onde mande! Racikan mantap!'}”`);
      setText(els.prepRivalName, rival.name || 'Si Putiang Beliung');
      setText(els.prepRivalTitle, rival.title ? `• ${rival.title}` : '');
      setText(els.prepRivalTaunt, rival.taunt ? `“${rival.taunt}”` : '');
      updateRecipeWarningUi(profile);
    }

    async function loadConfig() {
      if (!aiClient || typeof aiClient.getConfig !== 'function') return;
      const cfg = await aiClient.getConfig();
      if (!els.aiModeBadge) return;
      const mode = cfg && cfg.mode ? cfg.mode : 'local-ai';
      const labelMap = {
        gemini: `AI: Gemini (${cfg.model || 'Live'})`,
        openai: `AI: OpenAI (${cfg.model || 'Live'})`,
        'local-ai': 'AI: Local Fallback Siap',
      };
      els.aiModeBadge.textContent = labelMap[mode] || `AI: ${mode}`;
      els.aiModeBadge.classList.toggle('mode-local', mode === 'local-ai');
    }

    async function handleRacikSubmit(evt) {
      if (evt && typeof evt.preventDefault === 'function') evt.preventDefault();
      if (state.isRaciking || !aiClient) return;

      const recipe = els.inputRecipe ? els.inputRecipe.value.trim() : '';
      const duckName = els.inputDuckName ? els.inputDuckName.value.trim() : '';
      const playerName = els.inputPlayerName ? els.inputPlayerName.value.trim() : 'Pajoki Kamu';

      ensureAudioUnlocked();
      state.isRaciking = true;
      if (els.btnRacik) {
        els.btnRacik.disabled = true;
        els.btnRacik.textContent = 'Meracik...';
      }
      setText(els.prepStatus, 'Menyiapkan itiak...');

      try {
        const res = await aiClient.racikItiak({ recipe, duckName, playerName });
        res.playerName = playerName || 'Pajoki Kamu';
        renderProfilePreview(res);
        const statTotal = res.meta && Number.isFinite(res.meta.statTotal) ? res.meta.statTotal : null;
        const isBadRecipe = res.recipeQuality === 'invalid' || (statTotal !== null && statTotal <= 10);
        setText(
          els.prepStatus,
          isBadRecipe
            ? `Racikan tidak layak — statistik itiak turun (${statTotal ?? '?'}/27).`
            : 'Racikan siap.'
        );
        if (isBadRecipe) {
          const toastMsg =
            (typeof res.recipeWarning === 'string' && res.recipeWarning.trim()) ||
            `Racikan "${recipe || '(kosong)'}" ngasal / bukan makanan itik! Statistik itik jatuh ke ${statTotal ?? '?'}/27.`;
          showToast(toastMsg, 'danger', 5500);
          playAudioSafe('playEmptyStamina');
        } else {
          hideToast();
          playAudioSafe('playPadi');
        }
      } finally {
        state.isRaciking = false;
        if (els.btnRacik) {
          els.btnRacik.disabled = false;
          els.btnRacik.textContent = 'Racik Itiak';
        }
      }
    }

    function updateRaceHud(snapshot) {
      if (!snapshot) return;
      const dist = Math.max(0, Math.round(snapshot.distance || 0));
      const raceDist = Math.max(1, snapshot.raceDistance || 1000);
      const pct = Math.min(100, Math.max(0, (dist / raceDist) * 100));

      setText(els.hudRank, `#${snapshot.rank || 1}`);
      setText(els.hudDistance, `${dist} / ${raceDist} m`);
      setText(els.hudTimer, `${((snapshot.raceTimeMs || 0) / 1000).toFixed(2)} dtk`);
      if (els.hudProgressFill) els.hudProgressFill.style.width = `${pct.toFixed(1)}%`;

      const flapsRem = Math.max(0, snapshot.flapsRemaining || 0);
      const maxFlaps = Math.max(1, snapshot.maxFlaps || 8);
      setText(els.hudFlaps, `${flapsRem} / ${maxFlaps}`);
      if (els.hudFlapsFill) els.hudFlapsFill.style.width = `${Math.min(100, (flapsRem / maxFlaps) * 100)}%`;

      const turboCharge = Math.min(100, Math.max(0, Math.round(snapshot.turboCharge || 0)));
      setText(els.hudTurboLabel, 'Turbo');
      setText(
        els.hudTurboCharge,
        snapshot.turboActive ? `AKTIF ${(snapshot.turboTimer || 0).toFixed(1)}s` : `${turboCharge}%`
      );
      if (els.hudTurboFill) els.hudTurboFill.style.width = `${snapshot.turboActive ? 100 : turboCharge}%`;

      setText(els.hudAltitude, `${Math.round(snapshot.altitude || 0)} m`);
      setText(els.hudSpeed, `${Number(snapshot.speed || 0).toFixed(1)} m/s`);

      const turboReady = snapshot.phase === 'racing' && !snapshot.turboActive && turboCharge >= 50 && !(snapshot.stunTimer > 0);
      if (els.btnTouchTurbo) {
        els.btnTouchTurbo.classList.toggle('ready', turboReady);
      }

      if (els.btnTouchFlapLabel) {
        els.btnTouchFlapLabel.textContent =
          snapshot.phase === 'launching'
            ? snapshot.startSignalFired
              ? 'LAPEH! LEMPAR!'
              : 'TUNGGU LAPEH...'
            : 'KEPAK';
      }

      if (els.hudPhaseBanner) {
        if (snapshot.phase === 'launching') {
          if (snapshot.startSignalFired) {
            const finCount = snapshot.rivalsFinishedCount || 0;
            els.hudPhaseBanner.textContent =
              finCount > 0
                ? 'Lawan sudah finis — tekan SPASI!'
                : 'LAPEH! Tekan SPASI sekarang!';
            const nowTs = Date.now();
            if (nowTs - state.lastLaunchTickTs >= 240) {
              state.lastLaunchTickTs = nowTs;
              playAudioSafe('playLaunchTick', snapshot.launchMeter);
            }
          } else {
            els.hudPhaseBanner.textContent = 'Tunggu aba-aba 1... 2... 3... LAPEH!';
          }
        } else if (snapshot.phase === 'throwing') {
          els.hudPhaseBanner.textContent = 'Itiak meluncur!';
        } else if (snapshot.phase === 'racing') {
          if (snapshot.stunTimer > 0) {
            els.hudPhaseBanner.textContent = `STUN ${snapshot.stunTimer.toFixed(1)} dtk!`;
          } else if (snapshot.turboActive) {
            els.hudPhaseBanner.textContent = 'TURBO AKTIF!';
          } else if (turboReady) {
            els.hudPhaseBanner.textContent = 'TURBO SIAP — Tekan E!';
          } else if (flapsRem <= 1) {
            els.hudPhaseBanner.textContent = 'Stamina tipis — ambil Padi Emas!';
          } else {
            els.hudPhaseBanner.textContent = 'SPASI: Kepak  •  E: Turbo';
          }
        } else if (snapshot.phase === 'finished') {
          els.hudPhaseBanner.textContent = `Finis #${snapshot.rank}!`;
        } else if (snapshot.phase === 'eliminated') {
          els.hudPhaseBanner.textContent = 'Tereliminasi!';
        }
      }
    }

    function syncCutsceneFfButton(multiplier = 1) {
      if (!els.btnFfCutscene) return;
      const isFast = multiplier >= 1.5;
      els.btnFfCutscene.classList.toggle('is-active', isFast);
      els.btnFfCutscene.textContent = isFast ? '2x (Aktif)' : '1x';
      els.btnFfCutscene.setAttribute('aria-pressed', isFast ? 'true' : 'false');
    }

    function updateCutsceneTypewriter(payload) {
      if (!payload) return;
      const text = payload.revealedMinang || '';
      setText(els.cutsceneLineMinang, text ? `“${text}”` : '“…”');
      if (els.cutsceneStatusIndicator) {
        const status = payload.statusText || (payload.done ? 'Lanjut adegan berikutnya...' : 'Sedang berbicara...');
        els.cutsceneStatusIndicator.textContent = status;
        els.cutsceneStatusIndicator.classList.toggle('is-ready', Boolean(payload.done && status.includes('Lanjut')));
      }
    }

    function updateCutsceneHud(beat, index, total) {
      if (!beat) return;
      const dlg = beat.dialogue || {};
      const badge = dlg.badge || beat.badge || beat.speaker || 'PESTA PANEN';
      const minang = dlg.minang || beat.lineMinang || '';
      const indo = dlg.indo || beat.lineIndo || '';
      setText(els.cutsceneSpeakerBadge, badge);
      setText(els.cutsceneLineMinang, minang ? `“${minang.slice(0, Math.min(24, minang.length))}…”` : '');
      setText(els.cutsceneLineIndo, indo);
      if (els.cutsceneStatusIndicator) {
        els.cutsceneStatusIndicator.textContent = 'Sedang berbicara...';
        els.cutsceneStatusIndicator.classList.remove('is-ready');
      }
      if (els.cutsceneDots) {
        els.cutsceneDots.innerHTML = '';
        for (let i = 0; i < total; i += 1) {
          const dot = doc.createElement('span');
          dot.className = 'cutscene-dot' + (i < index ? ' done' : i === index ? ' active' : '');
          els.cutsceneDots.appendChild(dot);
        }
      }
    }

    function toggleCutsceneFastForward() {
      if (!state.cutsceneActive || !state.cutscenePlayer || typeof state.cutscenePlayer.setSpeedMultiplier !== 'function') {
        return 1;
      }
      const cur = typeof state.cutscenePlayer.getSpeedMultiplier === 'function' ? state.cutscenePlayer.getSpeedMultiplier() : 1;
      const next = cur >= 1.5 ? 1 : 2;
      const applied = state.cutscenePlayer.setSpeedMultiplier(next);
      syncCutsceneFfButton(applied);
      return applied;
    }

    function skipCutscene() {
      if (!state.cutsceneActive) return false;
      state.cutsceneActive = false;
      if (state.cutscenePlayer && typeof state.cutscenePlayer.stop === 'function') {
        state.cutscenePlayer.stop();
      }
      syncCutsceneFfButton(1);
      if (els.cutsceneOverlay) els.cutsceneOverlay.hidden = true;
      return true;
    }

    async function startRaceWithCutscene() {
      if (!PacuItiak.Cutscene || typeof PacuItiak.Cutscene.createCutscenePlayer !== 'function' || !els.cutsceneOverlay || !els.cutsceneCanvas) {
        return startRace();
      }
      if (state.cutsceneActive) return false;

      ensureAudioUnlocked();
      stopRecipeVoice();
      closeAllModals();
      playAudioSafe('stopMenuBgm', 380);
      if (audio && typeof audio.resetRaceAudioState === 'function') {
        audio.resetRaceAudioState();
      }

      state.cutsceneActive = true;
      syncCutsceneFfButton(1);
      els.cutsceneOverlay.hidden = false;

      const player = PacuItiak.Cutscene.createCutscenePlayer({
        canvas: els.cutsceneCanvas,
        audio,
        onSceneChange: (beat, idx, total) => updateCutsceneHud(beat, idx, total),
        onTypewriterUpdate: (payload) => updateCutsceneTypewriter(payload),
      });
      state.cutscenePlayer = player;

      try {
        await player.play();
      } finally {
        state.cutsceneActive = false;
        syncCutsceneFfButton(1);
        if (els.cutsceneOverlay) els.cutsceneOverlay.hidden = true;
      }

      return startRace();
    }

    function startRace() {
      if (state.cutsceneActive) {
        skipCutscene();
      }
      if (!PacuItiak.Game || typeof PacuItiak.Game.RaceEngine !== 'function') {
        setText(els.prepStatus, 'Engine balapan belum termuat.');
        return false;
      }

      ensureAudioUnlocked();
      playAudioSafe('stopMenuBgm', 380);
      if (audio && typeof audio.resetRaceAudioState === 'function') {
        audio.resetRaceAudioState();
      } else {
        playAudioSafe('clearVoiceQueue', true);
        playAudioSafe('setRaceBgmBoost', false);
      }

      const profile = state.currentProfile || (PacuItiak.AIClient && PacuItiak.AIClient.FALLBACK_RACIK);
      const playerName = (els.inputPlayerName && els.inputPlayerName.value.trim()) || 'Pajoki Kamu';
      const raceConfig = {
        ...profile,
        playerName,
      };

      clearPendingPodiumTimer();
      if (state.engine) {
        state.engine.destroy();
        state.engine = null;
      }

      showScreen('race');
      setText(els.hudDuckName, raceConfig.duckName || 'Si Kumbang Harau');
      setText(
        els.hudWeather,
        `🌤️ ${(raceConfig.weather && raceConfig.weather.label) || 'Cerah Pagi Lembah Harau'}`
      );

      state.engine = new PacuItiak.Game.RaceEngine({
        canvas: els.raceCanvas,
        audio,
        raceConfig,
        seed: Date.now() % 1000000,
        onStateUpdate: (snap) => updateRaceHud(snap),
        onRaceEnd: (telemetry) => {
          updateRaceHud(state.engine ? state.engine.getSnapshot() : null);
          clearPendingPodiumTimer();
          state.podiumDelayTimer = setTimeout(() => {
            state.podiumDelayTimer = null;
            if (state.activeScreen === 'race') {
              showPodium(telemetry);
            }
          }, 900);
        },
      });

      updateRaceHud(state.engine.getSnapshot());
      state.engine.render();
      state.engine.start();
      playAudioSafe('playRaceStart');
      playAudioSafe('startRaceBgm');
      playAudioSafe('playCrowdShout', 'launch_countdown', { priority: 'high' });
      return true;
    }

    function createRankBadge(rankNumber) {
      const n = Number(rankNumber);
      const cls = n === 1 ? 'rank-1' : n === 2 ? 'rank-2' : n === 3 ? 'rank-3' : 'rank-other';
      const badge = doc.createElement('span');
      badge.className = `rank-num ${cls}`;
      badge.textContent = Number.isFinite(n) && n > 0 ? String(n) : '-';
      return badge;
    }

    function renderLeaderboardList(listEl, entries, highlightId = null, rich = false) {
      if (!listEl) return;
      listEl.innerHTML = '';
      if (!Array.isArray(entries) || entries.length === 0) {
        const li = doc.createElement('li');
        li.textContent = 'Belum ada rekor tersimpan.';
        listEl.appendChild(li);
        return;
      }
      entries.forEach((entry, idx) => {
        const li = doc.createElement('li');
        if (highlightId && entry.id === highlightId) li.classList.add('is-highlight');
        const sec = Number.isFinite(entry.timeSeconds)
          ? entry.timeSeconds.toFixed(2)
          : ((Number(entry.timeMs) || 0) / 1000).toFixed(2);
        const pos = idx + 1;

        if (!rich) {
          const leftWrap = doc.createElement('span');
          leftWrap.className = 'standings-left';
          leftWrap.appendChild(createRankBadge(pos));
          const nameSpan = doc.createElement('span');
          nameSpan.textContent = `${entry.duckName} (${entry.playerName || 'Pajoki'})`;
          leftWrap.appendChild(nameSpan);
          const right = doc.createElement('strong');
          right.textContent = `${sec} dtk`;
          li.appendChild(leftWrap);
          li.appendChild(right);
          listEl.appendChild(li);
          return;
        }

        const main = doc.createElement('div');
        main.className = 'lb-entry-main';

        const medal = createRankBadge(pos);
        medal.classList.add('lb-medal');

        const info = doc.createElement('div');
        info.className = 'lb-entry-info';

        const title = doc.createElement('span');
        title.className = 'lb-entry-title';
        title.textContent = `${entry.duckName} • ${entry.playerName || 'Pajoki Minang'}`;

        const meta = doc.createElement('span');
        meta.className = 'lb-entry-meta';
        meta.textContent = `Resep: ${entry.recipe || 'Tradisional Payakumbuh'}`;

        info.appendChild(title);
        info.appendChild(meta);
        main.appendChild(medal);
        main.appendChild(info);

        const right = doc.createElement('div');
        right.className = 'lb-entry-right';

        const timeEl = doc.createElement('span');
        timeEl.className = 'lb-time';
        timeEl.textContent = `${sec} dtk`;

        const badge = doc.createElement('span');
        badge.className = 'badge badge-subtle';
        badge.textContent = entry.turboName || entry.source || 'local-ai';

        right.appendChild(timeEl);
        right.appendChild(badge);
        li.appendChild(main);
        li.appendChild(right);
        listEl.appendChild(li);
      });
    }

    function normalizeTelemetry(raw) {
      const src = raw && typeof raw === 'object' ? raw : {};
      const profile = state.currentProfile || {};
      const eliminated = Boolean(src.eliminated || String(src.status || '').toLowerCase() === 'eliminated');
      const rank = eliminated ? 4 : Math.max(1, Math.min(4, Math.round(Number(src.rank) || 1)));
      const timeMs = Number.isFinite(Number(src.timeMs)) && Number(src.timeMs) >= 0 ? Math.round(Number(src.timeMs)) : 0;
      const timeSeconds = Number.isFinite(Number(src.timeSeconds))
        ? Number(src.timeSeconds)
        : Number((timeMs / 1000).toFixed(2));
      const raceDistance = Math.max(1, Math.round(Number(src.raceDistance) || 1000));
      const distance = Math.max(0, Math.round(Number(src.distance) || (eliminated ? 0 : raceDistance)));
      const duckName = (typeof src.duckName === 'string' && src.duckName.trim()) || profile.duckName || 'Si Itiak Pacu';
      const playerName =
        (typeof src.playerName === 'string' && src.playerName.trim()) ||
        (els.inputPlayerName && els.inputPlayerName.value.trim()) ||
        'Pajoki Kamu';

      const rawStandings = Array.isArray(src.standings) && src.standings.length > 0 ? src.standings : [
        {
          slot: 0,
          id: 'player',
          isPlayer: true,
          duckName,
          rank,
          status: eliminated ? 'eliminated' : 'finished',
          distance,
          finishTimeMs: eliminated ? null : timeMs,
        },
      ];

      return {
        duckName,
        playerName,
        recipe: src.recipe || profile.recipe || 'Racikan Tradisional Payakumbuh',
        turboName: src.turboName || (profile.turboSkill && profile.turboSkill.name) || 'Turbo Marawa',
        status: eliminated ? 'eliminated' : 'finished',
        eliminated,
        leftAtStart: Boolean(src.leftAtStart),
        rank,
        timeMs,
        timeSeconds,
        distance,
        raceDistance,
        flapsUsed: Math.max(0, Math.round(Number(src.flapsUsed) || 0)),
        turboUsed: Math.max(0, Math.round(Number(src.turboUsed) || 0)),
        obstaclesHit: Math.max(0, Math.round(Number(src.obstaclesHit) || 0)),
        padiCollected: Math.max(0, Math.round(Number(src.padiCollected) || 0)),
        weather: src.weather || (profile.weather && profile.weather.label) || 'Cerah Pagi Lembah Harau',
        rivalName: src.rivalName || (profile.rival && profile.rival.name) || 'Si Putiang Beliung',
        standings: rawStandings,
      };
    }

    async function showPodium(rawTelemetry = {}) {
      const runId = ++state.podiumRunId;
      clearPendingPodiumTimer();
      showScreen('podium');

      const telemetry = normalizeTelemetry(rawTelemetry);
      const { eliminated, rank, timeSeconds, distance, raceDistance } = telemetry;
      const timeText = timeSeconds.toFixed(2);

      renderDuckAvatar(
        els.podiumDuckSwatch,
        state.currentProfile ? { ...state.currentProfile, duckName: telemetry.duckName } : telemetry
      );

      const badgeText = telemetry.leftAtStart
        ? 'TERTINGGAL'
        : eliminated
          ? 'TERELIMINASI'
          : rank === 1
            ? 'JUARA #1'
            : rank <= 3
              ? `PODIUM #${rank}`
              : `FINIS #${rank}`;

      setText(els.podiumBadge, badgeText);
      if (els.podiumBadge) {
        const isWinner = !eliminated && !telemetry.leftAtStart && rank === 1;
        const isPodium = !eliminated && !telemetry.leftAtStart && rank > 1;
        const isDanger = eliminated || telemetry.leftAtStart;
        els.podiumBadge.classList.toggle('badge-gold', isWinner);
        els.podiumBadge.classList.toggle('badge-podium', isPodium);
        els.podiumBadge.classList.toggle('badge-danger', isDanger);
      }

      setText(
        els.podiumTitle,
        telemetry.leftAtStart
          ? 'Tertinggal di Garis Start!'
          : eliminated
            ? 'Mandarat Darurat di Sawah'
            : rank === 1
              ? `${telemetry.duckName} Juara #1!`
              : `${telemetry.duckName} Finis #${rank}!`
      );
      setText(
        els.podiumSubtitle,
        telemetry.leftAtStart
          ? 'Lawan sudah finis sebelum itiakmu dilempar.'
          : eliminated
            ? `Terhenti di ${distance} m dari ${raceDistance} m.`
            : `${raceDistance} m dalam ${timeText} detik`
      );

      setText(els.podiumRank, eliminated ? 'ELIM' : `#${rank}`);
      setText(els.podiumTime, eliminated ? '-' : `${timeText} dtk`);
      setText(els.podiumDistance, `${distance} m`);
      setText(els.podiumFlaps, String(telemetry.flapsUsed));
      setText(els.podiumPadi, String(telemetry.padiCollected));
      setText(els.podiumStuns, String(telemetry.obstaclesHit));

      if (els.podiumStandings) {
        els.podiumStandings.innerHTML = '';
        telemetry.standings.forEach((row, idx) => {
          const li = doc.createElement('li');
          if (row.isPlayer) li.classList.add('is-player');
          const leftWrap = doc.createElement('span');
          leftWrap.className = 'standings-left';
          leftWrap.appendChild(createRankBadge(row.rank || idx + 1));
          const left = doc.createElement('span');
          left.textContent = `${row.duckName || 'Itiak'}${row.isPlayer ? ' (Kamu)' : ''}`;
          leftWrap.appendChild(left);
          const right = doc.createElement('strong');
          right.textContent =
            row.status === 'eliminated'
              ? `Elim (${Math.round(row.distance || 0)}m)`
              : row.finishTimeMs
                ? `${(Number(row.finishTimeMs) / 1000).toFixed(2)} dtk`
                : `${Math.round(row.distance || 0)} m`;
          li.appendChild(leftWrap);
          li.appendChild(right);
          els.podiumStandings.appendChild(li);
        });
      }

      setText(els.podiumAiSource, 'Memuat komentator...');
      setText(els.podiumCommentary, 'Menyiapkan komentar...');
      setText(els.podiumTip, '');
      if (els.podiumRecordBadge) {
        els.podiumRecordBadge.textContent = '';
        els.podiumRecordBadge.hidden = true;
      }
      if (els.podiumHighlights) els.podiumHighlights.innerHTML = '';

      const fallbackKom =
        PacuItiak.AIClient && typeof PacuItiak.AIClient.buildOfflineCommentary === 'function'
          ? PacuItiak.AIClient.buildOfflineCommentary(telemetry)
          : {
              source: 'local-ai',
              title: eliminated ? 'Mandarat Darurat' : `Finis #${rank}`,
              commentary: `${telemetry.duckName} menyelesaikan ronde di Payakumbuh.`,
              tuoItiakTip: 'Atur ritme kepakan dan kumpulkan Padi Emas.',
              highlights: [`Jarak tempuh: ${distance} meter`],
            };

      if (!aiClient) {
        setText(els.podiumAiSource, 'Local Fallback');
        setText(els.podiumCommentary, fallbackKom.commentary);
        setText(els.podiumTip, `💡 Tips Tuo Itiak: ${fallbackKom.tuoItiakTip}`);
        renderLeaderboardList(els.podiumLeaderboard, []);
        return;
      }

      const canSubmitRecord = !eliminated && telemetry.timeMs >= 500;
      const [komSettled, lbSettled] = await Promise.allSettled([
        aiClient.getKomentator(telemetry),
        canSubmitRecord
          ? aiClient.submitLeaderboard({
              playerName: telemetry.playerName,
              duckName: telemetry.duckName,
              recipe: telemetry.recipe,
              turboName: telemetry.turboName,
              timeMs: telemetry.timeMs,
              rank: telemetry.rank,
              source: (state.currentProfile && state.currentProfile.source) || 'local-ai',
            })
          : aiClient.getLeaderboard(),
      ]);

      // Abaikan hasil lama jika pemain sudah memulai ronde baru
      if (runId !== state.podiumRunId) return;

      const komRes =
        komSettled.status === 'fulfilled' && komSettled.value ? komSettled.value : fallbackKom;

      setText(
        els.podiumAiSource,
        komRes.source === 'gemini'
          ? 'Gemini Live'
          : komRes.source === 'openai'
            ? 'OpenAI Live'
            : komRes.fallback
              ? 'Local AI (Fallback)'
              : 'Local AI'
      );
      setText(els.podiumCommentary, komRes.commentary || fallbackKom.commentary);
      setText(els.podiumTip, `💡 Tips Tuo Itiak: ${komRes.tuoItiakTip || fallbackKom.tuoItiakTip}`);
      if (els.podiumHighlights) {
        els.podiumHighlights.innerHTML = '';
        const list =
          Array.isArray(komRes.highlights) && komRes.highlights.length > 0
            ? komRes.highlights
            : fallbackKom.highlights;
        list.forEach((h) => {
          const li = doc.createElement('li');
          li.textContent = h;
          els.podiumHighlights.appendChild(li);
        });
      }

      let finalLbRes = lbSettled.status === 'fulfilled' ? lbSettled.value : null;
      if (!finalLbRes || !Array.isArray(finalLbRes.entries) || finalLbRes.entries.length === 0) {
        try {
          finalLbRes = await aiClient.getLeaderboard();
        } catch {
          finalLbRes = { ok: false, entries: [] };
        }
      }

      if (runId !== state.podiumRunId) return;

      const entries = (finalLbRes && Array.isArray(finalLbRes.entries) && finalLbRes.entries) || [];
      const highlightId = finalLbRes && finalLbRes.madeTop5 && finalLbRes.entry ? finalLbRes.entry.id : null;

      if (els.podiumRecordBadge) {
        if (!eliminated && finalLbRes && finalLbRes.madeTop5) {
          els.podiumRecordBadge.textContent = `Rekor Baru #${finalLbRes.position}`;
          els.podiumRecordBadge.hidden = false;
        } else {
          els.podiumRecordBadge.textContent = '';
          els.podiumRecordBadge.hidden = true;
        }
      }

      renderLeaderboardList(els.podiumLeaderboard, entries, highlightId);
      // Audio finish tunggal sudah diputar eksklusif saat melewati garis finis / tereliminasi
      // (tidak menumpuk klip tambahan di podium)
    }

    // ----------------------------------------------------------------------
    // Voice Control 1: Bicara Resep (#btn-voice-recipe)
    // ----------------------------------------------------------------------
    function setRecipeVoiceStatus(message, visible = Boolean(message)) {
      if (!els.voiceRecipeStatus) return;
      els.voiceRecipeStatus.textContent = message || '';
      els.voiceRecipeStatus.hidden = !visible || !message;
    }

    function stopRecipeVoice() {
      state.recipeListening = false;
      if (state.recipeRecognition) {
        try {
          state.recipeRecognition.onresult = null;
          state.recipeRecognition.onerror = null;
          state.recipeRecognition.onend = null;
          state.recipeRecognition.stop();
        } catch {
          // Ignore stop errors
        }
        state.recipeRecognition = null;
      }
      if (els.btnVoiceRecipe) {
        els.btnVoiceRecipe.classList.remove('listening');
        if (els.btnVoiceRecipeLabel) {
          els.btnVoiceRecipeLabel.textContent = 'Suara';
        } else {
          els.btnVoiceRecipe.textContent = 'Suara';
        }
      }
    }

    function toggleRecipeVoice() {
      if (state.recipeListening) {
        stopRecipeVoice();
        setRecipeVoiceStatus('', false);
        return false;
      }

      const SpeechCtor = getSpeechRecognitionCtor(scope);
      if (!SpeechCtor) {
        setRecipeVoiceStatus('Browser belum mendukung suara. Ketik resep langsung.');
        return false;
      }

      try {
        const rec = new SpeechCtor();
        rec.lang = 'id-ID';
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        rec.continuous = false;

        rec.onresult = (event) => {
          let transcript = '';
          for (let i = 0; i < event.results.length; i += 1) {
            transcript += event.results[i][0].transcript;
          }
          const clean = transcript.trim();
          if (clean && els.inputRecipe) {
            els.inputRecipe.value = clean;
            setRecipeVoiceStatus(`Terdengar: "${clean}"`);
          }
        };

        rec.onerror = (event) => {
          const code = event && event.error ? event.error : 'unknown';
          setRecipeVoiceStatus(
            code === 'not-allowed'
              ? 'Izin mikrofon ditolak.'
              : `Suara tidak tertangkap (${code}).`
          );
          stopRecipeVoice();
        };

        rec.onend = () => {
          stopRecipeVoice();
        };

        state.recipeRecognition = rec;
        state.recipeListening = true;
        if (els.btnVoiceRecipe) {
          els.btnVoiceRecipe.classList.add('listening');
          if (els.btnVoiceRecipeLabel) {
            els.btnVoiceRecipeLabel.textContent = 'Hentikan';
          } else {
            els.btnVoiceRecipe.textContent = 'Hentikan';
          }
        }
        setRecipeVoiceStatus('Sebutkan bahan resep...');
        rec.start();
        return true;
      } catch {
        stopRecipeVoice();
        setRecipeVoiceStatus('Gagal memulai mikrofon.');
        return false;
      }
    }

    // ----------------------------------------------------------------------
    // Voice Control 2: Teriak "TURBO" saat balapan (#btn-voice-turbo)
    // ----------------------------------------------------------------------
    function setVoiceTurboBanner(message, visible = true) {
      if (!els.voiceTurboStatus) return;
      els.voiceTurboStatus.textContent = message;
      els.voiceTurboStatus.hidden = !visible;
    }

    function stopTurboVoice() {
      state.turboListening = false;
      if (state.turboRecognition) {
        try {
          state.turboRecognition.onresult = null;
          state.turboRecognition.onerror = null;
          state.turboRecognition.onend = null;
          state.turboRecognition.stop();
        } catch {
          // Ignore stop errors
        }
        state.turboRecognition = null;
      }
      if (els.btnVoiceTurbo) {
        els.btnVoiceTurbo.classList.remove('listening');
        els.btnVoiceTurbo.textContent = 'Mic';
      }
      setVoiceTurboBanner('', false);
    }

    function processTurboTranscript(transcript) {
      const clean = String(transcript || '').trim();
      if (!clean) return false;
      if (!VOICE_TURBO_PATTERN.test(clean)) return false;
      if (state.activeScreen === 'race' && state.engine) {
        const res = state.engine.activateTurbo();
        if (res && res.ok) {
          updateRaceHud(state.engine.getSnapshot());
          setVoiceTurboBanner(`Suara "${clean}" terdeteksi — TURBO AKTIF!`, true);
          return true;
        }
        setVoiceTurboBanner(`"${clean}" terdengar (Turbo masih mengisi...)`, true);
      }
      return false;
    }

    function toggleTurboVoice() {
      if (state.turboListening) {
        stopTurboVoice();
        return false;
      }

      const SpeechCtor = getSpeechRecognitionCtor(scope);
      if (!SpeechCtor) {
        setVoiceTurboBanner('Browser belum mendukung kontrol suara mic. Gunakan tombol E atau tap TURBO.', true);
        return false;
      }

      try {
        const rec = new SpeechCtor();
        rec.lang = 'id-ID';
        rec.interimResults = true;
        rec.continuous = true;

        rec.onresult = (event) => {
          for (let i = event.resultIndex || 0; i < event.results.length; i += 1) {
            const text = event.results[i][0] && event.results[i][0].transcript;
            if (text) processTurboTranscript(text);
          }
        };

        rec.onerror = (event) => {
          const code = event && event.error ? event.error : 'error';
          if (code === 'not-allowed') {
            setVoiceTurboBanner('Izin mikrofon ditolak. Gunakan tombol E atau tap TURBO.', true);
            stopTurboVoice();
          }
        };

        rec.onend = () => {
          if (state.turboListening && state.activeScreen === 'race') {
            try {
              rec.start();
            } catch {
              stopTurboVoice();
            }
          }
        };

        state.turboRecognition = rec;
        state.turboListening = true;
        if (els.btnVoiceTurbo) {
          els.btnVoiceTurbo.classList.add('listening');
          els.btnVoiceTurbo.textContent = 'Mic Aktif';
        }
        setVoiceTurboBanner('Mic aktif! Teriak "TURBO!" atau "GAS!" saat energi penuh.', true);
        rec.start();
        return true;
      } catch {
        stopTurboVoice();
        setVoiceTurboBanner('Gagal mengaktifkan mic. Gunakan tombol E atau tap TURBO.', true);
        return false;
      }
    }

    // ----------------------------------------------------------------------
    // Modal Interaktif: Inspektor JSON AI, Top 5 Papan Skor, Ensiklopedia 1-per-1
    // ----------------------------------------------------------------------
    function closeAllModals() {
      [els.modalHowto, els.modalJson, els.modalLeaderboard, els.modalEncyclopedia].forEach((m) => {
        if (m) m.hidden = true;
      });
      if (els.modalBackdrop) els.modalBackdrop.hidden = true;
      state.activeModal = null;
    }

    function openModal(modalEl) {
      closeAllModals();
      if (!modalEl || !els.modalBackdrop) return;
      els.modalBackdrop.hidden = false;
      modalEl.hidden = false;
      state.activeModal = modalEl.id || 'modal';
    }

    function buildJsonPayloadForTab(tab) {
      const snaps = aiClient ? aiClient.getSnapshots() : {};
      const racik = snaps.lastRacik || state.currentProfile || {};

      if (tab === 'physics') {
        const stats = racik.stats || { launchPower: 7, wingAgility: 6, stamina: 6, windResist: 6 };
        const weather = racik.weather || { condition: 'cerah', label: 'Cerah Pagi Lembah Harau', windStrength: 3 };
        const computed =
          PacuItiak.Game && typeof PacuItiak.Game.computePhysicsProfile === 'function'
            ? PacuItiak.Game.computePhysicsProfile(stats, weather)
            : { maxFlaps: stats.stamina + 2, stats, weather };
        return {
          formula: 'maxFlaps = stamina + 2',
          duckName: racik.duckName || 'Si Kumbang Harau',
          turboSkill: racik.turboSkill || null,
          computedPhysics: computed,
        };
      }
      if (tab === 'komentator') {
        return snaps.lastKomentator || { info: 'Mainkan 1 ronde sampai Podium untuk melihat JSON Komentator AI.' };
      }
      if (tab === 'config') {
        return snaps.lastConfig || { info: 'Memuat konfigurasi endpoint /api/config...' };
      }
      return racik;
    }

    function renderJsonInspector(tab = state.activeJsonTab) {
      state.activeJsonTab = tab;
      const payload = buildJsonPayloadForTab(tab);
      const racik = (aiClient && aiClient.getSnapshots().lastRacik) || state.currentProfile || {};

      if (els.jsonMetaSummary) {
        els.jsonMetaSummary.innerHTML = '';
        const pills = [
          `Tab: ${tab.toUpperCase()}`,
          `Sumber: ${racik.source || 'local-ai'}`,
          `Model: ${racik.model || 'local-heuristic-v1'}`,
          `maxFlaps: ${((racik.stats && racik.stats.stamina) || 6) + 2}`,
        ];
        if (racik.meta && Number.isFinite(racik.meta.latencyMs)) {
          pills.push(`Latensi: ${racik.meta.latencyMs}ms`);
        }
        pills.forEach((text) => {
          const span = doc.createElement('span');
          span.className = 'pill';
          span.textContent = text;
          els.jsonMetaSummary.appendChild(span);
        });
      }

      if (els.jsonInspectorOutput) {
        els.jsonInspectorOutput.textContent = JSON.stringify(payload, null, 2);
      }
      setText(els.jsonCopyStatus, '');
      doc.querySelectorAll('[data-json-tab]').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-json-tab') === tab);
      });
    }

    async function copyInspectorJson() {
      const text = (els.jsonInspectorOutput && els.jsonInspectorOutput.textContent) || '{}';
      try {
        if (scope && scope.navigator && scope.navigator.clipboard && typeof scope.navigator.clipboard.writeText === 'function') {
          await scope.navigator.clipboard.writeText(text);
          setText(els.jsonCopyStatus, '✅ JSON disalin!');
          return true;
        }
      } catch {
        // Fallback message below
      }
      setText(els.jsonCopyStatus, 'JSON siap disalin manual.');
      return false;
    }

    async function refreshLeaderboardModal() {
      setText(els.modalLbStatus, 'Memuat Top 5 dari server...');
      if (!aiClient) {
        setText(els.modalLbStatus, 'AIClient belum tersedia.');
        return [];
      }
      const lb = await aiClient.getLeaderboard();
      const entries = (lb && Array.isArray(lb.entries) && lb.entries) || [];
      renderLeaderboardList(els.modalLeaderboardList, entries, null, true);
      setText(
        els.modalLbStatus,
        entries.length > 0
          ? `Menampilkan ${entries.length} rekor tercepat tersimpan`
          : 'Belum ada rekor tercatat'
      );
      return entries;
    }

    function updateEncyclopediaPreview(src, titleHint = 'Pratinjau Budaya') {
      if (!els.encUploadPreview) return;
      const fallback = buildMarawaFallbackSvg(titleHint, 'Pratinjau');
      if (!src || !isSafeImageSrc(src)) {
        els.encUploadPreview.onerror = null;
        els.encUploadPreview.src = fallback;
        return;
      }
      els.encUploadPreview.onerror = () => {
        els.encUploadPreview.onerror = null;
        els.encUploadPreview.src = fallback;
        setText(els.encUploadStatus, 'URL gambar tidak bisa dimuat—akan memakai placeholder Marawa.');
      };
      els.encUploadPreview.src = src;
    }

    function toggleEncAddPanel(forceVisible) {
      if (!els.encAddPanel) return false;
      const nextVisible = forceVisible === undefined ? els.encAddPanel.hidden : Boolean(forceVisible);
      els.encAddPanel.hidden = !nextVisible;
      if (els.btnEncToggleAdd) {
        els.btnEncToggleAdd.textContent = nextVisible ? '✕ Tutup Form' : '➕ Tambah Info';
      }
      if (nextVisible) {
        const previewSrc = state.pendingUploadDataUrl || (els.encInputUrl && els.encInputUrl.value.trim()) || '';
        updateEncyclopediaPreview(previewSrc, (els.encInputTitle && els.encInputTitle.value.trim()) || 'Info Baru');
      }
      return nextVisible;
    }

    function handleEncImageFile(file) {
      if (!file) return false;
      const mime = String(file.type || '');
      const name = String(file.name || '');
      const looksValidExt = /\.(svg|png|jpe?g|webp|gif)$/i.test(name);
      if (!ALLOWED_IMAGE_MIME.test(mime) && !looksValidExt) {
        setText(els.encUploadStatus, 'Format file tidak didukung. Gunakan .svg, .png, .jpg, atau .webp.');
        return false;
      }
      if (Number(file.size) > MAX_UPLOAD_BYTES) {
        setText(els.encUploadStatus, 'Ukuran file terlalu besar (maksimal 2MB).');
        return false;
      }

      const FileReaderCtor = scope && scope.FileReader;
      if (typeof FileReaderCtor !== 'function') {
        setText(els.encUploadStatus, 'Browser tidak mendukung FileReader. Gunakan input URL gambar.');
        return false;
      }

      const reader = new FileReaderCtor();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!isSafeImageSrc(dataUrl)) {
          setText(els.encUploadStatus, 'File gambar tidak valid.');
          return;
        }
        state.pendingUploadDataUrl = dataUrl;
        if (els.encInputUrl) els.encInputUrl.value = '';
        updateEncyclopediaPreview(dataUrl, (els.encInputTitle && els.encInputTitle.value.trim()) || name);
        setText(els.encUploadStatus, `✅ Gambar siap disimpan: ${name || 'file unggahan'}`);
      };
      reader.onerror = () => {
        setText(els.encUploadStatus, 'Gagal membaca file gambar. Coba file lain atau tempel URL.');
      };
      reader.readAsDataURL(file);
      return true;
    }

    function handleEncAddSubmit(evt) {
      if (evt && typeof evt.preventDefault === 'function') evt.preventDefault();
      const title = (els.encInputTitle && els.encInputTitle.value.trim()) || '';
      const desc = (els.encInputDesc && els.encInputDesc.value.trim()) || '';
      const tag = (els.encInputTag && els.encInputTag.value.trim()) || 'Budaya Minang';
      const fact = (els.encInputFact && els.encInputFact.value.trim()) || '';
      const urlVal = (els.encInputUrl && els.encInputUrl.value.trim()) || '';

      if (!title || !desc) {
        setText(els.encUploadStatus, 'Judul topik dan narasi singkat wajib diisi.');
        return null;
      }

      let chosenImage = '';
      if (state.pendingUploadDataUrl && isSafeImageSrc(state.pendingUploadDataUrl)) {
        chosenImage = state.pendingUploadDataUrl;
      } else if (urlVal) {
        if (!isSafeImageSrc(urlVal)) {
          setText(els.encUploadStatus, 'URL gambar tidak aman/valid. Gunakan https://, /images/..., atau upload file.');
          return null;
        }
        chosenImage = urlVal;
      }

      const newTopic = {
        id: `custom-${Date.now()}`,
        tag: tag.slice(0, 28),
        title: title.slice(0, 64),
        description: desc.slice(0, 320),
        fact: fact.slice(0, 160),
        image: chosenImage,
        custom: true,
      };

      state.encTopics.push(newTopic);
      saveCustomEncyclopedia(state.encTopics);

      // Reset form & jump straight to the new card
      state.pendingUploadDataUrl = '';
      if (els.encInputTitle) els.encInputTitle.value = '';
      if (els.encInputDesc) els.encInputDesc.value = '';
      if (els.encInputFact) els.encInputFact.value = '';
      if (els.encInputUrl) els.encInputUrl.value = '';
      if (els.encInputFile) els.encInputFile.value = '';
      setText(els.encUploadStatus, 'Topik baru ditambahkan ke Ensiklopedia Mini!');
      toggleEncAddPanel(false);
      renderEncyclopediaTopic(state.encTopics.length - 1);
      return newTopic;
    }

    function deleteCurrentCustomTopic() {
      const current = state.encTopics[state.encIndex];
      if (!current || !current.custom) return false;
      state.encTopics.splice(state.encIndex, 1);
      saveCustomEncyclopedia(state.encTopics);
      renderEncyclopediaTopic(Math.max(0, state.encIndex - 1));
      return true;
    }

    function renderEncyclopediaTopic(index = state.encIndex) {
      const total = state.encTopics.length;
      if (total === 0) return;
      state.encIndex = ((index % total) + total) % total;
      const topic = state.encTopics[state.encIndex];

      setText(els.encCounter, `${state.encIndex + 1} / ${total}`);
      setText(els.encTopicTag, topic.tag || 'Budaya Minang');
      setText(els.encTopicTitle, topic.title);
      setText(els.encTopicDesc, topic.description);

      if (els.encTopicFact) {
        els.encTopicFact.textContent = topic.fact ? `Fakta Budaya: ${topic.fact}` : '';
        els.encTopicFact.hidden = !topic.fact;
      }

      if (els.btnEncDeleteCustom) {
        els.btnEncDeleteCustom.hidden = !topic.custom;
      }

      if (els.encDots) {
        els.encDots.innerHTML = '';
        state.encTopics.forEach((item, i) => {
          const dot = doc.createElement('button');
          dot.type = 'button';
          dot.className = i === state.encIndex ? 'enc-dot active' : 'enc-dot';
          dot.title = `${i + 1}. ${item.title}`;
          dot.addEventListener('click', () => renderEncyclopediaTopic(i));
          els.encDots.appendChild(dot);
        });
      }

      if (els.encImage) {
        const fallbackUrl = buildMarawaFallbackSvg(topic.title, topic.tag);
        const showCustomBadge = () => {
          if (!els.encImageBadge) return;
          if (topic.custom) {
            els.encImageBadge.hidden = false;
            setText(els.encImageBadge, 'Gambar Kustom');
          } else {
            els.encImageBadge.hidden = true;
            setText(els.encImageBadge, '');
          }
        };
        if (!topic.image || !isSafeImageSrc(topic.image)) {
          els.encImage.onload = null;
          els.encImage.onerror = null;
          els.encImage.alt = topic.title;
          els.encImage.src = fallbackUrl;
          if (els.encImageBadge) els.encImageBadge.hidden = false;
          setText(els.encImageBadge, 'Ilustrasi Marawa');
        } else {
          showCustomBadge();
          els.encImage.onload = () => {
            showCustomBadge();
          };
          els.encImage.onerror = () => {
            els.encImage.onload = null;
            els.encImage.onerror = null;
            els.encImage.src = fallbackUrl;
            if (els.encImageBadge) els.encImageBadge.hidden = false;
            setText(els.encImageBadge, 'Ilustrasi Marawa');
          };
          els.encImage.alt = topic.title;
          els.encImage.src = topic.image;
        }
      }
    }

    // ----------------------------------------------------------------------
    // Event Bindings (Keyboard, Touch Mobile, Pointer, Modals)
    // ----------------------------------------------------------------------
    function triggerPrimaryRaceAction(sourceIsPointer = false) {
      if (state.activeScreen !== 'race' || !state.engine) return false;
      const now = Date.now();
      if (sourceIsPointer) {
        state.lastTouchFlapTs = now;
      } else if (now - state.lastTouchFlapTs < 280) {
        return false;
      }
      ensureAudioUnlocked();
      const res = state.engine.handlePrimaryInput();
      if (res && res.ok) {
        updateRaceHud(state.engine.getSnapshot());
      }
      return Boolean(res && res.ok);
    }

    function triggerTurboRaceAction(sourceIsPointer = false) {
      if (state.activeScreen !== 'race' || !state.engine) return false;
      const now = Date.now();
      if (sourceIsPointer) {
        state.lastTouchTurboTs = now;
      } else if (now - state.lastTouchTurboTs < 280) {
        return false;
      }
      ensureAudioUnlocked();
      const res = state.engine.activateTurbo();
      if (res && res.ok) {
        updateRaceHud(state.engine.getSnapshot());
      }
      return Boolean(res && res.ok);
    }

    function bindEvents() {
      if (els.prepForm) {
        els.prepForm.addEventListener('submit', handleRacikSubmit);
      }

      if (els.inputRecipe) {
        els.inputRecipe.addEventListener('input', () => {
          els.inputRecipe.classList.remove('is-invalid');
        });
      }

      doc.querySelectorAll('.chip[data-recipe]').forEach((chip) => {
        chip.addEventListener('click', () => {
          const val = chip.getAttribute('data-recipe');
          if (val && els.inputRecipe) {
            els.inputRecipe.value = val;
            els.inputRecipe.classList.remove('is-invalid');
          }
        });
      });

      if (els.btnVoiceRecipe) {
        els.btnVoiceRecipe.addEventListener('click', toggleRecipeVoice);
      }

      if (els.btnStartRace) {
        els.btnStartRace.addEventListener('click', startRaceWithCutscene);
      }

      if (els.btnFfCutscene) {
        els.btnFfCutscene.addEventListener('click', toggleCutsceneFastForward);
      }

      if (els.btnSkipCutscene) {
        els.btnSkipCutscene.addEventListener('click', skipCutscene);
      }

      if (els.btnVoiceTurbo) {
        els.btnVoiceTurbo.addEventListener('click', toggleTurboVoice);
      }

      if (els.btnRaceRestart) {
        els.btnRaceRestart.addEventListener('click', startRace);
      }

      if (els.btnRaceBack) {
        els.btnRaceBack.addEventListener('click', () => showScreen('prep'));
      }

      if (els.btnRematch) {
        els.btnRematch.addEventListener('click', startRace);
      }

      if (els.btnReprep) {
        els.btnReprep.addEventListener('click', () => showScreen('prep'));
      }

      // Mobile touch buttons (pointerdown untuk respons instan tanpa delay 300ms)
      if (els.btnTouchFlap) {
        els.btnTouchFlap.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          triggerPrimaryRaceAction(true);
        });
        els.btnTouchFlap.addEventListener('click', () => triggerPrimaryRaceAction(false));
      }

      if (els.btnTouchTurbo) {
        els.btnTouchTurbo.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          triggerTurboRaceAction(true);
        });
        els.btnTouchTurbo.addEventListener('click', () => triggerTurboRaceAction(false));
      }

      if (els.raceCanvas) {
        els.raceCanvas.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          triggerPrimaryRaceAction(true);
        });
      }

      if (els.btnMute) {
        els.btnMute.addEventListener('click', () => {
          if (!audio) return;
          const muted = audio.toggleMute();
          els.btnMute.classList.toggle('is-muted', muted);
          if (els.muteLabel) {
            els.muteLabel.textContent = muted ? 'Bisu' : 'Suara';
          } else {
            els.btnMute.textContent = muted ? 'Bisu' : 'Suara';
          }
          els.btnMute.title = muted ? 'Suara Mati — Klik untuk Aktifkan' : 'Suara Aktif — Klik untuk Mute';
          if (!muted) {
            ensureAudioUnlocked();
            playAudioSafe('playQuack');
            if (state.activeScreen === 'race') {
              playAudioSafe('startRaceBgm');
            } else {
              syncMenuBgm();
            }
          }
        });
      }

      if (audio && typeof audio.setShoutListener === 'function') {
        audio.setShoutListener((shout) => {
          if (!els.crowdShoutPill || state.activeScreen !== 'race' || !shout || !shout.displayText) return;
          els.crowdShoutPill.textContent = `"${shout.displayText}"`;
          els.crowdShoutPill.hidden = false;
          if (state.shoutHideTimer) clearTimeout(state.shoutHideTimer);
          state.shoutHideTimer = setTimeout(() => {
            if (els.crowdShoutPill) els.crowdShoutPill.hidden = true;
            state.shoutHideTimer = null;
          }, 2800);
        });
      }

      // Pastikan Web Audio AudioContext terbuka & musik menu berputar saat interaksi pertama
      if (scope && typeof scope.addEventListener === 'function') {
        const unlockOnGesture = () => {
          ensureAudioUnlocked();
          const mutedNow = audio && typeof audio.isMuted === 'function' && audio.isMuted();
          const alreadyPlaying = audio && typeof audio.isMenuBgmPlaying === 'function' && audio.isMenuBgmPlaying();
          if (!mutedNow && shouldPlayMenuBgm() && !alreadyPlaying) {
            playAudioSafe('startMenuBgm');
          }
        };
        scope.addEventListener('pointerdown', unlockOnGesture, { passive: true });
        scope.addEventListener('keydown', unlockOnGesture);
      }

      if (doc && typeof doc.addEventListener === 'function') {
        let lastPointerButtonTs = 0;
        const resolveUiButton = (e) => {
          const target = e && e.target;
          const btn =
            target && typeof target.closest === 'function'
              ? target.closest('button, [role="button"]')
              : null;
          if (!btn || btn.disabled) return null;
          if (btn.id === 'btn-touch-flap' || btn.id === 'btn-touch-turbo') return null;
          return btn;
        };

        // Respons instan saat tombol ditekan (mouse / sentuh) sebelum DOM/modal berubah
        doc.addEventListener(
          'pointerdown',
          (e) => {
            const btn = resolveUiButton(e);
            if (!btn || btn.id === 'btn-mute') return;
            lastPointerButtonTs = Date.now();
            if (audio && typeof audio.isMuted === 'function' && audio.isMuted()) return;
            ensureAudioUnlocked();
            playAudioSafe('playClick');
          },
          true
        );

        // Aktivasi keyboard (Enter/Spasi), tombol #btn-mute (setelah status mute diperbarui), dan fallback klik
        doc.addEventListener('click', (e) => {
          const btn = resolveUiButton(e);
          if (!btn) return;
          if (btn.id !== 'btn-mute' && e && Number(e.detail) > 0 && Date.now() - lastPointerButtonTs < 650) {
            return;
          }
          if (audio && typeof audio.isMuted === 'function' && audio.isMuted()) return;
          ensureAudioUnlocked();
          playAudioSafe('playClick');
        });
      }

      // Home & Topbar navigation
      if (els.btnHomeEnter) {
        els.btnHomeEnter.addEventListener('click', enterGameFromHome);
      }
      if (els.btnHowtoPlay) {
        els.btnHowtoPlay.addEventListener('click', enterGameFromHome);
      }
      if (els.btnHomeExit) {
        els.btnHomeExit.addEventListener('click', () => setHomeView('confirm'));
      }
      if (els.btnExitCancel) {
        els.btnExitCancel.addEventListener('click', () => setHomeView('main'));
      }
      if (els.btnExitConfirm) {
        els.btnExitConfirm.addEventListener('click', confirmExitGame);
      }
      if (els.btnExitReenter) {
        els.btnExitReenter.addEventListener('click', () => {
          setHomeView('main');
          syncMenuBgm();
        });
      }
      if (els.btnHomeHowto) {
        els.btnHomeHowto.addEventListener('click', () => openModal(els.modalHowto));
      }
      if (els.btnHomeLeaderboard) {
        els.btnHomeLeaderboard.addEventListener('click', async () => {
          openModal(els.modalLeaderboard);
          await refreshLeaderboardModal();
        });
      }
      if (els.btnHomeEncyclopedia) {
        els.btnHomeEncyclopedia.addEventListener('click', () => {
          toggleEncAddPanel(false);
          renderEncyclopediaTopic(state.encIndex);
          openModal(els.modalEncyclopedia);
        });
      }
      const goHome = () => {
        closeAllModals();
        showScreen('home');
      };
      if (els.btnTopbarHome) {
        els.btnTopbarHome.addEventListener('click', goHome);
      }
      if (els.btnBrandHome) {
        els.btnBrandHome.addEventListener('click', goHome);
        els.btnBrandHome.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            goHome();
          }
        });
      }

      // Modal triggers
      if (els.btnOpenJson) {
        els.btnOpenJson.addEventListener('click', () => {
          renderJsonInspector('racik');
          openModal(els.modalJson);
        });
      }
      if (els.btnPodiumJson) {
        els.btnPodiumJson.addEventListener('click', () => {
          renderJsonInspector('komentator');
          openModal(els.modalJson);
        });
      }
      if (els.btnCopyJson) {
        els.btnCopyJson.addEventListener('click', copyInspectorJson);
      }
      doc.querySelectorAll('[data-json-tab]').forEach((btn) => {
        btn.addEventListener('click', () => renderJsonInspector(btn.getAttribute('data-json-tab')));
      });

      if (els.btnOpenLeaderboard) {
        els.btnOpenLeaderboard.addEventListener('click', async () => {
          openModal(els.modalLeaderboard);
          await refreshLeaderboardModal();
        });
      }
      if (els.btnRefreshLeaderboard) {
        els.btnRefreshLeaderboard.addEventListener('click', refreshLeaderboardModal);
      }

      if (els.btnOpenEncyclopedia) {
        els.btnOpenEncyclopedia.addEventListener('click', () => {
          toggleEncAddPanel(false);
          renderEncyclopediaTopic(state.encIndex);
          openModal(els.modalEncyclopedia);
        });
      }
      if (els.btnEncPrev) {
        els.btnEncPrev.addEventListener('click', () => renderEncyclopediaTopic(state.encIndex - 1));
      }
      if (els.btnEncNext) {
        els.btnEncNext.addEventListener('click', () => renderEncyclopediaTopic(state.encIndex + 1));
      }
      if (els.btnEncToggleAdd) {
        els.btnEncToggleAdd.addEventListener('click', () => toggleEncAddPanel());
      }
      if (els.btnEncCancel) {
        els.btnEncCancel.addEventListener('click', () => toggleEncAddPanel(false));
      }
      if (els.btnEncDeleteCustom) {
        els.btnEncDeleteCustom.addEventListener('click', deleteCurrentCustomTopic);
      }
      if (els.encAddForm) {
        els.encAddForm.addEventListener('submit', handleEncAddSubmit);
      }
      if (els.encDropzone && els.encInputFile) {
        els.encDropzone.addEventListener('click', () => {
          if (typeof els.encInputFile.click === 'function') els.encInputFile.click();
        });
        els.encDropzone.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            if (typeof els.encInputFile.click === 'function') els.encInputFile.click();
          }
        });
        els.encDropzone.addEventListener('dragover', (e) => {
          e.preventDefault();
          els.encDropzone.classList.add('drag-over');
        });
        els.encDropzone.addEventListener('dragleave', () => {
          els.encDropzone.classList.remove('drag-over');
        });
        els.encDropzone.addEventListener('drop', (e) => {
          e.preventDefault();
          els.encDropzone.classList.remove('drag-over');
          const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
          if (file) handleEncImageFile(file);
        });
        els.encInputFile.addEventListener('change', () => {
          const file = els.encInputFile.files && els.encInputFile.files[0];
          if (file) handleEncImageFile(file);
        });
      }
      if (els.encInputUrl) {
        els.encInputUrl.addEventListener('input', () => {
          const val = els.encInputUrl.value.trim();
          state.pendingUploadDataUrl = '';
          if (val) {
            updateEncyclopediaPreview(val, (els.encInputTitle && els.encInputTitle.value.trim()) || 'URL Gambar');
            setText(els.encUploadStatus, isSafeImageSrc(val) ? 'Pratinjau URL gambar dimuat.' : 'URL harus diawali https:// atau /');
          } else {
            updateEncyclopediaPreview('', 'Info Baru');
            setText(els.encUploadStatus, 'Belum ada gambar dipilih (akan memakai ilustrasi Marawa jika kosong).');
          }
        });
      }

      doc.querySelectorAll('[data-close-modal]').forEach((btn) => {
        btn.addEventListener('click', closeAllModals);
      });
      if (els.modalBackdrop) {
        els.modalBackdrop.addEventListener('click', (e) => {
          if (e.target === els.modalBackdrop) closeAllModals();
        });
      }

      // Keyboard controls
      if (scope && typeof scope.addEventListener === 'function') {
        scope.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') {
            if (state.cutsceneActive) {
              skipCutscene();
              return;
            }
            if (state.activeModal) {
              closeAllModals();
            } else if (state.activeScreen === 'home' && state.homeView === 'confirm') {
              setHomeView('main');
            }
            return;
          }
          if (state.cutsceneActive) return;
          if (state.activeModal === 'modal-encyclopedia') {
            const targetTag = e.target && e.target.tagName ? String(e.target.tagName).toUpperCase() : '';
            if (targetTag !== 'INPUT' && targetTag !== 'TEXTAREA') {
              if (e.key === 'ArrowLeft') renderEncyclopediaTopic(state.encIndex - 1);
              else if (e.key === 'ArrowRight') renderEncyclopediaTopic(state.encIndex + 1);
            }
            return;
          }
          if (state.activeScreen === 'home' && !state.activeModal && state.homeView === 'main' && e.key === 'Enter') {
            const targetTag = e.target && e.target.tagName ? String(e.target.tagName).toUpperCase() : '';
            if (targetTag !== 'BUTTON') {
              e.preventDefault();
              enterGameFromHome();
            }
            return;
          }
          if (state.activeScreen !== 'race') return;
          if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
            e.preventDefault();
            triggerPrimaryRaceAction(false);
          } else if (e.code === 'KeyE' || e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyT') {
            e.preventDefault();
            triggerTurboRaceAction(false);
          }
        });
      }
    }

    function init() {
      bindEvents();
      if (state.currentProfile) {
        renderProfilePreview(state.currentProfile);
      }
      showScreen('home');
      loadConfig();
      return api;
    }

    const api = {
      init,
      showScreen,
      setHomeView,
      enterGameFromHome,
      confirmExitGame,
      renderProfilePreview,
      handleRacikSubmit,
      startRace,
      startRaceWithCutscene,
      toggleCutsceneFastForward,
      skipCutscene,
      updateRaceHud,
      showPodium,
      toggleRecipeVoice,
      stopRecipeVoice,
      toggleTurboVoice,
      stopTurboVoice,
      processTurboTranscript,
      triggerPrimaryRaceAction,
      triggerTurboRaceAction,
      openModal,
      closeAllModals,
      renderJsonInspector,
      copyInspectorJson,
      refreshLeaderboardModal,
      renderEncyclopediaTopic,
      toggleEncAddPanel,
      handleEncImageFile,
      handleEncAddSubmit,
      deleteCurrentCustomTopic,
      getState: () => ({ ...state }),
    };

    return api;
  }

  // Auto-boot in browser when DOM is ready
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const boot = () => {
      const controller = createAppController();
      if (controller) {
        controller.init();
        window.PacuItiak = window.PacuItiak || {};
        window.PacuItiak.app = controller;
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', boot);
    } else {
      boot();
    }
  }

  return {
    createAppController,
    buildMarawaFallbackSvg,
    isSafeImageSrc,
    VOICE_TURBO_PATTERN,
    ENCYCLOPEDIA_TOPICS,
  };
});
