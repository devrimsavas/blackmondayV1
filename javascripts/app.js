const engine = new MarketEngine();
let selectedStockSym = "AMER.AIR";
let selectedMacroSym = "GOLD";
let unreadWire = 0;
let currentTab = "stocks";
let liveTimerId = null;

// --- DOM References ---
const elDate = document.getElementById("ui-date");
const elClock = document.getElementById("ui-clock");
const elDjia = document.getElementById("ui-djia");
const elCash = document.getElementById("ui-cash");
const elNetWorth = document.getElementById("ui-networth");
const elSec = document.getElementById("ui-sec");
const elStress = document.getElementById("ui-stress");
const elIsing = document.getElementById("ui-ising");
const elHawkes = document.getElementById("ui-hawkes");
const elAvatar = document.getElementById("ui-avatar");
const elRegime = document.getElementById("market-regime");
const elPhoneBtn = document.getElementById("btn-phone");
const elWireBadge = document.getElementById("wire-badge");

const stocksTbody = document.getElementById("stocks-tbody");
const macroTbody = document.getElementById("macro-tbody");
const tradeTicket = document.getElementById("trade-ticket");
const macroTicket = document.getElementById("macro-ticket");
const ledgerSummary = document.getElementById("ledger-summary");
const allocationBar = document.getElementById("allocation-bar");
const positionsList = document.getElementById("positions-list");
const rumorSymSelect = document.getElementById("rumor-sym");
const wireFeed = document.getElementById("wire-feed");
const tickerContent = document.getElementById("ticker-content");

const modalBackdrop = document.getElementById("modal-backdrop");
const modalBox = document.getElementById("modal-box");
const modalHeader = document.getElementById("modal-header");
const modalBody = document.getElementById("modal-body");
const modalActions = document.getElementById("modal-actions");

const floorStage = document.getElementById("floor-stage");
const panicTint = document.getElementById("panic-tint");

function fmtMoney(n) {
  const sign = n < 0 ? "-" : "";
  return `${sign}$${Math.abs(Math.round(n)).toLocaleString()}`;
}

function formatSessionClock(secLeft) {
  const elapsed = 60 - secLeft;
  const totalMinutes = 9 * 60 + 30 + Math.floor((elapsed / 60) * 390);
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, "0");
  const mm = String(totalMinutes % 60).padStart(2, "0");
  return `${hh}:${mm} (${secLeft}s)`;
}

function populateRumorSelect() {
  if (!rumorSymSelect || rumorSymSelect.options.length > 0) return;
  for (const s of engine.stocks) {
    const opt = document.createElement("option");
    opt.value = s.sym;
    opt.textContent = s.sym;
    rumorSymSelect.appendChild(opt);
  }
}

// --- UI Renderers ---
function renderHeader() {
  const stats = engine.getPortfolioStats();
  const panic = engine.getPanicPercent();
  SoundFX.setPanicLevel(panic);

  elDate.textContent = engine.currentDay.date;

  if (engine.mode === "LIVE") {
    elClock.textContent = formatSessionClock(engine.sessionSecondsLeft);
    elClock.className = `val ${engine.sessionSecondsLeft <= 10 ? "neg" : "warn"}`;
  } else {
    elClock.textContent = "TURN-BASED";
    elClock.className = "val warn";
  }

  elDjia.textContent = engine.djia.toLocaleString("en-US", {
    minimumFractionDigits: 2,
  });
  elCash.textContent = fmtMoney(engine.cash);
  elCash.className = `val ${engine.cash >= 0 ? "pos" : "neg"}`;

  elNetWorth.textContent = fmtMoney(stats.netWorth);
  elNetWorth.className = `val ${stats.netWorth >= 50000 ? "pos" : "neg"}`;

  elSec.textContent = `${panic}% / ${engine.secHeat}%`;
  elSec.className = `val ${panic >= 70 || engine.secHeat >= 60 ? "neg" : panic >= 40 ? "warn" : ""}`;

  if (elStress) {
    elStress.textContent = `${engine.stress}%`;
    elStress.className = `val ${engine.stress >= 80 ? "neg" : engine.stress >= 50 ? "warn" : "pos"}`;
  }

  // Live Econophysics Telemetry (Ising Herd Alignment & Hawkes Intensity)
  if (
    elIsing &&
    elHawkes &&
    typeof engine.getEconophysicsMetrics === "function"
  ) {
    const { isingPct, hawkesLambda } = engine.getEconophysicsMetrics();
    elIsing.textContent = `${isingPct >= 0 ? "+" : ""}${isingPct}%`;
    elIsing.className = `val ${isingPct <= -35 ? "neg" : isingPct >= 20 ? "pos" : "warn"}`;

    elHawkes.textContent = hawkesLambda.toFixed(2);
    elHawkes.className = `val ${hawkesLambda >= 0.78 ? "neg" : hawkesLambda >= 0.45 ? "warn" : "pos"}`;
  }

  // Dynamic Character Portrait Mood (Boom Glow vs. Stress/Loss Sweat)
  if (elAvatar) {
    const prof =
      GAME_DATA.startingProfiles[engine.profileId] ||
      GAME_DATA.startingProfiles.JUNIOR;
    if (!elAvatar.src.endsWith(prof.avatar)) elAvatar.src = prof.avatar;

    elAvatar.classList.remove("avatar-boom", "avatar-sweat");
    if (
      engine.stress >= 75 ||
      (engine.lastDayPnL && engine.lastDayPnL <= -15000)
    ) {
      elAvatar.classList.add("avatar-sweat");
      elAvatar.style.borderColor = "#ff4d4d";
      elAvatar.style.boxShadow = "0 0 16px rgba(255,77,77,0.9)";
      elAvatar.style.filter = "sepia(0.3) hue-rotate(-25deg) saturate(1.5)";
    } else if (engine.lastDayPnL && engine.lastDayPnL >= 15000) {
      elAvatar.classList.add("avatar-boom");
      elAvatar.style.borderColor = "#2ec4b6";
      elAvatar.style.boxShadow = "0 0 18px rgba(46,196,182,0.95)";
      elAvatar.style.filter = "saturate(1.2) brightness(1.08)";
    } else {
      elAvatar.style.borderColor = "#ffb703";
      elAvatar.style.boxShadow = "0 0 10px rgba(255,183,3,0.4)";
      elAvatar.style.filter = "none";
    }
  }

  const regime = engine.getMarketRegime();
  elRegime.textContent = regime;
  elRegime.style.color =
    regime === "PANIC CRASH"
      ? "#ff4d4d"
      : regime === "BEAR MARKET"
        ? "#ffb703"
        : "#2ec4b6";

  if (panicTint) {
    panicTint.style.cssText =
      panic >= 68
        ? "position:absolute; inset:0; background:rgba(255,30,30,0.22); pointer-events:none; transition:background 0.4s;"
        : "position:absolute; inset:0; background:transparent; pointer-events:none; transition:background 0.4s;";
  }
}

