/* Sumbisori — runtime that renders the exported Figma Sites scene data as HTML.
   Each page lives in data/<page>.json. Routing uses the URL hash (#sea, #waves …). */
(() => {
  'use strict';
  const DESIGN_W = 1440, DESIGN_H = 900;
  const stage = document.getElementById('stage');
  const cache = {};
  let current = null;      // { key, frameEl, topKids, cleanups }
  let navToken = 0;

  // Page data ships as data/<page>.js so the site also works when index.html is opened from disk
  const load = key => (cache[key] ||= new Promise((resolve, reject) => {
    const store = window.__SUMBISORI_PAGES || {};
    if (store[key]) return resolve(store[key]);
    const tag = document.createElement('script');
    tag.src = `data/${key}.js`;
    tag.onload = () => {
      const page = (window.__SUMBISORI_PAGES || {})[key];
      page ? resolve(page) : reject(new Error(`Page ${key} is empty`));
    };
    tag.onerror = () => { delete cache[key]; reject(new Error(`Could not load page ${key}`)); };
    document.head.appendChild(tag);
  }));

  const ease = e => `cubic-bezier(${(e || [0.25, 0.1, 0.25, 1]).join(',')})`;
  const pageWidth = () => Math.max(DESIGN_W, document.documentElement.clientWidth);
  const pageHeight = () => Math.max(DESIGN_H, window.innerHeight);

  /* ---------- geometry ---------- */
  function place(el, node, pw, ph, dw, dh) {
    let [a, b, c, d, tx, ty] = node.m;
    let w = node.w, h = node.h;
    const [ch, cv] = node.c || ['L', 'T'];
    if (pw !== dw) {
      if (ch === 'R') tx += pw - dw;
      else if (ch === 'C') tx += (pw - dw) / 2;
      else if (ch === 'LR') w += pw - dw;
      else if (ch === 'S') { const k = pw / dw; tx *= k; w *= k; }
    }
    if (ph !== dh) {
      if (cv === 'B') ty += ph - dh;
      else if (cv === 'C') ty += (ph - dh) / 2;
      else if (cv === 'TB') h += ph - dh;
      else if (cv === 'S') { const k = ph / dh; ty *= k; h *= k; }
    }
    el.style.width = w + 'px';
    el.style.height = h + 'px';
    el.style.transform = `matrix(${a},${b},${c},${d},${tx},${ty})`;
    const prev = el._size;
    el._size = [w, h];
    if (prev ? (prev[0] !== w || prev[1] !== h) : (w !== node.w || h !== node.h)) layoutKids(el);
  }

  // re-apply constraints to the children of a container whose size changed
  function layoutKids(el) {
    if (!el._size) return;
    const [aw, ah] = el._size;
    let kids, dw, dh;
    if (el._inst) {
      const v = el._inst.variant(el._inst.cur);
      kids = el._inst.kids; dw = v.w; dh = v.h;
    } else {
      const host = el.querySelector(':scope > .hv') || el;
      kids = [...host.children].filter(c => c._node);
      dw = el._node.w; dh = el._node.h;
    }
    for (const k of kids) place(k, k._node, aw, ah, dw, dh);
  }

  /* ---------- element construction ---------- */
  function build(node, ctx) {
    const el = document.createElement('div');
    el.className = 'n';
    el.dataset.name = node.n;
    el._node = node;
    place(el, node, node.w, node.h, node.w, node.h);
    let host = el;
    if (node.hov) {
      host = document.createElement('div');
      host.className = 'hv';
      el.appendChild(host);
    }
    fillContent(el, host, node, ctx);
    if (node.t !== 'I') decorate(el, node, ctx);   // instances decorate their root per variant
    return el;
  }

  function fillContent(el, host, node, ctx) {
    if (node.st && node.t !== 'I') el.style.cssText += node.st;
    switch (node.t) {
      case 'B':
        for (const k of node.kids || []) host.appendChild(build(k, ctx));
        break;
      case 'A': {
        const img = assetImg(node, el._ovr);
        host.appendChild(img);
        break;
      }
      case 'T': {
        const t = document.createElement('div');
        t.className = 'txt';
        t.style.cssText = node.ts;
        t.innerHTML = node.html;
        host.appendChild(t);
        break;
      }
      case 'C': {
        const box = document.createElement('div');
        box.className = 'code';
        box.style.width = node.w + 'px';
        box.style.height = node.h + 'px';
        host.appendChild(box);
        if (window.mountCode) ctx.cleanups.push(window.mountCode(box, node.code.name, node.code.props));
        break;
      }
      case 'I':
        new Instance(el, node, ctx);
        break;
    }
  }

  function assetImg(node, src) {
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    img.decoding = 'async';
    img.src = 'assets/' + (src || node.src);
    const [x, y, w, h] = node.ab || [0, 0, node.w, node.h];
    Object.assign(img.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    return img;
  }

  // interactivity flags: pointer events, cursor, a11y
  function decorate(el, node, ctx, rootIx) {
    const ix = rootIx || node.ix || [];
    const clickable = ix.some(i => i.ev === 'click' || i.ev === 'press');
    const hit = ix.length || node.hov || node.cur || node.t === 'C';
    el.classList.toggle('hit', !!hit);
    el.style.cursor = node.cur
      ? `url(assets/${node.cur[0]}) ${node.cur[1]} ${node.cur[2]}, ${clickable ? 'pointer' : 'auto'}`
      : (clickable ? 'pointer' : '');
    const nav = ix.find(i => i.nav);
    if (nav) {
      el.setAttribute('role', 'link');
      el.tabIndex = 0;
      el.setAttribute('aria-label', node.n);
    } else if (clickable) {
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      el.setAttribute('aria-label', node.n);
    } else {
      el.removeAttribute('role');
      el.removeAttribute('tabindex');
      el.removeAttribute('aria-label');
    }
    if (node.hov) {
      const hv = el.querySelector(':scope > .hv');
      if (hv) {
        hv.style.setProperty('--hs', node.hov.s);
        hv.style.setProperty('--ho', node.hov.o);
        hv.style.transition = `transform ${node.hov.d}s ${ease(node.hov.e)}, opacity ${node.hov.d}s ${ease(node.hov.e)}`;
      }
    }
    el._ix = ix;
    el._ctx = ctx;
    if (!el._wired) wire(el);
  }

  function wire(el) {
    el._wired = true;
    el.addEventListener('click', e => {
      for (const i of el._ix || []) {
        if (i.ev !== 'click') continue;
        e.stopPropagation();
        if (i.nav) navigate(i.nav);
        else if (i.swap && el._ctx.inst) el._ctx.inst.swap(i.swap, i);
      }
    });
    el.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || e.key === ' ') && (el._ix || []).some(i => i.ev === 'click')) {
        e.preventDefault();
        el.click();
      }
    });
    el.addEventListener('mouseenter', () => {
      for (const i of el._ix || []) {
        if (i.ev === 'hover' && i.swap && el._ctx.inst) el._ctx.inst.swap(i.swap, i, { hoverFrom: el });
      }
    });
    el.addEventListener('mousedown', () => {
      for (const i of el._ix || []) {
        if (i.ev === 'press' && i.swap && el._ctx.inst) {
          const inst = el._ctx.inst, back = inst.cur;
          inst.swap(i.swap, i);
          document.addEventListener('mouseup', () => inst.cur === i.swap && inst.swap(back, i), { once: true });
        }
      }
    });
  }

  /* ---------- component instances with smart-animate state swaps ---------- */
  class Instance {
    constructor(el, node, ctx) {
      this.el = el;
      el._inst = this;
      this.node = node;
      this.set = ctx.page.sets[node.inst.set];
      this.ctx = { ...ctx, inst: this };
      this.cur = node.inst.v;
      this.ovr = node.inst.ovr || {};
      this.bg = document.createElement('div');
      this.bg.className = 'vbg';
      el.appendChild(this.bg);
      this.layer = el;
      this.kids = [];
      this.revert = null;
      this.applyVariant(this.cur, false);
    }

    variant(id) { return this.set.v[id]; }

    applyRoot(v) {
      const st = v.st || '';
      this.el.style.overflow = /overflow:hidden/.test(st) ? 'hidden' : 'visible';
      this.bg.style.cssText = st.replace(/overflow:hidden;?/, '');
      const rootNode = { ...this.node, ix: undefined, cur: this.node.cur || v.cur, hov: this.node.hov };
      decorate(this.el, rootNode, this.ctx.parentCtx || this.ctx.outer || this.ctx, v.ix && v.ix.length ? v.ix : []);
      // root interactions swap *this* instance
      this.el._ctx = this.ctx;
    }

    dims() {
      const v = this.variant(this.cur);
      const [aw, ah] = this.el._size || [v.w, v.h];
      return [aw, ah, v.w, v.h];
    }

    makeKid(k) {
      const e = build(k, this.ctx);
      const [aw, ah, dw, dh] = this.dims();
      if (aw !== dw || ah !== dh) place(e, k, aw, ah, dw, dh);
      if (this.ovr[k.id] && k.t === 'A') {
        e.querySelector('img').src = 'assets/' + this.ovr[k.id];
      }
      return e;
    }

    applyVariant(id, animate) {
      const v = this.variant(id);
      this.applyRoot(v);
      for (const k of v.kids || []) {
        const e = this.makeKid(k);
        this.el.appendChild(e);
        this.kids.push(e);
      }
    }

    swap(targetId, ix, opts = {}) {
      if (targetId === this.cur || !this.set.v[targetId]) return;
      const from = this.cur;
      this.cur = targetId;
      const v = this.variant(targetId);
      const dur = ix.dur || 0;
      const tr = dur ? `${dur}s ${ease(ix.ease)}` : '0s';
      this.applyRoot(v);

      // match previous layers by name + type (Figma smart animate)
      const pool = new Map();
      for (const e of this.kids) {
        const key = e._node.n + '|' + e._node.t;
        if (!pool.has(key)) pool.set(key, []);
        pool.get(key).push(e);
      }
      const next = [];
      for (const k of v.kids || []) {
        const key = k.n + '|' + k.t;
        const prev = pool.get(key)?.shift();
        if (prev && (k.t === 'A' || k.t === 'T' || (k.t === 'B' && !(k.kids && k.kids.length) && !(prev._node.kids && prev._node.kids.length)))) {
          this.morph(prev, k, tr);
          next.push(prev);
        } else {
          const e = this.makeKid(k);
          e.style.opacity = 0;
          e.style.transition = `opacity ${tr}`;
          next.push(e);
          e._entering = true;
        }
      }
      const leaving = [];
      for (const list of pool.values()) leaving.push(...list);
      // order: new layer order, leaving layers stay underneath while fading
      for (const e of leaving) {
        e.style.transition = `opacity ${tr}`;
        e.classList.remove('hit');
        e.style.pointerEvents = 'none';
      }
      for (const e of next) this.el.appendChild(e);
      void this.el.offsetWidth;
      for (const e of next) if (e._entering) { e.style.opacity = e._node.st && /opacity:([\d.]+)/.exec(e._node.st) ? /opacity:([\d.]+)/.exec(e._node.st)[1] : ''; delete e._entering; }
      for (const e of leaving) e.style.opacity = 0;
      setTimeout(() => leaving.forEach(e => e.remove()), dur * 1000 + 50);
      this.kids = next;

      // hover-triggered swaps revert when the pointer leaves the matching layer
      if (this.revert) { this.revert.target.removeEventListener('mouseleave', this.revert.fn); this.revert = null; }
      if (opts.hoverFrom) {
        const name = opts.hoverFrom === this.el ? null : opts.hoverFrom._node.n;
        const target = (name && next.find(e => e._node.n === name)) || this.el;
        const fn = () => {
          target.removeEventListener('mouseleave', fn);
          if (this.revert && this.revert.fn === fn) this.revert = null;
          if (this.cur === targetId) this.swap(from, ix);
        };
        this.revert = { target, fn };
        target.addEventListener('mouseleave', fn);
      }
    }

    morph(el, k, tr) {
      const old = el._node;
      el._node = k;
      el.dataset.name = k.n;
      el.style.transition = `transform ${tr}, width ${tr}, height ${tr}, opacity ${tr}`;
      el._size = null;
      const [aw, ah, dw, dh] = this.dims();
      place(el, k, aw, ah, dw, dh);
      const opm = k.st && /opacity:([\d.]+)/.exec(k.st);
      el.style.opacity = opm ? opm[1] : '';
      const host = el.querySelector(':scope > .hv') || el;
      if (k.t === 'A') {
        const src = this.ovr[k.id] || k.src;
        const img = host.querySelector(':scope > img:last-of-type');
        const [x, y, w, h] = k.ab || [0, 0, k.w, k.h];
        if (img && img.getAttribute('src') === 'assets/' + src) {
          img.style.transition = `left ${tr}, top ${tr}, width ${tr}, height ${tr}`;
          Object.assign(img.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
        } else {
          const nimg = assetImg(k, src);
          nimg.style.opacity = 0;
          nimg.style.transition = `opacity ${tr}`;
          host.appendChild(nimg);
          if (img) {
            img.style.transition = `opacity ${tr}, left ${tr}, top ${tr}, width ${tr}, height ${tr}`;
            void img.offsetWidth;
            Object.assign(img.style, { opacity: 0, left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
            setTimeout(() => img.remove(), parseFloat(tr) * 1000 + 50);
          }
          void nimg.offsetWidth;
          nimg.style.opacity = 1;
        }
      } else if (k.t === 'T') {
        const t = host.querySelector(':scope > .txt');
        if (t && (t.innerHTML !== k.html || t.style.cssText !== k.ts)) { t.style.cssText = k.ts; t.innerHTML = k.html; }
      } else if (k.t === 'B') {
        if (k.st !== old.st) {
          const keep = el.style.cssText.match(/(width|height|transform|transition|opacity):[^;]+;/g) || [];
          el.style.cssText = keep.join('') + (k.st || '');
          el.style.opacity = opm ? opm[1] : '';
        }
      }
      decorate(el, k, this.ctx);
    }
  }

  /* ---------- pages ---------- */
  function layoutTop() {
    if (!current) return;
    const pw = pageWidth(), ph = pageHeight();
    stage.style.width = pw + 'px';
    stage.style.height = ph + 'px';
    current.frameEl.style.width = pw + 'px';
    current.frameEl.style.height = ph + 'px';
    for (const e of current.topKids) place(e, e._node, pw, ph, DESIGN_W, DESIGN_H);
  }

  async function render(key) {
    const token = ++navToken;
    let page;
    try { page = await load(key); } catch (err) { console.error(err); if (key !== 'home') return render('home'); return; }
    if (token !== navToken) return;
    const ctx = { page, cleanups: [], inst: null };
    const f = page.frame;
    const frameEl = document.createElement('div');
    frameEl.className = 'n frame';
    frameEl._node = f;
    frameEl.style.cssText = f.st || '';
    decorate(frameEl, f, ctx);
    frameEl.classList.add('hit');
    const topKids = [];
    for (const k of f.kids || []) {
      const e = build(k, ctx);
      frameEl.appendChild(e);
      topKids.push(e);
    }
    document.body.style.background = page.bg ? page.bg.replace(/^background:/, '').replace(/;$/, '') + ', #fff' : '#fff';
    const prev = current;
    current = { key, frameEl, topKids, cleanups: ctx.cleanups };
    frameEl.style.opacity = 0;
    stage.appendChild(frameEl);
    layoutTop();
    void frameEl.offsetWidth;
    frameEl.style.transition = 'opacity .35s ease';
    frameEl.style.opacity = 1;
    document.title = key === 'home' ? 'Sumbisori' : `Sumbisori — ${key}`;
    if (prev) {
      prev.frameEl.style.pointerEvents = 'none';
      setTimeout(() => { prev.cleanups.forEach(fn => { try { fn(); } catch (e) {} }); prev.frameEl.remove(); }, 380);
    }
    window.scrollTo(0, 0);
    warm(page);
  }

  // preload every variant's images so state swaps don't flash
  function warm(page) {
    const srcs = new Set();
    const walk = n => { if (n.src) srcs.add(n.src); (n.kids || []).forEach(walk); };
    Object.values(page.sets || {}).forEach(s => Object.values(s.v).forEach(walk));
    const go = () => srcs.forEach(s => { const i = new Image(); i.src = 'assets/' + s; });
    (window.requestIdleCallback || setTimeout)(go);
  }

  const PAGES = ['home', 'waves', 'sea', 'dive', 'bubble', 'house', 'tangerines', 'hills', 'land'];
  const routeKey = () => { const h = location.hash.slice(1); return PAGES.includes(h) ? h : 'home'; };

  function navigate(key) {
    const h = key === 'home' ? '' : key;
    if (location.hash.slice(1) === h) return;
    if (h) { location.hash = h; return; }
    try { history.pushState(null, '', location.pathname + location.search); render('home'); }
    catch (e) { location.hash = ''; }
  }

  window.addEventListener('hashchange', () => render(routeKey()));
  window.addEventListener('popstate', () => render(routeKey()));
  window.addEventListener('resize', layoutTop);
  render(routeKey());
  // fetch the other pages' layouts in the background
  setTimeout(() => PAGES.forEach(k => load(k).catch(() => {})), 1500);
})();
