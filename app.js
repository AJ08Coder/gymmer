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
  const STEPS = [1, 2, 2.5, 4.5, 5, 10];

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

  // Home mode: adjustable dumbbells (2 kg steps, up to 24 kg each) and a bench.
  // Weights are per dumbbell. These keep their own history, separate from the gym machines.
  const HOME_STEP = 2;
  const HOME_MAX = 24;
  const HOME_EXERCISES = {
    'home-bench': 'Dumbbell Bench Press',
    'home-incline': 'Incline Dumbbell Press',
    'home-shoulder': 'Dumbbell Shoulder Press',
    'home-fly': 'Dumbbell Fly',
    'home-lateral': 'Dumbbell Lateral Raise',
    'home-tricep': 'Overhead Tricep Extension',
    'home-row': 'One-Arm Dumbbell Row',
    'home-pullover': 'Dumbbell Pullover',
    'home-rear-delt': 'Dumbbell Rear Delt Fly',
    'home-curl': 'Dumbbell Curl',
    'home-hammer': 'Hammer Curl',
    'home-split-squat': 'Bulgarian Split Squat',
    'home-goblet': 'Goblet Squat',
    'home-rdl': 'Romanian Deadlift',
    'home-leg-curl': 'Dumbbell Leg Curl',
    'home-step-up': 'Step-Up',
    'home-calf': 'Single-Leg Calf Raise',
  };
  const HOME_DAYS = {
    push: ['home-bench', 'home-incline', 'home-shoulder', 'home-fly', 'home-lateral', 'home-tricep'],
    pull: ['home-row', 'home-pullover', 'home-rear-delt', 'home-curl', 'home-hammer'],
    legs: ['home-split-squat', 'home-goblet', 'home-rdl', 'home-leg-curl', 'home-step-up', 'home-calf'],
    upper: ['home-bench', 'home-row', 'home-shoulder', 'home-pullover', 'home-curl', 'home-tricep'],
    lower: ['home-goblet', 'home-split-squat', 'home-rdl', 'home-leg-curl', 'home-step-up', 'home-calf'],
  };

  function addHomeSeed(d) {
    for (const [id, name] of Object.entries(HOME_EXERCISES)) d.machines[id] = { id, name, step: HOME_STEP, home: true };
    d.homeDays = {};
    for (const day of DAYS) d.homeDays[day.id] = [...HOME_DAYS[day.id]];
  }

  function seedState() {
    const machines = {};
    for (const [id, name, step] of SEED_MACHINES) machines[id] = { id, name, step };
    const days = {};
    for (const d of DAYS) days[d.id] = [...SEED_DAYS[d.id]];
    const state = { v: 1, day: 'push', mode: 'gym', machines, days, logs: {} };
    addHomeSeed(state);
    return state;
  }

  const isObj = (x) => x && typeof x === 'object' && !Array.isArray(x);
  const isValid = (d) => isObj(d) && isObj(d.machines) && isObj(d.days) && isObj(d.logs);
  const round2 = (n) => Math.round(n * 100) / 100;
  const rOf = (e) => (e && e.r > 0 ? e.r : 0);
  const setsOf = (e) => (e && Array.isArray(e.sets) && e.sets.length ? e.sets : e ? [{ w: e.w, ...(e.r > 0 ? { r: e.r } : {}) }] : []);
  const uniformSets = (sets) => sets.every((s) => s.w === sets[0].w && rOf(s) === rOf(sets[0]));

  function syncEntry(entry) {
    const sets = entry.sets;
    if (!sets || !sets.length) return;
    let topW = sets[0].w;
    for (const s of sets) if (s.w > topW) topW = s.w;
    let topR = 0;
    for (const s of sets) if (s.w === topW && rOf(s) > topR) topR = rOf(s);
    entry.w = round2(topW);
    if (topR > 0) entry.r = topR;
    else delete entry.r;
  }

  // Repairs anything odd in saved/imported data so the UI can trust it.
  function normalize(d) {
    if (!isObj(d.homeDays)) addHomeSeed(d); // saved before Home mode existed
    for (const [id, m] of Object.entries(d.machines)) {
      if (!isObj(m) || typeof m.name !== 'string') { delete d.machines[id]; continue; }
      m.id = id;
      m.step = Number(m.step) > 0 ? Number(m.step) : 2.5;
      if (typeof m.setting === 'string' && m.setting.trim()) m.setting = m.setting.trim().slice(0, 80);
      else delete m.setting;
      if (m.home !== true) delete m.home;
    }
    for (const day of DAYS) {
      for (const [key, home] of [['days', false], ['homeDays', true]]) {
        const arr = Array.isArray(d[key][day.id]) ? d[key][day.id] : [];
        d[key][day.id] = [...new Set(arr)].filter((id) => d.machines[id] && Boolean(d.machines[id].home) === home);
      }
    }
    for (const id of Object.keys(d.logs)) {
      const list = d.logs[id];
      if (!d.machines[id] || !Array.isArray(list)) { delete d.logs[id]; continue; }
      const byDay = new Map();
      for (const e of list) {
        if (e && /^\d{4}-\d{2}-\d{2}$/.test(e.d) && Number.isFinite(Number(e.w))) {
          const item = { d: e.d, w: round2(Number(e.w)) };
          const r = Math.round(Number(e.r));
          if (Number.isFinite(r) && r > 0 && r < 1000) item.r = r;
          if (typeof e.note === 'string' && e.note.trim()) item.note = e.note.trim().slice(0, 140);
          if (Array.isArray(e.sets)) {
            const sets = [];
            for (const s of e.sets) {
              if (s && Number.isFinite(Number(s.w)) && Number(s.w) >= 0) {
                const si = { w: round2(Number(s.w)) };
                const sr = Math.round(Number(s.r));
                if (Number.isFinite(sr) && sr > 0 && sr < 1000) si.r = sr;
                sets.push(si);
              }
            }
            if (sets.length) {
              item.sets = sets;
              syncEntry(item);
            }
          }
          byDay.set(e.d, item);
        }
      }
      d.logs[id] = [...byDay.values()].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0));
    }
    if (!DAYS.some((x) => x.id === d.day)) d.day = 'push';
    if (d.mode !== 'home') d.mode = 'gym';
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

  function save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(S));
    } catch (e) {
      toast('Couldn’t save on this phone');
    }
  }

  /* ================= Helpers ================= */

  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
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

  function fmtSetsSub(sets) {
    if (sets.length <= 1) return '';
    if (uniformSets(sets)) return `${fmtW(sets[0].w)}${sets[0].r ? `×${sets[0].r}` : ' kg'} × ${sets.length} sets`;
    return sets.map((s) => (s.r ? `${fmtW(s.w)}×${s.r}` : `${fmtW(s.w)}kg`)).join(', ');
  }

  function fmtRowSubVal(e) {
    const sets = setsOf(e);
    if (sets.length <= 1) return e.r ? `× ${e.r}` : '';
    if (uniformSets(sets) && e.r) return `${sets.length} × ${e.r}`;
    return `${sets.length} sets`;
  }
  function prevLog(id) {
    const l = logsOf(id), t = todayStr();
    for (let i = l.length - 1; i >= 0; i--) if (l[i].d !== t) return l[i];
    return undefined;
  }
  const atHome = () => S.mode === 'home';
  const dayMap = (home = atHome()) => (home ? S.homeDays : S.days);
  // The days a machine (gym) or exercise (home) can belong to.
  const mapOf = (id) => dayMap(Boolean(S.machines[id]?.home));
  const daysWith = (id) => DAYS.filter((d) => mapOf(id)[d.id].includes(id));
  const noun = () => (atHome() ? 'exercise' : 'machine');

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

  /* ================= Rest timer ================= */

  const REST_KEY = 'gymmer.restDeadline';
  const REST_MS = 3 * 60 * 1000;
  const restTimer = $('#restTimer');
  const restLabel = $('#restLabel');
  const restTime = $('#restTime');
  const restStop = $('#restStop');
  let restDeadline = readRestDeadline();
  let restTick;

  function readRestDeadline() {
    try {
      const deadline = Number(localStorage.getItem(REST_KEY));
      if (Number.isFinite(deadline) && deadline > 0) return deadline;
    } catch (e) { /* Storage is unavailable. */ }
    return 0;
  }

  function setRestDeadline(deadline) {
    restDeadline = deadline;
    sendRestAlert();
    try {
      if (deadline) localStorage.setItem(REST_KEY, String(deadline));
      else localStorage.removeItem(REST_KEY);
    } catch (e) { /* Keep the timer running in this tab. */ }
    renderRestTimer();
  }

  function renderRestTimer() {
    clearTimeout(restTick);
    if (document.hidden) return;
    restTimer.hidden = !restDeadline;
    document.body.classList.toggle('rest-visible', Boolean(restDeadline));
    if (!restDeadline) return;

    const remaining = restDeadline - Date.now();
    const seconds = Math.max(0, Math.ceil(remaining / 1000));
    const label = !seconds ? 'Rest complete' : alertFailed ? 'Rest timer · no alert' : 'Rest timer';
    if (restLabel.textContent !== label) {
      restLabel.textContent = label;
      restStop.textContent = seconds ? 'Skip' : 'Dismiss';
      restStop.setAttribute('aria-label', seconds ? 'Skip rest' : 'Dismiss rest timer');
    }
    restTime.textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    if (seconds) restTick = setTimeout(renderRestTimer, remaining - (seconds - 1) * 1000);
  }

  restStop.addEventListener('click', () => setRestDeadline(0));
  window.addEventListener('storage', (event) => {
    if (event.key !== REST_KEY && event.key !== null) return;
    restDeadline = readRestDeadline();
    renderRestTimer();
  });
  window.addEventListener('pageshow', renderRestTimer);

  /* ================= Rest alerts ================= */

  // A web app is paused in the background, so a tiny server (push/worker.js) waits out
  // the rest and pushes the notification. It's only ever told the push address and the delay.
  const PUSH_URL = 'https://gymmer-rest.ajkempton10.workers.dev';
  const PUSH_KEY = 'BPYvEvt39nL-I9dtnMaz5JUdYgCq5Yc9-c8v_8qkFEn3ceuOa01vzwgdd3AB_eMmkgPCOaGYwkRP7bu1mBjdvXI';
  const pushSupported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  let pushSub = null;
  let alertFailed = false;

  async function loadPushSub() {
    if (!PUSH_URL || !pushSupported) return;
    const reg = await navigator.serviceWorker.ready;
    pushSub = await reg.pushManager.getSubscription();
  }

  const postAlert = (path, body) => fetch(PUSH_URL + path, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: JSON.stringify(body),
    keepalive: true, // still sent if the phone is locked straight after logging
  }).then((res) => { if (!res.ok) throw new Error(res.status); });

  function sendRestAlert() {
    alertFailed = false;
    if (!pushSub) return;
    const deadline = restDeadline;
    const delay = deadline - Date.now();
    const body = { endpoint: pushSub.endpoint, seq: Date.now() };
    const sent = delay > 0 ? postAlert('/rest', { ...body, delay }) : postAlert('/cancel', body);
    sent.catch(() => {
      if (!deadline || deadline !== restDeadline) return;
      alertFailed = true;
      renderRestTimer();
    });
  }

  function renderAlertSection(el) {
    if (!PUSH_URL) return;
    if (!pushSupported) {
      el.innerHTML = `<div class="list-header">Rest Alerts</div>
        <p class="list-footer">To get a notification when your rest is over, add Gymmer to your Home Screen (iOS 16.4 or later) and open it from there.</p>
        <div class="gap"></div>`;
      return;
    }
    el.innerHTML = `<div class="list-header">Rest Alerts</div>
      <ul class="list"><li class="row link tappable" id="sAlert">${pushSub ? 'Turn Off Rest Alerts' : 'Turn On Rest Alerts'}</li></ul>
      <p class="list-footer">${pushSub ? 'On. ' : ''}Sends a notification when your rest is over, even with the phone locked. Needs signal.</p>
      <div class="gap"></div>`;
    $('#sAlert', el).addEventListener('click', async () => {
      try {
        if (pushSub) {
          await postAlert('/cancel', { endpoint: pushSub.endpoint, seq: Date.now() }).catch(() => {});
          await pushSub.unsubscribe();
          pushSub = null;
        } else {
          // Must run straight from the tap, or iOS won't show the Allow prompt.
          const reg = await navigator.serviceWorker.ready;
          pushSub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: PUSH_KEY });
          sendRestAlert(); // cover a rest that's already running
          toast('Rest alerts on');
        }
      } catch (e) {
        alert(Notification.permission === 'denied'
          ? 'Notifications are blocked. Allow them in iPhone Settings → Notifications → Gymmer.'
          : 'Couldn’t turn on rest alerts. Check your signal and try again.');
      }
      renderAlertSection(el);
    });
  }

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

    renderSegmented($('#modeSeg'), ['Gym', 'Home'], atHome() ? 1 : 0, 'mode');

    const ids = dayMap()[S.day];
    const t = todayStr();
    const done = ids.filter((id) => lastLog(id)?.d === t).length;
    $('#progress').textContent = !ids.length ? '' : done ? `${done} of ${ids.length} done today` : `${ids.length} ${noun()}s`;

    const list = $('#machineList');
    list.classList.toggle('editing', editing);
    list.innerHTML = ids.length
      ? ids.map((id) => {
          const m = S.machines[id];
          const logs = logsOf(id);
          const l = logs[logs.length - 1];
          const isToday = l && l.d === t;
          return `<li class="row machine tappable" data-id="${id}">
            <button class="del-btn" data-act="remove" aria-label="Remove ${esc(m.name)} from ${esc(name)}"></button>
            <div class="row-main">
              <div class="row-title">${esc(m.name)}</div>
              <div class="row-sub">${l ? (isToday ? 'Done today' : fmtDate(l.d)) : 'Not done yet'}</div>
            </div>
            ${logs.length >= 2 ? sparkHtml(logs) : ''}
            <div class="row-value ${isToday ? 'done' : l ? '' : 'none'}">${l
              ? (() => { const sv = fmtRowSubVal(l); return `<div>${fmtW(l.w)}<small> kg</small></div>${sv ? `<div class="row-r">${sv}</div>` : ''}`; })()
              : '–'}</div>
            <span class="chev"></span>
            <span class="handle" aria-label="Drag to reorder"></span>
          </li>`;
        }).join('')
      : `<li class="empty">No ${noun()}s on this day yet.<br>Tap + to add one.</li>`;

    const anyLogs = Object.values(S.logs).some((l) => l.length);
    $('#homeFooter').textContent = editing
      ? 'Drag ≡ to reorder. Tap a machine to rename it or change its days. Removing a machine from a day keeps its history.'
      : anyLogs ? '' : 'Tap a machine, set weight and reps, then tap Log Set. Tap + to add machines and Edit to reorder them.';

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
    const arr = dayMap()[S.day];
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

  $('#modeSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-mode]');
    if (!b) return;
    const mode = b.dataset.mode === '1' ? 'home' : 'gym';
    if (mode === S.mode) return;
    S.mode = mode;
    save();
    haptic();
    renderHome();
  });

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
        const arr = dayMap()[S.day];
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
  let curR = 0;
  let curNote = '';
  let chartMetric = 'w';
  let chartSel = null;
  let histEditing = false;
  const isPushed = () => document.body.classList.contains('pushed');

  function openDetail(id) {
    curId = id;
    histEditing = false;
    chartMetric = 'w';
    chartSel = null;
    const tl = todayLog(id);
    const last = lastLog(id);
    if (tl) {
      const s = setsOf(tl).at(-1);
      curW = s.w;
      curR = s.r || 0;
      curNote = tl.note || '';
    } else {
      curW = last?.w ?? 0;
      curR = last?.r ?? 0;
      curNote = '';
    }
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
    const nextNum = tl ? setsOf(tl).length + 1 : 1;
    const btn = $('#logBtn');
    btn.className = 'primary';
    const label = curR ? `${fmtW(curW)} kg × ${curR}` : `${fmtW(curW)} kg`;
    btn.textContent = `Log Set ${nextNum} · ${label}`;
  }

  const DEL_X_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  const SLIDER_SVG = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M2 5h12M2 11h12"/><circle cx="6" cy="5" r="1.7" fill="var(--bg)"/><circle cx="10.5" cy="11" r="1.7" fill="var(--bg)"/></svg>';

  function renderTodaySets() {
    const wrap = $('#todayWrap');
    const tl = todayLog(curId);
    if (!tl) { wrap.innerHTML = ''; return; }
    const sets = setsOf(tl);
    wrap.innerHTML = `
      <div class="list-header"><span>Today</span><span class="today-tag">${sets.length} ${sets.length === 1 ? 'set' : 'sets'}</span></div>
      <ul class="list">${sets.map((s, i) => `
        <li class="row set tappable" data-si="${i}">
          <div class="row-main"><span class="set-num">Set ${i + 1}</span></div>
          <div class="row-value done">${fmtW(s.w)}<small> kg</small>${s.r ? ` <small>× ${s.r}</small>` : ''}</div>
          <button class="set-del" data-act="del-set" aria-label="Remove set ${i + 1}">${DEL_X_SVG}</button>
        </li>`).join('')}
      </ul>`;
  }

  function renderDetail() {
    const m = S.machines[curId];
    if (!m) { closeDetail(); return; }
    const titleEl = $('#detailTitle');
    titleEl.textContent = m.name;
    titleEl.classList.toggle('has-sub', Boolean(m.setting));
    const pill = $('#settingPill');
    if (m.setting) {
      pill.hidden = false;
      pill.innerHTML = `${SLIDER_SVG}<span>${esc(m.setting)}</span>`;
    } else {
      pill.hidden = true;
      pill.innerHTML = '';
    }
    $('#detailNavTitle').textContent = m.name;
    $('#backLabel').textContent = dayName(S.day);

    const inp = $('#weightInput');
    if (document.activeElement !== inp) inp.value = fmtW(curW);
    const rInp = $('#repsInput');
    if (document.activeElement !== rInp) rInp.value = curR ? String(curR) : '';
    const nInp = $('#noteInput');
    if (document.activeElement !== nInp) {
      const tl = todayLog(curId);
      if (tl) curNote = tl.note || '';
      nInp.value = curNote;
    }

    const logs = logsOf(curId);
    $('#weightHint').textContent = m.home
      ? `Weight of one dumbbell · − / + step ${fmtW(m.step)} kg`
      : logs.length
        ? `− / + step ${fmtW(m.step)} kg · tap numbers to type`
        : 'Tap numbers to type weight and reps';
    renderLogButton();
    renderTodaySets();

    // Stats
    const prev = prevLog(curId);
    if (logs.length) {
      const best = logs.reduce((a, e) => (e.w > a.w || (e.w === a.w && rOf(e) >= rOf(a)) ? e : a), logs[0]);
      const prevSub = (() => {
        if (!prev) return 'First session';
        const ps = setsOf(prev);
        if (ps.length > 1 && uniformSets(ps) && prev.r) return `${ps.length}×${prev.r} · ${fmtDate(prev.d)}`;
        if (ps.length > 1) return `${ps.length} sets · ${fmtDate(prev.d)}`;
        return `${prev.r ? `×${prev.r} · ` : ''}${fmtDate(prev.d)}`;
      })();
      $('#stats').innerHTML = `
        <div class="stat"><div class="stat-label">Last time</div>
          <div class="stat-val">${prev ? `${fmtW(prev.w)}<small> kg</small>` : '–'}</div>
          <div class="stat-sub">${prevSub}</div></div>
        <div class="stat"><div class="stat-label">Best</div>
          <div class="stat-val">${fmtW(best.w)}<small> kg</small></div>
          <div class="stat-sub">${best.r ? `×${best.r} · ` : ''}${fmtDate(best.d)}</div></div>
        <div class="stat"><div class="stat-label">Sessions</div>
          <div class="stat-val">${logs.length}</div>
          <div class="stat-sub">since ${fmtDate(logs[0].d)}</div></div>`;
    } else {
      $('#stats').innerHTML = '';
    }

    // Chart
    renderChart();

    // History (newest first)
    const rows = logs.map((e, i) => {
      const prevE = i ? logs[i - 1] : null;
      const wDelta = prevE ? round2(e.w - prevE.w) : 0;
      const rDelta = !wDelta && prevE && e.r && prevE.r ? e.r - prevE.r : 0;
      return { e, wDelta, rDelta };
    }).reverse();
    const list = $('#historyList');
    list.classList.toggle('editing', histEditing);
    list.innerHTML = rows.length
      ? rows.map(({ e, wDelta, rDelta }) => {
          const badge = wDelta
            ? `<span class="delta ${wDelta > 0 ? 'up' : 'down'}">${wDelta > 0 ? '+' : '−'}${fmtW(Math.abs(wDelta))}</span>`
            : rDelta
              ? `<span class="delta ${rDelta > 0 ? 'up' : 'down'}">${rDelta > 0 ? '+' : '−'}${Math.abs(rDelta)} ${Math.abs(rDelta) === 1 ? 'rep' : 'reps'}</span>`
              : '';
          const sets = setsOf(e);
          const subSets = fmtSetsSub(sets);
          const sv = fmtRowSubVal(e);
          return `<li class="row hist" data-d="${e.d}">
            <button class="del-btn" data-act="del" aria-label="Delete ${fmtDate(e.d, true)}"></button>
            <div class="row-main">
              <div class="row-title">${fmtDate(e.d, true)}</div>
              ${subSets ? `<div class="row-sub">${subSets}</div>` : ''}
              ${e.note ? `<div class="row-note">${esc(e.note)}</div>` : ''}
            </div>
            ${badge}
            <div class="row-value"><div>${fmtW(e.w)}<small> kg</small></div>${sv ? `<div class="row-r">${sv}</div>` : ''}</div>
          </li>`;
        }).join('')
      : '<li class="empty">Nothing logged yet.</li>';
    const hb = $('#histEditBtn');
    hb.hidden = !rows.length;
    hb.textContent = histEditing ? 'Done' : 'Edit';
  }

  function sparkHtml(all) {
    const pts = all.slice(-12);
    const W = 44, H = 22, px = 3, py = 3;
    const ws = pts.map((p) => p.w);
    const lo = Math.min(...ws), hi = Math.max(...ws);
    const x = (i) => px + (i / (pts.length - 1)) * (W - 2 * px);
    const y = (w) => (hi === lo ? H / 2 : py + (1 - (w - lo) / (hi - lo)) * (H - 2 * py));
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.w).toFixed(1)}`).join(' ');
    const area = `${line} L${x(pts.length - 1).toFixed(1)} ${H - py} L${x(0).toFixed(1)} ${H - py} Z`;
    const last = pts.length - 1;
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">
      <path d="${area}" fill="var(--blue)" fill-opacity="0.14"/>
      <path d="${line}" fill="none" stroke="var(--blue)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>
      <circle cx="${x(last).toFixed(1)}" cy="${y(pts[last].w).toFixed(1)}" r="2.6" fill="var(--blue)" stroke="var(--cell)" stroke-width="1.2"/>
    </svg>`;
  }

  function renderChart() {
    const wrap = $('#chartWrap');
    const logs = logsOf(curId);
    wrap.innerHTML = logs.length >= 2 ? chartHtml(logs, wrap.clientWidth || 340) : '';
  }

  function chartHtml(all, width) {
    const repCount = all.filter((e) => e.r > 0).length;
    const hasReps = repCount >= 2;
    if (!hasReps && chartMetric === 'r') chartMetric = 'w';
    const src = chartMetric === 'r' ? all.filter((e) => e.r > 0) : all;
    const pts = src.slice(-24);
    if (chartSel !== null && chartSel >= pts.length) chartSel = null;
    const W = Math.max(200, width - 28);
    const H = 130;
    const pad = { l: 4, r: 34, t: 8, b: 20 };
    const val = (p) => (chartMetric === 'r' ? p.r : p.w);
    const fmtVal = (v) => (chartMetric === 'r' ? String(Math.round(v)) : fmtW(v));
    const vs = pts.map(val);
    let lo = Math.min(...vs), hi = Math.max(...vs);
    if (hi === lo) {
      const bump = chartMetric === 'r' ? 2 : 5;
      hi += bump;
      lo = Math.max(0, lo - bump);
    }
    const x = (i) => pad.l + (i / (pts.length - 1)) * (W - pad.l - pad.r);
    const y = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(val(p)).toFixed(1)}`).join(' ');
    const base = H - pad.b;
    const area = `${line} L${x(pts.length - 1).toFixed(1)} ${base} L${x(0).toFixed(1)} ${base} Z`;
    const dots = pts.map((p, i) => {
      const active = chartSel === i || (chartSel === null && i === pts.length - 1);
      return `<circle cx="${x(i).toFixed(1)}" cy="${y(val(p)).toFixed(1)}" r="${active ? 4.8 : 3}" fill="var(--blue)" stroke="var(--cell)" stroke-width="2"/>`;
    }).join('');
    const sel = chartSel !== null ? pts[chartSel] : null;
    const selSets = sel ? setsOf(sel) : [];
    const topLeft = sel
      ? `<span class="chart-readout">${fmtDate(sel.d)} · ${selSets.length > 1 ? fmtSetsSub(selSets) : `${fmtW(sel.w)} kg${sel.r ? ` × ${sel.r}` : ''}`}</span>`
      : '<span>Progress</span>';
    const topRight = hasReps
      ? `<div class="chart-tabs" role="tablist" aria-label="Chart metric"><button type="button" class="${chartMetric === 'w' ? 'on' : ''}" data-metric="w">kg</button><button type="button" class="${chartMetric === 'r' ? 'on' : ''}" data-metric="r">reps</button></div>`
      : `<span>${pts.length < src.length ? `Last ${pts.length}` : `${pts.length} sessions`}</span>`;
    return `<div class="chart-card">
      <div class="chart-top">${topLeft}${topRight}</div>
      <svg class="chart-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" data-pad-l="${pad.l}" data-plot-w="${W - pad.l - pad.r}" data-w="${W}" data-n="${pts.length}" role="img" aria-label="${chartMetric === 'r' ? 'Reps over time' : 'Weight over time'}">
        <defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--blue)" stop-opacity=".28"/><stop offset="1" stop-color="var(--blue)" stop-opacity="0"/>
        </linearGradient></defs>
        <line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(hi)}" y2="${y(hi)}"/>
        <line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${y(lo)}" y2="${y(lo)}"/>
        <text class="ax" x="${W}" y="${y(hi) + 4}" text-anchor="end">${fmtVal(hi)}</text>
        <text class="ax" x="${W}" y="${y(lo) + 4}" text-anchor="end">${fmtVal(lo)}</text>
        ${sel ? `<line class="sel-guide" x1="${x(chartSel).toFixed(1)}" x2="${x(chartSel).toFixed(1)}" y1="${pad.t}" y2="${base}"/>` : ''}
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

  function setR(r) {
    curR = Math.max(0, Math.min(999, Math.round(r)));
    $('#repsInput').value = curR ? String(curR) : '';
    renderLogButton();
  }

  $('#minusBtn').addEventListener('click', () => { haptic(); setW(curW - S.machines[curId].step); });
  $('#plusBtn').addEventListener('click', () => {
    const m = S.machines[curId];
    const next = curW + m.step;
    haptic();
    // A heavier weight typed by hand is left alone.
    setW(m.home ? Math.max(curW, Math.min(next, HOME_MAX)) : next);
  });
  $('#repsMinusBtn').addEventListener('click', () => { haptic(); setR(curR - 1); });
  $('#repsPlusBtn').addEventListener('click', () => { haptic(); setR(curR === 0 ? 10 : curR + 1); });

  const weightInput = $('#weightInput');
  weightInput.addEventListener('focus', () => setTimeout(() => weightInput.select(), 0));
  weightInput.addEventListener('input', () => {
    const v = parseFloat(weightInput.value.replace(',', '.'));
    if (Number.isFinite(v) && v >= 0 && v < 10000) { curW = round2(v); renderLogButton(); }
  });
  weightInput.addEventListener('blur', () => { weightInput.value = fmtW(curW); });
  weightInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') weightInput.blur(); });

  const repsInput = $('#repsInput');
  repsInput.addEventListener('focus', () => setTimeout(() => repsInput.select(), 0));
  repsInput.addEventListener('input', () => {
    const raw = repsInput.value.trim();
    if (!raw) { curR = 0; renderLogButton(); return; }
    const v = parseInt(raw, 10);
    if (Number.isFinite(v) && v >= 0 && v < 1000) { curR = v; renderLogButton(); }
  });
  repsInput.addEventListener('blur', () => { repsInput.value = curR ? String(curR) : ''; });
  repsInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') repsInput.blur(); });

  $('#chartWrap').addEventListener('click', (e) => {
    const tab = e.target.closest('button[data-metric]');
    if (tab) {
      const m = tab.dataset.metric;
      if (m !== chartMetric) {
        chartMetric = m;
        chartSel = null;
        haptic();
        renderChart();
      }
      return;
    }
    const svg = e.target.closest('svg.chart-svg');
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const n = Number(svg.dataset.n);
    const padL = Number(svg.dataset.padL);
    const plotW = Number(svg.dataset.plotW);
    const W = Number(svg.dataset.w);
    const vx = ((e.clientX - rect.left) / rect.width) * W;
    const t = Math.max(0, Math.min(1, (vx - padL) / plotW));
    const idx = Math.round(t * (n - 1));
    chartSel = chartSel === idx ? null : idx;
    haptic();
    renderChart();
  });

  const noteInput = $('#noteInput');
  noteInput.addEventListener('input', () => {
    curNote = noteInput.value.trim();
    const tl = todayLog(curId);
    if (tl) {
      if (curNote) tl.note = curNote;
      else delete tl.note;
      save();
    }
  });
  noteInput.addEventListener('blur', () => {
    noteInput.value = curNote;
    if (todayLog(curId)) renderDetail();
  });
  noteInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') noteInput.blur(); });

  $('#logBtn').addEventListener('click', () => {
    weightInput.blur();
    repsInput.blur();
    noteInput.blur();
    const logs = S.logs[curId] || (S.logs[curId] = []);
    const t = todayStr();
    let existing = logs.find((e) => e.d === t);
    const setItem = { w: curW };
    if (curR) setItem.r = curR;
    if (existing) {
      const sets = setsOf(existing);
      sets.push(setItem);
      existing.sets = sets;
      if (curNote) existing.note = curNote;
      else delete existing.note;
      syncEntry(existing);
    } else {
      existing = { d: t, w: curW, ...(curR ? { r: curR } : {}), ...(curNote ? { note: curNote } : {}), sets: [setItem] };
      logs.push(existing);
    }
    const n = existing.sets.length;
    save();
    setRestDeadline(Date.now() + REST_MS);
    haptic();
    renderDetail();
    const label = curR ? `${fmtW(curW)} kg × ${curR}` : `${fmtW(curW)} kg`;
    toast(`Set ${n}: ${label}`);
  });

  $('#todayWrap').addEventListener('click', (e) => {
    const li = e.target.closest('li.set');
    if (!li) return;
    const si = Number(li.dataset.si);
    const id = curId;
    const logs = logsOf(id);
    const t = todayStr();
    const entry = logs.find((x) => x.d === t);
    if (!entry) return;
    const sets = setsOf(entry);
    if (e.target.closest('[data-act=del-set]')) {
      const snapshot = JSON.stringify(S.logs[id]);
      sets.splice(si, 1);
      if (sets.length) {
        entry.sets = sets;
        syncEntry(entry);
      } else {
        const idx = logs.indexOf(entry);
        if (idx >= 0) logs.splice(idx, 1);
        if (!logs.length) delete S.logs[id];
        curNote = '';
      }
      save();
      haptic();
      renderDetail();
      toast(`Removed Set ${si + 1}`, 'Undo', () => {
        S.logs[id] = JSON.parse(snapshot);
        save();
        if (curId === id) {
          curNote = todayLog(id)?.note || '';
          renderDetail();
        }
      });
      return;
    }
    const s = sets[si];
    if (s) {
      haptic();
      setW(s.w);
      setR(s.r || 0);
    }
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
    if (d === todayStr()) curNote = '';
    save();
    renderDetail();
    toast(`Deleted ${fmtDate(d, true)}`, 'Undo', () => {
      const l = S.logs[id] || (S.logs[id] = []);
      l.push(removed);
      l.sort((a, b) => (a.d < b.d ? -1 : 1));
      save();
      if (curId === id) {
        curNote = todayLog(id)?.note || '';
        renderDetail();
      }
    });
  });

  $('#backBtn').addEventListener('click', closeDetail);
  $('#machineEditBtn').addEventListener('click', () => openMachineSheet(curId));
  $('#settingPill').addEventListener('click', () => openMachineSheet(curId, true));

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
    $('.sheet', wrap).append(restTimer);
    const okBtn = $('[data-act=ok]', wrap);
    let closed = false;
    const api = {
      setOk(enabled) { okBtn.disabled = !enabled; },
      close() {
        if (closed) return;
        closed = true;
        if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
        $('#app').append(restTimer);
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

  function openMachineSheet(id, focusSetting = false) {
    const isNew = !id;
    const m = id ? S.machines[id] : null;
    const home = isNew ? atHome() : Boolean(m.home);
    const map = dayMap(home);
    const Kind = home ? 'Exercise' : 'Machine';
    const draft = {
      name: m ? m.name : '',
      setting: m && m.setting ? m.setting : '',
      step: m ? m.step : home ? HOME_STEP : 5,
      days: new Set(isNew ? [S.day] : daysWith(id).map((d) => d.id)),
    };
    const steps = STEPS.includes(draft.step) ? STEPS : [...STEPS, draft.step].sort((a, b) => a - b);
    const here = dayName(S.day);

    openSheet({
      title: `${isNew ? 'New' : 'Edit'} ${Kind}`,
      action: isNew ? 'Add' : 'Save',
      onAction() {
        const name = draft.name.trim();
        const setting = draft.setting.trim();
        if (!name || !draft.days.size) return false;
        let mid = id;
        if (isNew) {
          mid = uid();
          S.machines[mid] = { id: mid, name, step: draft.step, ...(setting ? { setting } : {}), ...(home ? { home } : {}) };
        } else {
          m.name = name;
          m.step = draft.step;
          if (setting) m.setting = setting;
          else delete m.setting;
        }
        for (const d of DAYS) {
          const arr = map[d.id];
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
          ? Object.values(S.machines).filter((x) => Boolean(x.home) === home && !map[S.day].includes(x.id)).sort((a, b) => a.name.localeCompare(b.name))
          : [];
        body.innerHTML = `
          <div class="gap"></div>
          <ul class="list">
            <li class="row input-row">
              <input id="mName" type="text" placeholder="${Kind} name" maxlength="40" autocomplete="off" autocapitalize="words" enterkeyhint="done" value="${esc(draft.name)}">
            </li>
            <li class="row input-row">
              <input id="mSetting" type="text" placeholder="Setting (optional, e.g. Seat 4, Pad 6)" maxlength="80" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" value="${esc(draft.setting)}">
            </li>
          </ul>
          <div class="list-header">Weight step (kg)</div>
          <div class="segmented" id="mStep"></div>
          <p class="list-footer">How much − and + change the weight. ${home ? `+ stops at ${HOME_MAX} kg.` : 'Big pin-stack machines usually go up in 5 kg plates; cables and small machines often 2.5 kg.'}</p>
          <div class="list-header">Days</div>
          <ul class="list" id="mDays">${DAYS.map((d) => `
            <li class="row check tappable ${draft.days.has(d.id) ? 'on' : ''}" data-day="${d.id}">
              <div class="row-main">${d.name}</div><span class="checkmark"></span>
            </li>`).join('')}</ul>
          ${isNew ? '' : `
            <div class="gap"></div>
            <ul class="list"><li class="row danger tappable" id="mDelete">Delete ${Kind}</li></ul>
            <p class="list-footer">Removes it from every day and deletes its history.</p>`}
          ${existing.length ? `
            <div class="list-header">Or add an existing ${noun()} to ${esc(here)}</div>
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
        const settingInput = $('#mSetting', body);
        settingInput.addEventListener('input', () => { draft.setting = settingInput.value; });
        settingInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') settingInput.blur(); });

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
            for (const d of DAYS) map[d.id] = map[d.id].filter((x) => x !== id);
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
            map[S.day].push(li.dataset.id);
            save();
            api.close();
            renderHome();
            toast(`Added ${S.machines[li.dataset.id].name} to ${here}`);
          });
        }

        validate();
        if (focusSetting) setTimeout(() => settingInput.focus(), 500);
        else if (isNew) setTimeout(() => nameInput.focus(), 500);
      },
    });
  }

  function openSettings() {
    openSheet({
      title: 'Settings',
      cancel: null,
      action: 'Done',
      build(body, api) {
        const nLogs = Object.values(S.logs).reduce((a, l) => a + l.length, 0);
        const nMachines = Object.keys(S.machines).length;
        body.innerHTML = `
          <div id="alertSection"></div>
          <div class="list-header">Backup</div>
          <ul class="list">
            <li class="row link tappable" id="sExport">Export Backup</li>
            <li class="row link tappable" id="sImport">Import Backup</li>
          </ul>
          <p class="list-footer">Your weights are saved only on this iPhone. Every so often, export a backup and save it to Files or iCloud Drive. Deleting Gymmer from your Home Screen deletes its data.</p>
          <div class="gap"></div>
          <ul class="list"><li class="row danger tappable" id="sReset">Reset Everything</li></ul>
          <p class="list-footer">Deletes all history and restores the starter machines.</p>
          <div class="gap"></div>
          <p class="list-footer center">Gymmer · ${nMachines} machine${nMachines === 1 ? '' : 's'} · ${nLogs} log${nLogs === 1 ? '' : 's'}</p>
          <input type="file" id="sFile" accept="application/json,.json" hidden>`;

        renderAlertSection($('#alertSection', body));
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
          S = seedState();
          save();
          setRestDeadline(0);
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
    renderRestTimer();
    if (document.hidden) return;
    renderHome();
    if (isPushed()) renderDetail();
  });

  renderHome();
  renderRestTimer();
  loadPushSub().catch(() => {});

  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
