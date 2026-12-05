/* =========================================================
   ADVENT CALENDAR — add-on
   Nutzt vorhandene Globals: supabaseClient, currentRole,
   uploadImage(), compressImage(), readFileAsDataURL(),
   loadImageElement(), openImageViewer()
   ========================================================= */
(function () {
  'use strict';

  const STATE = {
    doors: [],
    progress: {},
    loaded: false,
    year: new Date().getFullYear()
  };

  const $ = (id) => document.getElementById(id);

  /* ---------------- Helpers ---------------- */
  function whenReady(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function shuffleWith(arr, rng) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function isDecember() { return new Date().getMonth() === 11; }

  function todayDay() {
    const d = new Date();
    return isDecember() ? d.getDate() : 0;
  }

  function isDoorOpen(day) {
    const t = todayDay();
    return t >= 1 && day <= Math.min(t, 24);
  }

  function daysUntilChristmas() {
    const now = new Date();
    const y = now.getFullYear();
    let xmas = new Date(y, 11, 25);
    if (now.getTime() > new Date(y, 11, 25, 23, 59, 59).getTime()) xmas = new Date(y + 1, 11, 25);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.max(0, Math.round((xmas - today) / 86400000));
  }

  function countdownText() {
    const n = daysUntilChristmas();
    if (n === 0) return '🎄 Merry Christmas! 🎄';
    if (n === 1) return '🎄 1 day until Christmas';
    return '🎄 ' + n + ' days until Christmas';
  }

  function subtitleText() {
    if (isDecember()) return countdownText();
    return 'the advent calendar opens on December 1 🎄';
  }

  let toastTimer = null;
  function toast(msg) {
    let el = $('adventToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'adventToast';
      el.className = 'advent-toast';
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.style.display = 'none'; }, 2300);
  }

  /* ---------------- UI injection ---------------- */
  const HOUSE_SVG = [
    '<svg class="advent-house-svg" viewBox="0 0 400 1100" preserveAspectRatio="xMidYMid meet" aria-hidden="true">',
    '  <defs>',
    '    <linearGradient id="advWall" x1="0" y1="0" x2="0" y2="1">',
    '      <stop offset="0%" stop-color="#f9ebd8"/>',
    '      <stop offset="100%" stop-color="#ecd3b8"/>',
    '    </linearGradient>',
    '    <linearGradient id="advRoof" x1="0" y1="0" x2="0" y2="1">',
    '      <stop offset="0%" stop-color="#3a6b5b"/>',
    '      <stop offset="100%" stop-color="#23463b"/>',
    '    </linearGradient>',
    '  </defs>',
    '  <ellipse cx="200" cy="1076" rx="190" ry="20" fill="#eef5fa"/>',
    '  <ellipse cx="200" cy="1081" rx="168" ry="15" fill="#ffffff"/>',
    '  <rect x="292" y="100" width="32" height="110" rx="3" fill="#9c5a4a"/>',
    '  <rect x="286" y="92" width="44" height="14" rx="5" fill="#f7fbfd"/>',
    '  <rect x="30" y="210" width="340" height="870" rx="8" fill="url(#advWall)" stroke="#d8bfa5" stroke-width="2"/>',
    '  <line x1="30" y1="210" x2="370" y2="210" stroke="#e2cbb2" stroke-width="2"/>',
    '  <polygon points="200,60 384,210 16,210" fill="url(#advRoof)"/>',
    '  <polygon points="200,60 384,210 16,210" fill="none" stroke="#1d3a31" stroke-width="3" stroke-linejoin="round"/>',
    '  <path d="M16 210 Q108 228 200 222 Q292 228 384 210 L384 223 Q292 242 200 236 Q108 242 16 223 Z" fill="#f7fbfd"/>',
    '  <circle cx="120" cy="222" r="6" fill="#f7fbfd"/>',
    '  <circle cx="270" cy="226" r="5" fill="#f7fbfd"/>',
    '  <path d="M200 30 L206 46 L223 48 L210 58 L214 75 L200 66 L186 75 L190 58 L177 48 L194 46 Z" fill="#f2c14e" stroke="#d9a93a" stroke-width="1.5"/>',
    '  <path d="M40 196 Q120 214 200 208 Q280 214 360 196" fill="none" stroke="#4a7a66" stroke-width="2.5"/>',
    '  <circle cx="80" cy="200" r="2.6" fill="#f2c14e"/>',
    '  <circle cx="140" cy="206" r="2.6" fill="#d94f4f"/>',
    '  <circle cx="200" cy="208" r="2.6" fill="#f2c14e"/>',
    '  <circle cx="260" cy="206" r="2.6" fill="#d94f4f"/>',
    '  <circle cx="320" cy="200" r="2.6" fill="#f2c14e"/>',
    '</svg>'
  ].join('\n');

  function injectUI() {
    const tabs = document.querySelector('.nav-tabs');
    if (tabs && !$('tab-advent')) {
      const btn = document.createElement('button');
      btn.id = 'tab-advent';
      btn.className = 'nav-btn';
      btn.type = 'button';
      btn.textContent = '🎄 Advent';
      btn.addEventListener('click', function () { switchTab('advent'); });
      tabs.insertBefore(btn, tabs.firstChild);
    }

    const appScreen = $('app-screen');
    if (appScreen && !$('page-advent')) {
      const page = document.createElement('div');
      page.id = 'page-advent';
      page.className = 'page';
      page.innerHTML =
        '<h1>our advent 🎄</h1>' +
        '<p class="subtitle" id="adventSubtitle">a little house full of surprises</p>' +
        '<div class="advent-house-wrap" id="adventHouseWrap">' +
        HOUSE_SVG +
        '<div class="advent-snow" id="adventSnow"></div>' +
        '<div class="advent-doors" id="adventDoors"></div>' +
        '<button type="button" id="adventEditBtn" class="advent-edit-btn" title="Edit doors">✏️</button>' +
        '</div>';
      const inbox = $('page-inbox');
      appScreen.insertBefore(page, inbox || appScreen.firstChild);

      const editBtn = $('adventEditBtn');
      if (editBtn) editBtn.addEventListener('click', openEditor);
    }
  }

  /* ---------------- Seeded layout ---------------- */
  let slotCache = { year: null, slots: null };

  function buildSlots(year) {
    if (slotCache.year === year) return slotCache.slots;

    const xCols = [22, 50, 78];
    const yRows = [25, 34.6, 44.2, 53.8, 63.4, 73, 82.6, 92.2];
    const base = [];
    for (let r = 0; r < yRows.length; r++) {
      for (let c = 0; c < xCols.length; c++) base.push({ x: xCols[c], y: yRows[r] });
    }

    const rng = mulberry32(year * 7919 + 13);
    const shuffled = shuffleWith(base, rng);
    const slots = shuffled.map(function (s) {
      const jx = (rng() - 0.5) * 2;
      const jy = (rng() - 0.5) * 0.8;
      const rot = (rng() - 0.5) * 8;
      return {
        x: Math.round((s.x + jx) * 100) / 100,
        y: Math.round((s.y + jy) * 100) / 100,
        rot: Math.round(rot * 10) / 10
      };
    });

    slotCache = { year: year, slots: slots };
    return slots;
  }

  function initSnow() {
    const box = $('adventSnow');
    if (!box || box.dataset.done) return;
    box.dataset.done = '1';
    const count = window.innerWidth < 480 ? 32 : 52;
    const glyphs = ['❄', '•', '❅', '❆'];
    for (let i = 0; i < count; i++) {
      const f = document.createElement('span');
      f.className = 'snowflake';
      f.textContent = glyphs[i % glyphs.length];
      f.style.left = (Math.random() * 100).toFixed(2) + '%';
      f.style.fontSize = (6 + Math.random() * 10).toFixed(1) + 'px';
      f.style.animationDuration = (6 + Math.random() * 8).toFixed(1) + 's';
      f.style.animationDelay = (-Math.random() * 12).toFixed(1) + 's';
      f.style.opacity = (0.35 + Math.random() * 0.6).toFixed(2);
      box.appendChild(f);
    }
  }

  /* ---------------- Data ---------------- */
  async function loadAdventDoors(force) {
    if (STATE.loaded && !force) {
      await loadProgress();
      renderDoors();
      return;
    }
    try {
      const res = await supabaseClient.from('advent_doors').select('*');
      if (res.error) console.warn('Advent doors:', res.error.message);
      STATE.doors = res.data || [];
      STATE.loaded = true;
    } catch (e) {
      console.warn('Advent doors error:', e);
    }
    await loadProgress();
    renderDoors();
  }

  async function loadProgress() {
    STATE.progress = {};
    if (!currentRole) return;
    try {
      const res = await supabaseClient.from('advent_progress').select('*').eq('role', currentRole);
      if (res.error) { console.warn('Advent progress:', res.error.message); return; }
      (res.data || []).forEach(function (row) {
        if (row.solved) STATE.progress[Number(row.day)] = true;
      });
    } catch (e) { /* ignore */ }
  }

  function findDoor(day) {
    for (let i = 0; i < STATE.doors.length; i++) {
      if (Number(STATE.doors[i].day) === Number(day)) return STATE.doors[i];
    }
    return null;
  }

  /* ---------------- Rendering ---------------- */
  function renderDoors() {
    const container = $('adventDoors');
    if (!container) return;
    container.innerHTML = '';

    const slots = buildSlots(STATE.year);

    for (let day = 1; day <= 24; day++) {
      const door = findDoor(day) || { day: day };
      const slot = slots[day - 1];

      const el = document.createElement('div');
      el.className = 'advent-door';
      el.style.left = slot.x + '%';
      el.style.top = slot.y + '%';
      el.style.setProperty('--rot', slot.rot + 'deg');

      if (door.icon_url) {
        el.classList.add('advent-door-icon');
        const img = document.createElement('img');
        img.src = door.icon_url;
        img.alt = 'Door ' + day;
        el.appendChild(img);
      } else {
        el.textContent = String(day);
      }

      (function (d) {
        el.addEventListener('click', function () { onDoorClick(d); });
      })(day);

      container.appendChild(el);
    }

    const editBtn = $('adventEditBtn');
    if (editBtn) editBtn.style.display = currentRole === 'Aly' ? 'flex' : 'none';

    const sub = $('adventSubtitle');
    if (sub) sub.textContent = subtitleText();

    initSnow();
  }

  /* ---------------- Door click ---------------- */
  async function onDoorClick(day) {
    const isCreator = currentRole === 'Aly';

    if (!isDoorOpen(day) && !isCreator) {
      toast('🎄 This door opens on December ' + day);
      return;
    }

    const door = findDoor(day);
    if (!door) {
      toast('nothing set up for this day yet 🐧');
      return;
    }

    await loadProgress();

    if (STATE.progress[day]) {
      openReward(door);
      return;
    }

    const words = getDoorWords(door);
    if (words.length === 0) {
      await markSolved(day);
      openReward(door);
      return;
    }

    openPuzzle(door, words, false);
  }

  /* ---------------- Words / crossword ---------------- */
  function normalizeWord(w) {
    return String(w == null ? '' : w).toUpperCase().replace(/[^A-ZÄÖÜ]/g, '').trim();
  }

  function getDoorWords(door) {
    let raw = door ? door.words : null;

    if (typeof raw === 'string') {
      try {
        raw = JSON.parse(raw);
      } catch (e) {
        raw = raw.split(/[\n,;]+/);
      }
    }
    if (!Array.isArray(raw)) return [];

    const out = [];
    raw.forEach(function (w) {
      const c = normalizeWord(w);
      if (c.length >= 3 && c.length <= 14 && out.indexOf(c) === -1) out.push(c);
    });
    return out;
  }

  function generateCrossword(words, difficulty) {
    if (!words || words.length === 0) return null;

    const list = words.slice(0, 8).sort(function (a, b) { return b.length - a.length; });

    const grid = new Map();
    const placements = [];

    function key(x, y) { return x + ',' + y; }
    function getLetter(x, y) { return grid.get(key(x, y)); }

    function scorePlacement(word, x, y, dir) {
      let intersections = 0;

      for (let i = 0; i < word.length; i++) {
        const cx = dir === 'h' ? x + i : x;
        const cy = dir === 'h' ? y : y + i;
        const existing = getLetter(cx, cy);

        if (existing) {
          if (existing !== word[i]) return null;
          intersections++;
        } else {
          if (dir === 'h') {
            if (getLetter(cx, cy - 1) || getLetter(cx, cy + 1)) return null;
          } else {
            if (getLetter(cx - 1, cy) || getLetter(cx + 1, cy)) return null;
          }
        }
      }

      const bx = dir === 'h' ? x - 1 : x;
      const by = dir === 'h' ? y : y - 1;
      const ax = dir === 'h' ? x + word.length : x;
      const ay = dir === 'h' ? y + word.length : y;
      if (getLetter(bx, by) || getLetter(ax, ay)) return null;

      if (intersections === 0) return null;

      const midX = x + (dir === 'h' ? word.length / 2 : 0);
      const midY = y + (dir === 'v' ? word.length / 2 : 0);
      const dist = Math.abs(midX) + Math.abs(midY);

      return intersections * 100 - dist;
    }

    function place(word, x, y, dir) {
      for (let i = 0; i < word.length; i++) {
        const cx = dir === 'h' ? x + i : x;
        const cy = dir === 'h' ? y : y + i;
        grid.set(key(cx, cy), word[i]);
      }
      placements.push({ word: word, x: x, y: y, dir: dir });
    }

    place(list[0], 0, 0, 'h');

    const unplaced = [];

    for (let wi = 1; wi < list.length; wi++) {
      const word = list[wi];
      const candidates = [];

      for (let pi = 0; pi < placements.length; pi++) {
        const p = placements[pi];

        for (let i = 0; i < p.word.length; i++) {
          const px = p.dir === 'h' ? p.x + i : p.x;
          const py = p.dir === 'h' ? p.y : p.y + i;
          const letter = p.word[i];

          for (let li = 0; li < word.length; li++) {
            if (word[li] !== letter) continue;

            const dir = p.dir === 'h' ? 'v' : 'h';
            const x = dir === 'h' ? px - li : px;
            const y = dir === 'h' ? py : py - li;

            const score = scorePlacement(word, x, y, dir);
            if (score !== null) candidates.push({ x: x, y: y, dir: dir, score: score });
          }
        }
      }

      if (candidates.length === 0) { unplaced.push(word); continue; }

      candidates.sort(function (a, b) { return b.score - a.score; });
      const best = candidates[0];
      place(word, best.x, best.y, best.dir);
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    grid.forEach(function (letter, k) {
      const parts = k.split(',');
      const x = parseInt(parts[0], 10);
      const y = parseInt(parts[1], 10);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    });

    const cols = maxX - minX + 1;
    const rows = maxY - minY + 1;
    const solution = [];

    for (let r = 0; r < rows; r++) {
      const row = [];
      for (let c = 0; c < cols; c++) {
        row.push(grid.get(key(c + minX, r + minY)) || null);
      }
      solution.push(row);
    }

    return {
      solution: solution,
      cols: cols,
      rows: rows,
      words: placements.map(function (p) { return p.word; }),
      difficulty: difficulty,
      unplaced: unplaced
    };
  }

  function buildGivenCells(puzzle, difficulty, seed) {
    const given = {};
    if (difficulty !== 'easy') return given;

    const rng = mulberry32(seed * 7717 + 3);
    for (let r = 0; r < puzzle.rows; r++) {
      for (let c = 0; c < puzzle.cols; c++) {
        if (puzzle.solution[r][c] && rng() < 0.28) given[r + ',' + c] = true;
      }
    }
    return given;
  }

  /* ---------------- Puzzle overlay ---------------- */
  function openPuzzle(door, words, previewMode) {
    const difficulty = door.difficulty === 'hard' ? 'hard' : 'easy';
    const puzzle = generateCrossword(words, difficulty);

    if (!puzzle) {
      toast('No puzzle for this door 🎄');
      openReward(door);
      return;
    }

    const overlay = document.createElement('div');
    overlay.className = 'letter-view open';
    overlay.id = 'adventPuzzleView';
    overlay.style.zIndex = '10020';

    const card = document.createElement('div');
    card.className = 'letter-card advent-card';
    card.innerHTML =
      '<button class="close-btn" type="button">✕</button>' +
      '<div class="advent-countdown"></div>' +
      '<div class="advent-hint"></div>' +
      '<div class="advent-wordlist" style="display:none;"></div>' +
      '<div class="advent-grid"></div>' +
      '<button type="button" class="nav-btn active advent-check" style="width:100%;margin-top:4px;">Check</button>' +
      '<p class="advent-error"></p>';

    overlay.appendChild(card);
    document.body.appendChild(overlay);

    card.querySelector('.advent-countdown').textContent = countdownText();
    card.querySelector('.advent-hint').textContent =
      door.hint_text || 'Read the hint and fill in the crossword to unlock your surprise 💌';

    if (door.show_word_list) {
      const wl = card.querySelector('.advent-wordlist');
      wl.style.display = 'flex';
      puzzle.words.forEach(function (w) {
        const chip = document.createElement('span');
        chip.textContent = w;
        wl.appendChild(chip);
      });
    }

    const gridEl = card.querySelector('.advent-grid');
    const given = buildGivenCells(puzzle, difficulty, Number(door.day) || 1);
    const gap = 3;
    const maxWidth = Math.min(window.innerWidth - 96, 330);
    let cellSize = Math.floor((maxWidth - (puzzle.cols - 1) * gap) / puzzle.cols);
    cellSize = Math.max(13, Math.min(30, cellSize));

    gridEl.style.gridTemplateColumns = 'repeat(' + puzzle.cols + ', ' + cellSize + 'px)';
    gridEl.style.gap = gap + 'px';

    const inputs = [];

    for (let r = 0; r < puzzle.rows; r++) {
      for (let c = 0; c < puzzle.cols; c++) {
        const letter = puzzle.solution[r][c];
        const cell = document.createElement('div');
        cell.className = 'advent-cell';
        cell.style.width = cellSize + 'px';
        cell.style.height = cellSize + 'px';

        if (!letter) {
          cell.style.visibility = 'hidden';
        } else {
          const inp = document.createElement('input');
          inp.type = 'text';
          inp.maxLength = 1;
          inp.autocomplete = 'off';
          inp.autocapitalize = 'characters';
          inp.spellcheck = false;
          inp.style.fontSize = Math.max(10, Math.floor(cellSize * 0.55)) + 'px';
          inp.dataset.r = String(r);
          inp.dataset.c = String(c);

          if (given[r + ',' + c]) {
            inp.value = letter;
            inp.readOnly = true;
            inp.classList.add('given');
          }

          inp.addEventListener('input', function () {
            inp.value = inp.value.replace(/[^A-Za-zÄÖÜäöü]/g, '').toUpperCase().slice(0, 1);
            inp.classList.remove('wrong');
            if (inp.value) focusNeighbour(inputs, inp, 1);
          });

          inp.addEventListener('keydown', function (ev) {
            if (ev.key === 'Backspace' && !inp.value) focusNeighbour(inputs, inp, -1);
            if (ev.key === 'Enter') checkFn();
          });

          inputs.push(inp);
          cell.appendChild(inp);
        }

        gridEl.appendChild(cell);
      }
    }

    const errorEl = card.querySelector('.advent-error');
    const checkBtn = card.querySelector('.advent-check');

    function checkFn() {
      errorEl.textContent = '';
      let allFilled = true;
      let allCorrect = true;

      inputs.forEach(function (inp) {
        const r = parseInt(inp.dataset.r, 10);
        const c = parseInt(inp.dataset.c, 10);
        const solution = puzzle.solution[r][c];
        const value = (inp.value || '').toUpperCase();

        if (!value) allFilled = false;
        if (value !== solution) {
          allCorrect = false;
          if (value) inp.classList.add('wrong');
        }
      });

      if (!allFilled) { errorEl.textContent = 'Fill in every box 💌'; return; }
      if (!allCorrect) { errorEl.textContent = 'Not quite yet – try again 🐧'; return; }

      checkBtn.disabled = true;
      checkBtn.textContent = 'Unlocking…';

      if (previewMode) {
        overlay.remove();
        openReward(door);
        return;
      }

      markSolved(door.day).then(function () {
        overlay.remove();
        openReward(door);
      });
    }

    checkBtn.addEventListener('click', checkFn);
    card.querySelector('.close-btn').addEventListener('click', function () { overlay.remove(); });
    overlay.addEventListener('click', function (ev) { if (ev.target === overlay) overlay.remove(); });
  }

  function focusNeighbour(inputs, current, step) {
    const idx = inputs.indexOf(current);
    if (idx === -1) return;
    const next = inputs[idx + step];
    if (next) next.focus();
  }

  /* Icon-Upload: Transparenz bleibt erhalten (PNG/WebP bleiben freigestellt) */
  async function compressIcon(file, maxSize) {
    try {
      const hasAlpha = file.type === 'image/png' || file.type === 'image/webp' || file.type === 'image/gif';

      if (!hasAlpha) {
        return await compressImage(file, maxSize, 0.85);
      }

      const dataUrl = await readFileAsDataURL(file);
      const img = await loadImageElement(dataUrl);

      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);

      const blob = await new Promise(function (resolve) {
        canvas.toBlob(resolve, 'image/webp', 0.85);
      });
      if (!blob) return file;

      const name = (file.name || 'icon').replace(/\.[^.]+$/, '') + '.webp';
      return new File([blob], name, { type: 'image/webp' });
    } catch (e) {
      return file;
    }
  }

  /* ---------------- Reward overlay ---------------- */
  function linkLabel(url) {
    const u = String(url || '').toLowerCase();
    if (u.indexOf('spotify.com') !== -1) return '🎧 Open in Spotify';
    if (u.indexOf('youtube.com') !== -1 || u.indexOf('youtu.be') !== -1) return '▶️ Open on YouTube';
    if (u.indexOf('music.apple.com') !== -1) return '🎵 Open in Apple Music';
    if (u.indexOf('soundcloud.com') !== -1) return '🔊 Open on SoundCloud';
    if (u.indexOf('tiktok.com') !== -1) return '🎬 Open on TikTok';
    return '🔗 Open link';
  }

  function openReward(door) {
    const overlay = document.createElement('div');
    overlay.className = 'letter-view open';
    overlay.style.zIndex = '10020';

    const card = document.createElement('div');
    card.className = 'letter-card advent-card';
    card.innerHTML =
      '<button class="close-btn" type="button">✕</button>' +
      '<div class="advent-countdown"></div>' +
      '<h2 style="text-align:center;">a little surprise 🎁</h2>';

    overlay.appendChild(card);
    document.body.appendChild(overlay);

    card.querySelector('.advent-countdown').textContent = countdownText();

    const type = door.reward_type;

    if (type === 'image' && door.reward_url) {
      const img = document.createElement('img');
      img.className = 'advent-reward-img';
      img.src = door.reward_url;
      img.addEventListener('click', function () { openImageViewer(door.reward_url); });
      card.appendChild(img);
    } else if (type === 'audio' && door.reward_url) {
      const audio = document.createElement('audio');
      audio.className = 'advent-reward-audio';
      audio.controls = true;
      audio.src = door.reward_url;
      card.appendChild(audio);
    } else if (type === 'link' && door.reward_url) {
      const link = document.createElement('a');
      link.className = 'advent-link-btn';
      link.href = door.reward_url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = linkLabel(door.reward_url);
      card.appendChild(link);

      const hint = document.createElement('p');
      hint.className = 'advent-link-hint';
      hint.textContent = door.reward_url;
      card.appendChild(hint);

      if (door.reward_text) {
        const note = document.createElement('div');
        note.className = 'letter-body';
        note.style.textAlign = 'center';
        note.style.fontSize = '1.3rem';
        note.style.marginTop = '14px';
        note.textContent = door.reward_text;
        card.appendChild(note);
      }
    } else if (door.reward_text) {
      const txt = document.createElement('div');
      txt.className = 'letter-body';
      txt.style.textAlign = 'center';
      txt.style.fontSize = '1.5rem';
      txt.style.marginTop = '8px';
      txt.textContent = door.reward_text;
      card.appendChild(txt);
    } else {
      const txt = document.createElement('p');
      txt.className = 'subtitle';
      txt.style.textAlign = 'center';
      txt.textContent = 'nothing set yet 🐧';
      card.appendChild(txt);
    }

    card.querySelector('.close-btn').addEventListener('click', function () { overlay.remove(); });
    overlay.addEventListener('click', function (ev) { if (ev.target === overlay) overlay.remove(); });
  }

  async function markSolved(day) {
    STATE.progress[Number(day)] = true;
    if (!currentRole) return;
    try {
      const res = await supabaseClient.from('advent_progress').upsert(
        [{ day: Number(day), role: currentRole, solved: true, solved_at: new Date().toISOString() }],
        { onConflict: 'day,role' }
      );
      if (res.error) console.warn('Advent progress save:', res.error.message);
    } catch (e) { console.warn(e); }
  }

  /* ---------------- Editor ---------------- */
  function openEditor() {
    let overlay = $('adventEditorView');
    if (overlay) {
      populateEditor(Number($('advEdDay').value) || 1);
      overlay.classList.add('open');
      return;
    }

    overlay = document.createElement('div');
    overlay.className = 'letter-view open';
    overlay.id = 'adventEditorView';
    overlay.style.zIndex = '10030';

    overlay.innerHTML =
      '<div class="letter-card advent-card advent-editor">' +
      '<button class="close-btn" type="button">✕</button>' +
      '<h2>edit advent doors 🎄</h2>' +
      '<label>Day</label>' +
      '<select id="advEdDay"></select>' +
      '<label>Door icon (your design)</label>' +
      '<input type="file" id="advEdIcon" accept="image/*">' +
      '<div id="advEdIconPreview" class="adv-ed-preview"></div>' +
      '<label>Hint text (shown above the puzzle)</label>' +
      '<textarea id="advEdHint" rows="3" placeholder="Write your riddle here…"></textarea>' +
      '<label>Puzzle words (one per line)</label>' +
      '<textarea id="advEdWords" rows="4" placeholder="one word per line"></textarea>' +
      '<label>Difficulty</label>' +
      '<select id="advEdDifficulty">' +
      '<option value="easy">easy (a few letters given)</option>' +
      '<option value="hard">hard (no letters given)</option>' +
      '</select>' +
      '<label style="display:flex;align-items:center;gap:8px;">' +
      '<input type="checkbox" id="advEdShowWords" style="width:auto;margin:0;"> show word list to him' +
      '</label>' +
      '<label>Reward type</label>' +
      '<select id="advEdRewardType">' +
      '<option value="text">text</option>' +
      '<option value="image">image</option>' +
      '<option value="audio">audio</option>' +
      '<option value="link">link (Spotify / YouTube …)</option>' +
      '</select>' +
      '<div id="advEdRewardTextWrap">' +
      '<label>Reward text</label>' +
      '<textarea id="advEdRewardText" rows="3"></textarea>' +
      '</div>' +
      '<div id="advEdRewardImageWrap" style="display:none;">' +
      '<label>Reward image</label>' +
      '<input type="file" id="advEdRewardImage" accept="image/*">' +
      '<div id="advEdRewardImagePreview" class="adv-ed-preview"></div>' +
      '</div>' +
      '<div id="advEdRewardAudioWrap" style="display:none;">' +
      '<label>Reward audio</label>' +
      '<input type="file" id="advEdRewardAudio" accept="audio/*">' +
      '<audio id="advEdRewardAudioPlayer" controls style="width:100%;margin-top:8px;display:none;"></audio>' +
      '</div>' +
      '<div id="advEdRewardLinkWrap" style="display:none;">' +
      '<label>Reward link (Spotify / YouTube / …)</label>' +
      '<input type="text" id="advEdRewardLink" placeholder="https://open.spotify.com/…">' +
      '</div>' +
      '<button type="button" class="nav-btn active" id="advEdSave" style="width:100%;margin-top:18px;">Save</button>' +
      '<button type="button" class="nav-btn" id="advEdSavePreview" style="width:100%;margin-top:8px;">Save &amp; preview</button>' +
      '<button type="button" class="nav-btn" id="advEdPreviewDoor" style="width:100%;margin-top:8px;">👁 preview door</button>' +
      '<button type="button" class="nav-btn" id="advEdPreviewReward" style="width:100%;margin-top:8px;">👁 preview reward</button>' +
      '<p id="advEdStatus" style="text-align:center;color:#5a8f6b;font-family:\'Cormorant Garamond\',serif;margin-top:10px;min-height:18px;"></p>' +
      '</div>';

    document.body.appendChild(overlay);

    const daySelect = $('advEdDay');
    for (let d = 1; d <= 24; d++) {
      const opt = document.createElement('option');
      opt.value = String(d);
      opt.textContent = 'Door ' + d;
      daySelect.appendChild(opt);
    }
    daySelect.value = String(Math.min(Math.max(todayDay(), 1), 24));
    daySelect.addEventListener('change', function () { populateEditor(Number(daySelect.value)); });

    $('advEdRewardType').addEventListener('change', updateRewardFields);
    $('advEdSave').addEventListener('click', function () { saveDoor(false); });
    $('advEdSavePreview').addEventListener('click', function () { saveDoor(true); });

    $('advEdPreviewDoor').addEventListener('click', function () {
      const draft = buildDraftDoor();
      const words = getDoorWords(draft);
      if (words.length) openPuzzle(draft, words, true);
      else openReward(draft);
    });
    $('advEdPreviewReward').addEventListener('click', function () {
      openReward(buildDraftDoor());
    });

    overlay.querySelector('.close-btn').addEventListener('click', function () { overlay.classList.remove('open'); });
    overlay.addEventListener('click', function (ev) { if (ev.target === overlay) overlay.classList.remove('open'); });

    populateEditor(Number(daySelect.value));
  }

  function updateRewardFields() {
    const type = $('advEdRewardType').value;
    $('advEdRewardTextWrap').style.display = type === 'text' ? 'block' : 'none';
    $('advEdRewardImageWrap').style.display = type === 'image' ? 'block' : 'none';
    $('advEdRewardAudioWrap').style.display = type === 'audio' ? 'block' : 'none';
    $('advEdRewardLinkWrap').style.display = type === 'link' ? 'block' : 'none';
  }

  function populateEditor(day) {
    const door = findDoor(day) || {};

    $('advEdIcon').value = '';
    $('advEdRewardImage').value = '';
    $('advEdRewardAudio').value = '';

    const iconPrev = $('advEdIconPreview');
    iconPrev.innerHTML = '';
    if (door.icon_url) {
      const img = document.createElement('img');
      img.src = door.icon_url;
      iconPrev.appendChild(img);
    }

    $('advEdHint').value = door.hint_text || '';

    const words = getDoorWords(door);
    $('advEdWords').value = words.join('\n');

    $('advEdDifficulty').value = door.difficulty === 'hard' ? 'hard' : 'easy';
    $('advEdShowWords').checked = door.show_word_list === true;

    const type = door.reward_type || 'text';
    $('advEdRewardType').value = type;
    $('advEdRewardText').value = door.reward_text || '';
    $('advEdRewardLink').value = (type === 'link' && door.reward_url) ? door.reward_url : '';

    const imgPrev = $('advEdRewardImagePreview');
    imgPrev.innerHTML = '';
    if (type === 'image' && door.reward_url) {
      const img = document.createElement('img');
      img.src = door.reward_url;
      imgPrev.appendChild(img);
    }

    const audioPlayer = $('advEdRewardAudioPlayer');
    if (type === 'audio' && door.reward_url) {
      audioPlayer.src = door.reward_url;
      audioPlayer.style.display = 'block';
    } else {
      audioPlayer.removeAttribute('src');
      audioPlayer.style.display = 'none';
    }

    updateRewardFields();
    $('advEdStatus').textContent = '';
  }

  function buildDraftDoor() {
    const day = Number($('advEdDay').value);
    const existing = findDoor(day) || {};
    const type = $('advEdRewardType').value;

    let url = existing.reward_type === type ? (existing.reward_url || null) : null;

    if (type === 'link') {
      let link = ($('advEdRewardLink').value || '').trim();
      if (link && !/^https?:\/\//i.test(link)) link = 'https://' + link;
      url = link || null;
    }

    return {
      day: day,
      hint_text: $('advEdHint').value.trim(),
      words: ($('advEdWords').value || '').split(/[\n,;]+/).map(function (w) { return w.trim(); }).filter(Boolean),
      difficulty: $('advEdDifficulty').value,
      show_word_list: $('advEdShowWords').checked,
      reward_type: type,
      reward_text: $('advEdRewardText').value.trim(),
      reward_url: url
    };
  }

  async function saveDoor(openPreview) {
    const day = Number($('advEdDay').value);
    const existing = findDoor(day) || {};
    const status = $('advEdStatus');

    status.textContent = 'Saving…';

    let iconUrl = existing.icon_url || null;
    const iconFile = $('advEdIcon').files[0];
    if (iconFile) {
      const compressed = await compressIcon(iconFile, 420);
      iconUrl = await uploadImage(compressed);
      if (!iconUrl) { status.textContent = 'Icon upload failed'; return; }
    }

    const rewardType = $('advEdRewardType').value;
    let rewardUrl = existing.reward_url || null;
    if (rewardType !== existing.reward_type) rewardUrl = null;

    if (rewardType === 'image') {
      const f = $('advEdRewardImage').files[0];
      if (f) {
        const compressed = await compressImage(f, 1200, 0.8);
        rewardUrl = await uploadImage(compressed);
        if (!rewardUrl) { status.textContent = 'Image upload failed'; return; }
      }
    } else if (rewardType === 'audio') {
      const f = $('advEdRewardAudio').files[0];
      if (f) {
        rewardUrl = await uploadImage(f);
        if (!rewardUrl) { status.textContent = 'Audio upload failed'; return; }
      }
    } else if (rewardType === 'link') {
      let link = ($('advEdRewardLink').value || '').trim();
      if (!link) { status.textContent = 'Please add a link'; return; }
      if (!/^https?:\/\//i.test(link)) link = 'https://' + link;
      rewardUrl = link;
    } else {
      rewardUrl = null;
    }

    const words = ($('advEdWords').value || '')
      .split(/[\n,;]+/)
      .map(function (w) { return w.trim(); })
      .filter(Boolean);

    const payload = {
      day: day,
      icon_url: iconUrl,
      hint_text: $('advEdHint').value.trim(),
      words: words,
      difficulty: $('advEdDifficulty').value,
      show_word_list: $('advEdShowWords').checked,
      reward_type: rewardType,
      reward_text: $('advEdRewardText').value.trim(),
      reward_url: rewardUrl,
      updated_at: new Date().toISOString()
    };

    const res = await supabaseClient.from('advent_doors').upsert([payload], { onConflict: 'day' });
    if (res.error) { status.textContent = res.error.message; return; }

    STATE.loaded = false;
    await loadAdventDoors(true);
    status.textContent = 'Saved ✓';

    if (openPreview) {
      const fresh = findDoor(day) || payload;
      $('adventEditorView').classList.remove('open');
      openReward(fresh);
    }
  }

  /* ---------------- Navigation hooks ---------------- */
  function hookGlobals() {
    const originalSwitchTab = window.switchTab;

    window.switchTab = function (tabName) {
      if (tabName === 'advent') {
        document.querySelectorAll('.page').forEach(function (p) { p.classList.remove('active'); });

        const page = $('page-advent');
        if (page) page.classList.add('active');

        const buttons = ['tab-inbox', 'tab-sent', 'tab-more'];
        buttons.forEach(function (id) {
          const b = $(id);
          if (b) b.classList.remove('active');
        });

        const advBtn = $('tab-advent');
        if (advBtn) advBtn.classList.add('active');

        const menu = $('more-menu');
        if (menu) menu.classList.remove('is-open');

        loadAdventDoors();
        return;
      }

      if (typeof originalSwitchTab === 'function') originalSwitchTab(tabName);

      const advBtn = $('tab-advent');
      if (advBtn) advBtn.classList.remove('active');
    };

    const originalShowApp = window.showApp;
    window.showApp = function () {
      if (typeof originalShowApp === 'function') originalShowApp();
      window.switchTab('advent');
    };
  }

  /* ---------------- Init ---------------- */
  whenReady(function () {
    injectUI();
    hookGlobals();

    const app = $('app-screen');
    if (app && app.style.display !== 'none' && !$('page-advent').classList.contains('active')) {
      window.switchTab('advent');
    }
  });
})();
