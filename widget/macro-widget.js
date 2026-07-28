// Variables used by Scriptable.
// These must be at the very top of the file. Comments after them are ignored.
// icon-color: deep-blue; icon-glyph: chart-line;

/**
 * 매크로(거시경제) 실시간 지표 위젯 — iOS Scriptable
 *
 * 주식 매매 참고용으로 지수·금리·환율·원자재·변동성을 한 화면에 보여줍니다.
 * 데이터: Yahoo Finance 공개 chart API (키 불필요)
 *
 * 설치법은 widget/README.md 참고.
 */

// ─────────────────────────────────────────────────────────────
// 설정
// ─────────────────────────────────────────────────────────────

/** 상승=빨강 / 하락=파랑 (국내 관행). false 로 두면 상승=초록 / 하락=빨강. */
const KOREAN_COLORS = true;

/** 위젯을 탭했을 때 열 주소. 웹 대시보드를 배포했다면 그 주소로 바꾸세요. */
const TAP_URL = "https://finance.yahoo.com/markets/";

/** 자동 갱신 간격(분). iOS 가 최종 결정하므로 힌트에 가깝습니다. */
const REFRESH_MINUTES = 10;

/**
 * 지표 정의.
 * type 이 표시 형식(소수 자리·단위·변동 표기)을 결정합니다.
 *   index     지수     · 소수 2자리, 변동 %
 *   rate      금리     · 소수 2자리 + %, 변동 bp
 *   fx        환율     · 통화별 자리수, 변동 %
 *   commodity 원자재   · 소수 2자리, 변동 %
 *   vol       변동성   · 소수 2자리, 변동 %
 */
const INDICATORS = [
  { key: "sp500",   symbol: "^GSPC",     label: "S&P 500",  type: "index" },
  { key: "nasdaq",  symbol: "^IXIC",     label: "나스닥",    type: "index" },
  { key: "dow",     symbol: "^DJI",      label: "다우",      type: "index" },
  { key: "es",      symbol: "ES=F",      label: "S&P선물",   type: "index" },
  { key: "nq",      symbol: "NQ=F",      label: "나스닥선물", type: "index" },
  { key: "kospi",   symbol: "^KS11",     label: "코스피",    type: "index" },
  { key: "kosdaq",  symbol: "^KQ11",     label: "코스닥",    type: "index" },
  { key: "nikkei",  symbol: "^N225",     label: "니케이",    type: "index" },
  { key: "vix",     symbol: "^VIX",      label: "VIX",      type: "vol" },
  { key: "ust10y",  symbol: "^TNX",      label: "미10년",    type: "rate" },
  { key: "ust2y",   symbol: "^IRX",      label: "미13주",    type: "rate" },
  { key: "ust30y",  symbol: "^TYX",      label: "미30년",    type: "rate" },
  { key: "dxy",     symbol: "DX-Y.NYB",  label: "달러인덱스", type: "fx" },
  { key: "usdkrw",  symbol: "KRW=X",     label: "원/달러",   type: "fx" },
  { key: "usdjpy",  symbol: "JPY=X",     label: "엔/달러",   type: "fx" },
  { key: "gold",    symbol: "GC=F",      label: "금",        type: "commodity" },
  { key: "wti",     symbol: "CL=F",      label: "WTI",      type: "commodity" },
  { key: "copper",  symbol: "HG=F",      label: "구리",      type: "commodity" },
  { key: "btc",     symbol: "BTC-USD",   label: "비트코인",  type: "commodity" },
];

/** 위젯 크기별로 보여줄 지표. INDICATORS 의 key 를 사용합니다. */
const LAYOUT = {
  small:  ["sp500", "vix", "ust10y", "usdkrw"],
  medium: ["sp500", "nasdaq", "kospi", "vix", "ust10y", "dxy", "usdkrw", "gold"],
  large:  [
    "sp500", "nasdaq", "es", "nq",
    "kospi", "kosdaq", "vix", "ust10y",
    "ust30y", "dxy", "usdkrw", "usdjpy",
    "gold", "wti", "copper", "btc",
  ],
};

