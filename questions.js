/* Interactive questions. Prototype in N5, 2026-12-23.
   Each question is written as plain HTML in its page and enhanced here, so a
   page still reads correctly if this script never runs: every answer and its
   explanation is ordinary text. Three formats:
     div.ask.ask-choice   predict first, then reveal
     div.ask.ask-curves   move the venous return and cardiac function curves
     div.ask.ask-row      fill in one row of the shock-type grid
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
    var skip;
    list(box, '.ask-opts > li').forEach(function (li) {
      var opt = li.querySelector('.ask-opt');
      var fb = li.querySelector('.ask-fb');
      var right = li.hasAttribute('data-correct');
      var btn = button('ask-btn', opt.innerHTML, function () {
        li.classList.add(right ? 'is-right' : 'is-wrong');
        fb.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        say(fb.textContent);
        if (right) skip.hidden = true;
      });
      btn.setAttribute('aria-expanded', 'false');
      li.replaceChild(btn, opt);
      fb.insertBefore(el('b', 'ask-verdict ' + (right ? 'ok' : 'no'), right ? 'Correct. ' : 'Not quite. '), fb.firstChild);
      fb.hidden = true;
    });
    skip = button('ask-link', 'Show me the answer', function () {
      box.querySelector('.ask-opts > li[data-correct] .ask-btn').click();
    });
    box.appendChild(skip);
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
    var go = button('ask-go', 'Check my prediction', function () { reveal(true); });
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
      groups.forEach(function (G) {
        var ok = sel[G.key] === truth[G.key];
        var fb = sc.querySelector('.ask-fb[data-for="' + G.key + '"]');
        if (ok) hits++;
        if (!checked) G.seg.set(truth[G.key]);
        G.seg.lock(true);
        G.seg.mark([truth[G.key]], checked && !ok ? sel[G.key] : null);
        G.note.innerHTML = (checked ? '<b class="ask-verdict ' + (ok ? 'ok' : 'no') + '">' + (ok ? 'Yes. ' : 'Not quite. ') + '</b>' : '') + fb.innerHTML;
        G.note.hidden = false;
      });
      /* Walk to the true position one move at a time: position, then slope, then the cardiac function curve. */
      [{ pms: end.pms, rv: from.rv, cmax: from.cmax }, { pms: end.pms, rv: end.rv, cmax: from.cmax }, end].forEach(function (p) {
        if (!same(p, last)) { steps.push(p); last = p; }
      });
      g.to(steps, 520);
      describe(end);
      readout.innerHTML = 'The curves give <b>' + shown(end) + '</b>.';
      sum.innerHTML = (checked ? '<b class="ask-verdict ' + (hits === 3 ? 'ok' : 'no') + '">' + (hits === 3 ? 'That is the shift. ' : 'Not quite. The notes beside each curve say why. ') + '</b>' : '') + sc.querySelector('.ask-sumtext').innerHTML;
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
    var go = button('ask-go', 'Check my row', function () { reveal(true); });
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
