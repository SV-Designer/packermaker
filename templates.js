/* ═══════════════════════════════════════════════════════════
   Packer maker 模版設定檔（要改版面數值，只改這個檔）
   數值全部照 Figma「Packer 官網（2026）」的 Templete 頁，單位 px。
   怎麼改 → 看同資料夾的「怎麼改.md」
   ═══════════════════════════════════════════════════════════ */

window.PK_CONFIG = {

  /* 字型（Google Fonts；Figma 雲端出圖用的就是這幾個字重） */
  font: "'Noto Sans TC'",
  fontHK: "'Noto Sans HK'",

  /* 上傳圖片後自動抓出的建議色最多幾個 */
  suggestColors: 4,

  /* JPG 品質（0～1；1＝最高，照以前交件用 100） */
  jpgQuality: 1,

  /* ── ① 發行速報 ── */
  flash: {
    // 1000×1000：TW 用第 1～4 張、CN 用第 5～8 張，2×2 排
    square: {
      w: 1000, h: 1000, bg: '#FFFFFF',
      shape: { x: 52, y: 37, w: 896, h: 927 },              // 斜切的漸層色塊（assets/shape1000.svg）
      title: { x: 301.5, y: 399.5, w: 400, h: 125 },        // 「派新歌」字（assets/title1000.svg）
      pill: {                                               // 標語膠囊（白框）
        cx: 495.5, cy: 609.5, h: 75, padX: 30, radius: 37.96, stroke: 2.618,
        size: 34.908, tracking: 1.309, weight: 600, maxChars: 22,
      },
    },
    // 750×390：8 張都用，排法照 Figma（上排 1 2 5 6、下排 3 4 7 8）
    wide: {
      w: 750, h: 390, bg: '#90E1F4',
      order: [1, 2, 5, 6, 3, 4, 7, 8],
      tileW: 187.5, tileH: 195, imgSize: 195, imgOffsetX: -3.5,
      shapes: [{ src: 'shapeA', x: 0, y: 0, w: 435, h: 390 }, { src: 'shapeB', x: 375, y: 0, w: 375, h: 390 }],
      // 「派新歌」立體字＋紅色標語膠囊：整組轉 13.58°（Figma 的 relativeTransform）
      logo: {
        matrix: [0.97203, -0.23486, 0.23486, 0.97203, 178.1245, 122.9101],
        back: { x: -14.22, y: -5.92, w: 365, h: 272 },
        front: { x: 0.68, y: -3.09, w: 339, h: 246 },
        pill: { cx: 168.374, y: 190.52, h: 25, padX: 12, radius: 12.5, fill: '#D5225E', stroke: '#0010FE', strokeW: 3,
                size: 15, tracking: 2.5, weight: 400, textDy: -1, maxChars: 22 },
      },
      label: { x: 680, y: 316, w: 70, h: 74 },
    },
    // 速報的濾鏡：先轉黑白 → 疊淺藍（色彩增值）→ 疊漸層（色彩增值）→ 斜色塊（濾色）
    filter: {
      tint: '#98DAFF',
      grad: { tf: [[0.008, 0.981, -0.279], [-0.981, 0.008, 0.48]], stops: [['#DCF7E9', 1, 0], ['#0025FF', 0.5, 1]] },
    },
  },

  /* ── ②③ 發行推薦／發行案例（750×390 共用的文字區） ── */
  content: {
    x: 100, centerY: 195.5,              // 文字區左緣、整塊垂直置中的位置
    width: 220,                          // 文字最寬（超過就換小一級／自動換行）
    safeW: 222,                          // 文字右邊安全線：作品名、介紹最寬到 Title 最寬處（H2 的 maxW）就換行
    titleWeight: 800,                    // Title 字重（使用者 12-10 從 900 細一級）
    titleMinTracking: -0.03,             // Title 塞不下時字距最多擠到字級的 -3%（同 SV Banner oneLineMinTracking）
    title: [                             // Title 字級：H1 放不下換 H2，H2 還放不下每次小 1px 縮到 minSize（每級先擠字距）
      { name: 'H1', size: 30, tracking: 0.6 },
      { name: 'H2', size: 25, tracking: 0, maxW: 222, minSize: 16 },
    ],
    titleBoxH: 38, titleCy: 19,          // Title 那一格高 38，字的中心在 19
    gap: 4,                              // Title／歌名／介紹之間
    song: { size: 15, lineHeight: 24, tracking: 1.25, weight: 700 },
    desc: { size: 15, lineHeight: 24, tracking: 1.25, weight: 400, maxLines: 2 },
    buttonGap: 30, button: { w: 98, h: 38 }, padBottom: 9,
    subOpacityWhite: 0.8,                // 白字時歌名／介紹是 80% 白；換成其他字色就 100%
  },

  /* ── ② 發行推薦 ── */
  rec: {
    w: 750, h: 390,
    bgDefault: '#415C23',               // 還沒上傳圖時的底色（Figma 模版原色）
    darkText: 0.58,                      // 底色亮度超過這個值，自動把字改成深色
    cover: { x: 360, y: 0, size: 390 },
    mask: { x: 257, y: 0, w: 493, h: 390, tf: [[1.254, 0, -0.254], [0, 1.254, -0.627]], stops: [['#FFFFFF', 0, 0], ['#FFFFFF', 1, 0.306], ['#FFFFFF', 1, 1]] },
    shadow: { x: 0, y: 0, w: 749.291, h: 421.601, tf: [[0, 2.041, -1.333], [-2.041, 0, 1.029]], stops: [['#2E2C27', 0, 0], ['#2E2C27', 1, 0.9]] },
    label: { x: 680, y: 316, w: 70, h: 74 },
  },

  /* ── ③ 發行案例 ── */
  case: {
    w: 750, h: 390,
    bg: '#161718',
    blurImg: { x: -90, y: -64, size: 931, blur: 68 },   // 模糊大圖（被底色漸層蓋住，底色半透明時才看得到）
    textDx: -8,                                   // 文字區（Title／作品名／介紹／按鈕）整組左移 8px（使用者 12-10）
    pick: { minL: 0.16, maxL: 0.42, maxS: 0.72 },   // 自動取色的亮度／彩度範圍（同 SV Banner）
    linerDefault: { type: 'linear', dir: 'tb', angle: 160, stops: ['#000000', '#919191'] },   // Figma 模版原色
    cover: { x: 342, y: 36, size: 318, shadow: { blur: 18, y: 2, color: 'rgba(0,0,0,0.247)' } },
    label: { x: 680, y: 316, w: 70, h: 74 },
  },
};
