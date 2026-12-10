/* Packer maker｜畫圖引擎＋頁面操作
   數值都在 templates.js（PK_CONFIG）；固定素材（標籤、按鈕、派新歌字、斜色塊）在 assets.js（PK_ASSETS，從 Figma 匯出）。
   一個分頁＝一組圖：速報（4 張）／推薦（TW＋CN）／案例（TW＋CN）。 */
(() => {
  const C = window.PK_CONFIG, A = window.PK_ASSETS;
  const $ = (id) => document.getElementById(id);
  const toCN = window.OpenCC_T2CN ? OpenCC_T2CN.Converter({ from: 'tw', to: 'cn' }) : (s) => s;
  const toTW = window.OpenCC && window.OpenCC !== window.OpenCC_T2CN ? OpenCC.Converter({ from: 'cn', to: 'tw' }) : (s) => s;
  // 打的是繁還是簡：轉簡會變＝有繁體字 → 繁；轉繁會變＝簡；都不變（英文、共用字）當繁
  const isSimp = (v) => toCN(v) === v && toTW(v) !== v;
  const FONT = `${C.font}, 'Noto Sans SC', sans-serif`, FONT_HK = `${C.fontHK}, ${C.font}, 'Noto Sans SC', sans-serif`;
  const MODES = { flash: '發行速報', rec: '發行推薦', case: '發行案例' };
  const TEXT_KEYS = ['slogan', 'artist', 'title', 'song', 'desc'];

  // 還沒填字時預覽先顯示的範例（照 Figma 9～11 月的實例；只在預覽，不會被下載）
  const SAMPLE = {
    flash: { slogan: '時代喧囂，但音樂給我安慰' },
    rec: { artist: '廖欸登 Adam Liao', song: '《各自奔赴的天空》', desc: '聽見一路成長的聲音' },
    case: { artist: 'OHAN', title: 'OHAN 最新個人專輯', song: '《O725》', desc: '就讓避而不談的情緒，\n逐漸成為確認自己活著的證據。' },
  };

  /* ───────── 狀態 ───────── */
  const newTab = (mode = 'flash') => ({
    id: Math.random().toString(36).slice(2), mode,
    slots: Array(8).fill(null), slotAdj: Array(8).fill(null), wideOrder: null, img: null, imgAdj: null,   // wideOrder：750 版每格放第幾張（null＝模版預設）
    src: {}, tw: {}, cn: {}, twEdited: {}, cnEdited: {},
    bg: null, bgColors: [], text: null, liner: null, linerColors: [],
  });
  let tabs = [newTab()], cur = 0;
  const tab = () => tabs[cur];

  /* ───────── 小工具 ───────── */
  const imgCache = new Map();
  function getImg(src) {
    if (!src) return Promise.resolve(null);
    if (!imgCache.has(src)) imgCache.set(src, new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }));
    return imgCache.get(src);
  }
  const asset = (n) => getImg(A[n]);
  // 讀圖：長邊縮到 2000 內、轉成 JPG（製作檔才不會太大）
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
  // 圖片等比鋪滿 (x,y,w,h)，裁中間（＝Figma 的 Fill）
  // a＝使用者調的 { z: 放大倍率 ≥1, x/y: -1～1（-1＝最左／最上，0＝置中）}；沒調就是置中填滿
  function coverDraw(ctx, img, x, y, w, h, a) {
    const z = Math.max(1, (a && a.z) || 1), s = Math.max(w / img.width, h / img.height) * z, sw = w / s, sh = h / s;
    const mx = (img.width - sw) / 2, my = (img.height - sh) / 2;
    ctx.drawImage(img, mx + ((a && a.x) || 0) * mx, my + ((a && a.y) || 0) * my, sw, sh, x, y, w, h);
  }
  const hexA = (hex, a) => { const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };
  // Figma 的線性漸層（gradientTransform）換成 canvas 漸層：精準照 Figma 的方向與位置
  function figGrad(ctx, tf, x, y, w, h, stops) {
    const [[a, b, e]] = tf;
    // 漸層位置 t = a*u + b*v + e（u, v＝在這塊範圍裡 0～1 的相對座標）→ 換成像素座標：t 每 +1 要走的向量＝g/|g|²
    const gx = a / w, gy = b / h, G = gx * gx + gy * gy;
    const p0 = [x - e * gx / G, y - e * gy / G], p1 = [p0[0] + gx / G, p0[1] + gy / G];   // t＝0 和 t＝1 的點
    const g = ctx.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
    stops.forEach(([hex, al, pos]) => g.addColorStop(pos, hexA(hex, al)));
    return g;
  }
  // 字距：用 canvas 原生 letterSpacing（Chrome、Safari 新版都有）
  // 中文字用 textBaseline='middle' 會偏上；改量這串字的實際墨跡，上下置中在 cy
  function inkCenter(ctx, text, x, cy) {
    ctx.textBaseline = 'alphabetic';
    const m = ctx.measureText(text);
    ctx.fillText(text, x, cy + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  }
  function setFont(ctx, weight, size, ls = 0, fam = FONT) {
    ctx.font = `${weight} ${size}px ${fam}`;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${ls}px`;
  }
  const measure = (ctx, s) => ctx.measureText(s).width;
  const NO_START = '，。、！？；：）》」』〉…—,.!?;:)%';
  // 換行：中文一個字一個字斷、英文一個字（word）一個字斷；標點不放行首
  function wrap(ctx, text, maxW) {
    const out = [];
    for (const para of String(text).split('\n')) {
      const toks = para.match(/[A-Za-z0-9À-ž'’.\-&]+|\s+|./gu) || [''];
      let line = '';
      for (const t of toks) {
        const next = line + t;
        if (!line || measure(ctx, next.trimEnd()) <= maxW || (NO_START.includes(t[0]) && t.length === 1)) { line = next; continue; }
        out.push(line.trimEnd()); line = t.trimStart();
      }
      out.push(line.trimEnd());
    }
    return out;
  }
  async function loadFonts(list) {   // list: [ [font, text], ... ]；中文字型是分段下載，要帶實際的字
    try { await Promise.all(list.filter(([, t]) => t).map(([f, t]) => document.fonts.load(f, t))); } catch (e) { /* 字型載不到就用系統字 */ }
  }
  const rr = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2)); };

  /* ───────── 取字（空的用範例字，預覽才用） ───────── */
  function texts(t, lang, sample) {
    const src = lang === 'TW' ? t.tw : t.cn, o = {};
    for (const k of TEXT_KEYS) {
      let v = (src[k] || '').replace(/\s+$/g, '');
      if (!v && sample && SAMPLE[t.mode][k]) v = lang === 'TW' ? SAMPLE[t.mode][k] : toCN(SAMPLE[t.mode][k]);
      o[k] = v;
    }
    o.slogan = (o.slogan || '').replace(/[。．]/g, '').trim();   // 速報標語不放句號（同 11 月交件）
    if (t.mode === 'rec') o.title = o.artist;                 // 推薦：大標題就是音樂人
    if (t.mode === 'case' && !o.title) o.title = o.artist;
    return o;
  }

  /* ───────── ① 發行速報 ───────── */
  function speedFilter(ctx, w, h) {   // 黑白 → 淺藍色彩增值 → 漸層色彩增值
    const F = C.flash.filter;
    ctx.save();
    ctx.globalCompositeOperation = 'color'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = F.tint; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = figGrad(ctx, F.grad.tf, 0, 0, w, h, F.grad.stops); ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
  async function slotImg(t, i) { return getImg(t.slots[i]); }
  const adjOf = (t, i) => (t.slotAdj || [])[i] || null;
  function emptyTile(ctx, x, y, w, h, n) {   // 還沒放圖的格子（只在預覽）
    ctx.fillStyle = '#C7C7CC'; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,255,255,.9)'; setFont(ctx, 700, Math.round(h * 0.28)); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(n), x + w / 2, y + h / 2); ctx.textAlign = 'left';
  }
  // 標語膠囊最長＝maxChars 個全形字的寬（使用者 12-10 指定的長度）
  const pillMax = (P) => P.maxChars * (P.size + P.tracking) + P.padX * 2 + 1;
  async function drawSquare(ctx, t, lang, issues) {
    const S = C.flash.square, tx = texts(t, lang, true);
    const P = S.pill, pf = [`${P.weight} ${P.size}px ${FONT}`, tx.slogan];
    await loadFonts([pf]);
    ctx.fillStyle = S.bg; ctx.fillRect(0, 0, S.w, S.h);
    const base = lang === 'TW' ? 0 : 4;
    for (let i = 0; i < 4; i++) {
      const x = (i % 2) * 500, y = Math.floor(i / 2) * 500, im = await slotImg(t, base + i);
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, 500, 500); ctx.clip();
      im ? coverDraw(ctx, im, x, y, 500, 500, adjOf(t, base + i)) : emptyTile(ctx, x, y, 500, 500, base + i + 1);
      ctx.restore();
    }
    speedFilter(ctx, S.w, S.h);
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(await asset('shape1000'), S.shape.x, S.shape.y, S.shape.w, S.shape.h); ctx.restore();
    ctx.drawImage(await asset('title1000'), S.title.x, S.title.y, S.title.w, S.title.h);
    // 標語白框膠囊
    if (tx.slogan) {
      setFont(ctx, P.weight, P.size, P.tracking);
      const tw = measure(ctx, tx.slogan), w = tw + P.padX * 2, x = P.cx - w / 2, y = P.cy - P.h / 2;
      if (w > pillMax(P)) issues.push(['slogan', `標語太長（最多約 ${P.maxChars} 個中文字），請刪減幾個字`]);
      ctx.strokeStyle = '#FFF'; ctx.lineWidth = P.stroke;
      rr(ctx, x + P.stroke / 2, y + P.stroke / 2, w - P.stroke, P.h - P.stroke, P.radius - P.stroke / 2); ctx.stroke();
      ctx.fillStyle = '#FFF'; ctx.textAlign = 'center';
      inkCenter(ctx, tx.slogan, P.cx, P.cy); ctx.textAlign = 'left';
    }
  }
  async function drawWide(ctx, t, lang, issues) {
    const W = C.flash.wide, tx = texts(t, lang, true), L = W.logo, P = L.pill;
    await loadFonts([[`${P.weight} ${P.size}px ${FONT_HK}`, tx.slogan]]);
    ctx.fillStyle = W.bg; ctx.fillRect(0, 0, W.w, W.h);
    for (let i = 0; i < 8; i++) {
      const n = (t.wideOrder || W.order)[i], x = (i % 4) * W.tileW, y = Math.floor(i / 4) * W.tileH, im = await slotImg(t, n - 1);
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, W.tileW, W.tileH); ctx.clip();
      im ? coverDraw(ctx, im, x + W.imgOffsetX, y, W.imgSize, W.imgSize, adjOf(t, n - 1)) : emptyTile(ctx, x, y, W.tileW, W.tileH, n);
      ctx.restore();
    }
    speedFilter(ctx, W.w, W.h);
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    for (const s of W.shapes) ctx.drawImage(await asset(s.src), s.x, s.y, s.w, s.h);
    ctx.restore();
    // 派新歌立體字＋紅膠囊（整組斜 13.58°）
    ctx.save(); ctx.transform(...L.matrix);
    ctx.drawImage(await asset('logoBack'), L.back.x, L.back.y, L.back.w, L.back.h);
    ctx.drawImage(await asset('logoFront'), L.front.x, L.front.y, L.front.w, L.front.h);
    if (tx.slogan) {
      setFont(ctx, P.weight, P.size, P.tracking, FONT_HK);
      const w = measure(ctx, tx.slogan) + P.padX * 2, x = P.cx - w / 2;
      if (w > pillMax(P)) issues.push(['slogan', `標語太長（最多約 ${P.maxChars} 個中文字），請刪減幾個字`]);
      rr(ctx, x, P.y, w, P.h, P.radius);
      ctx.lineWidth = P.strokeW * 2; ctx.strokeStyle = P.stroke; ctx.stroke();   // 框線在外側：畫兩倍粗再用底色蓋掉內側
      ctx.fillStyle = P.fill; ctx.fill();
      ctx.fillStyle = '#FFF'; ctx.textAlign = 'center';
      inkCenter(ctx, tx.slogan, P.cx, P.y + P.h / 2 + (P.textDy || 0)); ctx.textAlign = 'left';
    }
    ctx.restore();
    const lb = W.label; ctx.drawImage(await asset(lang === 'TW' ? 'lab_sb_tw' : 'lab_sb_cn'), lb.x, lb.y, lb.w, lb.h);
  }

  /* ───────── ②③ 文字區（推薦、案例共用） ───────── */
  // 行頭是全形開括號（《「（…）時，字本身左邊有半格空白 → 量出來往左推掉（同 SV Banner 作法）
  const OPEN_P = '（「『【〈《〔｛〖“‘';
  function hangL(ctx, text) {
    const c = [...text][0];
    if (!c || !OPEN_P.includes(c)) return 0;
    return Math.max(0, -ctx.measureText(c).actualBoundingBoxLeft);
  }
  const fillL = (ctx, text, x, y) => ctx.fillText(text, x - hangL(ctx, text), y);
  async function drawContent(ctx, tx, lang, color, descW, issues) {
    const K = C.content, H1 = K.title[0], H2 = K.title[1];
    await loadFonts([[`${K.titleWeight} 30px ${FONT}`, tx.title], [`${K.song.weight} 15px ${FONT}`, tx.song], [`400 15px ${FONT}`, tx.desc]]);
    // Title 必須一行（同 SV Banner）：H1 → H2 → 每次小 1px；每一級先擠字距（最多擠到字級的 -3%），還塞不下才換下一級
    const maxW = K.safeW, n = [...tx.title].length;
    const steps = [H1, H2];
    for (let z = H2.size - 1; z >= H2.minSize; z--) steps.push({ size: z, tracking: 0 });
    let ts = H2.minSize, tls = 0, fit = false;
    for (const st of steps) {
      setFont(ctx, K.titleWeight, st.size, st.tracking);
      if (measure(ctx, tx.title) - st.tracking <= maxW) { ts = st.size; tls = st.tracking; fit = true; break; }   // 量到的寬含最後一個字後面的字距，扣掉
      if (n < 2) continue;
      setFont(ctx, K.titleWeight, st.size, 0);
      const tr = (maxW - measure(ctx, tx.title)) / (n - 1);   // 剛好塞進去需要的字距（負數）
      if (tr >= st.size * K.titleMinTracking) { ts = st.size; tls = Math.min(tr, st.tracking); fit = true; break; }
    }
    if (!fit) { ts = H2.minSize; tls = H2.minSize * K.titleMinTracking; issues.push(['title', 'Title 太長，縮到最小還放不下，請刪減幾個字']); }
    setFont(ctx, K.desc.weight, K.desc.size, K.desc.tracking);
    const lines = tx.desc ? wrap(ctx, tx.desc, descW) : [];
    if (lines.length > K.desc.maxLines) issues.push(['desc', `介紹最多兩行（現在 ${lines.length} 行），請刪減字數或調整換行`]);
    setFont(ctx, K.song.weight, K.song.size, K.song.tracking);
    const songLines = tx.song ? wrap(ctx, tx.song, K.safeW) : [];
    if (songLines.length > 1) issues.push(['song', '作品名太長，請刪減幾個字']);
    const ctxH = K.titleBoxH + (tx.song ? K.gap + K.song.lineHeight : 0) + (lines.length ? K.gap + K.desc.lineHeight * lines.length : 0);
    const total = ctxH + K.buttonGap + K.button.h + K.padBottom;
    let y = Math.round(K.centerY - total / 2);
    const sub = color === '#FFFFFF' ? hexA('#FFFFFF', K.subOpacityWhite) : color;
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    setFont(ctx, K.titleWeight, ts, tls); ctx.fillStyle = color; fillL(ctx, tx.title, K.x, y + K.titleCy);
    y += K.titleBoxH;
    if (tx.song) { y += K.gap; setFont(ctx, K.song.weight, K.song.size, K.song.tracking); ctx.fillStyle = sub; fillL(ctx, songLines[0], K.x, y + K.song.lineHeight / 2); y += K.song.lineHeight; }
    if (lines.length) {
      y += K.gap; setFont(ctx, K.desc.weight, K.desc.size, K.desc.tracking); ctx.fillStyle = sub;
      lines.slice(0, 3).forEach((l, i) => fillL(ctx, l, K.x, y + K.desc.lineHeight * (i + 0.5)));
      y += K.desc.lineHeight * lines.length;
    }
    y += K.buttonGap;
    ctx.drawImage(await asset(lang === 'TW' ? 'btn_tw' : 'btn_cn'), K.x, y, K.button.w, K.button.h);
  }

  /* ───────── ② 發行推薦 ───────── */
  const recBg = (t) => t.bg || t.bgColors[0] || C.rec.bgDefault;
  function recText(t) {
    if (t.text) return t.text;
    return autoDark(recBg(t));
  }
  async function drawRec(ctx, t, lang, issues) {
    const R = C.rec, tx = texts(t, lang, true), im = await getImg(t.img);
    ctx.fillStyle = SVColor.fill(ctx, recBg(t), 0, 0, R.w, R.h); ctx.fillRect(0, 0, R.w, R.h);
    // 封面：左邊淡出（Figma 的 Mask）
    const k = px(ctx), off = document.createElement('canvas'); off.width = R.w * k; off.height = R.h * k;
    const o = off.getContext('2d'); o.scale(k, k);
    if (im) coverDraw(o, im, R.cover.x, R.cover.y, R.cover.size, R.cover.size, t.imgAdj);
    else { o.fillStyle = 'rgba(255,255,255,.18)'; o.fillRect(R.cover.x, R.cover.y, R.cover.size, R.cover.size); }
    o.globalCompositeOperation = 'destination-in';
    o.fillStyle = figGrad(o, R.mask.tf, R.mask.x, R.mask.y, R.mask.w, R.mask.h, R.mask.stops);
    o.fillRect(R.mask.x, R.mask.y, R.mask.w, R.mask.h);
    ctx.drawImage(off, 0, 0, R.w, R.h);
    // 下方陰影（色彩增值）
    ctx.save(); ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = figGrad(ctx, R.shadow.tf, R.shadow.x, R.shadow.y, R.shadow.w, R.shadow.h, R.shadow.stops);
    ctx.fillRect(0, 0, R.w, R.h); ctx.restore();
    await drawContent(ctx, tx, lang, recText(t), C.content.safeW, issues);
    ctx.drawImage(await asset(lang === 'TW' ? 'lab_tj_tw' : 'lab_tj_cn'), R.label.x, R.label.y, R.label.w, R.label.h);
  }

  /* ───────── ③ 發行案例 ───────── */
  const caseLiner = (t) => t.liner || t.linerColors[0] || C.case.linerDefault;
  async function drawCase(ctx, t, lang, issues) {
    const K = C.case, tx = texts(t, lang, true), im = await getImg(t.img);
    ctx.fillStyle = K.bg; ctx.fillRect(0, 0, K.w, K.h);
    if (im) {   // 模糊大圖（濾色）：底色不透明時看不到，照 Figma 保留
      ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.filter = `blur(${K.blurImg.blur * px(ctx)}px)`;
      coverDraw(ctx, im, K.blurImg.x, K.blurImg.y, K.blurImg.size, K.blurImg.size, t.imgAdj); ctx.restore();
    }
    ctx.fillStyle = SVColor.fill(ctx, caseLiner(t), 0, 0, K.w, K.h); ctx.fillRect(0, 0, K.w, K.h);
    const cv = K.cover;
    ctx.save(); ctx.shadowColor = cv.shadow.color; ctx.shadowBlur = cv.shadow.blur * px(ctx); ctx.shadowOffsetY = cv.shadow.y * px(ctx);
    ctx.fillStyle = '#000'; ctx.fillRect(cv.x, cv.y, cv.size, cv.size); ctx.restore();
    if (im) coverDraw(ctx, im, cv.x, cv.y, cv.size, cv.size, t.imgAdj);
    else { ctx.fillStyle = '#3A3A3C'; ctx.fillRect(cv.x, cv.y, cv.size, cv.size); }
    ctx.save(); ctx.translate(K.textDx || 0, 0);   // 案例文字整組左右微調
    await drawContent(ctx, tx, lang, '#FFFFFF', C.content.safeW, issues);
    ctx.restore();
    ctx.drawImage(await asset(lang === 'TW' ? 'lab_al_tw' : 'lab_al_cn'), K.label.x, K.label.y, K.label.w, K.label.h);
  }

  /* ───────── 每組要出哪幾張 ───────── */
  const clean = (s) => String(s || '').replace(/[\\/:*?"<>|\n]/g, ' ').replace(/\s+/g, ' ').trim();
  function outputs(t) {
    const nk = t.mode === 'case' ? 'title' : 'artist';   // 檔名括號：推薦放音樂人、案例放 Title（案例沒有音樂人欄）
    const twA = clean(texts(t, 'TW', false)[nk]), cnA = clean(texts(t, 'CN', false)[nk]);
    if (t.mode === 'flash') return [
      { key: 'sqTW', name: '速報TW_1000x1000', w: 1000, h: 1000, draw: (c, i) => drawSquare(c, t, 'TW', i) },
      { key: 'sqCN', name: '速報CN_1000x1000', w: 1000, h: 1000, draw: (c, i) => drawSquare(c, t, 'CN', i) },
      { key: 'TW', name: '速報TW_750x390', w: 750, h: 390, scale: 2, draw: (c, i) => drawWide(c, t, 'TW', i) },
      { key: 'CN', name: '速報CN_750x390', w: 750, h: 390, scale: 2, draw: (c, i) => drawWide(c, t, 'CN', i) },
    ];
    const f = t.mode === 'rec' ? drawRec : drawCase, p = t.mode === 'rec' ? '推薦' : '案例';
    return [
      { key: 'TW', name: `${p}TW(${twA})_750x390`, w: 750, h: 390, scale: 2, draw: (c, i) => f(c, t, 'TW', i) },
      { key: 'CN', name: `${p}CN(${cnA})_750x390`, w: 750, h: 390, scale: 2, draw: (c, i) => f(c, t, 'CN', i) },
    ];
  }
  const FOLDER = { flash: '1-發行速報', rec: '2-發行推薦', case: '3-發行案例' };

  /* ───────── 缺什麼（點出圖才檢查、才標紅） ───────── */
  function missing(t) {
    const m = [];
    if (t.mode === 'flash') t.slots.forEach((s, i) => { if (!s) m.push(['slot' + i, '']); });
    else if (!t.img) m.push(['img', '']);
    const need = t.mode === 'flash' ? ['slogan'] : t.mode === 'case' ? ['title', 'song'] : ['artist', 'song'];
    for (const k of need) { if (!(t.tw[k] || '').trim()) m.push([k, '必填']); }
    return m;
  }

  /* ───────── 自動抓色 ───────── */
  function rgb2hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0, s = 0;
    if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; }
    return [h, s, l];
  }
  function hsl2hex(h, s, l) {
    const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
    const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
    return '#' + [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
  }
  const rgbHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase();
  const lum = (hex) => { const n = parseInt(String(hex).slice(1, 7), 16); return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; };
  // 底色很亮 → 字改深色（同色系、很深），否則白字
  function autoDark(bg) {
    if (typeof bg !== 'string' || lum(bg) <= C.rec.darkText) return '#FFFFFF';
    const n = parseInt(bg.slice(1, 7), 16), [h, s] = rgb2hsl(n >> 16, (n >> 8) & 255, n & 255);
    return hsl2hex(h, Math.min(Math.max(s, 0.3), 0.45), 0.23);
  }
  function pixels(img, n = 64) {
    const cv = document.createElement('canvas'); cv.width = n; cv.height = n;
    const ctx = cv.getContext('2d', { willReadFrequently: true }); coverDraw(ctx, img, 0, 0, n, n);
    return ctx.getImageData(0, 0, n, n).data;
  }
  function dominant(img) {   // 有顏色的像素權重高，取前幾個不同的色
    const px = pixels(img), buckets = new Map();
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i], g = px[i + 1], b = px[i + 2], [, s, l] = rgb2hsl(r, g, b);
      const w = 0.25 + s * (1 - Math.abs(l - 0.5) * 1.6), key = (r >> 5) << 6 | (g >> 5) << 3 | (b >> 5);
      const o = buckets.get(key) || { r: 0, g: 0, b: 0, w: 0 };
      o.r += r * w; o.g += g * w; o.b += b * w; o.w += w; buckets.set(key, o);
    }
    const list = [...buckets.values()].sort((a, b) => b.w - a.w).map((o) => [o.r / o.w, o.g / o.w, o.b / o.w]);
    const out = [];
    for (const c of list) {
      if (out.every((d) => Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2]) > 60)) out.push(c);
      if (out.length >= 4) break;
    }
    return out;
  }
  // 推薦：封面最左邊那條的平均色＝跟淡出接得起來的底色
  function edgeColor(img) {
    const n = 64, px = pixels(img, n); let r = 0, g = 0, b = 0, c = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < 4; x++) { const i = (y * n + x) * 4; r += px[i]; g += px[i + 1]; b += px[i + 2]; c++; }
    return rgbHex(r / c, g / c, b / c);
  }
  // SV Banner 的取色（feature自動化 extractColors＋readable）：回傳 [h, s, l] 陣列
  function pickReadable(img) {
    const px = pixels(img), buckets = new Map();
    for (let i = 0; i < px.length; i += 4) {
      const r = px[i], g = px[i + 1], b = px[i + 2], [, s, l] = rgb2hsl(r, g, b);
      const w = 0.25 + s * (1 - Math.abs(l - 0.5) * 1.6), key = (r >> 4) << 8 | (g >> 4) << 4 | (b >> 4);
      const o = buckets.get(key) || { r: 0, g: 0, b: 0, w: 0 };
      o.r += r * w; o.g += g * w; o.b += b * w; o.w += w; buckets.set(key, o);
    }
    const list = [...buckets.values()].sort((a, b) => b.w - a.w), out = [], hexes = [];
    const K = C.case.pick;
    for (const o of list) {
      const [h, s, l] = rgb2hsl(o.r / o.w, o.g / o.w, o.b / o.w);
      const adj = [h, Math.min(s, K.maxS), Math.min(Math.max(l, K.minL), K.maxL)], hx = hsl2hex(...adj);
      const n = parseInt(hx.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255];
      if (hexes.every((d) => Math.hypot(c[0] - d[0], c[1] - d[1], c[2] - d[2]) > 38)) { out.push(adj); hexes.push(c); }
      if (out.length >= C.suggestColors) break;
    }
    return out;
  }
  function autoColors(t, img) {
    const dom = dominant(img);
    if (t.mode === 'rec') {
      const list = [edgeColor(img), ...dom.map(([r, g, b]) => { const [h, s, l] = rgb2hsl(r, g, b); return hsl2hex(h, Math.min(s, 0.6), Math.min(l, 0.3)); })];
      t.bgColors = [...new Set(list)].slice(0, C.suggestColors);
    }
    if (t.mode === 'case' || t.mode === 'rec') {
      // 跟 SV Banner 同一套：有顏色的像素權重高 → 調成白字看得清楚的亮度、彩度 → 挑 4 個不像的色
      // 再用每個色做「同色深 → 淺」的漸層（Figma 11 月案例也是同色系漸層）
      const picks = pickReadable(img), [h0, s0, l0] = picks[0] || [0, 0, 0.3];
      const grad = ([h, s2, l]) => ({ type: 'linear', dir: 'lr', angle: 90,
        stops: [hsl2hex(h, s2, Math.max(0.08, l * 0.45)), hsl2hex(h, Math.min(s2, 0.6), Math.min(0.62, l + 0.2))] });
      const list = [...picks.slice(0, 2).map(grad), ...picks.slice(0, 2).map(([h, s2, l]) => hsl2hex(h, s2, l))];
      if (!picks.length) list.push(grad([h0, s0, l0]));
      t.linerColors = list.slice(0, C.suggestColors);
    }
  }

  /* ───────── 畫預覽 ───────── */
  let token = 0;
  // 開一張實際像素＝設計尺寸×倍率的畫布，座標仍用設計尺寸
  async function paint(o, issues) {
    const k = o.scale || 1, cv = document.createElement('canvas');
    cv.width = o.w * k; cv.height = o.h * k;
    const ctx = cv.getContext('2d'); ctx.scale(k, k);
    await o.draw(ctx, issues); return cv;
  }
  const px = (ctx) => ctx.getTransform().a;   // 模糊、陰影不吃縮放，要自己乘倍率
  async function render() {
    const my = ++token, t = tab(), issues = [];
    const outs = outputs(t);
    for (const o of outs) {
      const cv = $('cv-' + o.key); if (!cv) continue;
      const tmp = await paint(o, issues);
      if (my !== token) return;
      cv.width = tmp.width; cv.height = tmp.height; cv.getContext('2d').drawImage(tmp, 0, 0);
    }
    // 預覽標頭固定只寫「繁／簡」，尺寸看旁邊的灰字（使用者 2026-12-10）；檔名仍是完整的
    showIssues(issues);
    drawTabThumb(cur);
    autosave();
  }
  function showIssues(issues) {
    document.querySelectorAll('[data-msg]').forEach((m) => {
      if (m.dataset.req) return;
      const hit = issues.find(([k]) => k === m.dataset.msg);
      m.textContent = hit ? hit[1] : ''; m.className = 'msg' + (hit ? ' err' : '');
    });
    lastIssues = issues;
  }
  let lastIssues = [];

  /* ───────── 分頁 ───────── */
  function tabLabel(t) {
    const a = ((t.mode === 'case' ? t.tw.title || t.tw.artist : t.tw.artist) || '').trim();
    return t.mode === 'flash' ? '發行速報' : `${MODES[t.mode].slice(2)}${a ? '・' + a : ''}`;
  }
  function renderTabs() {
    const nav = $('tabs'); nav.innerHTML = '';
    tabs.forEach((t, i) => {
      const d = document.createElement('div'); d.className = 'tab' + (i === cur ? ' on' : ''); d.draggable = true; d.dataset.i = i;
      const b = document.createElement('button'); b.type = 'button';
      const cv = document.createElement('canvas'); cv.width = 240; cv.height = 125; cv.id = 'thumb-' + t.id;
      const sp = document.createElement('span'); sp.textContent = sp.title = tabLabel(t);
      b.append(cv, sp); b.onclick = () => { if (cur !== i) { cur = i; syncUI(); render(); renderTabs(); } };
      d.appendChild(b);
      if (tabs.length > 1) {
        const x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.title = '刪除這組'; x.setAttribute('aria-label', '刪除這組');
        x.innerHTML = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
        x.onclick = (e) => { e.stopPropagation(); if (!confirm(`刪除「${tabLabel(t)}」這組？`)) return; tabs.splice(i, 1); cur = Math.min(cur, tabs.length - 1); syncUI(); render(); renderTabs(); };
        d.appendChild(x);
      }
      // 拖曳換順序
      d.ondragstart = (e) => { e.dataTransfer.setData('text/tab', i); d.classList.add('dragging'); };
      d.ondragend = () => d.classList.remove('dragging');
      d.ondragover = (e) => { if (![...e.dataTransfer.types].includes('text/tab')) return; e.preventDefault(); const r = d.getBoundingClientRect(); d.classList.toggle('drop-l', e.clientX < r.left + r.width / 2); d.classList.toggle('drop-r', e.clientX >= r.left + r.width / 2); };
      d.ondragleave = () => d.classList.remove('drop-l', 'drop-r');
      d.ondrop = (e) => {
        e.preventDefault(); const from = +e.dataTransfer.getData('text/tab'), right = d.classList.contains('drop-r'); d.classList.remove('drop-l', 'drop-r');
        let to = i + (right ? 1 : 0); if (from < to) to--; if (from === to) return;
        const keep = tabs[cur]; const [m] = tabs.splice(from, 1); tabs.splice(to, 0, m); cur = tabs.indexOf(keep); renderTabs(); autosave();
      };
      nav.appendChild(d);
      drawTabThumb(i);
    });
    const add = document.createElement('button'); add.type = 'button'; add.className = 'tab-add';
    add.innerHTML = '<b>＋</b>新增一組';
    add.onclick = () => { tabs.push(newTab(nextMode())); cur = tabs.length - 1; syncUI(); render(); renderTabs(); };
    nav.appendChild(add);
  }
  // 新增時猜下一組要做什麼：速報 → 推薦 → 案例
  const nextMode = () => { const has = (m) => tabs.some((t) => t.mode === m); return !has('flash') ? 'flash' : !has('rec') ? 'rec' : !has('case') ? 'case' : tab().mode; };
  async function drawTabThumb(i) {
    const t = tabs[i], cv = t && $('thumb-' + t.id); if (!cv) return;
    const src = $('cv-TW');
    if (i === cur) { cv.getContext('2d').drawImage(src, 0, 0, cv.width, cv.height); }
    else {
      const o = outputs(t).find((x) => x.key === 'TW'), tmp = await paint(o, []);
      cv.getContext('2d').drawImage(tmp, 0, 0, cv.width, cv.height);
    }
    const sp = cv.nextSibling; if (sp) sp.textContent = sp.title = tabLabel(t);
  }

  /* ───────── 左側面板 ───────── */
  function syncUI() {
    const t = tab();
    document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === t.mode));
    document.querySelectorAll('[data-m]').forEach((el) => { el.hidden = !el.dataset.m.split(' ').includes(t.mode); });
    document.querySelectorAll('[data-k]').forEach((el) => { const k = el.dataset.k; el.value = t.src[k] ?? t.tw[k] ?? ''; el.placeholder = '例：' + (SAMPLE[t.mode][el.dataset.k] || '').replace('\n', ''); });
    document.querySelectorAll('[data-tw]').forEach((el) => { el.value = t.tw[el.dataset.tw] || ''; el.placeholder = (SAMPLE[t.mode][el.dataset.tw] || '').replace('\n', ''); });
    document.querySelectorAll('[data-cn]').forEach((el) => { el.value = t.cn[el.dataset.cn] || ''; el.placeholder = toCN(SAMPLE[t.mode][el.dataset.cn] || '').replace('\n', ''); });
    document.querySelectorAll('.field.bad, .slot.bad, .drop.bad').forEach((el) => el.classList.remove('bad'));
    syncWideReset(); syncAdj();
    document.querySelectorAll('[data-req]').forEach((m) => { m.textContent = ''; delete m.dataset.req; });
    drawSlots(); drawDrop(); drawSwatches();
  }
  // 模式切換
  document.querySelectorAll('#modeSeg button').forEach((b) => (b.onclick = () => {
    const t = tab(); if (t.mode === b.dataset.mode) return;
    t.mode = b.dataset.mode;
    if (t.img) getImg(t.img).then((im) => { if (im) autoColors(t, im); drawSwatches(); render(); });
    syncUI(); render(); renderTabs();
  }));
  // 文字：一格輸入（繁簡都行）→ 自動轉出另一種；「分開改」展開的繁、簡兩格可手動蓋掉
  const autoTW = (t, k) => { const v = t.src[k] || ''; return isSimp(v) ? toTW(v) : v; };
  const autoCN = (t, k) => { const v = t.src[k] || ''; return isSimp(v) ? v : toCN(v); };
  function fillAuto(t, k) {
    if (!t.twEdited[k]) t.tw[k] = autoTW(t, k);
    if (!t.cnEdited[k]) t.cn[k] = autoCN(t, k);
    const a = document.querySelector(`[data-tw="${k}"]`), c = document.querySelector(`[data-cn="${k}"]`);
    if (a && a !== document.activeElement) a.value = t.tw[k];
    if (c && c !== document.activeElement) c.value = t.cn[k];
  }
  document.querySelectorAll('[data-k]').forEach((el) => el.addEventListener('input', () => {
    const t = tab(), k = el.dataset.k; t.src[k] = el.value; fillAuto(t, k);
    el.closest('.field').classList.remove('bad'); const m = document.querySelector(`[data-msg="${k}"]`); if (m && m.dataset.req) { m.textContent = ''; delete m.dataset.req; }
    render(); if (k === 'artist' || k === 'title') renderTabsLabel();
  }));
  [['tw', 'twEdited', autoTW], ['cn', 'cnEdited', autoCN]].forEach(([lang, flag, auto]) => {
    document.querySelectorAll(`[data-${lang}]`).forEach((el) => {
      const k = el.dataset[lang];
      el.addEventListener('input', () => { const t = tab(); t[lang][k] = el.value; t[flag][k] = el.value !== '' && el.value !== auto(t, k); render(); if (k === 'artist') renderTabsLabel(); });
      el.addEventListener('blur', () => { const t = tab(); if (!el.value) { t[flag][k] = false; t[lang][k] = auto(t, k); el.value = t[lang][k]; render(); } });
    });
  });
  $('splitBtn').onclick = () => {
    const on = document.querySelector('.text-step').classList.toggle('split');
    $('splitBtn').textContent = on ? '收起繁／簡' : '轉錯字？點此細調';
  };
  /* ── 速報 750：在預覽圖上拖曳兩格互換（1000×1000 不受影響） ── */
  ['cv-TW', 'cv-CN'].forEach((id) => {
    const cv = $(id); let from = -1, snap = null;
    const tileAt = (e) => {
      const W = C.flash.wide, r = cv.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width * W.w, y = (e.clientY - r.top) / r.height * W.h;
      if (x < 0 || y < 0 || x >= W.w || y >= W.h) return -1;
      return Math.floor(y / W.tileH) * 4 + Math.floor(x / W.tileW);
    };
    const mark = (to) => {   // 拖的那格白虛線、要放的那格白底
      const W = C.flash.wide, k = cv.width / W.w, c = cv.getContext('2d');
      c.drawImage(snap, 0, 0); c.save(); c.scale(k, k);
      const box = (i) => [(i % 4) * W.tileW, Math.floor(i / 4) * W.tileH, W.tileW, W.tileH];
      if (to >= 0 && to !== from) { c.fillStyle = 'rgba(255,255,255,.35)'; c.fillRect(...box(to)); }
      c.setLineDash([6, 4]); c.lineWidth = 2; c.strokeStyle = '#FFF'; c.strokeRect(...box(from).map((v, j) => v + (j < 2 ? 2 : -4)));
      c.restore();
    };
    cv.addEventListener('pointerdown', (e) => {
      if (tab().mode !== 'flash' || document.documentElement.classList.contains('cp-gradmode')) return;
      from = tileAt(e); if (from < 0) return;
      snap = document.createElement('canvas'); snap.width = cv.width; snap.height = cv.height; snap.getContext('2d').drawImage(cv, 0, 0);
      cv.setPointerCapture(e.pointerId); cv.classList.add('panning'); mark(-1);
    });
    cv.addEventListener('pointermove', (e) => { if (from >= 0) mark(tileAt(e)); });
    const end = (e) => {
      if (from < 0) return;
      const to = e.type === 'pointerup' ? tileAt(e) : -1, t = tab(); cv.classList.remove('panning');
      if (to >= 0 && to !== from) {
        const o = [...(t.wideOrder || C.flash.wide.order)]; [o[from], o[to]] = [o[to], o[from]]; t.wideOrder = o; syncWideReset();
      }
      from = -1; snap = null; render();
    };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  });
  function syncWideReset() {
    const t = tab(), on = t.mode === 'flash';
    $('cv-TW').classList.toggle('pannable', on); $('cv-CN').classList.toggle('pannable', on);
    $('wideReset').hidden = !(on && t.wideOrder && t.wideOrder.join() !== C.flash.wide.order.join());
  }
  $('wideReset').onclick = () => { tab().wideOrder = null; syncWideReset(); render(); };
  /* ── 單張圖縮放／位置（平常收合） ── */
  let adjSel = 0;
  const slotAdjArr = (t) => (t.slotAdj = t.slotAdj || Array(8).fill(null));
  function curAdj(make) {   // 目前在調的那張（速報＝選中的格子；推薦／案例＝那張圖）
    const t = tab();
    if (t.mode === 'flash') { const A = slotAdjArr(t); if (!A[adjSel] && make) A[adjSel] = { z: 1, x: 0, y: 0 }; return A[adjSel]; }
    if (!t.imgAdj && make) t.imgAdj = { z: 1, x: 0, y: 0 }; return t.imgAdj;
  }
  function syncAdj() {
    const t = tab(), box = $('adjBox'), flash = t.mode === 'flash';
    const host = document.querySelector(flash ? 'section[data-m="flash"]' : 'section[data-m="rec case"]');
    if (box.parentNode !== host) host.appendChild(box);
    const has = flash ? t.slots.some(Boolean) : !!t.img; box.hidden = !has;
    if (!has) return;
    if (flash && !t.slots[adjSel]) adjSel = t.slots.findIndex(Boolean);
    const pick = $('adjPick'); pick.hidden = !flash; pick.innerHTML = '';
    if (flash) t.slots.forEach((u, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = i + 1; b.disabled = !u; b.className = i === adjSel ? 'on' : '';
      if (adjOf(t, i)) b.classList.add('done');
      b.onclick = () => { adjSel = i; syncAdj(); }; pick.appendChild(b);
    });
    const a = curAdj(false) || { z: 1, x: 0, y: 0 };
    $('adjZ').value = Math.round(a.z * 100); $('adjX').value = Math.round(a.x * 100); $('adjY').value = Math.round(a.y * 100);
    $('adjZv').textContent = Math.round(a.z * 100) + '%';
  }
  [['adjZ', 'z'], ['adjX', 'x'], ['adjY', 'y']].forEach(([id, k]) => $(id).addEventListener('input', (e) => {
    const a = curAdj(true); a[k] = +e.target.value / 100; $('adjZv').textContent = Math.round(a.z * 100) + '%';
    const p = $('adjPick').children[adjSel]; if (p) p.classList.add('done');
    render();
  }));
  $('adjReset').onclick = () => {
    const t = tab(); if (t.mode === 'flash') slotAdjArr(t)[adjSel] = null; else t.imgAdj = null;
    syncAdj(); render();
  };
  const renderTabsLabel = () => { const sp = document.querySelector(`#thumb-${tab().id}`)?.nextSibling; if (sp) sp.textContent = sp.title = tabLabel(tab()); };

  /* ── 速報：8 格 ── */
  let slotTarget = 0;
  function drawSlots() {
    const box = $('slots'), t = tab(); box.innerHTML = '';
    // 1～4、5～8 各包一層框
    const groups = [['繁中版（TW）', '1～4'], ['簡中版（CN）', '5～8']].map(([name, range]) => {
      const g = document.createElement('div'); g.className = 'slot-group';
      g.innerHTML = `<p class="slot-cap"><b>${name}</b><span>${range}</span></p><div class="slot-grid"></div>`;
      box.appendChild(g); return g.querySelector('.slot-grid');
    });
    for (let i = 0; i < 8; i++) {
      const s = document.createElement('div'); s.className = 'slot' + (t.slots[i] ? ' has' : '') + (i === 4 ? ' cn-start' : ''); s.dataset.i = i;
      s.innerHTML = `<span class="no">${i + 1}</span>` + (t.slots[i] ? `<img src="${t.slots[i]}" alt="" draggable="false">` : '<b>＋</b>');
      if (t.slots[i]) {
        s.draggable = true;
        const x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.title = '刪除這張'; x.setAttribute('aria-label', '刪除這張');
        x.innerHTML = '<svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
        x.onclick = (e) => { e.stopPropagation(); t.slots[i] = null; slotAdjArr(t)[i] = null; drawSlots(); render(); syncAdj(); };
        s.appendChild(x);
      }
      s.onclick = () => { slotTarget = i; $('slotFile').click(); };
      s.ondragstart = (e) => { e.dataTransfer.setData('text/slot', i); s.classList.add('dragging'); };
      s.ondragend = () => s.classList.remove('dragging');
      s.ondragover = (e) => { e.preventDefault(); s.classList.add('over'); };
      s.ondragleave = () => s.classList.remove('over');
      s.ondrop = async (e) => {
        e.preventDefault(); s.classList.remove('over');
        const from = e.dataTransfer.getData('text/slot');
        if (from !== '') {   // 格子之間拖：拿起來插到這格，中間的往前／往後挪（先判斷這個，Chrome 拖圖片時也會夾帶檔案）
          const f = +from; if (f === i) return;
          const [it] = t.slots.splice(f, 1); t.slots.splice(i, 0, it);
          const A = slotAdjArr(t), [ia] = A.splice(f, 1); A.splice(i, 0, ia); drawSlots(); render(); syncAdj(); return;
        }
        if (e.dataTransfer.files.length) return addSlotFiles([...e.dataTransfer.files], i);
      };
      groups[i < 4 ? 0 : 1].appendChild(s);
    }
  }
  // 放圖：從第 start 格開始，依序填進空格（第 start 格有圖就直接換掉）
  async function addSlotFiles(files, start) {
    const t = tab(); files = files.filter((f) => /^image\//.test(f.type)); if (!files.length) return;
    let i = start;
    for (const f of files) {
      if (i !== start) while (i < 8 && t.slots[i]) i++;
      if (i >= 8) break;
      t.slots[i] = await readImage(f); slotAdjArr(t)[i] = null; adjSel = i; i++;
    }
    drawSlots(); render(); syncAdj();
  }
  $('slotFile').onchange = (e) => { addSlotFiles([...e.target.files], slotTarget); e.target.value = ''; };

  /* ── 推薦／案例：一張圖 ── */
  function drawDrop() {
    const t = tab(), has = !!t.img;
    $('thumb').hidden = !has; if (has) $('thumb').src = t.img;
    $('dropX').hidden = !has; $('dropTxt').hidden = has; $('drop').classList.toggle('has', has);
  }
  async function setImg(dataUrl) {
    const t = tab(); t.img = dataUrl; t.imgAdj = null; t.bg = null; t.liner = null; t.bgColors = []; t.linerColors = [];
    const im = await getImg(dataUrl); if (im) autoColors(t, im);
    $('drop').classList.remove('bad'); drawDrop(); drawSwatches(); render(); syncAdj();
  }
  $('file').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) setImg(await readImage(f)); };
  $('dropX').onclick = (e) => { e.preventDefault(); e.stopPropagation(); const t = tab(); t.img = null; t.imgAdj = null; t.bgColors = []; t.linerColors = []; drawDrop(); drawSwatches(); render(); syncAdj(); };
  const drop = $('drop');
  drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = async (e) => { e.preventDefault(); drop.classList.remove('over'); const f = [...e.dataTransfer.files].find((x) => /^image\//.test(x.type)); if (f) setImg(await readImage(f)); };
  // ⌘V 貼上
  document.addEventListener('paste', async (e) => {
    if (/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName)) return;
    const files = [...(e.clipboardData?.files || [])].filter((f) => /^image\//.test(f.type)); if (!files.length) return;
    e.preventDefault();
    if (tab().mode === 'flash') { const i = tab().slots.findIndex((s) => !s); addSlotFiles(files, i < 0 ? 0 : i); }
    else setImg(await readImage(files[0]));
  });

  /* ── 調色盤 ── */
  function swatchRow(el, { colors, get, set, defaultChip, defaultTag = '預設', recommend = true, opaque = true, solidOnly = false, start }) {
    el.innerHTML = '';
    const cur = get(); let matched = false;
    const all = () => el.querySelectorAll('button, .picker');
    const select = (n) => all().forEach((x) => x.classList.toggle('on', x === n));
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    if (defaultChip !== undefined) {
      const b = document.createElement('button'); b.type = 'button'; b.style.background = SVColor.css ? SVColor.css(defaultChip) : defaultChip; b.dataset.tag = defaultTag; b.title = defaultTag;
      if (cur === null) { b.classList.add('on'); matched = true; }
      b.onclick = () => { select(b); set(null); render(); }; el.appendChild(b);
    }
    colors.forEach((c, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.style.background = SVColor.css ? SVColor.css(c) : c; b.title = typeof c === 'string' ? c : '漸層';
      if (i === 0 && recommend && defaultChip === undefined) b.dataset.tag = '推薦';
      if (cur !== null && same(c, cur)) { b.classList.add('on'); matched = true; }
      b.onclick = () => { select(b); set(c); render(); }; el.appendChild(b);
    });
    const p = document.createElement('button'); p.type = 'button'; p.className = 'picker'; p.title = '自己調色'; p.appendChild(document.createElement('span'));
    p.onclick = () => SVColor.open(p, get(), start(), (c) => { select(p); set(c); render(); }, { opaque, solidOnly });
    if (!matched) p.classList.add('on');
    el.appendChild(p);
  }
  function drawSwatches() {
    const t = tab();
    if (t.mode === 'rec') {
      // 底色：沒選＝第一個建議色（封面左邊接色）
      swatchRow($('bgSwatches'), {
        colors: t.bgColors.length ? t.bgColors : [C.rec.bgDefault], get: () => t.bg ?? (t.bgColors[0] || C.rec.bgDefault),
        set: (c) => { t.bg = c; drawSwatches(); }, solidOnly: true, start: () => recBg(t),
      });
      swatchRow($('textSwatches'), {
        colors: ['#FFFFFF', autoDark('#FFFFFF')], get: () => t.text, set: (c) => (t.text = c),
        defaultChip: recText({ ...t, text: null }), defaultTag: '自動', recommend: false, solidOnly: true, start: () => recText(t),
      });
    }
    if (t.mode === 'case') {
      swatchRow($('linerSwatches'), {
        colors: t.linerColors.length ? t.linerColors : [C.case.linerDefault], get: () => t.liner ?? (t.linerColors[0] || C.case.linerDefault),
        set: (c) => (t.liner = c), start: () => caseLiner(t),
      });
    }
  }

  /* ───────── 出圖 ───────── */
  // 畫面上顯示 750x390；存成檔案時 2 倍圖加 @2x
  const fileName = (o) => o.name + ((o.scale || 1) > 1 ? `@${o.scale}x` : '');
  async function blobOf(o) {
    const cv = await paint(o, []);
    return new Promise((ok) => cv.toBlob((b) => ok(b), 'image/jpeg', C.jpgQuality));
  }
  async function issuesOf(t) {
    const list = [];
    for (const o of outputs(t)) await paint(o, list);
    return list;
  }
  // 檢查全部分頁：缺圖、缺字、字太多 → 跳到那組、標紅，不下載
  async function blocked(list) {
    for (const t of list) {
      const miss = missing(t), over = await issuesOf(t);
      if (!miss.length && !over.length) continue;
      cur = tabs.indexOf(t); syncUI(); await render(); renderTabs();
      for (const [k, txt] of miss) {
        if (k.startsWith('slot')) document.querySelector(`.slot[data-i="${k.slice(4)}"]`)?.classList.add('bad');
        else if (k === 'img') $('drop').classList.add('bad');
        else {
          document.querySelector(`[data-k="${k}"]`)?.closest('.field').classList.add('bad');
          const m = document.querySelector(`[data-msg="${k}"]`); if (m) { m.textContent = txt; m.className = 'msg err'; m.dataset.req = 1; }
        }
      }
      return true;
    }
    return false;
  }
  function save(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  document.querySelectorAll('[data-dl]').forEach((b) => (b.onclick = async () => {
    if (await blocked([tab()])) return;
    const o = outputs(tab()).find((x) => x.key === b.dataset.dl); save(await blobOf(o), fileName(o) + '.jpg');
  }));
  const today = () => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
  $('saveFile').onclick = async () => {
    const btn = $('saveFile'); if (btn.disabled) return;
    if (await blocked(tabs)) return;
    btn.disabled = true;
    try {
      const files = [], used = new Set();
      for (const t of tabs) for (const o of outputs(t)) {
        let p = `${FOLDER[t.mode]}/${fileName(o)}.jpg`, n = 2;
        while (used.has(p)) p = `${FOLDER[t.mode]}/${fileName(o)}-${n++}.jpg`;
        used.add(p); files.push({ name: p, data: new Uint8Array(await (await blobOf(o)).arrayBuffer()) });
      }
      files.push({ name: `${today()} Packer maker.pkbanner`, data: new TextEncoder().encode(JSON.stringify(packAll())) });
      save(makeZip(files), `${today()} Packer maker.zip`);
      $('saveState').textContent = '已下載';
    } finally { btn.disabled = false; }
  };

  // 簡易 zip（不壓縮；JPG 本來就壓過了）
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (u8) => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function makeZip(files) {
    const enc = new TextEncoder(), parts = [], central = []; let offset = 0;
    for (const f of files) {
      const name = enc.encode(f.name), crc = crc32(f.data), size = f.data.length;
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034B50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint32(14, crc, true); h.setUint32(18, size, true); h.setUint32(22, size, true); h.setUint16(26, name.length, true);
      parts.push(h, name, f.data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014B50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint32(16, crc, true); c.setUint32(20, size, true); c.setUint32(24, size, true); c.setUint16(28, name.length, true);
      c.setUint32(42, offset, true); central.push(c, name);
      offset += 30 + name.length + size;
    }
    const cSize = central.reduce((s, x) => s + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054B50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cSize, true); e.setUint32(16, offset, true);
    return new Blob([...parts, ...central, e], { type: 'application/zip' });
  }
  async function textFromZip(file, ext) {
    const u8 = new Uint8Array(await file.arrayBuffer()), dv = new DataView(u8.buffer), dec = new TextDecoder();
    let e = u8.length - 22; while (e >= 0 && dv.getUint32(e, true) !== 0x06054B50) e--; if (e < 0) return null;
    let p = dv.getUint32(e + 16, true);
    for (let i = 0, n = dv.getUint16(e + 10, true); i < n; i++) {
      const method = dv.getUint16(p + 10, true), size = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), off = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
      p += 46 + nl + dv.getUint16(p + 30, true) + dv.getUint16(p + 32, true);
      if (!name.toLowerCase().endsWith(ext) || name.includes('__MACOSX')) continue;
      const start = off + 30 + dv.getUint16(off + 26, true) + dv.getUint16(off + 28, true), raw = u8.subarray(start, start + size);
      if (method === 0) return dec.decode(raw);
      if (method === 8) return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }
    return null;
  }

  /* ───────── 製作檔＋瀏覽器自動暫存 ───────── */
  const KEYS = ['mode', 'slots', 'slotAdj', 'wideOrder', 'img', 'imgAdj', 'src', 'tw', 'cn', 'twEdited', 'cnEdited', 'bg', 'bgColors', 'text', 'liner', 'linerColors'];
  const packAll = () => ({ app: 'packer-banner', v: 1, cur, tabs: tabs.map((t) => Object.fromEntries(KEYS.map((k) => [k, t[k]]))) });
  function unpackAll(o) {
    if (!o || o.app !== 'packer-banner' || !Array.isArray(o.tabs) || !o.tabs.length) return false;
    tabs = o.tabs.map((x) => ({ ...newTab(), ...Object.fromEntries(KEYS.filter((k) => k in x).map((k) => [k, x[k]])) }));
    cur = Math.min(o.cur || 0, tabs.length - 1); return true;
  }
  $('openFile').onclick = () => $('workFile').click();
  $('workFile').onchange = async (e) => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const txt = /\.zip$/i.test(f.name) ? await textFromZip(f, '.pkbanner') : await f.text();
      if (!txt || !unpackAll(JSON.parse(txt))) throw 0;
      syncUI(); renderTabs(); render();
    } catch (err) { alert('這個檔案打不開：請選「出圖＋存檔」下載的 zip 或 .pkbanner'); }
  };
  $('reset').onclick = () => {
    if (!confirm('清空頁面？目前做的都會不見（建議先「出圖＋存檔」）')) return;
    tabs = [newTab()]; cur = 0; syncUI(); renderTabs(); render();
  };
  const DB = { name: 'packer-banner', store: 'draft' };
  function idb(fn) {
    return new Promise((ok, no) => {
      const req = indexedDB.open(DB.name, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(DB.store);
      req.onerror = () => no(req.error);
      req.onsuccess = () => { const tx = req.result.transaction(DB.store, 'readwrite'); const r = fn(tx.objectStore(DB.store)); tx.oncomplete = () => ok(r && r.result); tx.onerror = () => no(tx.error); };
    });
  }
  let saveTimer = 0, ready = false;
  function autosave() {
    if (!ready) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => idb((s) => s.put(packAll(), 'last')).then(() => ($('saveState').textContent = '已自動暫存')).catch(() => {}), 600);
  }

  /* ───────── 開站 ───────── */
  (async () => {
    try { const o = await idb((s) => s.get('last')); unpackAll(o); } catch (e) { /* 沒有暫存 */ }
    ready = true;
    syncUI(); renderTabs(); render();
    document.fonts.ready.then(() => render());
  })();
})();