function renderStocksTable() {
  stocksTbody.innerHTML = "";
  for (const s of engine.stocks) {
    const baseRef = engine.mode === "LIVE" ? s.dayOpenPrice : s.prevPrice;
    const chg = ((s.price - baseRef) / baseRef) * 100;
    const chgClass = chg >= 0 ? "pos" : "neg";
    const tr = document.createElement("tr");
    if (s.sym === selectedStockSym) tr.classList.add("selected");

    const costStr = s.longQty > 0 ? `$${s.longAvg.toFixed(1)}` : "-";
    const difStr =
      s.longQty > 0 ? fmtMoney((s.price - s.longAvg) * s.longQty) : "-";
    const optCount = engine.options.filter((o) => o.sym === s.sym).length;
    const autoCount = engine.autoOrders.filter((o) => o.sym === s.sym).length;
    const posStr =
      s.haltedSeconds > 0
        ? `<span class="neg">HALT (${s.haltedSeconds}s)</span>`
        : `${s.longQty > 0 ? s.longQty : s.shortQty > 0 ? `-${s.shortQty}` : "-"}${optCount ? ` [${optCount}O]` : ""}${autoCount ? ` [${autoCount}A]` : ""}`;

    tr.innerHTML = `
      <td><strong>${s.sym}</strong></td>
      <td style="color:#8aa4a8; font-size:0.8rem;">${s.sector}</td>
      <td>$${baseRef.toFixed(2)}</td>
      <td>$${s.price.toFixed(2)}</td>
      <td class="${chgClass}">${chg >= 0 ? "+" : ""}${chg.toFixed(1)}%</td>
      <td>${costStr}</td>
      <td>${difStr}</td>
      <td>${posStr}</td>
    `;
    tr.addEventListener("click", () => {
      SoundFX.click();
      selectedStockSym = s.sym;
      renderStocksTable();
      renderStockTicket();
    });
    stocksTbody.appendChild(tr);
  }
}

function renderMacroTable() {
  macroTbody.innerHTML = "";
  for (const m of engine.macro) {
    const baseRef = engine.mode === "LIVE" ? m.dayOpenPrice : m.prevPrice;
    const chg = ((m.price - baseRef) / baseRef) * 100;
    const chgClass = chg >= 0 ? "pos" : "neg";
    const tr = document.createElement("tr");
    if (m.sym === selectedMacroSym) tr.classList.add("selected");

    tr.innerHTML = `
      <td><strong>${m.sym}</strong></td>
      <td>${m.name}</td>
      <td>${m.assetClass}</td>
      <td>$${m.price.toFixed(2)}</td>
      <td class="${chgClass}">${chg >= 0 ? "+" : ""}${chg.toFixed(1)}%</td>
      <td>${m.longQty > 0 ? m.longQty : "-"}</td>
    `;
    tr.addEventListener("click", () => {
      SoundFX.click();
      selectedMacroSym = m.sym;
      renderMacroTable();
      renderMacroTicket();
    });
    macroTbody.appendChild(tr);
  }
}

