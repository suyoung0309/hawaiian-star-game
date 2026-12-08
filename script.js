'use strict';
(function () {
  const app = document.getElementById('app');
  const SAVE_KEY = 'hawaiianStarLines.v1';
  let DATA = null, SRC = null;
  let progress = { stages: {}, bonus: null };
  const S = { screen: 'home', stage: null, edges: [], sel: null, hint: null, bad: null, msg: '', names: true, done: false, q: 0, picked: null, score: 0, mode: 'stage', sessions: {}, listOpen: false, celebrate: false };
  const mq = window.matchMedia('(max-width:600px)');
  const GLOW = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><radialGradient id="gl"><stop offset="0" stop-color="#fffbe6" stop-opacity=".95"/><stop offset=".35" stop-color="#ffe9a0" stop-opacity=".4"/><stop offset="1" stop-color="#ffe9a0" stop-opacity="0"/></radialGradient></defs></svg>';

  // ---------- helpers ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const key = (a, b) => [a, b].sort().join('|');
  const stageById = id => DATA.stages.find(s => s.id === id);
  const cur = () => stageById(S.stage);
  const starOf = (st, id) => st.stars.find(s => s.id === id);
  const isGuide = s => s.western === null;
  const label = s => isGuide(s) ? s.name.replace('Fishhook guide', 'Guide point') : s.name;
  const targetIds = st => new Set(st.edges.flat());
  const total = () => DATA.stages.reduce((n, s) => n + (progress.stages[s.id] || 0), 0) + (progress.bonus || 0);
  const allDone = () => DATA.stages.every(s => progress.stages[s.id] != null);

  function load() { try { const r = JSON.parse(localStorage.getItem(SAVE_KEY)); if (r && r.stages) progress = r; } catch (e) { } }
  function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(progress)); } catch (e) { } }

  function go(screen, extra) {
    if (S.screen === 'play' && screen !== 'play' && S.stage) S.sessions[S.stage] = { edges: S.edges.slice(), done: S.done };
    Object.assign(S, extra || {}, { screen });
    render();
    app.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  // ---------- background / svg ----------
  function bgStars() {
    let seed = 12345, out = '';
    const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    for (let i = 0; i < 70; i++) out += `<circle class="bg" cx="${(rnd() * 1000) | 0}" cy="${(rnd() * 540) | 0}" r="${(0.6 + rnd() * 1.2).toFixed(1)}"/>`;
    return out;
  }
  const BG = () => bgStars();
  const WAVES = '<path class="wave" d="M0 575 Q50 563 100 575 T200 575 T300 575 T400 575 T500 575 T600 575 T700 575 T800 575 T900 575 T1000 575"/><path class="wave" d="M0 590 Q50 580 100 590 T200 590 T300 590 T400 590 T500 590 T600 590 T700 590 T800 590 T900 590 T1000 590"/>';

  function hitRadius(st, s, big) {
    let m = big ? 36 : 24;
    st.stars.forEach(o => { if (o !== s) m = Math.min(m, Math.hypot(o.x - s.x, o.y - s.y) / 2 - 1); });
    return Math.max(8, m);
  }
  const svgLabel = s => isGuide(s) ? s.name.replace('Fishhook guide ', 'Guide ') : s.name;

  // Greedy label placement: tries 8 spots per star, skips labels that cannot fit without overlap.
  function placeLabels(st, fs, r, mode) {
    const boxes = [], out = {};
    const tg = targetIds(st);
    const order = st.stars.slice().sort((a, b) => (mode === 'preview' ? (tg.has(b.id) - tg.has(a.id)) : 0));
    const hitsDot = (b, o) => { const cx = Math.max(b.l, Math.min(o.x, b.r)), cy = Math.max(b.t, Math.min(o.y, b.b)); return Math.hypot(cx - o.x, cy - o.y) < r + 3; };
    order.forEach(s => {
      const w = svgLabel(s).length * fs * 0.56 + 4, h = fs, g = r + 5;
      const cands = [
        { x: s.x + g, y: s.y + h * 0.35, a: 'start', l: s.x + g, t: s.y - h * 0.65 },
        { x: s.x - g, y: s.y + h * 0.35, a: 'end', l: s.x - g - w, t: s.y - h * 0.65 },
        { x: s.x, y: s.y - g - 2, a: 'middle', l: s.x - w / 2, t: s.y - g - 2 - h * 0.9 },
        { x: s.x, y: s.y + g + h * 0.8, a: 'middle', l: s.x - w / 2, t: s.y + g },
        { x: s.x + g, y: s.y - g, a: 'start', l: s.x + g, t: s.y - g - h * 0.9 },
        { x: s.x - g, y: s.y - g, a: 'end', l: s.x - g - w, t: s.y - g - h * 0.9 },
        { x: s.x + g, y: s.y + g + h * 0.7, a: 'start', l: s.x + g, t: s.y + g },
        { x: s.x - g, y: s.y + g + h * 0.7, a: 'end', l: s.x - g - w, t: s.y + g }
      ];
      for (const c of cands) {
        const b = { l: c.l, r: c.l + w, t: c.t, b: c.t + h * 1.1 };
        if (b.l < 2 || b.r > 998 || b.t < 2 || b.b > 568) continue;
        if (boxes.some(o => b.l < o.r + 3 && b.r > o.l - 3 && b.t < o.b + 2 && b.b > o.t - 2)) continue;
        if (st.stars.some(o => hitsDot(b, o))) continue;
        boxes.push(b); out[s.id] = c; return;
      }
    });
    return out;
  }

  function skySvg(st, mode) {
    const tg = targetIds(st), narrow = mq.matches;
    const fs = narrow ? 27 : 16, r0 = narrow ? 9 : 6;
    let lines = '';
    const drawn = mode === 'preview' ? st.edges.map(e => key(e[0], e[1])) : S.edges;
    drawn.forEach(k => {
      const [a, b] = k.split('|').map(id => starOf(st, id));
      lines += `<line class="edge" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
    });
    if (mode === 'play' && S.hint) {
      const [a, b] = S.hint.split('|').map(id => starOf(st, id));
      lines += `<line class="edge hint" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/>`;
    }
    const pos = S.names || mode === 'preview' ? placeLabels(st, fs, r0, mode) : {};
    let hidden = 0, stars = '';
    st.stars.forEach(s => {
      const cls = ['star', isGuide(s) ? 'guide' : '', mode === 'preview' && tg.has(s.id) ? 'target' : '', S.sel === s.id ? 'sel' : '', S.bad && S.bad.includes(s.id) ? 'bad' : ''].join(' ');
      const r = isGuide(s) ? r0 * 0.7 : r0;
      const c = pos[s.id];
      if ((S.names || mode === 'preview') && !c) hidden++;
      const lbl = c ? `<text class="lbl" style="font-size:${fs}px" x="${c.x.toFixed(0)}" y="${c.y.toFixed(0)}" text-anchor="${c.a}">${esc(svgLabel(s))}</text>` : '';
      const attrs = mode === 'play' ? ` tabindex="0" role="button" aria-pressed="${S.sel === s.id}" aria-label="${esc(label(s))}${isGuide(s) ? '' : ', ' + esc(s.western)}${S.sel === s.id ? ', selected' : ''}" data-star="${s.id}"` : ' aria-hidden="true"';
      stars += `<g class="${cls}"${attrs}><circle class="hit" cx="${s.x}" cy="${s.y}" r="${hitRadius(st, s, narrow)}"/><circle class="glow" cx="${s.x}" cy="${s.y}" r="${r * 3.2}"/><circle class="ring" cx="${s.x}" cy="${s.y}" r="${r + 8}"/><circle class="dot" cx="${s.x}" cy="${s.y}" r="${r}"/>${lbl}</g>`;
    });
    const note = hidden ? `<p class="muted small">Some labels are hidden to avoid overlap. ${mode === 'play' ? 'Select a star to hear its name, or open the star list.' : 'Names of all target stars are listed below.'}</p>` : '';
    return `<div class="skyframe"><svg class="sky ${S.celebrate && mode === 'play' ? 'celebrate' : ''}" viewBox="0 0 1000 600" role="${mode === 'play' ? 'group' : 'img'}" aria-label="Simplified star diagram: ${esc(st.name)}" xmlns="http://www.w3.org/2000/svg">${BG()}${WAVES}${lines}${stars}</svg></div>${note}`;
  }

  function miniSvg(st) {
    const tg = st.stars.filter(s => targetIds(st).has(s.id));
    const xs = tg.map(s => s.x), ys = tg.map(s => s.y), p = 30;
    const x0 = Math.min(...xs) - p, y0 = Math.min(...ys) - p, w = Math.max(...xs) - Math.min(...xs) + 2 * p, h = Math.max(...ys) - Math.min(...ys) + 2 * p;
    const ls = st.edges.map(([a, b]) => { const A = starOf(st, a), B = starOf(st, b); return `<line x1="${A.x}" y1="${A.y}" x2="${B.x}" y2="${B.y}" stroke="#f5c542" stroke-width="${Math.max(w, h) / 70}" stroke-linecap="round" opacity=".8"/>`; }).join('');
    const cs = tg.map(s => `<circle cx="${s.x}" cy="${s.y}" r="${Math.max(w, h) / 22}" fill="url(#gl)"/><circle cx="${s.x}" cy="${s.y}" r="${Math.max(w, h) / 70 * 1.6}" fill="#fff"/>`).join('');
    return `<svg class="mini" viewBox="${x0} ${y0} ${w} ${h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${ls}${cs}</svg>`;
  }

  // ---------- screens ----------
  function sourceItems(ids) {
    return '<ul>' + ids.map(id => { const s = SRC.sources[id]; return `<li><strong>${id}</strong> — ${esc(s.title)}, ${esc(s.pages)}</li>`; }).join('') + '</ul>';
  }

  function heroStars() {
    let seed = 777, o = '';
    const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
    for (let i = 0; i < 60; i++) { const x = (rnd() * 1000) | 0, y = (rnd() * 200) | 0, r = 0.8 + rnd() * 1.8; o += `<circle cx="${x}" cy="${y}" r="${r.toFixed(1)}" fill="#fff" style="animation-delay:${(rnd() * 5).toFixed(1)}s"/>`; }
    return o;
  }
  function vHome() {
    return `<section class="hero"><div class="heroart" aria-hidden="true"><svg viewBox="0 0 1000 300" preserveAspectRatio="xMidYMax slice"><g class="twinkle">${heroStars()}</g><path d="M0 230 Q125 205 250 230 T500 230 T750 230 T1000 230 V300 H0Z" fill="#10286b" opacity=".75"/><path class="swell" d="M0 255 Q125 235 250 255 T500 255 T750 255 T1000 255 V300 H0Z" fill="#0b1c4d"/><path d="M0 280 Q125 265 250 280 T500 280 T750 280 T1000 280 V300 H0Z" fill="#071236"/></svg></div>
<div class="herotext"><p class="kicker">HWST 281 Hoʻokele I</p><h1>Hawaiian Star Lines</h1>
<p>Learn four Hawaiian star lines from the HWST 281 Hoʻokele I course: connect the stars, study their meaning, then answer three questions per stage.</p>
<p class="muted">Maps are simplified educational diagrams, not real-time sky maps. Some links are simplified teaching paths, not exact constellation boundaries.</p>
<div class="row"><button class="primary" data-action="select">Start</button><button data-action="sources">Sources</button></div></div></section>
${total() || Object.keys(progress.stages).length ? `<p>Saved progress: ${total()} / 15 points.</p><div class="row"><button data-action="reset-progress">Clear saved progress</button></div>` : ''}`;
  }

  function vSelect() {
    const cards = DATA.stages.map(st => {
      const sc = progress.stages[st.id];
      return `<div class="card"><button class="stage" data-action="preview" data-id="${st.id}"><div class="thumb">${miniSvg(st)}</div><h3>${esc(st.name)}</h3><small>${esc(st.subtitle)}</small><br>${sc != null ? `<span class="badge">Score ${sc}/3</span>` : '<span class="muted">Not completed</span>'}</button></div>`;
    }).join('');
    const n = DATA.stages.filter(s => progress.stages[s.id] != null).length;
    return `<h2>Choose a stage</h2><p class="muted">Play in any order. ${n} of 4 completed. Replaying a stage replaces its score.</p><div class="grid">${cards}</div>
<div class="row">${allDone() ? `<button class="primary" data-action="bonus">${progress.bonus != null ? 'Replay bonus questions' : 'Bonus navigation questions'}</button>` : '<span class="muted">Complete all four stages to unlock the bonus questions.</span>'}
${allDone() ? '<button data-action="final">Final results</button>' : ''}</div>`;
  }

  function vPreview() {
    const st = cur(), tg = targetIds(st), sess = S.sessions[st.id];
    const names = st.stars.filter(s => tg.has(s.id)).map(s => `<li>${isGuide(s) ? `<em>${esc(label(s))}</em> (unnamed guide point, not an identified star)` : `<strong>${esc(s.name)}</strong> — ${esc(s.western)}`}</li>`).join('');
    return `<h2>${esc(st.name)}</h2><p class="muted">${esc(st.subtitle)}</p>
<p><strong>Study this pattern.</strong> The gold lines are the simplified learning links you will draw from memory. They are not all traditional constellation boundaries. Fainter stars are distractors.</p>
${skySvg(st, 'preview')}
<h3>Stars to connect</h3><ul>${names}</ul>
<p><strong>How to play:</strong> the gold lines will be hidden. Select two stars (click, tap, or Tab to a star and press Enter or Space) to connect them. Draw all ${st.edges.length} links, in any order and either direction.</p>
<div class="row"><button class="primary" data-action="play" data-id="${st.id}">${sess && sess.edges.length ? `Resume playing (${sess.edges.length}/${st.edges.length} links kept)` : 'Start playing'}</button><button data-action="select">Back</button></div>`;
  }

  function vPlay() {
    const st = cur();
    return `<h2>${esc(st.name)}</h2>
<div id="playwrap">${playInner(st)}</div>`;
  }
  function playInner(st) {
    const list = st.stars.map(s => `<button data-star="${s.id}" class="${S.sel === s.id ? 'sel' : ''}" aria-pressed="${S.sel === s.id}">${esc(label(s))}</button>`).join('');
    return `${skySvg(st, 'play')}
<div class="progress"><span>Stage ${DATA.stages.indexOf(st) + 1} of 4 · Links ${S.edges.length} / ${st.edges.length}</span><div class="bar" role="progressbar" aria-label="Links drawn" aria-valuemin="0" aria-valuemax="${st.edges.length}" aria-valuenow="${S.edges.length}"><i style="width:${(S.edges.length / st.edges.length * 100).toFixed(0)}%"></i></div></div>
<div class="status ${S.cls || ''}" role="status" aria-live="polite">${esc(S.msg || 'Select two stars to connect them.')}</div>
<div class="row">
<button data-action="hint" ${S.done ? 'disabled' : ''}>Hint</button>
<button data-action="resetedges">Reset</button>
<button data-action="names" aria-pressed="${S.names}">Star names: ${S.names ? 'on' : 'off'}</button>
<button data-action="preview" data-id="${st.id}">View target again</button>
${S.done ? '<button class="primary" data-action="learn">Continue</button>' : ''}</div>
<details class="sl" ${S.listOpen ? 'open' : ''}><summary>Star list (button alternative)</summary><div class="starlist">${list}</div></details>`;
  }

  function vLearn() {
    const st = cur();
    const rows = st.stars.filter(s => !isGuide(s)).map(s => `<tr><td>${esc(s.name)}</td><td>${esc(s.western)}</td><td>${s.declination != null ? s.declination + '°' : ''}</td><td>${esc(s.info)}</td></tr>`).join('');
    const hasGuide = st.stars.some(isGuide);
    return `<h2>What you drew: ${esc(st.name)}</h2><p class="muted">${esc(st.subtitle)}</p>
<p>${esc(st.story)}</p>${st.season ? `<p><strong>Season:</strong> ${esc(st.season)}</p>` : ''}
${hasGuide ? '<p class="muted">The fishhook guide points are approximate and unnamed; they are not identified astronomical objects.</p>' : ''}
<h3>Named stars</h3>
<p class="muted">Declination is a star’s angular distance north (+) or south (−) of the celestial equator.</p>
<div class="tablewrap"><table><thead><tr><th>Hawaiian name</th><th>Western equivalent</th><th>Declination</th><th>Notes</th></tr></thead><tbody>${rows}</tbody></table></div>
<h3>Sources</h3>${sourceItems(st.sources)}
<div class="row"><button class="primary" data-action="quiz">Start questions</button></div>`;
  }

  function vQuiz() {
    const qs = S.mode === 'bonus' ? DATA.bonus : cur().quiz;
    const q = qs[S.q], locked = S.picked != null;
    const opts = q.options.map((o, i) => `<button data-opt="${i}" class="${locked ? (i === q.answer ? 'right' : i === S.picked ? 'wrong' : '') : ''}" ${locked ? 'disabled' : ''}>${esc(o)}${locked && i === q.answer ? ' ✓' : ''}</button>`).join('');
    const fb = locked ? `<div class="status ${S.picked === q.answer ? 'ok' : 'no'}" role="status"><strong>${S.picked === q.answer ? 'Correct.' : 'Not quite.'}</strong> ${esc(q.explanation)}</div>
<div class="row"><button class="primary" data-action="next">${S.q + 1 < qs.length ? 'Next' : 'See results'}</button></div>` : '';
    return `<h2>${S.mode === 'bonus' ? 'Bonus navigation' : esc(cur().name)}: question ${S.q + 1} of ${qs.length}</h2>
<p><strong>${esc(q.prompt)}</strong></p><div class="opts">${opts}</div>${fb}`;
  }

  function vResults() {
    if (S.mode === 'bonus') {
      return `<h2>Bonus complete</h2><p>Bonus score: <strong>${S.score} / 3</strong> (replaces any earlier bonus score).</p>${sourceItems(DATA.bonusSources)}
<div class="row"><button class="primary" data-action="final">Final results</button><button data-action="bonus">Replay bonus</button></div>`;
    }
    const st = cur();
    return `<h2>${esc(st.name)} complete</h2><p>Stage score: <strong>${S.score} / 3</strong> (replaces any earlier score for this stage).</p>
<div class="row"><button class="primary" data-action="select">Back to stages</button><button data-action="preview" data-id="${st.id}">Replay stage</button></div>`;
  }

  function vFinal() {
    const rows = DATA.stages.map(s => `<li>${esc(s.name)}: ${progress.stages[s.id] != null ? progress.stages[s.id] + ' / 3' : 'not played'}</li>`).join('');
    return `<h2>Final results</h2><ul>${rows}<li>Bonus: ${progress.bonus != null ? progress.bonus + ' / 3' : 'not played'}</li></ul>
<p><strong>Total: ${total()} / 15</strong></p>
<div class="row"><button class="primary" data-action="select">Stage selection</button>${allDone() ? '<button data-action="bonus">Bonus questions</button>' : ''}<button data-action="reset-progress">Restart (clear scores)</button></div>`;
  }

  function vSources() {
    const items = Object.entries(SRC.sources).map(([id, s]) => `<li><strong>${id}</strong> — ${esc(s.title)}, ${esc(s.pages)}: ${esc(s.use)}.</li>`).join('');
    return `<h2>Sources</h2><p>${esc(SRC.note)}</p><ul>${items}</ul>
<p class="muted">Stage sources: ${DATA.stages.map(s => esc(s.name) + ' (' + s.sources.join(', ') + ')').join('; ')}. Bonus: ${DATA.bonusSources.join(', ')}.</p>
<p class="muted">${esc(DATA.coordinateSystem.note)}</p>
<div class="row"><button data-action="back">Back</button></div>`;
  }

  const VIEWS = { home: vHome, select: vSelect, preview: vPreview, play: vPlay, learn: vLearn, quiz: vQuiz, results: vResults, final: vFinal, sources: vSources };
  function render() { app.innerHTML = VIEWS[S.screen](); }
  function refreshPlay(focusStar, fromList) {
    document.getElementById('playwrap').innerHTML = playInner(cur());
    if (focusStar) { const el = document.querySelector(`${fromList ? '.starlist' : 'svg'} [data-star="${focusStar}"]`); if (el) el.focus({ preventScroll: true }); }
  }

  // ---------- play logic ----------
  function pickStar(id, fromList) {
    if (S.done) return;
    const st = cur(); S.bad = null; S.hint = null; S.cls = '';
    const s = starOf(st, id);
    if (S.sel === id) { S.sel = null; S.msg = 'Deselected.'; }
    else if (!S.sel) { S.sel = id; S.msg = `Selected ${label(s)}. Now choose a second star.`; }
    else {
      const k = key(S.sel, id), first = starOf(st, S.sel);
      const req = st.edges.some(e => key(e[0], e[1]) === k);
      if (S.edges.includes(k)) { S.msg = 'Those stars are already connected.'; S.cls = ''; }
      else if (req) {
        S.edges.push(k); S.cls = 'ok';
        S.msg = `Connected ${label(first)} and ${label(s)}. ${S.edges.length} of ${st.edges.length} links.`;
        if (S.edges.length === st.edges.length) { S.done = true; S.celebrate = true; S.msg = 'Pattern complete! All links drawn. Press Continue.'; }
      } else { S.bad = [S.sel, id]; S.cls = 'no'; S.msg = `${label(first)} and ${label(s)} are not linked in this learning pattern. Try another pair.`; }
      S.sel = null;
    }
    refreshPlay(id, fromList);
    S.celebrate = false;
  }

  function missingEdge() {
    const st = cur();
    return st.edges.map(e => key(e[0], e[1])).find(k => !S.edges.includes(k));
  }

  function finishQuiz() {
    if (S.mode === 'bonus') progress.bonus = S.score; else progress.stages[S.stage] = S.score;
    delete S.sessions[S.stage]; save(); go('results');
  }

  // ---------- events ----------
  const actions = {
    home: () => go('home'),
    select: () => go('select'),
    sources: () => { S.back = S.screen === 'sources' ? S.back : S.screen; go('sources'); },
    back: () => go(S.back && S.back !== 'sources' ? S.back : 'home'),
    preview: d => go('preview', { stage: d.id }),
    play: d => { const ss = S.sessions[d.id]; go('play', { stage: d.id, edges: ss ? ss.edges.slice() : [], sel: null, hint: null, bad: null, msg: ss && ss.edges.length ? 'Your earlier links were kept.' : '', cls: '', done: ss ? ss.done : false, celebrate: false }); },
    hint: () => { const k = missingEdge(); if (!k) return; S.hint = k; S.sel = null; S.cls = ''; const [a, b] = k.split('|').map(id => label(starOf(cur(), id))); S.msg = `Hint: look for a link between ${a} and ${b} (shown as a dashed line).`; refreshPlay(); },
    resetedges: () => { S.edges = []; S.sel = null; S.hint = null; S.bad = null; S.done = false; S.celebrate = false; S.cls = ''; S.msg = 'Reset. All links cleared.'; refreshPlay(); },
    names: () => { S.names = !S.names; refreshPlay(); },
    learn: () => go('learn'),
    quiz: () => go('quiz', { mode: 'stage', q: 0, picked: null, score: 0 }),
    bonus: () => go('quiz', { mode: 'bonus', q: 0, picked: null, score: 0 }),
    next: () => { const n = (S.mode === 'bonus' ? DATA.bonus : cur().quiz).length; if (S.q + 1 < n) go('quiz', { q: S.q + 1, picked: null }); else finishQuiz(); },
    final: () => go('final'),
    'reset-progress': () => { progress = { stages: {}, bonus: null }; S.sessions = {}; save(); go(S.screen === 'final' ? 'final' : 'home'); }
  };

  app.addEventListener('click', e => {
    const t = e.target.closest('[data-action],[data-star],[data-opt]');
    if (!t || !app.contains(t)) return;
    if (t.dataset.opt != null) {
      if (S.picked != null) return;
      const qs = S.mode === 'bonus' ? DATA.bonus : cur().quiz, i = +t.dataset.opt;
      S.picked = i; if (i === qs[S.q].answer) S.score++;
      render(); const nb = app.querySelector('.row .primary'); if (nb) nb.focus();
    } else if (t.dataset.star) { const fl = !!t.closest('.starlist'); if (fl) S.listOpen = true; pickStar(t.dataset.star, fl); }
    else if (t.dataset.action) actions[t.dataset.action](t.dataset);
  });
  app.addEventListener('keydown', e => {
    const t = e.target.closest('g[data-star]');
    if (t && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pickStar(t.dataset.star); }
  });
  app.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('details.sl')) S.listOpen = e.target.open; }, true);
  mq.addEventListener('change', () => { if (!DATA) return; if (S.screen === 'play') refreshPlay(); else if (S.screen === 'preview') render(); });
  document.body.insertAdjacentHTML('afterbegin', GLOW);
  document.querySelector('.top').addEventListener('click', e => {
    const t = e.target.closest('[data-action]'); if (t) actions[t.dataset.action](t.dataset);
  });

  // ---------- boot ----------
  function fail(msg) {
    app.innerHTML = `<div class="errbox" role="alert"><h2>Could not load game data</h2><p>${msg}</p>
<p>Browsers block <code>fetch</code> on <code>file://</code> pages. Start a local server in this folder, e.g. <code>python3 -m http.server 8000</code>, then open <code>http://localhost:8000/</code>.</p></div>`;
  }
  if (location.protocol === 'file:') { fail('This page was opened directly from disk (file://).'); return; }
  Promise.all([fetch('./data.json'), fetch('./sources.json')]).then(rs => {
    rs.forEach(r => { if (!r.ok) throw new Error('HTTP ' + r.status + ' for ' + r.url); });
    return Promise.all(rs.map(r => r.json()));
  }).then(([d, s]) => { DATA = d; SRC = s; load(); render(); }).catch(err => fail(esc(err.message)));
})();