const THEME = {
  bgTop: new Color("#12151c"),
  bgBottom: new Color("#0a0c11"),
  label: new Color("#8b93a7"),
  value: new Color("#f2f4f8"),
  up: KOREAN_COLORS ? new Color("#ff4d4f") : new Color("#22c55e"),
  down: KOREAN_COLORS ? new Color("#3b82f6") : new Color("#ff4d4f"),
  flat: new Color("#8b93a7"),
  footer: new Color("#5c6479"),
};

// ─────────────────────────────────────────────────────────────
// 데이터
// ─────────────────────────────────────────────────────────────

/**
 * Yahoo Finance chart API 에서 한 종목의 현재가/전일종가를 읽어옵니다.
 * 실패하면 예외 대신 null 을 돌려줘서 일부 지표만 죽어도 위젯은 살아있게 합니다.
 */
async function fetchQuote(indicator) {
  const url =
    "https://query1.finance.yahoo.com/v8/finance/chart/" +
    encodeURIComponent(indicator.symbol) +
    "?range=2d&interval=1d";

  try {
    const req = new Request(url);
    req.timeoutInterval = 15;
    req.headers = { "User-Agent": "Mozilla/5.0", Accept: "application/json" };
    const json = await req.loadJSON();

    const meta = json && json.chart && json.chart.result && json.chart.result[0]
      ? json.chart.result[0].meta
      : null;
    if (!meta) return null;

    const price = pickNumber(meta.regularMarketPrice, meta.previousClose);
    const prev = pickNumber(meta.chartPreviousClose, meta.previousClose, price);
    if (price === null || prev === null) return null;

    return {
      ...indicator,
      price: normalize(indicator, price),
      prev: normalize(indicator, prev),
    };
  } catch (e) {
    console.error(indicator.symbol + ": " + e);
    return null;
  }
}

/** 첫 번째 유효한 숫자를 고릅니다. */
function pickNumber(...candidates) {
  for (const c of candidates) {
    if (typeof c === "number" && isFinite(c)) return c;
  }
  return null;
}

/**
 * Yahoo 는 국채 금리 심볼(^TNX 등)을 시기에 따라 4.25 또는 42.5 로 줍니다.
 * 금리가 20 을 넘는 경우는 현실적으로 없으니 10 으로 나눠 정규화합니다.
 */
function normalize(indicator, value) {
  if (indicator.type === "rate" && value > 20) return value / 10;
  return value;
}

// ─────────────────────────────────────────────────────────────
// 포맷
// ─────────────────────────────────────────────────────────────

/** 천 단위 콤마. Scriptable 의 Intl 지원에 기대지 않고 직접 처리합니다. */
function withCommas(numberText) {
  const [intPart, decPart] = numberText.split(".");
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return decPart ? grouped + "." + decPart : grouped;
}

function formatPrice(item) {
  switch (item.type) {
    case "rate":
      return item.price.toFixed(2) + "%";
    case "fx":
      // 원/달러는 정수부가 커서 소수 1자리, 나머지 통화·인덱스는 2자리
      return withCommas(item.price.toFixed(item.price >= 100 ? 1 : 2));
    default:
      return withCommas(item.price.toFixed(item.price >= 1000 ? 0 : 2));
  }
}

/** 부호를 직접 붙여 +/− 글리프를 통일하고, 보합은 부호 없이 표기합니다. */
function signed(value, text) {
  if (Math.abs(value) < 1e-9) return text;
  return (value > 0 ? "+" : "−") + text;
}

/** 금리는 bp, 나머지는 % 로 변동폭을 표기합니다. */
function formatChange(item) {
  const diff = item.price - item.prev;
  if (item.type === "rate") {
    const bp = diff * 100;
    return signed(bp, Math.abs(bp).toFixed(1)) + "bp";
  }
  if (item.prev === 0) return "–";
  const pct = (diff / item.prev) * 100;
  return signed(pct, Math.abs(pct).toFixed(2)) + "%";
}

function changeColor(item) {
  const diff = item.price - item.prev;
  if (Math.abs(diff) < 1e-9) return THEME.flat;
  return diff > 0 ? THEME.up : THEME.down;
}