function drawSparkline(canvas, history) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  if (history.length < 2) {
    ctx.strokeStyle = "#34d1bf";
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();
    return;
  }

  const min = Math.min(...history) * 0.98;
  const max = Math.max(...history) * 1.02;
  const range = Math.max(0.01, max - min);
  const up = history[history.length - 1] >= history[0];

  ctx.strokeStyle = up ? "#2ec4b6" : "#ff4d4d";
  ctx.lineWidth = 2;
  ctx.beginPath();
  history.forEach((val, idx) => {
    const x = (idx / (history.length - 1)) * (w - 12) + 6;
    const y = h - 8 - ((val - min) / range) * (h - 16);
    if (idx === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function renderStockTicket() {
  const s = engine.stocks.find((x) => x.sym === selectedStockSym);
  const { bid, ask } = engine.getBidAsk(s.price);
  const maxBuy = Math.max(0, Math.floor(engine.cash / ask));
  const callPremium100 = Math.round(engine.getOptionPremium(s.sym, "CALL") * 100);
  const putPremium100 = Math.round(engine.getOptionPremium(s.sym, "PUT") * 100);
  const bullPct = Math.round(((engine.isingMagnetization + 1) / 2) * 100);

  tradeTicket.innerHTML = `
    <div class="ticket-header">
      <h3>${s.sym} — BID $${bid.toFixed(2)} / ASK $${ask.toFixed(2)} ${s.haltedSeconds > 0 ? "<span class='neg'>[HALT]</span>" : ""}</h3>
      <div class="ticket-meta">${s.name} [${s.sector}] | Ising Bull Flow: ${bullPct}% | Beta: ${s.beta}</div>
    </div>
    <canvas id="stock-spark" class="sparkline-canvas" width="320" height="54"></canvas>
    <div class="qty-row">
      <input id="stock-qty" type="number" min="1" value="${Math.min(100, Math.max(10, maxBuy))}" />
      <button class="btn-qty" data-q="50">50</button>
      <button class="btn-qty" data-q="250">250</button>
      <button class="btn-qty" data-q="${maxBuy}">MAX</button>
    </div>
    <div class="action-grid">
      <button id="act-buy" class="btn-buy">BUY LONG [B]</button>
      <button id="act-sell" class="btn-sell">SELL LONG [S]</button>
      <button id="act-short" class="btn-short">SHORT SELL [H]</button>
      <button id="act-cover" class="btn-cover">COVER SHORT [C]</button>
    </div>
    <div class="action-grid" style="margin-top:2px;">
      <button id="act-call" class="btn-small" style="border-color:#2ec4b6; color:#2ec4b6;">CALL ($${callPremium100})</button>
      <button id="act-put" class="btn-small" style="border-color:#ffb703; color:#ffb703;">PUT ($${putPremium100})</button>
      <button id="act-stoploss" class="btn-small" style="border-color:#ff4d4d; color:#ff4d4d;">STOP-LOSS -6%</button>
      <button id="act-limitbuy" class="btn-small" style="border-color:#34d1bf; color:#34d1bf;">LIMIT BUY -5%</button>
    </div>
    <div id="stock-feedback" class="ticket-meta">Max: ${maxBuy} shs | Stress: ${engine.stress}% (Fat-finger at 85%+)</div>
  `;

  drawSparkline(document.getElementById("stock-spark"), s.history);

  const qtyInput = document.getElementById("stock-qty");
  tradeTicket.querySelectorAll(".btn-qty").forEach((btn) => {
    btn.addEventListener("click", () => {
      SoundFX.click();
      qtyInput.value = Math.max(1, Number(btn.dataset.q));
    });
  });

  const exec = (fn) => {
    const qty = Math.floor(Number(qtyInput.value));
    const res = fn(s.sym, qty);
    if (res.ok) {
      res.big ? SoundFX.bigBlock() : SoundFX.trade();
    } else {
      SoundFX.error();
    }
    refreshAll();
    document.getElementById("stock-feedback").textContent = res.msg;
  };

  document
    .getElementById("act-buy")
    .addEventListener("click", () => exec((sym, q) => engine.buyLong(sym, q)));
  document
    .getElementById("act-sell")
    .addEventListener("click", () => exec((sym, q) => engine.sellLong(sym, q)));
  document
    .getElementById("act-short")
    .addEventListener("click", () =>
      exec((sym, q) => engine.shortSell(sym, q)),
    );
  document
    .getElementById("act-cover")
    .addEventListener("click", () =>
      exec((sym, q) => engine.coverShort(sym, q)),
    );
  document
    .getElementById("act-call")
    .addEventListener("click", () =>
      exec((sym) => engine.buyOption(sym, "CALL", 1)),
    );
  document
    .getElementById("act-put")
    .addEventListener("click", () =>
      exec((sym) => engine.buyOption(sym, "PUT", 1)),
    );
  document
    .getElementById("act-stoploss")
    .addEventListener("click", () =>
      exec((sym, q) =>
        engine.placeAutoOrder(sym, "STOP_LOSS", s.price * 0.94, q),
      ),
    );
  document
    .getElementById("act-limitbuy")
    .addEventListener("click", () =>
      exec((sym, q) =>
        engine.placeAutoOrder(sym, "LIMIT_BUY", s.price * 0.95, q),
      ),
    );
}

function renderMacroTicket() {
  const m = engine.macro.find((x) => x.sym === selectedMacroSym);
  const { bid, ask } = engine.getBidAsk(m.price);
  const maxBuy = Math.max(0, Math.floor(engine.cash / ask));

  macroTicket.innerHTML = `
    <div class="ticket-header">
      <h3>SAFE HAVEN: ${m.sym} — BID $${bid.toFixed(2)} / ASK $${ask.toFixed(2)}</h3>
      <div class="ticket-meta">${m.name} (${m.assetClass}) | Held: ${m.longQty}</div>
    </div>
    <canvas id="macro-spark" class="sparkline-canvas" width="320" height="75"></canvas>
    <div class="qty-row">
      <input id="macro-qty" type="number" min="1" value="${Math.min(50, Math.max(5, maxBuy))}" />
      <button class="btn-qty" data-q="25">25</button>
      <button class="btn-qty" data-q="100">100</button>
      <button class="btn-qty" data-q="${maxBuy}">MAX</button>
    </div>
    <div class="action-grid">
      <button id="m-buy" class="btn-buy">BUY UNITS</button>
      <button id="m-sell" class="btn-sell">SELL UNITS</button>
    </div>
    <div id="macro-feedback" class="ticket-meta">Flight-to-safety assets surge during panic cascades.</div>
  `;

  drawSparkline(document.getElementById("macro-spark"), m.history);

  const qtyInput = document.getElementById("macro-qty");
  macroTicket.querySelectorAll(".btn-qty").forEach((btn) => {
    btn.addEventListener("click", () => {
      SoundFX.click();
      qtyInput.value = Math.max(1, Number(btn.dataset.q));
    });
  });

  document.getElementById("m-buy").addEventListener("click", () => {
    const res = engine.buyLong(m.sym, Math.floor(Number(qtyInput.value)));
    res.ok ? SoundFX.trade() : SoundFX.error();
    refreshAll();
    document.getElementById("macro-feedback").textContent = res.msg;
  });

  document.getElementById("m-sell").addEventListener("click", () => {
    const res = engine.sellLong(m.sym, Math.floor(Number(qtyInput.value)));
    res.ok ? SoundFX.trade() : SoundFX.error();
    refreshAll();
    document.getElementById("macro-feedback").textContent = res.msg;
  });
}

function renderPortfolio() {
  const stats = engine.getPortfolioStats();

  const totalGross = Math.max(
    1,
    Math.max(0, engine.cash) +
      stats.stockValue +
      stats.safeHavenValue +
      stats.optionsValue,
  );
  const wCash = (Math.max(0, engine.cash) / totalGross) * 100;
  const wStock = (stats.stockValue / totalGross) * 100;
  const wSafe = (stats.safeHavenValue / totalGross) * 100;
  const wOpt = (stats.optionsValue / totalGross) * 100;

  if (allocationBar) {
    allocationBar.innerHTML = `
      <div title="Cash" style="width:${wCash}%; background:#2ec4b6;"></div>
      <div title="Stocks" style="width:${wStock}%; background:#ffb703;"></div>
      <div title="Safe Havens" style="width:${wSafe}%; background:#3498db;"></div>
      <div title="Options" style="width:${wOpt}%; background:#c77dff;"></div>
    `;
  }

  ledgerSummary.innerHTML = `
    <div class="ledger-row"><span>CASH ON HAND:</span><strong>${fmtMoney(engine.cash)}</strong></div>
    <div class="ledger-row"><span>STOCK / SAFE HAVEN:</span><strong>${fmtMoney(stats.longValue)}</strong></div>
    <div class="ledger-row"><span>BANK BALANCE DUE:</span><strong class="neg">-${fmtMoney(engine.debt)}</strong></div>
    <div class="ledger-row"><span>CREDIT LIMIT / PRESTIGE:</span><strong class="pos">${fmtMoney(stats.maxCredit)} (${engine.prestige} pts)</strong></div>
    <div class="ledger-row"><span>NET WORTH:</span><strong class="pos">${fmtMoney(stats.netWorth)}</strong></div>
  `;

  const items = [];

  items.push(
    `<div style="color:#34d1bf; font-weight:bold; font-size:0.82rem; margin-bottom:4px;">RIVAL WALL STREET DESKS</div>`,
  );
  for (const r of engine.rivals) {
    items.push(
      `<div class="ledger-row" style="font-size:0.84rem;"><span>${r.name} <em style="color:#8aa4a8;">(${r.lastAction})</em></span><strong>${fmtMoney(r.netWorth)}</strong></div>`,
    );
  }

  items.push(
    `<div style="color:#ffb703; font-weight:bold; font-size:0.82rem; margin:8px 0 4px;">1987 YUPPIE LIFESTYLE &amp; PERKS</div>`,
  );
  for (const l of GAME_DATA.lifestyleItems) {
    const owned = engine.ownedLifestyle.includes(l.id);
    items.push(`
      <div class="ledger-row" style="font-size:0.84rem;">
        <span>${l.name} ($${l.cost / 1000}k | -${l.stressRelief}% Stress)</span>
        ${
          owned
            ? `<span class="pos">OWNED</span>`
            : `<button class="btn-small" data-buy-life="${l.id}" style="padding:2px 6px;">BUY</button>`
        }
      </div>
    `);
  }

  for (const ord of engine.autoOrders) {
    items.push(`
      <div class="ledger-row" style="font-size:0.84rem;">
        <span class="warn">AUTO ${ord.triggerType} ${ord.qty} ${ord.sym} @$${ord.targetPrice.toFixed(2)}</span>
        <button class="btn-small" data-cancel-ord="${ord.id}" style="padding:2px 6px;">CANCEL</button>
      </div>
    `);
  }

  for (const opt of engine.options) {
    const val = Math.round(engine.getOptionFairValue(opt) * opt.qty);
    items.push(`
      <div class="ledger-row" style="font-size:0.84rem;">
        <span>OPT ${opt.type} ${opt.qty} ${opt.sym} @$${opt.strike.toFixed(0)} (${opt.daysLeft}d) — Val: $${val}</span>
        <button class="btn-small" data-ex-opt="${opt.id}" style="padding:2px 6px;">CLOSE</button>
      </div>
    `);
  }

  for (const s of engine.stocks) {
    if (s.longQty > 0) {
      const pnl = (s.price - s.longAvg) * s.longQty;
      items.push(
        `<div class="ledger-row"><span>LONG ${s.longQty} ${s.sym} (Avg $${s.longAvg.toFixed(2)})</span><span class="${pnl >= 0 ? "pos" : "neg"}">${fmtMoney(pnl)}</span></div>`,
      );
    }
    if (s.shortQty > 0) {
      const pnl = (s.shortAvg - s.price) * s.shortQty;
      items.push(
        `<div class="ledger-row"><span>SHORT ${s.shortQty} ${s.sym} (Avg $${s.shortAvg.toFixed(2)})</span><span class="${pnl >= 0 ? "pos" : "neg"}">${fmtMoney(pnl)}</span></div>`,
      );
    }
  }

  positionsList.innerHTML = items.join("");

  positionsList.querySelectorAll("[data-buy-life]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const res = engine.buyLifestyle(btn.dataset.buyLife);
      res.ok ? SoundFX.trade() : SoundFX.error();
      refreshAll();
    });
  });

  positionsList.querySelectorAll("[data-cancel-ord]").forEach((btn) => {
    btn.addEventListener("click", () => {
      SoundFX.click();
      engine.cancelAutoOrder(Number(btn.dataset.cancelOrd));
      refreshAll();
    });
  });

  positionsList.querySelectorAll("[data-ex-opt]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const res = engine.exerciseOption(Number(btn.dataset.exOpt));
      res.ok ? SoundFX.trade() : SoundFX.error();
      refreshAll();
    });
  });
}

