(() => {
  'use strict';

  /* ================= Data ================= */

  const KEY = 'gymmer.v1';
  const DAYS = [
    { id: 'push', name: 'Push' },
    { id: 'pull', name: 'Pull' },
    { id: 'legs', name: 'Legs' },
    { id: 'upper', name: 'Upper' },
    { id: 'lower', name: 'Lower' },
  ];
  const STEPS = [1, 2.5, 4.5, 5, 10];

  // Starter machines for a typical Jetts-style floor. Every one can be renamed, re-stepped or removed.
  // Step = how much one tap of + / − changes the weight:
  //   big pin-stack machines use 5 kg plates; small isolation machines and cable stacks go up ~2.5 kg;
  //   plate-loaded machines go up by the smallest pair of plates you'd add.
  const SEED_MACHINES = [
    ['chest-press', 'Chest Press', 5],
    ['incline-press', 'Incline Chest Press', 5],
    ['shoulder-press', 'Shoulder Press', 5],
    ['pec-deck', 'Pec Deck', 5],
    ['lateral-raise', 'Lateral Raise', 2.5],
    ['tricep-pushdown', 'Cable Tricep Pushdown', 2.5],
    ['tricep-press', 'Tricep Press', 5],
    ['lat-pulldown', 'Lat Pulldown', 5],
    ['seated-row', 'Seated Row', 5],
    ['assisted-chin', 'Assisted Chin-Up', 5],
    ['rear-delt', 'Rear Delt Fly', 5],
    ['bicep-curl', 'Bicep Curl', 2.5],
    ['leg-press', 'Leg Press', 5],
    ['smith-squat', 'Smith Machine Squat', 2.5],
    ['leg-extension', 'Leg Extension', 5],
    ['seated-leg-curl', 'Seated Leg Curl', 5],
    ['lying-leg-curl', 'Lying Leg Curl', 5],
    ['hip-adductor', 'Hip Adductor', 5],
    ['hip-abductor', 'Hip Abductor', 5],
    ['calf-raise', 'Calf Raise', 5],
  ];
  const SEED_DAYS = {
    push: ['chest-press', 'incline-press', 'shoulder-press', 'pec-deck', 'lateral-raise', 'tricep-pushdown'],
    pull: ['lat-pulldown', 'seated-row', 'assisted-chin', 'rear-delt', 'bicep-curl'],
    legs: ['leg-press', 'leg-extension', 'seated-leg-curl', 'hip-adductor', 'hip-abductor', 'calf-raise'],
    upper: ['chest-press', 'lat-pulldown', 'shoulder-press', 'seated-row', 'bicep-curl', 'tricep-press'],
    lower: ['smith-squat', 'leg-press', 'lying-leg-curl', 'leg-extension', 'calf-raise'],
  };

  function seedState() {
    const machines = {};
    for (const [id, name, step] of SEED_MACHINES) machines[id] = { id, name, step };
    const days = {};
    for (const d of DAYS) days[d.id] = [...SEED_DAYS[d.id]];
    return { v: 1, day: 'push', machines, days, logs: {} };
  }

  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const isValid = (d) => isObj(d) && isObj(d.machines) && isObj(d.days) && isObj(d.logs);

  // Repairs anything odd in saved/imported data so the UI can trust it.
  function normalize(d) {
    for (const [id, m] of Object.entries(d.machines)) {
      if (!isObj(m) || typeof m.name !== 'string') { delete d.machines[id]; continue; }
      m.id = id;
      m.step = Number(m.step) > 0 ? Number(m.step) : 2.5;
    }
    for (const day of DAYS) {
      const arr = Array.isArray(d.days[day.id]) ? d.days[day.id] : [];
      d.days[day.id] = [...new Set(arr)].filter((id) => d.machines[id]);
    }
    for (const id of Object.keys(d.logs)) {
      const list = d.logs[id];
      if (!d.machines[id] || !Array.isArray(list)) { delete d.logs[id]; continue; }
      const byDay = new Map();
      for (const e of list) {
        if (e && /^\d{4}-\d{2}-\d{2}$/.test(e.d) && Number.isFinite(Number(e.w))) byDay.set(e.d, { d: e.d, w: Number(e.w) });
      }
      d.logs[id] = [...byDay.values()].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
    }
    if (!DAYS.some((x) => x.id === d.day)) d.day = 'push';
    d.v = 1;
    return d;
  }

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (isValid(d)) return normalize(d);
      }
    } catch (e) { /* fall through to a fresh start */ }
    return seedState();
  }

  let S = load();

  // Google Sheet sync settings live apart from the workout data (so backups never contain the URL).
  const SYNC_KEY = 'gymmer.sync';
  function loadSync() {
    try {
      const s = JSON.parse(localStorage.getItem(SYNC_KEY));
      if (isObj(s) && typeof s.url === 'string') return s;
    } catch (e) { /* none */ }
    return {};
  }
  let SY = loadSync();
  function saveSync() {
    try { localStorage.setItem(SYNC_KEY, JSON.stringify(SY)); } catch (e) { /* ignore */ }
  }

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(S));
    } catch (e) {
      toast('Couldn’t save on this phone');
    }
    scheduleSync();
  }

  /* ================= Helpers ================= */

  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const round2 = (n) => Math.round(n * 100) / 100;
  const fmtW = (w) => String(round2(w));
  const uid = () => 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const dayName = (id) => DAYS.find((d) => d.id === id).name;

  const ymd = (t) => `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  const todayStr = () => ymd(new Date());
  const parseYmd = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const daysAgo = (s) => Math.round((parseYmd(todayStr()) - parseYmd(s)) / 86400000);

  function fmtDate(s, long) {
    const n = daysAgo(s);
    if (n === 0) return 'Today';
    if (n === 1) return 'Yesterday';
    const dt = parseYmd(s);
    const opts = long ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' };
    if (dt.getFullYear() !== new Date().getFullYear()) opts.year = long ? 'numeric' : '2-digit';
    return dt.toLocaleDateString('en-NZ', opts);
  }

  const logsOf = (id) => S.logs[id] || [];
  const lastLog = (id) => { const l = logsOf(id); return l[l.length - 1]; };
  const todayLog = (id) => logsOf(id).find((e) => e.d === todayStr());
  function prevLog(id) {
    const l = logsOf(id), t = todayStr();
    for (let i = l.length - 1; i >= 0; i--) if (l[i].d !== t) return l[i];
    return undefined;
  }
  const daysWith = (id) => DAYS.filter((d) => S.days[d.id].includes(id));

  // Drop a machine that's in no day and has no history (keeps the data tidy, never loses history).
  function pruneOrphan(id) {
    if (S.machines[id] && !daysWith(id).length && !logsOf(id).length) delete S.machines[id];
  }

  const hapticLabel = $('#hapticLabel');
  function haptic() {
    try { hapticLabel.click(); } catch (e) { /* not supported */ }
  }

  let toastTimer;
  function toast(msg, actionLabel, onAction) {
    const el = $('#toast');
    el.innerHTML = `<span>${esc(msg)}</span>${actionLabel ? `<button>${esc(actionLabel)}</button>` : ''}`;
    if (actionLabel) {
      el.querySelector('button').onclick = () => {
        el.classList.remove('show');
        onAction();
      };
    }
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), actionLabel ? 4000 : 1800);
  }

  const CHECK_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 8.5l3.8 3.8L13.5 3.5"/></svg>';

  /* ================= Home: machines for a day ================= */

  let editing = false;

  function renderSegmented(el, labels, index, attr) {
    if (el.dataset.built !== labels.join('|')) {
      el.innerHTML = '<span class="seg-thumb"></span>' +
        labels.map((l, i) => `<button type="button" role="tab" data-${attr}="${i}">${esc(l)}</button>`).join('');
      el.dataset.built = labels.join('|');
    }
    el.style.setProperty('--n', labels.length);
    el.style.setProperty('--i', index);
    el.querySelectorAll('button').forEach((b, i) => {
      b.classList.toggle('on', i === index);
      b.setAttribute('aria-selected', String(i === index));
    });
  }

  function renderHome() {
    const name = dayName(S.day);
    $('#homeTitle').textContent = name;
    $('#homeNavTitle').textContent = name;
    renderSegmented($('#daySeg'), DAYS.map((d) => d.name), DAYS.findIndex((d) => d.id === S.day), 'day');

    const ids = S.days[S.day];
    const t = todayStr();
    const done = ids.filter((id) => lastLog(id)?.d === t).length;
    $('#progress').textContent = !ids.length ? '' : done ? `${done} of ${ids.length} done today` : `${ids.length} machines`;

    const list = $('#machineList');
    list.classList.toggle('editing', editing);
    list.innerHTML = ids.length
      ? ids.map((id) => {
          const m = S.machines[id];
          const l = lastLog(id);
          const isToday = l && l.d === t;
          return `<li class="row machine tappable" data-id="${id}">
            <button class="del-btn" data-act="remove" aria-label="Remove ${esc(m.name)} from ${esc(name)}"></button>
            <div class="row-main">
              <div class="row-title">${esc(m.name)}</div>
              <div class="row-sub">${l ? (isToday ? 'Done today' : fmtDate(l.d)) : 'Not done yet'}</div>
            </div>
            <div class="row-value ${isToday ? 'done' : l ? '' : 'none'}">${l ? `${fmtW(l.w)}<small> kg</small>` : '–'}</div>
            <span class="chev"></span>
            <span class="handle" aria-label="Drag to reorder"></span>
          </li>`;
        }).join('')
      : '<li class="empty">No machines on this day yet.<br>Tap + to add one.</li>';

    const anyLogs = Object.values(S.logs).some((l) => l.length);
    $('#homeFooter').textContent = syncNeedsAttention()
      ? '⚠︎ Google Sheet sync needs attention. Tap ⋯ to fix it.'
      : editing
      ? 'Drag ≡ to reorder. Tap a machine to rename it or change its days. Removing a machine from a day keeps its history.'
      : anyLogs ? '' : 'Tap a machine, set the weight, then tap Log. Tap + to add machines and Edit to reorder them.';

    const editBtn = $('#editBtn');
    editBtn.textContent = editing ? 'Done' : 'Edit';
    editBtn.classList.toggle('bold', editing);
    editBtn.hidden = !ids.length && !editing;
  }

  function setEditing(on) {
    editing = on;
    renderHome();
  }

  function removeFromDay(id) {
    const arr = S.days[S.day];
    const idx = arr.indexOf(id);
    if (idx < 0) return;
    const snapshot = JSON.stringify(S);
    const name = S.machines[id].name;
    arr.splice(idx, 1);
    pruneOrphan(id);
    save();
    renderHome();
    toast(`Removed ${name}`, 'Undo', () => {
      S = normalize(JSON.parse(snapshot));
      save();
      renderHome();
    });
  }

  $('#daySeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-day]');
    if (!b) return;
    const id = DAYS[Number(b.dataset.day)].id;
    if (id === S.day) return;
    S.day = id;
    save();
    haptic();
    renderHome();
  });

  $('#machineList').addEventListener('click', (e) => {
    const li = e.target.closest('li.machine');
    if (!li || e.target.closest('.handle')) return;
    const id = li.dataset.id;
    if (e.target.closest('[data-act=remove]')) removeFromDay(id);
    else if (editing) openMachineSheet(id);
    else openDetail(id);
  });

  // Drag ≡ to reorder (edit mode)
  $('#machineList').addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('.handle');
    if (!handle || !editing) return;
    e.preventDefault();
    const li = handle.closest('li');
    const rows = [...li.parentElement.children];
    const from = rows.indexOf(li);
    const h = li.getBoundingClientRect().height;
    const y0 = e.clientY;
    let to = from;
    li.classList.add('dragging');
    handle.setPointerCapture(e.pointerId);
    haptic();

    const move = (ev) => {
      const dy = ev.clientY - y0;
      li.style.transform = `translateY(${dy}px)`;
      const next = Math.max(0, Math.min(rows.length - 1, from + Math.round(dy / h)));
      if (next !== to) { to = next; haptic(); }
      rows.forEach((r, j) => {
        if (r === li) return;
        let shift = 0;
        if (from < to && j > from && j <= to) shift = -h;
        if (from > to && j < from && j >= to) shift = h;
        r.style.transform = shift ? `translateY(${shift}px)` : '';
      });
    };
    const up = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', up);
      if (to !== from) {
        const arr = S.days[S.day];
        const [id] = arr.splice(from, 1);
        arr.splice(to, 0, id);
        save();
      }
      renderHome();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', up);
  });

  $('#editBtn').addEventListener('click', () => setEditing(!editing));
  $('#addBtn').addEventListener('click', () => openMachineSheet(null));
  $('#settingsBtn').addEventListener('click', openSettings);

  /* ================= Machine screen ================= */

  let curId = null;
  let curW = 0;
  let histEditing = false;
  const isPushed = () => document.body.classList.contains('pushed');

  function openDetail(id) {
    curId = id;
    histEditing = false;
    curW = lastLog(id)?.w ?? 0;
    renderDetail();
    $('#detailScroll').scrollTop = 0;
    $('#detailNav').classList.remove('collapsed');
    document.body.classList.add('pushed');
    $('#detail').setAttribute('aria-hidden', 'false');
    $('#home').setAttribute('aria-hidden', 'true');
  }

  function closeDetail() {
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    document.body.classList.remove('pushed');
    $('#detail').setAttribute('aria-hidden', 'true');
    $('#home').setAttribute('aria-hidden', 'false');
    renderHome();
  }

  function renderLogButton() {
    const m = S.machines[curId];
    if (!m) return;
    const tl = todayLog(curId);
    const btn = $('#logBtn');
    if (tl && tl.w === curW) {
      btn.className = 'primary done';
      btn.innerHTML = `${CHECK_SVG} Logged today`;
    } else {
      btn.className = 'primary';
      btn.textContent = tl ? `Update today to ${fmtW(curW)} kg` : `Log ${fmtW(curW)} kg`;
    }
  }

  function renderDetail() {
    const m = S.machines[curId];
    if (!m) { closeDetail(); return; }
    $('#detailTitle').textContent = m.name;
    $('#detailNavTitle').textContent = m.name;
    $('#backLabel').textContent = dayName(S.day);

    const inp = $('#weightInput');
    if (document.activeElement !== inp) inp.value = fmtW(curW);

    const logs = logsOf(curId);
    $('#weightHint').textContent = logs.length
      ? `− / + change by ${fmtW(m.step)} kg · tap the number to type`
      : 'Tap the number to type your weight';
    renderLogButton();

    // Stats
    const prev = prevLog(curId);
    if (logs.length) {
      const best = logs.reduce((a, e) => (e.w >= a.w ? e : a), logs[0]);
      $('#stats').innerHTML = `
        <div class="stat"><div class="stat-label">Last time</div>
          <div class="stat-val">${prev ? `${fmtW(prev.w)}<small> kg</small>` : '–'}</div>
          <div class="stat-sub">${prev ? fmtDate(prev.d) : 'First session'}</div></div>
        <div class="stat"><div class="stat-label">Best</div>
          <div class="stat-val">${fmtW(best.w)}<small> kg</small></div>
          <div class="stat-sub">${fmtDate(best.d)}</div></div>
        <div class="stat"><div class="stat-label">Sessions</div>
          <div class="stat-val">${logs.length}</div>
          <div class="stat-sub">since ${fmtDate(logs[0].d)}</div></div>`;
    } else {
      $('#stats').innerHTML = '';
    }

    // Chart
    const wrap = $('#chartWrap');
    wrap.innerHTML = logs.length >= 2 ? chartHtml(logs, wrap.clientWidth || 340) : '';

    // History (newest first)
    const rows = logs.map((e, i) => ({ e, delta: i ? round2(e.w - logs[i - 1].w) : 0 })).reverse();
    const list = $('#historyList');
    list.classList.toggle('editing', histEditing);
    list.innerHTML = rows.length
      ? rows.map(({ e, delta }) => `<li class="row hist" data-d="${e.d}">
          <button class="del-btn" data-act="del" aria-label="Delete ${fmtDate(e.d, true)}"></button>
          <div class="row-main"><div class="row-title">${fmtDate(e.d, true)}</div></div>
          ${delta ? `<span class="delta ${delta > 0 ? 'up' : 'down'}">${delta > 0 ? '+' : '−'}${fmtW(Math.abs(delta))}</span>` : ''}
          <div class="row-value">${fmtW(e.w)}<small> kg</small></div>
        </li>`).join('')
      : '<li class="empty">Nothing logged yet.</li>';
    const hb = $('#histEditBtn');
    hb.hidden = !rows.length;
    hb.textContent = histEditing ? 'Done' : 'Edit';
  }

  function chartHtml(all, width) {
    const pts = all.slice(-24);
    const W = Math.max(200, width - 28);
    const H = 130;
    const pad = { l: 4, r: 34, t: 8, b: 20 };
    const ws = pts.map((p) => p.w);
    let lo = Math.min(...ws), hi = Math.max(...ws);
    if (hi === lo) { hi += 5; lo = Math.max(0, lo - 5); }
    const x = (i) => pad.l + (i / (pts.length - 1)) * (W - pad.l - pad.r);
    const y = (w) => pad.t + (1 - (w - lo) / (hi - lo)) * (H - pad.t - pad.b);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.w).toFixed(1)}`).join(' ');
    const base = H - pad.b;
    const area = `${line} L${x(pts.length - 1).toFixed(1)} ${base} L${x(0).toFixed(1)} ${base} Z`;
    const dots = pts.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.w).toFixed(1)}" r="${i === pts.length - 1 ? 4.5 : 3}" fill="var(--blue)" stroke="var(--cell)" stroke-width="2"/>`).join('');
    return `<div class="chart-card">
      <div class="chart-top"><span>Progress</span><span>${pts.length < all.length ? `Last ${pts.length}` : `${pts.length} sessions`}</span></div>
      <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Weight over time">
        <defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--blue)" stop-opacity=".28"/><stop offset="1" stop-color="var(--blue)" stop-opacity="0"/>
        </linearGradient></defs>
        <line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(hi)}" y2="${y(hi)}"/>
        <line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(lo)}" y2="${y(lo)}"/>
        <text class="ax" x="${W}" y="${y(hi) + 4}" text-anchor="end">${fmtW(hi)}</text>
        <text class="ax" x="${W}" y="${y(lo) + 4}" text-anchor="end">${fmtW(lo)}</text>
        <path d="${area}" fill="url(#cg)"/>
        <path d="${line}" fill="none" stroke="var(--blue)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
        ${dots}
        <text class="ax" x="${pad.l}" y="${H - 4}">${fmtDate(pts[0].d)}</text>
        <text class="ax" x="${W - pad.r}" y="${H - 4}" text-anchor="end">${fmtDate(pts[pts.length - 1].d)}</text>
      </svg></div>`;
  }

  function setW(w) {
    curW = Math.max(0, round2(w));
    $('#weightInput').value = fmtW(curW);
    renderLogButton();
  }

  $('#minusBtn').addEventListener('click', () => { haptic(); setW(curW - S.machines[curId].step); });
  $('#plusBtn').addEventListener('click', () => { haptic(); setW(curW + S.machines[curId].step); });

  const weightInput = $('#weightInput');
  weightInput.addEventListener('focus', () => setTimeout(() => weightInput.select(), 0));
  weightInput.addEventListener('input', () => {
    const v = parseFloat(weightInput.value.replace(',', '.'));
    if (Number.isFinite(v) && v >= 0 && v < 10000) { curW = round2(v); renderLogButton(); }
  });
  weightInput.addEventListener('blur', () => { weightInput.value = fmtW(curW); });
  weightInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') weightInput.blur(); });

  $('#logBtn').addEventListener('click', () => {
    weightInput.blur();
    const logs = S.logs[curId] || (S.logs[curId] = []);
    const t = todayStr();
    const existing = logs.find((e) => e.d === t);
    if (existing && existing.w === curW) return;
    if (existing) existing.w = curW;
    else logs.push({ d: t, w: curW });
    save();
    haptic();
    renderDetail();
    toast(`${existing ? 'Updated' : 'Logged'} ${fmtW(curW)} kg`);
  });

  $('#histEditBtn').addEventListener('click', () => { histEditing = !histEditing; renderDetail(); });
  $('#historyList').addEventListener('click', (e) => {
    if (!e.target.closest('[data-act=del]')) return;
    const d = e.target.closest('li').dataset.d;
    const id = curId;
    const logs = logsOf(id);
    const idx = logs.findIndex((x) => x.d === d);
    if (idx < 0) return;
    const [removed] = logs.splice(idx, 1);
    if (!logs.length) { delete S.logs[id]; histEditing = false; }
    save();
    renderDetail();
    toast(`Deleted ${fmtDate(d, true)}`, 'Undo', () => {
      const l = S.logs[id] || (S.logs[id] = []);
      l.push(removed);
      l.sort((a, b) => (a.d < b.d ? -1 : 1));
      save();
      if (curId === id) renderDetail();
    });
  });

  $('#backBtn').addEventListener('click', closeDetail);
  $('#machineEditBtn').addEventListener('click', () => openMachineSheet(curId));

  // Swipe from the left edge to go back, like a native app
  (() => {
    const view = $('#detail');
    const home = $('#home');
    let x0 = null, y0 = 0, dx = 0, tracking = null;
    view.addEventListener('touchstart', (e) => {
      const t = e.touches[0];
      if (!isPushed() || t.clientX > 28) return;
      x0 = t.clientX; y0 = t.clientY; dx = 0; tracking = null;
    }, { passive: true });
    view.addEventListener('touchmove', (e) => {
      if (x0 === null) return;
      const t = e.touches[0];
      dx = t.clientX - x0;
      const dy = t.clientY - y0;
      if (tracking === null) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
        tracking = dx > 0 && Math.abs(dx) > Math.abs(dy);
        if (!tracking) { x0 = null; return; }
        document.body.classList.add('swiping');
      }
      e.preventDefault();
      const p = Math.max(0, Math.min(1, dx / window.innerWidth));
      view.style.transform = `translateX(${p * 100}%)`;
      home.style.transform = `translateX(${-30 * (1 - p)}%)`;
    }, { passive: false });
    const end = () => {
      if (x0 === null) return;
      x0 = null;
      if (!tracking) return;
      document.body.classList.remove('swiping');
      view.style.transform = '';
      home.style.transform = '';
      if (dx > window.innerWidth * 0.3) closeDetail();
    };
    view.addEventListener('touchend', end);
    view.addEventListener('touchcancel', end);
  })();

  /* ================= Sheets ================= */

  function openSheet({ title, cancel = 'Cancel', action, onAction, build }) {
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap';
    wrap.innerHTML = `<div class="sheet-backdrop"></div>
      <div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <header class="sheet-nav">
          <button class="nav-btn" data-act="cancel" ${cancel ? '' : 'hidden'}>${esc(cancel || '')}</button>
          <div class="sheet-title">${esc(title)}</div>
          <button class="nav-btn bold" data-act="ok">${esc(action)}</button>
        </header>
        <div class="sheet-body"></div>
      </div>`;
    $('#sheetRoot').appendChild(wrap);
    const okBtn = $('[data-act=ok]', wrap);
    let closed = false;
    const api = {
      setOk(enabled) { okBtn.disabled = !enabled; },
      close() {
        if (closed) return;
        closed = true;
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        wrap.classList.remove('open');
        document.body.classList.remove('sheet-open');
        setTimeout(() => wrap.remove(), 450);
      },
    };
    $('[data-act=cancel]', wrap).addEventListener('click', api.close);
    $('.sheet-backdrop', wrap).addEventListener('click', api.close);
    okBtn.addEventListener('click', () => {
      if (!onAction || onAction() !== false) api.close();
    });
    build($('.sheet-body', wrap), api);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      wrap.classList.add('open');
      document.body.classList.add('sheet-open');
    }));
    return api;
  }

  function openMachineSheet(id) {
    const isNew = !id;
    const m = id ? S.machines[id] : null;
    const draft = {
      name: m ? m.name : '',
      step: m ? m.step : 5,
      days: new Set(isNew ? [S.day] : daysWith(id).map((d) => d.id)),
    };
    const steps = STEPS.includes(draft.step) ? STEPS : [...STEPS, draft.step].sort((a, b) => a - b);
    const here = dayName(S.day);

    openSheet({
      title: isNew ? 'New Machine' : 'Edit Machine',
      action: isNew ? 'Add' : 'Save',
      onAction() {
        const name = draft.name.trim();
        if (!name || !draft.days.size) return false;
        let mid = id;
        if (isNew) {
          mid = uid();
          S.machines[mid] = { id: mid, name, step: draft.step };
        } else {
          m.name = name;
          m.step = draft.step;
        }
        for (const d of DAYS) {
          const arr = S.days[d.id];
          const has = arr.includes(mid);
          if (draft.days.has(d.id) && !has) arr.push(mid);
          if (!draft.days.has(d.id) && has) arr.splice(arr.indexOf(mid), 1);
        }
        save();
        renderHome();
        if (isPushed() && curId === mid) renderDetail();
        if (isNew) toast(`Added ${name}`);
        return true;
      },
      build(body, api) {
        const existing = isNew
          ? Object.values(S.machines).filter((x) => !S.days[S.day].includes(x.id)).sort((a, b) => a.name.localeCompare(b.name))
          : [];
        body.innerHTML = `
          <div class="gap"></div>
          <ul class="list"><li class="row input-row">
            <input id="mName" type="text" placeholder="Machine name" maxlength="40" autocomplete="off" autocapitalize="words" enterkeyhint="done" value="${esc(draft.name)}">
          </li></ul>
          <div class="list-header">Weight step (kg)</div>
          <div class="segmented" id="mStep"></div>
          <p class="list-footer">How much − and + change the weight. Big pin-stack machines usually go up in 5 kg plates; cables and small machines often 2.5 kg.</p>
          <div class="list-header">Days</div>
          <ul class="list" id="mDays">${DAYS.map((d) => `
            <li class="row check tappable ${draft.days.has(d.id) ? 'on' : ''}" data-day="${d.id}">
              <div class="row-main">${d.name}</div><span class="checkmark"></span>
            </li>`).join('')}</ul>
          ${isNew ? '' : `
            <div class="gap"></div>
            <ul class="list"><li class="row danger tappable" id="mDelete">Delete Machine</li></ul>
            <p class="list-footer">Removes it from every day and deletes its history.</p>`}
          ${existing.length ? `
            <div class="list-header">Or add an existing machine to ${esc(here)}</div>
            <ul class="list" id="mExisting">${existing.map((x) => {
              const ds = daysWith(x.id).map((d) => d.name).join(', ');
              const n = logsOf(x.id).length;
              return `<li class="row tappable" data-id="${x.id}">
                <span class="add-icon"></span>
                <div class="row-main"><div class="row-title">${esc(x.name)}</div>
                <div class="row-sub">${ds || (n ? `${n} logged, not on any day` : 'Not on any day')}</div></div>
              </li>`;
            }).join('')}</ul>` : ''}`;

        const validate = () => api.setOk(draft.name.trim().length > 0 && draft.days.size > 0);
        const nameInput = $('#mName', body);
        nameInput.addEventListener('input', () => { draft.name = nameInput.value; validate(); });
        nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') nameInput.blur(); });

        const seg = $('#mStep', body);
        const drawSteps = () => renderSegmented(seg, steps.map(fmtW), steps.indexOf(draft.step), 'step');
        drawSteps();
        seg.addEventListener('click', (e) => {
          const b = e.target.closest('button[data-step]');
          if (!b) return;
          draft.step = steps[Number(b.dataset.step)];
          haptic();
          drawSteps();
        });

        $('#mDays', body).addEventListener('click', (e) => {
          const li = e.target.closest('li[data-day]');
          if (!li) return;
          const d = li.dataset.day;
          if (draft.days.has(d)) draft.days.delete(d); else draft.days.add(d);
          li.classList.toggle('on', draft.days.has(d));
          validate();
        });

        const del = $('#mDelete', body);
        if (del) {
          del.addEventListener('click', () => {
            const n = logsOf(id).length;
            if (!confirm(`Delete “${m.name}”${n ? ` and its ${n} logged session${n === 1 ? '' : 's'}` : ''}? This can’t be undone.`)) return;
            delete S.machines[id];
            delete S.logs[id];
            for (const d of DAYS) S.days[d.id] = S.days[d.id].filter((x) => x !== id);
            save();
            api.close();
            if (isPushed() && curId === id) closeDetail();
            else renderHome();
            toast(`Deleted ${m.name}`);
          });
        }

        const ex = $('#mExisting', body);
        if (ex) {
          ex.addEventListener('click', (e) => {
            const li = e.target.closest('li[data-id]');
            if (!li) return;
            S.days[S.day].push(li.dataset.id);
            save();
            api.close();
            renderHome();
            toast(`Added ${S.machines[li.dataset.id].name} to ${here}`);
          });
        }

        validate();
        if (isNew) setTimeout(() => nameInput.focus(), 500);
      },
    });
  }

  function openSettings() {
    openSheet({
      title: 'Settings',
      cancel: null,
      action: 'Done',
      build(body, api) {
        const nLogs = countLogs(S);
        const nMachines = Object.keys(S.machines).length;
        body.innerHTML = `
          <div id="syncSection"></div>
          <div class="list-header">Backup File</div>
          <ul class="list">
            <li class="row link tappable" id="sExport">Export Backup</li>
            <li class="row link tappable" id="sImport">Import Backup</li>
          </ul>
          <p class="list-footer">Saves everything to a file you can keep in Files or iCloud Drive. Deleting Gymmer from your Home Screen deletes the data on this phone.</p>
          <div class="gap"></div>
          <ul class="list"><li class="row danger tappable" id="sReset">Reset Everything</li></ul>
          <p class="list-footer">Deletes all history on this phone and restores the starter machines.${SY.url ? ' Also disconnects the Google Sheet, which keeps its copy.' : ''}</p>
          <div class="gap"></div>
          <p class="list-footer center">Gymmer · ${nMachines} machine${nMachines === 1 ? '' : 's'} · ${nLogs} log${nLogs === 1 ? '' : 's'}</p>
          <input type="file" id="sFile" accept="application/json,.json" hidden>`;

        renderSyncSection($('#syncSection', body));
        $('#sExport', body).addEventListener('click', exportBackup);

        const file = $('#sFile', body);
        $('#sImport', body).addEventListener('click', () => file.click());
        file.addEventListener('change', async () => {
          const f = file.files[0];
          file.value = '';
          if (!f) return;
          let d;
          try {
            d = JSON.parse(await f.text());
            if (!isValid(d)) throw new Error('bad');
          } catch (e) {
            alert('That file isn’t a Gymmer backup.');
            return;
          }
          d = normalize(d);
          const n = Object.values(d.logs).reduce((a, l) => a + l.length, 0);
          if (!confirm(`Replace everything on this phone with this backup (${Object.keys(d.machines).length} machines, ${n} logs)?`)) return;
          S = d;
          save();
          api.close();
          if (isPushed()) closeDetail(); else renderHome();
          toast('Backup restored');
        });

        $('#sReset', body).addEventListener('click', () => {
          if (!confirm('Delete all your history and start again with the starter machines?')) return;
          SY = {};
          saveSync();
          S = seedState();
          save();
          api.close();
          editing = false;
          if (isPushed()) closeDetail(); else renderHome();
          toast('Reset done');
        });
      },
    });
  }

  async function exportBackup() {
    const name = `gymmer-backup-${todayStr()}.json`;
    const file = new File([JSON.stringify(S, null, 1)], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: name });
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  /* ================= iOS-style alert ================= */

  // buttons: [{ label, value, style: 'cancel' | 'destructive' }] → resolves with the tapped value
  function choose({ title, message, buttons }) {
    return new Promise((resolve) => {
      const wrap = document.createElement('div');
      wrap.className = 'alert-wrap';
      wrap.innerHTML = `<div class="alert" role="alertdialog" aria-modal="true" aria-label="${esc(title)}">
          <div class="alert-text"><div class="alert-title">${esc(title)}</div>${message ? `<div class="alert-msg">${esc(message)}</div>` : ''}</div>
          ${buttons.map((b, i) => `<button data-i="${i}" class="${b.style || ''}">${esc(b.label)}</button>`).join('')}
        </div>`;
      document.body.appendChild(wrap);
      requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('open')));
      wrap.addEventListener('click', (e) => {
        const b = e.target.closest('button[data-i]');
        if (!b) return;
        wrap.classList.remove('open');
        setTimeout(() => wrap.remove(), 250);
        resolve(buttons[Number(b.dataset.i)].value);
      });
    });
  }

  /* ================= Google Sheet sync ================= */

  const countLogs = (st) => Object.values(st.logs).reduce((a, l) => a + l.length, 0);
  const pick = (st) => ({ machines: st.machines, days: st.days, logs: st.logs });
  // Stable stringify (sorted keys) so the same data always hashes the same.
  function canon(x) {
    if (Array.isArray(x)) return `[${x.map(canon).join(',')}]`;
    if (isObj(x)) return `{${Object.keys(x).sort().map((k) => `${JSON.stringify(k)}:${canon(x[k])}`).join(',')}}`;
    return JSON.stringify(x);
  }
  function dataHash(st = S) {
    const s = canon(pick(st));
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
    return `${(h >>> 0).toString(36)}.${s.length}`;
  }
  const isDirty = () => !!SY.url && dataHash() !== SY.hash;
  const syncNeedsAttention = () => !!SY.url && (SY.error === 'conflict' || SY.error === 'script');
  const validSyncUrl = (u) => /^https?:\/\/\S+\/exec$/.test(u.trim());

  let syncTimer = null;
  let syncing = false;
  let syncAgain = false;

  function scheduleSync(delay = 1500) {
    if (!SY.url) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => syncNow(false), delay);
  }

  // Talks to the Apps Script web app. text/plain keeps it a "simple" request (no CORS preflight).
  async function sheetApi(body) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 25000);
    try {
      const res = body
        ? await fetch(SY.url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctrl.signal })
        : await fetch(`${SY.url}?action=pull&t=${Date.now()}`, { signal: ctrl.signal });
      const text = await res.text();
      try {
        return JSON.parse(text);
      } catch (e) {
        throw Object.assign(new Error('not-gymmer'), { code: 'not-gymmer' });
      }
    } finally {
      clearTimeout(timer);
    }
  }

  async function syncNow(manual) {
    if (!SY.url) return;
    if (syncing) { syncAgain = true; return; }
    if (SY.error === 'conflict' && !manual) { renderSyncStatus(); return; }
    const hash = dataHash();
    if (!manual && hash === SY.hash) return;
    if (!navigator.onLine) { SY.error = 'offline'; saveSync(); renderSyncStatus(); return; }

    syncing = true;
    renderSyncStatus();
    const data = pick(S);
    const prevTried = SY.tried; // the last push we sent, in case its reply never arrived
    SY.tried = hash;
    saveSync();
    try {
      let res = await sheetApi({ action: 'push', baseRev: SY.rev || 0, hash, data });
      // Our previous push landed but the reply got lost (e.g. signal dropped): catch up and carry on.
      if (!res.ok && res.error === 'conflict' && res.hash && (res.hash === SY.hash || res.hash === prevTried)) {
        res = await sheetApi({ action: 'push', baseRev: res.rev, hash, data });
      }
      if (res.ok) {
        Object.assign(SY, { rev: res.rev, hash, at: Date.now(), error: null, msg: null });
        if (res.sheetUrl) SY.sheetUrl = res.sheetUrl;
      } else {
        SY.error = res.error === 'conflict' ? 'conflict' : 'script';
        SY.msg = res.message || res.error || 'Unknown error';
      }
    } catch (e) {
      SY.error = e.code === 'not-gymmer' ? 'script' : navigator.onLine ? 'network' : 'offline';
      if (e.code === 'not-gymmer') SY.msg = 'The link didn’t answer like a Gymmer script.';
    }
    syncing = false;
    saveSync();
    renderSyncStatus();
    if (!isPushed()) renderHome();
    if (syncAgain) { syncAgain = false; scheduleSync(300); }
  }

  // Replace this phone's data with what's in the sheet.
  function adoptSheet(data, rev) {
    S = normalize({ v: 1, day: S.day, ...data });
    Object.assign(SY, { rev, hash: dataHash(), at: Date.now(), error: null, msg: null });
    saveSync();
    save();
    if (isPushed()) closeDetail(); else renderHome();
  }

  // Ask which copy wins when the sheet and the phone disagree.
  async function reconcile(title) {
    let res;
    try {
      res = await sheetApi(null);
    } catch (e) {
      alert(navigator.onLine ? 'Couldn’t reach your Google Sheet script.' : 'No internet connection right now.');
      return false;
    }
    if (!res.ok || !isObj(res.data)) { alert('Your Google Sheet script returned an error.'); return false; }
    if (res.sheetUrl) SY.sheetUrl = res.sheetUrl;
    const sheet = normalize({ v: 1, day: S.day, ...res.data });
    const sheetLogs = countLogs(sheet);
    const phoneLogs = countLogs(S);
    const choice = await choose({
      title,
      message: `Sheet: ${sheetLogs} log${sheetLogs === 1 ? '' : 's'}. This iPhone: ${phoneLogs} log${phoneLogs === 1 ? '' : 's'}. Which one should Gymmer keep?`,
      buttons: [
        { label: 'Use the Sheet’s Data', value: 'sheet' },
        { label: 'Use This iPhone’s Data', value: 'phone' },
        { label: 'Cancel', value: null, style: 'cancel' },
      ],
    });
    if (choice === 'sheet') {
      adoptSheet(res.data, res.rev);
      toast('Loaded from Google Sheet');
    } else if (choice === 'phone') {
      Object.assign(SY, { rev: res.rev, error: null, msg: null });
      saveSync();
      await syncNow(true);
      toast(SY.error ? 'Sync failed' : 'Google Sheet updated');
    }
    return !!choice;
  }

  async function connectSheet(url) {
    SY = { url: url.trim() };
    let res;
    try {
      res = await sheetApi(null);
    } catch (e) {
      SY = {};
      saveSync();
      if (!navigator.onLine) return 'You’re offline. Connect when you have signal.';
      return 'Couldn’t reach that link. Check the URL ends in /exec and the deployment’s “Who has access” is set to Anyone.';
    }
    if (!res || !res.ok || !isObj(res.data)) {
      SY = {};
      saveSync();
      return 'That link didn’t answer like the Gymmer script. Check you pasted the Web app URL.';
    }
    SY.sheetUrl = res.sheetUrl;
    const sheet = normalize({ v: 1, day: S.day, ...res.data });
    const sheetHasData = res.rev > 0 && (countLogs(sheet) > 0 || Object.keys(sheet.machines).length > 0);
    if (sheetHasData) {
      if (dataHash(sheet) === dataHash()) {
        Object.assign(SY, { rev: res.rev, hash: dataHash(), at: Date.now() });
      } else if (countLogs(S) === 0) {
        adoptSheet(res.data, res.rev);
        toast('Loaded your data from Google Sheet');
      } else {
        saveSync();
        const ok = await reconcile('This sheet already has data');
        if (!ok) { SY = {}; saveSync(); return 'Not connected.'; }
      }
      saveSync();
      return null;
    }
    SY.rev = res.rev || 0;
    saveSync();
    await syncNow(true);
    if (SY.error && SY.error !== 'offline') return `Connected, but the first sync failed: ${SY.msg || SY.error}`;
    toast('Google Sheet connected');
    return null;
  }

  function syncStatusText() {
    if (syncing) return { text: 'Syncing…', tone: 'busy' };
    if (SY.error === 'conflict') return { text: 'The sheet was changed somewhere else', tone: 'bad' };
    if (SY.error === 'script') return { text: `Sheet error: ${SY.msg || 'unknown'}`, tone: 'bad' };
    if (isDirty()) {
      return SY.error === 'offline' || SY.error === 'network' || !navigator.onLine
        ? { text: 'Waiting for signal. Will sync automatically.', tone: 'wait' }
        : { text: 'Changes waiting to sync…', tone: 'wait' };
    }
    if (!SY.at) return { text: 'Connected', tone: 'good' };
    const mins = Math.round((Date.now() - SY.at) / 60000);
    const when = mins < 1 ? 'just now'
      : mins < 60 ? `${mins} min ago`
      : ymd(new Date(SY.at)) === todayStr() ? `today at ${new Date(SY.at).toLocaleTimeString('en-NZ', { hour: 'numeric', minute: '2-digit' })}`
      : fmtDate(ymd(new Date(SY.at)), true);
    return { text: `Synced ${when}`, tone: 'good' };
  }

  function renderSyncStatus() {
    const el = document.getElementById('syncStatus');
    if (!el) return;
    const s = syncStatusText();
    el.textContent = s.text;
    const dot = document.getElementById('syncDot');
    if (dot) dot.className = `sync-dot ${s.tone}`;
    const fix = document.getElementById('syFix');
    if (fix) fix.hidden = SY.error !== 'conflict';
  }

  function renderSyncSection(el) {
    if (!SY.url) {
      el.innerHTML = `
        <div class="list-header">Google Sheet Sync</div>
        <ul class="list">
          <li class="row input-row"><input id="syUrl" type="url" inputmode="url" placeholder="Paste your Web app URL" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go"></li>
          <li class="row link tappable disabled" id="syConnect">Connect</li>
        </ul>
        <p class="list-footer">Saves every change to a Google Sheet in your Google Drive automatically, so it’s backed up and you can ask Claude about your progress. One-time setup: <a href="setup.html" target="_blank" rel="noopener">follow these steps</a>.</p>`;
      const input = $('#syUrl', el);
      const btn = $('#syConnect', el);
      input.addEventListener('input', () => btn.classList.toggle('disabled', !validSyncUrl(input.value)));
      const go = async () => {
        if (!validSyncUrl(input.value) || btn.classList.contains('busy')) return;
        input.blur();
        btn.classList.add('busy');
        btn.textContent = 'Connecting…';
        const err = await connectSheet(input.value);
        btn.classList.remove('busy');
        btn.textContent = 'Connect';
        if (err) alert(err);
        renderSyncSection(el);
      };
      btn.addEventListener('click', go);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      return;
    }

    el.innerHTML = `
      <div class="list-header">Google Sheet Sync</div>
      <ul class="list">
        <li class="row"><span class="sync-dot" id="syncDot"></span>
          <div class="row-main"><div class="row-title">Google Sheet</div><div class="row-sub" id="syncStatus"></div></div></li>
        <li class="row link tappable" id="syFix" hidden>Fix Sync…</li>
        <li class="row link tappable" id="sySync">Sync Now</li>
        ${SY.sheetUrl ? '<li class="row link tappable" id="syOpen">Open Sheet</li>' : ''}
        <li class="row link tappable" id="syLoad">Load Data From Sheet…</li>
        <li class="row red tappable" id="syOff">Disconnect</li>
      </ul>
      <p class="list-footer">Every change saves to your sheet automatically. With no signal it waits and syncs later. Make changes in the app: edits typed straight into the sheet get overwritten unless you tap Load Data From Sheet first.</p>`;
    renderSyncStatus();
    $('#sySync', el).addEventListener('click', async () => {
      if (SY.error === 'conflict') { await reconcile('The sheet was changed somewhere else'); }
      else await syncNow(true);
      renderSyncSection(el);
    });
    $('#syFix', el).addEventListener('click', async () => {
      await reconcile('The sheet was changed somewhere else');
      renderSyncSection(el);
    });
    $('#syLoad', el).addEventListener('click', async () => {
      await reconcile('Load data from Google Sheet?');
      renderSyncSection(el);
    });
    const open = $('#syOpen', el);
    if (open) open.addEventListener('click', () => window.open(SY.sheetUrl, '_blank', 'noopener'));
    $('#syOff', el).addEventListener('click', async () => {
      const ok = await choose({
        title: 'Disconnect Google Sheet?',
        message: 'Your data stays on this iPhone and in the sheet. Changes will stop syncing.',
        buttons: [{ label: 'Disconnect', value: true, style: 'destructive' }, { label: 'Cancel', value: false, style: 'cancel' }],
      });
      if (!ok) return;
      SY = {};
      saveSync();
      renderSyncSection(el);
      renderHome();
    });
  }

  /* ================= Large-title collapse ================= */

  function watchTitle(scrollEl, titleEl, navEl) {
    const update = () => navEl.classList.toggle('collapsed', scrollEl.scrollTop > titleEl.offsetHeight - 6);
    scrollEl.addEventListener('scroll', update, { passive: true });
  }
  watchTitle($('#homeScroll'), $('#homeTitle'), $('#homeNav'));
  watchTitle($('#detailScroll'), $('#detailTitle'), $('#detailNav'));

  /* ================= Start ================= */

  // Refresh "Today"/"Yesterday" labels when the app comes back to the front on a new day.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (isDirty()) syncNow(false); // best effort before iOS suspends the app
      return;
    }
    renderHome();
    if (isPushed()) renderDetail();
    syncNow(false);
  });

  // Auto-sync: when signal comes back, and a gentle retry every minute while changes are waiting.
  window.addEventListener('online', () => syncNow(false));
  setInterval(() => {
    if (isDirty() && SY.error !== 'conflict') syncNow(false);
    renderSyncStatus();
  }, 60000);

  renderHome();
  syncNow(false);

  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
