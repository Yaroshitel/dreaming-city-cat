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
  const EXP_COOLDOWN_MS = 12000;
  const EXP_STROKE_GAIN = 5;
  const EXP_CLICK_GAIN = 4;

  const saved = (() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {};
    } catch {
      return {};
    }
  })();

  const initialScans = Array.isArray(saved.unlockedScans) ? saved.unlockedScans : [];
  const state = {
    shell: ['lastcity', 'damaged', 'icongold', 'generalist'].includes(saved.shell) ? saved.shell : 'lastcity',
    scale: typeof saved.scale === 'number' ? saved.scale : 1.0,
    soundEnabled: saved.soundEnabled !== false,
    unlockedScans: initialScans,
    totalScans: typeof saved.totalScans === 'number' ? Math.max(saved.totalScans, initialScans.length) : initialScans.length,
    scanCharges: typeof saved.scanCharges === 'number' ? saved.scanCharges : 1,
    lightCharge: typeof saved.lightCharge === 'number' ? saved.lightCharge : 0,
    lastExpGainAt: 0,
    expCooldownUntil: 0,

    hoveringGhost: false,
    pointerDown: false,
    isDragging: false,
    downScreenX: 0,
    downScreenY: 0,
    lastScreenX: 0,
    lastScreenY: 0,
    lastClientX: 130,
    lastClientY: 148,
    cursorX: 130,
    cursorY: 148,

    hoverPhase: 0,
    shellSpin: 0,
    shellSpinVel: 0,
    humIntensity: 0,
    petWarmup: 0,
    lastStrokeAt: -10,
    humChirpPlayed: false,

    tiltAngle: 0,
    lookX: 0,
    lookY: 0,
    bobBounce: 0,
    blinkTimer: 4.4,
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
      totalScans: state.totalScans,
      scanCharges: state.scanCharges,
      lightCharge: state.lightCharge,
      expCooldownUntil: state.expCooldownUntil
    };
  }

  function saveState() {
    try {
      const snap = getSnapshot();
      delete snap.expCooldownUntil;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snap));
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
    const size = Math.round(130 * effScale);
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
        y: CENTER_Y + (Math.random() - 0.5) * 68,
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
      audio.playChirp(0.98 + Math.random() * 0.04);
      state.shellSpinVel = Math.max(state.shellSpinVel, 4.4);
      state.bobBounce = 1.0;
      spawnMotes(5, 'cyan');
    } else {
      state.lastStrokeAt = performance.now() / 1000;
    }

    // Damped Light EXP gain with cooldown so progression feels steady and earned
    const nowWall = Date.now();
    if (!isClick && moveDist < 3.5) return;
    if (nowWall - state.lastExpGainAt < EXP_COOLDOWN_MS) return;

    state.lastExpGainAt = nowWall;
    state.expCooldownUntil = nowWall + EXP_COOLDOWN_MS;

    const prevCharges = state.scanCharges;
    state.lightCharge += isClick ? EXP_CLICK_GAIN : EXP_STROKE_GAIN;
    if (state.lightCharge >= 100) {
      state.lightCharge -= 100;
      state.scanCharges += 1;
      if (prevCharges === 0) {
        showToast('Light Charged', 'Ghost Scan Ready • Right-click to deploy', '✦');
      }
      saveState();
      syncMenu();
    } else {
      saveState();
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

  function isEndlessMilestone(n) {
    return n === 9 || n === 25 || n === 50 || n === 100 || n === 250 || n === 500 || (n >= 1000 && n % 500 === 0);
  }

  function deployGhostScan() {
    audio.ensureContext();
    if (state.scanCharges <= 0) {
      audio.playChirp(0.95);
      showToast('Recharging Light', `Hover/click Ghost to charge (${Math.floor(state.lightCharge)}%)`, '✧');
      return;
    }

    state.scanCharges -= 1;
    state.totalScans += 1;
    state.scanPulse = 1.0;
    state.shellSpinVel = 6.8;
    audio.playScanChime();
    spawnMotes(12, 'gold');

    const total = state.totalScans;
    const totalFmt = total.toLocaleString();
    const idx = state.unlockedScans.length;
    if (idx < GHOST_SCANS.length) {
      const item = GHOST_SCANS[idx];
      state.unlockedScans.push(idx);
      if (total === 9) {
        setTimeout(() => audio.playTriumphFanfare(), 420);
        showToast('Ghost Stories (9/9)', 'Triumph Complete • Endless Mode Active', '♛');
      } else {
        showToast(item.loot, `${item.zone} • Scan #${totalFmt}`, '◈');
      }
    } else {
      const pick = GHOST_SCANS[(total - 1) % GHOST_SCANS.length];
      if (isEndlessMilestone(total)) {
        setTimeout(() => audio.playTriumphFanfare(), 420);
        showToast(`Milestone: ${totalFmt} Scans`, `${pick.loot} • Rank ${Math.floor((total - 1) / 9) + 1}`, '♛');
      } else {
        showToast(pick.loot, `${pick.zone} • Scan #${totalFmt}`, '◈');
      }
    }

    saveState();
    syncMenu();
    wakeLoop();
  }

  // ============================================================================
  // REALISTIC PBR-INSPIRED SHELL PALETTES (Modeled after Bungie's Last City Shell)
  // ============================================================================
  const SHELLS = {
    lastcity: {
      // Authentic Destiny 2 Last City Shell: bold matte-satin crimson armor + ivory-white bands & white laurels
      baseRGB: [188, 44, 36],
      bandRGB: [236, 234, 228],
      tipRGB: [238, 236, 230],
      laurelColor: 'rgba(244, 241, 234, 0.90)',
      hasLaurels: true,
      hasBands: true,
      damaged: false,
      edgeDark: '#1b1d24',
      slotMetal: '#262b35',
      slotAccent: '#9e7c4c',
      eyeCore: '#eefeff',
      eyeMid: '#4ed4ff',
      eyeEdge: '#1582d6',
      eyeGlow: 'rgba(72, 212, 255, 0.36)'
    },
    damaged: {
      // Exact Red War Last City Shell (Damaged): weathered scorched crimson, soot, chipped edges
      baseRGB: [158, 42, 36],
      bandRGB: [204, 200, 192],
      tipRGB: [194, 188, 180],
      laurelColor: 'rgba(226, 222, 212, 0.72)',
      hasLaurels: true,
      hasBands: true,
      damaged: true,
      edgeDark: '#131418',
      slotMetal: '#1d2026',
      slotAccent: '#825c30',
      eyeCore: '#e2fbff',
      eyeMid: '#44c2ee',
      eyeEdge: '#1168b0',
      eyeGlow: 'rgba(62, 192, 240, 0.30)'
    },
    icongold: {
      // Famous Destiny 2 Last City Shell inventory icon gold-yellow variant
      baseRGB: [206, 152, 42],
      bandRGB: [240, 238, 232],
      tipRGB: [240, 238, 232],
      laurelColor: 'rgba(248, 244, 234, 0.92)',
      hasLaurels: true,
      hasBands: true,
      damaged: false,
      edgeDark: '#201e18',
      slotMetal: '#2a2b32',
      slotAccent: '#b8944a',
      eyeCore: '#f0feff',
      eyeMid: '#58d8ff',
      eyeEdge: '#1888dc',
      eyeGlow: 'rgba(84, 218, 255, 0.38)'
    },
    generalist: {
      // Authentic Destiny Generalist Shell: crisp ceramic white + Vanguard orange top/bottom tips
      baseRGB: [228, 230, 232],
      bandRGB: [228, 230, 232],
      tipRGB: [216, 122, 28],
      laurelColor: 'rgba(255, 255, 255, 0)',
      hasLaurels: false,
      hasBands: false,
      damaged: false,
      edgeDark: '#1b1f28',
      slotMetal: '#242934',
      slotAccent: '#6b778a',
      eyeCore: '#f0feff',
      eyeMid: '#52d6ff',
      eyeEdge: '#1582d6',
      eyeGlow: 'rgba(72, 212, 255, 0.36)'
    }
  };

  function shadeRGB(rgb, mult) {
    const r = Math.max(0, Math.min(255, Math.round(rgb[0] * mult)));
    const g = Math.max(0, Math.min(255, Math.round(rgb[1] * mult)));
    const b = Math.max(0, Math.min(255, Math.round(rgb[2] * mult)));
    return `rgb(${r}, ${g}, ${b})`;
  }

  // ============================================================================
  // PRE-ALLOCATED REALISTIC FRONT-VIEW GEOMETRY (Zero per-frame GC churn)
  // ============================================================================
  // Built around Bungie's true 4-pointed pyramidal star front silhouette:
  // Each wing spans a full 90-degree quadrant (-45 deg to +45 deg), meeting its
  // neighbors cleanly along the 4 diagonal seams with a recessed circular core!
  const STATIC_PATHS = (() => {
    // Wing pointing along +X (rotated cleanly to 0 Right, 90 Bottom, 180 Left, 270 Top)
    // Upper half-wing polygon & Lower half-wing polygon form a bold 3D beveled pyramid
    const wingFull = new Path2D();
    wingFull.moveTo(21.5, -15.5);   // inner collar upper-diagonal
    wingFull.lineTo(29.0, -27.2);   // outer diagonal V-notch shoulder
    wingFull.lineTo(62.5, -5.2);    // chamfered outer tip upper
    wingFull.lineTo(64.5, 0);       // apex tip
    wingFull.lineTo(62.5, 5.2);     // chamfered outer tip lower
    wingFull.lineTo(29.0, 27.2);    // outer diagonal V-notch lower
    wingFull.lineTo(21.5, 15.5);    // inner collar lower-diagonal
    wingFull.quadraticCurveTo(27.2, 0, 21.5, -15.5); // hugs dark spherical core
    wingFull.closePath();

    // Facet A (upper / negative-Y slope of the pyramid)
    const facetA = new Path2D();
    facetA.moveTo(25.2, 0);
    facetA.quadraticCurveTo(25.0, -9.2, 21.5, -15.5);
    facetA.lineTo(29.0, -27.2);
    facetA.lineTo(62.5, -5.2);
    facetA.lineTo(64.5, 0);
    facetA.closePath();

    // Facet B (lower / positive-Y slope of the pyramid)
    const facetB = new Path2D();
    facetB.moveTo(25.2, 0);
    facetB.lineTo(64.5, 0);
    facetB.lineTo(62.5, 5.2);
    facetB.lineTo(29.0, 27.2);
    facetB.lineTo(21.5, 15.5);
    facetB.quadraticCurveTo(25.0, 9.2, 25.2, 0);
    facetB.closePath();

    // Inner bevel collar strip (catches subtle blue Light bounce from optic)
    const innerBevel = new Path2D();
    innerBevel.moveTo(21.5, -15.5);
    innerBevel.lineTo(25.8, -17.5);
    innerBevel.quadraticCurveTo(30.2, 0, 25.8, 17.5);
    innerBevel.lineTo(21.5, 15.5);
    innerBevel.quadraticCurveTo(27.0, 0, 21.5, -15.5);
    innerBevel.closePath();

    // Recessed dark mechanical split slot (characteristic of Left & Right Ghost wings)
    const sideSlot = new Path2D();
    sideSlot.moveTo(31.5, -1.7);
    sideSlot.lineTo(63.2, -3.2);
    sideSlot.lineTo(64.8, 0);
    sideSlot.lineTo(63.2, 3.2);
    sideSlot.lineTo(31.5, 1.7);
    sideSlot.closePath();

    // Outer chamfered tip cap (white on Last City top/bottom, orange on Generalist top/bottom)
    const tipCap = new Path2D();
    tipCap.moveTo(51.8, -12.2);
    tipCap.lineTo(62.5, -5.2);
    tipCap.lineTo(64.5, 0);
    tipCap.lineTo(62.5, 5.2);
    tipCap.lineTo(51.8, 12.2);
    tipCap.lineTo(55.5, 0);
    tipCap.closePath();

    // Crisp Last City white angled chevron band across top/bottom wings (matches reference!)
    const whiteChevronBand = new Path2D();
    whiteChevronBand.moveTo(43.5, -17.6);
    whiteChevronBand.lineTo(49.5, -13.7);
    whiteChevronBand.lineTo(53.0, 0);
    whiteChevronBand.lineTo(49.5, 13.7);
    whiteChevronBand.lineTo(43.5, 17.6);
    whiteChevronBand.lineTo(47.2, 0);
    whiteChevronBand.closePath();

    // White Laurel Leaf Sprig (signature Last City Shell motif from official Destiny 2 render!)
    const makeLaurelSprig = (ySign) => {
      const p = new Path2D();
      const sx = 30.0, sy = ySign * 17.5;
      const ex = 50.0, ey = ySign * 6.8;
      const steps = [0.16, 0.39, 0.62, 0.84];
      for (let i = 0; i < steps.length; i++) {
        const t = steps[i];
        const bx = sx + (ex - sx) * t;
        const by = sy + (ey - sy) * t;
        const sz = 1.22 - i * 0.14;
        // Upper fuller leaf of pair
        p.moveTo(bx, by);
        p.quadraticCurveTo(bx + 1.6 * sz, by - ySign * 5.2 * sz, bx + 6.0 * sz, by - ySign * 4.4 * sz);
        p.quadraticCurveTo(bx + 3.0 * sz, by - ySign * 0.6 * sz, bx, by);
        // Lower fuller leaf of pair
        p.moveTo(bx, by);
        p.quadraticCurveTo(bx - 1.4 * sz, by + ySign * 4.8 * sz, bx + 3.4 * sz, by + ySign * 5.0 * sz);
        p.quadraticCurveTo(bx + 2.6 * sz, by + ySign * 1.1 * sz, bx, by);
      }
      // Terminal tip leaf
      p.moveTo(ex - 1.2, ey + ySign * 0.6);
      p.quadraticCurveTo(ex + 3.2, ey - ySign * 2.8, ex + 6.4, ey - ySign * 2.8);
      p.quadraticCurveTo(ex + 3.0, ey + ySign * 1.1, ex - 1.2, ey + ySign * 0.6);
      return p;
    };

    const laurelStemA = new Path2D();
    laurelStemA.moveTo(29.0, -18.0);
    laurelStemA.lineTo(50.8, -6.3);

    const laurelStemB = new Path2D();
    laurelStemB.moveTo(29.0, 18.0);
    laurelStemB.lineTo(50.8, 6.3);

    // Compact upright laurel sprig for top/bottom wings
    const makeTopLaurel = (ySign) => {
      const p = new Path2D();
      const sx = 28.0, sy = ySign * 11.8;
      const ex = 41.8, ey = ySign * 7.8;
      const steps = [0.20, 0.51, 0.82];
      for (let i = 0; i < steps.length; i++) {
        const t = steps[i];
        const bx = sx + (ex - sx) * t;
        const by = sy + (ey - sy) * t;
        const sz = 1.08 - i * 0.12;
        p.moveTo(bx, by);
        p.quadraticCurveTo(bx + 0.9 * sz, by - ySign * 4.2 * sz, bx + 4.8 * sz, by - ySign * 3.3 * sz);
        p.quadraticCurveTo(bx + 2.3 * sz, by - ySign * 0.5 * sz, bx, by);
        p.moveTo(bx, by);
        p.quadraticCurveTo(bx - 0.9 * sz, by + ySign * 4.0 * sz, bx + 3.1 * sz, by + ySign * 3.8 * sz);
        p.quadraticCurveTo(bx + 2.1 * sz, by + ySign * 0.9 * sz, bx, by);
      }
      return p;
    };

    // Rounded 45-degree diamond Light Eye path (exact Destiny 2 Ghost optic geometry!)
    const makeRoundedDiamond = (r, cr) => {
      const p = new Path2D();
      p.moveTo(0, -r + cr);
      p.quadraticCurveTo(0, -r, cr, -r + cr);
      p.lineTo(r - cr, -cr);
      p.quadraticCurveTo(r, 0, r - cr, cr);
      p.lineTo(cr, r - cr);
      p.quadraticCurveTo(0, r, -cr, r - cr);
      p.lineTo(-r + cr, cr);
      p.quadraticCurveTo(-r, 0, -r + cr, -cr);
      p.lineTo(-cr, -r + cr);
      p.quadraticCurveTo(0, -r, 0, -r + cr);
      p.closePath();
      return p;
    };

    // Battle-scuff / soot crack paths for Damaged Last City Shell
    const damageScuff = new Path2D();
    damageScuff.moveTo(36, -15);
    damageScuff.lineTo(43, -8);
    damageScuff.lineTo(48, -11);
    damageScuff.moveTo(43, -8);
    damageScuff.lineTo(52, -3);
    damageScuff.moveTo(31, 9);
    damageScuff.lineTo(39, 14);

    return {
      wingFull,
      facetA,
      facetB,
      innerBevel,
      sideSlot,
      tipCap,
      whiteChevronBand,
      laurelA: makeLaurelSprig(-1),
      laurelB: makeLaurelSprig(1),
      laurelStemA,
      laurelStemB,
      topLaurelA: makeTopLaurel(-1),
      topLaurelB: makeTopLaurel(1),
      eyeDiamondOuter: makeRoundedDiamond(10.0, 2.2),
      eyeDiamondMid: makeRoundedDiamond(6.4, 1.3),
      eyeDiamondCore: makeRoundedDiamond(3.4, 0.7),
      damageScuff
    };
  })();

  let gradCacheShell = null;
  let grads = null;

  function ensureGradients(shellKey) {
    if (gradCacheShell === shellKey && grads) return grads;
    gradCacheShell = shellKey;
    const pal = SHELLS[shellKey] || SHELLS.lastcity;

    const shadow = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
    shadow.addColorStop(0, 'rgba(6, 10, 18, 0.36)');
    shadow.addColorStop(0.58, 'rgba(10, 20, 34, 0.14)');
    shadow.addColorStop(1, 'rgba(6, 10, 18, 0)');

    // Anodized dark blue-gunmetal spherical core (matching Bungie's core housing)
    const coreSphere = ctx.createRadialGradient(-8, -9, 2, 0, 0, 27);
    coreSphere.addColorStop(0, '#505b70');
    coreSphere.addColorStop(0.38, '#283040');
    coreSphere.addColorStop(0.75, '#151923');
    coreSphere.addColorStop(1, '#090b10');

    // Brushed metallic silver-chrome optic bezel ring
    const chromeBezel = ctx.createLinearGradient(-16, -16, 16, 16);
    chromeBezel.addColorStop(0, '#dde5f0');
    chromeBezel.addColorStop(0.28, '#8d99ab');
    chromeBezel.addColorStop(0.55, '#2b323e');
    chromeBezel.addColorStop(0.82, '#6d788a');
    chromeBezel.addColorStop(1, '#c4cedc');

    // Deep sapphire-obsidian glass optic dome (notice subtle violet-indigo tint in Destiny 2!)
    const glassDome = ctx.createRadialGradient(-3, -4, 1, 0, 0, 15.8);
    glassDome.addColorStop(0, '#1e2038');
    glassDome.addColorStop(0.55, '#111022');
    glassDome.addColorStop(0.88, '#080912');
    glassDome.addColorStop(1, '#030408');

    // Luminous cyan diamond iris gradient
    const opticIris = ctx.createRadialGradient(-1, -1, 0.8, 0, 0, 10.5);
    opticIris.addColorStop(0, pal.eyeCore);
    opticIris.addColorStop(0.45, pal.eyeMid);
    opticIris.addColorStop(1, pal.eyeEdge);

    // Soft ambient cyan Light bloom
    const opticHalo = ctx.createRadialGradient(0, 0, 2, 0, 0, 22);
    opticHalo.addColorStop(0, pal.eyeGlow);
    opticHalo.addColorStop(0.55, 'rgba(42, 168, 240, 0.14)');
    opticHalo.addColorStop(1, 'rgba(0, 0, 0, 0)');

    // Cool cyan inner light bounce onto shell bevels
    const innerBounce = ctx.createLinearGradient(21, 0, 32, 0);
    innerBounce.addColorStop(0, 'rgba(72, 212, 255, 0.34)');
    innerBounce.addColorStop(1, 'rgba(72, 212, 255, 0)');

    const scanCone = ctx.createLinearGradient(0, 0, 0, 108);
    scanCone.addColorStop(0, 'rgba(84, 216, 255, 0.44)');
    scanCone.addColorStop(0.55, 'rgba(84, 216, 255, 0.14)');
    scanCone.addColorStop(1, 'rgba(84, 216, 255, 0)');

    grads = {
      pal,
      shadow,
      coreSphere,
      chromeBezel,
      glassDome,
      opticIris,
      opticHalo,
      innerBounce,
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

  // Computes realistic directional lighting factor for each 3D pyramidal facet
  // using fixed studio top-left key light L = (-0.58, -0.68, 0.45)
  function facetLight(worldAngle, normalSide) {
    // Wing points along (cos(a), sin(a)); facet normal tilts sideways by normalSide (+1 or -1)
    const nx = Math.cos(worldAngle) * 0.48 - Math.sin(worldAngle) * (normalSide * 0.62);
    const ny = Math.sin(worldAngle) * 0.48 + Math.cos(worldAngle) * (normalSide * 0.62);
    const nz = 0.62;
    const dot = nx * -0.58 + ny * -0.68 + nz * 0.58;
    return Math.max(0.46, Math.min(1.16, 0.76 + dot * 0.48));
  }

  function renderGhost(time, dt) {
    ctx.clearRect(0, 0, CW, CH);
    const g = ensureGradients(state.shell);
    const pal = g.pal;
    const effScale = state.scale * 1.15;

    const bobY = Math.sin(state.hoverPhase) * (4.8 + state.humIntensity * 2.0) - state.bobBounce * 7.2;
    const bobScale = 1 - Math.sin(state.hoverPhase) * 0.04;

    // 1. Soft floating ground shadow below Ghost
    ctx.save();
    ctx.translate(CENTER_X, CENTER_Y + 86 * effScale);
    ctx.scale(effScale * bobScale, effScale * 0.24 * bobScale);
    ctx.fillStyle = g.shadow;
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Main Ghost assembly with subtle 3D parallax toward cursor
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
      ctx.moveTo(-11, 14);
      ctx.lineTo(11, 14);
      ctx.lineTo(56, 110);
      ctx.lineTo(-56, 110);
      ctx.closePath();
      ctx.fill();

      const ringR = 32 + (1 - state.scanPulse) * 48;
      ctx.strokeStyle = `rgba(110, 226, 255, ${state.scanPulse * 0.72})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 3. Internal Traveler Light glow spilling between separated shell plates when resonating/scanning
    const expand = Math.sin(state.hoverPhase * 1.4) * 0.55 + state.humIntensity * 3.8 + state.scanPulse * 5.0;
    if (state.humIntensity > 0.02 || state.scanPulse > 0.02) {
      const auraAlpha = Math.max(state.humIntensity * 0.30, state.scanPulse * 0.45);
      ctx.fillStyle = `rgba(76, 212, 255, ${auraAlpha})`;
      ctx.beginPath();
      ctx.arc(0, 0, 38 + expand * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Recessed rear chassis backing (gives genuine 3D thickness behind the gaps when shell expands!)
    ctx.save();
    ctx.translate(-state.lookX * 1.4, -state.lookY * 1.2);
    ctx.fillStyle = '#0e1118';
    ctx.beginPath();
    ctx.arc(0, 0, 28.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 5. Central Spherical Mechanical Core (recessed slightly inside the 4 shell quadrants)
    ctx.save();
    ctx.fillStyle = g.coreSphere;
    ctx.beginPath();
    ctx.arc(0, 0, 26.2, 0, Math.PI * 2);
    ctx.fill();

    // Machined metallic collar detail lines on core housing
    ctx.strokeStyle = 'rgba(170, 194, 224, 0.16)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(0, 0, 23.2, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(4, 6, 10, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 21.4, 0, Math.PI * 2);
    ctx.stroke();

    // Small machined vents around the spherical housing
    ctx.strokeStyle = 'rgba(130, 155, 190, 0.25)';
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 8; k++) {
      const a = k * (Math.PI / 4) + Math.PI / 8;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 19.8, Math.sin(a) * 19.8);
      ctx.lineTo(Math.cos(a) * 23.8, Math.sin(a) * 23.8);
      ctx.stroke();
    }
    ctx.restore();

    // 6. Four Sculptural 3D Pyramidal Front-View Shell Quadrants (Top, Bottom, Left, Right)
    const shellShiftX = state.lookX * 1.5;
    const shellShiftY = state.lookY * 1.3;
    ctx.save();
    ctx.translate(shellShiftX, shellShiftY);

    // Order: 0 = Right, 1 = Bottom, 2 = Left, 3 = Top
    for (let i = 0; i < 4; i++) {
      const worldAngle = state.shellSpin + i * (Math.PI / 2);
      const isHorizontal = (i === 0 || i === 2); // Left & Right wings have horizontal mechanical split slot
      const isTopOrBottom = !isHorizontal;

      const lightA = facetLight(worldAngle, -1);
      const lightB = facetLight(worldAngle, 1);

      ctx.save();
      ctx.rotate(worldAngle);
      ctx.translate(expand, 0);

      // Realistic cast shadow from this armor wing onto the dark spherical core behind it
      ctx.fillStyle = 'rgba(4, 6, 10, 0.48)';
      ctx.save();
      ctx.translate(1.2, 1.8);
      ctx.fill(STATIC_PATHS.wingFull);
      ctx.restore();

      // Base dual-facet 3D directional lighting (PBR-like studio shading)
      ctx.fillStyle = shadeRGB(pal.baseRGB, lightA);
      ctx.fill(STATIC_PATHS.facetA);
      ctx.fillStyle = shadeRGB(pal.baseRGB, lightB);
      ctx.fill(STATIC_PATHS.facetB);

      // Clipped realistic surface markings, white bands, laurel decals & weathering
      ctx.save();
      ctx.clip(STATIC_PATHS.wingFull);

      // Subtle directional surface specular gradient across the wing
      if (pal.hasBands && isTopOrBottom) {
        // Last City white geometric chevron band & white beveled tip (Top & Bottom wings)
        ctx.save();
        ctx.clip(STATIC_PATHS.facetA);
        ctx.fillStyle = shadeRGB(pal.bandRGB, lightA);
        ctx.fill(STATIC_PATHS.whiteChevronBand);
        ctx.fillStyle = shadeRGB(pal.tipRGB, lightA);
        ctx.fill(STATIC_PATHS.tipCap);
        ctx.restore();

        ctx.save();
        ctx.clip(STATIC_PATHS.facetB);
        ctx.fillStyle = shadeRGB(pal.bandRGB, lightB);
        ctx.fill(STATIC_PATHS.whiteChevronBand);
        ctx.fillStyle = shadeRGB(pal.tipRGB, lightB);
        ctx.fill(STATIC_PATHS.tipCap);
        ctx.restore();

        // Subtle Last City Vanguard red micro-insignia on the bottom white band
        if (i === 1) {
          ctx.fillStyle = shadeRGB(pal.baseRGB, lightA * 0.95);
          ctx.beginPath();
          ctx.moveTo(49.5, -5.5);
          ctx.lineTo(52.0, -3.0);
          ctx.lineTo(49.5, -0.5);
          ctx.lineTo(47.0, -3.0);
          ctx.closePath();
          ctx.fill();
        }
      } else if (!pal.hasBands && isTopOrBottom) {
        // Generalist Shell iconic Vanguard Orange beveled tip caps on Top & Bottom!
        ctx.save();
        ctx.clip(STATIC_PATHS.facetA);
        ctx.fillStyle = shadeRGB(pal.tipRGB, lightA);
        ctx.fill(STATIC_PATHS.tipCap);
        ctx.restore();

        ctx.save();
        ctx.clip(STATIC_PATHS.facetB);
        ctx.fillStyle = shadeRGB(pal.tipRGB, lightB);
        ctx.fill(STATIC_PATHS.tipCap);
        ctx.restore();
      }

      // Authentic Last City White Laurel Leaf Sprigs painted across the crimson armor faces!
      if (pal.hasLaurels) {
        ctx.fillStyle = pal.laurelColor;
        ctx.strokeStyle = pal.laurelColor;
        ctx.lineWidth = 0.85;
        ctx.lineCap = 'round';
        if (isHorizontal) {
          ctx.fill(STATIC_PATHS.laurelA);
          ctx.stroke(STATIC_PATHS.laurelStemA);
          ctx.fill(STATIC_PATHS.laurelB);
          ctx.stroke(STATIC_PATHS.laurelStemB);
        } else {
          ctx.fill(STATIC_PATHS.topLaurelA);
          ctx.fill(STATIC_PATHS.topLaurelB);
        }
      }

      // Inner blue Light bounce spilled onto the beveled collar facing the glowing eye
      ctx.fillStyle = g.innerBounce;
      ctx.fill(STATIC_PATHS.innerBevel);

      // Subtle dark ambient occlusion along the inner edge hugging the core
      ctx.strokeStyle = 'rgba(6, 8, 14, 0.55)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(21.5, -15.5);
      ctx.quadraticCurveTo(27.2, 0, 21.5, 15.5);
      ctx.stroke();

      // Recessed metallic horizontal split slot on Left & Right wings (just like Bungie's 3D model!)
      if (isHorizontal) {
        ctx.fillStyle = pal.slotMetal;
        ctx.fill(STATIC_PATHS.sideSlot);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(32, -1.7);
        ctx.lineTo(62.5, -3.1);
        ctx.stroke();
        // Tiny warm metallic mechanical detail inside the slot
        ctx.fillStyle = pal.slotAccent;
        ctx.fillRect(46, -0.8, 7.5, 1.6);
      }

      // Damaged Red War Shell soot, battle scuffs, and chipped paint revealing dark gunmetal!
      if (pal.damaged) {
        ctx.fillStyle = 'rgba(14, 14, 18, 0.34)';
        ctx.beginPath();
        ctx.ellipse(47, i % 2 === 0 ? -9 : 8, 13, 6.5, 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(32, i % 2 === 0 ? 12 : -11, 9, 5, -0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(24, 24, 30, 0.78)';
        ctx.lineWidth = 1.15;
        ctx.stroke(STATIC_PATHS.damageScuff);
      }

      ctx.restore(); // end clip

      // Crisp chamfered outer edge & central 3D ridge specular highlight
      ctx.strokeStyle = pal.edgeDark;
      ctx.lineWidth = 1.25;
      ctx.lineJoin = 'round';
      ctx.stroke(STATIC_PATHS.wingFull);

      if (isTopOrBottom) {
        // Sharp 3D pyramidal central crest specular highlight
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.moveTo(26.5, 0);
        ctx.lineTo(62.5, 0);
        ctx.stroke();
      }

      // Subtle diagonal chamfer bevel highlight along upper-left edge
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.moveTo(29.0, -26.5);
      ctx.lineTo(61.5, -5.2);
      ctx.stroke();

      ctx.restore();
    }
    ctx.restore();

    // 7. Realistic Metallic Chrome Bezel + Concave Sapphire Glass + Cyan DIAMOND Optic Eye
    const eyeOX = state.lookX * 4.8;
    const eyeOY = state.lookY * 4.4;

    ctx.save();
    ctx.translate(eyeOX, eyeOY);

    // Deep drop shadow cast by metallic optic housing
    ctx.fillStyle = 'rgba(2, 4, 8, 0.65)';
    ctx.beginPath();
    ctx.arc(0.8, 1.4, 19.2, 0, Math.PI * 2);
    ctx.fill();

    // Outer dark mechanical flange
    ctx.fillStyle = '#141821';
    ctx.beginPath();
    ctx.arc(0, 0, 18.8, 0, Math.PI * 2);
    ctx.fill();

    // Brushed metallic chrome bezel ring (prominent in both official Bungie renders!)
    ctx.strokeStyle = g.chromeBezel;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 16.8, 0, Math.PI * 2);
    ctx.stroke();

    // Recessed sapphire-obsidian concave glass dome
    ctx.fillStyle = g.glassDome;
    ctx.beginPath();
    ctx.arc(0, 0, 15.2, 0, Math.PI * 2);
    ctx.fill();

    const happyClose = state.humIntensity > 0.25
      ? Math.min(0.82, (state.humIntensity - 0.25) * 1.15)
      : 0;
    const lidClose = Math.max(state.blinkAmount, happyClose);
    const flick = pal.damaged ? state.opticFlicker : 1.0;

    // Luminous Traveler-Light ambient bloom inside the glass dome
    ctx.save();
    ctx.globalAlpha = flick * (0.88 + state.scanPulse * 0.35 + state.humIntensity * 0.22);
    ctx.fillStyle = g.opticHalo;
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (lidClose > 0.78 && happyClose > state.blinkAmount) {
      // Happy resonant glowing cyan smile arc when stroked/petted!
      ctx.strokeStyle = pal.eyeCore;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 2.4, 7.0, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      ctx.strokeStyle = pal.eyeMid;
      ctx.lineWidth = 4.4;
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.arc(0, 2.4, 7.0, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else {
      // Authentic Destiny 2 glowing cyan DIAMOND optic with concentric inner diamond + cross-reticle
      ctx.save();
      ctx.scale(1, Math.max(0.08, 1 - lidClose * 0.92));
      ctx.globalAlpha = flick;

      // Outer glowing cyan diamond
      ctx.fillStyle = g.opticIris;
      ctx.fill(STATIC_PATHS.eyeDiamondOuter);

      // Subtle dark-blue concentric inner diamond ring (matches real Bungie optic!)
      ctx.strokeStyle = 'rgba(10, 68, 128, 0.78)';
      ctx.lineWidth = 1.25;
      ctx.stroke(STATIC_PATHS.eyeDiamondMid);

      // Fine cross-hair reticle slits dividing the diamond into 4 facets
      ctx.strokeStyle = 'rgba(12, 74, 138, 0.55)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(0, -9.2);
      ctx.lineTo(0, 9.2);
      ctx.moveTo(-9.2, 0);
      ctx.lineTo(9.2, 0);
      ctx.stroke();

      // Bright incandescent diamond center core
      ctx.fillStyle = '#ffffff';
      ctx.save();
      const pulseScale = 1 + state.scanPulse * 0.35;
      ctx.scale(pulseScale, pulseScale);
      ctx.fill(STATIC_PATHS.eyeDiamondCore);
      ctx.restore();

      ctx.restore();
    }

    // Realistic curved glass lens specular highlight & lower rim reflection
    ctx.strokeStyle = 'rgba(220, 238, 255, 0.48)';
    ctx.lineWidth = 1.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 12.6, Math.PI * 1.10, Math.PI * 1.46);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
    ctx.beginPath();
    ctx.ellipse(-5.2, -5.8, 2.4, 1.3, -0.65, 0, Math.PI * 2);
    ctx.fill();

    // Subtle status pip on lower bezel when a Scan Charge is ready
    if (state.scanCharges > 0) {
      ctx.fillStyle = '#7bf5ff';
      ctx.beginPath();
      ctx.arc(0, 16.8, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore(); // end optic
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
        : `rgba(128, 232, 255, ${m.life * 0.76})`;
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

    // Play a soft authentic Ghost chirp once when entering full happy resonance
    if (state.humIntensity > 0.65 && !state.humChirpPlayed) {
      state.humChirpPlayed = true;
      audio.playChirp(1.02);
    } else if (state.humIntensity < 0.1) {
      state.humChirpPlayed = false;
    }

    audio.updateHum(state.humIntensity);

    state.hoverPhase = (state.hoverPhase + dt * (1.72 + state.humIntensity * 0.6)) % (Math.PI * 2);
    state.scanPulse = Math.max(0, state.scanPulse - dt * 0.55);
    state.bobBounce = Math.max(0, state.bobBounce - dt * 3.2);

    if (state.humIntensity > 0.15) {
      state.shellSpinVel += (0.75 * state.humIntensity - state.shellSpinVel) * Math.min(1, dt * 3.0);
      if (Math.random() < dt * 2.4 * state.humIntensity) {
        spawnMotes(1, 'cyan');
      }
    } else {
      state.shellSpinVel *= Math.max(0, 1 - dt * 3.5);
      if (Math.abs(state.shellSpinVel) < 0.01) state.shellSpinVel = 0;
    }

    if (Math.abs(state.shellSpinVel) > 0.005) {
      state.shellSpin = (state.shellSpin + state.shellSpinVel * dt) % (Math.PI * 2);
    } else {
      // Gently settle cleanly upright (nearest 90-degree multiple)
      const snap = Math.round(state.shellSpin / (Math.PI / 2)) * (Math.PI / 2);
      state.shellSpin += (snap - state.shellSpin) * Math.min(1, dt * 3.4);
    }

    let wantTilt = Math.sin(state.hoverPhase * 0.5) * 0.03;
    let wantLookX = 0;
    let wantLookY = 0;
    if (state.hoveringGhost && !state.isDragging) {
      const rx = Math.max(-65, Math.min(65, state.cursorX - CENTER_X));
      const ry = Math.max(-65, Math.min(65, state.cursorY - CENTER_Y));
      wantTilt = (rx / 65) * (0.12 + state.humIntensity * 0.05);
      wantLookX = rx / 65;
      wantLookY = ry / 65;
    }
    state.tiltAngle += (wantTilt - state.tiltAngle) * Math.min(1, dt * 6.5);
    state.lookX += (wantLookX - state.lookX) * Math.min(1, dt * 7.5);
    state.lookY += (wantLookY - state.lookY) * Math.min(1, dt * 7.5);

    state.blinkTimer -= dt;
    if (state.blinkTimer <= 0) {
      state.blinkAmount = Math.min(1, state.blinkAmount + dt * 14);
      if (state.blinkAmount >= 1) {
        state.blinkTimer = 3.8 + Math.random() * 5.2;
      }
    } else if (state.blinkAmount > 0) {
      state.blinkAmount = Math.max(0, state.blinkAmount - dt * 11);
    }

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
