/**
 * Gymmer → Google Sheets sync
 *
 * Setup (once):
 *   1. Open your Gymmer Google Sheet → Extensions → Apps Script.
 *   2. Delete everything in Code.gs, paste this whole file, click Save.
 *   3. Deploy → New deployment → gear icon → Web app.
 *      Execute as: Me.  Who has access: Anyone.  → Deploy → Authorize.
 *   4. Copy the Web app URL (ends in /exec) and paste it into Gymmer → ⋯ → Google Sheet Sync.
 *
 * The phone sends its whole dataset after each change; this script rewrites two tabs:
 *   Log        – one row per exercise per day: Date | Exercise | Weight (kg) | ID
 *   Exercises  – ID | Exercise | Step (kg) | Push | Pull | Legs | Upper | Lower (position on that day)
 */

const DAYS = ['push', 'pull', 'legs', 'upper', 'lower'];
const DAY_NAMES = ['Push', 'Pull', 'Legs', 'Upper', 'Lower'];
const LOG_HEADERS = ['Date', 'Exercise', 'Weight (kg)', 'ID'];
const EX_HEADERS = ['ID', 'Exercise', 'Step (kg)'].concat(DAY_NAMES);

function doGet(e) {
  return respond_(handle_((e && e.parameter) || {}));
}

function doPost(e) {
  let req;
  try {
    req = JSON.parse(e.postData.contents);
  } catch (err) {
    return respond_({ ok: false, error: 'bad-request' });
  }
  return respond_(handle_(req));
}

function respond_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function handle_(req) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const props = PropertiesService.getScriptProperties();
    const rev = Number(props.getProperty('REV') || 0);
    const hash = props.getProperty('HASH') || '';
    const ss = SpreadsheetApp.getActive();
    const action = req.action || 'pull';

    if (action === 'pull') {
      return { ok: true, rev: rev, hash: hash, sheetUrl: ss.getUrl(), data: read_(ss) };
    }
    if (action === 'push') {
      if (!req.data || typeof req.data !== 'object') return { ok: false, error: 'bad-request' };
      // Another device (or a fresh install) wrote since this phone last synced: let the phone decide.
      if (!req.force && rev > 0 && req.baseRev !== rev) {
        return { ok: false, error: 'conflict', rev: rev, hash: hash, sheetUrl: ss.getUrl() };
      }
      write_(ss, req.data);
      props.setProperty('REV', String(rev + 1));
      props.setProperty('HASH', String(req.hash || ''));
      return { ok: true, rev: rev + 1, sheetUrl: ss.getUrl() };
    }
    return { ok: false, error: 'bad-request' };
  } catch (err) {
    return { ok: false, error: 'script-error', message: String((err && err.message) || err) };
  } finally {
    lock.releaseLock();
  }
}

function write_(ss, data) {
  const machines = data.machines || {};
  const days = data.days || {};
  const logs = data.logs || {};
  const ids = Object.keys(machines);

  const exRows = ids.map(function (id) {
    return [id, String(machines[id].name), Number(machines[id].step)].concat(
      DAYS.map(function (d) {
        const i = (days[d] || []).indexOf(id);
        return i < 0 ? '' : i + 1;
      })
    );
  });

  const logRows = [];
  ids.forEach(function (id) {
    (logs[id] || []).forEach(function (e) {
      logRows.push([String(e.d), String(machines[id].name), Number(e.w), id]);
    });
  });
  logRows.sort(function (a, b) {
    if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
    return a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0;
  });

  fill_(sheet_(ss, 'Log', LOG_HEADERS), logRows, LOG_HEADERS.length, [1, 4]);
  fill_(sheet_(ss, 'Exercises', EX_HEADERS), exRows, EX_HEADERS.length, [1]);
}

function read_(ss) {
  const machines = {};
  const days = {};
  const logs = {};
  const byName = {};
  const order = {};
  DAYS.forEach(function (d) { order[d] = []; });

  const ex = ss.getSheetByName('Exercises');
  if (ex && ex.getLastRow() > 1) {
    ex.getRange(2, 1, ex.getLastRow() - 1, EX_HEADERS.length).getValues().forEach(function (r) {
      const id = String(r[0]).trim();
      const name = String(r[1]).trim();
      if (!id || !name) return;
      machines[id] = { id: id, name: name, step: Number(r[2]) > 0 ? Number(r[2]) : 2.5 };
      byName[name.toLowerCase()] = id;
      DAYS.forEach(function (d, i) {
        const pos = r[3 + i];
        if (pos !== '' && pos !== null) order[d].push([Number(pos) || 999, id]);
      });
    });
  }
  DAYS.forEach(function (d) {
    days[d] = order[d].sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; });
  });

  const log = ss.getSheetByName('Log');
  if (log && log.getLastRow() > 1) {
    log.getRange(2, 1, log.getLastRow() - 1, LOG_HEADERS.length).getDisplayValues().forEach(function (r) {
      const d = normDate_(r[0]);
      const w = Number(String(r[2]).replace(',', '.'));
      const rawId = String(r[3]).trim();
      const id = machines[rawId] ? rawId : byName[String(r[1]).trim().toLowerCase()];
      if (!d || !id || !isFinite(w) || String(r[2]).trim() === '') return;
      (logs[id] = logs[id] || []).push({ d: d, w: w });
    });
  }
  Object.keys(logs).forEach(function (id) {
    logs[id].sort(function (a, b) { return a.d < b.d ? -1 : a.d > b.d ? 1 : 0; });
  });
  return { machines: machines, days: days, logs: logs };
}

// Accepts 2026-12-14 (what Gymmer writes) or 14/12/2026 (a date typed by hand in NZ format).
function normDate_(s) {
  s = String(s).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  return null;
}

function sheet_(ss, name, headers) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    const first = ss.getSheets()[0];
    if (name === 'Log' && first && first.getName() === 'Sheet1' && first.getLastRow() === 0) {
      sh = first;
      sh.setName('Log');
    } else {
      sh = ss.insertSheet(name);
    }
  }
  sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
  sh.setFrozenRows(1);
  return sh;
}

function fill_(sh, rows, width, textCols) {
  const last = sh.getLastRow();
  if (last > 1) sh.getRange(2, 1, last - 1, width).clearContent();
  if (!rows.length) return;
  textCols.forEach(function (c) { sh.getRange(2, c, rows.length, 1).setNumberFormat('@'); });
  sh.getRange(2, 1, rows.length, width).setValues(rows);
}
