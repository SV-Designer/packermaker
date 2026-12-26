/* Packer maker｜好丘A4（頂列切到「好丘A4」才出現）
   版面數值照 Figma「2026_Packer-A4」的 Template 頁（595×842）；定稿配色參考 page 20260929-Q4。
   固定素材（花紋、白框外的 logo／說明膠囊／QR 泡泡）在 assets.js 的 a4_*（從 Figma 匯出）。
   輸出：一張 4 倍 JPG（2380×3368），檔名 {製作日}-Q{季}_多國@4x.jpg。 */
window.PKA4 = (() => {
  const A = window.PK_ASSETS, $ = (id) => document.getElementById(id);
  const W = 595, H = 842, OUT = 4, PREV = 2;
  const FONT = "'Noto Sans TC', 'Noto Sans SC', sans-serif";
  const L = {   // Figma 數值（px）
    whiteBox: { x: 42.2, y: 85.7, w: 509.58, h: 634.02, r: 7 },
    artist: { x: 62, y: 108, rowH: 140, gap: 10, imgW: 270, ctxW: 200 },
    cover: { x: 15, y: 14, s: 68 },
    title: { x: 15, y: 93, size: 11.15, weight: 700, lineH: 16 },
    song: { gap: 3, size: 10, weight: 400 },
    textMaxW: 170, tinyWarn: 0.7,   // 太長一律自動縮小、不擋下載（使用者指定）；縮到不滿 7 成時提醒字很小
    fixed: [   // [素材名, x, y, w, h]
      ['a4_svxpacker', 131, 38.72, 334, 30],
      ['a4_desc', 148.91, 741.54, 295, 74],
      ['a4_logo', 60.0303, 752.435, 75, 53],
      ['a4_bubbles', 457.64, 693, 138, 137],
    ],
  };
  const BG_DEFAULT = '#608AAF';   // 2026Q4 冬季定稿外底
  const SAMPLE = [['林潔心', '專輯《永恆少年少女》'], ['Makav 真愛', '專輯《Greater Waves》'], ['Schoolgirl Byebye', '專輯《世界先愛我 (Save Me)》'], ['死水微瀾', '專輯《漣漪》']];

  /* ───────── 狀態 ───────── */
  const nextQ = () => 'Q' + (Math.floor(((new Date().getMonth() + 1) % 12) / 3) + 1);   // 下個月所在的季（通常提前一個月做）
  const newRow = () => ({ photo: null, adj: null, cover: null, name: '', song: '', color: null, colors: [] });
  const fresh = () => ({ q: nextQ(), bg: null, rows: [newRow(), newRow(), newRow(), newRow()] });
  let S = fresh(), on = false;

  /* ───────── 小工具 ───────── */
  const cache = new Map();
  const getImg = (src) => {
    if (!src) return Promise.resolve(null);
    if (!cache.has(src)) cache.set(src, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));
    return cache.get(src);
  };
  function readImage(file) {
    return new Promise((ok) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const s = Math.min(1, 2000 / Math.max(im.width, im.height)), cv = document.createElement('canvas');
        cv.width = Math.round(im.width * s); cv.height = Math.round(im.height * s);
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url); ok(cv.toDataURL('image/jpeg', 0.92));
      };
      im.onerror = () => { URL.revokeObjectURL(url); ok(null); };
      im.src = url;
    });
  }
  function coverDraw(ctx, img, x, y, w, h, a) {
    const z = Math.max(1, (a && a.z) || 1), s = Math.max(w / img.width, h / img.height) * z, sw = w / s, sh = h / s;
    const mx = (img.width - sw) / 2, my = (img.height - sh) / 2;
    ctx.drawImage(img, mx + ((a && a.x) || 0) * mx, my + ((a && a.y) || 0) * my, sw, sh, x, y, w, h);
  }
  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    if (!d) return [0, 0, l];
    const s = d / (1 - Math.abs(2 * l - 1)), h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(h * 60 + 360) % 360, s, l];
  }
  function hsl2hex(h, s, l) {
    const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
    return '#' + [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  const rgbOf = (hex) => { const n = parseInt(hex.slice(1, 7), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const dist = (a, b) => { const x = rgbOf(a), y = rgbOf(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };
  // 有顏色的像素權重高 → 取幾個不同的色，再夾進指定的彩度／亮度範圍
  function suggest(img, sR, lR, n = 3) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 48;
    const c = cv.getContext('2d', { willReadFrequently: true }); coverDraw(c, img, 0, 0, 48, 48);
    const px = c.getImageData(0, 0, 48, 48).data, buckets = new Map();
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i], g = px[i + 1], b = px[i + 2], [, s, l] = rgb2hsl(r, g, b);
      const w = 0.25 + s * (1 - Math.abs(l - 0.5) * 1.6), key = (r >> 5) << 6 | (g >> 5) << 3 | (b >> 5);
      const o = buckets.get(key) || { r: 0, g: 0, b: 0, w: 0 };
      o.r += r * w; o.g += g * w; o.b += b * w; o.w += w; buckets.set(key, o);
    }
    const out = [];
    for (const o of [...buckets.values()].sort((a, b) => b.w - a.w)) {
      const [h, s, l] = rgb2hsl(o.r / o.w, o.g / o.w, o.b / o.w);
      const hx = hsl2hex(h, Math.min(Math.max(s, sR[0]), sR[1]), Math.min(Math.max(l, lR[0]), lR[1]));
      if (out.every((d) => dist(d, hx) > 40)) out.push(hx);
      if (out.length >= n) break;
    }
    return out;
  }
  // 色塊：灰調、白字看得清楚（照 Q4 定稿：S 約 .1～.35、L 約 .3～.47）
  const BLOCK_S = [0.1, 0.38], BLOCK_L = [0.3, 0.47];
  const blockColor = (i) => {
    const r = S.rows[i]; if (r.color) return r.color;
    const prev = []; for (let k = 0; k < i; k++) prev.push(blockColor(k));
    return r.colors.find((c) => prev.every((p) => dist(p, c) > 45)) || r.colors[0] || '#8C8C8C';
  };
  const bgColor = () => S.bg || BG_DEFAULT;
  const today = () => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
  const fileName = () => `${today()}-${nextQ()}_多國@4x.jpg`;   // 季度自動＝下個月所在的季（使用者 12-10 拿掉「選季度」）

  /* ───────── 畫圖 ───────── */
  async function draw(scale, preview, issues) {
    const cv = document.createElement('canvas'); cv.width = W * scale; cv.height = H * scale;
    const ctx = cv.getContext('2d'); ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = bgColor(); ctx.fillRect(0, 0, W, H);
    // 花紋：Figma 是「柔光」疊在底色上（不透明度 60% 已在素材裡）
    const pat = await getImg(A.a4_bgicon);
    if (pat) { ctx.save(); ctx.globalCompositeOperation = 'soft-light'; ctx.drawImage(pat, 0, 0, W, H); ctx.restore(); }
    const B = L.whiteBox; ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.roundRect(B.x, B.y, B.w, B.h, B.r); ctx.fill();

    // 中文字型是分段下載，要帶實際的字去載
    const all = [0, 1, 2, 3].map((i) => text(i, preview));
    try { await Promise.all([document.fonts.load(`${L.title.weight} 12px ${FONT}`, all.map((t) => t[0]).join('') || 'a'), document.fonts.load(`${L.song.weight} 12px ${FONT}`, all.map((t) => t[1]).join('') || 'a')]); } catch (e) { /* 載不到就用系統字 */ }

    for (let i = 0; i < 4; i++) {
      const r = S.rows[i], A0 = L.artist, oy = A0.y + i * (A0.rowH + A0.gap);
      const left = i % 2 === 0, ix = A0.x + (left ? 0 : A0.ctxW), cx = A0.x + (left ? A0.imgW : 0);
      // 藝人照
      const ph = await getImg(r.photo);
      ctx.save(); ctx.beginPath(); ctx.rect(ix, oy, A0.imgW, A0.rowH); ctx.clip();
      if (ph) coverDraw(ctx, ph, ix, oy, A0.imgW, A0.rowH, r.adj);
      else if (preview) emptyBox(ctx, ix, oy, A0.imgW, A0.rowH, `藝人照 ${i + 1}`);
      ctx.restore();
      // 色塊
      ctx.fillStyle = blockColor(i); ctx.fillRect(cx, oy, A0.ctxW, A0.rowH);
      // 封面（陰影 2,2 模糊 6，黑 25%）
      const cov = await getImg(r.cover), C0 = L.cover, kx = cx + C0.x, ky = oy + C0.y;
      if (cov || preview) {
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowOffsetX = 2 * scale; ctx.shadowOffsetY = 2 * scale; ctx.shadowBlur = 6 * scale;
        if (cov) coverDraw(ctx, cov, kx, ky, C0.s, C0.s);
        else { ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(kx, ky, C0.s, C0.s); }
        ctx.restore();
        if (!cov) { ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = `400 9px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('封面', kx + C0.s / 2, ky + C0.s / 2 + 3); ctx.textAlign = 'left'; }
      }
      // 字（白；寬度不超過 170，太長先縮字，一律自動縮小、不擋下載）
      const [tt, ss] = text(i, preview), tx = cx + L.title.x, ty = oy + L.title.y;
      ctx.fillStyle = '#FFFFFF';
      fit(ctx, tt, L.title.weight, L.title.size, tx, ty + L.title.size * 1.16 + (L.title.lineH - L.title.size * 1.448) / 2, i, 'name', issues);
      const sy = ty + L.title.lineH + L.song.gap;
      fit(ctx, ss, L.song.weight, L.song.size, tx, sy + L.song.size * 1.16, i, 'song', issues);
    }
    for (const [n, x, y, w, h] of L.fixed) { const im = await getImg(A[n]); if (im) ctx.drawImage(im, x, y, w, h); }
    return cv;
  }
  function text(i, preview) {
    const r = S.rows[i];
    // 英文後面的彎撇號 ’ 在中文字型是全形、會空一大格 → 畫圖時換成窄的 ʼ（欄位裡的字不變）
    const ap = (s) => s.replace(/([A-Za-z0-9])\u2019/g, '$1\u02BC');
    return [ap(r.name.trim() || (preview ? SAMPLE[i][0] : '')), ap(r.song.trim() || (preview ? SAMPLE[i][1] : ''))];
  }
  function fit(ctx, s, weight, size, x, y, i, k, issues) {
    if (!s) return;
    let sz = size; ctx.font = `${weight} ${sz}px ${FONT}`;
    const w = ctx.measureText(s).width;
    if (w > L.textMaxW) {
      sz = size * L.textMaxW / w;
      issues.push([i, k, sz < size * L.tinyWarn ? '字很長，已自動縮小；印出來會很小，建議縮短' : '字比較長，已自動縮小', 'warn']);
      ctx.font = `${weight} ${sz}px ${FONT}`;
    }
    ctx.fillText(s, x, y, L.textMaxW);
  }
  function emptyBox(ctx, x, y, w, h, label) {
    ctx.fillStyle = '#E6E6E6'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#9A9A9A'; ctx.font = `400 11px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(label, x + w / 2, y + h / 2 + 4); ctx.textAlign = 'left';
  }

  let tok = 0;
  async function render() {
    const my = ++tok, issues = [], cv = await draw(PREV, true, issues);
    if (my !== tok) return;
    const out = $('cv-a4'); out.getContext('2d').drawImage(cv, 0, 0);
    document.querySelectorAll('#a4Rows [data-msg]').forEach((m) => { if (!m.dataset.req) { m.textContent = ''; m.className = 'msg'; } });
    for (const [i, k, t, lv] of issues) { const m = document.querySelector(`#a4Rows [data-msg="${i}-${k}"]`); if (m) { m.textContent = t; m.className = 'msg ' + (lv || 'err'); delete m.dataset.req; } }
    autosave();
  }

  /* ───────── 介面 ───────── */
  const UP = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4"/><path d="m7 9 5-5 5 5"/><path d="M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>';
  function buildRows() {
    const box = $('a4Rows'); box.innerHTML = '';
    S.rows.forEach((r, i) => {
      const sec = document.createElement('section'); sec.className = 'step a4-row'; sec.dataset.i = i;
      sec.innerHTML = `
        <h2><b>${i + 2}</b>第 ${i + 1} 組 <span class="opt">${i % 2 === 0 ? '圖左字右' : '字左圖右'}</span></h2>
        <div class="a4-drops">
          <label class="drop a4-drop" data-kind="photo"><input type="file" accept="image/*" hidden><img alt="" hidden><span class="drop-txt">${UP}<small>藝人照</small></span></label>
          <label class="drop a4-drop a4-sq" data-kind="cover"><input type="file" accept="image/*" hidden><img alt="" hidden><span class="drop-txt">${UP}<small>封面</small></span></label>
        </div>
        <details class="adj"><summary>細調藝人照縮放/位置</summary>
          <div class="range-row"><small>縮放</small><input type="range" data-adj="z" min="100" max="300" value="100"></div>
          <p class="hint">可拖曳右圖調整藝人照位置</p>
          <button type="button" class="linkbtn" data-adjreset>回到置中</button>
        </details>
        <div class="field"><span class="lab">音樂人</span><input type="text" data-a="name" placeholder="例：${SAMPLE[i][0]}"><p class="msg" data-msg="${i}-name"></p></div>
        <div class="field"><span class="lab">作品</span><input type="text" data-a="song" placeholder="例：${SAMPLE[i][1]}"><p class="msg" data-msg="${i}-song"></p></div>
        <div class="box-color"><span class="sub">色塊顏色</span><div class="swatches small" data-sw></div></div>`;
      box.appendChild(sec);
      sec.querySelectorAll('.a4-drop').forEach((d) => {
        const kind = d.dataset.kind, inp = d.querySelector('input');
        const take = async (f) => { if (!f || !/^image\//.test(f.type)) return; const u = await readImage(f); if (!u) return; await setImg(i, kind, u); };
        inp.onchange = () => { take(inp.files[0]); inp.value = ''; };
        d.ondragover = (e) => { e.preventDefault(); d.classList.add('over'); };
        d.ondragleave = () => d.classList.remove('over');
        d.ondrop = (e) => { e.preventDefault(); d.classList.remove('over'); take(e.dataTransfer.files[0]); };
      });
      sec.querySelectorAll('[data-a]').forEach((inp) => (inp.oninput = () => { S.rows[i][inp.dataset.a] = inp.value; const f = inp.closest('.field'), m = f.querySelector('.msg'); f.classList.remove('bad'); delete m.dataset.req; render(); }));
      sec.querySelectorAll('[data-adj]').forEach((inp) => (inp.oninput = () => {
        const a = S.rows[i].adj || { z: 1, x: 0, y: 0 }; a[inp.dataset.adj] = inp.dataset.adj === 'z' ? inp.value / 100 : -inp.value / 100; S.rows[i].adj = a; render();
      }));
      sec.querySelector('[data-adjreset]').onclick = () => { S.rows[i].adj = null; syncRow(i); render(); };
    });
  }
  async function setImg(i, kind, url) {
    const r = S.rows[i]; r[kind] = url;
    if (kind === 'photo') { r.adj = null; const im = await getImg(url); r.colors = im ? suggest(im, BLOCK_S, BLOCK_L) : []; r.color = null; }
    document.querySelector(`.a4-row[data-i="${i}"] .a4-drop[data-kind="${kind}"]`).classList.remove('bad');
    syncRow(i); drawBgSwatches(); render();
  }
  function syncRow(i) {
    const r = S.rows[i], sec = document.querySelector(`.a4-row[data-i="${i}"]`); if (!sec) return;
    sec.querySelectorAll('.a4-drop').forEach((d) => {
      const u = r[d.dataset.kind], im = d.querySelector('img');
      d.classList.toggle('has', !!u); im.hidden = !u; if (u) im.src = u; else im.removeAttribute('src');
    });
    sec.querySelector('[data-a="name"]').value = r.name; sec.querySelector('[data-a="song"]').value = r.song;
    const a = r.adj || { z: 1, x: 0, y: 0 };
    sec.querySelector('[data-adj="z"]').value = Math.round(a.z * 100);
    sec.querySelector('.adj').hidden = !r.photo;
    swatches(sec.querySelector('[data-sw]'), r.colors, () => r.color, (c) => (r.color = c), () => blockColor(i), '自動');
  }
  // 色票列：第一顆＝自動（null），後面是從圖抓的建議色，最後是調色盤
  function swatches(el, colors, get, set, eff, autoTag) {
    el.innerHTML = '';
    const sel = (n) => el.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === n));
    const add = (c, tag) => {
      const b = document.createElement('button'); b.type = 'button'; b.style.background = c ?? eff(); if (tag) b.dataset.tag = tag; b.title = c || tag;
      if ((c ?? null) === get()) b.classList.add('on');
      b.onclick = () => { set(c); sel(b); refreshAuto(); render(); }; el.appendChild(b); return b;
    };
    add(null, autoTag);
    colors.filter((c) => c !== null).forEach((c) => add(c));
    const p = document.createElement('button'); p.type = 'button'; p.className = 'picker'; p.title = '自己調色'; p.appendChild(document.createElement('span'));
    if (get() !== null && !colors.includes(get())) p.classList.add('on');
    p.onclick = () => SVColor.open(p, get() || eff(), eff(), (c) => { set(c); sel(p); refreshAuto(); render(); }, { opaque: true, solidOnly: true });
    el.appendChild(p);
  }
  // 「自動」那顆的顏色會跟著別組變（避免撞色），選完要重畫色票
  function refreshAuto() {
    document.querySelectorAll('#a4Rows .a4-row').forEach((sec) => { const b = sec.querySelector('[data-sw] button'); if (b) b.style.background = blockColor(+sec.dataset.i); });
    const b = $('a4BgSw').querySelector('button'); if (b) b.style.background = bgColor();
  }
  function drawBgSwatches() {
    const list = [];
    S.rows.forEach((r) => { if (r.cover) list.push(getImg(r.cover)); });
    Promise.all(list).then((ims) => {
      const sug = [];
      for (const im of ims) if (im) for (const c of suggest(im, [0.3, 0.6], [0.5, 0.62], 1)) if (sug.every((d) => dist(d, c) > 40)) sug.push(c);
      swatches($('a4BgSw'), [BG_DEFAULT, ...sug.slice(0, 3)].filter((c, k, a) => a.indexOf(c) === k).slice(1), () => S.bg, (c) => (S.bg = c), () => bgColor(), '預設');
    });
  }
  function syncAll() {
    S.rows.forEach((_, i) => syncRow(i)); drawBgSwatches();
  }

  // 在預覽圖上拖曳藝人照＝調位置（取代原本的左右／上下滑桿；縮放仍用左邊滑桿）
  const photoAt = (e) => {
    const cv = $('cv-a4'), b = cv.getBoundingClientRect(), px = (e.clientX - b.left) * W / b.width, py = (e.clientY - b.top) * H / b.height, A0 = L.artist;
    for (let i = 0; i < 4; i++) {
      const oy = A0.y + i * (A0.rowH + A0.gap), ix = A0.x + (i % 2 === 0 ? 0 : A0.ctxW);
      if (S.rows[i].photo && px >= ix && px <= ix + A0.imgW && py >= oy && py <= oy + A0.rowH) return { i, k: W / b.width };
    }
    return null;
  };
  (() => {
    const cv = $('cv-a4'); let drag = null;
    cv.addEventListener('pointermove', (e) => {
      if (!drag) { cv.style.cursor = on && photoAt(e) ? 'grab' : ''; return; }
      const a = S.rows[drag.i].adj || (S.rows[drag.i].adj = { z: 1, x: 0, y: 0 }), z = Math.max(1, a.z || 1);
      const s = Math.max(L.artist.imgW / drag.img.width, L.artist.rowH / drag.img.height) * z;
      const mx = (drag.img.width - L.artist.imgW / s) / 2, my = (drag.img.height - L.artist.rowH / s) / 2;
      const dx = (e.clientX - drag.x) * drag.k / s, dy = (e.clientY - drag.y) * drag.k / s;   // 滑鼠移動換算成原圖像素
      drag.x = e.clientX; drag.y = e.clientY;
      if (mx > 0.5) a.x = Math.max(-1, Math.min(1, (a.x || 0) - dx / mx));
      if (my > 0.5) a.y = Math.max(-1, Math.min(1, (a.y || 0) - dy / my));
      render();
    });
    cv.addEventListener('pointerdown', async (e) => {
      const hit = on && photoAt(e); if (!hit) return;
      e.preventDefault(); const img = await getImg(S.rows[hit.i].photo); if (!img) return;
      drag = { ...hit, img, x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing';
    });
    const end = () => { if (drag) { drag = null; cv.style.cursor = ''; } };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  })();

  /* ───────── 出圖 ───────── */
  function missing() {
    const out = [];
    S.rows.forEach((r, i) => {
      if (!r.photo) out.push([i, 'photo']); if (!r.cover) out.push([i, 'cover']);
      if (!r.name.trim()) out.push([i, 'name', '請填音樂人']); if (!r.song.trim()) out.push([i, 'song', '請填作品']);
    });
    return out;
  }
  async function blocked() {
    const miss = missing(), issues = []; await draw(1, false, issues);
    const over = issues.filter((x) => !x[3]);
    for (const [i, k, t] of miss) {
      const sec = document.querySelector(`.a4-row[data-i="${i}"]`);
      if (k === 'photo' || k === 'cover') sec.querySelector(`.a4-drop[data-kind="${k}"]`).classList.add('bad');
      else { sec.querySelector(`[data-a="${k}"]`).closest('.field').classList.add('bad'); const m = sec.querySelector(`[data-msg="${i}-${k}"]`); m.textContent = t; m.className = 'msg err'; m.dataset.req = 1; }
    }
    return miss.length > 0 || over.length > 0;
  }
  function save(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  const jpg = async () => { const cv = await draw(OUT, false, []); return new Promise((ok) => cv.toBlob(ok, 'image/jpeg', 1)); };
  $('a4Dl').onclick = async () => { if (await blocked()) return; save(await jpg(), fileName()); };

  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (u8) => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function makeZip(files) {   // 同官網圖那支：不壓縮
    const enc = new TextEncoder(), parts = [], central = []; let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length, h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034B50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true);
      parts.push(h, name, f.data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014B50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, name.length, true);
      c.setUint32(42, offset, true); central.push(c, name); offset += 30 + name.length + size;
    }
    const cSize = central.reduce((s, x) => s + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054B50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cSize, true); e.setUint32(16, offset, true);
    return new Blob([...parts, ...central, e], { type: 'application/zip' });
  }
  async function textFromZip(file) {
    const u8 = new Uint8Array(await file.arrayBuffer()), dv = new DataView(u8.buffer), dec = new TextDecoder();
    let e = u8.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054B50) e--; if (e < 0) return null;
    let p = dv.getUint32(e + 16, true);
    for (let i = 0, n = dv.getUint16(e + 10, true); i < n; i++) {
      const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), off = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
      if (!/\.pka4$/i.test(name) || name.includes('__MACOSX')) continue;
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), raw = u8.subarray(start, start + size);
      if (method === 0) return dec.decode(raw);
      if (method === 8) return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    return null;
  }
  const pack = () => ({ app: 'packer-a4', v: 1, ...S });
  function unpack(o) {
    if (!o || o.app !== 'packer-a4' || !Array.isArray(o.rows) || o.rows.length !== 4) return false;
    S = { q: o.q || nextQ(), bg: o.bg || null, rows: o.rows.map((r) => ({ ...newRow(), ...r })) }; return true;
  }
  async function saveAll() {
    if (await blocked()) return;
    const stem = fileName().replace(/@4x\.jpg$/, '');
    const files = [{ name: fileName(), data: new Uint8Array(await (await jpg()).arrayBuffer()) },
      { name: `${stem}.pka4`, data: new TextEncoder().encode(JSON.stringify(pack())) }];
    save(makeZip(files), `${stem}.zip`); $('saveState').textContent = '已下載';
  }
  // 頂列的「匯入舊檔／出圖＋存檔／清空」在好丘A4 時改做這邊的事（搶在官網圖的程式之前接走點擊）
  const pickFile = document.createElement('input'); pickFile.type = 'file'; pickFile.accept = '.pka4,.zip,application/json,application/zip'; pickFile.hidden = true; document.body.appendChild(pickFile);
  pickFile.onchange = async () => {
    const f = pickFile.files[0]; pickFile.value = ''; if (!f) return;
    try { const txt = /\.zip$/i.test(f.name) ? await textFromZip(f) : await f.text(); if (!txt || !unpack(JSON.parse(txt))) throw 0; syncAll(); render(); }
    catch (e) { alert('這個檔案打不開：請選好丘A4「出圖＋存檔」下載的 zip 或 .pka4'); }
  };
  document.addEventListener('click', (e) => {
    if (!on) return;
    const b = e.target.closest('#saveFile, #openFile, #reset'); if (!b) return;
    e.stopPropagation(); e.preventDefault();
    if (b.id === 'saveFile') saveAll();
    if (b.id === 'openFile') pickFile.click();
    if (b.id === 'reset' && confirm('清空好丘A4？目前做的都會不見（建議先「出圖＋存檔」）')) { S = fresh(); syncAll(); render(); }
  }, true);

  /* ───────── 瀏覽器自動暫存 ───────── */
  const DB = { name: 'packer-a4', store: 'draft' };
  function idb(fn) {
    return new Promise((ok, no) => {
      const req = indexedDB.open(DB.name, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(DB.store);
      req.onerror = () => no(req.error);
      req.onsuccess = () => { const tx = req.result.transaction(DB.store, 'readwrite'); const r = fn(tx.objectStore(DB.store)); tx.oncomplete = () => ok(r && r.result); tx.onerror = () => no(tx.error); };
    });
  }
  let timer = 0, ready = false;
  function autosave() { if (!ready) return; clearTimeout(timer); timer = setTimeout(() => idb((s) => s.put(pack(), 'last')).then(() => on && ($('saveState').textContent = '已自動暫存')).catch(() => {}), 600); }

  /* ───────── 開站 ───────── */
  buildRows();
  (async () => {
    try { unpack(await idb((s) => s.get('last'))); } catch (e) { /* 沒有暫存 */ }
    ready = true; syncAll(); render();
    document.fonts.ready.then(() => render());
  })();

  return { show(v) { on = v; $('saveState').textContent = ''; if (v) render(); } };
})();
