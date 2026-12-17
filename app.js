/* Crop & Phrases — web layer for the Capacitor iOS app (and browser preview).
   No frameworks, no build step: Capacitor copies this folder into the app. */

(function () {
  'use strict';

  var Cap = window.Capacitor || {};
  var Plugins = Cap.Plugins || {};
  var isNative = !!(Cap.isNativePlatform && Cap.isNativePlatform());

  function $(id) { return document.getElementById(id); }
  function el(tag, cls) { var n = document.createElement(tag); if (cls) n.className = cls; return n; }

  /* ------------------------------------------------------------------ */
  /* toast / haptics                                                     */
  /* ------------------------------------------------------------------ */

  var toastEl = $('toast');
  var toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    requestAnimationFrame(function () { toastEl.classList.add('is-on'); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('is-on');
      setTimeout(function () { toastEl.hidden = true; }, 220);
    }, 2100);
  }

  /* in-app confirm (window.confirm is unreliable inside WKWebView) */
  var confirmCb = null;
  function askConfirm(msg, onOk) {
    var wrap = $('confirm-sheet');
    if (!wrap) { if (window.confirm(msg)) onOk(); return; }
    $('confirm-msg').textContent = msg;
    confirmCb = onOk;
    wrap.hidden = false;
  }
  function closeConfirm() {
    var wrap = $('confirm-sheet');
    if (wrap) wrap.hidden = true;
    confirmCb = null;
  }
  (function () {
    var wrap = $('confirm-sheet');
    if (!wrap) return;
    $('confirm-cancel').addEventListener('click', closeConfirm);
    $('confirm-ok').addEventListener('click', function () {
      var cb = confirmCb;
      closeConfirm();
      if (cb) cb();
    });
    wrap.addEventListener('click', function (e) {
      if (e.target.getAttribute && e.target.getAttribute('data-close')) closeConfirm();
    });
  })();

  /* in-app text editor (window.prompt is unreliable inside WKWebView) */
  var textCb = null;
  function askText(title, value, onOk) {
    var wrap = $('text-sheet');
    if (!wrap) {
      var v = window.prompt(title, value);
      if (v !== null) onOk(v);
      return;
    }
    $('text-title').textContent = title;
    $('text-input').value = value || '';
    textCb = onOk;
    wrap.hidden = false;
    setTimeout(function () { $('text-input').focus(); }, 120);
  }
  function closeText() {
    var wrap = $('text-sheet');
    if (wrap) wrap.hidden = true;
    textCb = null;
  }
  (function () {
    var wrap = $('text-sheet');
    if (!wrap) return;
    $('text-cancel').addEventListener('click', closeText);
    $('text-ok').addEventListener('click', function () {
      var cb = textCb;
      var v = $('text-input').value;
      closeText();
      if (cb) cb(v);
    });
    wrap.addEventListener('click', function (e) {
      if (e.target.getAttribute && e.target.getAttribute('data-close')) closeText();
    });
  })();

  function haptic() {
    try { if (Plugins.Haptics) Plugins.Haptics.impact({ style: 'light' }); } catch (e) {}
  }

  /* ------------------------------------------------------------------ */
  /* safe area: env() can report 0 inside a WKWebView on iOS             */
  /* ------------------------------------------------------------------ */

  function applySafeAreaFallback() {
    var probe = el('div');
    probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;padding-top:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none;';
    document.body.appendChild(probe);
    var measured = parseFloat(getComputedStyle(probe).paddingTop) || 0;
    document.body.removeChild(probe);

    if (measured > 0) return; // env() works — CSS already handles it

    // Fallback: notch / Dynamic Island heights by device class.
    var h = window.screen.height * (window.devicePixelRatio || 1);
    var w = window.screen.width * (window.devicePixelRatio || 1);
    var longSide = Math.max(h, w);
    var pad = 20;
    if (longSide >= 2556) pad = 62;       // 15 Pro / 15 Pro Max / 16 Pro
    else if (longSide >= 2436) pad = 59;  // 14 Pro / 15 / 16
    else if (longSide >= 2340) pad = 54;  // 13 / 14
    else if (longSide >= 2208) pad = 47;  // Plus / Max with notch
    else if (longSide >= 2000) pad = 44;  // X / XS / 11 Pro
    document.documentElement.style.setProperty('--top-pad', pad + 'px');
  }

  /* ------------------------------------------------------------------ */
  /* zoom / rotation lock                                                */
  /* ------------------------------------------------------------------ */

  /* The fullscreen image viewer opts out of the global zoom lock so that a
     favourite picture can be inspected pinch-to-zoom. Everywhere else the
     page stays frozen at 1×. */
  function zoomAllowed(target) {
    return !!(target && target.closest && target.closest('[data-allow-zoom]'));
  }

  function lockZoom() {
    // pinch
    document.addEventListener('gesturestart', function (e) { if (!zoomAllowed(e.target)) e.preventDefault(); }, { passive: false });
    document.addEventListener('gesturechange', function (e) { if (!zoomAllowed(e.target)) e.preventDefault(); }, { passive: false });
    document.addEventListener('gestureend', function (e) { if (!zoomAllowed(e.target)) e.preventDefault(); }, { passive: false });
    // ctrl+wheel (trackpad pinch in a browser)
    document.addEventListener('wheel', function (e) {
      if (e.ctrlKey && !zoomAllowed(e.target)) e.preventDefault();
    }, { passive: false });
    // iOS Safari ignores user-scalable=no in some cases — block multi-touch scaling
    document.addEventListener('touchmove', function (e) {
      if (e.touches && e.touches.length > 1 && !zoomAllowed(e.target)) e.preventDefault();
    }, { passive: false });
  }

  function lockOrientation() {
    try {
      if (screen.orientation && screen.orientation.lock) {
        screen.orientation.lock('portrait').catch(function () {});
      }
    } catch (e) {}
  }

  /* ------------------------------------------------------------------ */
  /* theme                                                               */
  /* ------------------------------------------------------------------ */

  var THEME_KEY = 'crop-phrases:theme:v1';

  function applyTheme(name) {
    document.documentElement.setAttribute('data-theme', name);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', name === 'light' ? '#F4F6FA' : '#0B0D12');
    Array.prototype.forEach.call(document.querySelectorAll('#theme-seg .seg-btn'), function (b) {
      var on = b.getAttribute('data-theme') === name;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    try { localStorage.setItem(THEME_KEY, name); } catch (e) {}
  }

  function initTheme() {
    var saved = 'light';
    try { saved = localStorage.getItem(THEME_KEY) || 'light'; } catch (e) {}
    applyTheme(saved === 'dark' ? 'dark' : 'light');
  }

  /* ------------------------------------------------------------------ */
  /* tabs                                                                */
  /* ------------------------------------------------------------------ */

  var tabs = Array.prototype.slice.call(document.querySelectorAll('.tab'));
  var pages = {
    crop: $('page-crop'),
    phrases: $('page-phrases'),
    fav: $('page-fav'),
    pay: $('page-pay'),
    things: $('page-things'),
    today: $('page-today')
  };

  var TITLES = {
    crop: 'Обрезка',
    phrases: 'Фразы',
    fav: 'Избранное',
    pay: 'Реквизиты',
    things: 'Вещи',
    today: 'Сегодня'
  };

  tabs.forEach(function (tab) {
    tab.addEventListener('click', function () {
      var name = tab.getAttribute('data-tab');
      tabs.forEach(function (t) {
        var on = t === tab;
        t.classList.toggle('is-on', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      Object.keys(pages).forEach(function (k) { pages[k].hidden = k !== name; });
      document.documentElement.setAttribute('data-tab', name);
      var tb = document.getElementById('titlebar-title');
      if (tb) tb.textContent = 'Crop & Phrases — ' + (TITLES[name] || '');
      haptic();
    });
  });

  /* ================================================================== */
  /* TAB 1 — BATCH CROP                                                  */
  /* ================================================================== */

  var settings = {
    ratio: '1:1',
    anchor: 'center',
    brightness: 0,
    contrast: 0,
    quality: 92,
    maxSide: 1600,
    watermark: ''
  };

  var items = [];   // { id, name, dataUrl, w, h, file }
  var seq = 0;
  var busy = false;

  var fileInput = $('file-input');
  var pickBtn = $('pick-btn');
  var grid = $('grid');
  var cropEmpty = $('crop-empty');
  var cropFoot = $('crop-foot');
  var progress = $('progress');
  var barFill = $('bar-fill');
  var barLabel = $('bar-label');
  var shareBtn = $('share-btn');

  /* ---------- target size ---------- */

  function targetSize() {
    var m = settings.maxSide;
    if (settings.ratio === '1:1') return { w: m, h: m };
    return { w: Math.round(m * 3 / 4), h: m };
  }

  /* ---------- picking files ---------- */

  pickBtn.addEventListener('click', function () {
    if (busy) return;
    fileInput.value = '';
    fileInput.click();
  });

  fileInput.addEventListener('change', function () {
    var files = Array.prototype.slice.call(fileInput.files || []);
    if (files.length) addFiles(files);
  });

  function setProgress(done, total) {
    if (!total) { progress.hidden = true; return; }
    progress.hidden = false;
    barFill.style.width = Math.round((done / total) * 100) + '%';
    barLabel.textContent = done + ' / ' + total;
  }

  function loadBitmap(file) {
    if (window.createImageBitmap) {
      return createImageBitmap(file, { imageOrientation: 'from-image' })
        .then(function (bmp) {
          return { source: bmp, width: bmp.width, height: bmp.height, close: function () { bmp.close(); } };
        })
        .catch(function () { return loadViaImage(file); });
    }
    return loadViaImage(file);
  }

  function loadViaImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        resolve({ source: img, width: img.naturalWidth, height: img.naturalHeight, revoke: url });
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('decode failed')); };
      img.src = url;
    });
  }

  /* ---------- crop ---------- */

  function cropRect(sw, sh, tw, th) {
    var r = tw / th;
    var cw, ch, cx, cy;
    if (sw / sh > r) {
      ch = sh; cw = Math.round(sh * r);
      cx = Math.round((sw - cw) / 2); cy = 0;
    } else {
      cw = sw; ch = Math.round(sw / r);
      cx = 0; cy = Math.round((sh - ch) / 2);
    }
    return { x: cx, y: cy, w: cw, h: ch };
  }

  function renderOne(source, sw, sh) {
    var t = targetSize();
    var rect = cropRect(sw, sh, t.w, t.h);
    var canvas = document.createElement('canvas');
    canvas.width = t.w;
    canvas.height = t.h;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, rect.x, rect.y, rect.w, rect.h, 0, 0, t.w, t.h);
    return canvas.toDataURL('image/jpeg', settings.quality / 100);
  }

  function addFiles(files) {
    busy = true;
    pickBtn.disabled = true;
    var total = files.length;
    var done = 0;
    setProgress(0, total);

    var chain = Promise.resolve();
    files.forEach(function (file) {
      chain = chain.then(function () {
        return loadBitmap(file).then(function (bmp) {
          var dataUrl = renderOne(bmp.source, bmp.width, bmp.height);
          if (bmp.revoke) URL.revokeObjectURL(bmp.revoke);
          if (bmp.close) bmp.close();
          var t = targetSize();
          items.push({
            id: 'i' + (++seq),
            name: 'crop-' + String(seq).padStart(2, '0') + '.jpg',
            file: file,
            dataUrl: dataUrl,
            w: t.w, h: t.h
          });
          done++; setProgress(done, total); render();
        }).catch(function () { done++; setProgress(done, total); });
      });
    });

    chain.then(function () {
      busy = false;
      pickBtn.disabled = false;
      setTimeout(function () { setProgress(0, 0); }, 500);
      if (items.length) toast('Готово: ' + items.length + ' фото');
    });
  }

  function render() {
    var has = items.length > 0;
    cropEmpty.hidden = has;
    cropFoot.hidden = !has;

    grid.innerHTML = '';
    items.forEach(function (item) {
      var cell = el('div', 'thumb');

      var img = el('img');
      img.src = item.dataUrl;
      img.alt = item.name;
      img.loading = 'lazy';
      cell.appendChild(img);

      var x = el('button', 'x');
      x.type = 'button';
      x.setAttribute('aria-label', 'Убрать');
      x.textContent = '×';
      x.addEventListener('click', function () {
        items = items.filter(function (i) { return i.id !== item.id; });
        render();
      });
      cell.appendChild(x);

      grid.appendChild(cell);
    });
  }

  /* ---------- share sheet ---------- */

  function dataUrlToFile(dataUrl, name) {
    var parts = dataUrl.split(',');
    var mime = parts[0].match(/:(.*?);/)[1];
    var bin = atob(parts[1]);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], name, { type: mime });
  }

  function dataUrlToBlob(dataUrl) {
    var parts = dataUrl.split(',');
    var mime = parts[0].match(/:(.*?);/)[1];
    var bin = atob(parts[1]);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  function blobToBase64(blob) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(String(r.result).split(',')[1]); };
      r.onerror = reject;
      r.readAsDataURL(blob);
    });
  }

  function downloadDataUrl(dataUrl, name) {
    var a = document.createElement('a');
    a.href = dataUrl;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function shareItems(list) {
    if (!list.length) { toast('Нечего отправлять'); return; }
    var Share = Plugins.Share;
    var Filesystem = Plugins.Filesystem;

    if (Share && Filesystem) {
      busy = true;
      var uris = [];
      var chain = Promise.resolve();
      list.forEach(function (item) {
        chain = chain.then(function () {
          return blobToBase64(dataUrlToBlob(item.dataUrl)).then(function (b64) {
            return Filesystem.writeFile({
              path: 'share/' + item.name,
              data: b64,
              directory: 'CACHE',
              recursive: true
            }).then(function (res) { uris.push(res.uri); });
          });
        });
      });
      chain.then(function () {
        busy = false;
        return Share.share({ title: 'Crop & Phrases', files: uris });
      }).catch(function () {
        busy = false;
        toast('Не удалось открыть меню «Поделиться»');
      });
      return;
    }

    var files = list.map(function (i) { return dataUrlToFile(i.dataUrl, i.name); });
    if (navigator.canShare && navigator.canShare({ files: files })) {
      navigator.share({ files: files }).catch(function () {});
    } else {
      list.forEach(function (item, i) {
        setTimeout(function () { downloadDataUrl(item.dataUrl, item.name); }, i * 180);
      });
      toast('Скачиваю ' + list.length + ' фото — отправьте их из Файлов');
    }
  }

  shareBtn.addEventListener('click', function () {
    if (!items.length || busy) return;
    shareItems(items);
  });

  /* ================================================================== */
  /* TAB 2 — QUICK PHRASES                                               */
  /* ================================================================== */

  var STORE_KEY = 'crop-phrases:phrases:v2';
  var CAT_KEY = 'crop-phrases:cats:v2';

  var phrases = [];   // { id, name, body, cat, uses, ts }
  var cats = [];      // ['Работа', 'Доставка', ...]
  var openPhrase = null;
  var editingPhrase = null;
  var openCats = {};  // catName -> bool
  var query = '';

  var listEl = $('phrase-list');
  var phrasesEmpty = $('phrases-empty');
  var sheet = $('sheet');
  var fName = $('f-name');
  var fBody = $('f-body');
  var fCat = $('f-cat');
  var fNewCatWrap = $('f-newcat-wrap');
  var fNewCat = $('f-newcat');
  var fErr = $('f-err');

  var NEW_CAT = '__new__';
  var NO_CAT = 'Без категории';

  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      phrases = Array.isArray(parsed) ? parsed : [];
    } catch (e) { phrases = []; }
    try {
      var rawC = localStorage.getItem(CAT_KEY);
      var parsedC = rawC ? JSON.parse(rawC) : [];
      cats = Array.isArray(parsedC) ? parsedC : [];
    } catch (e) { cats = []; }
    // migrate v1 entries (no cat)
    phrases.forEach(function (p) {
      if (!p.cat) p.cat = NO_CAT;
      if (typeof p.uses !== 'number') p.uses = 0;
      if (!p.ts) p.ts = Date.now();
    });
    // make sure every used category is known
    phrases.forEach(function (p) {
      if (p.cat !== NO_CAT && cats.indexOf(p.cat) === -1) cats.push(p.cat);
    });
  }

  function persist() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(phrases));
      localStorage.setItem(CAT_KEY, JSON.stringify(cats));
    } catch (e) { toast('Не удалось сохранить'); }
  }

  function catOrder(name) {
    if (name === NO_CAT) return 9999;
    var i = cats.indexOf(name);
    return i === -1 ? 9998 : i;
  }

  function renderPhrases() {
    var q = query.trim().toLowerCase();
    var visible = phrases.filter(function (p) {
      if (!q) return true;
      return (p.name + ' ' + p.body + ' ' + p.cat).toLowerCase().indexOf(q) !== -1;
    });

    phrasesEmpty.hidden = visible.length > 0;
    listEl.innerHTML = '';

    if (!visible.length) {
      if (q) {
        var none = el('div', 'empty');
        none.innerHTML = '<p>Ничего не найдено по запросу «' + escapeHtml(query.trim()) + '».</p>';
        listEl.appendChild(none);
      }
      return;
    }

    // group by category
    var groups = {};
    visible.forEach(function (p) {
      var c = p.cat || NO_CAT;
      (groups[c] = groups[c] || []).push(p);
    });

    var names = Object.keys(groups).sort(function (a, b) {
      return catOrder(a) - catOrder(b) || a.localeCompare(b, 'ru');
    });

    names.forEach(function (catName) {
      var list = groups[catName].slice().sort(function (a, b) {
        return (b.uses || 0) - (a.uses || 0) || (b.ts || 0) - (a.ts || 0);
      });

      var isOpen = q ? true : !!openCats[catName];

      var box = el('div', 'cat' + (isOpen ? ' is-open' : ''));

      var head = el('button', 'cat-head');
      head.type = 'button';
      head.setAttribute('aria-expanded', isOpen ? 'true' : 'false');

      var nm = el('span', 'cat-name');
      nm.textContent = catName;
      head.appendChild(nm);

      var cnt = el('span', 'cat-count');
      cnt.textContent = String(list.length);
      head.appendChild(cnt);

      head.appendChild(chevron());
      head.addEventListener('click', function () {
        openCats[catName] = !openCats[catName];
        renderPhrases();
        haptic();
      });
      box.appendChild(head);

      var body = el('div', 'cat-body');
      list.forEach(function (p) { body.appendChild(phraseCard(p)); });
      box.appendChild(body);

      listEl.appendChild(box);
    });
  }

  function chevron() {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'chev');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'm6 9 6 6 6-6');
    svg.appendChild(path);
    return svg;
  }

  function phraseCard(p) {
    var card = el('div', 'phrase' + (openPhrase === p.id ? ' is-open' : ''));

    var head = el('div', 'phrase-head');

    var top = el('button', 'phrase-top');
    top.type = 'button';
    top.setAttribute('aria-expanded', openPhrase === p.id ? 'true' : 'false');

    var name = el('span', 'phrase-name');
    name.textContent = p.name;
    top.appendChild(name);

    if (p.uses > 0) {
      var uses = el('span', 'cat-count');
      uses.textContent = '×' + p.uses;
      uses.title = 'Сколько раз копировали';
      top.appendChild(uses);
    }

    top.appendChild(chevron());
    top.addEventListener('click', function () {
      openPhrase = openPhrase === p.id ? null : p.id;
      renderPhrases();
      haptic();
    });
    head.appendChild(top);

    var editQuick = el('button', 'phrase-copy phrase-edit');
    editQuick.type = 'button';
    editQuick.setAttribute('aria-label', 'Редактировать фразу');
    editQuick.title = 'Редактировать';
    editQuick.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
    editQuick.addEventListener('click', function (e) {
      e.stopPropagation();
      openSheet(p);
      haptic();
    });
    head.appendChild(editQuick);
    var copyQuick = el('button', 'phrase-copy');
    copyQuick.type = 'button';
    copyQuick.setAttribute('aria-label', 'Скопировать фразу');
    copyQuick.title = 'Скопировать';
    copyQuick.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M15 5.5A2.5 2.5 0 0 0 12.5 3H5.5A2.5 2.5 0 0 0 3 5.5v7A2.5 2.5 0 0 0 5.5 15"/></svg>';
    copyQuick.addEventListener('click', function (e) {
      e.stopPropagation();
      copyPhrase(p);
    });
    head.appendChild(copyQuick);
    var delQuick = el('button', 'phrase-copy phrase-del');
    delQuick.type = 'button';
    delQuick.setAttribute('aria-label', 'Удалить фразу');
    delQuick.title = 'Удалить';
    delQuick.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>';
    delQuick.addEventListener('click', function (e) {
      e.stopPropagation();
      removePhrase(p);
    });
    head.appendChild(delQuick);
    card.appendChild(head);

    var body = el('div', 'phrase-body');

    var text = el('p', 'phrase-text');
    text.textContent = p.body;
    body.appendChild(text);

    var actions = el('div', 'phrase-actions');

    var copyBtn = el('button', 'btn primary');
    copyBtn.type = 'button';
    copyBtn.textContent = 'Копировать';
    copyBtn.addEventListener('click', function () { copyPhrase(p); });
    actions.appendChild(copyBtn);

    var shareBtn2 = el('button', 'btn ghost icon-only');
    shareBtn2.type = 'button';
    shareBtn2.setAttribute('aria-label', 'Поделиться фразой');
    shareBtn2.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:18px;height:18px"><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>';
    shareBtn2.addEventListener('click', function () { sharePhrase(p); });
    actions.appendChild(shareBtn2);

    var delBtn = el('button', 'btn ghost icon-only');
    delBtn.type = 'button';
    delBtn.setAttribute('aria-label', 'Удалить фразу');
    delBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="width:18px;height:18px"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>';
    delBtn.addEventListener('click', function () { removePhrase(p); });
    actions.appendChild(delBtn);

    body.appendChild(actions);
    card.appendChild(body);
    return card;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function copyPhrase(p) {
    var text = p.body;
    var done = function () {
      p.uses = (p.uses || 0) + 1;
      persist();
      renderPhrases();
      toast('Скопировано');
      haptic();
    };
    var fail = function () { toast('Не удалось скопировать'); };

    if (Plugins.Clipboard) {
      Plugins.Clipboard.write({ string: text }).then(done).catch(function () {
        legacyCopy(text) ? done() : fail();
      });
      return;
    }
    legacyCopy(text) ? done() : fail();
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  function sharePhrase(p) {
    if (navigator.share) {
      navigator.share({ title: p.name, text: p.body }).catch(function () {});
    } else {
      legacyCopy(p.body);
      toast('Скопировано — вставьте куда нужно');
    }
  }

  function removePhrase(p) {
    askConfirm('Удалить фразу «' + p.name + '»?', function () {
      phrases = phrases.filter(function (x) { return x.id !== p.id; });
      if (openPhrase === p.id) openPhrase = null;
      persist();
      renderPhrases();
      toast('Фраза удалена');
      haptic();
    });
  }

  /* ---------- search ---------- */

  var searchInput = $('search');
  var searchX = $('search-x');

  searchInput.addEventListener('input', function () {
    query = searchInput.value;
    searchX.hidden = !query;
    renderPhrases();
  });
  searchX.addEventListener('click', function () {
    searchInput.value = '';
    query = '';
    searchX.hidden = true;
    renderPhrases();
    searchInput.focus();
  });

  /* ---------- export / import ---------- */

  $('export-btn').addEventListener('click', function () {
    var payload = { app: 'crop-phrases', version: 2, exportedAt: new Date().toISOString(), cats: cats, phrases: phrases };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'phrases-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    toast('Экспортировано: ' + phrases.length);
  });

  $('import-btn').addEventListener('click', function () { $('import-input').click(); });

  $('import-input').addEventListener('change', function () {
    var file = this.files && this.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result));
        var incoming = Array.isArray(data) ? data : (data.phrases || []);
        var incomingCats = Array.isArray(data.cats) ? data.cats : [];
        var added = 0;
        incomingCats.forEach(function (c) {
          if (c && c !== NO_CAT && cats.indexOf(c) === -1) cats.push(c);
        });
        incoming.forEach(function (p) {
          if (!p || !p.name || !p.body) return;
          var dup = phrases.some(function (x) { return x.name === p.name && x.body === p.body; });
          if (dup) return;
          phrases.push({
            id: 'p' + Date.now() + Math.random().toString(36).slice(2, 6),
            name: String(p.name),
            body: String(p.body),
            cat: p.cat || NO_CAT,
            uses: typeof p.uses === 'number' ? p.uses : 0,
            ts: p.ts || Date.now()
          });
          added++;
        });
        persist();
        renderPhrases();
        toast(added ? 'Импортировано: ' + added : 'Новых фраз нет');
      } catch (e) {
        toast('Файл не подошёл');
      }
    };
    reader.readAsText(file);
    this.value = '';
  });

  /* ---------- add sheet ---------- */

  function fillCatSelect(selected) {
    fCat.innerHTML = '';
    var optNone = el('option');
    optNone.value = NO_CAT;
    optNone.textContent = NO_CAT;
    fCat.appendChild(optNone);

    cats.forEach(function (c) {
      var o = el('option');
      o.value = c;
      o.textContent = c;
      fCat.appendChild(o);
    });

    var optNew = el('option');
    optNew.value = NEW_CAT;
    optNew.textContent = '+ Новая категория…';
    fCat.appendChild(optNew);

    fCat.value = selected || NO_CAT;
    fNewCatWrap.hidden = fCat.value !== NEW_CAT;
  }

  fCat.addEventListener('change', function () {
    fNewCatWrap.hidden = fCat.value !== NEW_CAT;
    if (fCat.value === NEW_CAT) setTimeout(function () { fNewCat.focus(); }, 60);
  });

  function openSheet(entry) {
    editingPhrase = entry || null;
    $('sheet-title').textContent = entry ? 'Редактировать фразу' : 'Новая фраза';
    fName.value = entry ? entry.name : '';
    fBody.value = entry ? entry.body : '';
    fNewCat.value = '';
    fErr.hidden = true;
    fillCatSelect(entry ? (entry.cat || NO_CAT) : NO_CAT);
    sheet.hidden = false;
    setTimeout(function () { fName.focus(); }, 120);
  }

  function closeSheet() { sheet.hidden = true; editingPhrase = null; }

  $('add-phrase').addEventListener('click', function () { openSheet(null); });
  $('f-cancel').addEventListener('click', closeSheet);
  sheet.addEventListener('click', function (e) {
    if (e.target.getAttribute && e.target.getAttribute('data-close')) closeSheet();
  });

  $('f-save').addEventListener('click', function () {
    var name = fName.value.trim();
    var body = fBody.value.trim();
    if (!name) { fErr.textContent = 'Введите название'; fErr.hidden = false; fName.focus(); return; }
    if (!body) { fErr.textContent = 'Введите содержимое фразы'; fErr.hidden = false; fBody.focus(); return; }

    var cat = fCat.value;
    if (cat === NEW_CAT) {
      var newName = fNewCat.value.trim();
      if (!newName) { fErr.textContent = 'Введите название категории'; fErr.hidden = false; fNewCat.focus(); return; }
      if (cats.indexOf(newName) === -1) cats.push(newName);
      cat = newName;
    }

    if (editingPhrase) {
      editingPhrase.name = name;
      editingPhrase.body = body;
      editingPhrase.cat = cat;
      openCats[cat] = true;
      persist();
      renderPhrases();
      closeSheet();
      toast('Фраза сохранена');
      haptic();
      return;
    }

    phrases.unshift({
      id: 'p' + Date.now(),
      name: name,
      body: body,
      cat: cat,
      uses: 0,
      ts: Date.now()
    });
    openCats[cat] = true;
    persist();
    openPhrase = null;
    renderPhrases();
    closeSheet();
    toast('Фраза добавлена');
    haptic();
  });

  /* ---------- settings sheet ---------- */

  var settingsSheet = $('settings');

  function openSettings() {
    settingsSheet.hidden = false;
  }
  function closeSettings() { settingsSheet.hidden = true; }

  $('open-settings-2').addEventListener('click', openSettings);
  $('open-settings-3').addEventListener('click', openSettings);
  $('open-settings-4').addEventListener('click', openSettings);
  $('settings-done').addEventListener('click', closeSettings);
  settingsSheet.addEventListener('click', function (e) {
    if (e.target.getAttribute && e.target.getAttribute('data-close')) closeSettings();
  });

  Array.prototype.forEach.call(document.querySelectorAll('#theme-seg .seg-btn'), function (btn) {
    btn.addEventListener('click', function () {
      applyTheme(btn.getAttribute('data-theme'));
      haptic();
    });
  });

  /* ================================================================== */
  /* TAB 3 — FAVOURITES (folders, captions, zoom viewer)                 */
  /* ================================================================== */

  var FAV_KEY = 'crop-phrases:fav:v1';
  var FAV_FOLDERS_KEY = 'crop-phrases:favfolders:v1';
  var FAV_FOLDER = 'Без папки';

  var favItems = [];      // { id, name, folder, dataUrl, w, h, ts }
  var favFolders = [];    // ['Кроссовки', ...]
  var favActive = FAV_FOLDER;
  var favEditing = null;  // item being edited in the actions sheet
  var folderEditing = null;

  var favGrid = $('fav-grid');
  var favEmpty = $('fav-empty');
  var favChips = $('folder-chips');
  var favInput = $('fav-input');
  var favProgress = $('fav-progress');
  var favBar = $('fav-bar');
  var favBarLabel = $('fav-bar-label');

  function favLoad() {
    try {
      var raw = localStorage.getItem(FAV_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      favItems = Array.isArray(parsed) ? parsed : [];
    } catch (e) { favItems = []; }
    try {
      var rawF = localStorage.getItem(FAV_FOLDERS_KEY);
      var parsedF = rawF ? JSON.parse(rawF) : [];
      favFolders = Array.isArray(parsedF) ? parsedF : [];
    } catch (e) { favFolders = []; }
    favItems.forEach(function (it) {
      if (!it.folder) it.folder = FAV_FOLDER;
      if (!it.name) it.name = 'Без названия';
      if (!it.ts) it.ts = Date.now();
      if (it.folder !== FAV_FOLDER && favFolders.indexOf(it.folder) === -1) favFolders.push(it.folder);
    });
  }

  function favPersist() {
    try {
      localStorage.setItem(FAV_KEY, JSON.stringify(favItems));
      localStorage.setItem(FAV_FOLDERS_KEY, JSON.stringify(favFolders));
    } catch (e) {
      toast('Не хватает места — удалите лишние картинки');
    }
  }

  function favCountIn(folder) {
    return favItems.filter(function (i) { return i.folder === folder; }).length;
  }

  function renderFavChips() {
    favChips.innerHTML = '';
    var folders = favFolders.slice();
    var all = el('button', 'chip');
    all.type = 'button';
    all.textContent = 'Все';
    var allN = el('span', 'chip-n');
    allN.textContent = String(favItems.length);
    all.appendChild(allN);
    all.classList.toggle('is-on', favActive === null);
    all.addEventListener('click', function () { favActive = null; renderFav(); haptic(); });
    favChips.appendChild(all);

    folders.forEach(function (f) {
      var b = el('button', 'chip');
      b.type = 'button';
      var label = el('span');
      label.textContent = f;
      b.appendChild(label);
      var n = el('span', 'chip-n');
      n.textContent = String(favCountIn(f));
      b.appendChild(n);
      b.classList.toggle('is-on', favActive === f);
      var pressTimer = null;
      var longPressed = false;

      b.addEventListener('pointerdown', function () {
        longPressed = false;
        pressTimer = setTimeout(function () {
          longPressed = true;
          openFolderSheet(f);
          haptic();
        }, 520);
      });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
        b.addEventListener(ev, function () { clearTimeout(pressTimer); });
      });
      b.addEventListener('click', function () {
        if (longPressed) { longPressed = false; return; }
        favActive = f;
        renderFav();
        haptic();
      });
      favChips.appendChild(b);
    });

    var noFolder = el('button', 'chip');
    noFolder.type = 'button';
    var nfLabel = el('span');
    nfLabel.textContent = FAV_FOLDER;
    noFolder.appendChild(nfLabel);
    var nfN = el('span', 'chip-n');
    nfN.textContent = String(favCountIn(FAV_FOLDER));
    noFolder.appendChild(nfN);
    noFolder.classList.toggle('is-on', favActive === FAV_FOLDER);
    noFolder.addEventListener('click', function () { favActive = FAV_FOLDER; renderFav(); haptic(); });
    favChips.appendChild(noFolder);

    var add = el('button', 'chip add');
    add.type = 'button';
    add.textContent = '+ Папка';
    add.addEventListener('click', function () { openFolderSheet(null); haptic(); });
    favChips.appendChild(add);
  }

  function renderFav() {
    renderFavChips();

    var list = favItems.slice().sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    if (favActive !== null) {
      list = list.filter(function (i) { return i.folder === favActive; });
    }

    favGrid.innerHTML = '';
    favEmpty.hidden = list.length > 0;
    $('fav-hint').hidden = favItems.length === 0;

    list.forEach(function (item) {
      var card = el('div', 'fcard');

      var img = el('img');
      img.src = item.dataUrl;
      img.alt = item.name;
      img.loading = 'lazy';
      card.appendChild(img);

      var cap = el('span', 'fcap');
      cap.textContent = item.name;
      card.appendChild(cap);

      var open = el('button', 'fopen');
      open.type = 'button';
      open.setAttribute('aria-label', 'Открыть ' + item.name);
      open.addEventListener('click', function () { openViewer(item); });

      // long press opens the caption / folder editor
      var t = null, fired = false;
      open.addEventListener('pointerdown', function () {
        fired = false;
        t = setTimeout(function () {
          fired = true;
          openFavActions(item);
          haptic();
        }, 500);
      });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
        open.addEventListener(ev, function () { clearTimeout(t); });
      });
      open.addEventListener('click', function () {
        if (fired) { fired = false; return; }
        openViewer(item);
      });

      card.appendChild(open);

      var fActs = el('div', 'fcard-acts');
      var fEdit = el('button', 'fcard-act');
      fEdit.type = 'button';
      fEdit.setAttribute('aria-label', 'Редактировать картинку');
      fEdit.title = 'Редактировать';
      fEdit.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
      fEdit.addEventListener('click', function (e) {
        e.stopPropagation();
        openFavActions(item);
        haptic();
      });
      fActs.appendChild(fEdit);

      var fDel = el('button', 'fcard-act danger');
      fDel.type = 'button';
      fDel.setAttribute('aria-label', 'Удалить картинку');
      fDel.title = 'Удалить';
      fDel.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>';
      fDel.addEventListener('click', function (e) {
        e.stopPropagation();
        askConfirm('Удалить картинку «' + item.name + '»?', function () {
          favItems = favItems.filter(function (i) { return i.id !== item.id; });
          favPersist();
          renderFav();
          toast('Картинка удалена');
          haptic();
        });
      });
      fActs.appendChild(fDel);
      card.appendChild(fActs);

      favGrid.appendChild(card);
    });
  }

  /* ---------- loading pictures into the current folder ---------- */

  function favTargetFolder() {
    return favActive === null || favActive === undefined ? FAV_FOLDER : favActive;
  }

  function favSetProgress(done, total) {
    if (!total) { favProgress.hidden = true; return; }
    favProgress.hidden = false;
    favBar.style.width = Math.round((done / total) * 100) + '%';
    favBarLabel.textContent = done + ' / ' + total;
  }

  function favAddFiles(files) {
    var folder = favTargetFolder();
    var total = files.length;
    var done = 0;
    var added = 0;
    var skipped = 0;
    favSetProgress(0, total);

    var chain = Promise.resolve();
    files.forEach(function (file) {
      chain = chain.then(function () {
        return favReadFile(file).then(function (res) {
          // Shrink big photos so a folder of many pictures still fits in
          // localStorage (~5 MB). Longest side is capped at 1400 px.
          favItems.push({
            id: 'f' + Date.now() + Math.random().toString(36).slice(2, 6),
            name: prettyName(file.name),
            folder: folder,
            dataUrl: res.dataUrl,
            w: res.w, h: res.h,
            ts: Date.now()
          });
          added++;
          done++; favSetProgress(done, total);
          renderFav();
        }).catch(function () {
          skipped++; done++; favSetProgress(done, total);
        });
      });
    });

    chain.then(function () {
      favPersist();
      setTimeout(function () { favSetProgress(0, 0); }, 500);
      if (added && !skipped) toast('Добавлено: ' + added + ' → ' + folder);
      else if (added) toast('Добавлено ' + added + ', пропущено ' + skipped);
      else toast('Не удалось прочитать файлы');
    });
  }

  function prettyName(raw) {
    var base = String(raw || '').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim();
    if (!base) return 'Без названия';
    if (base.length > 42) base = base.slice(0, 42).trim();
    return base;
  }

  function favReadFile(file) {
    return loadBitmap(file).then(function (bmp) {
      var maxSide = 1400;
      var sw = bmp.width, sh = bmp.height;
      var scale = Math.min(1, maxSide / Math.max(sw, sh));
      var w = Math.max(1, Math.round(sw * scale));
      var h = Math.max(1, Math.round(sh * scale));
      var canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      var ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bmp.source, 0, 0, sw, sh, 0, 0, w, h);
      if (bmp.revoke) URL.revokeObjectURL(bmp.revoke);
      if (bmp.close) bmp.close();
      return { dataUrl: canvas.toDataURL('image/jpeg', 0.86), w: w, h: h };
    });
  }

  /* ---------- pickers ---------- */

  /* Same as above: no Camera.pickImages — Files picker only. */
  function favPickLibrary() {
    favInput.value = '';
    favInput.click();
  }

  $('fav-pick-files').addEventListener('click', function () { favInput.value = ''; favInput.click(); });
  favInput.addEventListener('change', function () {
    var files = Array.prototype.slice.call(favInput.files || []);
    if (files.length) {
      var folder = favTargetFolder();
      if (folder === FAV_FOLDER && favFolders.length) {
        // No folder picked and folders exist — ask where the pictures go.
        openFolderChooser(files);
      } else {
        favAddFiles(files);
      }
    }
  });

  /* ---------- "which folder?" chooser ---------- */

  var pendingFiles = null;

  function openFolderChooser(files) {
    pendingFiles = files;
    folderEditing = '__choose__';
    $('folder-title').textContent = 'Куда положить ' + files.length + ' фото?';
    $('folder-name').value = '';
    $('folder-name').placeholder = 'Новая папка';
    $('folder-delete').hidden = true;
    renderChooserChips();
    $('folder-sheet').hidden = false;
  }

  function renderChooserChips() {
    var wrap = $('chooser-folders');
    wrap.innerHTML = '';
    wrap.hidden = false;

    var none = el('button', 'chip');
    none.type = 'button';
    none.textContent = FAV_FOLDER;
    none.addEventListener('click', function () { chooserPick(FAV_FOLDER); });
    wrap.appendChild(none);

    favFolders.forEach(function (f) {
      var b = el('button', 'chip');
      b.type = 'button';
      b.textContent = f;
      b.addEventListener('click', function () { chooserPick(f); });
      wrap.appendChild(b);
    });
  }

  function chooserPick(folder) {
    var files = pendingFiles;
    pendingFiles = null;
    folderEditing = null;
    $('chooser-folders').hidden = true;
    $('folder-sheet').hidden = true;
    if (files) { favActive = folder; favAddFiles(files); }
  }

  function hideChooserChips() {
    var wrap = $('chooser-folders');
    if (wrap) { wrap.hidden = true; wrap.innerHTML = ''; }
  }

  /* ---------- folder create / rename / delete ---------- */

  function openFolderSheet(name) {
    folderEditing = name; // null => create
    pendingFiles = null;
    $('folder-title').textContent = name ? 'Папка' : 'Новая папка';
    $('folder-name').value = name || '';
    $('folder-name').placeholder = 'Например: Кроссовки';
    $('folder-delete').hidden = !name;
    hideChooserChips();
    $('folder-sheet').hidden = false;
    setTimeout(function () { $('folder-name').focus(); }, 120);
  }

  $('folder-save').addEventListener('click', function () {
    if (folderEditing === '__choose__') {
      // creating a brand-new folder for the pending batch
      var nm = $('folder-name').value.trim();
      if (!nm) { $('folder-name').focus(); return; }
      if (favFolders.indexOf(nm) === -1) favFolders.push(nm);
      var files = pendingFiles; pendingFiles = null; folderEditing = null;
      hideChooserChips();
      $('folder-sheet').hidden = true;
      favActive = nm;
      favPersist();
      if (files) favAddFiles(files);
      return;
    }

    var name = $('folder-name').value.trim();
    if (!name) { $('folder-name').focus(); return; }

    if (folderEditing) {
      if (name !== folderEditing) {
        if (favFolders.indexOf(name) !== -1) { toast('Такая папка уже есть'); return; }
        var idx = favFolders.indexOf(folderEditing);
        if (idx !== -1) favFolders[idx] = name;
        favItems.forEach(function (it) { if (it.folder === folderEditing) it.folder = name; });
        if (favActive === folderEditing) favActive = name;
      }
    } else {
      if (favFolders.indexOf(name) === -1) favFolders.push(name);
      favActive = name;
    }
    favPersist();
    renderFav();
    $('folder-sheet').hidden = true;
    toast('Готово');
    haptic();
  });

  $('folder-delete').addEventListener('click', function () {
    if (!folderEditing || folderEditing === '__choose__') return;
    var name = folderEditing;
    favItems.forEach(function (it) { if (it.folder === name) it.folder = FAV_FOLDER; });
    favFolders = favFolders.filter(function (f) { return f !== name; });
    if (favActive === name) favActive = FAV_FOLDER;
    favPersist();
    renderFav();
    $('folder-sheet').hidden = true;
    folderEditing = null;
    toast('Папка удалена, картинки в «' + FAV_FOLDER + '»');
  });

  $('folder-sheet').addEventListener('click', function (e) {
    if (e.target.getAttribute && e.target.getAttribute('data-close')) {
      hideChooserChips();
      pendingFiles = null;
      folderEditing = null;
      $('folder-sheet').hidden = true;
    }
  });

  /* ---------- per-picture actions (caption + folder) ---------- */

  function openFavActions(item) {
    favEditing = item;
    $('fa-name').value = item.name === 'Без названия' ? '' : item.name;
    var wrap = $('fa-folders');
    wrap.innerHTML = '';

    [FAV_FOLDER].concat(favFolders).forEach(function (f) {
      var b = el('button', 'chip');
      b.type = 'button';
      b.textContent = f;
      var picked = (item.folder || FAV_FOLDER) === f;
      b.classList.toggle('is-on', picked);
      if (picked) b.setAttribute('data-picked', '1');
      b.addEventListener('click', function () {
        Array.prototype.forEach.call(wrap.querySelectorAll('.chip'), function (c) {
          c.classList.remove('is-on');
          c.removeAttribute('data-picked');
        });
        b.classList.add('is-on');
        b.setAttribute('data-picked', '1');
        haptic();
      });
      wrap.appendChild(b);
    });

    $('fav-actions').hidden = false;
    setTimeout(function () { $('fa-name').focus(); }, 140);
  }

  $('fa-save').addEventListener('click', function () {
    if (!favEditing) return;
    var nm = $('fa-name').value.trim();
    favEditing.name = nm || 'Без названия';

    var picked = null;
    Array.prototype.forEach.call($('fa-folders').querySelectorAll('.chip'), function (c) {
      if (c.getAttribute('data-picked')) picked = c.textContent;
    });
    if (picked) favEditing.folder = picked;

    favPersist();
    renderFav();
    $('fav-actions').hidden = true;
    favEditing = null;
    toast('Сохранено');
    haptic();
  });

  $('fa-delete').addEventListener('click', function () {
    if (!favEditing) return;
    var id = favEditing.id;
    favItems = favItems.filter(function (i) { return i.id !== id; });
    favPersist();
    renderFav();
    $('fav-actions').hidden = true;
    favEditing = null;
    toast('Картинка удалена');
  });

  $('fav-actions').addEventListener('click', function (e) {
    if (e.target.getAttribute && e.target.getAttribute('data-close')) {
      $('fav-actions').hidden = true;
      favEditing = null;
    }
  });

  /* ---------- fullscreen viewer with pinch zoom ---------- */

  var viewer = $('viewer');
  var vImg = $('v-img');
  var vStage = $('v-stage');
  var vItem = null;
  var vt = { scale: 1, x: 0, y: 0, baseScale: 1, startX: 0, startY: 0, startDist: 0, dragging: false, lastTap: 0 };

  function vApply() {
    vImg.style.transform = 'translate3d(' + vt.x + 'px,' + vt.y + 'px,0) scale(' + vt.scale + ')';
  }

  function vReset() {
    vt.scale = 1; vt.x = 0; vt.y = 0;
    vImg.style.transition = 'transform .16s cubic-bezier(.2,.8,.3,1)';
    vApply();
    setTimeout(function () { vImg.style.transition = ''; }, 180);
  }

  function openViewer(item) {
    vItem = item;
    vImg.src = item.dataUrl;
    $('v-title').textContent = item.name || 'Без названия';
    viewer.hidden = false;
    vt.scale = 1; vt.x = 0; vt.y = 0;
    vImg.style.transform = 'translate3d(0,0,0) scale(1)';
    haptic();
  }

  function closeViewer() {
    viewer.hidden = true;
    vItem = null;
    vImg.removeAttribute('src');
  }

  $('v-close').addEventListener('click', closeViewer);

  function vClamp() {
    // keep the picture from being dragged out of the stage
    var stageW = vStage.clientWidth, stageH = vStage.clientHeight;
    var iw = vImg.clientWidth * vt.scale;
    var ih = vImg.clientHeight * vt.scale;
    var maxX = Math.max(0, (iw - stageW) / 2);
    var maxY = Math.max(0, (ih - stageH) / 2);
    if (Math.abs(vt.x) > maxX) vt.x = Math.sign(vt.x) * maxX;
    if (Math.abs(vt.y) > maxY) vt.y = Math.sign(vt.y) * maxY;
  }

  vStage.addEventListener('touchstart', function (e) {
    if (e.touches.length === 2) {
      vt.startDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      vt.baseScale = vt.scale;
      vImg.style.transition = 'none';
    } else if (e.touches.length === 1) {
      vt.dragging = true;
      vt.startX = e.touches[0].clientX - vt.x;
      vt.startY = e.touches[0].clientY - vt.y;
      vImg.style.transition = 'none';
    }
  }, { passive: true });

  vStage.addEventListener('touchmove', function (e) {
    if (e.touches.length === 2) {
      var d = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      var next = vt.baseScale * (d / (vt.startDist || d));
      vt.scale = Math.max(1, Math.min(5, next));
      vClamp();
      vApply();
    } else if (vt.dragging && e.touches.length === 1 && vt.scale > 1) {
      vt.x = e.touches[0].clientX - vt.startX;
      vt.y = e.touches[0].clientY - vt.startY;
      vClamp();
      vApply();
    }
  }, { passive: true });

  vStage.addEventListener('touchend', function (e) {
    vt.dragging = false;
    if (vt.scale <= 1.02) vReset();
    if (e.touches.length === 0) {
      var now = Date.now();
      if (now - vt.lastTap < 300) {
        // double tap toggles 2.4× / 1×
        if (vt.scale > 1.2) vReset();
        else {
          vt.scale = 2.4;
          vt.x = 0; vt.y = 0;
          vImg.style.transition = 'transform .18s cubic-bezier(.2,.8,.3,1)';
          vApply();
        }
      }
      vt.lastTap = now;
    }
  }, { passive: true });

  // desktop convenience: wheel zoom inside the viewer
  vStage.addEventListener('wheel', function (e) {
    if (!viewer.hidden) {
      e.preventDefault();
      vt.scale = Math.max(1, Math.min(5, vt.scale * (e.deltaY > 0 ? 0.92 : 1.08)));
      vClamp(); vApply();
    }
  }, { passive: false });

  /* ---------- viewer: copy the picture to the clipboard ---------- */

  function copyImageToClipboard(item) {
    var blob = dataUrlToBlob(item.dataUrl);
    var done = function () { toast('Картинка скопирована'); haptic(); };
    var fail = function () {
      // Fallback: copy a text reference so the action is never silent.
      legacyCopy(item.name);
      toast('Скопировано название — картинку вставьте из галереи');
    };

    if (navigator.clipboard && window.ClipboardItem) {
      try {
        var img = new Image();
        img.onload = function () {
          var canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          canvas.getContext('2d').drawImage(img, 0, 0);
          canvas.toBlob(function (pngBlob) {
            navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]).then(done).catch(fail);
          }, 'image/png');
        };
        img.onerror = fail;
        img.src = item.dataUrl;
        return;
      } catch (e) { /* fall through */ }
    }
    fail();
  }

  $('v-copy').addEventListener('click', function () {
    if (vItem) copyImageToClipboard(vItem);
  });

  $('v-share').addEventListener('click', function () {
    if (vItem) shareItems([{ dataUrl: vItem.dataUrl, name: safeFileName(vItem.name) }]);
  });

  $('v-title').addEventListener('click', function () {
    if (!vItem) return;
    var nm = prompt('Название картинки', vItem.name === 'Без названия' ? '' : vItem.name);
    if (nm === null) return;
    vItem.name = nm.trim() || 'Без названия';
    $('v-title').textContent = vItem.name;
    favPersist();
    renderFav();
  });

  $('v-menu').addEventListener('click', function () {
    if (!vItem) return;
    closeViewer();
    openFavActions(vItem);
  });

  function safeFileName(name) {
    var base = String(name || 'image').replace(/[\\/:*?"<>|]+/g, '-').trim();
    if (/\.(jpe?g|png|webp)$/i.test(base)) return base;
    return base + '.jpg';
  }

  /* ================================================================== */
  /* TAB 4 — PAYMENT DETAILS                                             */
  /* ================================================================== */

  var PAY_KEY = 'crop-phrases:pay:v1';
  var pays = [];   // { id, value, bank, amount, ts }
  var payEditing = null;

  var payRows = $('pay-rows');
  var payEmpty = $('pay-empty');
  var payMsg = $('pay-msg');

  function payLoad() {
    try {
      var raw = localStorage.getItem(PAY_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      pays = Array.isArray(parsed) ? parsed : [];
    } catch (e) { pays = []; }
    pays.forEach(function (p) {
      if (typeof p.value !== 'string') p.value = '';
      if (typeof p.bank !== 'string') p.bank = '';
      if (typeof p.amount !== 'string') p.amount = '';
      if (!p.id) p.id = 'c' + Math.random().toString(36).slice(2, 9);
      if (!p.copies || typeof p.copies !== 'object') p.copies = { date: '', n: 0 };
      if (typeof p.copies.n !== 'number' || !isFinite(p.copies.n)) p.copies.n = 0;
      if (typeof p.copies.date !== 'string') p.copies.date = '';
    });
  }

  /* -------- per-day copy counters -------- */

  function todayKey() {
    var d = new Date();
    var m = String(d.getMonth() + 1);
    var day = String(d.getDate());
    if (m.length < 2) m = '0' + m;
    if (day.length < 2) day = '0' + day;
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function payCopiesToday(p) {
    if (!p.copies) return 0;
    return p.copies.date === todayKey() ? (p.copies.n || 0) : 0;
  }

  function bumpCopy(p) {
    var key = todayKey();
    if (!p.copies || p.copies.date !== key) p.copies = { date: key, n: 0 };
    p.copies.n = (p.copies.n || 0) + 1;
    payPersist();
  }

  function payTodayTotal() {
    return pays.reduce(function (sum, p) { return sum + payCopiesToday(p); }, 0);
  }

  function updatePayTools() {
    var tools = $('pay-tools');
    if (!tools) return;
    tools.hidden = pays.length === 0;
    var total = $('pay-today-total');
    if (total) total.textContent = String(payTodayTotal());
  }

  function payPersist() {
    try { localStorage.setItem(PAY_KEY, JSON.stringify(pays)); }
    catch (e) { toast('Не удалось сохранить'); }
  }

  /* -------- number helpers -------- */

  function digitsOnly(s) { return String(s || '').replace(/\D+/g, ''); }

  function formatCard(value) {
    var d = digitsOnly(value).slice(0, 19);
    if (!d) return '';
    // 4-4-4-4 for 16..19 digits, 4-6-5 for 11-digit phone-ish things
    if (d.length > 12) {
      return d.replace(/(\d{4})(?=\d)/g, '$1 ').trim();
    }
    if (d.length > 10) {
      return d.replace(/^(\d{4})(\d{0,2})(\d{0,4})(\d{0,4})$/, function (_, a, b, c, e) {
        return [a, b, c, e].filter(Boolean).join(' ');
      });
    }
    return d;
  }

  function formatPhone(value) {
    var d = digitsOnly(value);
    if (!d) return '';
    if (d[0] === '7' || d[0] === '8') d = d.slice(1);
    d = d.slice(0, 10);
    var out = '+7';
    if (d.length) out += ' ' + d.slice(0, 3);
    if (d.length > 3) out += ' ' + d.slice(3, 6);
    if (d.length > 6) out += '-' + d.slice(6, 8);
    if (d.length > 8) out += '-' + d.slice(8, 10);
    return out;
  }

  function looksLikePhone(raw) {
    var d = digitsOnly(raw);
    return d.length === 11 && (d[0] === '7' || d[0] === '8');
  }

  function normalizeValue(raw) {
    var s = String(raw || '').trim();
    if (!s) return '';
    if (looksLikePhone(s)) return formatPhone(s);
    var d = digitsOnly(s);
    if (d.length >= 13 && d.length <= 19) return formatCard(d);
    return s; // account number, IBAN, whatever the user typed
  }

  /* -------- the one-message text -------- */

  function payMessage(p) {
    var lines = [];
    var bank = (p.bank || '').trim();
    var isPhone = /^\+7/.test(p.value || '');

    if (bank) lines.push(bank);
    lines.push((isPhone ? 'Телефон: ' : 'Карта: ') + p.value);
    if (p.amount) lines.push('Сумма: ' + p.amount);
    return lines.join('\n');
  }

  function payShortBank(bank) {
    var s = String(bank || '').trim();
    if (!s) return '—';
    var parts = s.split(/[·•|]/);
    return {
      name: parts[0].trim(),
      type: parts.slice(1).join(' ').trim()
    };
  }

  /* -------- rendering -------- */

  function renderPay() {
    payRows.innerHTML = '';
    payEmpty.hidden = pays.length > 0;
    $('pay-hint').hidden = pays.length === 0;
    $('pay-preview').hidden = pays.length === 0;

    pays.forEach(function (p) {
      var row = el('div', 'pay-row');

      var val = el('div', 'pc pc-val' + (/^\+7/.test(p.value) ? ' is-phone' : ' is-card'));
      var valNum = el('span', 'pc-num');
      valNum.textContent = p.value || '—';
      val.appendChild(valNum);
      var nToday = payCopiesToday(p);
      if (nToday > 0) {
        var badge = el('span', 'pc-badge');
        badge.textContent = '×' + nToday + ' сегодня';
        val.appendChild(badge);
      }
      row.appendChild(val);

      var bank = el('div', 'pc pc-bank');
      var sb = payShortBank(p.bank);
      var strong = el('b');
      strong.textContent = sb.name;
      bank.appendChild(strong);
      if (sb.type) roundText(bank, sb.type);
      row.appendChild(bank);

      var sum = el('div', 'pc pc-sum');
      sum.textContent = p.amount || '—';
      row.appendChild(sum);

      var btn = el('button', 'pc-copy');
      btn.type = 'button';
      btn.setAttribute('aria-label', 'Копировать реквизиты');
      btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M15 5.5A2.5 2.5 0 0 0 12.5 3H5.5A2.5 2.5 0 0 0 3 5.5v7A2.5 2.5 0 0 0 5.5 15"/></svg>';
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        copyText(payMessage(p), function () {
          bumpCopy(p);
          var b = val.querySelector('.pc-badge');
          if (!b) { b = el('span', 'pc-badge'); val.appendChild(b); }
          b.textContent = '×' + payCopiesToday(p) + ' сегодня';
          updatePayTools();
          btn.classList.add('is-done');
          setTimeout(function () { btn.classList.remove('is-done'); }, 1400);
        });
      });
      row.appendChild(btn);

      var acts = el('div', 'pay-row-acts');

      var editBtn = el('button', 'pay-act');
      editBtn.type = 'button';
      editBtn.setAttribute('aria-label', 'Редактировать реквизиты');
      editBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg><span>Изменить</span>';
      editBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        openPaySheet(p);
        haptic();
      });
      acts.appendChild(editBtn);

      var delBtn2 = el('button', 'pay-act danger');
      delBtn2.type = 'button';
      delBtn2.setAttribute('aria-label', 'Удалить реквизиты');
      delBtn2.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg><span>Удалить</span>';
      delBtn2.addEventListener('click', function (e) {
        e.stopPropagation();
        askConfirm('Удалить эти реквизиты?', function () {
          pays = pays.filter(function (x) { return x.id !== p.id; });
          payPersist();
          renderPay();
          toast('Реквизиты удалены');
          haptic();
        });
      });
      acts.appendChild(delBtn2);

      row.appendChild(acts);

      // long press → edit
      var timer = null, fired = false;
      row.addEventListener('pointerdown', function () {
        fired = false;
        timer = setTimeout(function () {
          fired = true;
          openPaySheet(p);
          haptic();
        }, 520);
      });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
        row.addEventListener(ev, function () { clearTimeout(timer); });
      });
      row.addEventListener('click', function () {
        if (fired) { fired = false; return; }
      });

      payRows.appendChild(row);
    });

    // the preview shows the first entry
    if (pays.length) {
      var first = pays.find(function (p) { return p.amount; }) || pays[0];
      payMsg.textContent = payMessage(first);
      $('pay-copy-all').textContent = pays.length > 1 ? 'Скопировать все' : 'Скопировать';
    }

    updatePayTools();
  }

  function roundText(parent, text) {
    var s = document.createElement('span');
    s.textContent = text;
    parent.appendChild(s);
  }

  $('pay-copy-all').addEventListener('click', function () {
    if (!pays.length) return;
    var text = pays.map(function (p, i) {
      return (pays.length > 1 ? (i + 1) + '. ' : '') + payMessage(p);
    }).join('\n\n');
    copyText(text, function () {
      pays.forEach(bumpCopy);
      renderPay();
      toast(pays.length > 1 ? 'Все реквизиты скопированы' : 'Реквизиты скопированы');
    });
  });

  $('pay-reset').addEventListener('click', function () {
    if (!pays.length) return;
    askConfirm('Вы уверены? Счётчики копирований за сегодня обнулятся.', function () {
      pays.forEach(function (p) { p.copies = { date: todayKey(), n: 0 }; });
      payPersist();
      renderPay();
      toast('Счётчики обнулены');
      haptic();
    });
  });

  /* -------- generic text copy with fallback -------- */

  function copyText(text, onOk) {
    var ok = function () { if (onOk) onOk(); haptic(); };

    if (Plugins.Clipboard) {
      Plugins.Clipboard.write({ string: text }).then(function () {
        ok(); if (!onOk) toast('Скопировано');
      }).catch(function () {
        if (legacyCopy(text)) { ok(); if (!onOk) toast('Скопировано'); }
        else toast('Не удалось скопировать');
      });
      return;
    }
    if (legacyCopy(text)) { ok(); if (!onOk) toast('Скопировано'); }
    else toast('Не удалось скопировать');
  }

  /* -------- editor sheet -------- */

  var pValue = $('p-value');
  var pBank = $('p-bank');
  var pAmount = $('p-amount');
  var pErr = $('p-err');
  var pLive = $('p-live');

  function updateLive() {
    var draft = {
      value: normalizeValue(pValue.value) || pValue.value.trim(),
      bank: pBank.value.trim(),
      amount: pAmount.value.trim()
    };
    if (!draft.value && !draft.bank && !draft.amount) {
      pLive.textContent = 'Заполните поля — здесь появится готовое сообщение.';
      return;
    }
    pLive.textContent = payMessage(draft);
  }

  function syncTypeChips() {
    var bank = pBank.value;
    Array.prototype.forEach.call($('pay-type-chips').querySelectorAll('.chip'), function (c) {
      var on = c.getAttribute('data-type') && bank.indexOf(c.getAttribute('data-type')) !== -1;
      c.classList.toggle('is-on', on);
    });
  }

  function openPaySheet(entry) {
    payEditing = entry || null;
    $('pay-sheet-title').textContent = entry ? 'Реквизиты' : 'Новые реквизиты';
    pValue.value = entry ? entry.value : '';
    pBank.value = entry ? entry.bank : '';
    pAmount.value = entry ? entry.amount : '';
    pErr.hidden = true;
    syncTypeChips();
    updateLive();
    $('pay-sheet').hidden = false;
    setTimeout(function () { pValue.focus(); }, 140);
  }

  $('pay-add').addEventListener('click', function () { openPaySheet(null); });

  pValue.addEventListener('input', function () {
    // Live formatting: turn 11 digits into +7 999 123-45-67, 16+ into card groups.
    var raw = pValue.value;
    var caretEnd = pValue.selectionEnd === raw.length;
    var formatted = normalizeValue(raw);
    if (formatted !== raw) {
      pValue.value = formatted;
      if (caretEnd) pValue.setSelectionRange(formatted.length, formatted.length);
    }
    updateLive();
  });

  pBank.addEventListener('input', function () { syncTypeChips(); updateLive(); });
  pAmount.addEventListener('input', function () { updateLive(); });

  Array.prototype.forEach.call($('pay-type-chips').querySelectorAll('.chip'), function (chip) {
    chip.addEventListener('click', function () {
      var type = chip.getAttribute('data-type');
      var bank = pBank.value.trim();
      // Replace whatever type was appended before, keep the bank name.
      var name = bank.split(/[·•|]/)[0].trim();
      pBank.value = (name ? name + ' · ' : '') + type;
      syncTypeChips();
      updateLive();
      haptic();
    });
  });

  $('p-cancel').addEventListener('click', function () {
    $('pay-sheet').hidden = true;
    payEditing = null;
  });

  $('pay-sheet').addEventListener('click', function (e) {
    if (e.target.getAttribute && e.target.getAttribute('data-close')) {
      $('pay-sheet').hidden = true;
      payEditing = null;
    }
  });

  $('p-save').addEventListener('click', function () {
    var value = normalizeValue(pValue.value) || pValue.value.trim();
    var bank = pBank.value.trim();
    var amount = pAmount.value.trim();

    if (!value) { pErr.textContent = 'Укажите номер карты или телефона'; pErr.hidden = false; pValue.focus(); return; }
    if (!bank) { pErr.textContent = 'Укажите банк и тип оплаты'; pErr.hidden = false; pBank.focus(); return; }
    if (!amount) { pErr.textContent = 'Укажите сумму'; pErr.hidden = false; pAmount.focus(); return; }

    if (payEditing) {
      payEditing.value = value;
      payEditing.bank = bank;
      payEditing.amount = amount;
    } else {
      pays.unshift({
        id: 'c' + Date.now(),
        value: value,
        bank: bank,
        amount: amount,
        ts: Date.now()
      });
    }
    payPersist();
    renderPay();
    $('pay-sheet').hidden = true;
    payEditing = null;
    toast('Реквизиты сохранены');
    haptic();
  });

  /* ================================================================== */
  /* TAB 5 — THINGS (photo, contact, title, instruction, PDF)            */
  /* ================================================================== */

  var TH_KEY = 'crop-phrases:things:v1';
  var things = [];        // { id, img, contact, title, instr, ts }
  var thEditing = null;
  var thDraftImg = '';

  var thRows = $('th-rows');
  var thEmpty = $('th-empty');

  function thLoad() {
    try {
      var raw = localStorage.getItem(TH_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      things = Array.isArray(parsed) ? parsed : [];
    } catch (e) { things = []; }
    things.forEach(function (t) {
      if (typeof t.img !== 'string') t.img = '';
      if (typeof t.contact !== 'string') t.contact = '';
      if (typeof t.title !== 'string') t.title = '';
      if (typeof t.instr !== 'string') t.instr = '';
      if (!t.id) t.id = 't' + Math.random().toString(36).slice(2, 9);
      if (!t.ts) t.ts = Date.now();
    });
  }

  function thPersist() {
    try { localStorage.setItem(TH_KEY, JSON.stringify(things)); }
    catch (e) { toast('Не хватает места — удалите лишние вещи'); }
  }

  function renderThings() {
    thRows.innerHTML = '';
    thEmpty.hidden = things.length > 0;
    $('th-hint').hidden = things.length === 0;

    things.forEach(function (t) {
      var row = el('div', 'th-row');

      var cImg = el('div', 'th-c th-c-img');
      if (t.img) {
        var im = el('img');
        im.src = t.img;
        im.alt = '';
        im.loading = 'lazy';
        cImg.appendChild(im);
      } else {
        var ph = el('span', 'th-ph');
        ph.textContent = '—';
        cImg.appendChild(ph);
      }
      row.appendChild(cImg);

      var cContact = el('div', 'th-c th-c-contact');
      cContact.textContent = t.contact || '—';
      row.appendChild(cContact);

      var cTitle = el('div', 'th-c th-c-title');
      cTitle.textContent = t.title || 'Без названия';
      row.appendChild(cTitle);

      var cExp = el('div', 'th-c th-c-exp');
      var expBtn = el('button', 'th-exp');
      expBtn.type = 'button';
      expBtn.setAttribute('aria-label', 'Показать инструкцию');
      expBtn.setAttribute('aria-expanded', 'false');
      expBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
      cExp.appendChild(expBtn);
      row.appendChild(cExp);

      var cPdf = el('div', 'th-c th-c-pdf');
      var pdfBtn = el('button', 'th-pdf');
      pdfBtn.type = 'button';
      pdfBtn.setAttribute('aria-label', 'Скачать PDF');
      pdfBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M4 20h16"/></svg>';
      pdfBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        downloadThingPdf(t, pdfBtn);
      });
      cPdf.appendChild(pdfBtn);
      row.appendChild(cPdf);

      var cActs = el('div', 'th-c th-c-acts');
      var thEdit = el('button', 'th-act');
      thEdit.type = 'button';
      thEdit.setAttribute('aria-label', 'Редактировать вещь');
      thEdit.title = 'Редактировать';
      thEdit.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
      thEdit.addEventListener('click', function (e) {
        e.stopPropagation();
        openThSheet(t);
        haptic();
      });
      cActs.appendChild(thEdit);

      var thDel = el('button', 'th-act danger');
      thDel.type = 'button';
      thDel.setAttribute('aria-label', 'Удалить вещь');
      thDel.title = 'Удалить';
      thDel.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>';
      thDel.addEventListener('click', function (e) {
        e.stopPropagation();
        askConfirm('Удалить вещь «' + (t.title || 'без названия') + '»?', function () {
          things = things.filter(function (x) { return x.id !== t.id; });
          thPersist();
          renderThings();
          toast('Удалено');
          haptic();
        });
      });
      cActs.appendChild(thDel);
      row.appendChild(cActs);

      // expandable detail with the instruction button
      var detail = el('div', 'th-detail');
      detail.hidden = true;
      var instrBtn = el('button', 'btn ghost th-instr-btn');
      instrBtn.type = 'button';
      instrBtn.textContent = t.instr ? 'Открыть инструкцию' : 'Инструкции нет';
      if (!t.instr) instrBtn.disabled = true;
      instrBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        openInstrModal(t);
      });
      detail.appendChild(instrBtn);

      expBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var open = detail.hidden;
        detail.hidden = !open;
        expBtn.classList.toggle('is-open', open);
        expBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
        haptic();
      });

      // long press → editor
      var timer = null, fired = false;
      row.addEventListener('pointerdown', function () {
        fired = false;
        timer = setTimeout(function () {
          fired = true;
          openThSheet(t);
          haptic();
        }, 520);
      });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
        row.addEventListener(ev, function () { clearTimeout(timer); });
      });
      row.addEventListener('click', function () {
        if (fired) { fired = false; return; }
      });

      thRows.appendChild(row);
      thRows.appendChild(detail);
    });
  }

  /* ---------- instruction modal ---------- */

  function openInstrModal(t) {
    $('th-instr-title').textContent = t.title || 'Инструкция';
    $('th-instr-body').textContent = t.instr || 'Инструкция не заполнена.';
    $('th-instr-modal').hidden = false;
  }

  $('th-instr-close').addEventListener('click', function () { $('th-instr-modal').hidden = true; });
  $('th-instr-modal').addEventListener('click', function (e) {
    if (e.target.getAttribute && e.target.getAttribute('data-close')) $('th-instr-modal').hidden = true;
  });

  /* ---------- editor sheet ---------- */

  function thSetPhoto(dataUrl) {
    thDraftImg = dataUrl || '';
    var img = $('th-photo-img');
    var ph = $('th-photo-ph');
    if (thDraftImg) {
      img.src = thDraftImg;
      img.hidden = false;
      ph.hidden = true;
      $('th-photo-clear').hidden = false;
    } else {
      img.removeAttribute('src');
      img.hidden = true;
      ph.hidden = false;
      $('th-photo-clear').hidden = true;
    }
  }

  function openThSheet(entry) {
    thEditing = entry || null;
    $('th-sheet-title').textContent = entry ? 'Вещь' : 'Новая вещь';
    $('th-contact').value = entry ? entry.contact : '';
    $('th-title').value = entry ? entry.title : '';
    $('th-instr').value = entry ? entry.instr : '';
    $('th-delete').hidden = !entry;
    $('th-err').hidden = true;
    thSetPhoto(entry ? entry.img : '');
    $('th-sheet').hidden = false;
  }

  $('th-add').addEventListener('click', function () { openThSheet(null); });
  $('th-cancel').addEventListener('click', function () { $('th-sheet').hidden = true; thEditing = null; });
  $('th-sheet').addEventListener('click', function (e) {
    if (e.target.getAttribute && e.target.getAttribute('data-close')) {
      $('th-sheet').hidden = true;
      thEditing = null;
    }
  });

  $('th-photo-btn').addEventListener('click', function () { $('th-photo-input').click(); });
  $('th-photo-pick').addEventListener('click', function () { $('th-photo-input').click(); });
  $('th-photo-clear').addEventListener('click', function () { thSetPhoto(''); });

  $('th-photo-input').addEventListener('change', function () {
    var file = ($('th-photo-input').files || [])[0];
    if (!file) return;
    loadBitmap(file).then(function (bmp) {
      var maxSide = 320;
      var sw = bmp.width, sh = bmp.height;
      var scale = Math.min(1, maxSide / Math.max(sw, sh));
      var w = Math.max(1, Math.round(sw * scale));
      var h = Math.max(1, Math.round(sh * scale));
      var canvas = document.createElement('canvas');
      canvas.width = w; canvas.height = h;
      var ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(bmp.source, 0, 0, sw, sh, 0, 0, w, h);
      if (bmp.revoke) URL.revokeObjectURL(bmp.revoke);
      if (bmp.close) bmp.close();
      thSetPhoto(canvas.toDataURL('image/jpeg', 0.82));
    }).catch(function () {
      toast('Не удалось прочитать картинку');
    });
    $('th-photo-input').value = '';
  });

  $('th-save').addEventListener('click', function () {
    var contact = $('th-contact').value.trim();
    var title = $('th-title').value.trim();
    var instr = $('th-instr').value.trim();

    if (!title) { $('th-err').textContent = 'Укажите название вещи'; $('th-err').hidden = false; $('th-title').focus(); return; }
    if (!contact) { $('th-err').textContent = 'Укажите контакт'; $('th-err').hidden = false; $('th-contact').focus(); return; }

    if (thEditing) {
      thEditing.contact = contact;
      thEditing.title = title;
      thEditing.instr = instr;
      thEditing.img = thDraftImg;
    } else {
      things.unshift({
        id: 't' + Date.now(),
        img: thDraftImg,
        contact: contact,
        title: title,
        instr: instr,
        ts: Date.now()
      });
    }
    thPersist();
    renderThings();
    $('th-sheet').hidden = true;
    thEditing = null;
    toast('Сохранено');
    haptic();
  });

  $('th-delete').addEventListener('click', function () {
    if (!thEditing) return;
    var victim = thEditing;
    askConfirm('Вы уверены? Вещь будет удалена.', function () {
      things = things.filter(function (t) { return t.id !== victim.id; });
      thPersist();
      renderThings();
      $('th-sheet').hidden = true;
      thEditing = null;
      toast('Удалено');
    });
  });

  /* ---------- PDF: render the page to a JPEG, wrap it in a PDF ---------- */

  function wrapLines(ctx, text, maxWidth) {
    var out = [];
    String(text || '').split(/\r?\n/).forEach(function (para) {
      if (!para) { out.push(''); return; }
      var words = para.split(/\s+/);
      var line = '';
      words.forEach(function (w) {
        var test = line ? line + ' ' + w : w;
        if (ctx.measureText(test).width > maxWidth && line) {
          out.push(line);
          line = w;
        } else {
          line = test;
        }
      });
      if (line) out.push(line);
    });
    return out;
  }

  function renderThingPage(t) {
    var W = 1240, H = 1754;   // A4 at 150 dpi
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    var M = 90;
    var y = M + 40;

    ctx.fillStyle = '#111111';
    ctx.font = 'bold 46px -apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.textBaseline = 'top';
    var titleLines = wrapLines(ctx, t.title || 'Без названия', W - M * 2);
    titleLines.slice(0, 3).forEach(function (line) {
      ctx.fillText(line, M, y);
      y += 58;
    });

    y += 6;
    ctx.fillStyle = '#6b6b6b';
    ctx.font = '30px -apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif';
    ctx.fillText(t.contact || '', M, y);
    y += 52;

    // thin rule
    ctx.strokeStyle = '#d8d8d8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(M, y);
    ctx.lineTo(W - M, y);
    ctx.stroke();
    y += 40;

    // photo
    if (t.img) {
      var img = new Image();
      img.src = t.img;
      // the data URL is already decoded synchronously in most engines; if not,
      // the page still renders without the picture rather than failing.
      if (img.complete && img.naturalWidth) {
        var maxW = W - M * 2;
        var maxH = 620;
        var sc = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight, 1);
        var dw = Math.round(img.naturalWidth * sc);
        var dh = Math.round(img.naturalHeight * sc);
        ctx.drawImage(img, M + Math.round((maxW - dw) / 2), y, dw, dh);
        y += dh + 44;
      }
    }

    // instruction
    ctx.fillStyle = '#222222';
    ctx.font = '30px -apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif';
    var lines = wrapLines(ctx, t.instr || '', W - M * 2);
    var lineH = 44;
    lines.forEach(function (line) {
      if (y > H - M - lineH) return;
      ctx.fillText(line, M, y);
      y += lineH;
    });

    return canvas.toDataURL('image/jpeg', 0.9);
  }

  function base64ToBytes(b64) {
    var bin = atob(b64);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  function buildPdf(jpegBytes, iw, ih) {
    var enc = new TextEncoder();
    var parts = [];
    var offsets = {};
    var pos = 0;

    function add(u8) { parts.push(u8); pos += u8.length; }
    function addStr(s) { add(enc.encode(s)); }
    function beginObj(n) { offsets[n] = pos; addStr(n + ' 0 obj\n'); }
    function endObj() { addStr('endobj\n'); }

    addStr('%PDF-1.4\n');

    beginObj(1); addStr('<< /Type /Catalog /Pages 2 0 R >>\n'); endObj();
    beginObj(2); addStr('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\n'); endObj();
    beginObj(3);
    addStr('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>\n');
    endObj();

    var content = 'q 595 0 0 842 0 0 cm /Im0 Do Q\n';
    beginObj(4);
    addStr('<< /Length ' + content.length + ' >>\nstream\n' + content + 'endstream\n');
    endObj();

    beginObj(5);
    addStr('<< /Type /XObject /Subtype /Image /Width ' + iw + ' /Height ' + ih +
      ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpegBytes.length + ' >>\nstream\n');
    add(jpegBytes);
    addStr('\nendstream\n');
    endObj();

    var xrefPos = pos;
    var xref = 'xref\n0 6\n0000000000 65535 f \n';
    for (var i = 1; i <= 5; i++) {
      var o = String(offsets[i]);
      while (o.length < 10) o = '0' + o;
      xref += o + ' 00000 n \n';
    }
    addStr(xref);
    addStr('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xrefPos + '\n%%EOF\n');

    var total = 0;
    parts.forEach(function (p) { total += p.length; });
    var out = new Uint8Array(total);
    var off = 0;
    parts.forEach(function (p) { out.set(p, off); off += p.length; });
    return out;
  }

  function thFileName(t) {
    var base = String(t.title || 'veshch').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();
    if (!base) base = 'veshch';
    if (base.length > 50) base = base.slice(0, 50).trim();
    return base + '.pdf';
  }

  function downloadThingPdf(t, btn) {
    var dataUrl;
    try {
      dataUrl = renderThingPage(t);
    } catch (e) {
      toast('Не удалось собрать PDF');
      return;
    }
    var b64 = dataUrl.split(',')[1];
    var bytes = base64ToBytes(b64);
    var name = thFileName(t);

    // image dimensions come from the JPEG header
    var iw = 1240, ih = 1754;
    try {
      var probe = new Image();
      probe.src = dataUrl;
      if (probe.naturalWidth) { iw = probe.naturalWidth; ih = probe.naturalHeight; }
    } catch (e) {}

    var pdf = buildPdf(bytes, iw, ih);

    if (btn) {
      btn.classList.add('is-done');
      setTimeout(function () { btn.classList.remove('is-done'); }, 1400);
    }

    var Filesystem = Plugins.Filesystem;
    var Share = Plugins.Share;

    if (Filesystem && Share) {
      var b64pdf = '';
      var chunk = 0x8000;
      for (var i = 0; i < pdf.length; i += chunk) {
        b64pdf += String.fromCharCode.apply(null, pdf.subarray(i, i + chunk));
      }
      b64pdf = btoa(b64pdf);
      Filesystem.writeFile({
        path: 'Crop & Phrases/' + name,
        data: b64pdf,
        directory: 'DOCUMENTS',
        recursive: true
      }).then(function (res) {
        toast('PDF сохранён в Файлы');
        return Share.share({ title: name, files: [res.uri] }).catch(function () {});
      }).catch(function () {
        toast('Не удалось сохранить PDF');
      });
      return;
    }

    var blob = new Blob([pdf], { type: 'application/pdf' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
    toast('PDF скачивается');
    haptic();
  }

  /* ------------------------------------------------------------------ */
  /* TODAY tab — daily profit + archive                                  */
  /* ------------------------------------------------------------------ */

  var TODAY_KEY = 'crop-phrases:today:v1';
  var todayItems = [];
  var todaySel = {};

  function todayLoad() {
    try {
      var raw = localStorage.getItem(TODAY_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      todayItems = Array.isArray(parsed) ? parsed : [];
    } catch (e) { todayItems = []; }
    todayItems.forEach(function (it) {
      if (!it.id) it.id = 't' + Math.random().toString(36).slice(2, 9);
      if (!it.ts) it.ts = Date.now();
    });
  }

  function todayPersist() {
    try { localStorage.setItem(TODAY_KEY, JSON.stringify(todayItems)); } catch (e) {}
  }

  function todayDateLabel(ts) {
    var d = new Date(ts);
    var dd = ('0' + d.getDate()).slice(-2);
    var mm = ('0' + (d.getMonth() + 1)).slice(-2);
    return dd + '.' + mm + '.' + d.getFullYear();
  }

  function renderToday() {
    var list = $('today-list');
    list.innerHTML = '';
    var sorted = todayItems.slice().sort(function (a, b) { return b.ts - a.ts; });
    $('today-count').textContent = String(sorted.length);
    $('today-empty').hidden = sorted.length > 0;
    $('today-arch-foot').hidden = sorted.length === 0;
    sorted.forEach(function (it) {
      var row = el('label', 'today-row');
      var cb = el('input', 'today-check');
      cb.type = 'checkbox';
      cb.checked = !!todaySel[it.id];
      cb.addEventListener('change', function () {
        if (cb.checked) todaySel[it.id] = true; else delete todaySel[it.id];
      });
      var body = el('span', 'today-body');
      var amt = el('span', 'today-amount');
      amt.textContent = it.amount;
      var date = el('span', 'today-date');
      date.textContent = todayDateLabel(it.ts);
      body.appendChild(amt);
      body.appendChild(date);
      row.appendChild(cb);
      row.appendChild(body);

      var tActs = el('div', 'today-acts');
      var tEdit = el('button', 'today-act');
      tEdit.type = 'button';
      tEdit.setAttribute('aria-label', 'Редактировать запись');
      tEdit.title = 'Редактировать';
      tEdit.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
      tEdit.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        askText('Запись за ' + todayDateLabel(it.ts), it.amount, function (next) {
          next = String(next || '').trim();
          if (!next) { toast('Текст не может быть пустым'); return; }
          it.amount = next;
          todayPersist();
          renderToday();
          toast('Сохранено');
          haptic();
        });
      });
      tActs.appendChild(tEdit);

      var tDel = el('button', 'today-act danger');
      tDel.type = 'button';
      tDel.setAttribute('aria-label', 'Удалить запись');
      tDel.title = 'Удалить';
      tDel.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>';
      tDel.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        askConfirm('Удалить запись?', function () {
          todayItems = todayItems.filter(function (x) { return x.id !== it.id; });
          delete todaySel[it.id];
          todayPersist();
          renderToday();
          toast('Удалено');
          haptic();
        });
      });
      tActs.appendChild(tDel);
      row.appendChild(tActs);

      list.appendChild(row);
    });
  }

  $('today-save').addEventListener('click', function () {
    var input = $('today-input');
    var val = input.value.trim();
    if (!val) { toast('Напишите прибыль за сегодня'); input.focus(); return; }
    todayItems.push({ id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), amount: val, ts: Date.now() });
    todayPersist();
    input.value = '';
    autoGrowToday();
    renderToday();
    toast('Запись отправлена в архив');
    haptic();
  });

  function autoGrowToday() {
    var input = $('today-input');
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = Math.max(180, input.scrollHeight + 4) + 'px';
  }
  var todayInputEl = $('today-input');
  if (todayInputEl) {
    todayInputEl.addEventListener('input', autoGrowToday);
    setTimeout(autoGrowToday, 60);
  }

  $('today-del').addEventListener('click', function () {
    var ids = Object.keys(todaySel);
    if (!ids.length) { toast('Отметьте записи галочкой'); return; }
    todayItems = todayItems.filter(function (it) { return !todaySel[it.id]; });
    todaySel = {};
    todayPersist();
    renderToday();
    toast('Удалено: ' + ids.length);
  });

  $('open-settings-6').addEventListener('click', openSettings);

  /* ------------------------------------------------------------------ */
  /* boot                                                                */
  /* ------------------------------------------------------------------ */

  initTheme();
  applySafeAreaFallback();
  lockZoom();
  lockOrientation();

  load();
  renderPhrases();
  render();

  favLoad();
  renderFav();
  payLoad();
  renderPay();
  thLoad();
  renderThings();
  todayLoad();
  renderToday();

  // Re-apply the safe-area fallback after rotation / resize.
  window.addEventListener('resize', function () {
    document.documentElement.style.removeProperty('--top-pad');
    applySafeAreaFallback();
  });

  // Keep the sheet above the keyboard.
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', function () {
      document.documentElement.style.setProperty('--vvh', window.visualViewport.height + 'px');
    });
  }
})();