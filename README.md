# BLACK MONDAY! (2026 Econophysics Remake)

> _"Like the stock market your computer has just crashed! Now you can feel the full effects of losing it all!!!!!"_

An authentic 16-bit Wall Street trading simulator inspired by the 1987 classic by **Starsoft & Scott Adams**, rebuilt from the ground up by **Devrim Savas Yilmaz**. This 2026 remake replaces static scripted price tables with a coupled **statistical physics & quantitative market microstructure engine**—combining **Ising herd psychology**, **Hawkes self-exciting crash cascades**, **derivatives**, **liquidity freezes**, **historical archival documentation**, and **live/turn-based trading floor modes**.

---

## Table of Contents

1. [Historical Background & Archival Documentation (`history.html`)](#historical-background--archival-documentation-historyhtml)
2. [Econophysics & Quantitative Market Engine (`about.html`)](#econophysics--quantitative-market-engine-abouthtml)
   - [1. Ising Model of Herd Alignment](#1-ising-model-of-herd-alignment-m_t)
   - [2. Hawkes Self-Exciting Cascade Process](#2-hawkes-self-exciting-cascade-process-lambdat)
   - [3. Portfolio Insurance & Nonlinear Feedback Loops](#3-portfolio-insurance--nonlinear-feedback-loops)
   - [4. Microstructure Bid-Ask Spread & Specialist Halts](#4-microstructure-bid-ask-spread--specialist-halts)
   - [5. Behavioral Trader Stress & Fat-Finger Risk](#5-behavioral-trader-stress--fat-finger-risk)
3. [Complete Gameplay & Trading Floor Suite](#complete-gameplay--trading-floor-suite)
4. [Starting Desk Profiles & Modes](#starting-desk-profiles--modes)
5. [Controls & Keyboard Shortcuts](#controls--keyboard-shortcuts)
6. [Session Persistence, Pause & Broadsheet Audits](#session-persistence-pause--broadsheet-audits)
7. [Project Architecture](#project-architecture)
8. [Running Locally & Deployment](#running-locally--deployment)

---

## Historical Background & Archival Documentation (`history.html`)

Dedicated historical archive module accessible directly from both the title screen and the live terminal bar:

- **The Crash of October 19, 1987:** Documents the largest single-day percentage collapse in Wall Street history, when the **Dow Jones Industrial Average (DJIA)** plunged **508.00 points (-22.61%)** from `2,246.74` to `1,738.74` on a record **604.3 million shares**, wiping out over **$500 billion** in U.S. equity value.
- **Global 24-Hour Contagion:** Tracks the cascade across international exchanges—**Hong Kong (-45.5% over the week)**, **Tokyo (-14.9%)**, and **London (-26.4%)**—before New York opened.
- **Terrible Tuesday (Oct 20, 1987) & Federal Reserve Rescue:** Covers clearinghouse gridlock and Fed Chairman **Alan Greenspan's** historic pre-market liquidity pledge that triggered a `+102.27` point rebound.
- **Regulatory Legacy:** Details the Brady Commission findings and the introduction of modern NYSE **market-wide circuit breakers**.
- **Interactive Archival Front Page:** Includes a high-resolution October 20, 1987 broadsheet front-page scan (`public/images/oct20_real_paper.jpg`) with full-screen lightbox zoom inspection.

---

## Econophysics & Quantitative Market Engine (`about.html`)

Every equity and macro instrument in **BLACK MONDAY!** evolves dynamically through a coupled stochastic econophysics engine (`javascripts/engine.js`) documented in full mathematical detail inside **`about.html`**:

### 1. Ising Model of Herd Alignment ($m_t$)

Trader order flow across the NYSE floor is modeled as a mean-field **Ising spin system**, where individual traders align with crowd sentiment through social coupling strength $J$ and external macro news fields $h_t$:

$$m_{t+1} = \tanh\!\Big(\beta \big(J \cdot m_t + h_t\big)\Big) + \varepsilon_t$$

- **$m_t \in [-1, +1]$**: Net herd magnetization displayed live in the telemetry bar as **`ISING HERD`** (`-100%` synchronized panic liquidation to `+100%` speculative euphoria).
- **$\beta = 1 / T_{\text{market}}$**: Inverse market temperature. When $\beta J > 1$, the market crosses a **critical phase transition** into self-reinforcing herding.

### 2. Hawkes Self-Exciting Cascade Process ($\lambda(t)$)

Financial crashes cluster in time because large sell-offs trigger stop-loss cascades, margin calls, and secondary panic. Order arrival intensity follows a **Hawkes self-exciting point process**:

$$\lambda(t) = \mu + \sum_{t_i < t} \alpha \, e^{-\gamma (t - t_i)}$$

- **Branching Ratio ($\eta = \alpha / \gamma$)**: Monitored in real time via the **`HAWKES η`** indicator:
  - **$\eta < 0.50$ (Subcritical):** Exogenous shocks decay rapidly.
  - **$0.50 \le \eta < 0.85$ (Elevated Clustering):** Volatility aftershocks persist across ticks.
  - **$\eta \to 1.00$ (Criticality):** Endogenous crash cascades sustain themselves without new external headlines.

### 3. Portfolio Insurance & Nonlinear Feedback Loops

Modeled directly on 1987 institutional **Portfolio Insurance** algorithms (which mechanically sold index futures as spot prices fell), downward drawdowns past critical thresholds inject reflexive selling pressure into equity returns—generating realistic fat-tailed kurtosis and asymmetric crash dynamics.

### 4. Microstructure Bid-Ask Spread & Specialist Halts

All executions clear against dynamic **BID** and **ASK** spreads governed by systemic panic and order size $Q$:

$$\text{Spread}_t = \text{Spread}_0 \cdot \left(1 + \kappa_1 \cdot \text{Panic}_t + \kappa_2 \cdot \frac{Q}{\text{Liquidity}}\right)$$

- **NYSE Specialist Trading Halts (Oct 19):** Blue-chip issues can temporarily enter **`HALT`** status when order imbalances overwhelm specialist capital, freezing execution until liquidity rebalances.
- **Fed Liquidity Injection (Oct 20):** Central bank intervention compresses spreads and restores market depth.

### 5. Behavioral Trader Stress & Fat-Finger Risk

Personal **`STRESS`** rises with leverage, drawdown velocity, and live clock pressure. Above **85% Stress**, order tickets become vulnerable to **fat-finger execution errors** (unintended order sizing). Players relieve stress through disciplined deleveraging or 1987 Yuppie Lifestyle perks.

---

## Complete Gameplay & Trading Floor Suite

- **20 NYSE Blue-Chip Equities:** Trade across Airlines, Auto, Metals, Tech, Energy, Retail, Defense, and Finance (`AMER.AIR`, `IBM`, `EXXON`, `MERCK`, `GEN.ELEC`, etc.) with real-time sparkline charts and sector betas.
- **4 Safe-Haven Macro Instruments:** Rotate capital during equity panics into **Gold (`GOLD`)**, **30-Year U.S. Treasury Bonds (`TBOND`)**, **Swiss Franc (`CHF`)**, and **Japanese Yen (`JPY`)**.
- **Short Selling & 3-Day Options:** Profit from downward cascades using short positions or leveraged **CALL / PUT** option contracts.
- **Automated Risk Orders:** Deploy standing **Stop-Loss (-6%)** and **Limit-Buy (-5%)** triggers.
- **Banking Credit Lines & Margin Calls:** Borrow or repay in `$25,000` tranches against dynamic collateral limits; falling below maintenance equity triggers forced liquidation.
- **Insider Whispers & SEC Subpoena Raids:** Answer private-line phone tips or plant bullish/bearish press rumors (`$8,000`)—at the risk of triggering an **SEC subpoena raid** (Hire Lawyer, Plead the Fifth, or Shred Records).
- **Rival Wall Street Desks & Lifestyle Perks:** Compete against AI funds (_Drexel Vulture Desk_, _Fidelity Pension Fund_, _Quantum Arb Partners_) and unlock 1987 status perks for prestige and stress relief.
- **Procedural Web Audio Synthesizer (`audio.js`):** Zero-dependency Web Audio API engine generating NYSE opening/closing bells, teletype news bursts, private phone rings, panic crowd ambience, and crash alarms.

---

## Starting Desk Profiles & Modes

### Desk Profiles

| Profile                 | Starting Cash | Starting Debt | Net Worth  | Strategic Role                                                     |
| :---------------------- | :-----------: | :-----------: | :--------: | :----------------------------------------------------------------- |
| **Junior Floor Trader** |   `$60,000`   |   `$10,000`   | `$50,000`  | Classic 1987 floor start with balanced risk and credit.            |
| **Hedge Fund Titan**    |  `$500,000`   |  `$450,000`   | `$50,000`  | High-leverage institutional desk; extreme margin-call sensitivity. |
| **Bearish Contrarian**  |  `$110,000`   |     `$0`      | `$110,000` | Debt-free crisis hunter built to short overextended peaks.         |

### Gameplay Modes

- **Classic Turn-Based (1987):** Advance day-by-day through the October 1987 crisis calendar at your own pace.
- **Live Trading Floor (60s/Day):** Real-time intraday ticks (`09:30` to `16:00` compressed into 60 seconds) with live order execution and countdown pressure.

---

## Controls & Keyboard Shortcuts

|  Key / Button   | Action                                                                                        |
| :-------------: | :-------------------------------------------------------------------------------------------- |
|       `B`       | Execute **Buy Long** on selected equity                                                       |
|       `S`       | Execute **Sell Long** on selected equity                                                      |
|       `H`       | Execute **Short Sell** on selected equity                                                     |
|       `C`       | Execute **Cover Short** on selected equity                                                    |
|    `1` – `4`    | Switch terminal tabs (`Stocks & Options`, `Gold/Bonds/FX`, `Bank & Rumors`, `Dow Jones Wire`) |
| `P` / `⏸ PAUSE` | Freeze live market clock and suspend trading floor session                                    |
|   `↺ RESTART`   | Open confirmation modal to abort current run and return to desk selection                     |
|     `SPACE`     | End trading day / Advance closing bell settlement report                                      |

---

## Session Persistence, Pause & Broadsheet Audits

- **Seamless Navigation (`sessionStorage`):** Inspecting **`HOW TO PLAY`**, **`ABOUT`**, or **`1987 HISTORY`** mid-game preserves your exact date, cash, debt, positions, and telemetry—returning you straight to the active floor with automatic Web Audio unlock.
- **Two-Stage Closing Bell Transition:** Every day closes with a **16:00 NYSE Daily Settlement Ledger** followed by an atmospheric Manhattan skyline transition into the next trading session.
- **Final October 1987 Audit Newspaper:** Completing the October 1987 cycle (or suffering bankruptcy/indictment) prints a full-screen _Wall Street Chronicle — Final Audit Edition_ featuring your trader portrait, Before vs. After balance sheet, earned career badges, Wall Street standings, Hall of Fame record, and October net-worth trajectory chart.

---

## Project Architecture

```text
├── index.html              # Main 16-bit CRT trading terminal, controls & start screen
├── history.html            # Historical facts, Oct 1987 chronology & archival front page
├── about.html              # Econophysics mathematical documentation & model specs
├── howtoplay.html          # Interactive trading floor manual & strategy guide
├── css/
│   ├── style.css           # CRT terminal, ticker tape, modals & broadsheet newspaper styles
│   ├── about.css           # Documentation layout & typography styles
│   └── history.css         # Historical archive KPI strip, timeline & lightbox styles
├── javascripts/
│   ├── data.js             # 1987 equities, macro assets, profiles, headlines & events
│   ├── engine.js           # Ising/Hawkes engine, options, banking, session state & audit builder
│   ├── audio.js            # Procedural Web Audio API synthesizer & auto-unlock handler
│   └── app.js              # DOM rendering, live loop, pause/restart modals & shortcuts
└── public/images/          # Retro floor art, trader portraits, newsprint & Oct 20 archive scan
```