function renderWire() {
  elWireBadge.textContent = unreadWire;
  wireFeed.innerHTML = engine.wire
    .map(
      (w) => `
      <div class="wire-item ${w.crash ? "crash" : ""}">
        <div class="wire-date">${w.date} // DOW JONES NEWS SERVICE</div>
        <strong>${w.title}</strong>
        <p style="margin-top:4px; color:#b8d0d4;">${w.body}</p>
      </div>
    `,
    )
    .join("");
}

function renderTicker() {
  const all = [...engine.stocks, ...engine.macro];
  const segments = all.map((a) => {
    const chg = ((a.price - a.prevPrice) / a.prevPrice) * 100;
    const cls = chg >= 0 ? "pos" : "neg";
    return `<span><strong>${a.sym}</strong> $${a.price.toFixed(2)} <span class="${cls}">(${chg >= 0 ? "+" : ""}${chg.toFixed(1)}%)</span></span>`;
  });
  tickerContent.innerHTML = segments.join(" &nbsp;&nbsp;///&nbsp;&nbsp; ");
}

function updateFloorBackground() {
  if (currentTab === "portfolio") {
    floorStage.style.backgroundImage = "url('public/images/bank.jpg')";
    floorStage.style.backgroundPosition = "center 68%";
  } else {
    floorStage.style.backgroundImage = "url('public/images/bg.jpg')";
    floorStage.style.backgroundPosition = "center 20%";
  }
}

function refreshAll() {
  populateRumorSelect();
  renderHeader();
  renderStocksTable();
  renderMacroTable();
  renderStockTicket();
  renderMacroTicket();
  renderPortfolio();
  renderWire();
  renderTicker();
  updateFloorBackground();
  updateHistoricalDrawer();

  if (typeof engine.saveSessionState === "function") engine.saveSessionState();
}

function refreshLivePricesOnly() {
  renderHeader();
  renderStocksTable();
  renderMacroTable();
  renderPortfolio();
  const s = engine.stocks.find((x) => x.sym === selectedStockSym);
  const ticketH3 = tradeTicket.querySelector("h3");
  if (ticketH3 && s) {
    const { bid, ask } = engine.getBidAsk(s.price);
    ticketH3.innerHTML = `${s.sym} — BID $${bid.toFixed(2)} / ASK $${ask.toFixed(2)} ${s.haltedSeconds > 0 ? "<span class='neg'>[HALT]</span>" : ""}`;
  }
}

// --- Live Real-Time Loop ---
function startLiveLoop() {
  stopLiveLoop();
  if (engine.mode !== "LIVE") return;
  SoundFX.startAmbience();

  liveTimerId = setInterval(() => {
    if (engine.gameOver || !modalBackdrop.classList.contains("hidden")) return;
    if (document.getElementById("pause-overlay")) return;
    if (
      document.getElementById("closing-ledger-overlay") ||
      document.getElementById("skyline-curtain")
    )
      return;

    const tickRes = engine.tickLiveSecond();
    if (!tickRes) return;

    if (engine.sessionSecondsLeft <= 10 && engine.sessionSecondsLeft > 0) {
      SoundFX.click();
    }

    if (tickRes.closingReport || tickRes.modal) {
      runTwoStageDayTransition(tickRes);
    } else {
      refreshLivePricesOnly();
    }
  }, 1000);
}

function stopLiveLoop() {
  if (liveTimerId) {
    clearInterval(liveTimerId);
    liveTimerId = null;
  }
  SoundFX.stopAmbience();
}

// --- Modals ---
// --- Modals ---
function showModal({
  terminal = false,
  newspaper = false,
  header,
  title,
  body,
  buttons,
  afterRender,
}) {
  modalBox.className = newspaper
    ? "modal-box newspaper-modal"
    : terminal
      ? "modal-box terminal-modal"
      : "modal-box";
  modalHeader.textContent = header;
  modalBody.innerHTML = `<h3 style="margin-bottom:8px;">${title}</h3><div>${body}</div>`;
  modalActions.innerHTML = "";

  for (const b of buttons) {
    const btn = document.createElement("button");
    btn.className = b.primary ? "btn-advance" : "btn-small";
    btn.textContent = b.label;
    btn.addEventListener("click", () => {
      SoundFX.click();
      modalBackdrop.classList.add("hidden");
      if (b.onClick) b.onClick();
    });
    modalActions.appendChild(btn);
  }
  modalBackdrop.classList.remove("hidden");
  if (afterRender) afterRender();
}

function triggerSecRaidModal(nextCallback) {
  showModal({
    terminal: true,
    header: "🚨 U.S. SECURITIES AND EXCHANGE COMMISSION — SUBPOENA",
    title: "SEC INVESTIGATORS ARE AT THE DOOR!",
    body: `
      <p style="margin-bottom:10px;">Your SEC Heat reached <strong>${engine.secHeat}%</strong>. Federal regulators suspect illegal insider trading and press manipulation.</p>
      <p style="color:#ffb703;">Choose your legal response immediately:</p>
    `,
    buttons: [
      {
        label: "HIRE WALL ST LAWYER (-$15,000 / Heat -45%)",
        primary: true,
        onClick: () => {
          engine.cash -= 15000;
          engine.secHeat = Math.max(0, engine.secHeat - 45);
          engine.pushHeadline(
            engine.currentDay.date,
            "SEC PROBE SETTLED: TRADER PAYS LEGAL FEES",
            "High-powered defense counsel negotiated a quiet administrative dismissal.",
            false,
          );
          refreshAll();
          if (nextCallback) nextCallback();
        },
      },
      {
        label: "PLEAD THE FIFTH (50% Fine Risk)",
        primary: false,
        onClick: () => {
          if (Math.random() < 0.5) {
            const fine = Math.round(
              Math.max(18000, engine.getPortfolioStats().netWorth * 0.35),
            );
            engine.cash -= fine;
            engine.secHeat = 25;
            engine.pushHeadline(
              engine.currentDay.date,
              `SEC FINES TRADER $${fine.toLocaleString()}`,
              "Federal court imposed heavy civil disgorgement penalties.",
              true,
            );
          } else {
            engine.secHeat = 40;
          }
          refreshAll();
          if (nextCallback) nextCallback();
        },
      },
      {
        label: "SHRED RECORDS (High Risk: Prison or Zero Heat)",
        primary: false,
        onClick: () => {
          if (Math.random() < 0.45) {
            engine.finishGame(
              "INDICTED FOR OBSTRUCTION OF JUSTICE — FEDERAL PRISON!",
            );
            showModal({
              terminal: true,
              header: "FEDERAL CRIMINAL INDICTMENT",
              title: engine.endReason,
              body: "<p>FBI agents caught you shredding order tickets. Your assets are frozen and your Wall Street career is over.</p>",
              buttons: [
                {
                  label: "PLAY AGAIN",
                  primary: true,
                  onClick: () => {
                    engine.reset();
                    refreshAll();
                  },
                },
              ],
            });
          } else {
            engine.secHeat = 0;
            refreshAll();
            if (nextCallback) nextCallback();
          }
        },
      },
    ],
  });
}

