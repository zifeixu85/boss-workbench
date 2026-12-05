/* 搭建确认页：四步（核对 → 放什么 → 配色 → 使用方式与确认），确认后把结果交回 Codex。 */
(function () {
  'use strict';
  var esc = window.Previews.esc;
  var $ = function (id) { return document.getElementById(id); };
  var GROUP_ORDER = ['首页', '每天用', '生意', '内容', '资料'];
  var STATUS = { recommended: ['t-rec', '推荐'], optional: ['t-opt', '可选'], lacking: ['t-lack', '资料不够'], later: ['t-later', '稍后接数据'] };
  var LOCKED = ['t-req', '必选'];
  var NEXT_LABEL = ['都对，下一步', '下一步：挑配色', '下一步', '确认，存好我的选择'];
  // 确认后老板回 Codex 发的那句话；SKILL.md、搭建步骤.md 里 AI 打开确认页时说的是同一句
  var SAY = '确认好了，接着搭工作台';
  var PRESETS = window.BossThemes || { default: 'jade', legacy: {}, themes: [] };

  var rec = null;
  // 这一页是哪次启动的确认页（外测 B5）：交上去、心跳时对一下，对不上或断开就算过期，不再给复制
  var RUN = null;
  var EXPIRED = '这一页已过期，请回 Codex 说“重新打开确认页”';
  var expired = false;
  var state = { step: 0, fixes: {}, wants: {}, mods: {}, active: null, theme: null, look: 'light', boot: null, view: null, mode: 'manual', autostart: false };

  /* ---------- 读取推荐 ---------- */
  function load() {
    return fetch('/api/recommendations', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
      .catch(function () { return fetch('../example/recommendations.json').then(function (r) { if (!r.ok) throw new Error(); return r.json(); }); });
  }

  function init(data) {
    rec = data;
    RUN = data.run_id || null;
    (rec.wants || []).forEach(function (w) { state.wants[w.id] = !!w.selected; });
    (rec.modules || []).forEach(function (m) { state.mods[m.id] = !!m.selected || !!m.locked; });
    var firstRec = (rec.modules || [])[0];
    state.active = firstRec ? firstRec.id : null;
    var oldTheme = (PRESETS.legacy || {})[rec.theme];
    state.look = (oldTheme && oldTheme.appearance) || (rec.appearance === 'dark' ? 'dark' : 'light'); // 默认浅色；旧推荐写了 night 的，按松石 + 深色
    rec._themes = themeList();
    var t = rec._themes.filter(function (x) { return x.recommended; })[0] || rec._themes[0];
    state.theme = t ? t.id : null;
    // 推荐中的时间、auto 文案和旧结果都不构成自动运行授权；新一轮从手动开始。
    state.view = rec.schedule && rec.schedule.view.default;
    if (!Object.prototype.hasOwnProperty.call(VIEW, state.view)) state.view = '0830';
    $('logo').textContent = (rec.boss.call || '工').slice(0, 1);
    $('loading').hidden = true;
    $('footbar').hidden = false;
    renderRead(); renderPick(); renderThemes(); renderFinal();
    go(0);
  }

  /* ---------- 公共 ---------- */
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }
  // 重画一块以后把焦点放回刚才那个按钮，键盘用户不用从页面开头重新按 Tab
  function refocus(sel) { var el = document.querySelector(sel); if (el) el.focus({ preventScroll: true }); }
  function attr(name, value) { return '[' + name + '="' + (window.CSS && CSS.escape ? CSS.escape(value) : value) + '"]'; }
  // 必选的标“必选”；它要是还要接数据、资料不够，后面再跟一个状态标签
  function tags(m) {
    var st = STATUS[m.status] || STATUS.optional;
    var tag = function (x) { return '<span class="tag ' + x[0] + '">' + x[1] + '</span>'; };
    if (!m.locked) return tag(st);
    return tag(LOCKED) + (m.status === 'later' || m.status === 'lacking' ? tag(st) : '');
  }
  function selectedMods() { return rec.modules.filter(function (m) { return state.mods[m.id]; }); }
  function themeObj() { return rec._themes.filter(function (t) { return t.id === state.theme; })[0] || rec._themes[0]; }

  /* ---------- 配色预设（themes.js，和工作台模板同一份） ---------- */
  // 一套配色在浅色或深色下给预览用的值：颜色，加上圆角、阴影、字体（选一套不只是换颜色）
  function paletteOf(p, look) {
    var k = p[look] || p.light, st = p.style || {};
    return { background: k.background, sidebar: k.sidebar, sidebarFg: k['sidebar-foreground'], card: k.card, primary: k.primary, primaryFg: k['primary-foreground'],
      fg: k.foreground, muted: k['muted-foreground'], border: k.border, accent: k.accent, accentFg: k['accent-foreground'], dark: look === 'dark',
      radius: st.radius, shadow: k.shadow && k.shadow.paper, shadowFloat: k.shadow && k.shadow.float, tracking: st.tracking,
      font: st.font === 'mono' && PRESETS.fonts ? PRESETS.fonts.mono : null };
  }
  // 推荐哪一套：rec.theme（新写法，只写一个编号）；旧推荐 themes 里标了 recommended 的；旧编号（wood 这些）换成新的
  function recommendedTheme() {
    var marked = (rec.themes || []).filter(function (x) { return x && (x.recommended || typeof x === 'string'); })[0];
    var id = rec.theme || (marked && (marked.id || marked)) || PRESETS.default;
    var old = (PRESETS.legacy || {})[id];
    return old ? old.theme || old : id;
  }
  function themeList() {
    // 以前的推荐自己写了整套颜色（palette）：照旧用它写的那几套
    var own = (rec.themes || []).filter(function (x) { return x && x.palette; });
    if (own.length) return own;
    var pick = recommendedTheme();
    return PRESETS.themes.map(function (p) {
      return { id: p.id, name: p.name, recommended: p.id === pick, preset: p, palette: paletteOf(p, state.look) };
    });
  }
  // 浅色 / 深色换了：每套的预览颜色跟着换
  function setLook(look) {
    state.look = look === 'dark' ? 'dark' : 'light';
    rec._themes.forEach(function (t) { if (t.preset) t.palette = paletteOf(t.preset, state.look); });
  }
  function dots(p) { return [p.background, p.primary, p.accent, p.fg].map(function (c) { return '<i style="background:' + esc(c) + '"></i>'; }).join(''); }
  function srcChips(arr) { return (arr && arr.length) ? '<div class="src">' + arr.map(function (s) { return '<code>' + esc(s) + '</code>'; }).join('') + '</div>' : ''; }

  function go(n) {
    state.step = n;
    document.querySelectorAll('.step').forEach(function (s) { s.hidden = Number(s.dataset.step) !== n; });
    document.querySelectorAll('#stepper li').forEach(function (li) {
      var i = Number(li.dataset.step);
      li.classList.toggle('on', i === n); li.classList.toggle('done', i < n);
    });
    $('progress').style.width = Math.min(100, (n / 4) * 100) + '%';
    $('back').hidden = n === 0 || n === 4;
    $('next').hidden = n === 4;
    $('next').textContent = NEXT_LABEL[n] || '下一步';
    $('footbar').hidden = n === 4;
    if (n === 1) renderDetail();
    if (n === 2) renderThemes();
    if (n === 3) renderFinal();
    updateSum();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    $('main').focus({ preventScroll: true });
  }

  function updateSum() {
    var s = '';
    if (state.step === 0) s = '改了 <b>' + Object.keys(state.fixes).length + '</b> 处';
    if (state.step === 1) s = '放进 <b>' + selectedMods().length + '</b> 个模块';
    if (state.step === 2) s = '配色：<b>' + esc(themeObj().name) + '</b>' + (state.look === 'dark' ? ' · 深色' : '');
    if (state.step === 3) { var p = plan(); s = esc(p.title) + (state.mode === 'manual' ? '' : ' · ' + (state.autostart ? '开机自启' : '不自启')); }
    $('footSum').innerHTML = s;
  }

  /* ---------- 第一步：核对 ---------- */
  // 老板改过的一块：改后的句子标出来，下面一行灰色小字划掉改前的说法（只截出改动的那一段，前后各带几个字）
  var CTX = 10;
  function fixedHtml(before, after) {
    var a = Array.from(before), b = Array.from(after), p = 0, s = 0, word = /[0-9A-Za-z]/;
    while (p < a.length && p < b.length && a[p] === b[p]) p++;
    // 不把一个数字或英文词从中间劈开（“10/20”改成“10/24”时整段标出来）
    while (p > 0 && word.test(a[p - 1]) && (word.test(a[p] || '') || word.test(b[p] || ''))) p--;
    while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
    while (s > 0 && word.test(a[a.length - s]) && (word.test(a[a.length - s - 1] || '') || word.test(b[b.length - s - 1] || ''))) s--;
    var head = a.slice(0, p).join(''), tail = a.slice(a.length - s).join('');
    var gone = a.slice(p, a.length - s).join(''), added = b.slice(p, b.length - s).join('');
    var mark = function (str, tag) { // 空格留在标记外面，划线和底色只盖住字
      var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(str);
      return esc(m[1]) + (m[2] ? '<' + tag + '>' + esc(m[2]) + '</' + tag + '>' : '') + esc(m[3]);
    };
    var hb = Array.from(head), ta = Array.from(tail);
    // 前后各带几个字，碰到句号就停，读起来是半句完整的话
    var STOP = '。；！？\n';
    var near = hb.slice(-CTX), cut = -1, end = -1;
    near.forEach(function (ch, i) { if (STOP.indexOf(ch) >= 0) cut = i; });
    var ctxHead = (cut >= 0 ? '' : hb.length > CTX ? '…' : '') + near.slice(cut + 1).join('');
    var after = ta.slice(0, CTX);
    after.some(function (ch, i) { if (STOP.indexOf(ch) >= 0) { end = i; return true; } return false; });
    var ctxTail = end >= 0 ? after.slice(0, end + 1).join('') : after.join('') + (ta.length > CTX ? '…' : '');
    return '<div class="px">' + esc(head) + mark(added, 'ins') + esc(tail) + '</div>' +
      '<div class="was"><span class="was-k">改前</span>' + (gone.trim() ? esc(ctxHead) + mark(gone, 'del') + esc(ctxTail) : esc(ctxHead + ctxTail) + '（标出的那段是新加的）') + '</div>';
  }

  function renderRead() {
    $('h0').textContent = rec.boss.call + '，先看看我读懂的你';
    $('profile').innerHTML = rec.profile.map(function (p) {
      var fixed = state.fixes[p.id] != null;
      return '<div class="prow' + (fixed ? ' fixed' : '') + '" data-id="' + esc(p.id) + '">' +
        '<div class="pt">' + esc(p.title) + '</div><div>' + (fixed ? fixedHtml(p.text, state.fixes[p.id]) : '<div class="px">' + esc(p.text) + '</div>') + srcChips(p.sources) + '</div>' +
        '<button type="button" class="btn sm ghost edit" data-edit="' + esc(p.id) + '">改一下</button></div>';
    }).join('');
    $('notes').innerHTML = (rec.notes || []).length ? '<h2 style="font-size:15px;font-weight:600;margin:6px 0 2px">我注意到的</h2>' + rec.notes.map(function (n) {
      return '<div class="note' + (n.level === 'warn' ? ' warn' : '') + '"><span class="ic">' + (n.level === 'warn' ? '!' : 'i') + '</span><div><p>' + esc(n.text) + '</p>' + srcChips(n.sources) + '</div></div>';
    }).join('') : '';
    if (!rec.kb) {
      // 空白起步：复述来自刚才的对话，不是知识库
      $('lead0').textContent = '下面是你刚才在对话里说的、跟搭工作台有关的内容。哪句不对，点“改一下”直接改；都对就点下一步。';
      $('readSide').innerHTML = '<h2>还没有知识库</h2><p class="quiet">这次先搭一个空白的工作台：上面两块是你刚才在对话里说的。客户、项目可以边用边录。</p>' +
        '<div class="safe">以后建好知识库，对 Codex 说“工作台接上我的知识库”，客户和项目会对上，不用重搭。</div>';
      return;
    }
    var kb = rec.kb;
    $('readSide').innerHTML = '<h2>资料概览</h2><div class="big">' + esc(kb.files || '—') + '<small>个文件</small></div>' +
      (kb.layers ? '<ul>' + kb.layers.map(function (l) { return '<li><span>' + esc(l.name) + '</span><span>' + esc(l.count) + '</span></li>'; }).join('') + '</ul>' : '') +
      '<p class="quiet">从 <code>' + esc(kb.entry || 'AGENTS.md') + '</code> 读起；每条复述的出处写在左边。</p>' +
      '<div class="safe">你的资料原文不改：工作台的程序和数据另放在“工作台”文件夹，入口 AGENTS.md 里只加一小段“工作台在哪”（先问过你）。</div>';
  }

  $('profile').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    var row = b.closest('.prow'), id = row.dataset.id;
    var item = rec.profile.filter(function (p) { return p.id === id; })[0];
    if (b.dataset.edit) {
      row.classList.add('editing');
      var cur = state.fixes[id] != null ? state.fixes[id] : item.text;
      row.children[1].innerHTML = '<textarea aria-label="改成什么">' + esc(cur) + '</textarea><div class="ed-acts"><button type="button" class="btn sm pri" data-save="1">保存</button><button type="button" class="btn sm" data-cancel="1">取消</button></div>';
      row.querySelector('textarea').focus();
      b.hidden = true;
    } else if (b.dataset.save) {
      var v = row.querySelector('textarea').value.trim();
      if (v && v !== item.text) { state.fixes[id] = v; toast('记下了，搭的时候按你改的来'); } else delete state.fixes[id];
      renderRead(); updateSum(); refocus('#profile ' + attr('data-edit', id));
    } else if (b.dataset.cancel) { renderRead(); refocus('#profile ' + attr('data-edit', id)); }
  });

  /* ---------- 第二步：放什么 ---------- */
  function renderPick() {
    $('wantsBox').hidden = !(rec.wants || []).length; // 没写“最想先看到”的选项，就不显示这一行
    $('wants').innerHTML = (rec.wants || []).map(function (w) {
      return '<button type="button" class="chip" aria-pressed="' + !!state.wants[w.id] + '" data-want="' + esc(w.id) + '">' + esc(w.label) + '</button>';
    }).join('');
    var groups = {};
    rec.modules.forEach(function (m) { (groups[m.group] = groups[m.group] || []).push(m); });
    var order = GROUP_ORDER.concat(Object.keys(groups).filter(function (g) { return GROUP_ORDER.indexOf(g) < 0; }));
    $('modList').innerHTML = order.filter(function (g) { return groups[g]; }).map(function (g) {
      return '<div class="grp"><h3>' + esc(g) + '</h3><div class="grp-items">' + groups[g].map(function (m) {
        var on = !!state.mods[m.id];
        return '<div class="mrow' + (on ? ' on' : '') + (m.locked ? ' locked' : '') + (state.active === m.id ? ' active' : '') + '" role="option" tabindex="0" aria-selected="' + (state.active === m.id) + '" data-mod="' + esc(m.id) + '">' +
          '<button type="button" class="box" role="checkbox" aria-checked="' + on + '"' + (m.locked ? ' aria-disabled="true" title="必选，不能取消"' : '') + ' aria-label="' + esc(m.name) + (m.locked ? '（必选）' : '') + '" data-toggle="' + esc(m.id) + '"></button>' +
          '<div><div class="mt">' + esc(m.name) + tags(m) + '</div><div class="mw">' + esc(m.why) + '</div></div></div>';
      }).join('') + '</div></div>';
    }).join('') + '<label class="custom"><span>还想要别的？用一句话说</span><input id="customReq" type="text" placeholder="例如：门店会员生日提醒" value="' + esc(state.custom || '') + '"></label>';
    $('customReq').addEventListener('input', function (e) { state.custom = e.target.value; });
  }

  function renderDetail() {
    var m = rec.modules.filter(function (x) { return x.id === state.active; })[0];
    if (!m) { $('modDetail').innerHTML = ''; return; }
    var on = !!state.mods[m.id];
    var ribbon = m.status === 'later' ? '<div class="ribbon">这个模块要接数据，下面是接上以后的样子；先把框架搭好，稍后接上。' + (m.needs ? '要用到：' + esc(m.needs) + '。' : '') + '</div>' :
      m.status === 'lacking' ? '<div class="ribbon lack">现在资料不够，搭出来会是空的。' + (m.needs ? '需要：' + esc(m.needs) + '。' : '') + '</div>' : '';
    $('modDetail').innerHTML = '<div class="md-head"><h2>' + esc(m.name) + '</h2>' + tags(m) +
      (m.locked ? '<span class="quiet toggle">必选，一定放进来</span>' : '<button type="button" class="btn ' + (on ? '' : 'pri') + ' toggle" data-toggle="' + esc(m.id) + '">' + (on ? '不放这个' : '放进工作台') + '</button>') + '</div>' +
      '<p class="md-why">' + esc(m.why) + '</p>' + (m.note ? '<p class="md-note">' + esc(m.note) + '</p>' : '') +
      (m.uses && m.uses.length ? '<div class="md-uses">' + m.uses.map(function (u) { return '<span>用到你的 ' + esc(u) + '</span>'; }).join('') + '</div>' : '') + ribbon +
      window.Previews.render(m, selectedMods().concat(on ? [] : [m]), themeObj(), { boss: rec.boss.call });
  }

  function toggleMod(id) {
    var m = rec.modules.filter(function (x) { return x.id === id; })[0];
    if (!m || m.locked) return;
    state.mods[id] = !state.mods[id];
    if (state.mods[id] && m.status === 'lacking') toast('资料不够，搭出来先是空的；补资料后自动有内容');
    state.active = id;
    renderPick(); renderDetail(); updateSum();
  }

  $('modList').addEventListener('click', function (e) {
    var t = e.target.closest('[data-toggle]');
    if (t) { var tid = t.dataset.toggle; toggleMod(tid); refocus('#modList ' + attr('data-toggle', tid)); return; }
    var row = e.target.closest('[data-mod]');
    if (row) { state.active = row.dataset.mod; renderPick(); renderDetail(); showDetail(); }
  });
  // 列表跟着整页滚：点了下面的模块，右边说明的开头已经滚出窗口时，把它带回来
  function showDetail() {
    var d = $('modDetail');
    if (!d || typeof d.getBoundingClientRect !== 'function') return;
    var top = d.getBoundingClientRect().top;
    if (top < 60 || top > window.innerHeight - 120) d.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
  $('modList').addEventListener('keydown', function (e) {
    // 勾选框是按钮，Enter / 空格交给按钮自己（勾上或勾掉）；只有落在整行上时才是“看这个模块”
    if (e.target.closest('button, input')) return;
    var row = e.target.closest('[data-mod]');
    if (!row || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault(); state.active = row.dataset.mod; renderPick(); renderDetail();
    refocus('#modList ' + attr('data-mod', state.active));
  });
  $('modDetail').addEventListener('click', function (e) {
    var t = e.target.closest('[data-toggle]');
    if (t) { toggleMod(t.dataset.toggle); refocus('#modDetail [data-toggle]'); }
  });
  $('wants').addEventListener('click', function (e) {
    var c = e.target.closest('[data-want]'); if (!c) return;
    var id = c.dataset.want; state.wants[id] = !state.wants[id];
    var w = rec.wants.filter(function (x) { return x.id === id; })[0];
    if (state.wants[id] && w && w.module && !state.mods[w.module]) {
      state.mods[w.module] = true; state.active = w.module;
      var m = rec.modules.filter(function (x) { return x.id === w.module; })[0];
      if (m) toast('已把“' + m.name + '”放进来');
    }
    renderPick(); renderDetail(); updateSum(); refocus('#wants ' + attr('data-want', id));
  });

  /* ---------- 第三步：配色 ---------- */
  // 像 tweakcn 那样：上面浅色 / 深色，左边一列（四个色点 + 预设原名），点一下右边马上换成那套的样子（颜色、圆角、阴影一起换）
  function renderThemes() {
    var home = rec.modules.filter(function (m) { return m.id === 'today'; })[0] || rec.modules[0];
    var list = rec._themes;
    $('themeCount').textContent = String(list.length);
    $('looks').innerHTML = [['light', '浅色'], ['dark', '深色']].map(function (l) {
      return '<button type="button" class="chip" role="radio" aria-checked="' + (state.look === l[0]) + '" data-look="' + l[0] + '">' + l[1] + '</button>';
    }).join('');
    $('looks').hidden = !list.some(function (t) { return t.preset; });
    $('themes').innerHTML = list.map(function (t) {
      var on = state.theme === t.id;
      return '<button type="button" class="trow" role="radio" aria-checked="' + on + '" tabindex="' + (on ? 0 : -1) + '" data-theme="' + esc(t.id) + '">' +
        '<span class="dots" aria-hidden="true">' + dots(t.palette) + '</span>' +
        '<span class="tn"><b>' + esc(t.name) + (t.recommended ? ' <span class="tag t-rec">推荐</span>' : '') + '</b></span></button>';
    }).join('');
    var t = themeObj();
    $('themePreview').innerHTML = window.Previews.render(home, selectedMods(), t, { boss: rec.boss.call });
  }
  function pickTheme(id) { state.theme = id; renderThemes(); updateSum(); refocus('#themes ' + attr('data-theme', id)); }
  $('themes').addEventListener('click', function (e) {
    var b = e.target.closest('[data-theme]'); if (!b) return;
    pickTheme(b.dataset.theme);
  });
  $('looks').addEventListener('click', function (e) {
    var b = e.target.closest('[data-look]'); if (!b) return;
    setLook(b.dataset.look); renderThemes(); updateSum(); refocus('#looks ' + attr('data-look', state.look));
  });
  // 上下方向键换一套（单选组的习惯用法）
  $('themes').addEventListener('keydown', function (e) {
    var keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    if (!keys[e.key]) return;
    e.preventDefault();
    var ids = rec._themes.map(function (t) { return t.id; });
    var i = (ids.indexOf(state.theme) + keys[e.key] + ids.length) % ids.length;
    pickTheme(ids[i]);
  });

  /* ---------- 第四步：使用方式与确认 ---------- */
  var VIEW = { boot: null, '0830': '08:30', '0900': '09:00', '1130': '11:30' };
  function plan() {
    if (state.mode === 'manual') return { prepare: null, notify: null, title: '手动打开、不提醒、不自启', text: '需要时手动启动并打开工作台；提醒总开关关闭，不创建开机自启或 AI 定时任务。以后想开提醒，可以再改。' };
    var notify = VIEW[state.view];
    var runtime = state.autostart ? '已选择开机自启：登录后启动工作台服务。' : '不设开机自启：需要你手动启动工作台服务。';
    return { prepare: null, notify: notify, title: notify ? '每天 ' + notify + ' 提醒你看' : '服务启动 5 分钟后提醒你看', text: runtime + '只有电脑开着、未睡眠且工作台服务正在运行才会提醒；关闭网页后可能使用电脑系统通知。不会自动生成 AI 定时任务。' };
  }

  // 旧推荐的 auto 可能写着“都开”，只展示导航和数据位置，不沿用提醒/自启建议。
  function displayAuto() { return (rec.auto || []).filter(function (a) { return a.label === '导航' || a.label === '数据位置' || a.label === '数据放哪'; }); }

  function radioChips(q, key) {
    return '<h2>' + esc(q.question) + '</h2>' + (q.hint ? '<p class="hint">' + esc(q.hint) + '</p>' : '') +
      '<div class="chips" role="radiogroup">' + q.options.map(function (o) {
        return '<button type="button" class="chip" role="radio" aria-checked="' + (state[key] === o.id) + '" data-' + key + '="' + esc(o.id) + '">' + esc(o.label) + '</button>';
      }).join('') + '</div>';
  }

  function renderFinal() {
    $('qMode').innerHTML = radioChips({ question: '平时怎么用？', options: [
      { id: 'manual', label: '手动打开、不提醒、不自启' },
      { id: 'reminders', label: '开启提醒' }
    ] }, 'mode');
    $('qView').hidden = state.mode === 'manual';
    $('qAutostart').hidden = state.mode === 'manual';
    $('qView').innerHTML = radioChips({ question: '什么时候提醒看汇总？', options: [
      { id: 'boot', label: '服务启动 5 分钟后' }, { id: '0830', label: '8:30' },
      { id: '0900', label: '9:00' }, { id: '1130', label: '11:30' }
    ] }, 'view');
    $('qAutostart').innerHTML = '<h2>要让工作台随开机自动启动吗？</h2><p class="hint">开启提醒不等于开机自启。默认由你手动启动服务。</p><div class="chips" role="radiogroup">' +
      '<button type="button" class="chip" role="radio" aria-checked="' + !state.autostart + '" data-autostart="off">不自启，我手动启动</button>' +
      '<button type="button" class="chip" role="radio" aria-checked="' + state.autostart + '" data-autostart="on">开机自动启动</button></div>';
    var p = plan();
    $('plan').innerHTML = '<span>按你的选择</span><b>' + esc(p.title) + '</b><p>' + esc(p.text) + '</p>';
    $('auto').innerHTML = displayAuto().map(function (a) { return '<li><span><b>' + esc(a.label) + '</b>：' + esc(a.value) + '</span></li>'; }).join('');
    $('doneOpen').textContent = state.mode === 'manual'
      ? '装好以后，双击“启动工作台”就能打开，在 Codex 里说一句也行；你选了不提醒，不需要允许通知。'
      : '装好以后第一次打开工作台，点今日页顶上的“开启提醒”，浏览器问的时候点“允许”。';
    var t = themeObj();
    $('summary').innerHTML = selectedMods().map(function (m) { return '<span>' + esc(m.name) + '</span>'; }).join('') +
      (state.custom ? '<span>另外想要：' + esc(state.custom) + '</span>' : '') +
      '<span class="sw">' + dots(t.palette) + '配色：' + esc(t.name) + (state.look === 'dark' ? '（深色）' : '') + '</span>';
  }
  $('qMode').addEventListener('click', function (e) { var b = e.target.closest('[data-mode]'); if (b) { state.mode = b.dataset.mode; if (state.mode === 'manual') state.autostart = false; renderFinal(); updateSum(); refocus('#qMode ' + attr('data-mode', state.mode)); } });
  $('qAutostart').addEventListener('click', function (e) { var b = e.target.closest('[data-autostart]'); if (b && state.mode === 'reminders') { state.autostart = b.dataset.autostart === 'on'; renderFinal(); updateSum(); refocus('#qAutostart ' + attr('data-autostart', b.dataset.autostart)); } });
  $('qView').addEventListener('click', function (e) { var b = e.target.closest('[data-view]'); if (b) { state.view = b.dataset.view; renderFinal(); updateSum(); refocus('#qView ' + attr('data-view', state.view)); } });

  /* ---------- 确认 ---------- */
  function result() {
    var p = plan();
    return {
      schema: 'boss-workbench-confirm/2',
      status: 'confirmed',
      run_id: RUN,
      confirmed_at: new Date().toISOString(),
      boss: rec.boss,
      profile_fixes: Object.keys(state.fixes).map(function (id) {
        var item = rec.profile.filter(function (x) { return x.id === id; })[0];
        return { id: id, title: item ? item.title : id, text: state.fixes[id] };
      }),
      extra: $('extra').value.trim(),
      wants: (rec.wants || []).filter(function (w) { return state.wants[w.id]; }).map(function (w) { return w.label; }),
      modules: selectedMods().map(function (m) { return { id: m.id, name: m.name, status: m.status }; }),
      custom_request: (state.custom || '').trim(),
      theme: state.theme,
      appearance: state.look,
      schedule: { mode: state.mode, notifications_enabled: state.mode === 'reminders', autostart_enabled: state.autostart, boot: null, view: state.mode === 'manual' ? null : state.view, prepare_at: p.prepare, notify_at: p.notify, plan: p.title },
      auto: displayAuto()
    };
  }

  function submit() {
    if (expired) { showExpired(); return; }
    var btn = $('next'); btn.disabled = true; btn.textContent = '正在保存…';
    $('sendFail').hidden = true;
    var body = JSON.stringify(result());
    fetch('/api/result', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body })
      .then(function (r) {
        if (r.ok) return r.json();
        return r.json().catch(function () { return {}; }).then(function (b) { var e = new Error(b && b.error || ''); e.expired = r.status === 409 || !!(b && b.expired); e.status = r.status; throw e; });
      })
      .then(function (r) { showDone(r && r.path); })
      .catch(function (e) {
        if (location.protocol === 'file:') { showDone(null, '（演示页面：没有连着 Codex，选择没有真正保存。）'); return; }
        // 连不上（服务关了）或编号对不上：这一页过期了，不给复制，请老板重开
        if (!e || e.expired || !e.status) { showExpired(); return; }
        showSendFail(e.message || '没交上去，请再点一次“确认”');
      })
      .then(function () { btn.disabled = expired; btn.textContent = NEXT_LABEL[state.step] || '下一步'; });
  }

  // 存好了：Codex 不会自己接着做，请老板回 Codex 发一句话。给一句能一键复制的
  function showDone(path, demo) {
    $('sayText').textContent = SAY;
    $('savedAt').textContent = demo || ('你的选择已经存好' + (path ? '：' + path : '（工作台/搭建确认/result.json）') + '。');
    go(4);
    $('copySay').focus({ preventScroll: true });
  }
  $('copySay').addEventListener('click', function () { copyText(SAY, $('sayText'), '复制好了，回 Codex 粘贴发出去'); });

  function copyText(text, node, msg) {
    var done = function () { toast(msg); };
    var fallback = function () {
      try {
        if (node && node.select) node.select();
        else if (node && window.getSelection && document.createRange) { var r = document.createRange(); r.selectNodeContents(node); var sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); }
        document.execCommand('copy'); done();
      } catch (e) { toast('没复制上，手动选中这句话复制'); }
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  }

  // 交上去被拒（格式不对这类）：说清原因，页面还连着，改好再点
  function showSendFail(msg) {
    var box = $('sendFail');
    box.textContent = msg;
    box.hidden = false;
  }

  // 过期了（和 Codex 断开，或已经开了新的确认页）：不再给复制选择，旧页面的选择不能当新结果
  function showExpired() {
    expired = true;
    $('offline').textContent = EXPIRED;
    $('offline').hidden = false;
    var box = $('sendFail');
    box.textContent = EXPIRED;
    box.hidden = false;
    $('next').disabled = true;
  }

  // 页面开着时每分钟打个招呼，确认页服务就不会因为“没人用”自己关掉；连不上、或者服务已经换了一次启动，就是过期了
  function heartbeat() {
    if (location.protocol === 'file:' || state.step >= 4) return;
    fetch('/api/health', { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
      .then(function (h) { if (RUN && h && h.run_id && h.run_id !== RUN) throw new Error(); if (!expired) $('offline').hidden = true; })
      .catch(function () { showExpired(); });
  }
  setInterval(heartbeat, 60 * 1000);

  $('next').addEventListener('click', function () { if (state.step < 3) go(state.step + 1); else submit(); });
  $('back').addEventListener('click', function () { if (state.step > 0) go(state.step - 1); });

  load().then(init).catch(function () { $('loading').textContent = '没读到推荐内容。请回到 Codex，让它重新打开确认页。'; });

  // 演示截图用：?step=2&active=clients 直接打开某一步；还能加 theme=wood、edit=people（用 demo_fix 演示改一下）
  var q = new URLSearchParams(location.search);
  if (q.get('step')) {
    var wait = setInterval(function () {
      if (!rec) return; clearInterval(wait);
      if (q.get('active')) state.active = q.get('active');
      if (q.get('theme')) { var old = (PRESETS.legacy || {})[q.get('theme')]; state.theme = old ? old.theme : q.get('theme'); if (old && old.appearance) setLook(old.appearance); }
      if (q.get('look')) setLook(q.get('look'));
      if (q.get('edit')) {
        // 演示“改一下”：用 profile 里的 demo_fix 当老板改后的文字（只给演示截图用，正式流程不读这个字段）
        var demo = rec.profile.filter(function (p) { return p.id === q.get('edit'); })[0];
        if (demo) state.fixes[demo.id] = demo.demo_fix || demo.text + '（老板改过）';
      }
      renderRead(); renderPick(); go(Number(q.get('step')));
    }, 50);
  }
})();
