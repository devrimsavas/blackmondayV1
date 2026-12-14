class MarketEngine {
  constructor() {
    this.mode = "TURN";
    this.profileId = "JUNIOR";
    this.reset();
  }

  setMode(mode) {
    this.mode = mode;
  }

  setProfile(profileId) {
    this.profileId = profileId || "JUNIOR";
  }

  reset() {
    const prof =
      GAME_DATA.startingProfiles[this.profileId] ||
      GAME_DATA.startingProfiles.JUNIOR;

    this.dayIndex = 0;
    this.cash = prof.cash;
    this.debt = prof.debt;
    this.secHeat = 0;
    this.stress = 10;
    this.prestige = 0;
    this.djia = 2639.2;
    this.gameOver = false;
    this.endReason = "";

    this.lastDayPnL = 0;
    this.maxShortProfit = 0;
    this.unlockedBadges = [];

    this.isingMagnetization = 0.25;
    this.hawkesIntensity = 0.05;
    this.sessionSecondsLeft = 60;

    this.netWorthHistory = [{ date: "OCT 01", val: prof.cash - prof.debt }];
    this.bestTrade = { sym: "NONE", pnl: 0 };
    this.options = [];
    this.autoOrders = [];
    this.ownedLifestyle = [];
    this.plantedRumor = null;

    this.rivals = GAME_DATA.rivalDesks.map((r) => ({
      ...r,
      lastAction: "Scanning opening bell...",
    }));

    this.stocks = GAME_DATA.stocks.map((s) => ({
      ...s,
      dayOpenPrice: s.price,
      prevPrice: s.price,
      history: [s.price],
      longQty: 0,
      longAvg: 0,
      shortQty: 0,
      shortAvg: 0,
      shortMargin: 0,
      haltedSeconds: 0,
    }));

    this.macro = GAME_DATA.macro.map((m) => ({
      ...m,
      dayOpenPrice: m.price,
      prevPrice: m.price,
      history: [m.price],
      longQty: 0,
      longAvg: 0,
    }));

    this.wire = [];
    this.activeTip = null;
    this.pendingTipEffect = null;

    this.pushHeadline(
      this.currentDay.date,
      GAME_DATA.scheduledHeadlines["OCT 01, 1987"].title,
      GAME_DATA.scheduledHeadlines["OCT 01, 1987"].body,
      false,
    );
  }

  get currentDay() {
    return GAME_DATA.tradingDays[this.dayIndex];
  }

  // Cholesky factor of the sector correlation matrix (computed once).
  getSectorCholesky() {
    if (!this._sectorChol) {
      const R = GAME_DATA.sectorCorrelations;
      const sectors = Object.keys(R);
      const n = sectors.length;
      const L = sectors.map(() => new Array(n).fill(0));
      for (let i = 0; i < n; i++) {
        for (let j = 0; j <= i; j++) {
          let sum = R[sectors[i]][sectors[j]];
          for (let k = 0; k < j; k++) sum -= L[i][k] * L[j][k];
          L[i][j] = i === j ? Math.sqrt(Math.max(sum, 1e-12)) : sum / L[j][j];
        }
      }
      this._sectorChol = { sectors, chol: L };
    }
    return this._sectorChol;
  }

  // --- Econophysics Telemetry (Ising Herd Alignment & Hawkes Intensity) ---
  getEconophysicsMetrics() {
    const isingPct = Math.max(
      -100,
      Math.min(100, Math.round(this.isingMagnetization * 100)),
    );
    // Current Hawkes cascade intensity lambda(t), not the branching ratio alpha/beta.
    const hawkesLambda = +this.hawkesIntensity.toFixed(2);
    return { isingPct, hawkesLambda };
  }

  getPanicPercent() {
    const raw =
      ((-this.isingMagnetization + 1) * 0.4 + this.hawkesIntensity * 0.6) * 100;
    return Math.max(0, Math.min(100, Math.round(raw)));
  }

  getSpreadPct() {
    const panic = this.getPanicPercent();
    return Number((0.002 + (panic / 100) * 0.018).toFixed(4));
  }

  getBidAsk(price) {
    const halfSpread = (price * this.getSpreadPct()) / 2;
    return {
      bid: Number(Math.max(0.5, price - halfSpread).toFixed(2)),
      ask: Number((price + halfSpread).toFixed(2)),
    };
  }

  getMarketRegime() {
    const panic = this.getPanicPercent();
    const phase = this.currentDay.phase;
    if (phase === "BLACK_MONDAY" || panic >= 78) return "PANIC CRASH";
    if (
      panic >= 55 ||
      phase === "PRE_CRASH" ||
      phase === "PANIC_BUILD" ||
      phase === "BEARISH"
    )
      return "BEAR MARKET";
    if (
      panic >= 35 ||
      phase === "JITTERY" ||
      phase === "TERRIBLE_TUESDAY" ||
      phase === "AFTERSHOCK"
    )
      return "VOLATILE MARKET";
    return "BULL MARKET";
  }

  findAsset(sym) {
    return (
      this.stocks.find((s) => s.sym === sym) ||
      this.macro.find((m) => m.sym === sym)
    );
  }

  // --- Option Pricing (Black-Scholes, zero interest rate) ---
  normCdf(x) {
    // Abramowitz & Stegun 7.1.26 approximation of the error function
    const z = Math.abs(x) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * z);
    const erf =
      1 -
      ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t -
        0.284496736) *
        t +
        0.254829592) *
        t *
        Math.exp(-z * z);
    return x >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
  }

  // Annualized implied volatility for a stock: the day's market volatility
  // scaled by the stock's beta. Calm early October is roughly 25%, while
  // Black Monday reaches about 150% at index level (the 1987 VXO closed at 150.19).
  getImpliedVol(stock) {
    return this.currentDay.vol * Math.sqrt(252) * stock.beta;
  }

  blackScholes(type, S, K, tradingDays, sigma) {
    const intrinsic = type === "CALL" ? Math.max(0, S - K) : Math.max(0, K - S);
    const T = tradingDays / 252;
    if (T <= 0 || sigma <= 0) return intrinsic;
    const sqrtT = Math.sqrt(T);
    const d1 = (Math.log(S / K) + 0.5 * sigma * sigma * T) / (sigma * sqrtT);
    const d2 = d1 - sigma * sqrtT;
    if (type === "CALL") {
      return S * this.normCdf(d1) - K * this.normCdf(d2);
    }
    return K * this.normCdf(-d2) - S * this.normCdf(-d1);
  }

  // Option market makers widen quotes in a panic (up to +/-10% of fair value).
  getOptionSpreadPct() {
    return 0.1 * (this.getPanicPercent() / 100);
  }

  getOptionFairValue(opt) {
    const s = this.stocks.find((x) => x.sym === opt.sym);
    if (!s) return 0;
    return this.blackScholes(
      opt.type,
      s.price,
      opt.strike,
      opt.daysLeft,
      this.getImpliedVol(s),
    );
  }

  // Ask price per share for a new 3-day at-the-money contract.
  getOptionPremium(sym, type) {
    const s = this.stocks.find((x) => x.sym === sym);
    const fair = this.blackScholes(
      type,
      s.price,
      s.price,
      3,
      this.getImpliedVol(s),
    );
    return Math.max(0.1, fair * (1 + this.getOptionSpreadPct()));
  }

  getOptionsValue() {
    let total = 0;
    for (const opt of this.options) {
      total += this.getOptionFairValue(opt) * opt.qty;
    }
    return total;
  }

  getLifestyleBonuses() {
    let creditBonus = 0;
    let tipBonus = 0;
    let stressRelief = 0;
    for (const id of this.ownedLifestyle) {
      const item = GAME_DATA.lifestyleItems.find((x) => x.id === id);
      if (item) {
        creditBonus += item.creditBonus;
        tipBonus += item.tipBonus;
        stressRelief += item.stressRelief;
      }
    }
    return { creditBonus, tipBonus, stressRelief };
  }

  getPortfolioStats() {
    let stockValue = 0;
    let safeHavenValue = 0;
    let shortLiability = 0;
    // Short positions are valued as locked margin plus unrealized P&L.
    // Short-sale proceeds stay with the broker, so they never count as player cash.
    let shortNetValue = 0;

    for (const s of this.stocks) {
      stockValue += s.longQty * s.price;
      if (s.shortQty > 0) {
        shortLiability += s.shortQty * s.price;
        shortNetValue +=
          s.shortMargin + (s.shortAvg - s.price) * s.shortQty;
      }
    }

    for (const m of this.macro) {
      safeHavenValue += m.longQty * m.price;
    }

    const bonuses = this.getLifestyleBonuses();
    const optionsValue = this.getOptionsValue();
    const netWorth =
      this.cash +
      stockValue +
      safeHavenValue +
      optionsValue +
      shortNetValue -
      this.debt;
    const maxCredit = Math.max(
      0,
      Math.floor(netWorth * 0.75 + bonuses.creditBonus - this.debt),
    );

    return {
      stockValue,
      safeHavenValue,
      optionsValue,
      longValue: stockValue + safeHavenValue,
      shortLiability,
      shortNetValue,
      netWorth,
      maxCredit,
    };
  }

  recordTradePnl(sym, pnl, isShort = false) {
    if (pnl > this.bestTrade.pnl) {
      this.bestTrade = { sym, pnl: Math.round(pnl) };
    }
    if (isShort && pnl > 0) {
      this.maxShortProfit += Math.round(pnl);
    }
  }

  gaussianRandom() {
    let u = 0,
      v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  addStress(amount) {
    const bonuses = this.getLifestyleBonuses();
    const factor = Math.max(0.35, 1 - bonuses.stressRelief / 120);
    this.stress = Math.max(
      0,
      Math.min(100, Math.round(this.stress + amount * factor)),
    );
  }

  applyFatFingerCheck(qty) {
    if (this.stress >= 85 && Math.random() < 0.25) {
      const mult = Math.random() < 0.5 ? 2 : 0.5;
      return {
        adjustedQty: Math.max(1, Math.round(qty * mult)),
        slipped: true,
      };
    }
    return { adjustedQty: qty, slipped: false };
  }

  applyMarketImpact(asset, signedOrderValue) {
    const impactPct = Math.max(
      -0.035,
      Math.min(0.035, signedOrderValue / 1500000),
    );
    asset.price = Math.max(
      1.5,
      Number((asset.price * (1 + impactPct)).toFixed(2)),
    );

    if (signedOrderValue < -15000) {
      this.hawkesIntensity = Math.min(
        1.5,
        this.hawkesIntensity + Math.abs(signedOrderValue) / 400000,
      );
      this.isingMagnetization = Math.max(-1, this.isingMagnetization - 0.05);
    } else if (signedOrderValue > 15000) {
      this.isingMagnetization = Math.min(1, this.isingMagnetization + 0.03);
    }
  }

  buyLong(sym, rawQty) {
    if (this.gameOver || rawQty <= 0)
      return { ok: false, msg: "Invalid order." };
    const asset = this.findAsset(sym);
    if (asset.haltedSeconds > 0)
      return {
        ok: false,
        msg: `TRADING HALTED on ${sym} (${asset.haltedSeconds}s)!`,
      };

    const { adjustedQty, slipped } = this.applyFatFingerCheck(rawQty);
    const execPrice = this.getBidAsk(asset.price).ask;
    const cost = execPrice * adjustedQty;
    if (cost > this.cash)
      return { ok: false, msg: "Insufficient cash (Ask price)." };

    const totalCost = asset.longQty * asset.longAvg + cost;
    asset.longQty += adjustedQty;
    asset.longAvg = totalCost / asset.longQty;
    this.cash -= cost;

    this.addStress(cost > 40000 ? 6 : 2);
    this.applyMarketImpact(asset, cost);
    this.checkTipUsage(sym);
    const warn = slipped ? " [FAT-FINGER STRESS SLIP!]" : "";
    return {
      ok: true,
      big: cost >= 50000,
      msg: `Bought ${adjustedQty} ${sym} @ Ask $${execPrice.toFixed(2)}${warn}`,
    };
  }

  sellLong(sym, rawQty) {
    if (this.gameOver || rawQty <= 0)
      return { ok: false, msg: "Invalid order." };
    const asset = this.findAsset(sym);
    if (asset.haltedSeconds > 0)
      return {
        ok: false,
        msg: `TRADING HALTED on ${sym} (${asset.haltedSeconds}s)!`,
      };

    let qty = Math.min(rawQty, asset.longQty);
    if (qty <= 0) return { ok: false, msg: "Not enough shares held." };

    // --- 1987 NYSE Specialist Liquidity Freeze Crisis (Panic >= 80%) ---
    let freezeNote = "";
    if (this.getPanicPercent() >= 80 && asset.beta) {
      const roll = Math.random();
      if (roll < 0.22) {
        return {
          ok: false,
          msg: `SPECIALIST FREEZE: NO BID on ${sym}! Market maker capital exhausted.`,
        };
      } else if (roll < 0.52 && qty > 10) {
        qty = Math.max(10, Math.floor(qty * 0.5));
        freezeNote = " [PARTIAL FILL: THIN LIQUIDITY]";
      }
    }

    const execPrice = this.getBidAsk(asset.price).bid;
    const pnl = (execPrice - asset.longAvg) * qty;
    this.recordTradePnl(sym, pnl, false);

    const proceeds = execPrice * qty;
    asset.longQty -= qty;
    if (asset.longQty === 0) asset.longAvg = 0;
    this.cash += proceeds;

    this.addStress(2);
    this.applyMarketImpact(asset, -proceeds);
    return {
      ok: true,
      big: proceeds >= 50000,
      msg: `Sold ${qty} ${sym} @ Bid $${execPrice.toFixed(2)} (P&L: ${pnl >= 0 ? "+" : ""}$${Math.round(pnl)})${freezeNote}`,
    };
  }

  shortSell(sym, rawQty) {
    if (this.gameOver || rawQty <= 0)
      return { ok: false, msg: "Invalid order." };
    const asset = this.stocks.find((s) => s.sym === sym);
    if (!asset)
      return { ok: false, msg: "Shorting only available on NYSE stocks." };
    if (asset.haltedSeconds > 0)
      return { ok: false, msg: `TRADING HALTED on ${sym}!` };

    // --- Specialist Uptick / Liquidity Freeze during extreme crash ---
    if (this.getPanicPercent() >= 82 && Math.random() < 0.25) {
      return {
        ok: false,
        msg: `NYSE UPTICK RULE / FREEZE: Short sale rejected on ${sym} during panic.`,
      };
    }

    const { adjustedQty, slipped } = this.applyFatFingerCheck(rawQty);
    const execPrice = this.getBidAsk(asset.price).bid;
    const marginReq = execPrice * adjustedQty * 0.5;
    if (marginReq > this.cash)
      return { ok: false, msg: "Insufficient cash for 50% short margin." };

    const notional = execPrice * adjustedQty;
    const totalProceeds = asset.shortQty * asset.shortAvg + notional;
    asset.shortQty += adjustedQty;
    asset.shortAvg = totalProceeds / asset.shortQty;

    // Lock the 50% initial margin so the same cash cannot back several shorts.
    this.cash -= marginReq;
    asset.shortMargin += marginReq;

    this.addStress(7);
    this.applyMarketImpact(asset, -notional * 1.2);
    this.checkTipUsage(sym);
    const warn = slipped ? " [FAT-FINGER!]" : "";
    return {
      ok: true,
      big: notional >= 50000,
      msg: `Shorted ${adjustedQty} ${sym} @ Bid $${execPrice.toFixed(2)}${warn}`,
    };
  }

  coverShort(sym, rawQty) {
    if (this.gameOver || rawQty <= 0)
      return { ok: false, msg: "Invalid order." };
    const asset = this.stocks.find((s) => s.sym === sym);
    if (!asset) return { ok: false, msg: "Invalid stock." };
    if (asset.haltedSeconds > 0)
      return { ok: false, msg: `TRADING HALTED on ${sym}!` };

    const qty = Math.min(rawQty, asset.shortQty);
    if (qty <= 0) return { ok: false, msg: "No short position to cover." };

    const execPrice = this.getBidAsk(asset.price).ask;
    const pnlPerShare = asset.shortAvg - execPrice;
    const realizedPnl = pnlPerShare * qty;
    this.recordTradePnl(sym, realizedPnl, true);

    const notional = execPrice * qty;
    // Release the margin share that belongs to the covered quantity.
    const releasedMargin = asset.shortMargin * (qty / asset.shortQty);
    asset.shortQty -= qty;
    asset.shortMargin -= releasedMargin;
    if (asset.shortQty === 0) {
      asset.shortAvg = 0;
      asset.shortMargin = 0;
    }
    this.cash += releasedMargin + realizedPnl;

    this.addStress(2);
    this.applyMarketImpact(asset, notional);
    return {
      ok: true,
      big: notional >= 50000,
      msg: `Covered ${qty} ${sym} @ Ask $${execPrice.toFixed(2)} (P&L: ${realizedPnl >= 0 ? "+" : ""}$${Math.round(realizedPnl)})`,
    };
  }

  placeAutoOrder(sym, triggerType, targetPrice, qty) {
    if (qty <= 0 || targetPrice <= 0)
      return { ok: false, msg: "Invalid trigger price or quantity." };
    this.autoOrders.push({
      id: Date.now() + Math.random(),
      sym,
      triggerType,
      targetPrice: Number(targetPrice.toFixed(2)),
      qty,
    });
    return {
      ok: true,
      msg: `${triggerType.replace("_", " ")} armed on ${sym} @ $${targetPrice.toFixed(2)} (${qty} shs)`,
    };
  }

  cancelAutoOrder(id) {
    this.autoOrders = this.autoOrders.filter((o) => o.id !== id);
  }

  processAutoOrders() {
    for (let i = this.autoOrders.length - 1; i >= 0; i--) {
      const ord = this.autoOrders[i];
      const s = this.stocks.find((x) => x.sym === ord.sym);
      if (!s || s.haltedSeconds > 0) continue;

      if (
        ord.triggerType === "STOP_LOSS" &&
        s.price <= ord.targetPrice &&
        s.longQty > 0
      ) {
        const res = this.sellLong(s.sym, Math.min(ord.qty, s.longQty));
        if (res.ok) {
          this.pushHeadline(
            this.currentDay.date,
            `STOP-LOSS EXECUTED: ${s.sym}`,
            res.msg,
            true,
          );
        }
        this.autoOrders.splice(i, 1);
      } else if (
        ord.triggerType === "LIMIT_BUY" &&
        s.price <= ord.targetPrice
      ) {
        const res = this.buyLong(s.sym, ord.qty);
        if (res.ok) {
          this.pushHeadline(
            this.currentDay.date,
            `LIMIT BUY FILLED: ${s.sym}`,
            res.msg,
            false,
          );
        }
        this.autoOrders.splice(i, 1);
      }
    }
  }

  buyLifestyle(id) {
    if (this.ownedLifestyle.includes(id))
      return { ok: false, msg: "Already owned." };
    const item = GAME_DATA.lifestyleItems.find((x) => x.id === id);
    if (!item) return { ok: false, msg: "Item not found." };
    if (this.cash < item.cost)
      return { ok: false, msg: `Need $${item.cost.toLocaleString()} cash.` };

    this.cash -= item.cost;
    this.ownedLifestyle.push(id);
    this.prestige += item.prestige;
    this.stress = Math.max(0, this.stress - item.stressRelief);
    return {
      ok: true,
      msg: `Acquired ${item.name}! Prestige +${item.prestige}, Stress -${item.stressRelief}%`,
    };
  }

  buyOption(sym, type, contracts) {
    if (this.gameOver || contracts <= 0)
      return { ok: false, msg: "Invalid contract size." };
    const s = this.stocks.find((x) => x.sym === sym);
    if (!s) return { ok: false, msg: "Options only on NYSE stocks." };
    if (s.haltedSeconds > 0)
      return { ok: false, msg: `TRADING HALTED on ${sym}!` };

    const qty = contracts * 100;
    const premiumPerShare = this.getOptionPremium(sym, type);
    const totalCost = Math.round(premiumPerShare * qty);

    if (totalCost > this.cash)
      return { ok: false, msg: `Need $${totalCost.toLocaleString()} premium.` };

    this.cash -= totalCost;
    this.addStress(5);
    this.options.push({
      id: Date.now() + Math.random(),
      sym,
      type,
      strike: s.price,
      qty,
      premiumPaid: totalCost,
      daysLeft: 3,
    });
    this.checkTipUsage(sym);
    return {
      ok: true,
      msg: `Bought ${contracts} ${sym} ${type} ($${s.price.toFixed(0)} Strike) for $${totalCost.toLocaleString()}`,
    };
  }

  exerciseOption(id) {
    const idx = this.options.findIndex((o) => o.id === id);
    if (idx === -1) return { ok: false, msg: "Option expired." };
    const opt = this.options[idx];
    const s = this.stocks.find((x) => x.sym === opt.sym);
    if (s.haltedSeconds > 0)
      return { ok: false, msg: `TRADING HALTED on ${opt.sym}!` };
    const intrinsic =
      opt.type === "CALL"
        ? Math.max(0, s.price - opt.strike)
        : Math.max(0, opt.strike - s.price);
    // Sell to close at the bid, or exercise if intrinsic value is higher.
    const bid = this.getOptionFairValue(opt) * (1 - this.getOptionSpreadPct());
    const payout = Math.round(Math.max(intrinsic, bid) * opt.qty);
    const netPnl = payout - opt.premiumPaid;
    this.recordTradePnl(`${opt.sym} ${opt.type}`, netPnl, opt.type === "PUT");

    this.cash += payout;
    this.options.splice(idx, 1);
    return {
      ok: true,
      msg: `Closed ${opt.sym} ${opt.type}: Received $${payout.toLocaleString()} (Net: ${netPnl >= 0 ? "+" : ""}$${netPnl.toLocaleString()})`,
    };
  }

  plantMediaRumor(sym, direction) {
    const cost = 8000;
    if (this.cash < cost)
      return { ok: false, msg: "Need $8,000 to bribe financial columnists." };
    this.cash -= cost;
    this.secHeat = Math.min(100, this.secHeat + 22);
    this.addStress(8);
    this.plantedRumor = { sym, direction };
    this.isingMagnetization = Math.max(
      -1,
      Math.min(1, this.isingMagnetization + direction * 0.14),
    );

    const toneWord =
      direction > 0
        ? "SURPRISE BUYOUT TALKS"
        : "ACCOUNTING IRREGULARITIES PROBED";
    this.pushHeadline(
      this.currentDay.date,
      `RUMOR MILL: ${sym} — ${toneWord}`,
      `Unconfirmed street whispers circulating on the floor are moving ${sym} order books.`,
      direction < 0,
    );
    return {
      ok: true,
      msg: `Planted ${direction > 0 ? "Bullish" : "Bearish"} rumor on ${sym} (+22% SEC Heat).`,
    };
  }

  borrow(amount) {
    const stats = this.getPortfolioStats();
    if (amount > stats.maxCredit)
      return { ok: false, msg: "Credit limit exceeded." };
    this.debt += amount;
    this.cash += amount;
    this.addStress(4);
    return { ok: true, msg: `Borrowed $${amount.toLocaleString()}.` };
  }

  repay(amount) {
    if (this.debt <= 0) return { ok: false, msg: "No active debt." };
    const pay = Math.min(amount, this.debt, this.cash);
    if (pay <= 0) return { ok: false, msg: "Insufficient cash." };
    this.debt -= pay;
    this.cash -= pay;
    this.stress = Math.max(0, this.stress - 5);
    return { ok: true, msg: `Repaid $${pay.toLocaleString()}.` };
  }

  checkTipUsage(sym) {
    if (
      this.pendingTipEffect &&
      this.pendingTipEffect.sym === sym &&
      !this.pendingTipEffect.used
    ) {
      this.pendingTipEffect.used = true;
      this.secHeat = Math.min(100, this.secHeat + this.pendingTipEffect.heat);
    }
  }

  pushHeadline(date, title, body, crash = false) {
    this.wire.unshift({ date, title, body, crash });
  }

  simulateRivals(dt, avgStockMove) {
    for (const r of this.rivals) {
      if (r.style === "AGGRESSIVE") {
        const pnl =
          avgStockMove < -0.015
            ? Math.abs(avgStockMove) * r.netWorth * 1.4
            : avgStockMove * r.netWorth * 0.6;
        r.netWorth = Math.max(5000, Math.round(r.netWorth + pnl));
        if (Math.random() < dt * 0.4) {
          r.lastAction =
            avgStockMove < 0
              ? "Shorting Auto & Tech baskets"
              : "Leveraging buyout targets";
        }
      } else if (r.style === "DEFENSIVE") {
        const mult = this.isingMagnetization < -0.3 ? 0.25 : 0.75;
        r.netWorth = Math.max(
          10000,
          Math.round(r.netWorth + avgStockMove * r.netWorth * mult),
        );
        if (Math.random() < dt * 0.4) {
          r.lastAction =
            this.isingMagnetization < -0.3
              ? "Rotated 60% into 30-Yr Treasuries"
              : "Accumulating dividend blue-chips";
        }
      } else {
        const volAlpha = this.hawkesIntensity * 0.012 * dt;
        r.netWorth = Math.max(
          8000,
          Math.round(r.netWorth * (1 + avgStockMove * 0.4 + volAlpha)),
        );
        if (Math.random() < dt * 0.4) {
          r.lastAction = `Running Hawkes stat-arb (λ=${this.hawkesIntensity.toFixed(2)})`;
        }
      }
    }
  }

  // Moves one stock by a factor outside the normal market step and keeps the
  // DJIA (an equal-weighted average of stock moves) in line with it.
  jumpStockPrice(stock, factor) {
    stock.price = Number((stock.price * factor).toFixed(2));
    this.djia = Number(
      (this.djia * (1 + (factor - 1) / this.stocks.length)).toFixed(2),
    );
  }

  // --- Historical Fed Intervention & AI Rival Block Trades / Short Squeezes ---
  triggerHistoricalAndRivalMoves(day) {
    if (day.date.startsWith("OCT 19")) {
      // Weekend sell orders pile up: most NYSE stocks open sharply lower or late,
      // so part of the crash is already priced in before the player can trade.
      for (const s of this.stocks) {
        this.jumpStockPrice(s, 1 - (0.06 + Math.random() * 0.04) * s.beta);
      }
      this.pushHeadline(
        day.date,
        "NYSE OPENING DELAYED: MASSIVE SELL IMBALANCE",
        "Weekend sell orders swamp specialists. Blue chips open late and far below Friday's close.",
        true,
      );
      return;
    }

    if (day.date.startsWith("OCT 20")) {
      this.isingMagnetization = Math.min(0.45, this.isingMagnetization + 0.55);
      this.hawkesIntensity = Math.max(0.18, this.hawkesIntensity * 0.45);
      // Buybacks lift tech names and defensive blue chips (beta below 1.0) at the open.
      for (const s of this.stocks) {
        if (s.sector === "TECH" || s.beta < 1.0) {
          this.jumpStockPrice(s, 1.06 + Math.random() * 0.05);
        }
      }
      this.pushHeadline(
        day.date,
        "FED CHAIRMAN GREENSPAN PLEDGES UNLIMITED LIQUIDITY",
        "Terrible Tuesday reversal: Federal Reserve injects emergency reserves as corporate buybacks ignite a blue-chip rebound.",
        false,
      );
      return;
    }

    if (Math.random() < 0.38) {
      const rival = this.rivals[Math.floor(Math.random() * this.rivals.length)];
      const shortedStocks = this.stocks.filter((s) => s.shortQty > 0);

      if (shortedStocks.length > 0 && Math.random() < 0.55) {
        const target =
          shortedStocks[Math.floor(Math.random() * shortedStocks.length)];
        this.jumpStockPrice(target, 1.11);
        this.addStress(9);
        this.pushHeadline(
          day.date,
          `SHORT SQUEEZE ALERT: ${rival.name.toUpperCase()} SWEEPS ${target.sym}`,
          `${rival.name} aggressively bought up ${target.sym} (+11%), squeezing active short sellers on the floor!`,
          true,
        );
      } else {
        const target =
          this.stocks[Math.floor(Math.random() * this.stocks.length)];
        const isBuy = Math.random() < 0.5;
        this.jumpStockPrice(target, isBuy ? 1.075 : 0.925);
        this.pushHeadline(
          day.date,
          `RIVAL BLOCK ORDER: ${rival.name.toUpperCase()} MOVES ${target.sym}`,
          `${rival.name} crossed a 250,000-share institutional block in ${target.sym} (${isBuy ? "+7.5%" : "-7.5%"}).`,
          !isBuy,
        );
      }
    }
  }

  simulateMarketStep(dt, recordHistory = false) {
    const day = this.currentDay;
    // Live mode's 60 intraday steps let sentiment react within the day, so it
    // uses its own calibrated drift to hit the same historical daily closes.
    const drift =
      this.mode === "LIVE" && day.liveDrift !== undefined
        ? day.liveDrift
        : day.drift;

    const couplingJ = 1.35;
    const externalField =
      drift * 8 - day.fearBias - this.hawkesIntensity * 0.45;
    const targetM = Math.tanh(
      couplingJ * this.isingMagnetization + externalField,
    );
    // Exact exponential relaxation: the same decay per trading day whether the
    // day is one Turn-mode step (dt = 1) or 60 Live-mode steps (dt = 1/60).
    this.isingMagnetization +=
      (targetM - this.isingMagnetization) * (1 - Math.exp(-3.5 * dt));

    // Hawkes intensity with an exponential kernel: lambda decays toward the daily
    // baseline at beta = 1.8 per trading day and jumps by alpha at sell events:
    // herd-panic bursts (below), large sell orders (applyMarketImpact) and the
    // downward price jumps that lambda itself triggers (self-excitation, below).
    const baselineLambda = Math.max(0.02, day.fearBias * 0.35);
    this.hawkesIntensity +=
      (baselineLambda - this.hawkesIntensity) * (1 - Math.exp(-1.8 * dt));
    if (
      this.isingMagnetization < -0.55 &&
      Math.random() < 1 - Math.exp(-1.5 * dt)
    ) {
      this.hawkesIntensity = Math.min(1.6, this.hawkesIntensity + 0.28);
    }

    // Correlated sector shocks: z = L * eps, where L is the Cholesky factor of
    // the sector correlation matrix R, so Corr(z) = R and each z has unit variance.
    const { sectors, chol } = this.getSectorCholesky();
    const eps = sectors.map(() => this.gaussianRandom());
    const correlatedSectorShock = {};
    sectors.forEach((sec, i) => {
      let sum = 0;
      for (let k = 0; k <= i; k++) sum += chol[i][k] * eps[k];
      correlatedSectorShock[sec] = sum;
    });
    let downJumps = 0;

    let avgStockMove = 0;
    for (const s of this.stocks) {
      if (s.haltedSeconds > 0) {
        s.haltedSeconds = Math.max(0, s.haltedSeconds - 1);
        continue;
      }

      if (recordHistory) s.prevPrice = s.price;

      const herdDrift = this.isingMagnetization * 0.018;
      const hawkesDrag = -this.hawkesIntensity * 0.025 * s.beta;
      const mu = drift * s.beta + herdDrift + hawkesDrag;

      const sectorZ = correlatedSectorShock[s.sector] || 0;
      const idioZ = this.gaussianRandom();
      // 65% of each stock's variance is sector-driven, 35% idiosyncratic;
      // the mix keeps unit variance so the stock's volatility is exactly vol * beta.
      const combinedZ =
        Math.sqrt(0.65) * sectorZ + Math.sqrt(0.35) * idioZ;
      const diffusion = day.vol * s.beta * Math.sqrt(dt) * combinedZ;

      let jump = 0;
      // Poisson jumps at rate (0.04 + 0.15 * lambda) per day; the herd's sign
      // sets the direction.
      const jumpRate = 0.04 + this.hawkesIntensity * 0.15;
      if (Math.random() < 1 - Math.exp(-jumpRate * dt)) {
        const dir = this.isingMagnetization < 0 ? -1 : 1;
        jump = dir * (0.02 + Math.random() * 0.05) * s.beta;
        if (dir < 0) downJumps++;
      }

      if (this.plantedRumor && this.plantedRumor.sym === s.sym) {
        jump += this.plantedRumor.direction * (0.09 * dt);
      }

      const tip = this.pendingTipEffect;
      if (tip && tip.sym === s.sym && tip.remaining > 0) {
        // Turn mode applies the whole tip move in the single daily step.
        // Live mode spreads it evenly over the seconds left when the tip was accepted.
        const share =
          this.mode === "LIVE"
            ? Math.min(tip.remaining, tip.impact / tip.spreadSeconds)
            : tip.remaining;
        jump += tip.direction * share;
        tip.remaining -= share;
      }

      const pctMove = Math.max(
        -0.45,
        Math.min(0.35, mu * dt + diffusion + jump),
      );
      s.price = Math.max(1.5, Number((s.price * (1 + pctMove)).toFixed(2)));

      if (
        this.mode === "LIVE" &&
        this.hawkesIntensity > 0.95 &&
        Math.abs(pctMove) > 0.045 &&
        Math.random() < 0.18
      ) {
        s.haltedSeconds = 12;
        this.pushHeadline(
          day.date,
          `NYSE SPECIALIST HALT: ${s.sym} TRADING SUSPENDED`,
          `Order imbalance triggered a 12-second circuit breaker on ${s.sym}.`,
          true,
        );
      }

      if (recordHistory) s.history.push(s.price);
      avgStockMove += pctMove;
    }

    // Self-excitation: each downward jump raises lambda by alpha = 0.3.
    // Branching ratio = stocks * 0.15 * alpha / beta = 20 * 0.15 * 0.3 / 1.8 = 0.5
    // at most (all jumps downward), so cascades cluster but stay subcritical.
    this.hawkesIntensity = Math.min(
      1.6,
      this.hawkesIntensity + 0.3 * downJumps,
    );

    avgStockMove /= this.stocks.length;
    this.djia = Number((this.djia * (1 + avgStockMove)).toFixed(2));

    for (const m of this.macro) {
      if (recordHistory) m.prevPrice = m.price;
      const flightToSafety =
        (-this.isingMagnetization * 0.015 + this.hawkesIntensity * 0.02) *
        Math.abs(m.crashBeta);
      const diffusion = day.vol * 0.4 * Math.sqrt(dt) * this.gaussianRandom();
      const pctMove = Math.max(
        -0.12,
        Math.min(
          0.2,
          (drift * m.crashBeta + flightToSafety) * dt + diffusion,
        ),
      );
      m.price = Math.max(5.0, Number((m.price * (1 + pctMove)).toFixed(2)));
      if (recordHistory) m.history.push(m.price);
    }

    this.processAutoOrders();
    this.simulateRivals(dt, avgStockMove);

    return avgStockMove;
  }

  tickLiveSecond() {
    if (this.gameOver || this.mode !== "LIVE") return null;

    this.sessionSecondsLeft--;
    if (this.getPanicPercent() >= 75) this.addStress(1);
    const avgMove = this.simulateMarketStep(1 / 60, false);

    if (this.hawkesIntensity > 0.85 && Math.random() < 0.07) {
      this.pushHeadline(
        this.currentDay.date,
        "FLOOR FLASH: PROGRAM TRADING SELL CASCADE DETECTED ON NYSE",
        "Automated portfolio insurance desks are dumping index baskets into thin liquidity.",
        true,
      );
    }

    const stats = this.getPortfolioStats();
    if (stats.netWorth <= 4000) {
      this.finishGame("INTRADAY MARGIN CALL LIQUIDATION — INSOLVENT!");
      return { modal: this.buildEndModal(), crash: true };
    }

    if (this.sessionSecondsLeft <= 0) {
      return this.advanceDay(true);
    }

    return { avgMove };
  }

  advanceDay(fromLive = false) {
    if (this.gameOver) return null;

    const prevNetWorth = this.getPortfolioStats().netWorth;
    const closedDate = this.currentDay.date;

    const openPrices = {};
    for (const s of this.stocks) {
      openPrices[s.sym] = fromLive ? s.dayOpenPrice : s.price;
    }

    if (!fromLive) {
      this.simulateMarketStep(1.0, true);
    } else {
      for (const s of this.stocks) {
        s.prevPrice = s.dayOpenPrice;
        s.history.push(s.price);
        s.dayOpenPrice = s.price;
      }
      for (const m of this.macro) {
        m.prevPrice = m.dayOpenPrice;
        m.history.push(m.price);
        m.dayOpenPrice = m.price;
      }
    }

    const stockChanges = this.stocks.map((s) => {
      const startP = openPrices[s.sym];
      const pct = ((s.price - startP) / startP) * 100;
      return { sym: s.sym, startP, endP: s.price, pct };
    });
    const sorted = [...stockChanges].sort((a, b) => b.pct - a.pct);
    const topGainer = sorted[0];
    const biggestLoser = sorted[sorted.length - 1];

    const interestPaid = this.debt > 0 ? Math.round(this.debt * 0.0015) : 0;
    this.debt += interestPaid;

    let totalDividends = 0;
    for (const s of this.stocks) {
      if (s.longQty > 0 && s.div > 0) {
        totalDividends += Math.round(s.longQty * s.price * s.div);
      }
    }
    this.cash += totalDividends;

    let optionSettlement = 0;
    for (let i = this.options.length - 1; i >= 0; i--) {
      const opt = this.options[i];
      opt.daysLeft--;
      if (opt.daysLeft <= 0) {
        const s = this.stocks.find((x) => x.sym === opt.sym);
        const intrinsic =
          opt.type === "CALL"
            ? Math.max(0, s.price - opt.strike)
            : Math.max(0, opt.strike - s.price);
        const payout = Math.round(intrinsic * opt.qty);
        optionSettlement += payout;
        this.cash += payout;
        this.options.splice(i, 1);
      }
    }

    this.plantedRumor = null;
    this.pendingTipEffect = null;
    this.secHeat = Math.max(0, this.secHeat - 4);
    this.stress = Math.max(
      0,
      this.stress -
        (8 + Math.round(this.getLifestyleBonuses().stressRelief * 0.25)),
    );

    const newNetWorth = this.getPortfolioStats().netWorth;
    const dailyPlayerPnl = newNetWorth - prevNetWorth;
    this.lastDayPnL = dailyPlayerPnl;

    const closingReport = {
      closedDate,
      stockChanges,
      topGainer,
      biggestLoser,
      dailyPlayerPnl,
      interestPaid,
      totalDividends,
      optionSettlement,
    };

    if (this.dayIndex >= GAME_DATA.tradingDays.length - 1) {
      this.netWorthHistory.push({
        date: "FINAL",
        val: Math.round(newNetWorth),
      });
      this.finishGame("TRADING MONTH COMPLETE: OCTOBER 1987 SETTLEMENT");
      return { closingReport, modal: this.buildEndModal() };
    }

    this.dayIndex++;
    this.sessionSecondsLeft = 60;
    const day = this.currentDay;
    this.netWorthHistory.push({
      date: day.date.slice(0, 6),
      val: Math.round(newNetWorth),
    });

    let modal = null;
    const scheduled = GAME_DATA.scheduledHeadlines[day.date];
    if (scheduled) {
      this.pushHeadline(
        day.date,
        scheduled.title,
        scheduled.body,
        scheduled.crash,
      );
      if (scheduled.newspaper) {
        modal = {
          type: "NEWSPAPER",
          header: "THE WALL STREET CHRONICLE — SPECIAL EDITION",
          title: scheduled.title,
          body: scheduled.body,
        };
      }
    } else {
      this.pushHeadline(
        day.date,
        `NYSE OPENING BELL: ${day.date} — DJIA ${this.djia.toFixed(2)}`,
        `Ising Herd Sentiment: ${(this.isingMagnetization * 100).toFixed(0)}% | Hawkes Cascade: ${(this.hawkesIntensity * 100).toFixed(0)}%.`,
        this.getPanicPercent() >= 65,
      );
    }

    // Trigger Oct 20 Fed Liquidity Intervention & AI Rival Block Trades
    this.triggerHistoricalAndRivalMoves(day);

    const secRaid = this.secHeat >= 85;

    if (newNetWorth <= 4000) {
      this.finishGame("MARGIN CALL LIQUIDATION — INSOLVENT!");
      return { closingReport, modal: this.buildEndModal(), crash: true };
    }

    this.activeTip = null;
    const tipChance = Math.min(
      0.85,
      0.48 + this.getLifestyleBonuses().tipBonus,
    );
    if (day.phase !== "SETTLEMENT" && Math.random() < tipChance) {
      const pool = GAME_DATA.insiderTips;
      this.activeTip = {
        ...pool[Math.floor(Math.random() * pool.length)],
        used: false,
      };
    }

    return {
      closingReport,
      secRaid,
      modal,
      crash: day.phase === "BLACK_MONDAY" || this.getPanicPercent() >= 75,
      hasPhoneCall: Boolean(this.activeTip),
    };
  }

  acceptTip() {
    if (!this.activeTip) return;
    this.pendingTipEffect = {
      ...this.activeTip,
      remaining: this.activeTip.impact,
      spreadSeconds: Math.max(1, this.sessionSecondsLeft),
    };
    this.activeTip = null;
  }

  evaluateBadges() {
    const nw = Math.round(this.getPortfolioStats().netWorth);
    const earned = [];
    if (
      !this.endReason.includes("MARGIN CALL") &&
      !this.endReason.includes("SEC")
    ) {
      earned.push("SURVIVED BLACK MONDAY");
    }
    if (this.maxShortProfit >= 50000) {
      earned.push("SHORT SELLER OF THE CENTURY");
    }
    if (this.secHeat === 0 && !this.endReason.includes("SEC")) {
      earned.push("CLEAN HANDS (0% SEC)");
    }
    if (nw >= 250000) {
      earned.push("WALL STREET TITAN ($250K+)");
    }
    if (this.profileId === "HEDGE" && nw >= 500000) {
      earned.push("LEVERAGE SURVIVOR");
    }
    this.unlockedBadges = earned;
  }

  finishGame(reason) {
    this.gameOver = true;
    this.endReason = reason;
    this.evaluateBadges();
    this.saveHighScore();
  }

  saveHighScore() {
    try {
      const stats = this.getPortfolioStats();
      const board = JSON.parse(
        localStorage.getItem("bm87_hall_of_fame") || "[]",
      );
      board.push({
        date: new Date().toLocaleDateString(),
        mode: `${this.mode}/${this.profileId}`,
        netWorth: Math.round(stats.netWorth),
        bestTrade: this.bestTrade,
      });
      board.sort((a, b) => b.netWorth - a.netWorth);
      localStorage.setItem(
        "bm87_hall_of_fame",
        JSON.stringify(board.slice(0, 10)),
      );
    } catch (_) {}
  }

  getHighScores() {
    try {
      return JSON.parse(localStorage.getItem("bm87_hall_of_fame") || "[]");
    } catch (_) {
      return [];
    }
  }

  buildEndModal() {
    const stats = this.getPortfolioStats();
    const prof =
      GAME_DATA.startingProfiles[this.profileId] ||
      GAME_DATA.startingProfiles.JUNIOR;

    const startCash = prof.cash;
    const startDebt = prof.debt;
    const startEq = startCash - startDebt;

    const endCash = Math.round(this.cash);
    const endDebt = Math.round(this.debt);
    const endAssets = Math.round(
      stats.stockValue +
        stats.safeHavenValue +
        stats.optionsValue +
        stats.shortNetValue,
    );
    const nw = Math.round(stats.netWorth);
    const profit = nw - startEq;
    const roiNum = startEq > 0 ? (profit / startEq) * 100 : 0;
    const roiPct = roiNum.toFixed(1);

    // 1987 Historical DJIA Benchmark Comparison over the game's window
    // (Oct 1 close: 2,639.20 -> Oct 22 close: 1,950.43 = -26.1%)
    const histOctDropPct = -26.1;
    const simDjiaPct = (((this.djia - 2639.2) / 2639.2) * 100).toFixed(1);
    const alphaVsHist = (roiNum - histOctDropPct).toFixed(1);
    const beatMarket = Number(alphaVsHist) >= 0;

    let benchmarkVerdict = "OUTPERFORMED THE 1987 CRASH";
    if (Number(alphaVsHist) >= 80) {
      benchmarkVerdict = "LEGENDARY CONTRARIAN — CRUSHED WALL STREET";
    } else if (Number(alphaVsHist) < 0) {
      benchmarkVerdict = "UNDERPERFORMED — WORSE THAN REAL 1987 CRASH";
    }

    // Dynamic 1987 Wall Street Chronicle Headline
    let newspaperHeadline =
      "OCTOBER DUST SETTLES: TRADER SURVIVES THE 1987 CRASH";
    if (this.endReason.includes("SEC")) {
      newspaperHeadline = "FEDERAL AGENTS RAID DESK OVER INSIDER TRADING RING";
    } else if (this.endReason.includes("MARGIN CALL") || nw <= 4000) {
      newspaperHeadline = "ANOTHER YUPPIE WIPED OUT ON BROAD STREET";
    } else if (nw >= 300000) {
      newspaperHeadline =
        "MYSTERY TRADER SHORTED THE TOP — WALL STREET STUNNED";
    }

    const badgesHtml = this.unlockedBadges.length
      ? this.unlockedBadges
          .map(
            (b) =>
              `<span style="display:inline-block; background:#141414; color:#ffb703; border:1px solid #141414; padding:2px 7px; margin:2px 4px 2px 0; font-size:0.74rem; font-weight:bold;">&#9733; ${b}</span>`,
          )
          .join("")
      : `<span style="font-size:0.78rem; opacity:0.75;">No career badges unlocked this run.</span>`;

    const lifeNames = this.ownedLifestyle
      .map((id) => GAME_DATA.lifestyleItems.find((x) => x.id === id)?.name)
      .filter(Boolean);
    const lifeHtml = lifeNames.length
      ? lifeNames.join(", ")
      : "None (Pure Floor Grinder)";

    const allStandings = [
      {
        name: `YOU (${prof.name.toUpperCase()})`,
        netWorth: nw,
        isPlayer: true,
      },
      ...this.rivals.map((r) => ({
        name: r.name,
        netWorth: r.netWorth,
        isPlayer: false,
      })),
    ].sort((a, b) => b.netWorth - a.netWorth);

    const standingHtml = allStandings
      .map(
        (s, idx) =>
          `<div style="display:flex; justify-content:space-between; font-weight:${s.isPlayer ? "bold" : "normal"}; border-bottom:1px dashed rgba(20,20,20,0.25); padding:2px 0;">
            <span>#${idx + 1} ${s.name}</span>
            <span>$${s.netWorth.toLocaleString()}</span>
          </div>`,
      )
      .join("");

    const scores = this.getHighScores();
    const hofRows = scores
      .slice(0, 4)
      .map(
        (s, idx) =>
          `<div style="display:flex; justify-content:space-between; border-bottom:1px dashed rgba(20,20,20,0.25); padding:2px 0;">
            <span>#${idx + 1} [${s.mode}]</span>
            <strong>$${s.netWorth.toLocaleString()}</strong>
          </div>`,
      )
      .join("");

    return {
      type: "ENDGAME",
      header: "THE WALL STREET CHRONICLE — FINAL OCTOBER 1987 AUDIT EDITION",
      title: newspaperHeadline,
      body: `
        <div style="display:flex; align-items:center; gap:14px; background:rgba(20,20,20,0.08); border:1px solid #141414; padding:10px 14px; margin-bottom:12px;">
          <img src="${prof.avatar}" alt="${prof.name}" style="width:62px; height:62px; object-fit:cover; border:2px solid #141414;" />
          <div style="flex:1; font-family:var(--font-mono); font-size:0.86rem;">
            <div style="font-size:1rem; font-weight:bold; text-transform:uppercase;">TRADER PROFILE: ${prof.name}</div>
            <div><strong>CLOSING VERDICT:</strong> ${this.endReason}</div>
            <div style="margin-top:2px;"><strong>NET RESULT:</strong>
              <span style="font-weight:bold; color:${profit >= 0 ? "#0b5d46" : "#8b0000"};">
                ${profit >= 0 ? "+" : "-"}$${Math.abs(Math.round(profit)).toLocaleString()} (${profit >= 0 ? "+" : ""}${roiPct}%)
              </span>
            </div>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:1.15fr 1fr; gap:14px; margin-bottom:12px; font-family:var(--font-mono); font-size:0.82rem;">
          <div style="background:rgba(20,20,20,0.06); border:1px solid #141414; padding:10px;">
            <div style="font-weight:bold; border-bottom:2px solid #141414; padding-bottom:3px; margin-bottom:6px;">
              BEFORE vs. AFTER LEDGER (OCT 01 &rarr; FINAL)
            </div>
            <div style="display:flex; justify-content:space-between;">
              <span>Starting Cash / Debt:</span>
              <span>$${startCash.toLocaleString()} / -$${startDebt.toLocaleString()}</span>
            </div>
            <div style="display:flex; justify-content:space-between; border-bottom:1px solid #141414; padding-bottom:4px; margin-bottom:4px;">
              <span><strong>Starting Net Worth:</strong></span>
              <strong>$${startEq.toLocaleString()}</strong>
            </div>

            <div style="display:flex; justify-content:space-between;">
              <span>Ending Cash:</span>
              <span>$${endCash.toLocaleString()}</span>
            </div>
            <div style="display:flex; justify-content:space-between;">
              <span>Ending Positions Value:</span>
              <span>$${endAssets.toLocaleString()}</span>
            </div>
            <div style="display:flex; justify-content:space-between;">
              <span>Ending Bank Debt:</span>
              <span>-$${endDebt.toLocaleString()}</span>
            </div>
            <div style="display:flex; justify-content:space-between; border-top:1px solid #141414; padding-top:4px; margin-top:4px; font-size:0.9rem;">
              <span><strong>FINAL NET WORTH:</strong></span>
              <strong style="color:${profit >= 0 ? "#0b5d46" : "#8b0000"};">$${nw.toLocaleString()}</strong>
            </div>

            <div style="margin-top:8px; font-size:0.78rem;">
              <div><strong>Best Single Trade:</strong> ${this.bestTrade.sym} (+$${this.bestTrade.pnl.toLocaleString()})</div>
              <div><strong>Prestige &amp; Perks:</strong> ${this.prestige} pts &bull; ${lifeHtml}</div>
            </div>
            <div style="margin-top:6px;">
              <div style="font-weight:bold; font-size:0.76rem; margin-bottom:2px;">CAREER BADGES EARNED:</div>
              ${badgesHtml}
            </div>
          </div>

          <div style="display:flex; flex-direction:column; gap:10px;">
            <div style="background:rgba(20,20,20,0.06); border:1px solid #141414; padding:10px;">
              <div style="font-weight:bold; border-bottom:2px solid #141414; padding-bottom:3px; margin-bottom:6px;">
                1987 WALL STREET STANDINGS
              </div>
              ${standingHtml}
            </div>

            <div style="background:rgba(20,20,20,0.06); border:1px solid #141414; padding:10px;">
              <div style="font-weight:bold; border-bottom:2px solid #141414; padding-bottom:3px; margin-bottom:6px;">
                ALL-TIME HALL OF FAME
              </div>
              ${hofRows || "<div>No records yet.</div>"}
            </div>
          </div>
        </div>

        <div style="background:rgba(20,20,20,0.10); border:2px solid #141414; padding:8px 12px; margin-bottom:10px; font-family:var(--font-mono); font-size:0.8rem;">
          <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #141414; padding-bottom:4px; margin-bottom:5px;">
            <strong>1987 HISTORICAL BENCHMARK AUDIT</strong>
            <span style="background:#141414; color:${beatMarket ? "#ffb703" : "#ff6b6b"}; padding:1px 7px; font-weight:bold; font-size:0.74rem;">
              ${benchmarkVerdict}
            </span>
          </div>
          <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px;">
            <span>Your Oct Return: <strong style="color:${roiNum >= 0 ? "#0b5d46" : "#8b0000"};">${roiNum >= 0 ? "+" : ""}${roiPct}%</strong></span>
            <span>Real DJIA Oct 1–22, 1987: <strong style="color:#8b0000;">-26.1%</strong> (Black Mon: -22.6%)</span>
            <span>Sim DJIA: <strong>${Number(simDjiaPct) >= 0 ? "+" : ""}${simDjiaPct}%</strong></span>
            <span>Alpha vs. 1987: <strong style="color:${beatMarket ? "#0b5d46" : "#8b0000"};">${beatMarket ? "+" : ""}${alphaVsHist}%</strong></span>
          </div>
        </div>

        <canvas id="endgame-chart" width="540" height="85" style="width:100%; background:#0a0f17; border:2px solid #141414;"></canvas>
      `,
    };
  }

  saveSessionState() {
    try {
      const state = {
        mode: this.mode,
        profileId: this.profileId,
        dayIndex: this.dayIndex,
        sessionSecondsLeft: this.sessionSecondsLeft,
        cash: this.cash,
        debt: this.debt,
        djia: this.djia,
        secHeat: this.secHeat,
        stress: this.stress,
        prestige: this.prestige,
        isingMagnetization: this.isingMagnetization,
        hawkesIntensity: this.hawkesIntensity,
        lastDayPnL: this.lastDayPnL,
        gameOver: this.gameOver,
        endReason: this.endReason,
        ownedLifestyle: this.ownedLifestyle,
        unlockedBadges: this.unlockedBadges,
        maxShortProfit: this.maxShortProfit,
        activeTip: this.activeTip,
        pendingTipEffect: this.pendingTipEffect,
        plantedRumor: this.plantedRumor,
        bestTrade: this.bestTrade,
        netWorthHistory: this.netWorthHistory,
        wire: this.wire,
        options: this.options,
        autoOrders: this.autoOrders,
        rivals: this.rivals,
        stocks: this.stocks.map((s) => ({
          sym: s.sym,
          price: s.price,
          prevPrice: s.prevPrice,
          dayOpenPrice: s.dayOpenPrice,
          longQty: s.longQty,
          longAvg: s.longAvg,
          shortQty: s.shortQty,
          shortAvg: s.shortAvg,
          shortMargin: s.shortMargin,
          haltedSeconds: s.haltedSeconds,
          history: s.history,
        })),
        macro: this.macro.map((m) => ({
          sym: m.sym,
          price: m.price,
          prevPrice: m.prevPrice,
          dayOpenPrice: m.dayOpenPrice,
          longQty: m.longQty,
          longAvg: m.longAvg,
          history: m.history,
        })),
      };
      sessionStorage.setItem("bm1987_active_session", JSON.stringify(state));
    } catch (e) {}
  }

  loadSessionState() {
    try {
      const raw = sessionStorage.getItem("bm1987_active_session");
      if (!raw) return false;
      const st = JSON.parse(raw);
      if (!st || st.gameOver) return false;

      this.setProfile(st.profileId || "JUNIOR");
      this.setMode(st.mode || "TURN");
      this.reset();

      this.dayIndex = st.dayIndex;
      this.sessionSecondsLeft = st.sessionSecondsLeft;
      this.cash = st.cash;
      this.debt = st.debt;
      this.djia = st.djia;
      this.secHeat = st.secHeat;
      this.stress = st.stress;
      this.prestige = st.prestige;
      this.isingMagnetization = st.isingMagnetization;
      this.hawkesIntensity = st.hawkesIntensity;
      this.lastDayPnL = st.lastDayPnL || 0;
      this.ownedLifestyle = st.ownedLifestyle || [];
      this.unlockedBadges = st.unlockedBadges || [];
      this.bestTrade = st.bestTrade || { sym: "NONE", pnl: 0 };
      this.netWorthHistory = st.netWorthHistory || [];
      this.wire = st.wire || [];
      this.options = st.options || [];
      this.autoOrders = st.autoOrders || [];
      this.maxShortProfit = st.maxShortProfit || 0;
      this.activeTip = st.activeTip || null;
      this.pendingTipEffect = st.pendingTipEffect || null;
      this.plantedRumor = st.plantedRumor || null;
      if (st.rivals) this.rivals = st.rivals;

      for (const savedS of st.stocks || []) {
        const target = this.stocks.find((x) => x.sym === savedS.sym);
        if (target) Object.assign(target, savedS);
      }
      for (const savedM of st.macro || []) {
        const target = this.macro.find((x) => x.sym === savedM.sym);
        if (target) Object.assign(target, savedM);
      }
      return true;
    } catch (e) {
      return false;
    }
  }
}