function formatClock(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return pad(date.getHours()) + ":" + pad(date.getMinutes());
}

// ─────────────────────────────────────────────────────────────
// 렌더링
// ─────────────────────────────────────────────────────────────

const FAMILY = config.runsInWidget ? config.widgetFamily || "medium" : "large";
const COLUMNS = FAMILY === "small" ? 1 : 2;
const FONT = {
  small: { label: 10, value: 13, change: 10, footer: 8 },
  medium: { label: 10, value: 13, change: 10, footer: 8 },
  large: { label: 12, value: 15, change: 11, footer: 9 },
}[FAMILY] || { label: 10, value: 13, change: 10, footer: 8 };

function buildWidget(items) {
  const widget = new ListWidget();
  widget.url = TAP_URL;
  widget.refreshAfterDate = new Date(Date.now() + REFRESH_MINUTES * 60 * 1000);
  widget.setPadding(12, 12, 10, 12);

  const gradient = new LinearGradient();
  gradient.colors = [THEME.bgTop, THEME.bgBottom];
  gradient.locations = [0, 1];
  widget.backgroundGradient = gradient;

  if (items.length === 0) {
    const message = widget.addText("데이터를 불러오지 못했습니다");
    message.font = Font.systemFont(FONT.value);
    message.textColor = THEME.value;
    widget.addSpacer(4);
    const hint = widget.addText("네트워크 상태를 확인해 주세요.");
    hint.font = Font.systemFont(FONT.label);
    hint.textColor = THEME.label;
    return widget;
  }

  for (let i = 0; i < items.length; i += COLUMNS) {
    const row = widget.addStack();
    row.layoutHorizontally();
    row.spacing = 10;

    for (let c = 0; c < COLUMNS; c++) {
      const item = items[i + c];
      if (item) {
        addCell(row, item);
      } else {
        // 마지막 줄이 홀수개일 때 빈 칸으로 폭을 맞춥니다.
        const filler = row.addStack();
        filler.layoutVertically();
        filler.addSpacer();
      }
      if (c < COLUMNS - 1) row.addSpacer();
    }

    if (i + COLUMNS < items.length) widget.addSpacer(FAMILY === "large" ? 6 : 5);
  }

  widget.addSpacer();

  const footer = widget.addStack();
  footer.layoutHorizontally();
  const updated = footer.addText("업데이트 " + formatClock(new Date()));
  updated.font = Font.systemFont(FONT.footer);
  updated.textColor = THEME.footer;
  footer.addSpacer();

  return widget;
}

/** 지표 한 칸: 라벨 / 값 / 변동폭 */
function addCell(row, item) {
  const cell = row.addStack();
  cell.layoutVertically();
  cell.spacing = 1;

  const label = cell.addText(item.label);
  label.font = Font.systemFont(FONT.label);
  label.textColor = THEME.label;
  label.lineLimit = 1;

  const valueRow = cell.addStack();
  valueRow.layoutHorizontally();
  valueRow.centerAlignContent();
  valueRow.spacing = 4;

  const value = valueRow.addText(formatPrice(item));
  value.font = Font.mediumSystemFont(FONT.value);
  value.textColor = THEME.value;
  value.lineLimit = 1;
  value.minimumScaleFactor = 0.7;

  const change = valueRow.addText(formatChange(item));
  change.font = Font.systemFont(FONT.change);
  change.textColor = changeColor(item);
  change.lineLimit = 1;
  change.minimumScaleFactor = 0.7;
}

// ─────────────────────────────────────────────────────────────
// 실행
// ─────────────────────────────────────────────────────────────

const wanted = LAYOUT[FAMILY] || LAYOUT.medium;
const targets = wanted
  .map((key) => INDICATORS.find((it) => it.key === key))
  .filter(Boolean);

const results = await Promise.all(targets.map(fetchQuote));
const items = results.filter((r) => r !== null);

const widget = buildWidget(items);

if (config.runsInWidget) {
  Script.setWidget(widget);
} else if (FAMILY === "small") {
  await widget.presentSmall();
} else if (FAMILY === "large") {
  await widget.presentLarge();
} else {
  await widget.presentMedium();
}

Script.complete();
