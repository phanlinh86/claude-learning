/* LP.UI (Tibu's Lotus Pond Puzzle) — DOM screens: title, parent settings, HUD, Tibu's speech bubble, pause, Talk time,
 * celebration. Talk-time pictures are drawn with LP.PuzzleArt.drawIcon (Renderer.preview) into small canvases. */
(function (LP) {
  'use strict';
  const $ = id => document.getElementById(id);
  const T = (lang, key, p) => (LP.I18N ? LP.I18N.t(lang, key, p) : key);
  const NAME = (lang, kind, v) => (LP.I18N ? LP.I18N.name(lang, kind, v) : String(v));
  const SCREENS = ['scrTitle', 'scrSettings', 'scrPause', 'scrTalk', 'scrDone', 'loading'];

  const UI = {
    lang: 'en',
    show(id, on = true) { $(id).classList.toggle('hidden', !on); },
    only(...ids) { SCREENS.forEach(s => this.show(s, ids.includes(s))); },

    applyLang(lang) {
      this.lang = lang;
      document.documentElement.lang = lang;
      document.querySelectorAll('[data-i18n]').forEach(el => {
        const k = el.getAttribute('data-i18n'), v = T(lang, k);
        if (v && v !== k) el.textContent = v;
      });
      document.querySelectorAll('[data-lang]').forEach(b => b.classList.toggle('on', b.dataset.lang === lang));
      const title = T(lang, 'ui.title');
      const parts = [T(lang, 'ui.logo1'), T(lang, 'ui.logo2')];
      $('logo1').textContent = parts[0]; $('logo2').textContent = parts[1];
      const sub = T(lang, 'ui.subtitle'); $('tagline').textContent = sub === 'ui.subtitle' ? '' : sub;
      document.title = title === 'ui.title' ? "Tibu's Lotus Pond Puzzle" : title;
      $('inpName').placeholder = T(lang, 'ui.namePlaceholder');
      $('btnPlay').setAttribute('aria-label', T(lang, 'ui.play'));
      // screen-reader labels follow the language too (QA functional P3-1)
      const aria = { game: 'ui.title', btnPause: 'ui.pause', btnParents: 'ui.parentsAria', btnVolDown: 'ui.quieter', btnVolUp: 'ui.louder', btnMic: 'ui.mic', volRow: 'ui.volume' };
      for (const id in aria) { const el = $(id), v = T(lang, aria[id]); if (el && v && v !== aria[id]) el.setAttribute('aria-label', v); }
      const lg = document.querySelector('.lang-switch'), lv = T(lang, 'ui.language'); if (lg && lv !== 'ui.language') lg.setAttribute('aria-label', lv);
    },
    setTitleInfo(stars, age, lang) {
      $('titleStars').textContent = stars;
      const a = T(lang, 'ui.age');
      $('titleAge').textContent = `· ${a === 'ui.age' ? 'Age' : a} ${age >= 7 ? '7+' : age}`;
    },
    bindSettings(s, onChange, getAge) {   // getAge: the age actually played (a session-only ?age= flag may differ from s.age)
      const chips = document.querySelectorAll('#ageChips .chip');
      const refresh = () => {
        const age = getAge ? getAge() : s.age;
        chips.forEach(c => c.classList.toggle('on', +c.dataset.age === Math.min(7, age)));
        $('optSfx').checked = s.sfx; $('optMusic').checked = s.music; $('optVoice').checked = s.voice; $('optMic').checked = s.mic;
        if (document.activeElement !== $('inpName')) $('inpName').value = s.name || '';
      };
      chips.forEach(c => c.addEventListener('click', () => { s.age = +c.dataset.age; onChange('age'); refresh(); }));
      [['optSfx', 'sfx'], ['optMusic', 'music'], ['optVoice', 'voice'], ['optMic', 'mic']].forEach(([id, k]) =>
        $(id).addEventListener('change', () => { s[k] = $(id).checked; onChange(k); }));
      $('inpName').addEventListener('input', () => { s.name = $('inpName').value.replace(/[<>{}]/g, '').slice(0, 16); onChange('name'); });
      $('inpName').addEventListener('keydown', e => { if (e.key === 'Enter') $('inpName').blur(); });
      this.refreshSettings = refresh;
      refresh();
    },
    setVoiceInfo(text) { $('voiceInfo').textContent = text || ''; },

    /* ---------- HUD ---------- */
    setStars(n, bump) {
      $('hudStars').textContent = n;
      if (bump) { const el = $('hudStars').parentElement; el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); }
    },
    setDots(total, done) {
      const box = $('hudDots');
      if (box.childElementCount !== total) { box.innerHTML = ''; for (let i = 0; i < total; i++) box.appendChild(document.createElement('i')); }
      [...box.children].forEach((d, i) => { d.className = i < done ? 'done' : i === done ? 'now' : ''; });
    },
    hudStarPoint() { // centre of the HUD star icon, in CSS px
      const r = $('hudStars').parentElement.querySelector('img').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },

    /* ---------- bubble ---------- */
    say(text) {
      const b = $('bubble'), t = $('bubbleText');
      b.classList.remove('fade');
      if (!text) { b.classList.add('hidden'); return; }
      t.textContent = text;
      b.classList.remove('hidden', 'say'); void b.offsetWidth; b.classList.add('say');
      this._fitBubble();
    },
    // the alive phase / a piece carried past the bubble: the bubble steps back
    fadeBubble(on) { $('bubble').classList.toggle('fade', !!on); },
    placeBubble(rect) { // CSS px rect
      const b = $('bubble');
      b.style.left = rect.x + 'px'; b.style.top = rect.y + 'px';
      b.style.width = rect.w + 'px';
      // the landscape column bubble (above Tibu) hugs its text: min 55 % of its box, never taller than the box
      b.style.minHeight = (rect.col ? rect.h * 0.55 : rect.h) + 'px';
      b.style.maxHeight = rect.col ? rect.h + 'px' : '';
      b.classList.toggle('col', !!rect.col);
      this._bubbleRect = rect;
      this._fitBubble();
    },
    _fitBubble() {
      const r = this._bubbleRect; if (!r) return;
      const t = $('bubbleText');
      let fs = Math.max(15, Math.min(34, r.h * 0.3, r.col ? r.w * 0.125 : 99));
      t.style.fontSize = fs + 'px';
      const b = $('bubble'), lim = r.col ? r.h : r.h * 1.35;   // the column bubble must not grow down onto Tibu
      for (let i = 0; i < 10 && b.scrollHeight > lim && fs > 15; i++) { fs = Math.max(15, fs * 0.92); t.style.fontSize = fs + 'px'; }   // never below 15 css px (QA P2-5)
      for (let i = 0; i < 4 && b.scrollHeight > lim && fs > 12; i++) { fs = Math.max(12, fs * 0.92); t.style.fontSize = fs + 'px'; }   // last resort only: an over-long line must not spill out
    },

    /* ---------- Talk time ---------- */
    openTalk(talk, lang, onChoice, mic, age) {
      this._age = age || 4;
      $('talkTitle').textContent = T(lang, 'talk.intro').split(/[!.?]/)[0] + '!';
      $('talkQ').textContent = T(lang, talk.promptKey, talk.params || {});
      this.only('scrTalk');
      const sh = talk.show || {}, empty = !talk.show;
      $('talkShow').classList.toggle('hidden', empty);
      document.querySelector('.talk-panel').classList.toggle('noshow', empty);   // no picture to show: the question says it all
      if (!empty) requestAnimationFrame(() => LP.Renderer.preview($('talkShow'), sh));
      const box = $('talkChoices'); box.innerHTML = '';
      talk.choices.forEach(c => {
        const b = document.createElement('button');
        b.dataset.id = c.id;
        const th = c.thing || c, label = this._choiceLabel(lang, th);
        const cv = document.createElement('canvas'); b.appendChild(cv);
        requestAnimationFrame(() => LP.Renderer.preview(cv, th));
        if (label) { const sm = document.createElement('small'); sm.textContent = label; b.appendChild(sm); }
        b.setAttribute('aria-label', this._choiceAria(lang, th) || label || String(c.value));
        b.addEventListener('click', () => onChoice(c.id));
        box.appendChild(b);
      });
      const mb = $('btnMic');
      mb.classList.toggle('hidden', !mic);
      mb.classList.remove('listening');
      $('micLabel').textContent = T(lang, 'ui.tapOrSay');
    },
    /** no printed caption under a Talk picture: the questions name the answer ("Where is the duck?", "Which one is the
     *  triangle?"), so a caption would give it away to a reader; the picture IS the answer (aria-label keeps the name) */
    _choiceLabel() { return ''; },
    _choiceAria(lang, th) {
      try { return LP.I18N && LP.I18N.phrase ? LP.I18N.phrase(lang, th) : ''; } catch (e) { return ''; }
    },
    glowTalk(answerId) {
      [...$('talkChoices').children].forEach(b => { if (b.dataset.id === String(answerId)) b.classList.add('glow'); });
    },
    markTalk(choiceId, answerId) {
      [...$('talkChoices').children].forEach(b => {
        if (b.dataset.id === String(answerId)) b.classList.add('right');
        else if (b.dataset.id === String(choiceId)) b.classList.add('wrongpick');
      });
      $('btnMic').classList.remove('listening');
    },
    setListening(on, text) {
      $('btnMic').classList.toggle('listening', !!on);
      if (text) $('micLabel').textContent = text;
    }
  };
  LP.UI = UI;
})(window.LP = window.LP || {});
