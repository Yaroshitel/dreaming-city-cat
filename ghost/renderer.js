(() => {
  const GHOST_SCANS = [
    { zone: 'Tower Courtyard', loot: "Traveler's Chosen", type: 'Last City Telemetry' },
    { zone: 'The Last City', loot: 'Red War Archive', type: 'Vanguard Signal' },
    { zone: 'EDZ — Trostland', loot: 'Shard of the Traveler', type: 'Light Echo' },
    { zone: 'Cosmodrome — The Divide', loot: 'Khvostov 7G-02', type: 'Golden Age Relic' },
    { zone: 'The Moon — Sanctuary', loot: 'K1 Anomaly Log', type: 'Lunar Telemetry' },
    { zone: "Nessus — Watcher's Grave", loot: 'Exodus Black Core', type: 'Failsafe Fragment' },
    { zone: 'Europa — Eventide Ruins', loot: 'Clovis Bray Exo Log', type: 'Deep Stone Signal' },
    { zone: 'Dreaming City — Divalian Mists', loot: 'Awoken Watchtower', type: 'Reef Resonance' },
    { zone: 'The Pale Heart', loot: 'Ghost Stories', type: 'Guardian Triumph Emblem' }
  ];

  const STORAGE_KEY = 'last_city_ghost_save_v1';

  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
    } catch {
      return {};
    }
  })();

  const state = {
    shell: ['lastcity', 'damaged', 'icongold', 'generalist'].includes(saved.shell) ? saved.shell : 'lastcity',
    scale: typeof saved.scale === 'number' ? saved.scale : 1.0,
    soundEnabled: saved.soundEnabled !== false,
    unlockedScans: Array.isArray(saved.unlockedScans) ? saved.unlockedScans : [],
    scanCharges: typeof saved.scanCharges === 'number' ? saved.scanCharges : 1,
    lightCharge: typeof saved.lightCharge === 'number' ? saved.lightCharge : 0,

    hoveringGhost: false,
    pointerDown: false,
    isDragging: false,
    downScreenX: 0,
    downScreenY: 0,
    lastScreenX: 0,
    lastScreenY: 0,
    lastClientX: 130,
    lastClientY: 152,
    cursorX: 130,
    cursorY: 152,

    hoverPhase: 0,
    shellSpin: 0,
    shellSpinVel: 0,
    diagCounterSpin: 0,
    humIntensity: 0,
    petWarmup: 0,
    lastStrokeAt: -10,

    tiltAngle: 0,
    lookX: 0,
    lookY: 0,
    bobBounce: 0,
    blinkTimer: 4.2,
    blinkAmount: 0,
    scanPulse: 0,
    opticFlicker: 1.0
  };

  function getSnapshot() {
    return {
      shell: state.shell,
      scale: state.scale,
      soundEnabled: state.soundEnabled,
      unlockedScans: state.unlockedScans,
      scanCharges: state.scanCharges,
      lightCharge: state.lightCharge
    };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(getSnapshot()));
    } catch {}
  }

  const canvas = document.getElementById('ghost-canvas');
  const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  const hitbox = document.getElementById('ghost-hitbox');

  const audio = new window.LastCityGhostAudio();
  audio.enabled = state.soundEnabled;

  const CW = 260;
  const CH = 310;
  const CENTER_X = 130;
  const CENTER_Y = 148;

  function setupCanvas() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = CW * dpr;
    canvas.height = CH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  setupCanvas();

  const lightMotes = [];

  function syncHitboxAndRects() {
    const effScale = state.scale * 1.15;
    const size = Math.round(126 * effScale);
    const left = Math.round(CENTER_X - size / 2);
    const top = Math.round(CENTER_Y - size / 2);

    hitbox.style.left = `${left}px`;
    hitbox.style.top = `${top}px`;
    hitbox.style.width = `${size}px`;
    hitbox.style.height = `${size}px`;

    const rects = [{ x: left - 6, y: top - 6, w: size + 12, h: size + 12 }];
    if (window.desktopPet) {
      window.desktopPet.setInteractiveRects(rects, state.isDragging);
    }
  }

  function syncMenu() {
    syncHitboxAndRects();
    if (window.desktopPet) {
      window.desktopPet.syncMenuState(getSnapshot());
    }
  }
  syncMenu();

  function showToast(title, sub, icon = '◈') {
    if (window.desktopPet) {
      window.desktopPet.showToastWindow({ title, sub, icon });
    }
  }

  let loopTimer = null;
  let lastNow = performance.now();

  function wakeLoop() {
    if (loopTimer !== null) {
      clearTimeout(loopTimer);
      loopTimer = null;
      tick(performance.now());
    }
  }

  function spawnMotes(count, color = 'cyan') {
    for (let i = 0; i < count; i++) {
      lightMotes.push({
        x: CENTER_X + (Math.random() - 0.5) * 76,
        y: CENTER_Y + (Math.random() - 0.5) * 66,
        vx: (Math.random() - 0.5) * 14,
        vy: -16 - Math.random() * 20,
        r: 1.1 + Math.random() * 1.6,
        life: 1.0,
        color
      });
    }
  }

  function interactGhost(moveDist, isClick = false) {
    if (!isClick && moveDist < 1.5) return;

    if (isClick) {
      audio.playChirp(0.97 + Math.random() * 0.06);
      state.shellSpinVel = Math.max(state.shellSpinVel, 4.6);
      state.bobBounce = 1.0;
      spawnMotes(4, 'cyan');
    } else {
      state.lastStrokeAt = performance.now() / 1000;
    }

    const prevCharges = state.scanCharges;
    const prevStep = Math.floor(state.lightCharge / 5);
    state.lightCharge += isClick ? 6 : Math.min(2.0, moveDist * 0.075);
    if (state.lightCharge >= 100) {
      state.lightCharge -= 100;
      state.scanCharges += 1;
      if (prevCharges === 0) {
        showToast('Light Charged', 'Ghost Scan Ready • Right-click to deploy', '✦');
      }
      saveState();
      syncMenu();
    } else if (Math.floor(state.lightCharge / 5) !== prevStep) {
      if (window.desktopPet) window.desktopPet.syncMenuState(getSnapshot());
    }
  }

  hitbox.addEventListener('mouseenter', () => {
    state.hoveringGhost = true;
    wakeLoop();
  });

  hitbox.addEventListener('mouseleave', () => {
    if (!state.isDragging) {
      state.hoveringGhost = false;
    }
  });

  window.addEventListener('mousemove', (e) => {
    const moveDist = Math.hypot(e.clientX - state.lastClientX, e.clientY - state.lastClientY);
    state.lastClientX = e.clientX;
    state.lastClientY = e.clientY;
    state.cursorX = e.clientX;
    state.cursorY = e.clientY;

    if (state.pointerDown) {
      const dragDist = Math.hypot(e.screenX - state.downScreenX, e.screenY - state.downScreenY);
      if (!state.isDragging && dragDist > 7) {
        state.isDragging = true;
        syncHitboxAndRects();
      }
      if (state.isDragging) {
        const dx = e.screenX - state.lastScreenX;
        const dy = e.screenY - state.lastScreenY;
        state.lastScreenX = e.screenX;
        state.lastScreenY = e.screenY;
        if ((dx !== 0 || dy !== 0) && window.desktopPet) {
          window.desktopPet.moveWindowBy(dx, dy);
        }
        return;
      }
    }

    if (state.hoveringGhost && !state.pointerDown) {
      interactGhost(moveDist, false);
    }
  });

  hitbox.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    audio.ensureContext();
    state.pointerDown = true;
    state.isDragging = false;
    state.downScreenX = e.screenX;
    state.downScreenY = e.screenY;
    state.lastScreenX = e.screenX;
    state.lastScreenY = e.screenY;
  });

  window.addEventListener('mouseup', (e) => {
    if (!state.pointerDown) return;
    const wasDragging = state.isDragging;
    state.pointerDown = false;
    state.isDragging = false;
    syncHitboxAndRects();

    if (!wasDragging && e.button === 0 && state.hoveringGhost) {
      interactGhost(0, true);
    }
    saveState();
  });

  window.addEventListener('blur', () => {
    if (state.pointerDown || state.isDragging) {
      state.pointerDown = false;
      state.isDragging = false;
      syncHitboxAndRects();
    }
  });

  hitbox.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    audio.ensureContext();
    if (window.desktopPet) {
      window.desktopPet.toggleMenuWindow(getSnapshot());
    }
  });

  function deployGhostScan() {
    audio.ensureContext();
    if (state.scanCharges <= 0) {
      audio.playChirp(0.88);
      showToast('Recharging Light', `Hover/click Ghost to charge (${Math.floor(state.lightCharge)}%)`, '✧');
      return;
    }

    state.scanCharges -= 1;
    state.scanPulse = 1.0;
    state.shellSpinVel = 7.2;
    audio.playScanChime();
    spawnMotes(12, 'gold');

    const idx = state.unlockedScans.length;
    if (idx < GHOST_SCANS.length) {
      const item = GHOST_SCANS[idx];
      state.unlockedScans.push(idx);
      if (state.unlockedScans.length === 9) {
        setTimeout(() => audio.playTriumphFanfare(), 380);
        showToast('Ghost Stories (9/9)', 'Triumph Complete • Guardian Companion', '♛');
      } else {
        showToast(item.loot, `${item.zone} (${state.unlockedScans.length} / 9)`, '◈');
      }
    } else {
      const pick = GHOST_SCANS[Math.floor(Math.random() * 8)];
      showToast(pick.loot, pick.type, '◈');
    }

    saveState();
    syncMenu();
    wakeLoop();
  }

  // ============================================================================
  // SHELL PALETTES (Default: authentic Destiny 2 Red War Last City Shell)
  // ============================================================================
  const SHELLS = {
    lastcity: {
      plateLit: '#f5f4f0',
      plateMid: '#d9d8d2',
      plateDark: '#a5a7ad',
      plateEdge: '#3e424d',
      accentLit: '#d83b31',   // Iconic Last City Shell crimson red
      accentDark: '#9e211a',
      trimDark: '#262a34',
      coreLit: '#424756',
      coreMid: '#232732',
      coreDeep: '#101218',
      eyeCenter: '#f2feff',
      eyeMid: '#5cd4ff',
      eyeEdge: '#1576cc',
      eyeGlow: 'rgba(84, 212, 255, 0.34)',
      damaged: false
    },
    damaged: {
      plateLit: '#dcd8cf',
      plateMid: '#b5b1a8',
      plateDark: '#7b7874',
      plateEdge: '#2c2c30',
      accentLit: '#b6392f',   // Weathered Red War crimson
      accentDark: '#78201a',
      trimDark: '#1c1d22',
      coreLit: '#3a3c44',
      coreMid: '#1d1f26',
      coreDeep: '#0d0e12',
      eyeCenter: '#e2f9ff',
      eyeMid: '#4ebce8',
      eyeEdge: '#125a9c',
      eyeGlow: 'rgba(72, 188, 240, 0.28)',
      damaged: true
    },
    icongold: {
      plateLit: '#f6f4ee',
      plateMid: '#dbd8cf',
      plateDark: '#a8a69f',
      plateEdge: '#44413a',
      accentLit: '#e3b23c',   // Playful nod to the legendary Last City Shell gold inventory icon
      accentDark: '#ab7c1c',
      trimDark: '#2a2b32',
      coreLit: '#454854',
      coreMid: '#242730',
      coreDeep: '#111319',
      eyeCenter: '#f2feff',
      eyeMid: '#66d8ff',
      eyeEdge: '#1c80d4',
      eyeGlow: 'rgba(104, 218, 255, 0.36)',
      damaged: false
    },
    generalist: {
      plateLit: '#f2f4f8',
      plateMid: '#cfd5df',
      plateDark: '#96a0b0',
      plateEdge: '#363d4a',
      accentLit: '#d8702c',   // Classic Vanguard orange & slate-titanium
      accentDark: '#994717',
      trimDark: '#28303d',
      coreLit: '#434b5c',
      coreMid: '#222834',
      coreDeep: '#10141c',
      eyeCenter: '#f0feff',
      eyeMid: '#58d0ff',
      eyeEdge: '#176fc2',
      eyeGlow: 'rgba(84, 208, 255, 0.34)',
      damaged: false
    }
  };

  // ============================================================================
  // PRE-ALLOCATED STATIC PATHS (Zero per-frame GC churn)
  // ============================================================================
  const STATIC_PATHS = (() => {
    // Cardinal armor blade pointing along +X (reused at 0, 90, 180, 270 deg)
    const cardinalFull = new Path2D();
    cardinalFull.moveTo(24, -12.5);
    cardinalFull.lineTo(43.5, -16.8);
    cardinalFull.lineTo(62.5, 0);
    cardinalFull.lineTo(43.5, 16.8);
    cardinalFull.lineTo(24, 12.5);
    cardinalFull.lineTo(27.5, 0);
    cardinalFull.closePath();

    const cardinalTopFacet = new Path2D();
    cardinalTopFacet.moveTo(27.5, 0);
    cardinalTopFacet.lineTo(24, -12.5);
    cardinalTopFacet.lineTo(43.5, -16.8);
    cardinalTopFacet.lineTo(62.5, 0);
    cardinalTopFacet.closePath();

    const cardinalBotFacet = new Path2D();
    cardinalBotFacet.moveTo(27.5, 0);
    cardinalBotFacet.lineTo(62.5, 0);
    cardinalBotFacet.lineTo(43.5, 16.8);
    cardinalBotFacet.lineTo(24, 12.5);
    cardinalBotFacet.closePath();

    // Last City crimson chevron band across the cardinal blade
    const cardinalStripeTop = new Path2D();
    cardinalStripeTop.moveTo(35.5, -15.4);
    cardinalStripeTop.lineTo(46.5, -14.2);
    cardinalStripeTop.lineTo(52.5, 0);
    cardinalStripeTop.lineTo(41.5, 0);
    cardinalStripeTop.closePath();

    const cardinalStripeBot = new Path2D();
    cardinalStripeBot.moveTo(41.5, 0);
    cardinalStripeBot.lineTo(52.5, 0);
    cardinalStripeBot.lineTo(46.5, 14.2);
    cardinalStripeBot.lineTo(35.5, 15.4);
    cardinalStripeBot.closePath();

    // Inner dark technical collar seam on cardinal blade
    const cardinalTrim = new Path2D();
    cardinalTrim.moveTo(25.2, -10.5);
    cardinalTrim.lineTo(31.2, -12.2);
    cardinalTrim.lineTo(33.2, 0);
    cardinalTrim.lineTo(31.2, 12.2);
    cardinalTrim.lineTo(25.2, 10.5);
    cardinalTrim.lineTo(27.5, 0);
    cardinalTrim.closePath();

    // Connecting mechanical strut behind cardinal blade
    const cardinalStrut = new Path2D();
    cardinalStrut.moveTo(16, -6.5);
    cardinalStrut.lineTo(29, -8.5);
    cardinalStrut.lineTo(29, 8.5);
    cardinalStrut.lineTo(16, 6.5);
    cardinalStrut.closePath();

    // Diagonal corner wedge pointing along +X (reused at 45, 135, 225, 315 deg)
    const diagFull = new Path2D();
    diagFull.moveTo(24.5, -8.5);
    diagFull.lineTo(37.5, -10.5);
    diagFull.lineTo(48.5, 0);
    diagFull.lineTo(37.5, 10.5);
    diagFull.lineTo(24.5, 8.5);
    diagFull.lineTo(26.8, 0);
    diagFull.closePath();

    const diagTopFacet = new Path2D();
    diagTopFacet.moveTo(26.8, 0);
    diagTopFacet.lineTo(24.5, -8.5);
    diagTopFacet.lineTo(37.5, -10.5);
    diagTopFacet.lineTo(48.5, 0);
    diagTopFacet.closePath();

    const diagBotFacet = new Path2D();
    diagBotFacet.moveTo(26.8, 0);
    diagBotFacet.lineTo(48.5, 0);
    diagBotFacet.lineTo(37.5, 10.5);
    diagBotFacet.lineTo(24.5, 8.5);
    diagBotFacet.closePath();

    const diagAccentTip = new Path2D();
    diagAccentTip.moveTo(39.0, -9.2);
    diagAccentTip.lineTo(48.5, 0);
    diagAccentTip.lineTo(39.0, 9.2);
    diagAccentTip.lineTo(36.2, 0);
    diagAccentTip.closePath();

    // Subtle battle-damage crack overlay for Damaged Last City Shell
    const damageCrack = new Path2D();
    damageCrack.moveTo(31, -8);
    damageCrack.lineTo(38, -3);
    damageCrack.lineTo(43, -6);
    damageCrack.moveTo(38, -3);
    damageCrack.lineTo(46, 4);

    return {
      cardinalFull,
      cardinalTopFacet,
      cardinalBotFacet,
      cardinalStripeTop,
      cardinalStripeBot,
      cardinalTrim,
      cardinalStrut,
      diagFull,
      diagTopFacet,
      diagBotFacet,
      diagAccentTip,
      damageCrack
    };
  })();

  let gradCacheShell = null;
  let grads = null;

  function ensureGradients(shellKey) {
    if (gradCacheShell === shellKey && grads) return grads;
    gradCacheShell = shellKey;
    const pal = SHELLS[shellKey] || SHELLS.lastcity;

    const shadow = ctx.createRadialGradient(0, 0, 4, 0, 0, 44);
    shadow.addColorStop(0, 'rgba(8, 14, 24, 0.34)');
    shadow.addColorStop(0.58, 'rgba(14, 26, 42, 0.12)');
    shadow.addColorStop(1, 'rgba(8, 14, 24, 0)');

    const coreSphere = ctx.createRadialGradient(-7, -8, 2, 0, 0, 25);
    coreSphere.addColorStop(0, pal.coreLit);
    coreSphere.addColorStop(0.55, pal.coreMid);
    coreSphere.addColorStop(1, pal.coreDeep);

    const opticIris = ctx.createRadialGradient(-1.5, -1.5, 1, 0, 0, 11.2);
    opticIris.addColorStop(0, pal.eyeCenter);
    opticIris.addColorStop(0.45, pal.eyeMid);
    opticIris.addColorStop(1, pal.eyeEdge);

    const opticHalo = ctx.createRadialGradient(0, 0, 3, 0, 0, 21);
    opticHalo.addColorStop(0, pal.eyeGlow);
    opticHalo.addColorStop(1, 'rgba(0, 0, 0, 0)');

    const plateTop = ctx.createLinearGradient(24, -17, 62, 0);
    plateTop.addColorStop(0, pal.plateLit);
    plateTop.addColorStop(1, pal.plateMid);

    const plateBot = ctx.createLinearGradient(24, 0, 62, 17);
    plateBot.addColorStop(0, pal.plateMid);
    plateBot.addColorStop(1, pal.plateDark);

    const scanCone = ctx.createLinearGradient(0, 0, 0, 105);
    scanCone.addColorStop(0, 'rgba(92, 218, 255, 0.42)');
    scanCone.addColorStop(0.55, 'rgba(92, 218, 255, 0.14)');
    scanCone.addColorStop(1, 'rgba(92, 218, 255, 0)');

    grads = {
      pal,
      shadow,
      coreSphere,
      opticIris,
      opticHalo,
      plateTop,
      plateBot,
      scanCone
    };
    return grads;
  }

  if (window.desktopPet) {
    window.desktopPet.onCommand((action, payload) => {
      if (action === 'deploy-scan') {
        deployGhostScan();
      } else if (action === 'chirp-burst') {
        interactGhost(0, true);
      } else if (action === 'set-shell') {
        state.shell = payload;
        saveState();
        syncMenu();
        wakeLoop();
      } else if (action === 'set-scale') {
        state.scale = payload;
        saveState();
        syncMenu();
        wakeLoop();
      } else if (action === 'toggle-sound') {
        state.soundEnabled = !state.soundEnabled;
        audio.enabled = state.soundEnabled;
        if (state.soundEnabled) audio.playChirp(1.0);
        saveState();
        syncMenu();
      } else if (action === 'open-menu') {
        window.desktopPet.toggleMenuWindow(getSnapshot());
      }
    });
  }

  function renderGhost(time, dt) {
    ctx.clearRect(0, 0, CW, CH);
    const g = ensureGradients(state.shell);
    const pal = g.pal;
    const effScale = state.scale * 1.15;

    const bobY = Math.sin(state.hoverPhase) * (5.2 + state.humIntensity * 2.2) - state.bobBounce * 7.5;
    const bobScale = 1 - Math.sin(state.hoverPhase) * 0.04;

    // 1. Soft hovering ground shadow below Ghost
    ctx.save();
    ctx.translate(CENTER_X, CENTER_Y + 86 * effScale);
    ctx.scale(effScale * bobScale, effScale * 0.24 * bobScale);
    ctx.fillStyle = g.shadow;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Main Ghost assembly
    ctx.save();
    ctx.translate(CENTER_X + state.lookX * 2.4, CENTER_Y + bobY + state.lookY * 2.0);
    ctx.scale(effScale, effScale);
    ctx.rotate(state.tiltAngle);

    // 2. Holographic scan projection cone (during Deploy Ghost Scan)
    if (state.scanPulse > 0.02) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, state.scanPulse * 1.3);
      ctx.fillStyle = g.scanCone;
      ctx.beginPath();
      ctx.moveTo(-10, 12);
      ctx.lineTo(10, 12);
      ctx.lineTo(54, 108);
      ctx.lineTo(-54, 108);
      ctx.closePath();
      ctx.fill();

      // Expanding telemetry scan ring
      const ringR = 30 + (1 - state.scanPulse) * 46;
      ctx.strokeStyle = `rgba(115, 228, 255, ${state.scanPulse * 0.72})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 3. Subtle ambient Traveler Light aura when resonating or scan is ready
    if (state.humIntensity > 0.02 || state.scanPulse > 0.02) {
      const auraAlpha = Math.max(state.humIntensity * 0.28, state.scanPulse * 0.42);
      ctx.fillStyle = `rgba(90, 218, 255, ${auraAlpha})`;
      ctx.beginPath();
      ctx.arc(0, 0, 44 + state.humIntensity * 6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Shell breathing / expansion outward during hum or scan
    const expand = Math.sin(state.hoverPhase * 1.5) * 0.8 + state.humIntensity * 4.2 + state.scanPulse * 5.2;
    const shellShiftX = state.lookX * 1.6;
    const shellShiftY = state.lookY * 1.4;

    // 4. Diagonal Corner Wedges (45, 135, 225, 315 deg — subtle elastic lag behind cardinal spin)
    ctx.save();
    ctx.translate(-shellShiftX * 0.35, -shellShiftY * 0.35);
    ctx.rotate(state.shellSpin + state.diagCounterSpin);

    for (let i = 0; i < 4; i++) {
      const angle = (Math.PI / 4) + i * (Math.PI / 2);
      const isDamagedCorner = pal.damaged && i === 0;
      ctx.save();
      ctx.rotate(angle + (isDamagedCorner ? 0.14 : 0));
      ctx.translate(expand * 0.75 + (isDamagedCorner ? 2.5 : 0), isDamagedCorner ? -1.5 : 0);

      // Subtle dark rear bevel drop
      ctx.fillStyle = 'rgba(10, 12, 18, 0.38)';
      ctx.save();
      ctx.translate(1.2, 1.5);
      ctx.fill(STATIC_PATHS.diagFull);
      ctx.restore();

      ctx.fillStyle = g.plateTop;
      ctx.fill(STATIC_PATHS.diagTopFacet);
      ctx.fillStyle = g.plateBot;
      ctx.fill(STATIC_PATHS.diagBotFacet);

      // Crimson / variant tip accent on diagonal corners
      ctx.save();
      ctx.clip(STATIC_PATHS.diagFull);
      ctx.fillStyle = pal.accentDark;
      ctx.fill(STATIC_PATHS.diagAccentTip);
      if (isDamagedCorner) {
        ctx.fillStyle = 'rgba(20, 18, 20, 0.55)';
        ctx.fillRect(34, -12, 16, 12);
      }
      ctx.restore();

      ctx.strokeStyle = pal.plateEdge;
      ctx.lineWidth = 1.1;
      ctx.lineJoin = 'round';
      ctx.stroke(STATIC_PATHS.diagFull);

      // Center crease highlight
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(27, 0);
      ctx.lineTo(47.5, 0);
      ctx.stroke();

      ctx.restore();
    }
    ctx.restore();

    // 5. Primary 4 Cardinal Blades (Last City Shell iconic white & crimson wings)
    ctx.save();
    ctx.translate(shellShiftX * 0.45, shellShiftY * 0.45);
    ctx.rotate(state.shellSpin);

    for (let i = 0; i < 4; i++) {
      const angle = i * (Math.PI / 2);
      ctx.save();
      ctx.rotate(angle);
      ctx.translate(expand, 0);

      // Inner mechanical strut attaching blade to core
      ctx.fillStyle = pal.trimDark;
      ctx.fill(STATIC_PATHS.cardinalStrut);

      // Subtle depth shadow behind plate
      ctx.fillStyle = 'rgba(8, 10, 16, 0.36)';
      ctx.save();
      ctx.translate(1.4, 1.8);
      ctx.fill(STATIC_PATHS.cardinalFull);
      ctx.restore();

      // Dual-facet 3D ceramic white shading
      ctx.fillStyle = g.plateTop;
      ctx.fill(STATIC_PATHS.cardinalTopFacet);
      ctx.fillStyle = g.plateBot;
      ctx.fill(STATIC_PATHS.cardinalBotFacet);

      // Clipped Last City Crimson Red stripes + dark mechanical collar trim
      ctx.save();
      ctx.clip(STATIC_PATHS.cardinalFull);
      ctx.fillStyle = pal.trimDark;
      ctx.fill(STATIC_PATHS.cardinalTrim);

      ctx.fillStyle = pal.accentLit;
      ctx.fill(STATIC_PATHS.cardinalStripeTop);
      ctx.fillStyle = pal.accentDark;
      ctx.fill(STATIC_PATHS.cardinalStripeBot);

      // Fine Vanguard geometric panel groove
      ctx.strokeStyle = 'rgba(34, 38, 48, 0.34)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(33.5, -14);
      ctx.lineTo(35.8, 0);
      ctx.lineTo(33.5, 14);
      ctx.stroke();

      // Damaged variant scorch & fracture lines on top/right blades
      if (pal.damaged && (i === 0 || i === 3)) {
        ctx.strokeStyle = 'rgba(22, 18, 22, 0.72)';
        ctx.lineWidth = 1.25;
        ctx.stroke(STATIC_PATHS.damageCrack);
        ctx.fillStyle = 'rgba(26, 22, 22, 0.28)';
        ctx.beginPath();
        ctx.arc(46, -6, 7.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Crisp outer plate edge
      ctx.strokeStyle = pal.plateEdge;
      ctx.lineWidth = 1.25;
      ctx.lineJoin = 'round';
      ctx.stroke(STATIC_PATHS.cardinalFull);

      // Center bevel ridge specular
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(28, 0);
      ctx.lineTo(61, 0);
      ctx.stroke();

      ctx.restore();
    }
    ctx.restore();

    // 6. Central Spherical Mechanical Core
    ctx.save();
    // Outer gimbal chassis shadow
    ctx.fillStyle = 'rgba(8, 10, 16, 0.45)';
    ctx.beginPath();
    ctx.arc(1.2, 1.8, 24.8, 0, Math.PI * 2);
    ctx.fill();

    // Spherical gunmetal chassis
    ctx.fillStyle = g.coreSphere;
    ctx.beginPath();
    ctx.arc(0, 0, 24.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(0, 0, 23.4, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle mechanical equatorial seam ring
    ctx.strokeStyle = 'rgba(8, 10, 16, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, 18.6, 0, Math.PI * 2);
    ctx.stroke();

    // 7. Expressive Tracking Traveler-Light Optic (Eye)
    const eyeOX = state.lookX * 5.2;
    const eyeOY = state.lookY * 4.8;

    ctx.save();
    ctx.translate(eyeOX, eyeOY);

    // Recessed optic housing bezel
    ctx.fillStyle = '#0e1118';
    ctx.beginPath();
    ctx.arc(0, 0, 14.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(130, 150, 178, 0.34)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, 13.8, 0, Math.PI * 2);
    ctx.stroke();

    const happyClose = state.humIntensity > 0.25
      ? Math.min(0.82, (state.humIntensity - 0.25) * 1.15)
      : 0;
    const lidClose = Math.max(state.blinkAmount, happyClose);
    const flick = pal.damaged ? state.opticFlicker : 1.0;

    // Luminous Light halo
    ctx.save();
    ctx.globalAlpha = flick * (0.85 + state.scanPulse * 0.35 + state.humIntensity * 0.2);
    ctx.fillStyle = g.opticHalo;
    ctx.beginPath();
    ctx.arc(0, 0, 20.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (lidClose > 0.78 && happyClose > state.blinkAmount) {
      // Happy resonant curved cyan Light smile arc when being petted/stroked!
      ctx.strokeStyle = pal.eyeCenter;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 2.5, 7.2, Math.PI * 1.16, Math.PI * 1.84);
      ctx.stroke();

      ctx.strokeStyle = pal.eyeMid;
      ctx.lineWidth = 4.2;
      ctx.globalAlpha = 0.38;
      ctx.beginPath();
      ctx.arc(0, 2.5, 7.2, Math.PI * 1.16, Math.PI * 1.84);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      // Open or blinking Light optic
      ctx.save();
      ctx.scale(1, Math.max(0.08, 1 - lidClose * 0.92));
      ctx.globalAlpha = flick;

      // Glowing circular iris
      ctx.fillStyle = g.opticIris;
      ctx.beginPath();
      ctx.arc(0, 0, 10.6, 0, Math.PI * 2);
      ctx.fill();

      // Subtle Destiny geometric diamond reticle inside the Light optic
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, -6.4);
      ctx.lineTo(6.4, 0);
      ctx.lineTo(0, 6.4);
      ctx.lineTo(-6.4, 0);
      ctx.closePath();
      ctx.stroke();

      // Bright core pinpoint
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 3.3 + state.scanPulse * 1.4, 0, Math.PI * 2);
      ctx.fill();

      // Lens specular highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(-3.6, -3.4, 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // Small status pip on core rim when a Scan Charge is ready
    if (state.scanCharges > 0) {
      ctx.fillStyle = '#7bf5ff';
      ctx.beginPath();
      ctx.arc(0, 17.5, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore(); // end optic
    ctx.restore(); // end core
    ctx.restore(); // end main Ghost assembly

    // 8. Floating Traveler Light / telemetry motes
    for (let i = lightMotes.length - 1; i >= 0; i--) {
      const m = lightMotes[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.life -= dt * 0.72;
      if (m.life <= 0) {
        lightMotes.splice(i, 1);
        continue;
      }
      ctx.fillStyle = m.color === 'gold'
        ? `rgba(255, 232, 168, ${m.life * 0.78})`
        : `rgba(135, 232, 255, ${m.life * 0.75})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ============================================================================
  // ADAPTIVE LOW-HZ LOOP (10 Hz idle, 24 Hz active — identical battery budget to Cat)
  // ============================================================================
  function tick(now) {
    loopTimer = null;
    const dt = Math.min(0.15, (now - lastNow) / 1000);
    lastNow = now;
    const time = now / 1000;

    const activelyPetting = (time - state.lastStrokeAt) < 0.35;
    if (activelyPetting) {
      state.petWarmup = Math.min(3.2, state.petWarmup + dt);
    } else {
      state.petWarmup = Math.max(0, state.petWarmup - dt * 1.15);
    }

    const HUM_DELAY = 2.0;
    const targetHum = state.petWarmup > HUM_DELAY
      ? Math.min(1, (state.petWarmup - HUM_DELAY) / 0.8)
      : 0;
    const fadeSpeed = targetHum > state.humIntensity ? 3.5 : 2.2;
    state.humIntensity += (targetHum - state.humIntensity) * Math.min(1, dt * fadeSpeed);
    if (state.humIntensity < 0.004) state.humIntensity = 0;

    audio.updateHum(state.humIntensity);

    state.hoverPhase = (state.hoverPhase + dt * (1.75 + state.humIntensity * 0.65)) % (Math.PI * 2);
    state.scanPulse = Math.max(0, state.scanPulse - dt * 0.55);
    state.bobBounce = Math.max(0, state.bobBounce - dt * 3.2);

    // Smooth shell spin flourish & happy gentle rotation
    if (state.humIntensity > 0.15) {
      state.shellSpinVel += (0.85 * state.humIntensity - state.shellSpinVel) * Math.min(1, dt * 3.0);
      if (Math.random() < dt * 2.4 * state.humIntensity) {
        spawnMotes(1, 'cyan');
      }
    } else {
      state.shellSpinVel *= Math.max(0, 1 - dt * 3.4);
      if (Math.abs(state.shellSpinVel) < 0.01) state.shellSpinVel = 0;
    }

    if (Math.abs(state.shellSpinVel) > 0.005) {
      state.shellSpin = (state.shellSpin + state.shellSpinVel * dt) % (Math.PI * 2);
      // Bounded subtle elastic lag so diagonal wedges stay cleanly nestled between cardinal blades
      const targetLag = Math.max(-0.12, Math.min(0.12, -state.shellSpinVel * 0.018));
      state.diagCounterSpin += (targetLag - state.diagCounterSpin) * Math.min(1, dt * 8.0);
    } else {
      // Gently settle cardinal blades back toward clean upright alignment (nearest 90-degree multiple)
      const snap = Math.round(state.shellSpin / (Math.PI / 2)) * (Math.PI / 2);
      state.shellSpin += (snap - state.shellSpin) * Math.min(1, dt * 3.2);
      state.diagCounterSpin += (0 - state.diagCounterSpin) * Math.min(1, dt * 6.0);
    }

    // Cursor tracking & expressive tilt
    let wantTilt = Math.sin(state.hoverPhase * 0.5) * 0.035;
    let wantLookX = 0;
    let wantLookY = 0;
    if (state.hoveringGhost && !state.isDragging) {
      const rx = Math.max(-65, Math.min(65, state.cursorX - CENTER_X));
      const ry = Math.max(-65, Math.min(65, state.cursorY - CENTER_Y));
      wantTilt = (rx / 65) * (0.14 + state.humIntensity * 0.06);
      wantLookX = rx / 65;
      wantLookY = ry / 65;
    }
    state.tiltAngle += (wantTilt - state.tiltAngle) * Math.min(1, dt * 6.5);
    state.lookX += (wantLookX - state.lookX) * Math.min(1, dt * 7.5);
    state.lookY += (wantLookY - state.lookY) * Math.min(1, dt * 7.5);

    // Periodic optic shutter blink
    state.blinkTimer -= dt;
    if (state.blinkTimer <= 0) {
      state.blinkAmount = Math.min(1, state.blinkAmount + dt * 14);
      if (state.blinkAmount >= 1) {
        state.blinkTimer = 3.8 + Math.random() * 5.2;
      }
    } else if (state.blinkAmount > 0) {
      state.blinkAmount = Math.max(0, state.blinkAmount - dt * 11);
    }

    // Subtle damaged-shell optic flicker
    if (state.shell === 'damaged') {
      if (Math.random() < dt * 0.9) {
        state.opticFlicker = 0.55 + Math.random() * 0.35;
      } else {
        state.opticFlicker += (1.0 - state.opticFlicker) * Math.min(1, dt * 10);
      }
    } else {
      state.opticFlicker = 1.0;
    }

    renderGhost(time, dt);

    const isActive =
      state.hoveringGhost ||
      state.humIntensity > 0.01 ||
      state.blinkAmount > 0.01 ||
      state.blinkTimer <= 0 ||
      state.scanPulse > 0.01 ||
      state.bobBounce > 0.01 ||
      Math.abs(state.shellSpinVel) > 0.02 ||
      lightMotes.length > 0;

    const nextDelayMs = state.isDragging ? 75 : (isActive ? 42 : 100);
    loopTimer = setTimeout(() => requestAnimationFrame(tick), nextDelayMs);
  }

  requestAnimationFrame(tick);
})();
