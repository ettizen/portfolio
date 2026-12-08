{
  const C = self.CW;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const hasChrome = () => { try { return !!(self.chrome && chrome.storage && chrome.storage.sync); } catch (e) { return false; } };

  const store = {
    async get() {
      if (hasChrome()) { try { return (await chrome.storage.sync.get('cfg')).cfg; } catch (e) {} }
      try { return JSON.parse(localStorage.getItem('callwindow-cfg')); } catch (e) { return null; }
    },
    set(c) {
      if (hasChrome()) { try { chrome.storage.sync.set({ cfg: c }); return; } catch (e) {} }
      try { localStorage.setItem('callwindow-cfg', JSON.stringify(c)); } catch (e) {}
    }
  };

  // ---- Sky palette: [local hour, top, middle, bottom]
  const K = [
    [0,    '#01030a', '#040a1a', '#0a1530'],
    [4.5,  '#020611', '#081329', '#1a2a4a'],
    [5.5,  '#1d3a76', '#8e9bbd', '#f39a7a'],
    [6.5,  '#3a7bd2', '#cfd0d6', '#ffb889'],
    [8,    '#2f9ae8', '#8ccaf6', '#ffe6bf'],
    [11,   '#1c95ec', '#5fbcf8', '#e6f2ff'],
    [15,   '#2a8fe6', '#7cc0f5', '#fbe9cc'],
    [17,   '#3f82d6', '#d6bcae', '#ffb36b'],
    [18.2, '#2b4f9e', '#d9806a', '#ff7a2e'],
    [19.2, '#101c4c', '#3a4a78', '#d05a38'],
    [20.5, '#030817', '#091532', '#16264a'],
    [24,   '#01030a', '#040a1a', '#0a1530']
  ];
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgb = c => `rgb(${c.join(' ')})`;
  function sky(h) {
    h = ((h % 24) + 24) % 24;
    let i = 0; while (K[i + 1][0] <= h) i++;
    const t = (h - K[i][0]) / (K[i + 1][0] - K[i][0]);
    const at = j => mix(hex(K[i][j]), hex(K[i + 1][j]), t);
    return { top: at(1), mid: at(2), bot: at(3) };
  }
  const lum = c => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  const night = h => h < 5 ? 1 : h < 6.5 ? (6.5 - h) / 1.5 : h < 19.5 ? 0 : h < 21 ? (h - 19.5) / 1.5 : 1;
  const skyAt = (p, t) => sky(C.minutesOf(p.tz, new Date(t)) / 60);

  // Stars, placed once with a fixed seed
  {
    let s = 7, html = '';
    const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 70; i++) html += `<i style="left:${(rnd() * 100).toFixed(1)}%;top:${(rnd() * 72).toFixed(1)}%;opacity:${(0.25 + rnd() * 0.75).toFixed(2)};transform:scale(${(0.5 + rnd() * 0.7).toFixed(2)})"></i>`;
    $('stars').innerHTML = html;
  }

  // ---- Appearance: Auto follows the host page's theme or the system; Light and Dark override it.
  // The choice lives on <body>, so a host that controls <html> (like an embedding viewer) can't undo it.
  const root = document.documentElement, body = document.body;
  const mq = matchMedia('(prefers-color-scheme: dark)');
  const hostIsDark = () => { const t = root.getAttribute('data-theme'); return t === 'dark' || (t !== 'light' && mq.matches); };
  function applyTheme(theme) {
    if (theme === 'light' || theme === 'dark') body.dataset.osTheme = theme;
    else delete body.dataset.osTheme;
    const dark = theme === 'dark' || (theme !== 'light' && hostIsDark());
    body.classList.toggle('is-dark', dark);
    $('themeBtn').setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    for (const btn of $('theme').children) {
      const on = btn.dataset.v === theme;
      btn.setAttribute('aria-checked', String(on));
      btn.tabIndex = on ? 0 : -1;
    }
    try { localStorage.setItem('othersky-theme', theme); } catch (e) {}
  }
  // Apply the last choice right away so the popup doesn't flash the wrong theme
  try { applyTheme(localStorage.getItem('othersky-theme') || 'auto'); } catch (e) { applyTheme('auto'); }

  let cfg = C.normalize(null);
  let cursorT = null;
  let dayData = null;
  const P = () => C.pair(cfg);

  const zones = (() => { try { return Intl.supportedValuesOf('timeZone'); } catch (e) {
    return ['UTC', 'America/Los_Angeles', 'America/New_York', 'Europe/London', 'Europe/Paris', 'Asia/Kolkata', 'Asia/Shanghai', 'Asia/Seoul', 'Asia/Tokyo', 'Australia/Sydney']; } })();
  function findZone(text) {
    const t = text.trim();
    if (!t) return null;
    if (C.validZone(t)) return t;
    const q = t.toLowerCase().replace(/\s+/g, '_');
    return zones.find(z => z.toLowerCase() === q) || zones.find(z => z.split('/').pop().toLowerCase() === q) ||
      zones.find(z => z.toLowerCase().includes(q)) || null;
  }

  const short = ms => {
    const m = Math.round(ms / 60000), h = Math.floor(m / 60), r = m % 60;
    return h ? (r ? `${h}h ${r}m` : `${h}h`) : `${r}m`;
  };
  const diffLabel = min => {
    if (!min) return 'Same time';
    const h = Math.floor(Math.abs(min) / 60), m = Math.abs(min) % 60;
    return `${min > 0 ? '+' : '−'}${h}${m ? ':' + String(m).padStart(2, '0') : ''}h`;
  };
  function range(t0, t1) {
    const tz = cfg.me.tz;
    const a = C.clock(tz, new Date(t0), cfg.h24).replace(':00', ''), b = C.clock(tz, new Date(t1), cfg.h24).replace(':00', '');
    if (cfg.h24) return `${a}–${b}`;
    const [x, ax] = a.split(' '), [y, by] = b.split(' ');
    return ax === by ? `${x}–${y} ${by}` : `${a}–${b}`;
  }

  // ---- Window: their sky and time at moment t
  function drawWindow(t) {
    const d = new Date(t), { a: A, b: B } = P();
    const h = C.minutesOf(B.tz, d) / 60;
    const s = sky(h);
    $('sky').style.background = `linear-gradient(180deg, ${rgb(s.top)} 0%, ${rgb(s.mid)} 55%, ${rgb(s.bot)} 100%)`;
    $('glow').style.background = `radial-gradient(closest-side, ${rgb(s.bot)}, ${rgb(s.mid)} 60%, transparent)`;
    $('stars').style.opacity = night(h);

    const orb = $('orb');
    let size;
    if (h >= 5.75 && h <= 19.25) {
      const p = (h - 5.75) / 13.5;
      size = 74;
      orb.style.left = (18 + 64 * p) + '%';
      orb.style.top = (50 - 30 * Math.sin(Math.PI * p)) + '%';
      orb.style.background = 'radial-gradient(circle, #fffaf0 0 26%, #ffe08a 42%, rgb(255 190 110 / .5) 60%, transparent 72%)';
      orb.style.opacity = Math.min(1, Math.sin(Math.PI * p) * 3);
    } else {
      const q = ((h - 19.25 + 24) % 24) / 10.5;
      size = 54;
      orb.style.left = (22 + 56 * q) + '%';
      orb.style.top = (34 - 14 * Math.sin(Math.PI * q)) + '%';
      orb.style.background = 'radial-gradient(circle, #f4f6ff 0 22%, rgb(210 220 255 / .6) 38%, transparent 66%)';
      orb.style.opacity = 0.9 * Math.min(1, Math.sin(Math.PI * q) * 3);
    }
    orb.style.width = orb.style.height = size + 'px';
    orb.style.margin = `-${size / 2}px 0 0 -${size / 2}px`;

    $('face').style.setProperty('--sky-ink', lum(s.mid) > 0.6 ? '#0f1b33' : '#ffffff');
    const [tm, ap] = C.clock(B.tz, d, cfg.h24).split(' ');
    $('time').textContent = tm;
    $('ampm').textContent = ap || '';
    $('place').textContent = `${C.weekday(B.tz, d)}, ${C.city(B.tz)}`;
    $('diff').textContent = diffLabel(C.offsetDiff(A.tz, B.tz, d));
    $('shade').style.height = C.okFor(B, d) ? '0' : '34%';
  }

  function drawStatus(now) {
    const st = $('status'), state = $('state'), when = $('when'), pr = P();
    if (cursorT !== null) {
      const d = new Date(cursorT), a = C.okFor(pr.a, d), b = C.okFor(pr.b, d);
      st.dataset.tone = a && b ? 'ok' : 'wait';
      state.textContent = a && b ? 'Free to call' : !b ? (C.minutesOf(pr.b.tz, d) < 360 ? 'Asleep' : 'Off hours') : "You're off";
      when.textContent = '';
      return;
    }
    const s = C.status(pr, now), v = C.verdict(pr, s);
    st.dataset.tone = v.tone;
    if (v.tone === 'ok') {
      state.textContent = 'Free to call';
      when.textContent = s.change ? `for ${short(s.change - now)}` : 'all day';
    } else if (v.tone === 'none') {
      state.textContent = 'No overlap';
      when.textContent = 'edit hours';
    } else {
      state.textContent = !s.b ? (s.bMin < 360 ? 'Asleep' : 'Off hours') : "You're off";
      when.textContent = `free in ${short(s.change - now)}`;
    }
  }

  // Hours you don't share are greyed out: each slot's sky colour is pulled toward grey,
  // with the change eased over a few slots so the edges stay soft.
  const grey = (c, k) => { const l = Math.round(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]); return mix(c, [l, l, l], k).map(v => Math.round(v * (1 - 0.25 * k))); };
  function drawBar(d) {
    const B = P().b, n = d.slots.length;
    const off = d.slots.map(s => (s.both ? 0 : 1));
    const stops = [];
    for (let i = 0; i <= n; i++) {
      let sum = 0, cnt = 0;
      for (let j = i - 3; j <= i + 2; j++) { if (j >= 0 && j < n) { sum += off[j]; cnt++; } }
      const k = cnt ? (sum / cnt) * 0.85 : 0;
      stops.push(`${rgb(grey(skyAt(B, d.start + i * d.slot).mid, k))} ${(i / n * 100).toFixed(2)}%`);
    }
    $('bar').style.background = `linear-gradient(90deg, ${stops.join(',')})`;
    const pct = r => `left:${r.i0 / 0.96}%;width:${(r.i1 - r.i0) / 0.96}%`;
    const F = 16;
    $('dims').innerHTML = C.runs(d.slots.map(s => ({ x: !s.both })), 'x', false).map(r => {
      const lf = r.i0 > 0, rf = r.i1 < 96;
      const g = `linear-gradient(90deg, ${lf ? `transparent 0, #000 ${F}px` : '#000 0'}, ${rf ? `#000 calc(100% - ${F}px), transparent 100%` : '#000 100%'})`;
      return `<div class="dim" style="${pct(r)};background:${g}"></div>`;
    }).join('');
    $('edges').innerHTML = C.runs(d.slots, 'both', false).flatMap(r => [r.i0 > 0 ? r.i0 : null, r.i1 < 96 ? r.i1 : null])
      .filter(i => i !== null).map(i => `<div class="edge" style="left:${i / 0.96}%"></div>`).join('');
    $('now').style.left = (d.nowFrac * 100) + '%';
  }

  function drawLegend() {
    const d = dayData, pr = P();
    if (cursorT !== null) {
      $('legL').textContent = `${C.clock(pr.a.tz, new Date(cursorT), cfg.h24)} here`;
      $('legR').textContent = `${C.clock(pr.b.tz, new Date(cursorT), cfg.h24)} ${C.city(pr.b.tz)}`;
      return;
    }
    const list = C.runs(d.slots, 'both', true);
    $('legL').textContent = 'Overlap';
    $('legR').textContent = !list.length ? 'None'
      : list.length === 1 && list[0].i1 - list[0].i0 >= 96 ? 'All day'
      : list.map(r => range(d.start + r.i0 * d.slot, d.start + r.i1 * d.slot)).join(', ') + (list.length < 3 ? ' your time' : '');
  }

  function drawPeople(now) {
    const many = cfg.people.length > 1;
    $('dots').hidden = !many;
    $('name').textContent = P().b.name;
    if (!many) { $('dots').innerHTML = ''; return; }
    $('dots').innerHTML = cfg.people.map((p, i) =>
      `<button class="pdot" type="button" role="tab" data-i="${i}" aria-selected="${i === cfg.active}" tabindex="${i === cfg.active ? 0 : -1}" aria-label="Show ${esc(p.name)}" title="${esc(p.name)}"><i style="background:${rgb(skyAt(p, now).mid)}"></i></button>`).join('');
  }

  function render() {
    const now = Date.now();
    dayData = C.day(P(), now);
    drawPeople(now);
    drawBar(dayData);
    drawWindow(cursorT ?? now);
    drawStatus(now);
    drawLegend();
    const c = $('cursor');
    c.hidden = cursorT === null;
    if (cursorT !== null) c.style.left = ((cursorT - dayData.start) / 864e5 * 100) + '%';
    $('bar').setAttribute('aria-valuenow', Math.round(((cursorT ?? now) - dayData.start) / 60000));
    $('bar').setAttribute('aria-valuetext', `${$('legL').textContent}, ${$('legR').textContent}`);
  }

  // ---- Switching people
  $('dots').addEventListener('click', e => {
    const b = e.target.closest('.pdot'); if (!b) return;
    cfg.active = +b.dataset.i; cursorT = null; save();
    $('dots').querySelector(`[data-i="${cfg.active}"]`)?.focus();
  });
  $('dots').addEventListener('keydown', e => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const n = cfg.people.length;
    cfg.active = (cfg.active + (e.key === 'ArrowRight' ? 1 : n - 1)) % n; save();
    $('dots').querySelector(`[data-i="${cfg.active}"]`)?.focus();
  });

  // ---- Scrubbing the bar previews their sky at that moment
  const bar = $('bar'), nowDot = $('now');
  const setFromX = x => {
    const r = bar.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (x - r.left) / r.width));
    const near = Math.abs(f - dayData.nowFrac) * r.width < 10;
    nowDot.classList.toggle('near', near);
    cursorT = near ? null : dayData.start + Math.round(f * 96) / 96 * 864e5;
    render();
  };
  const reset = () => { cursorT = null; nowDot.classList.remove('near'); render(); };
  bar.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) setFromX(e.clientX); });
  bar.addEventListener('pointerdown', e => { bar.setPointerCapture(e.pointerId); setFromX(e.clientX); });
  bar.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !nowDot.matches(':hover')) reset(); });
  bar.addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') setTimeout(reset, 1600); });
  nowDot.addEventListener('pointerenter', () => { cursorT = null; render(); });
  nowDot.addEventListener('pointerleave', () => { if (!bar.matches(':hover')) reset(); });
  bar.addEventListener('keydown', e => {
    const step = 15 * 60000 * (e.shiftKey ? 4 : 1);
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const base = cursorT ?? Math.round(Date.now() / 9e5) * 9e5;
      cursorT = Math.min(dayData.start + 864e5, Math.max(dayData.start, base + (e.key === 'ArrowRight' ? step : -step)));
      render();
    } else if (e.key === 'Escape') reset();
  });
  bar.addEventListener('blur', reset);

  // ---- Settings sheet
  const save = () => { store.set(cfg); render(); };
  const hourOptions = sel => {
    let o = '';
    for (let m = 0; m < 1440; m += 30) o += `<option value="${m}"${m === sel ? ' selected' : ''}>${C.hm(m, cfg.h24)}</option>`;
    return o;
  };
  const get = key => key === 'me' ? cfg.me : cfg.people[+key];

  function block(key, p, label) {
    const removable = key !== 'me' && cfg.people.length > 1;
    const wins = p.windows.map((w, j) => `<div class="wrow" data-w="${j}">
        <select data-f="from" aria-label="Free from">${hourOptions(w.from)}</select><span>to</span>
        <select data-f="to" aria-label="Until">${hourOptions(w.to)}</select>
        <button type="button" class="x" data-act="rmWin" aria-label="Remove these hours"${p.windows.length < 2 ? ' disabled' : ''}>×</button>
      </div>`).join('');
    return `<section class="pblock" data-k="${key}">
      <div class="phead"><p class="plegend">${esc(label)}</p>${removable ? '<button type="button" class="remove" data-act="rmPerson">Remove</button>' : ''}</div>
      <label>Name <input data-f="name" value="${esc(p.name)}" maxlength="24" autocomplete="off"></label>
      <label>City or time zone <input data-f="tz" list="zones" value="${esc(p.tz)}" autocomplete="off" spellcheck="false"></label>
      <div class="wins"><p>Free hours</p>${wins}</div>
      <button type="button" class="add" data-act="addWin"${p.windows.length >= C.MAX_WINDOWS ? ' hidden' : ''}>+ Add hours</button>
    </section>`;
  }
  function renderOrder() {
    const list = $('plist'), many = cfg.people.length > 1;
    $('order').hidden = !many;
    if (!many) { list.innerHTML = ''; return; }
    const now = Date.now();
    list.innerHTML = cfg.people.map((p, i) => `<li class="prow" data-i="${i}">
        <button type="button" class="grip" aria-label="Move ${esc(p.name)}. Use the up and down arrow keys." title="Drag to reorder">
          <svg width="12" height="16" viewBox="0 0 12 16" aria-hidden="true"><g fill="currentColor"><circle cx="3" cy="3" r="1.4"/><circle cx="9" cy="3" r="1.4"/><circle cx="3" cy="8" r="1.4"/><circle cx="9" cy="8" r="1.4"/><circle cx="3" cy="13" r="1.4"/><circle cx="9" cy="13" r="1.4"/></g></svg>
        </button>
        <i style="background:${rgb(skyAt(p, now).mid)}"></i>
        <span class="pname">${esc(p.name)}</span>
        <span class="ptz">${esc(C.city(p.tz))}</span>
      </li>`).join('');
  }
  function movePerson(from, to) {
    if (from === to || to < 0 || to >= cfg.people.length) return false;
    const activeId = cfg.people[cfg.active].id;
    const [p] = cfg.people.splice(from, 1);
    cfg.people.splice(to, 0, p);
    cfg.active = cfg.people.findIndex(x => x.id === activeId);
    save();
    return true;
  }
  function renderBlocks() {
    renderOrder();
    $('meBlock').innerHTML = block('me', cfg.me, 'You');
    $('blocks').innerHTML = cfg.people.map((p, i) => block(String(i), p, `Person ${i + 1}`)).join('');
    $('addPerson').disabled = cfg.people.length >= C.MAX_PEOPLE;
    $('h24').checked = cfg.h24;
    $('tzError').hidden = true;
  }
  const openSheet = open => {
    $('sheet').hidden = !open;
    $('edit').setAttribute('aria-expanded', String(open));
    if (open) { renderBlocks(); $('sheet').scrollTop = 0; $('done').focus(); } else $('edit').focus();
  };
  $('edit').addEventListener('click', () => openSheet(true));
  $('done').addEventListener('click', () => openSheet(false));
  $('sheet').addEventListener('keydown', e => { if (e.key === 'Escape') openSheet(false); });

  const blocks = $('sheet');
  blocks.addEventListener('input', e => {
    const el = e.target, sec = el.closest('.pblock');
    if (!sec || el.dataset.f !== 'name') return;
    const p = get(sec.dataset.k);
    p.name = el.value.trim().slice(0, 24) || (sec.dataset.k === 'me' ? 'Me' : 'Them');
    save();
  });
  blocks.addEventListener('change', e => {
    const el = e.target, sec = el.closest('.pblock');
    if (!sec) return;
    const p = get(sec.dataset.k);
    if (el.dataset.f === 'tz') {
      const z = findZone(el.value);
      if (z) { p.tz = z; el.value = z; el.removeAttribute('aria-invalid'); $('tzError').hidden = true; save(); }
      else if (el.value.trim()) {
        el.setAttribute('aria-invalid', 'true');
        $('tzError').textContent = `No time zone matches "${el.value.trim()}". Try a city like Seoul or London.`;
        $('tzError').hidden = false;
      }
    } else if (el.dataset.f === 'from' || el.dataset.f === 'to') {
      p.windows[+el.closest('.wrow').dataset.w][el.dataset.f] = +el.value;
      save();
    }
  });
  blocks.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.dataset.f === 'tz') e.target.dispatchEvent(new Event('change', { bubbles: true }));
  });
  blocks.addEventListener('click', e => {
    const btn = e.target.closest('[data-act]'); if (!btn) return;
    const sec = btn.closest('.pblock'), key = sec.dataset.k, p = get(key);
    if (btn.dataset.act === 'addWin' && p.windows.length < C.MAX_WINDOWS) {
      const last = p.windows[p.windows.length - 1];
      const from = (last.to + 60) % 1440;
      p.windows.push({ from, to: (from + 240) % 1440 });
    } else if (btn.dataset.act === 'rmWin' && p.windows.length > 1) {
      p.windows.splice(+btn.closest('.wrow').dataset.w, 1);
    } else if (btn.dataset.act === 'rmPerson' && cfg.people.length > 1) {
      const i = +key;
      cfg.people.splice(i, 1);
      if (cfg.active >= i) cfg.active = Math.max(0, cfg.active - 1);
    } else return;
    save(); renderBlocks();
    if (btn.dataset.act === 'addWin') blocks.querySelector(`.pblock[data-k="${key}"] .wrow:last-of-type select`)?.focus();
  });
  // Drag (or arrow keys on the handle) to reorder people
  {
    const list = $('plist');
    let drag = null;
    list.addEventListener('pointerdown', e => {
      const g = e.target.closest('.grip'); if (!g) return;
      e.preventDefault();
      const row = g.closest('.prow');
      drag = { row, from: +row.dataset.i };
      g.setPointerCapture(e.pointerId);
      row.classList.add('dragging');
    });
    list.addEventListener('pointermove', e => {
      if (!drag) return;
      let before = null;
      for (const r of list.children) {
        if (r === drag.row) continue;
        const b = r.getBoundingClientRect();
        if (e.clientY < b.top + b.height / 2) { before = r; break; }
      }
      if (drag.row.nextElementSibling !== before && before !== drag.row) list.insertBefore(drag.row, before);
    });
    const end = () => {
      if (!drag) return;
      const to = [...list.children].indexOf(drag.row), from = drag.from;
      drag.row.classList.remove('dragging');
      drag = null;
      if (movePerson(from, to)) renderBlocks(); else renderOrder();
    };
    list.addEventListener('pointerup', end);
    list.addEventListener('pointercancel', end);
    list.addEventListener('keydown', e => {
      const g = e.target.closest('.grip'); if (!g) return;
      if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      e.preventDefault();
      const from = +g.closest('.prow').dataset.i, to = from + (e.key === 'ArrowUp' ? -1 : 1);
      if (movePerson(from, to)) { renderBlocks(); list.children[to].querySelector('.grip').focus(); }
    });
  }

  $('addPerson').addEventListener('click', () => {
    if (cfg.people.length >= C.MAX_PEOPLE) return;
    cfg.people.push({ id: C.uid(), name: `Person ${cfg.people.length + 1}`, tz: 'Europe/London', windows: [{ from: 9 * 60, to: 22 * 60 }] });
    cfg.active = cfg.people.length - 1;
    save(); renderBlocks();
    const input = blocks.querySelector(`.pblock[data-k="${cfg.active}"] [data-f=name]`);
    if (input) { input.focus(); input.select(); input.scrollIntoView({ block: 'center' }); }
  });
  const setTheme = theme => { cfg.theme = theme; applyTheme(theme); store.set(cfg); };
  mq.addEventListener('change', () => applyTheme(cfg.theme));
  new MutationObserver(() => applyTheme(cfg.theme)).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  $('themeBtn').addEventListener('click', () => setTheme(body.classList.contains('is-dark') ? 'light' : 'dark'));
  $('theme').addEventListener('click', e => {
    const btn = e.target.closest('[data-v]'); if (btn) setTheme(btn.dataset.v);
  });
  $('theme').addEventListener('keydown', e => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const opts = ['auto', 'light', 'dark'], i = opts.indexOf(cfg.theme);
    setTheme(opts[(i + (e.key === 'ArrowRight' ? 1 : 2)) % 3]);
    $('theme').querySelector(`[data-v="${cfg.theme}"]`).focus();
  });
  $('h24').addEventListener('change', e => { cfg.h24 = e.target.checked; save(); renderBlocks(); });

  {
    const now = new Date();
    $('zones').innerHTML = zones.map(z => `<option value="${esc(z)}">${esc(C.city(z))}, ${esc(C.offsetLabel(z, now))}</option>`).join('');
  }

  store.get().then(saved => {
    cfg = C.normalize(saved);
    applyTheme(cfg.theme);
    render();
    if (!saved || !saved.me) store.set(cfg);
  });
  setInterval(() => { if (cursorT === null) render(); }, 20000);
}
