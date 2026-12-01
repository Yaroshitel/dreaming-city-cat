(() => {
  const DREAMING_CITY_CATS = [
    { zone: 'Divalian Mists', loot: 'Tigerspite', type: 'Legendary Auto Rifle' },
    { zone: 'The Strand', loot: 'Twilight Oath', type: 'Legendary Sniper Rifle' },
    { zone: 'Gardens of Esila', loot: 'Waking Vigil', type: 'Legendary Hand Cannon' },
    { zone: 'Spine of Keres', loot: 'Vouchsafe', type: 'Legendary Scout Rifle' },
    { zone: 'Rheasilvia', loot: 'Retold Tale', type: 'Legendary Shotgun' },
    { zone: "Harbinger's Seclude", loot: 'Sleepless', type: 'Legendary Rocket Launcher' },
    { zone: 'Rheasilvia Temple', loot: 'Abide the Return', type: 'Legendary Sword' },
    { zone: 'The Confluence', loot: 'Reverie Dawn Hood', type: 'Legendary Armor' },
    { zone: "Queen's Court", loot: 'Ennead', type: 'Dreaming City Emblem' }
  ];

  const STORAGE_KEY = 'dreaming_city_cat_save_v2';

  // Migrate v1 progress if present
  const saved = (() => {
    try {
      const v2 = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (v2) return v2;
      const v1 = JSON.parse(localStorage.getItem('dreaming_city_cat_save_v1') || '{}');
      return {
        coat: 'slate',
        scale: 1.0,
        soundEnabled: v1.soundEnabled !== false,
        unlockedCats: Array.isArray(v1.unlockedCats) ? v1.unlockedCats : [],
        smallGifts: typeof v1.smallGifts === 'number' ? v1.smallGifts : 1,
        mintResonance: typeof v1.mintResonance === 'number' ? v1.mintResonance : 0
      };
    } catch {
      return {};
    }
  })();

  const state = {
    coat: ['slate', 'alabaster', 'starcat', 'tabby'].includes(saved.coat) ? saved.coat : 'slate',
    scale: typeof saved.scale === 'number' ? saved.scale : 1.0,
    soundEnabled: saved.soundEnabled !== false,
    unlockedCats: Array.isArray(saved.unlockedCats) ? saved.unlockedCats : [],
    smallGifts: typeof saved.smallGifts === 'number' ? saved.smallGifts : 1,
    mintResonance: typeof saved.mintResonance === 'number' ? saved.mintResonance : 0,

    // Interaction & Dragging (via OS screen coordinates -> zero stuck mouse)
    hoveringCat: false,
    pointerDown: false,
    isDragging: false,
    downScreenX: 0,
    downScreenY: 0,
    lastScreenX: 0,
    lastScreenY: 0,
    lastClientX: 220,
    lastClientY: 200,
    cursorX: 220,
    cursorY: 200,

    // Natural, continuous phase accumulators (prevents fast tail whipping!)
    breathPhase: 0,
    tailPhase: 0,
    purrIntensity: 0,
    petWarmup: 0,         // seconds of continuous stroking; purr starts after ~2.0s!
    lastStrokeAt: -10,    // timestamp (sec) of last continuous stroke

    // Organic pose offsets
    headTilt: 0,
    headTurnX: 0,
    headDipY: 0,
    earTwitchL: 0,
    earTwitchR: 0,
    blinkTimer: 3.5,
    blinkAmount: 0,
    giftShimmer: 0
  };

  function getSnapshot() {
    return {
      coat: state.coat,
      scale: state.scale,
      soundEnabled: state.soundEnabled,
      unlockedCats: state.unlockedCats,
      smallGifts: state.smallGifts,
      mintResonance: state.mintResonance
    };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(getSnapshot()));
    } catch {}
  }

  // DOM Elements
  const canvas = document.getElementById('cat-canvas');
  const ctx = canvas.getContext('2d');
  const hitbox = document.getElementById('cat-hitbox');

  const audio = new window.AwokenCatAudio();
  audio.enabled = state.soundEnabled;

  const CW = 260;
  const CH = 310;
  function setupCanvas() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = CW * dpr;
    canvas.height = CH * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  setupCanvas();

  const giftMotes = [];
  const starcatPinpoints = Array.from({ length: 28 }, () => ({
    x: (Math.random() - 0.5) * 90,
    y: -115 + Math.random() * 125,
    r: 0.55 + Math.random() * 0.9,
    phase: Math.random() * Math.PI * 2
  }));

  function syncHitboxAndRects() {
    const effScale = state.scale * 1.15;
    const w = Math.round(98 * effScale);
    const h = Math.round(156 * effScale);
    const left = Math.round(130 - w / 2);
    const top = Math.round(272 - h);

    hitbox.style.left = `${left}px`;
    hitbox.style.top = `${top}px`;
    hitbox.style.width = `${w}px`;
    hitbox.style.height = `${h}px`;

    const rects = [{ x: left - 4, y: top - 4, w: w + 8, h: h + 8 }];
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

  function showToast(title, sub, icon = '❖') {
    if (window.desktopPet) {
      window.desktopPet.showToastWindow({ title, sub, icon });
    }
  }

  function petCat(moveDist, isClick = false) {
    if (!isClick && moveDist < 1.5) return;

    if (isClick) {
      // Single click: polite meow (subject to cooldown), does NOT start purring!
      audio.playMew(0.97 + Math.random() * 0.06);
    } else {
      // Continuous stroking warms up purr timer
      state.lastStrokeAt = performance.now() / 1000;
    }

    const prevGifts = state.smallGifts;
    const prevPct = Math.floor(state.mintResonance);
    state.mintResonance += isClick ? 5 : Math.min(2.0, moveDist * 0.07);
    if (state.mintResonance >= 100) {
      state.mintResonance -= 100;
      state.smallGifts += 1;
      if (prevGifts === 0) {
        showToast('A Small Gift', 'Smells faintly of mint • Right-click to offer', '✦');
      }
      saveState();
      syncMenu();
    } else if (Math.floor(state.mintResonance) !== prevPct) {
      if (window.desktopPet) window.desktopPet.syncMenuState(getSnapshot());
    }
  }

  hitbox.addEventListener('mouseenter', () => {
    state.hoveringCat = true;
  });

  hitbox.addEventListener('mouseleave', () => {
    if (!state.isDragging) {
      state.hoveringCat = false;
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

    if (state.hoveringCat && !state.pointerDown) {
      petCat(moveDist, false);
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

    if (!wasDragging && e.button === 0 && state.hoveringCat) {
      petCat(0, true);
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

  // Right-click opens / toggles movable Menu Window
  hitbox.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    audio.ensureContext();
    if (window.desktopPet) {
      window.desktopPet.toggleMenuWindow(getSnapshot());
    }
  });

  function presentSmallGift() {
    audio.ensureContext();
    if (state.smallGifts <= 0) {
      audio.playMew(0.85);
      showToast('You Lack Something', `Pet cat to gather Mint (${Math.floor(state.mintResonance)}%)`, '✧');
      return;
    }

    state.smallGifts -= 1;
    state.giftShimmer = 1.0;
    audio.playGiftChime();

    for (let i = 0; i < 12; i++) {
      giftMotes.push({
        x: 130 + (Math.random() - 0.5) * 56,
        y: 195 + (Math.random() - 0.5) * 70,
        vx: (Math.random() - 0.5) * 12,
        vy: -14 - Math.random() * 18,
        r: 1.2 + Math.random() * 1.6,
        life: 1.0
      });
    }

    const idx = state.unlockedCats.length;
    if (idx < DREAMING_CITY_CATS.length) {
      const item = DREAMING_CITY_CATS[idx];
      state.unlockedCats.push(idx);
      if (state.unlockedCats.length === 9) {
        setTimeout(() => audio.playTriumphFanfare(), 350);
        showToast('Remember Your Manners (9/9)', 'Triumph Complete • Ennead Unlocked', '♛');
      } else {
        showToast(item.loot, `${item.zone} (${state.unlockedCats.length} / 9)`, '❖');
      }
    } else {
      const pick = DREAMING_CITY_CATS[Math.floor(Math.random() * 8)];
      showToast(pick.loot, pick.type, '❖');
    }

    saveState();
    syncMenu();
  }

  if (window.desktopPet) {
    window.desktopPet.onCommand((action, payload) => {
      if (action === 'present-gift') {
        presentSmallGift();
      } else if (action === 'pet-burst') {
        petCat(0, true);
      } else if (action === 'set-coat') {
        state.coat = payload;
        saveState();
        syncMenu();
      } else if (action === 'set-scale') {
        state.scale = payload;
        saveState();
        syncMenu();
      } else if (action === 'toggle-sound') {
        state.soundEnabled = !state.soundEnabled;
        audio.enabled = state.soundEnabled;
        if (state.soundEnabled) audio.playMew(1.0);
        saveState();
        syncMenu();
      } else if (action === 'open-menu') {
        window.desktopPet.toggleMenuWindow(getSnapshot());
      }
    });
  }

  // ============================================================================
  // NATURAL, PAINTERLY DESTINY 2 CAT ILLUSTRATION RENDERER
  // ============================================================================
  const COATS = {
    // Authentic Dreaming City statue: muted blue-grey slate stone with subtle Blueshift twilight sheen & tabby carvings
    slate: {
      lit: '#9aa0b5',
      mid: '#6e7388',
      dark: '#454859',
      deep: '#2d303d',
      chest: '#b4b9cb',
      stripe: 'rgba(34, 36, 48, 0.28)',
      iridescence: 'rgba(138, 122, 186, 0.18)',
      earInner: '#564d63',
      earTuft: '#aeb3c6',
      nose: '#464152',
      collar: '#9e8862',
      collarHi: '#cbb68c',
      irisTop: '#b79ced',
      irisBot: '#dfd2ff',
      eyeGlow: 'rgba(190, 160, 255, 0.28)'
    },
    // Pale weathered Awoken marble / Siamese stone points
    alabaster: {
      lit: '#e6e2dc',
      mid: '#c5bfb8',
      dark: '#8d8784',
      deep: '#5e595a',
      chest: '#f2efe9',
      stripe: 'rgba(82, 76, 84, 0.20)',
      iridescence: 'rgba(165, 185, 210, 0.16)',
      earInner: '#8f7d87',
      earTuft: '#ebe7e1',
      nose: '#6e5f66',
      collar: '#b5985a',
      collarHi: '#e3ca91',
      irisTop: '#9c8ce0',
      irisBot: '#d8cffc',
      eyeGlow: 'rgba(175, 155, 245, 0.24)'
    },
    // Season of the Wish Starcat: deep twilight indigo coat with faint celestial pinpoints
    starcat: {
      lit: '#473d66',
      mid: '#2b2442',
      dark: '#191429',
      deep: '#0f0c1a',
      chest: '#594e7d',
      stripe: 'rgba(12, 9, 24, 0.36)',
      iridescence: 'rgba(92, 168, 210, 0.20)',
      earInner: '#3b2954',
      earTuft: '#7c70a3',
      nose: '#2a223d',
      collar: '#8b78a8',
      collarHi: '#bca9d9',
      irisTop: '#c5adff',
      irisBot: '#f0e8ff',
      eyeGlow: 'rgba(205, 180, 255, 0.35)'
    },
    // Classic Destiny 2 Widow's Court / Tower warm orange-sandstone tabby
    tabby: {
      lit: '#d69863',
      mid: '#b57441',
      dark: '#7d4b27',
      deep: '#4f2e17',
      chest: '#ebd0b3',
      stripe: 'rgba(84, 42, 16, 0.34)',
      iridescence: 'rgba(255, 215, 165, 0.12)',
      earInner: '#9e6862',
      earTuft: '#edd4ba',
      nose: '#8c524d',
      collar: '#697d75',
      collarHi: '#95ada3',
      irisTop: '#8ab86e',
      irisBot: '#cde6a8',
      eyeGlow: 'rgba(185, 225, 145, 0.18)'
    }
  };

  function paintShadedPath(ctx, path2d, pal, x0, y0, x1, y1, includeStars = false, time = 0) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, pal.lit);
    g.addColorStop(0.52, pal.mid);
    g.addColorStop(1, pal.dark);
    ctx.fillStyle = g;
    ctx.fill(path2d);

    // Subtle Dreaming City twilight sheen on right-upper flank
    ctx.save();
    ctx.clip(path2d);
    const irid = ctx.createRadialGradient(18, -52, 4, 16, -46, 68);
    irid.addColorStop(0, pal.iridescence);
    irid.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = irid;
    ctx.fillRect(-90, -160, 180, 200);

    if (includeStars && state.coat === 'starcat') {
      starcatPinpoints.forEach((s) => {
        const a = 0.18 + 0.35 * Math.abs(Math.sin(time * 1.1 + s.phase));
        ctx.fillStyle = `rgba(225, 220, 255, ${a})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    if (state.giftShimmer > 0.01) {
      ctx.fillStyle = `rgba(195, 235, 220, ${state.giftShimmer * 0.22})`;
      ctx.fillRect(-90, -160, 180, 200);
    }
    ctx.restore();
  }

  function renderCat(time, dt) {
    ctx.clearRect(0, 0, CW, CH);
    const pal = COATS[state.coat] || COATS.slate;

    // Anchor at paws resting point: (130, 262) inside 260x310 canvas
    ctx.save();
    ctx.translate(130, 262);
    const effScale = state.scale * 1.15;
    ctx.scale(effScale, effScale);

    // 1. Soft, natural contact shadow directly under paws & seated rump
    const shadowGrad = ctx.createRadialGradient(4, 5, 4, 4, 5, 48);
    shadowGrad.addColorStop(0, 'rgba(8, 8, 14, 0.42)');
    shadowGrad.addColorStop(0.65, 'rgba(8, 8, 14, 0.14)');
    shadowGrad.addColorStop(1, 'rgba(8, 8, 14, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(4, 5, 48, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Subtle calm breathing expansion
    const breathY = Math.sin(state.breathPhase) * (0.75 + state.purrIntensity * 0.5);
    const purrTremor = state.purrIntensity > 0.25 ? Math.sin(time * 34) * state.purrIntensity * 0.2 : 0;
    ctx.translate(purrTremor, 0);

    // 2. Seated 3/4 Torso, Ribcage & Tucked Hind Haunch
    ctx.save();
    const torsoPath = new Path2D();
    torsoPath.moveTo(-14, -76 + breathY * 0.5);
    torsoPath.bezierCurveTo(-23, -61 + breathY * 0.5, -25, -44, -23, -22);
    torsoPath.bezierCurveTo(-22, -10, -21, 0, -17, 4);
    torsoPath.lineTo(24, 4);
    torsoPath.bezierCurveTo(38, 4, 42, -8, 39, -24);
    torsoPath.bezierCurveTo(36, -40, 29, -56, 18, -71 + breathY * 0.5);
    torsoPath.quadraticCurveTo(14, -77 + breathY * 0.5, 11, -78 + breathY * 0.5);
    torsoPath.closePath();

    paintShadedPath(ctx, torsoPath, pal, -26, -86, 38, 8, true, time);

    ctx.save();
    ctx.clip(torsoPath);

    // Subtle tabby flank/haunch markings
    ctx.strokeStyle = pal.stripe;
    ctx.lineCap = 'round';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(13, -53);
    ctx.quadraticCurveTo(25, -49, 32, -41);
    ctx.moveTo(15, -41);
    ctx.quadraticCurveTo(28, -37, 36, -28);
    ctx.moveTo(19, -27);
    ctx.quadraticCurveTo(31, -23, 38, -14);
    ctx.stroke();

    // Tucked hind-leg / thigh anatomical crease shadow
    const haunchShadow = ctx.createLinearGradient(6, -36, 22, 2);
    haunchShadow.addColorStop(0, 'rgba(15, 15, 25, 0)');
    haunchShadow.addColorStop(0.55, 'rgba(15, 15, 25, 0.26)');
    haunchShadow.addColorStop(1, 'rgba(15, 15, 25, 0.12)');
    ctx.strokeStyle = haunchShadow;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(14, -36);
    ctx.bezierCurveTo(8, -24, 9, -8, 17, 3);
    ctx.stroke();

    // Soft recessed shadow behind near foreleg
    ctx.fillStyle = 'rgba(14, 14, 24, 0.16)';
    ctx.beginPath();
    ctx.ellipse(2, -16, 6, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    ctx.restore();

    // 3. Anatomical Front Forelegs & Soft Paws (seamless top blend into chest!)
    const drawForeleg = (offsetX, offsetY, isBackLeg) => {
      ctx.save();
      ctx.translate(offsetX, offsetY);

      const legPath = new Path2D();
      legPath.moveTo(-7.2, -46);
      legPath.quadraticCurveTo(0, -54, 7.2, -46);
      legPath.bezierCurveTo(7.0, -26, 5.8, -11, 6.5, -0.5);
      legPath.bezierCurveTo(8.6, 2.2, 8.4, 6.8, 4.2, 7.2);
      legPath.lineTo(-3.8, 7.2);
      legPath.bezierCurveTo(-8.6, 6.8, -9.0, 2.2, -7.0, -0.5);
      legPath.bezierCurveTo(-6.2, -10, -7.4, -25, -7.2, -46);
      legPath.closePath();

      if (isBackLeg) {
        const bg = ctx.createLinearGradient(-10, -86, 16, 8);
        bg.addColorStop(0, pal.lit);
        bg.addColorStop(0.45, pal.mid);
        bg.addColorStop(1, pal.dark);
        ctx.fillStyle = bg;
        ctx.fill(legPath);
      } else {
        const creaseGrad = ctx.createLinearGradient(0, -44, 0, 4);
        creaseGrad.addColorStop(0, 'rgba(12, 12, 22, 0)');
        creaseGrad.addColorStop(0.35, 'rgba(12, 12, 22, 0.28)');
        creaseGrad.addColorStop(1, 'rgba(12, 12, 22, 0.34)');
        ctx.fillStyle = creaseGrad;
        ctx.fillRect(-9.5, -42, 4.5, 48);

        paintShadedPath(ctx, legPath, pal, -23, -86, 41, 8, false, time);
      }

      ctx.save();
      ctx.clip(legPath);
      ctx.strokeStyle = pal.stripe;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-5.5, -20);
      ctx.lineTo(4.5, -18.5);
      ctx.moveTo(-5, -11.5);
      ctx.lineTo(4.5, -10);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(18, 18, 28, 0.30)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(-2.4, 3.2);
      ctx.lineTo(-2.6, 7.0);
      ctx.moveTo(1.8, 3.2);
      ctx.lineTo(1.6, 7.0);
      ctx.stroke();
      ctx.restore();

      ctx.restore();
    };

    drawForeleg(-15.5, -1.5, true);
    drawForeleg(-3.5, 0, false);

    // Subtle feathered chest highlight (matches lit RGB with 0 alpha -> zero dark premultiplied ring!)
    ctx.save();
    const bibHi = ctx.createRadialGradient(-9, -55 + breathY * 0.5, 1, -9, -52, 20);
    bibHi.addColorStop(0, 'rgba(235, 238, 248, 0.24)');
    bibHi.addColorStop(1, 'rgba(235, 238, 248, 0)');
    ctx.fillStyle = bibHi;
    ctx.beginPath();
    ctx.ellipse(-9, -52 + breathY * 0.5, 15, 22, -0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 4. Tail — sweeping forward gracefully around the right rump toward the front paws!
    const tailCurlX = Math.sin(state.tailPhase) * (2.5 + state.purrIntensity * 2.2);
    const tailCurlY = Math.cos(state.tailPhase * 0.9) * (1.4 + state.purrIntensity * 1.6);

    ctx.save();
    const tailPath = new Path2D();
    tailPath.moveTo(35, -13);
    tailPath.bezierCurveTo(47, -7, 50, 4, 38 + tailCurlX * 0.5, 7.5 + tailCurlY * 0.4);
    tailPath.bezierCurveTo(27, 10, 15 + tailCurlX * 0.8, 9.5 + tailCurlY * 0.8, 9 + tailCurlX, 6.5 + tailCurlY);
    tailPath.bezierCurveTo(5 + tailCurlX, 4.5 + tailCurlY, 6 + tailCurlX, 0.5 + tailCurlY, 11 + tailCurlX * 0.8, 1.2 + tailCurlY * 0.7);
    tailPath.bezierCurveTo(18 + tailCurlX * 0.5, 2.5, 28, 3, 36, -1);
    tailPath.bezierCurveTo(40, -3, 39, -7, 32, -8);
    tailPath.closePath();

    ctx.fillStyle = 'rgba(10, 10, 18, 0.24)';
    ctx.beginPath();
    ctx.ellipse(25, 8.2, 20, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    paintShadedPath(ctx, tailPath, pal, 8, -18, 48, 12, true, time);

    ctx.save();
    ctx.clip(tailPath);
    ctx.strokeStyle = pal.stripe;
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(17 + tailCurlX * 0.6, 0);
    ctx.lineTo(16 + tailCurlX * 0.6, 11);
    ctx.moveTo(26 + tailCurlX * 0.3, 0);
    ctx.lineTo(25 + tailCurlX * 0.3, 11);
    ctx.stroke();
    ctx.restore();
    ctx.restore();

    // 5. Understated Awoken Metallic Collar nestled in neck crease
    ctx.save();
    ctx.translate(0, -76 + breathY * 0.55);
    const colGrad = ctx.createLinearGradient(-16, 0, 16, 4);
    colGrad.addColorStop(0, pal.collar);
    colGrad.addColorStop(0.45, pal.collarHi);
    colGrad.addColorStop(1, pal.deep);
    ctx.strokeStyle = colGrad;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14.5, -1);
    ctx.quadraticCurveTo(-1, 5.5, 13.5, -1.5);
    ctx.stroke();

    ctx.fillStyle = state.smallGifts > 0 ? '#a8dec0' : pal.collarHi;
    ctx.beginPath();
    ctx.ellipse(-1, 5.2, 2.8, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 6. Organic Feline Head, Rounded Ears, Tabby Brow & Slit-Pupil Eyes
    ctx.save();
    ctx.fillStyle = 'rgba(14, 14, 24, 0.24)';
    ctx.beginPath();
    ctx.ellipse(-1, -74 + breathY * 0.55, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(-1 + state.headTurnX, -95 + breathY * 0.65 + state.headDipY);
    ctx.rotate(state.headTilt);

    const drawNaturalEar = (side) => {
      const twitch = side < 0 ? state.earTwitchL : state.earTwitchR;
      const relaxAngle = side * state.purrIntensity * 0.09;
      ctx.save();
      ctx.translate(side * 14.2, -13);
      ctx.rotate(side * 0.12 + twitch + relaxAngle);

      const earPath = new Path2D();
      earPath.moveTo(side * -9, 4);
      earPath.bezierCurveTo(side * -7.5, -7, side * 0, -18.5, side * 8, -22);
      earPath.quadraticCurveTo(side * 11.8, -23, side * 12.2, -18.5);
      earPath.bezierCurveTo(side * 13.8, -9.5, side * 12.8, 1, side * 9.5, 9);
      earPath.closePath();
      paintShadedPath(ctx, earPath, pal, -14, -23, 14, 12, false, time);

      ctx.fillStyle = pal.earInner;
      ctx.beginPath();
      ctx.moveTo(side * -2.5, 2.5);
      ctx.bezierCurveTo(side * 0.5, -6, side * 5, -14.5, side * 8.8, -17.5);
      ctx.quadraticCurveTo(side * 10, -17.8, side * 10, -15.2);
      ctx.bezierCurveTo(side * 10.4, -8, side * 9.4, 0, side * 7, 6);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = pal.earTuft;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1.25;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(side * -1, 1);
      ctx.lineTo(side * 5.5, -4);
      ctx.moveTo(side * 0.5, -4);
      ctx.lineTo(side * 6.5, -9);
      ctx.stroke();
      ctx.globalAlpha = 1;

      ctx.restore();
    };

    drawNaturalEar(-1);
    drawNaturalEar(1);

    const headPath = new Path2D();
    headPath.moveTo(0, -23.5);
    headPath.bezierCurveTo(14, -23.5, 22, -16, 24, -6);
    headPath.bezierCurveTo(26.5, 2, 24.5, 10, 17, 15.5);
    headPath.bezierCurveTo(11, 19.5, 5.5, 21.5, 0, 21.5);
    headPath.bezierCurveTo(-5.5, 21.5, -11, 19.5, -17, 15.5);
    headPath.bezierCurveTo(-24.5, 10, -26.5, 2, -24, -6);
    headPath.bezierCurveTo(-22, -16, -14, -23.5, 0, -23.5);
    headPath.closePath();
    paintShadedPath(ctx, headPath, pal, -24, -26, 24, 24, true, time);

    ctx.save();
    ctx.clip(headPath);

    // Subtle lighter muzzle / lower-cheek volume
    const muzzleLight = ctx.createRadialGradient(0, 12, 1, 0, 12, 14);
    muzzleLight.addColorStop(0, pal.chest);
    muzzleLight.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = muzzleLight;
    ctx.beginPath();
    ctx.ellipse(0, 12.5, 12, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Classic feline forehead 'M' & cheek tabby lines
    ctx.strokeStyle = pal.stripe;
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    // Forehead brow 'M'
    ctx.moveTo(-8.5, -9);
    ctx.quadraticCurveTo(-5, -16.5, -2, -11);
    ctx.moveTo(8.5, -9);
    ctx.quadraticCurveTo(5, -16.5, 2, -11);
    ctx.moveTo(-4, -15);
    ctx.lineTo(-5.5, -21);
    ctx.moveTo(4, -15);
    ctx.lineTo(5.5, -21);
    // Swept cheek stripes from outer eye corners
    ctx.moveTo(-17, 1);
    ctx.quadraticCurveTo(-21, 3, -25, 2);
    ctx.moveTo(-15, 5.5);
    ctx.quadraticCurveTo(-20, 8, -24, 7.5);
    ctx.moveTo(17, 1);
    ctx.quadraticCurveTo(21, 3, 25, 2);
    ctx.moveTo(15, 5.5);
    ctx.quadraticCurveTo(20, 8, 24, 7.5);
    ctx.stroke();

    // Subtle nose-bridge plane shading
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.beginPath();
    ctx.moveTo(-3.2, -3);
    ctx.lineTo(3.2, -3);
    ctx.lineTo(2.4, 8);
    ctx.lineTo(-2.4, 8);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // Natural Cat Eyes (Almond shape + upper lash shadow + opalescent iris + vertical slit pupil)
    const purrClose = state.purrIntensity > 0.22
      ? Math.min(0.92, (state.purrIntensity - 0.22) * 1.25)
      : 0;
    const lidClose = Math.max(state.blinkAmount, purrClose);

    // Subtle eye tracking toward cursor (relative to cat head at (130, 145) in window)
    const lookX = Math.max(-1.6, Math.min(1.6, (state.cursorX - 130) * 0.012));
    const lookY = Math.max(-1.1, Math.min(1.1, (state.cursorY - 145) * 0.01));

    const drawCatEye = (side) => {
      ctx.save();
      ctx.translate(side * 10.2, -0.5);
      ctx.rotate(side * -0.09); // natural feline eye slant

      if (lidClose > 0.84) {
        // Calm, natural closed feline eyelid crease (not a glowing cartoon arc!)
        ctx.strokeStyle = pal.deep;
        ctx.lineWidth = 1.7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(side * -5.4, 0.4);
        ctx.quadraticCurveTo(0, 2.6, side * 5.2, -0.2);
        ctx.stroke();
      } else {
        const openH = 1 - lidClose * 0.82;
        ctx.scale(1, openH);

        // Restrained inner Dreaming City eye luminescence
        ctx.shadowColor = pal.eyeGlow;
        ctx.shadowBlur = 5;

        // Eye contour clip
        ctx.beginPath();
        ctx.moveTo(side * -5.4, 0.8);
        ctx.bezierCurveTo(side * -3.2, -4.6, side * 3.0, -4.5, side * 5.2, -0.3);
        ctx.bezierCurveTo(side * 3.2, 4.3, side * -2.8, 4.4, side * -5.4, 0.8);
        ctx.closePath();

        const irisGrad = ctx.createLinearGradient(0, -4.5, 0, 4.5);
        irisGrad.addColorStop(0, pal.irisTop);
        irisGrad.addColorStop(1, pal.irisBot);
        ctx.fillStyle = irisGrad;
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.save();
        ctx.clip();

        // Natural vertical feline slit pupil (dilates slightly when curious/gifted)
        const pupilW = 1.35 + state.giftShimmer * 1.4;
        ctx.fillStyle = '#1e182b';
        ctx.beginPath();
        ctx.ellipse(lookX * 0.65, lookY * 0.6, pupilW, 3.9, 0, 0, Math.PI * 2);
        ctx.fill();

        // Subtle upper eyelid shadow across top of iris
        ctx.fillStyle = 'rgba(20, 16, 32, 0.24)';
        ctx.fillRect(-7, -5, 14, 2.2);

        // Crisp natural specular catchlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
        ctx.beginPath();
        ctx.arc(-1.6 + lookX * 0.25, -1.5 + lookY * 0.2, 1.05, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();

        // Dark upper feline lash line
        ctx.strokeStyle = pal.deep;
        ctx.lineWidth = 1.35;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(side * -5.5, 0.8);
        ctx.bezierCurveTo(side * -3.2, -4.7, side * 3.0, -4.6, side * 5.3, -0.3);
        ctx.stroke();
      }
      ctx.restore();
    };

    drawCatEye(-1);
    drawCatEye(1);

    // Small anatomical feline nose & understated muzzle
    ctx.fillStyle = pal.nose;
    ctx.beginPath();
    ctx.moveTo(-2.7, 7.6);
    ctx.quadraticCurveTo(0, 6.9, 2.7, 7.6);
    ctx.lineTo(0, 10.6);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = pal.deep;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.05;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 10.5);
    ctx.lineTo(0, 12.3);
    ctx.moveTo(0, 12.3);
    ctx.quadraticCurveTo(-2.8, 14.2, -5.4, 12.8);
    ctx.moveTo(0, 12.3);
    ctx.quadraticCurveTo(2.8, 14.2, 5.4, 12.8);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Fine, natural downward-curving whiskers
    ctx.strokeStyle = 'rgba(225, 222, 236, 0.26)';
    ctx.lineWidth = 0.75;
    [-1, 1].forEach((s) => {
      ctx.beginPath();
      ctx.moveTo(s * 9, 10.5);
      ctx.quadraticCurveTo(s * 20, 10, s * 30, 12.5);
      ctx.moveTo(s * 9.5, 12.5);
      ctx.quadraticCurveTo(s * 19, 13.5, s * 28, 17);
      ctx.moveTo(s * 8, 14);
      ctx.quadraticCurveTo(s * 16, 16, s * 23, 20);
      ctx.stroke();
    });

    ctx.restore(); // End Head
    ctx.restore(); // End Root

    // 7. Faint gift motes (only visible for ~1.5s right when offering A Small Gift)
    for (let i = giftMotes.length - 1; i >= 0; i--) {
      const m = giftMotes[i];
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      m.life -= dt * 0.75;
      if (m.life <= 0) {
        giftMotes.splice(i, 1);
        continue;
      }
      ctx.fillStyle = `rgba(205, 235, 225, ${m.life * 0.65})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ============================================================================
  // ANIMATION LOOP (Properly integrated phases — smooth, slow, realistic motion)
  // ============================================================================
  let lastNow = performance.now();

  function tick(now) {
    const dt = Math.min(0.05, (now - lastNow) / 1000);
    lastNow = now;
    const time = now / 1000;

    // Require ~2 seconds of continuous petting before purring starts
    const activelyPetting = (time - state.lastStrokeAt) < 0.35;
    if (activelyPetting) {
      state.petWarmup = Math.min(3.2, state.petWarmup + dt);
    } else {
      state.petWarmup = Math.max(0, state.petWarmup - dt * 1.15);
    }

    const PURR_DELAY = 2.0;
    const targetPurr = state.petWarmup > PURR_DELAY
      ? Math.min(1, (state.petWarmup - PURR_DELAY) / 0.8)
      : 0;
    const fadeSpeed = targetPurr > state.purrIntensity ? 3.5 : 2.2;
    state.purrIntensity += (targetPurr - state.purrIntensity) * Math.min(1, dt * fadeSpeed);

    audio.updatePurr(state.purrIntensity);

    // Continuous phase integration -> ZERO sudden speed spikes when purr changes!
    state.breathPhase = (state.breathPhase + dt * (1.35 + state.purrIntensity * 0.55)) % (Math.PI * 2);
    state.tailPhase = (state.tailPhase + dt * (0.85 + state.purrIntensity * 0.45)) % (Math.PI * 2);

    state.giftShimmer = Math.max(0, state.giftShimmer - dt * 0.6);

    // Natural head turn & affectionate lean toward cursor
    let wantTilt = 0;
    let wantTurnX = 0;
    let wantDipY = 0;
    if (state.hoveringCat && !state.isDragging) {
      const rx = Math.max(-55, Math.min(55, state.cursorX - 130));
      const ry = Math.max(-55, Math.min(55, state.cursorY - 145));
      wantTilt = (rx / 55) * (0.09 + state.purrIntensity * 0.08);
      wantTurnX = (rx / 55) * 2.8;
      wantDipY = (ry / 55) * 1.8 - state.purrIntensity * 1.6;
    }
    state.headTilt += (wantTilt - state.headTilt) * Math.min(1, dt * 6.5);
    state.headTurnX += (wantTurnX - state.headTurnX) * Math.min(1, dt * 6.5);
    state.headDipY += (wantDipY - state.headDipY) * Math.min(1, dt * 6.5);

    // Slow, natural feline blink
    state.blinkTimer -= dt;
    if (state.blinkTimer <= 0) {
      state.blinkAmount = Math.min(1, state.blinkAmount + dt * 13);
      if (state.blinkAmount >= 1) {
        state.blinkTimer = 3.5 + Math.random() * 5.0;
      }
    } else if (state.blinkAmount > 0) {
      state.blinkAmount = Math.max(0, state.blinkAmount - dt * 10);
    }

    // Occasional subtle ear flick
    if (Math.random() < dt * 0.3) {
      if (Math.random() < 0.5) state.earTwitchL = -0.11;
      else state.earTwitchR = 0.11;
    }
    state.earTwitchL += (0 - state.earTwitchL) * Math.min(1, dt * 9);
    state.earTwitchR += (0 - state.earTwitchR) * Math.min(1, dt * 9);

    renderCat(time, dt);
    requestAnimationFrame(tick);
  }

  requestAnimationFrame(tick);
})();
