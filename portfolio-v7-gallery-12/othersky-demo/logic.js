// Shared time-zone logic for the popup and the background worker.
// Plain script (no modules) so it works with importScripts() and <script src>.
(function (g) {
  const cache = {};
  function fmt(tz, opts) {
    const k = tz + JSON.stringify(opts);
    return cache[k] || (cache[k] = new Intl.DateTimeFormat('en-US', { timeZone: tz, ...opts }));
  }

  function validZone(tz) {
    try { fmt(tz, { hour: 'numeric' }); return true; } catch (e) { return false; }
  }

  // Minutes since local midnight in a zone, at an absolute time.
  function minutesOf(tz, d) {
    let h = 0, m = 0;
    for (const p of fmt(tz, { hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(d)) {
      if (p.type === 'hour') h = +p.value % 24;
      if (p.type === 'minute') m = +p.value;
    }
    return h * 60 + m;
  }

  // Window [from, to) in minutes. to < from crosses midnight. from === to means all day.
  function inWin(min, from, to) {
    if (from === to) return true;
    return from < to ? (min >= from && min < to) : (min >= from || min < to);
  }

  function offsetLabel(tz, d) {
    const p = fmt(tz, { timeZoneName: 'shortOffset' }).formatToParts(d).find(x => x.type === 'timeZoneName');
    return p ? p.value : '';
  }
  function weekday(tz, d) { return fmt(tz, { weekday: 'short' }).format(d); }
  function city(tz) { return tz.split('/').pop().replace(/_/g, ' '); }

  function clock(tz, d, h24) {
    return fmt(tz, { hour: 'numeric', minute: '2-digit', hourCycle: h24 ? 'h23' : 'h12' }).format(d);
  }
  // Format minutes-of-day, e.g. 540 -> "9 AM" / "09:00"
  function hm(min, h24) {
    min = ((min % 1440) + 1440) % 1440;
    const h = Math.floor(min / 60), m = min % 60;
    if (h24) return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
    const h12 = h % 12 || 12, ap = h < 12 ? 'AM' : 'PM';
    return m ? `${h12}:${String(m).padStart(2, '0')} ${ap}` : `${h12} ${ap}`;
  }
  function duration(ms) {
    const total = Math.round(ms / 60000);
    const h = Math.floor(total / 60), m = total % 60;
    if (!h) return `${m} min`;
    return m ? `${h} h ${m} min` : `${h} h`;
  }

  // Wall-clock difference b - a in minutes (positive: b is ahead).
  function offsetDiff(tzA, tzB, d) {
    const wall = tz => {
      const o = {};
      for (const p of fmt(tz, { year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(d)) o[p.type] = +p.value;
      return Date.UTC(o.year, o.month - 1, o.day, o.hour % 24, o.minute);
    };
    return Math.round((wall(tzB) - wall(tzA)) / 60000);
  }

  function localZone() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; }
  }

  const uid = () => Math.random().toString(36).slice(2, 9);
  const DEFAULTS = {
    me: { name: 'Me', tz: localZone(), windows: [{ from: 9 * 60, to: 23 * 60 }] },
    people: [
      { name: 'Mina', tz: 'Asia/Seoul', windows: [{ from: 8 * 60, to: 12 * 60 }, { from: 13 * 60, to: 22 * 60 }] },
      { name: 'Léa', tz: 'Europe/Paris', windows: [{ from: 9 * 60, to: 23 * 60 }] }
    ],
    active: 0,
    h24: false
  };
  const MAX_PEOPLE = 6, MAX_WINDOWS = 4;

  function normalize(c) {
    c = c && typeof c === 'object' ? c : {};
    // Migrate the first version's { a, b } shape
    if (!c.me && (c.a || c.b)) c = { me: c.a, people: c.b ? [c.b] : [], h24: c.h24 };
    const num = (v, f) => (Number.isFinite(+v) && +v >= 0 && +v < 1440 ? Math.round(+v) : f);
    const win = (w, d) => ({ from: num(w && w.from, d.from), to: num(w && w.to, d.to) });
    const person = (p, d) => {
      p = p && typeof p === 'object' ? p : {};
      let windows = Array.isArray(p.windows) && p.windows.length ? p.windows
        : (p.from !== undefined ? [{ from: p.from, to: p.to }] : d.windows);
      windows = windows.slice(0, MAX_WINDOWS).map((w, i) => win(w, d.windows[i] || d.windows[0]));
      return {
        id: typeof p.id === 'string' ? p.id : uid(),
        name: (typeof p.name === 'string' && p.name.trim()) ? p.name.trim().slice(0, 24) : d.name,
        tz: (typeof p.tz === 'string' && validZone(p.tz)) ? p.tz : d.tz,
        windows
      };
    };
    const src = Array.isArray(c.people) && c.people.length ? c.people.slice(0, MAX_PEOPLE) : DEFAULTS.people;
    const people = src.map((p, i) => person(p, DEFAULTS.people[i] || DEFAULTS.people[0]));
    const active = Math.min(people.length - 1, Math.max(0, Math.round(+c.active) || 0));
    const theme = ['auto', 'light', 'dark'].includes(c.theme) ? c.theme : 'auto';
    return { me: person(c.me, DEFAULTS.me), people, active, h24: !!c.h24, theme };
  }

  // The two-person view the overlap functions work on.
  function pair(c, i) {
    return { a: c.me, b: c.people[i === undefined ? c.active : i], h24: c.h24 };
  }

  function okFor(p, t) { const m = minutesOf(p.tz, t); return p.windows.some(w => inWin(m, w.from, w.to)); }
  function okAt(c, t) { return okFor(c.a, t) && okFor(c.b, t); }

  const STEP = 5 * 60000;
  // Current verdict plus the moment it next flips (within 48 h), or null if never.
  function status(c, now) {
    now = new Date(now);
    const a = okFor(c.a, now), b = okFor(c.b, now), ok = a && b;
    const limit = now.getTime() + 48 * 3600000;
    let t = Math.ceil((now.getTime() + 1) / STEP) * STEP, change = null;
    for (; t <= limit; t += STEP) {
      if (okAt(c, new Date(t)) !== ok) { change = t; break; }
    }
    return { ok, a, b, change, bMin: minutesOf(c.b.tz, now), aMin: minutesOf(c.a.tz, now) };
  }

  // Your local day (from your midnight) in 15-minute slots.
  function day(c, now) {
    now = new Date(now);
    const start = now.getTime() - minutesOf(c.a.tz, now) * 60000 - now.getSeconds() * 1000 - now.getMilliseconds();
    const SLOT = 15 * 60000, slots = [];
    for (let i = 0; i < 96; i++) {
      const t = new Date(start + i * SLOT);
      const a = okFor(c.a, t), b = okFor(c.b, t);
      slots.push({ t: t.getTime(), a, b, both: a && b, bMin: minutesOf(c.b.tz, t) });
    }
    return { start, slot: SLOT, slots, nowFrac: (now.getTime() - start) / 864e5 };
  }

  // Contiguous runs of slots where key is true: [{i0, i1}] (i1 exclusive).
  function runs(slots, key, wrap) {
    const out = [];
    let s = -1;
    slots.forEach((x, i) => {
      if (x[key] && s < 0) s = i;
      if (!x[key] && s >= 0) { out.push({ i0: s, i1: i }); s = -1; }
    });
    if (s >= 0) out.push({ i0: s, i1: slots.length });
    if (wrap && out.length > 1 && out[0].i0 === 0 && out[out.length - 1].i1 === slots.length) {
      const first = out.shift();
      out[out.length - 1].i1 = slots.length + first.i1;
    }
    return out;
  }

  function verdict(c, s) {
    const B = c.b.name;
    if (s.ok) return { tone: 'ok', title: `Good time to call ${B}` };
    if (s.change === null) return { tone: 'none', title: 'Your hours never overlap' };
    if (!s.b) {
      const h = s.bMin / 60;
      return { tone: 'wait', title: (h >= 0 && h < 6) ? `${B} is probably asleep` : `It's outside ${B}'s hours` };
    }
    return { tone: 'wait', title: "It's outside your hours" };
  }

  g.CW = { pair, MAX_PEOPLE, MAX_WINDOWS, uid, okFor, offsetDiff, validZone, minutesOf, inWin, offsetLabel, weekday, city, clock, hm, duration,
    DEFAULTS, normalize, okAt, status, day, runs, verdict, localZone };
})(typeof self !== 'undefined' ? self : globalThis);
