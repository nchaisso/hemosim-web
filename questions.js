/* Interactive questions. Prototype in N5, 2026-12-23.
   Each question is written as plain HTML in its page and enhanced here, so a
   page still reads correctly if this script never runs: every answer and its
   explanation is ordinary text. Three formats:
     div.ask.ask-choice   predict first, then reveal
     div.ask.ask-curves   move the venous return and cardiac function curves
     div.ask.ask-row      fill in one row of the shock-type grid
   A choice question with data-trace also gets a schematic pressure tracing.
   data-verdict="off" on any question shows the answer and the reasons without
   calling the reader's own choice right or wrong.
   Nothing is stored and nothing is sent anywhere. */
(function () {
  'use strict';

  var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var uid = 0;
  var ARROW = { up: '\u2191', eq: '\u2194', dn: '\u2193' };

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function button(cls, label, fn) {
    var b = el('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }
  function list(root, sel) { return Array.prototype.slice.call(root.querySelectorAll(sel)); }

  /* A visually hidden line that screen readers announce when its text changes. */
  function announcer(box) {
    var n = el('p', 'ask-live');
    n.setAttribute('aria-live', 'polite');
    box.appendChild(n);
    return function (text) { n.textContent = text; };
  }

  /* A set of radio buttons drawn as one segmented control.
     options: [value, visible label, spoken label] */
  function segment(name, label, options, onchange) {
    var seg = el('div', 'ask-seg');
    var inputs = {};
    seg.setAttribute('role', 'radiogroup');
    seg.setAttribute('aria-label', label);
    options.forEach(function (o) {
      var lab = el('label');
      var inp = el('input');
      inp.type = 'radio';
      inp.name = name;
      inp.value = o[0];
      if (o[2]) inp.setAttribute('aria-label', o[2]);
      inp.addEventListener('change', function () { if (onchange) onchange(o[0]); });
      lab.appendChild(inp);
      lab.appendChild(el('span', '', o[1]));
      seg.appendChild(lab);
      inputs[o[0]] = inp;
    });
    function each(fn) { Object.keys(inputs).forEach(function (k) { fn(k, inputs[k]); }); }
    return {
      node: seg,
      get: function () { var v = null; each(function (k, i) { if (i.checked) v = k; }); return v; },
      set: function (v) { each(function (k, i) { i.checked = (k === v); }); },
      lock: function (on) { each(function (k, i) { i.disabled = on; }); },
      /* keys: the right answer or answers. miss: the reader's choice, if it was not one of them. */
      mark: function (keys, miss) {
        each(function (k, i) {
          i.parentNode.classList.toggle('is-key', keys.indexOf(k) > -1);
          i.parentNode.classList.toggle('is-miss', k === miss);
        });
      },
      clear: function () { each(function (k, i) { i.parentNode.classList.remove('is-key', 'is-miss'); }); }
    };
  }

  /* ---------- 1. Predict first, then reveal ---------- */

  function choice(box) {
    var say = announcer(box);
    var quiet = box.getAttribute('data-verdict') === 'off';
    var items = list(box, '.ask-opts > li');
    var marks = [];
    var skip;
    items.forEach(function (li, i) {
      var opt = li.querySelector('.ask-opt');
      var fb = li.querySelector('.ask-fb');
      var right = li.hasAttribute('data-correct');
      var word = quiet ? (right ? 'This is the best answer. ' : '') : (right ? 'Correct. ' : 'Not quite. ');
      var btn = button('ask-btn', opt.innerHTML, function () {
        li.classList.add(right ? 'is-right' : 'is-wrong');
        if (marks[i]) marks[i].classList.add(right ? 'is-right' : 'is-wrong');
        fb.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        say(fb.textContent);
        if (right) skip.hidden = true;
      });
      btn.setAttribute('aria-expanded', 'false');
      li.replaceChild(btn, opt);
      if (word) fb.insertBefore(el('b', 'ask-verdict ' + (right ? 'ok' : 'no'), word), fb.firstChild);
      fb.hidden = true;
    });
    skip = button('ask-link', 'Show me the answer', function () {
      box.querySelector('.ask-opts > li[data-correct] .ask-btn').click();
    });
    box.appendChild(skip);
    if (TRACE[box.getAttribute('data-trace')]) {
      marks = tracing(box, function (i) { items[i].querySelector('.ask-btn').click(); });
    }
  }

  /* ---------- 2. Move the curves ---------- */

  /* A teaching schematic, not a calibrated model. Units are arbitrary and no
     numbers are shown. Venous return is (Pms - RAP) / Rv with a plateau once
     RAP falls to zero. Cardiac function rises steeply and then flattens. */
  var BASE = { pms: 8, rv: 1, cmax: 6.5 };
  var MOVE = {
    vr: { left: -2, same: 0, right: 2 },
    slope: { flatter: 1.35, same: 1, steeper: 0.8 },
    cf: { down: 0.62, same: 1, up: 1.3 }
  };
  var GROUPS = [
    { key: 'vr', name: 'Venous return curve: position', opts: [['left', 'Slides left'], ['same', 'Stays put'], ['right', 'Slides right']] },
    { key: 'slope', name: 'Venous return curve: slope', opts: [['flatter', 'Flatter'], ['same', 'No change'], ['steeper', 'Steeper']] },
    { key: 'cf', name: 'Cardiac function curve', opts: [['down', 'Moves down'], ['same', 'Stays put'], ['up', 'Moves up']] }
  ];
  var X0 = -3, TAU = 3;
  var XMIN = -4, XMAX = 13.5, YMAX = 13.5;
  var W = 560, H = 340, L = 38, R = 548, T = 14, B = 304;
  var NS = 'http://www.w3.org/2000/svg';

  function px(x) { return L + (x - XMIN) * (R - L) / (XMAX - XMIN); }
  function py(y) { return B - y * (B - T) / YMAX; }
  function vrFlow(p, x) { return x >= p.pms ? 0 : (p.pms - Math.max(x, 0)) / p.rv; }
  function cfFlow(p, x) { return x <= X0 ? 0 : p.cmax * (1 - Math.exp(-(x - X0) / TAU)); }
  function cross(p) {
    var a = X0, b = p.pms, m, i;
    for (i = 0; i < 40; i++) {
      m = (a + b) / 2;
      if (cfFlow(p, m) < vrFlow(p, m)) a = m; else b = m;
    }
    m = (a + b) / 2;
    return { x: m, y: cfFlow(p, m) };
  }
  function params(sel) {
    return { pms: BASE.pms + MOVE.vr[sel.vr], rv: BASE.rv * MOVE.slope[sel.slope], cmax: BASE.cmax * MOVE.cf[sel.cf] };
  }
  function same(a, b) { return a.pms === b.pms && a.rv === b.rv && a.cmax === b.cmax; }
  function svg(tag, attrs, parent, text) {
    var n = document.createElementNS(NS, tag), k;
    for (k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  function vrPath(p) {
    var top = py(p.pms / p.rv).toFixed(1);
    return 'M' + px(XMIN).toFixed(1) + ' ' + top + 'L' + px(0).toFixed(1) + ' ' + top + 'L' + px(p.pms).toFixed(1) + ' ' + py(0).toFixed(1);
  }
  function cfPath(p) {
    var d = '', i, x;
    for (i = 0; i <= 60; i++) {
      x = X0 + (XMAX - X0) * i / 60;
      d += (i ? 'L' : 'M') + px(x).toFixed(1) + ' ' + py(cfFlow(p, x)).toFixed(1);
    }
    return d;
  }

  function graph(host) {
    var root = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, 'class': 'ask-graph', role: 'img' }, host);
    var cur = { pms: BASE.pms, rv: BASE.rv, cmax: BASE.cmax };
    var raf = 0;
    var b0 = cross(BASE);
    var midY = (T + B) / 2;

    svg('line', { x1: px(XMIN), y1: py(0), x2: px(XMAX), y2: py(0), 'class': 'ax' }, root);
    svg('line', { x1: px(0), y1: py(0), x2: px(0), y2: T, 'class': 'ax' }, root);
    svg('text', { x: 20, y: midY, 'text-anchor': 'middle', transform: 'rotate(-90 20 ' + midY + ')' }, root, 'Flow');
    svg('text', { x: R, y: B + 26, 'text-anchor': 'end' }, root, 'RAP');
    svg('text', { x: px(0), y: B + 24, 'text-anchor': 'middle', 'class': 'zero' }, root, '0');

    svg('path', { d: vrPath(BASE), 'class': 'vr ghost' }, root);
    svg('path', { d: cfPath(BASE), 'class': 'cf ghost' }, root);
    svg('circle', { cx: px(b0.x), cy: py(b0.y), r: 5, 'class': 'op ghost' }, root);

    var gx = svg('line', { 'class': 'guide' }, root);
    var gy = svg('line', { 'class': 'guide' }, root);
    var v = svg('path', { 'class': 'vr' }, root);
    var c = svg('path', { 'class': 'cf' }, root);
    var tick = svg('line', { 'class': 'ax' }, root);
    var lab = svg('text', { y: B + 26, 'text-anchor': 'middle' }, root, 'P');
    svg('tspan', { dy: 4, 'font-size': 13 }, lab, 'ms');
    var op = svg('circle', { r: 6.5, 'class': 'op' }, root);

    function draw(p) {
      var o = cross(p), x = px(o.x), y = py(o.y), xp = px(p.pms);
      cur = { pms: p.pms, rv: p.rv, cmax: p.cmax };
      v.setAttribute('d', vrPath(p));
      c.setAttribute('d', cfPath(p));
      op.setAttribute('cx', x); op.setAttribute('cy', y);
      gx.setAttribute('x1', px(0)); gx.setAttribute('x2', x); gx.setAttribute('y1', y); gx.setAttribute('y2', y);
      gy.setAttribute('x1', x); gy.setAttribute('x2', x); gy.setAttribute('y1', y); gy.setAttribute('y2', py(0));
      tick.setAttribute('x1', xp); tick.setAttribute('x2', xp); tick.setAttribute('y1', B - 6); tick.setAttribute('y2', B + 6);
      lab.setAttribute('x', xp);
    }
    /* Move through a list of positions in turn, so a change with several parts is seen one part at a time. */
    function to(steps, ms) {
      var queue = steps.slice();
      cancelAnimationFrame(raf);
      (function next() {
        var target, from, t0 = null;
        if (!queue.length) return;
        target = queue.shift();
        if (reduce || !ms || document.hidden) { draw(target); next(); return; }
        from = cur;
        raf = requestAnimationFrame(function frame(now) {
          var k, e;
          if (t0 === null) t0 = now;
          k = Math.min(1, (now - t0) / ms);
          e = k < 0.5 ? 2 * k * k : 1 - Math.pow(2 - 2 * k, 2) / 2;
          draw({
            pms: from.pms + (target.pms - from.pms) * e,
            rv: from.rv + (target.rv - from.rv) * e,
            cmax: from.cmax + (target.cmax - from.cmax) * e
          });
          if (k < 1) raf = requestAnimationFrame(frame); else next();
        });
      })();
    }
    draw(BASE);
    return { to: to, describe: function (text) { root.setAttribute('aria-label', text); } };
  }

  function curves(box) {
    var scns = list(box, '.ask-scn');
    var id = 'ask' + (++uid);
    var say = announcer(box);
    var base = cross(BASE);
    var sel = { vr: 'same', slope: 'same', cf: 'same' };
    var at = 0;
    var quiet = box.getAttribute('data-verdict') === 'off';
    var WORD = { up: 'higher', eq: 'unchanged', dn: 'lower' };

    var stage = el('div', 'ask-stage');
    box.insertBefore(stage, scns[0]);

    var tabs = el('div', 'ask-tabs');
    var tabBtns = scns.map(function (sc, i) {
      var b = button('ask-tab', (i + 1) + '. ' + sc.getAttribute('data-name'), function () { load(i); });
      tabs.appendChild(b);
      return b;
    });
    stage.appendChild(tabs);
    var stem = el('p', 'ask-stem');
    stage.appendChild(stem);

    var body = el('div', 'ask-body');
    stage.appendChild(body);
    var left = el('div', 'ask-left');
    body.appendChild(left);
    var g = graph(left);
    left.appendChild(el('p', 'ask-legend',
      '<span><i class="k-vr"></i>Venous return</span><span><i class="k-cf"></i>Cardiac function</span>' +
      '<span><i class="k-op"></i>Operating point</span><span><i class="k-gh"></i>Starting point</span>'));
    var readout = el('p', 'ask-readout');
    left.appendChild(readout);

    var panel = el('div', 'ask-panel');
    body.appendChild(panel);
    var groups = GROUPS.map(function (G) {
      var wrap = el('div', 'ask-group ask-group-' + G.key);
      var note = el('p', 'ask-note');
      var seg = segment(id + '-' + G.key, G.name, G.opts, function (value) { sel[G.key] = value; moved(); });
      wrap.appendChild(el('p', 'ask-groupname', G.name));
      wrap.appendChild(seg.node);
      note.hidden = true;
      wrap.appendChild(note);
      panel.appendChild(wrap);
      return { key: G.key, seg: seg, note: note };
    });
    var acts = el('div', 'ask-acts');
    panel.appendChild(acts);
    var go = button('ask-go', quiet ? 'See what happens' : 'Check my prediction', function () { reveal(true); });
    var skip = button('ask-link', 'Show me', function () { reveal(false); });
    var next = button('ask-go', '', function () { load((at + 1) % scns.length); tabBtns[at].focus(); });
    var again = button('ask-link', 'Try it again', function () { load(at); });
    acts.appendChild(go); acts.appendChild(skip); acts.appendChild(next); acts.appendChild(again);

    var sum = el('p', 'ask-sum');
    sum.hidden = true;
    stage.appendChild(sum);

    function change(p) {
      var o = cross(p), dco = o.y - base.y, drap = o.x - base.x;
      return { co: dco > 0.15 ? 'up' : dco < -0.15 ? 'dn' : 'eq', rap: drap > 0.25 ? 'up' : drap < -0.25 ? 'dn' : 'eq' };
    }
    function shown(p) { var a = change(p); return 'cardiac output ' + ARROW[a.co] + ' and RAP ' + ARROW[a.rap]; }
    function spoken(p) { var a = change(p); return 'cardiac output is ' + WORD[a.co] + ' and RAP is ' + WORD[a.rap]; }
    function describe(p) {
      g.describe('Venous return and cardiac function curves on axes of flow against RAP. Compared with the starting point, ' + spoken(p) + '.');
    }

    function moved() {
      var p = params(sel);
      g.to([p], 240);
      describe(p);
      readout.innerHTML = same(p, BASE)
        ? 'Nothing has moved yet. The dashed curves mark the starting point.'
        : 'Your curves give <b>' + shown(p) + '</b>.';
    }

    function reveal(checked) {
      var sc = scns[at];
      var truth = { vr: sc.getAttribute('data-vr'), slope: sc.getAttribute('data-slope'), cf: sc.getAttribute('data-cf') };
      var from = params(sel), end = params(truth), steps = [], last = from, hits = 0;
      var judge = checked && !quiet;
      groups.forEach(function (G) {
        var ok = sel[G.key] === truth[G.key];
        var fb = sc.querySelector('.ask-fb[data-for="' + G.key + '"]');
        if (ok) hits++;
        if (!checked) G.seg.set(truth[G.key]);
        G.seg.lock(true);
        G.seg.mark([truth[G.key]], judge && !ok ? sel[G.key] : null);
        G.note.innerHTML = (judge ? '<b class="ask-verdict ' + (ok ? 'ok' : 'no') + '">' + (ok ? 'Yes. ' : 'Not quite. ') + '</b>' : '') + fb.innerHTML;
        G.note.hidden = false;
      });
      /* Walk to the true position one move at a time: position, then slope, then the cardiac function curve. */
      [{ pms: end.pms, rv: from.rv, cmax: from.cmax }, { pms: end.pms, rv: end.rv, cmax: from.cmax }, end].forEach(function (p) {
        if (!same(p, last)) { steps.push(p); last = p; }
      });
      g.to(steps, 520);
      describe(end);
      readout.innerHTML = 'The curves give <b>' + shown(end) + '</b>.';
      sum.innerHTML = (judge ? '<b class="ask-verdict ' + (hits === 3 ? 'ok' : 'no') + '">' + (hits === 3 ? 'That is the shift. ' : 'Not quite. The notes beside each curve say why. ') + '</b>' : '') + sc.querySelector('.ask-sumtext').innerHTML;
      sum.hidden = false;
      go.hidden = skip.hidden = true;
      next.hidden = again.hidden = false;
      say(sum.textContent);
    }

    function load(i) {
      var sc = scns[i];
      at = i;
      sel = { vr: 'same', slope: 'same', cf: 'same' };
      tabBtns.forEach(function (b, k) { b.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
      stem.innerHTML = sc.querySelector('.ask-scnstem').innerHTML;
      groups.forEach(function (G) { G.seg.set('same'); G.seg.lock(false); G.seg.clear(); G.note.hidden = true; });
      g.to([BASE], 0);
      describe(BASE);
      readout.innerHTML = 'Nothing has moved yet. The dashed curves mark the starting point.';
      sum.hidden = true;
      go.hidden = skip.hidden = false;
      next.hidden = again.hidden = true;
      next.innerHTML = i < scns.length - 1 ? 'Next: ' + scns[i + 1].getAttribute('data-name') : 'Back to the first';
      say('');
    }
    load(0);
  }

  /* ---------- 3. Fill in one row of the grid ---------- */

  function row(box) {
    var shocks = list(box, '.ask-shock');
    var id = 'ask' + (++uid);
    var say = announcer(box);
    var WORD = { up: 'raised', eq: 'unchanged', dn: 'lowered' };
    var ORDER = ['dn', 'eq', 'up'];
    var cells = [];
    var at = 0;
    var quiet = box.getAttribute('data-verdict') === 'off';

    var stage = el('div', 'ask-stage');
    box.insertBefore(stage, shocks[0]);
    var tabs = el('div', 'ask-tabs');
    var tabBtns = shocks.map(function (sh, i) {
      var b = button('ask-tab', sh.getAttribute('data-name'), function () { load(i); });
      tabs.appendChild(b);
      return b;
    });
    stage.appendChild(tabs);
    var grid = el('div', 'ask-cells');
    stage.appendChild(grid);
    var acts = el('div', 'ask-acts');
    stage.appendChild(acts);
    var go = button('ask-go', quiet ? 'Show the row' : 'Check my row', function () { reveal(true); });
    var skip = button('ask-link', 'Show me the row', function () { reveal(false); });
    var again = button('ask-link', 'Clear and try again', function () { load(at); });
    acts.appendChild(go); acts.appendChild(skip); acts.appendChild(again);
    var sum = el('p', 'ask-sum');
    sum.hidden = true;
    stage.appendChild(sum);

    function arrows(ans) {
      return ORDER.filter(function (k) { return ans.indexOf(k) > -1; }).map(function (k) { return ARROW[k]; }).join('/');
    }

    function reveal(checked) {
      var hits = 0, name = shocks[at].getAttribute('data-name');
      checked = checked && !quiet;
      cells.forEach(function (c) {
        var pick = c.seg.get();
        var ok = pick !== null && c.ans.indexOf(pick) > -1;
        var lead = arrows(c.ans) + '.';
        if (ok) hits++;
        if (checked && pick !== null) lead = (ok ? 'Yes, ' : 'Not quite: ') + lead;
        c.seg.lock(true);
        c.seg.mark(c.ans, checked && !ok ? pick : null);
        c.note.innerHTML = '<b class="ask-verdict ' + (checked && pick !== null && !ok ? 'no' : 'ok') + '">' + lead + '</b> ' + c.why;
        c.note.hidden = false;
      });
      sum.innerHTML = checked
        ? (hits === cells.length
          ? '<b class="ask-verdict ok">All six match the grid.</b> Pick another shock type above to try its row.'
          : '<b class="ask-verdict no">' + hits + ' of ' + cells.length + ' match the grid.</b> The reason sits beside each variable. Pick another shock type above to try its row.')
        : 'This is the ' + name + ' row as the grid records it. Pick another shock type above to try its row.';
      sum.hidden = false;
      go.hidden = skip.hidden = true;
      again.hidden = false;
      say(sum.textContent);
    }

    function load(i) {
      at = i;
      tabBtns.forEach(function (b, k) { b.setAttribute('aria-pressed', k === i ? 'true' : 'false'); });
      grid.innerHTML = '';
      cells = list(shocks[i], 'li').map(function (li) {
        var name = li.getAttribute('data-var');
        var cell = el('div', 'ask-cell');
        var note = el('p', 'ask-note');
        var seg = segment(id + '-' + name, name, [
          ['up', ARROW.up, name + ' ' + WORD.up],
          ['eq', ARROW.eq, name + ' ' + WORD.eq],
          ['dn', ARROW.dn, name + ' ' + WORD.dn]
        ]);
        seg.node.classList.add('ask-seg-arrows');
        cell.appendChild(el('span', 'ask-var v-' + name.toLowerCase(), name));
        cell.appendChild(seg.node);
        note.hidden = true;
        cell.appendChild(note);
        grid.appendChild(cell);
        return { seg: seg, note: note, ans: li.getAttribute('data-ans').split(' '), why: li.querySelector('span').innerHTML };
      });
      sum.hidden = true;
      go.hidden = skip.hidden = false;
      again.hidden = true;
      say('');
    }

    shocks.forEach(function (sh, i) { if (sh.hasAttribute('data-first')) at = i; });
    load(at);
  }

  /* ---------- 4. Tracings ---------- */

  /* Schematic pressure tracings drawn from simple functions, for questions that
     ask the reader to read a trace. They are teaching sketches and not patient
     recordings. u is the fraction of one cardiac cycle, starting at the QRS. */
  function ease(k) { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); }
  function bump(u, c, w) { var d = Math.abs(u - c); d = Math.min(d, 1 - d); return Math.exp(-d * d / (2 * w * w)); }
  /* Right ventricle: a sharp systolic peak, a fall to a low early diastolic pressure, then a climb as the chamber fills. */
  function rvWave(u, lo, edp, sys) {
    if (u < 0.05) return edp;
    if (u < 0.21) return edp + (sys - edp) * ease((u - 0.05) / 0.16);
    if (u < 0.42) return sys - (sys - lo) * ease((u - 0.21) / 0.21);
    return lo + (edp - lo) * (u - 0.42) / 0.58 + 1.1 * bump(u, 0.92, 0.03);
  }
  /* Pulmonary artery: the same systolic peak, a dicrotic notch, then a steady fall as blood runs off. */
  function paWave(u, dia, sys, notch) {
    var top = dia + 0.6, mid = dia + (sys - dia) * 0.5, v;
    if (u < 0.07) v = top - 0.6 * u / 0.07;
    else if (u < 0.22) v = dia + (sys - dia) * ease((u - 0.07) / 0.15);
    else if (u < 0.4) v = sys - (sys - mid) * ease((u - 0.22) / 0.18);
    else v = mid - (mid - top) * Math.pow((u - 0.4) / 0.6, 0.8);
    return v + notch * (bump(u, 0.46, 0.022) - 0.7 * bump(u, 0.405, 0.018));
  }
  /* Wedge: a low atrial trace with an a wave late in diastole and a v wave after the T wave. */
  function wedgeWave(u, mean) { return mean - 1.2 + 2.4 * bump(u, 0.9, 0.06) + 2.8 * bump(u, 0.45, 0.09); }
  function ecgWave(u) {
    var q = u < 0.02 ? u / 0.02 : u < 0.045 ? 1 - 1.25 * (u - 0.02) / 0.025 : u < 0.06 ? -0.25 * (0.06 - u) / 0.015 : 0;
    return q + 0.12 * bump(u, 0.86, 0.025) + 0.22 * bump(u, 0.3, 0.05);
  }
  function frac(x) { return x - Math.floor(x); }

  /* One set of axes. o: beats, max (mmHg), f(t in beats), ecg, title. Returns the scales. */
  function panel(root, x, y, w, h, o) {
    var eh = o.ecg ? 46 : 0, left = x + 34, right = x + w - 8, n = o.beats * 120, d = '', e = '', i, t, g;
    function X(t) { return left + t / o.beats * (right - left); }
    function Y(p) { return y + h - 8 - p / o.max * (h - eh - 22); }
    for (g = 0; g <= o.max; g += 10) {
      svg('line', { x1: left, x2: right, y1: Y(g), y2: Y(g), 'class': 'grid' }, root);
      svg('text', { x: left - 6, y: Y(g) + 4, 'text-anchor': 'end', 'class': 'tick' }, root, g);
    }
    if (o.band) for (i = 0; i < o.beats; i++) svg('rect', { x: X(i + 0.8), y: Y(o.max), width: X(i + 1) - X(i + 0.8), height: Y(0) - Y(o.max), 'class': 'band' }, root);
    for (i = 0; i <= n; i++) {
      t = o.beats * i / n;
      d += (i ? 'L' : 'M') + X(t).toFixed(1) + ' ' + Y(o.f(t)).toFixed(1);
      if (o.ecg) e += (i ? 'L' : 'M') + X(t).toFixed(1) + ' ' + (y + eh - 6 - 18 * ecgWave(frac(t))).toFixed(1);
    }
    if (o.ecg) svg('path', { d: e, 'class': 'ecg' }, root);
    svg('path', { d: d, 'class': 'p' }, root);
    if (o.title) svg('text', { x: left + 2, y: y + 11, 'class': 'ttl' }, root, o.title);
    return { X: X, Y: Y };
  }
  function dot(root, x, y, letter) {
    var g = svg('g', { 'class': 'mark' }, root);
    svg('circle', { cx: x, cy: y, r: 11 }, g);
    svg('text', { x: x, y: y + 4.5 }, g, letter);
    return g;
  }

  /* Each builder draws into root and returns the elements that stand for options, by option index. */
  var TRACE = {
    /* The tip crosses the pulmonic valve: three right ventricular beats, then three pulmonary artery beats. */
    advance: {
      h: 200,
      alt: 'A pressure tracing. For three beats the pressure swings between about 5 and 25 mmHg. From the dashed line on, it swings between about 10 and 25 mmHg and shows a notch on the way down.',
      draw: function (root) {
        var a = panel(root, 0, 0, 560, 200, { beats: 6, max: 30, f: function (t) { return t < 3 ? rvWave(frac(t), 2, 5, 25) : paWave(frac(t), 10, 25, 1.6); } });
        svg('line', { x1: a.X(3), x2: a.X(3), y1: a.Y(30), y2: a.Y(0), 'class': 'cue' }, root);
        return [];
      }
    },
    /* Same systolic pressure, opposite behavior at the end of diastole. Trace 1 is the pulmonary artery, trace 2 the right ventricle. */
    pair: {
      h: 246,
      alt: 'Two pressure tracings, each under an ECG, with the last part of diastole shaded. In trace 1 the pressure falls through the shaded band. In trace 2 it climbs through the shaded band.',
      draw: function (root) {
        var out = [];
        panel(root, 0, 0, 280, 246, { beats: 2.5, max: 30, ecg: true, band: true, title: 'Trace 1', f: function (t) { return paWave(frac(t), 12, 25, 0.35); } });
        panel(root, 280, 0, 280, 246, { beats: 2.5, max: 30, ecg: true, band: true, title: 'Trace 2', f: function (t) { return rvWave(frac(t), 7, 13, 25); } });
        out.push(svg('rect', { x: 1, y: 1, width: 278, height: 244, rx: 7, 'class': 'hit' }, root));
        out.push(svg('rect', { x: 281, y: 1, width: 278, height: 244, rx: 7, 'class': 'hit' }, root));
        return out;
      }
    },
    /* A wedge trace in a spontaneously breathing patient: each inspiration pulls the trace down. */
    resp: {
      h: 210,
      alt: 'A wedge tracing over three spontaneous breaths. The trace runs level near 12 mmHg and dips by about 6 mmHg with each inspiration. Point A is on the level part just before a dip, point B is at the bottom of a dip, and the dashed line C is the average.',
      draw: function (root) {
        var T = 4.67, t0 = 1.3, sum = 0, i, mean;
        function f(t) { var ph = frac((t - t0) / T); return wedgeWave(frac(t), 12) - 6 * (ph < 0.36 ? Math.pow(Math.sin(Math.PI * ph / 0.36), 2) : 0); }
        var a = panel(root, 0, 0, 560, 210, { beats: 14, max: 20, f: f });
        for (i = 0; i < 1400; i++) sum += f(i / 100);
        mean = sum / 1400;
        svg('line', { x1: a.X(0), x2: a.X(14), y1: a.Y(mean), y2: a.Y(mean), 'class': 'cue' }, root);
        return [
          dot(root, a.X(t0 + T - 0.45), a.Y(12) - 30, 'A'),
          dot(root, a.X(t0 + T + 0.18 * T), a.Y(6) + 26, 'B'),
          dot(root, a.X(13.35), a.Y(mean) + 19, 'C')
        ];
      }
    }
  };

  function tracing(box, pick) {
    var spec = TRACE[box.getAttribute('data-trace')];
    var fig = el('div', 'ask-fig');
    var root = svg('svg', { viewBox: '0 0 560 ' + spec.h, 'class': 'ask-trace', role: 'img', 'aria-label': spec.alt }, fig);
    var marks = spec.draw(root);
    marks.forEach(function (m, i) { m.addEventListener('click', function () { pick(i); }); });
    fig.appendChild(el('p', 'ask-figcap', 'Schematic tracing in mmHg, drawn for HemoSim.' + (marks.length ? ' You can also choose by selecting a point or a trace.' : '')));
    box.insertBefore(fig, box.querySelector('.ask-opts'));
    return marks;
  }

  function start() {
    list(document, '.ask').forEach(function (box) {
      try {
        if (box.classList.contains('ask-choice')) choice(box);
        else if (box.classList.contains('ask-curves')) curves(box);
        else if (box.classList.contains('ask-row')) row(box);
        else return;
        box.classList.add('ask-on');
      } catch (e) {
        if (window.console) console.error(e);
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