function showBroadsheetNewspaper({
  dateStr,
  header,
  title,
  body,
  isEnd,
  onDismiss,
}) {
  const existing = document.getElementById("newspaper-overlay");
  if (existing) existing.remove();

  const overlay = document.createElement("div");
  overlay.id = "newspaper-overlay";
  overlay.innerHTML = `
    <article class="broadsheet-page">
      <div class="broadsheet-topbar">
        <span>VOL. CCX NO. 79 &bull; NEW YORK, N.Y.</span>
        <span>${dateStr}</span>
        <span>PRICE 50 CENTS</span>
      </div>
      <div class="broadsheet-masthead">THE WALL STREET CHRONICLE</div>
      <div class="broadsheet-subbar">${header}</div>
      <h2 class="broadsheet-headline">${title}</h2>
      <div class="broadsheet-body">${body}</div>
      <div class="broadsheet-footer">
        <span style="font-family:var(--font-mono); font-size:0.82rem; font-weight:bold;">
          [ PRESS ANY KEY OR CLICK BUTTON TO CONTINUE ]
        </span>
        <button id="btn-close-broadsheet" class="broadsheet-btn">
          ${isEnd ? "&#9654; PLAY OCTOBER 1987 AGAIN" : "&#9654; RETURN TO TRADING FLOOR"}
        </button>
      </div>
    </article>
  `;

  document.body.appendChild(overlay);

  if (isEnd) {
    const c = document.getElementById("endgame-chart");
    const hist = engine.netWorthHistory || [];
    drawSparkline(
      c,
      hist.map((x) => x.val),
    );

    if (c && hist.length >= 2) {
      const ctx = c.getContext("2d");
      const w = c.width;
      const h = c.height;
      const markers = [
        {
          match: "OCT 19",
          label: "OCT 19 CRASH",
          color: "#ff4d4d",
          alignTop: true,
        },
        {
          match: "OCT 20",
          label: "OCT 20 FED",
          color: "#ffb703",
          alignTop: false,
        },
      ];

      ctx.save();
      ctx.font = "bold 9px monospace";
      markers.forEach((m) => {
        const idx = hist.findIndex((pt) =>
          String(pt.date || "")
            .toUpperCase()
            .includes(m.match),
        );
        if (idx === -1) return;

        const x = (idx / (hist.length - 1)) * (w - 12) + 6;
        ctx.strokeStyle = m.color;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(x, 4);
        ctx.lineTo(x, h - 4);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.fillStyle = m.color;
        const textW = ctx.measureText(m.label).width;
        const textX = Math.min(Math.max(4, x - textW / 2), w - textW - 4);
        const textY = m.alignTop ? 12 : h - 6;
        ctx.fillText(m.label, textX, textY);
      });
      ctx.restore();
    }
  }

  let closed = false;
  const dismiss = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener("keydown", onAnyKey);
    SoundFX.click();
    overlay.remove();
    if (onDismiss) onDismiss();
  };

  function onAnyKey(e) {
    if (["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
    e.preventDefault();
    dismiss();
  }

  document
    .getElementById("btn-close-broadsheet")
    .addEventListener("click", dismiss);
  setTimeout(() => {
    document.addEventListener("keydown", onAnyKey);
  }, 350);
}

function finalizePostTransitionModals(result) {
  unreadWire++;
  // Opening bell: the floor comes back to life for the new session
  if (!engine.gameOver) SoundFX.startAmbience();
  if (result.crash) SoundFX.crashAlarm();
  else if (
    result.modal &&
    (result.modal.type === "NEWSPAPER" || result.modal.type === "ENDGAME")
  )
    SoundFX.pressPrint();
  else SoundFX.bell();

  if (result.hasPhoneCall) {
    elPhoneBtn.classList.remove("hidden");
    setTimeout(() => SoundFX.phoneRing(), 350);
  } else {
    elPhoneBtn.classList.add("hidden");
  }

  refreshAll();

  const openStandardModal = () => {
    if (!result.modal) return;
    const isEnd = result.modal.type === "ENDGAME";
    const isNewspaper = isEnd || result.modal.type === "NEWSPAPER";
    if (isEnd) {
      stopLiveLoop();
      sessionStorage.removeItem("bm1987_active_session");
    }

    if (isNewspaper) {
      showBroadsheetNewspaper({
        dateStr: engine.currentDay.date,
        header: result.modal.header,
        title: result.modal.title,
        body: result.modal.body,
        isEnd,
        onDismiss: isEnd
          ? () => {
              engine.reset();
              unreadWire = 0;
              refreshAll();
              SoundFX.startAmbience();
              if (engine.mode === "LIVE") startLiveLoop();
            }
          : null,
      });
      return;
    }

    showModal({
      terminal: false,
      header: result.modal.header,
      title: result.modal.title,
      body: result.modal.body,
      buttons: [{ label: "BACK TO TRADING FLOOR", primary: true }],
    });
  };

  if (result.secRaid && !engine.gameOver) {
    triggerSecRaidModal(openStandardModal);
  } else {
    openStandardModal();
  }
}

// --- Two-Stage Day Transition: 1. Closing Bell Ledger -> 2. Full-Screen Statue Skyline ---
function runTwoStageDayTransition(result) {
  const rep = result.closingReport;
  // Closing bell: the floor goes quiet until the next session opens
  SoundFX.stopAmbience(0.5);

  const showSkylineStage = () => {
    const curtain = document.createElement("div");
    curtain.id = "skyline-curtain";
    curtain.style.cssText = `
      position: absolute;
      inset: 0;
      z-index: 760;
      background: linear-gradient(to bottom, rgba(5, 8, 14, 0.25), rgba(5, 8, 14, 0.55)), url('public/images/skyline.jpg') center/cover no-repeat;
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      align-items: center;
      padding-top: 38px;
      opacity: 0;
      transition: opacity 0.65s ease-in-out;
      pointer-events: all;
    `;

    curtain.innerHTML = `
      <div style="
        background: rgba(8, 12, 18, 0.85);
        border: 2px solid #34d1bf;
        padding: 10px 28px;
        text-align: center;
        box-shadow: 0 0 25px rgba(0,0,0,0.8);
      ">
        <div style="font-size: 0.8rem; letter-spacing: 3px; color: #34d1bf;">NEW YORK STOCK EXCHANGE</div>
        <div style="font-size: 1.5rem; font-weight: bold; color: #ffb703; letter-spacing: 2px; margin-top: 2px;">
          ${engine.currentDay.date}
        </div>
      </div>
    `;

    document.getElementById("app").appendChild(curtain);
    requestAnimationFrame(() => {
      curtain.style.opacity = "1";
    });

    setTimeout(() => {
      finalizePostTransitionModals(result);
    }, 750);

    setTimeout(() => {
      curtain.style.opacity = "0";
      setTimeout(() => curtain.remove(), 650);
    }, 1850);
  };

  if (!rep) {
    showSkylineStage();
    return;
  }

  const ledgerOverlay = document.createElement("div");
  ledgerOverlay.id = "closing-ledger-overlay";
  ledgerOverlay.style.cssText = `
    position: absolute;
    inset: 0;
    z-index: 755;
    background: rgba(6, 10, 16, 0.96);
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: 24px 32px;
    pointer-events: all;
  `;

  const gridItems = rep.stockChanges
    .map((item) => {
      const cls = item.pct >= 0 ? "pos" : "neg";
      return `
      <div style="display:flex; justify-content:space-between; background:#0d141e; border:1px solid #1c2c3d; padding:5px 10px; font-size:0.86rem;">
        <strong>${item.sym}</strong>
        <span>$${item.endP.toFixed(2)}</span>
        <span class="${cls}">${item.pct >= 0 ? "+" : ""}${item.pct.toFixed(1)}%</span>
      </div>
    `;
    })
    .join("");

  ledgerOverlay.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #34d1bf; padding-bottom:10px;">
      <div>
        <span style="background:#ffb703; color:#000; font-weight:bold; padding:2px 8px; font-size:0.8rem;">16:00 CLOSING BELL</span>
        <span style="font-size:1.35rem; font-weight:bold; color:#34d1bf; margin-left:10px;">NYSE DAILY SETTLEMENT — ${rep.closedDate}</span>
      </div>
      <div style="font-size:0.95rem;">
        DAY P&amp;L: <strong class="${rep.dailyPlayerPnl >= 0 ? "pos" : "neg"}">${fmtMoney(rep.dailyPlayerPnl)}</strong>
      </div>
    </div>

    <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:8px; margin:12px 0;">
      ${gridItems}
    </div>

    <div style="display:flex; justify-content:space-between; align-items:center; background:#0b111a; border:1px solid #1f6f78; padding:10px 16px; font-size:0.9rem;">
      <div>TOP GAINER: <strong class="pos">${rep.topGainer.sym} (+${rep.topGainer.pct.toFixed(1)}%)</strong></div>
      <div>BIGGEST LOSER: <strong class="neg">${rep.biggestLoser.sym} (${rep.biggestLoser.pct.toFixed(1)}%)</strong></div>
      <div>DIVIDENDS: <strong class="pos">+$${rep.totalDividends.toLocaleString()}</strong> | INTEREST: <strong class="neg">-$${rep.interestPaid.toLocaleString()}</strong></div>
      <button id="btn-continue-skyline" class="btn-advance">OPEN NEXT DAY [SPACE] &#9654;</button>
    </div>
  `;

  document.getElementById("app").appendChild(ledgerOverlay);

  const proceed = () => {
    if (!document.getElementById("closing-ledger-overlay")) return;
    document.removeEventListener("keydown", onSpaceNext);
    ledgerOverlay.remove();
    showSkylineStage();
  };

  function onSpaceNext(e) {
    if (e.code === "Space") {
      e.preventDefault();
      proceed();
    }
  }

  document
    .getElementById("btn-continue-skyline")
    .addEventListener("click", () => {
      SoundFX.click();
      proceed();
    });
  document.addEventListener("keydown", onSpaceNext);
}

// --- Day Progression ---
function handleEndDay() {
  if (engine.gameOver) return;
  if (
    document.getElementById("closing-ledger-overlay") ||
    document.getElementById("skyline-curtain")
  )
    return;

  const result = engine.advanceDay(engine.mode === "LIVE");
  if (!result) return;
  runTwoStageDayTransition(result);
}

function togglePauseGame() {
  if (engine.gameOver || document.getElementById("remake-title-screen")) return;
  const existing = document.getElementById("pause-overlay");
  if (existing) {
    SoundFX.click();
    existing.remove();
    SoundFX.startAmbience();
    return;
  }

  SoundFX.click();
  SoundFX.stopAmbience();
  const overlay = document.createElement("div");
  overlay.id = "pause-overlay";
  overlay.style.cssText = `
    position: absolute;
    inset: 0;
    z-index: 790;
    background: rgba(5, 8, 14, 0.88);
    backdrop-filter: blur(3px);
    display: flex;
    flex-direction: column;
    justify-content: center;
    align-items: center;
    text-align: center;
    padding: 24px;
  `;

  overlay.innerHTML = `
    <div style="
      background: #0b111a;
      border: 2px solid #34d1bf;
      box-shadow: 0 0 35px rgba(52, 209, 191, 0.35);
      padding: 28px 36px;
      max-width: 460px;
      width: 100%;
    ">
      <div style="color: #34d1bf; font-size: 0.82rem; letter-spacing: 3px; margin-bottom: 6px;">
        NYSE FLOOR SUSPENDED
      </div>
      <h2 style="color: #ffb703; font-size: 1.7rem; letter-spacing: 3px; margin-bottom: 10px;">
        &#9208; SESSION PAUSED
      </h2>
      <p style="color: #b8d0d4; font-size: 0.9rem; margin-bottom: 20px; line-height: 1.5;">
        Trading clock and market ticks are frozen.<br/>
        Date: <strong>${engine.currentDay.date}</strong> &bull; Net Worth: <strong>${fmtMoney(engine.getPortfolioStats().netWorth)}</strong>
      </p>
      <div style="display: flex; gap: 12px; justify-content: center;">
        <button id="btn-resume-floor" class="btn-advance" style="padding: 10px 20px;">
          &#9654; RESUME FLOOR [P]
        </button>
        <button id="btn-pause-restart" class="btn-small" style="border-color: #ff4d4d; color: #ff4d4d; padding: 10px 16px; font-weight: bold;">
          &#8634; RESTART
        </button>
      </div>
    </div>
  `;

  document.getElementById("app").appendChild(overlay);
  document
    .getElementById("btn-resume-floor")
    .addEventListener("click", togglePauseGame);
  document.getElementById("btn-pause-restart").addEventListener("click", () => {
    overlay.remove();
    promptRestartGame();
  });
}

function promptRestartGame() {
  if (document.getElementById("remake-title-screen")) return;
  SoundFX.click();
  showModal({
    terminal: true,
    header: "⚠️ SYSTEM CONFIRMATION — ABORT SESSION",
    title: "ARE YOU SURE YOU WANT TO RESTART?",
    body: `
      <p style="margin-bottom:8px;">Your current October 1987 progress, open positions, and ledger balance will be permanently cleared.</p>
      <p style="color:#ffb703;">Return to the desk selection screen to start a fresh session?</p>
    `,
    buttons: [
      {
        label: "CANCEL (KEEP TRADING)",
        primary: false,
      },
      {
        label: "YES, RESTART GAME",
        primary: true,
        onClick: () => {
          stopLiveLoop();
          // Keep the pagehide handler from saving the session back during the reload
          isRestarting = true;
          sessionStorage.removeItem("bm1987_active_session");
          window.location.reload();
        },
      },
    ],
  });
}

// --- Event Listeners ---
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    SoundFX.click();
    document
      .querySelectorAll(".tab-btn")
      .forEach((b) => b.classList.remove("active"));
    document
      .querySelectorAll(".tab-panel")
      .forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    currentTab = btn.dataset.tab;
    if (btn.dataset.tab === "wire") {
      unreadWire = 0;
      elWireBadge.textContent = "0";
    }
    updateFloorBackground();
  });
});

document.getElementById("btn-end-day").addEventListener("click", handleEndDay);
document
  .getElementById("btn-pause-game")
  ?.addEventListener("click", togglePauseGame);
document
  .getElementById("btn-restart-game")
  ?.addEventListener("click", promptRestartGame);

document.getElementById("btn-sound").addEventListener("click", (e) => {
  const on = SoundFX.toggle();
  e.target.textContent = on ? "🔊 SFX" : "🔇 MUTE";
  if (on) SoundFX.startAmbience();
});

document.getElementById("btn-borrow").addEventListener("click", () => {
  const res = engine.borrow(25000);
  res.ok ? SoundFX.trade() : SoundFX.error();
  refreshAll();
});

document.getElementById("btn-repay").addEventListener("click", () => {
  const res = engine.repay(25000);
  res.ok ? SoundFX.trade() : SoundFX.error();
  refreshAll();
});

document.getElementById("btn-rumor-bull").addEventListener("click", () => {
  const res = engine.plantMediaRumor(rumorSymSelect.value, 1);
  res.ok ? SoundFX.trade() : SoundFX.error();
  refreshAll();
});

document.getElementById("btn-rumor-bear").addEventListener("click", () => {
  const res = engine.plantMediaRumor(rumorSymSelect.value, -1);
  res.ok ? SoundFX.trade() : SoundFX.error();
  refreshAll();
});

elPhoneBtn.addEventListener("click", () => {
  if (!engine.activeTip) return;
  SoundFX.click();
  const tip = engine.activeTip;
  showModal({
    terminal: true,
    header: "☎️ PRIVATE LINE — CONFIDENTIAL TIP",
    title: `INSIDER WHISPER ON ${tip.sym}`,
    body: `
      <p>${tip.text}</p>
      <p style="margin-top:10px; color:#ffb703;"><strong>Warning:</strong> Trading on this tip before tomorrow's close will raise SEC Heat by +${tip.heat}%.</p>
    `,
    buttons: [
      {
        label: "IGNORE TIP",
        primary: false,
        onClick: () => {
          engine.activeTip = null;
          elPhoneBtn.classList.add("hidden");
        },
      },
      {
        label: "ACT ON TIP",
        primary: true,
        onClick: () => {
          engine.acceptTip();
          elPhoneBtn.classList.add("hidden");
        },
      },
    ],
  });
});

// --- Power-User Terminal Keyboard Shortcuts (B, S, H, C, 1-4, SPACE) ---
document.addEventListener("keydown", (e) => {
  if (document.getElementById("remake-title-screen")) return;
  if (!modalBackdrop.classList.contains("hidden")) return;
  if (
    document.getElementById("closing-ledger-overlay") ||
    document.getElementById("skyline-curtain")
  )
    return;
  if (["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement.tagName))
    return;

  const key = e.key.toUpperCase();
  const tabs = document.querySelectorAll(".tab-btn");

  if (key === "1" && tabs[0]) tabs[0].click();
  else if (key === "2" && tabs[1]) tabs[1].click();
  else if (key === "3" && tabs[2]) tabs[2].click();
  else if (key === "4" && tabs[3]) tabs[3].click();
  else if (key === "B") document.getElementById("act-buy")?.click();
  else if (key === "S") document.getElementById("act-sell")?.click();
  else if (key === "H") document.getElementById("act-short")?.click();
  else if (key === "C") document.getElementById("act-cover")?.click();
  else if (key === "P") togglePauseGame();
  else if (e.code === "Space") {
    e.preventDefault();
    handleEndDay();
  }
});

// Save the live intraday state (prices, clock) when leaving for another page.
// Skipped on the title screen so an unstarted game is never restored, and
// during a restart so the cleared session stays cleared.
let isRestarting = false;
window.addEventListener("pagehide", () => {
  if (isRestarting) return;
  if (document.getElementById("remake-title-screen")) return;
  if (typeof engine.saveSessionState === "function") engine.saveSessionState();
});

// --- Boot & Animated Remake Title Screen with Enlarged Profile & Mode Selector ---

window.addEventListener("DOMContentLoaded", () => {
  if (
    typeof engine.loadSessionState === "function" &&
    engine.loadSessionState()
  ) {
    refreshAll();
    // Restore an unanswered private-line call
    if (engine.activeTip) elPhoneBtn.classList.remove("hidden");
    SoundFX.startAmbience();
    if (engine.mode === "LIVE") startLiveLoop();
    return;
  }
  SoundFX.bell();
  let selectedProfile = "JUNIOR";

  const titleScreen = document.createElement("div");
  titleScreen.id = "remake-title-screen";
  titleScreen.style.cssText = `
    position: absolute;
    inset: 0;
    z-index: 800;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    align-items: center;
    padding: 24px 32px 26px 32px;
    text-align: center;
  `;

  const profiles = Object.values(GAME_DATA.startingProfiles);
  const profileCardsHtml = profiles
    .map(
      (p) => `
    <div class="prof-card ${p.id === selectedProfile ? "active-prof" : ""}" data-prof="${p.id}" style="
      border: 2px solid ${p.id === selectedProfile ? "#ffb703" : "#1f3344"};
      background: ${p.id === selectedProfile ? "rgba(255,183,3,0.12)" : "#0e1622"};
      padding: 12px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 12px;
      transition: all 0.15s;
    ">
      <img src="${p.avatar}" alt="${p.name}" style="width:68px; height:68px; object-fit:cover; border:2px solid #34d1bf; flex-shrink:0;" />
      <div>
        <div style="color:#ffb703; font-weight:bold; font-size:0.94rem;">${p.name}</div>
        <div style="color:#fff; font-size:0.84rem; margin:2px 0;"><strong>$${p.cash / 1000}k</strong> Cash / <strong>$${p.debt / 1000}k</strong> Debt</div>
        <div style="color:#8aa4a8; font-size:0.78rem; line-height:1.3;">${p.desc}</div>
      </div>
    </div>
  `,
    )
    .join("");

  titleScreen.innerHTML = `
    <div style="
      position: absolute;
      inset: 0;
      background:
        linear-gradient(180deg, rgba(5, 8, 14, 0.80) 0%, rgba(5, 8, 14, 0.50) 40%, rgba(5, 8, 14, 0.88) 100%),
        url('public/images/nyse_floor_bg.jpg') center/cover no-repeat;
      z-index: 0;
    "></div>

    <div style="position: relative; z-index: 2; text-align: center; margin-top: 4px;">
      <div style="color: #2ec4b6; font-size: 0.9rem; letter-spacing: 3px; text-transform: uppercase;">
        DEVRIM SAVAS YILMAZ PRESENTS
      </div>
      <h1 style="
        font-size: clamp(2.1rem, 4.8vw, 3.6rem);
        color: #ffb703;
        letter-spacing: 5px;
        text-shadow: 0 0 24px rgba(255, 183, 3, 0.7), 3px 3px 0 #000;
        margin: 4px 0;
      ">BLACK MONDAY!</h1>
      <div style="
        display: inline-block;
        background: rgba(11, 17, 26, 0.85);
        border: 1px solid #1f6f78;
        padding: 4px 14px;
        color: #d6e4e5;
        font-size: 0.82rem;
        letter-spacing: 1.5px;
      ">
        2026 ECONOPHYSICS REMAKE &bull; INSPIRED BY THE 1987 CLASSIC BY STARSOFT &amp; SCOTT ADAMS
      </div>
    </div>

    <div style="
      position: relative;
      z-index: 2;
      max-width: 780px;
      width: 100%;
      background: rgba(8, 13, 20, 0.90);
      border: 1px solid #1f6f78;
      box-shadow: 0 0 35px rgba(0, 0, 0, 0.85);
      padding: 16px 22px;
      text-align: center;
    ">
      <p style="color: #ffb703; font-style: italic; font-size: 0.95rem; margin-bottom: 10px;">
        "Like the stock market your computer has just crashed! Now you can feel the full effects of losing it all!!!!!"
      </p>
      <div style="font-size: 0.82rem; color: #34d1bf; letter-spacing: 1.5px; margin-bottom: 10px;">
        SELECT YOUR 1987 STARTING DESK PROFILE:
      </div>
      <div id="profile-cards" style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; text-align: left;">
        ${profileCardsHtml}
      </div>
    </div>

    <div style="position: relative; z-index: 2; display: flex; justify-content: center;">
      <a href="history.html" style="
        background: #ebe3ce;
        color: #141414;
        border: 2px solid #ffb703;
        font-family: var(--font-mono);
        font-size: 0.92rem;
        font-weight: bold;
        letter-spacing: 1.5px;
        padding: 10px 24px;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        box-shadow: 0 4px 18px rgba(0,0,0,0.85);
      ">
        &#128240; HISTORICAL FACTS &amp; OCT 1987 NEWSPAPER ARCHIVE
      </a>
    </div>

    <div style="position: relative; z-index: 2; display: flex; gap: 14px; margin-bottom: 4px; flex-wrap: wrap; justify-content: center;">
      <button id="btn-mode-turn" style="
        background: #0d1622;
        color: #34d1bf;
        border: 2px solid #34d1bf;
        font-family: var(--font-mono);
        font-size: 0.95rem;
        font-weight: bold;
        letter-spacing: 1.5px;
        padding: 12px 20px;
        cursor: pointer;
        box-shadow: 0 4px 15px rgba(0,0,0,0.6);
      ">
        &#9654; CLASSIC TURN-BASED (1987)
      </button>
      <button id="btn-mode-live" style="
        background: #ffb703;
        color: #0b0e14;
        border: 2px solid #fff3b0;
        font-family: var(--font-mono);
        font-size: 0.95rem;
        font-weight: bold;
        letter-spacing: 1.5px;
        padding: 12px 20px;
        cursor: pointer;
        box-shadow: 0 0 20px rgba(255, 183, 3, 0.5);
      ">
        &#9889; LIVE TRADING FLOOR (60s/DAY)
      </button>
      <a href="about.html" style="
        background: #0d1622;
        color: #d6e4e5;
        border: 2px solid #2b4c59;
        font-family: var(--font-mono);
        font-size: 0.95rem;
        font-weight: bold;
        letter-spacing: 1.5px;
        padding: 12px 18px;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
      ">
        &#128216; ABOUT GAME &amp; MATH
      </a>
      <a href="howtoplay.html" style="
        background: #0d1622;
        color: #ffb703;
        border: 2px solid #7a5c12;
        font-family: var(--font-mono);
        font-size: 0.95rem;
        font-weight: bold;
        letter-spacing: 1.5px;
        padding: 12px 18px;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
      ">
        &#128214; HOW TO PLAY
      </a>
    </div>
  `;

  document.getElementById("app").appendChild(titleScreen);

  // Profile Selection Cards
  titleScreen.querySelectorAll(".prof-card").forEach((card) => {
    card.addEventListener("click", () => {
      SoundFX.click();
      selectedProfile = card.dataset.prof;
      titleScreen.querySelectorAll(".prof-card").forEach((c) => {
        c.classList.remove("active-prof");
        c.style.border = "2px solid #1f3344";
        c.style.background = "#0e1622";
        c.style.boxShadow = "none";
      });
      card.classList.add("active-prof");
      card.style.border = "2px solid #ffb703";
      card.style.background = "rgba(255,183,3,0.12)";
    });
  });

  const launch = (mode) => {
    if (!document.getElementById("remake-title-screen")) return;
    SoundFX.bell();
    engine.setProfile(selectedProfile);
    engine.setMode(mode);
    engine.reset();
    titleScreen.remove();
    refreshAll();
    SoundFX.startAmbience();
    if (mode === "LIVE") startLiveLoop();
  };

  document
    .getElementById("btn-mode-turn")
    .addEventListener("click", () => launch("TURN"));
  document
    .getElementById("btn-mode-live")
    .addEventListener("click", () => launch("LIVE"));
});

const ARCHIVE_1987_NOTES = {
  "OCT 01": {
    tag: "BULL MARKET PEAK RUN",
    text: "DJIA trades near 2,639 after a 5-year bull run (+44% in 1987 alone). Institutional desks rely heavily on computerized Portfolio Insurance.",
  },
  "OCT 02": {
    tag: "RATES & INFLATION JITTERS",
    text: "30-year Treasury yields push toward 9.8% as bond desks warn equities are dangerously overvalued relative to fixed income.",
  },
  "OCT 05": {
    tag: "DOLLAR VULNERABILITY",
    text: "Louvre Accord currency stability strains as West Germany hints at tighter monetary policy, pressuring the U.S. dollar.",
  },
  "OCT 06": {
    tag: "PROGRAM TRADING SURGE",
    text: "Index arbitrage and dynamic hedging volumes hit record highs on the NYSE floor while valuation multiples stretch.",
  },
  "OCT 14": {
    tag: "TRADE DEFICIT SHOCK",
    text: "U.S. Commerce Dept reports a worse-than-expected $15.7B August trade deficit. The dollar slides, Treasury yields jump past 10%, and DJIA drops 95 points.",
  },
  "OCT 15": {
    tag: "SELLING PRESSURE BUILDS",
    text: "Follow-through institutional liquidation pushes the Dow down another 58 points as Portfolio Insurance models queue massive futures sell orders.",
  },
  "OCT 16": {
    tag: "TRIPLE-WITCHING FRIDAY",
    text: "Options expiration collides with panic hedging: DJIA plunges 108.35 points (-4.6%) on 338M shares, leaving massive unexecuted sell programs for Monday.",
  },
  "OCT 19": {
    tag: "BLACK MONDAY (-22.61%)",
    text: "Hong Kong and London crash overnight. At NYSE open, sell imbalances freeze blue-chip specialists; DJIA collapses 508.00 points to 1,738.74 on 604.3M shares.",
  },
  "OCT 20": {
    tag: "TERRIBLE TUESDAY & FED RESCUE",
    text: "Clearinghouses near gridlock before Fed Chairman Alan Greenspan pledges full liquidity before the bell—sparking a historic +102.27 point rebound.",
  },
  "OCT 21": {
    tag: "VOLATILE AFTERSHOCKS",
    text: "NYSE restricts automated program trading via DOT terminals as institutional desks reassess leverage, margin rules, and circuit breakers.",
  },
  "OCT 22": {
    tag: "GLOBAL CONTAGION AUDIT",
    text: "World markets tally over $1.7 trillion in lost equity value; Washington launches the Brady Commission task force to investigate the crash.",
  },
  "OCT 23": {
    tag: "OCTOBER DUST SETTLES",
    text: "Final session of the crisis week: survivors lock in ledger balances as Wall Street enters a new era of circuit breakers and risk controls.",
  },
};

let archiveDrawerOpen = false;

function updateHistoricalDrawer() {
  const stage = document.getElementById("floor-stage");
  if (!stage || !engine || !engine.currentDay) return;

  if (getComputedStyle(stage).position === "static") {
    stage.style.position = "relative";
  }

  let widget = document.getElementById("hist-archive-widget");
  if (!widget) {
    widget = document.createElement("div");
    widget.id = "hist-archive-widget";
    widget.style.cssText = `
      position: absolute;
      left: 12px;
      bottom: 10px;
      z-index: 25;
      max-width: 340px;
      font-family: var(--font-mono);
    `;
    stage.appendChild(widget);
  }

  const rawDate = String(engine.currentDay.date || "OCT 01").toUpperCase();
  const key =
    Object.keys(ARCHIVE_1987_NOTES).find((k) => rawDate.includes(k)) ||
    "OCT 01";
  const entry = ARCHIVE_1987_NOTES[key];

  widget.innerHTML = `
    ${
      archiveDrawerOpen
        ? `<div style="
            background: rgba(8, 13, 21, 0.94);
            border: 1px solid #ffb703;
            box-shadow: 0 0 18px rgba(0, 0, 0, 0.85);
            padding: 9px 11px;
            margin-bottom: 6px;
            color: #d8ecee;
            font-size: 0.76rem;
            line-height: 1.42;
          ">
            <div style="display:flex; justify-content:space-between; color:#ffb703; font-weight:bold; margin-bottom:4px;">
              <span>${key}, 1987 &bull; ${entry.tag}</span>
              <span style="cursor:pointer; opacity:0.85;">[&#10005;]</span>
            </div>
            <div>${entry.text}</div>
          </div>`
        : ""
    }
    <button id="btn-toggle-archive" style="
      background: rgba(8, 13, 21, 0.9);
      border: 1px solid #ffb703;
      color: #ffb703;
      padding: 5px 10px;
      font-family: var(--font-mono);
      font-size: 0.74rem;
      font-weight: bold;
      letter-spacing: 0.8px;
      cursor: pointer;
      box-shadow: 0 2px 10px rgba(0,0,0,0.75);
    ">
      &#128220; 1987 ARCHIVE (${key}): ${entry.tag} ${archiveDrawerOpen ? "&#9662;" : "&#9652;"}
    </button>
  `;

  widget.onclick = () => {
    SoundFX.click();
    archiveDrawerOpen = !archiveDrawerOpen;
    updateHistoricalDrawer();
  };
}
