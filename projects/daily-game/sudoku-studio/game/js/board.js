/* SDK.Board — the DOM sudoku board and number pad (DESIGN §5).
 *
 *   const B = new SDK.Board(boardEl, padEl, { onCell(idx), onDigit(d, {longPress}), labelMode() })
 *   B.build(bw, bh)            // (re)creates n×n cells and the n pad buttons
 *   B.render(view)             // view = { grid, given[], notes[], sel, sameOn, wrong:Set, conflicts:Set, labels, notesMode,
 *                              //          counts[d] = how many of digit d are on the board }
 *   B.layout(availW, availH)   // sizes cells so the square board fits; returns the board side in px
 *   B.flash(idxs, cls, stepDelay, origin)  // one-shot animations (hinted, unitDone, ripple, pop)
 * Cells are plain divs (one delegated pointer handler); only what changed is touched on render. */
(function (SDK) {
  'use strict';

  class Board {
    constructor(boardEl, padEl, cb) {
      this.el = boardEl; this.pad = padEl; this.cb = cb || {};
      this.cells = []; this.padBtns = []; this.n = 0; this._last = [];
      this._bindBoard(); this._bindPad();
    }

    build(bw, bh) {
      this.bw = bw; this.bh = bh; const n = this.n = bw * bh;
      const el = this.el; el.innerHTML = ''; el.style.gridTemplateColumns = `repeat(${n}, var(--cell))`;
      el.setAttribute('aria-rowcount', n); el.setAttribute('aria-colcount', n);
      this.cells = [];
      const frag = document.createDocumentFragment();
      for (let i = 0; i < n * n; i++) {
        const r = (i / n) | 0, c = i % n, d = document.createElement('div');
        d.className = 'cell' + ((c + 1) % bw === 0 && c < n - 1 ? ' bR' : '') + ((r + 1) % bh === 0 && r < n - 1 ? ' bB' : '') +
          (c === n - 1 ? ' lastC' : '') + (r === n - 1 ? ' lastR' : '');
        d.dataset.i = i; d.setAttribute('role', 'gridcell');
        frag.appendChild(d); this.cells.push(d);
      }
      el.appendChild(frag);
      this._last = new Array(n * n).fill(null);
      // pad
      this.pad.innerHTML = ''; this.padBtns = [];
      for (let d = 1; d <= n; d++) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'pad-btn'; b.dataset.d = d;
        b.innerHTML = '<span class="lab"></span><span class="cnt"></span>';
        this.pad.appendChild(b); this.padBtns.push(b);
      }
    }

    /* Fit the board into availW × availH (CSS px). Returns the board side. */
    layout(availW, availH, zoom) {
      const n = this.n; if (!n) return 0;
      const border = 6, side = Math.max(120, Math.floor(Math.min(availW, availH)) - border);
      let cell = Math.floor(side / n);
      cell = Math.max(14, Math.min(cell, Math.round(Math.min(150, Math.max(72, 760 / n)))));   // big screens: use the room
      if (zoom) cell = Math.max(cell, Math.min(44, Math.round(cell * 1.8)));
      const root = document.documentElement.style;
      root.setProperty('--cell', cell + 'px');
      root.setProperty('--cellFont', Math.round(cell * (n > 9 ? 0.5 : 0.6)) + 'px');
      // a note slot is (cell − 4)/bw wide and (cell − 4)/bh high; two-digit labels need ~1.15 em of width
      const slotW = (cell - 4) / this.bw, slotH = (cell - 4) / this.bh;
      const nf = Math.floor(Math.min(slotH * 0.9, slotW / (n > 9 ? 1.15 : 0.7)));
      root.setProperty('--noteFont', Math.max(6, nf) + 'px');
      this.cellPx = cell;
      this.notesFull = nf >= 9;   // below that the notes become a small count badge
      return cell * n + border;
    }

    /* Pad shape: landscape → bw columns (mirrors a box); portrait → one row for n ≤ 9, else two rows. */
    layoutPad(landscape, maxW, maxH) {
      const n = this.n; if (!n) return;
      let cols, rows;
      if (landscape) { cols = this.bw; rows = Math.ceil(n / cols); if (rows > 5) { cols = Math.ceil(n / 4); rows = Math.ceil(n / cols); } }
      else { cols = n <= 9 ? n : Math.ceil(n / 2); rows = Math.ceil(n / cols); }
      const gap = 6;
      let w = Math.floor((maxW - gap * (cols - 1)) / cols), h = Math.floor((maxH - gap * (rows - 1)) / rows);
      w = Math.max(30, Math.min(w, landscape ? 84 : 72)); h = Math.max(38, Math.min(h, landscape ? 72 : 64));
      if (landscape) w = Math.min(w, Math.round(h * 1.25));
      this.pad.style.gridTemplateColumns = `repeat(${cols}, ${w}px)`;
      this.pad.style.gridAutoRows = h + 'px';
      this.pad.style.justifyContent = 'center';
      this.pad.style.fontSize = Math.round(Math.min(w, h) * (n > 9 ? 0.42 : 0.5)) + 'px';
      return { cols, rows, w, h };
    }

    render(v) {
      const n = this.n, bw = this.bw, bh = this.bh, sel = v.sel, G = SDK.Sudoku.geom(bw, bh);
      const selV = sel >= 0 ? v.grid[sel] : 0;
      const peerSet = sel >= 0 ? new Set(G.peers[sel]) : null;
      for (let i = 0; i < n * n; i++) {
        const val = v.grid[i], notes = val ? 0 : v.notes[i];
        let cls = 'cell' + this._base(i);
        if (v.given[i]) cls += ' given';
        if (i === sel) cls += ' sel';
        else if (v.sameOn && selV && val === selV) cls += ' same';
        else if (peerSet && peerSet.has(i)) cls += ' peer';
        if (v.conflicts.has(i)) cls += ' conflict';
        if (v.wrong.has(i)) cls += ' wrong';
        const key = cls + '|' + val + '|' + notes + '|' + (notes && v.sameOn && selV ? selV : 0) + '|' + v.labels + '|' + this.notesFull;
        if (this._last[i] === key) continue;
        this._last[i] = key;
        const d = this.cells[i];
        // keep one-shot animation classes that are still running
        const keep = ['hinted', 'unitDone', 'ripple', 'pop'].filter(k => d.classList.contains(k));
        d.className = cls + (keep.length ? ' ' + keep.join(' ') : '');
        const r = (i / n) | 0, c = i % n;
        if (val) {
          d.innerHTML = '<span class="v">' + SDK.Sudoku.digitLabel(val, v.labels) + '</span>';
          d.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}: ${val}${v.given[i] ? ' (given)' : ''}`);
        } else if (notes) {
          d.innerHTML = this._notesHtml(notes, v.sameOn ? selV : 0, v.labels);
          d.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}: empty, notes ${this._list(notes).join(' ')}`);
        } else {
          d.innerHTML = '';
          d.setAttribute('aria-label', `Row ${r + 1}, column ${c + 1}: empty`);
        }
      }
      // pad
      for (let d = 1; d <= n; d++) {
        const b = this.padBtns[d - 1], left = n - (v.counts[d] || 0);
        const lab = SDK.Sudoku.digitLabel(d, v.labels);
        const k = lab + '|' + left + '|' + (selV === d) + '|' + v.notesMode;
        if (b._k === k) continue; b._k = k;
        b.querySelector('.lab').textContent = lab;
        b.querySelector('.cnt').textContent = left > 0 ? left : '';
        b.classList.toggle('done', left <= 0);
        b.classList.toggle('cur', selV === d);
        b.setAttribute('aria-label', (v.notesMode ? 'Note ' : 'Place ') + lab + (left > 0 ? `, ${left} left` : ', all placed'));
      }
    }
    _base(i) {
      const n = this.n, r = (i / n) | 0, c = i % n;
      return ((c + 1) % this.bw === 0 && c < n - 1 ? ' bR' : '') + ((r + 1) % this.bh === 0 && r < n - 1 ? ' bB' : '') +
        (c === n - 1 ? ' lastC' : '') + (r === n - 1 ? ' lastR' : '');
    }
    _list(mask) { const out = []; for (let d = 1; d <= this.n; d++) if (mask & (1 << (d - 1))) out.push(d); return out; }
    _notesHtml(mask, hl, labels) {
      if (!this.notesFull) {   // too small for a mini grid: a pencil badge with the number of notes (the same digit's note highlights it)
        const c = SDK.Sudoku.popcount(mask);
        return '<div class="notes badge' + (hl && (mask & (1 << (hl - 1))) ? ' hl' : '') + '"><span>' + c + '</span></div>';
      }
      let h = `<div class="notes" style="grid-template-columns:repeat(${this.bw},1fr);grid-template-rows:repeat(${this.bh},1fr)">`;
      for (let d = 1; d <= this.n; d++) {
        const on = mask & (1 << (d - 1));
        h += '<span' + (on && hl === d ? ' class="hl"' : '') + '>' + (on ? SDK.Sudoku.digitLabel(d, labels) : '') + '</span>';
      }
      return h + '</div>';
    }

    /* One-shot animation on cells. order: optional origin index → delay by distance. */
    flash(idxs, cls, step, origin) {
      const n = this.n;
      for (const i of idxs) {
        const d = this.cells[i]; if (!d) continue;
        let dl = 0;
        if (origin != null && origin >= 0) { const r = (i / n) | 0, c = i % n, r0 = (origin / n) | 0, c0 = origin % n; dl = Math.hypot(r - r0, c - c0) * (step || 0.03); }
        else if (step) dl = idxs.indexOf(i) * step;
        d.style.setProperty('--dl', dl.toFixed(3) + 's');
        d.classList.remove(cls); void d.offsetWidth; d.classList.add(cls);
        clearTimeout(d['_t' + cls]);
        d['_t' + cls] = setTimeout(() => d.classList.remove(cls), (dl + 1.7) * 1000);
      }
    }

    _bindBoard() {
      const pick = e => { const t = e.target.closest && e.target.closest('.cell'); return t ? +t.dataset.i : -1; };
      this.el.addEventListener('pointerdown', e => {
        if (e.button > 0) return;
        const i = pick(e); if (i < 0) return;
        e.preventDefault();
        this._drag = true;
        if (this.cb.onCell) this.cb.onCell(i, { pointer: true });
      });
      // dragging a finger across the board moves the selection (nice on phones)
      this.el.addEventListener('pointermove', e => {
        if (!this._drag || e.pointerType === 'mouse' && !(e.buttons & 1)) return;
        const t = document.elementFromPoint(e.clientX, e.clientY), c = t && t.closest && t.closest('.cell');
        if (c && this.el.contains(c) && this.cb.onCell) this.cb.onCell(+c.dataset.i, { pointer: true, drag: true });
      });
      const end = () => { this._drag = false; };
      window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
    }
    _bindPad() {
      // digits act on pointerup (a tap), long press (≥ 450 ms) = note; pointer capture keeps the press on its button
      const LONG = 450;
      this.pad.addEventListener('pointerdown', e => {
        const b = e.target.closest('.pad-btn'); if (!b || e.button > 0) return;
        e.preventDefault();
        try { b.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
        b.classList.add('press');
        const d = +b.dataset.d;
        this._press = { b, d, id: e.pointerId, long: false };
        clearTimeout(this._lt);
        this._lt = setTimeout(() => {
          if (this._press && this._press.b === b) { this._press.long = true; b.classList.remove('press'); if (this.cb.onDigit) this.cb.onDigit(d, { longPress: true }); }
        }, LONG);
      });
      const up = e => {
        const p = this._press; if (!p || p.id !== e.pointerId) return;
        clearTimeout(this._lt); p.b.classList.remove('press'); this._press = null;
        if (e.type === 'pointercancel' || p.long) return;
        const r = p.b.getBoundingClientRect();
        if (e.clientX < r.left - 12 || e.clientX > r.right + 12 || e.clientY < r.top - 12 || e.clientY > r.bottom + 12) return;
        this._lastTap = performance.now();
        if (this.cb.onDigit) this.cb.onDigit(p.d, { longPress: false });
      };
      this.pad.addEventListener('pointerup', up);
      this.pad.addEventListener('pointercancel', up);
      // keyboard activation of a focused pad button (Enter / Space) and assistive tech clicks
      this.pad.addEventListener('click', e => {
        const b = e.target.closest('.pad-btn'); if (!b) return;
        if (this._lastTap && performance.now() - this._lastTap < 600) return;   // ghost click after a tap
        if (e.detail === 0 && this.cb.onDigit) this.cb.onDigit(+b.dataset.d, { longPress: false });
      });
      this.pad.addEventListener('contextmenu', e => e.preventDefault());
    }
  }
  SDK.Board = Board;
})(window.SDK = window.SDK || {});
