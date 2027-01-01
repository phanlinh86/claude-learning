/* FD.UI — DOM screens: title, parent settings, HUD, Toto's speech bubble, pause, Talk time, celebration. */
(function (FD) {
  'use strict';
  const $ = id => document.getElementById(id);
  const T = (lang, key, p) => (FD.I18N ? FD.I18N.t(lang, key, p) : key);
  const NAME = (lang, kind, v) => (FD.I18N ? FD.I18N.name(lang, kind, v) : String(v));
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
      document.title = title === 'ui.title' ? "Toto's Snow Globes" : title;
      $('inpName').placeholder = T(lang, 'ui.namePlaceholder');
      $('btnPlay').setAttribute('aria-label', T(lang, 'ui.play'));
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
      // while the snow goose swings Toto to the next tree the bubble stays hidden (it would cover the balloons: visual QA P1)
      const wait = (this.hideBubbleUntil || 0) - performance.now();
      if (text && wait > 0) {   // keep the newest line and show it as soon as the snow goose has gone
        this._pendingSay = text; b.classList.add('hidden');
        clearTimeout(this._pendingT); this._pendingT = setTimeout(() => this.flushBubble(), wait + 20);
        return;
      }
      this._pendingSay = null;
      if (!text) { b.classList.add('hidden'); return; }
      t.textContent = text;
      b.classList.remove('hidden', 'say'); void b.offsetWidth; b.classList.add('say');
      this._fitBubble();
    },
    flushBubble() {   // the snow goose swing is over: show the line that was held back (if any)
      this.hideBubbleUntil = 0; clearTimeout(this._pendingT);
      if (this._pendingSay) { const t = this._pendingSay; this._pendingSay = null; this.say(t); }
    },
    placeBubble(rect) { // CSS px rect
      const b = $('bubble');
      b.style.left = rect.x + 'px'; b.style.top = rect.y + 'px';
      b.style.width = rect.w + 'px';
      // the box hugs its text (one line on an iPad no longer leaves a big empty box); never taller than the world's bubble rect
      b.style.minHeight = Math.min(rect.h, 64) + 'px';
      this._bubbleRect = rect;
      this._fitBubble();
    },
    _fitBubble() {
      const r = this._bubbleRect; if (!r) return;
      const t = $('bubbleText');
      let fs = Math.max(15, Math.min(30, r.h * 0.3));
      t.style.fontSize = fs + 'px';
      const b = $('bubble');
      for (let i = 0; i < 8 && b.scrollHeight > r.h * 1.35 && fs > 14; i++) { fs *= 0.9; t.style.fontSize = fs + 'px'; }
    },

    /* ---------- Talk time ---------- */
    openTalk(talk, lang, onChoice, mic, age) {
      this._age = age || 4;
      $('talkTitle').textContent = T(lang, 'talk.intro').split(/[!.?]/)[0] + '!';
      $('talkQ').textContent = T(lang, talk.promptKey, talk.params || {});
      this.only('scrTalk');
      const sh = talk.show || {}, empty = !talk.show;
      $('talkShow').classList.toggle('hidden', empty);
      document.querySelector('.talk-panel').classList.toggle('noshow', empty);   // animals: the question names the animal, no picture
      if (!empty) requestAnimationFrame(() => FD.Renderer.preview($('talkShow'), sh));
      const box = $('talkChoices'); box.innerHTML = '';
      talk.choices.forEach(c => {
        const b = document.createElement('button');
        b.dataset.id = c.id;
        const visual = this._choiceVisual(c);
        if (visual) {
          const cv = document.createElement('canvas'); b.appendChild(cv);
          requestAnimationFrame(() => FD.Renderer.preview(cv, visual));
          const sm = document.createElement('small'); sm.textContent = NAME(lang, c.kind, c.value); b.appendChild(sm);
        } else {
          b.textContent = c.kind === 'parity' ? NAME(lang, c.kind, c.value) : String(c.value);
          if (c.kind === 'parity') b.style.fontSize = '26px';
        }
        b.addEventListener('click', () => onChoice(c.id));
        box.appendChild(b);
      });
      const mb = $('btnMic');
      mb.classList.toggle('hidden', !mic);
      mb.classList.remove('listening');
      $('micLabel').textContent = T(lang, 'ui.tapOrSay');
    },
    _choiceVisual(c) {   // pictures on the answer buttons (no reading needed for ages ≤ 5)
      switch (c.kind) {
        case 'color': return { kind: 'color', value: c.value, color: c.value, obj: c.obj || 'mitten' };
        case 'home': return { kind: 'home', value: c.value, sprite: c.sprite || 'home_' + c.value, animal: c.animal };
        case 'shape': return { kind: 'shape', value: c.value, shape: c.value, color: 'blue' };
        case 'animal': return { kind: 'animal', value: c.value, sprite: 'animal_' + c.value };
        case 'size': { const sp = c.sprite || 'animal_rabbit'; return { kind: 'animal', value: sp.replace('animal_', ''), sprite: sp, scale: c.scale || (c.value === 'big' ? 1 : 0.6), size: c.value }; }
        case 'number': return this._age <= 5 && c.value >= 1 && c.value <= 10 ? { kind: 'dots', value: +c.value, n: +c.value } : null;
        default: return null;
      }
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
  FD.UI = UI;
})(window.FD = window.FD || {});
