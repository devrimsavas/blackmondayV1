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

- **The Crash of October 19, 1987:** Documents the largest single-day percentage collapse in Wall Street history, when the **Dow Jones Industrial Average (DJIA)** plunged **508.00 points (-22.61%)** from `2,246.74` to `1,738.74` on a record **604.3 million shares**, wiping out over **\$500 billion** in U.S. equity value.
- **Global 24-Hour Contagion:** Tracks the cascade across international exchanges: Hong Kong's Hang Seng lost **420.81 points (about 10%)** before New York opened, London lost **23% in two days**, Tokyo fell **14.9% on October 20**, and Hong Kong ended October down **about 45%**.
- **Terrible Tuesday (Oct 20, 1987) & Federal Reserve Rescue:** Covers clearinghouse gridlock and Fed Chairman **Alan Greenspan's** historic pre-market liquidity pledge that triggered a `+102.27` point rebound.
- **Regulatory Legacy:** Details the Brady Commission findings and the introduction of modern NYSE **market-wide circuit breakers**.
- **Interactive Archival Front Page:** Includes a high-resolution October 20, 1987 broadsheet front-page scan (`public/images/oct20_real_paper.jpg`) with full-screen lightbox zoom inspection.

---

## Econophysics & Quantitative Market Engine (`about.html`)

Every equity and macro instrument in **BLACK MONDAY!** evolves through a coupled stochastic engine (`javascripts/engine.js`), documented equation by equation in **`about.html`**. Each step uses $\Delta t = 1$ trading day per turn (Classic mode) or $\Delta t = 1/60$ per real-time second (Live mode). Each day's trend is calibrated so the simulated DJIA follows the real October 1987 closes: Black Monday comes out at about **-22.6%** and October 22 near **1,950**, in both modes.

### 1. Ising Model of Herd Alignment ($m_t$)

Trader order flow is modeled as a mean-field **Ising spin system**: traders imitate the crowd through a coupling $J$ and react to a daily macro field $h_t$. The engine tracks the crowd's average spin $m_t$, which relaxes toward the mean-field equilibrium:

$$m^{*}_t = \tanh\!\big(J \cdot m_t + h_t - \gamma \cdot \lambda_t\big), \qquad m_{t+\Delta t} = m^{*}_t + (m_t - m^{*}_t)\, e^{-k \Delta t}$$

- **$m_t \in [-1, +1]$**: Net herd magnetization, shown live as **`ISING HERD`** (`-100%` synchronized panic selling to `+100%` euphoria).
- **$J = 1.35$**: Above the mean-field critical point $J = 1$, the crowd has two stable states, so a strong negative field can flip it into self-reinforcing panic that does not reverse on its own.
- **$h_t$**: Daily macro field from the October 1987 calendar (trend and fear bias); **$\gamma \lambda_t$** ($\gamma = 0.45$) feeds Hawkes sell pressure back into sentiment; **$k = 3.5$** per trading day.

### 2. Hawkes Self-Exciting Cascade Process ($\lambda(t)$)

Crashes cluster in time because selling triggers more selling. Sell-event intensity follows a **Hawkes process** with an exponential kernel:

$$\lambda(t) = \lambda_0(t) + \sum_{t_k < t} \alpha_k \, e^{-\beta (t - t_k)}, \qquad \beta = 1.8 \text{ per trading day}$$

- **Self-excitation:** $\lambda$ raises the rate of price jumps, and every downward jump adds $\alpha = 0.3$ back into $\lambda$.
- **Branching ratio:** at most $n = 20 \times 0.15 \times 0.3 / 1.8 = 0.5$ (when every jump is downward), so cascades cluster but stay subcritical.
- **External excitation:** herd-panic bursts ($\alpha = 0.28$ while $m_t < -0.55$) and large player sell orders.
- **`HAWKES λ` indicator** shows the current intensity $\lambda(t)$ (capped at 1.6):
  - **$\lambda < 0.45$ (Calm):** Shocks decay quickly.
  - **$0.45 \le \lambda < 0.78$ (Clustering):** Volatility aftershocks persist.
  - **$\lambda > 0.85$ (Cascade):** Program-trading flash headlines and, in Live mode above $0.95$, specialist trading halts.

### 3. Portfolio Insurance & Nonlinear Feedback Loops

1987 **Portfolio Insurance** algorithms mechanically sold index futures as prices fell. The engine represents this as the Hawkes feedback loop: falling prices produce downward jumps, which raise $\lambda$, which drags every stock's drift down by $0.025 \, \lambda \beta_i$, triggers more jumps and pushes herd sentiment toward panic. Together with the Poisson jumps, this produces fat-tailed, asymmetric crash dynamics.

Prices themselves follow a **Merton-style jump-diffusion**: $\Delta S_i / S_i = \mu_i \Delta t + \sigma_{\text{day}} \beta_i \sqrt{\Delta t}\, Z_i + J_i$. The shocks $Z_i$ are 65% sector-driven, drawn through the Cholesky factor of a $7 \times 7$ sector correlation matrix so the sector correlations come out exactly as specified, and 35% stock-specific.

### 4. Microstructure Bid-Ask Spread & Specialist Halts

All executions clear against dynamic **BID** and **ASK** spreads that widen with systemic panic; large orders also move the price itself (market impact, capped at ±3.5% per order):

$$\text{Spread}_t = 0.2\% + 1.8\% \cdot \text{Panic}_t, \qquad \text{Panic}_t \in [0, 1]$$

- **Specialist liquidity freezes:** Above 80% panic, sell orders can find no bid or only a partial fill, and short sales can be rejected.
- **NYSE Specialist Trading Halts (Live mode):** When $\lambda > 0.95$ and a stock moves more than 4.5% in one tick, its trading can be suspended for 12 seconds.
- **Oct 19 Opening Gap:** Weekend sell orders hit the open, so every stock starts Black Monday 6–10% (times beta) below Friday's close.
- **Fed Liquidity Injection (Oct 20):** The Fed's pledge cuts Hawkes intensity, lifts herd sentiment (which narrows spreads), and gaps tech and defensive blue chips up 6–11% at the open.
- **Options:** 3-day contracts priced with **Black-Scholes**, using the stock's own volatility annualized ($\sigma_{\text{day}} \sqrt{252} \, \beta_i$): about 25% in calm early October, about 150% at index level on Black Monday (the 1987 VXO closed at 150.19).

### 5. Behavioral Trader Stress & Fat-Finger Risk

Personal **`STRESS`** rises with every trade (more for large orders, short sales, options and planted rumors), with each bank loan, with rival short squeezes, and in Live mode with each second spent above 75% panic. It eases by about 8 points at each closing bell. Above **85% Stress**, every order has a 25% chance of a **fat-finger error** that doubles or halves its size. 1987 Yuppie Lifestyle perks cut stress immediately, soften future stress gains and speed up the nightly recovery.

---

## Complete Gameplay & Trading Floor Suite

- **20 NYSE Blue-Chip Equities:** Trade across Airlines, Auto, Metals, Tech, Energy, Retail, Defense, and Finance (`AMER.AIR`, `IBM`, `EXXON`, `MERCK`, `GEN.ELEC`, etc.) with real-time sparkline charts and sector betas.
- **4 Safe-Haven Macro Instruments:** Rotate capital during equity panics into **Gold (`GOLD`)**, **30-Year U.S. Treasury Bonds (`TBOND`)**, **Deutsche Mark (`DEM`)**, and **Japanese Yen (`JPY`)**.
- **Short Selling & 3-Day Options:** Profit from downward cascades using short positions (50% margin locked) or leveraged **CALL / PUT** option contracts priced with Black-Scholes.
- **Oct 19 Opening Gap:** Weekend sell orders hit the open, so Black Monday starts far below Friday's close; cheap crash protection is only available on Friday, October 16.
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
| **Leveraged Hedge Fund** |  `$500,000`   |  `$450,000`   | `$50,000`  | High-leverage institutional desk; extreme margin-call sensitivity. |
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

---

## Running Locally & Deployment

The game is a static site with no build step or dependencies. Open `index.html` directly in a browser, or serve the folder locally:

```bash
npx serve .
```

Any static host (GitHub Pages, Render static site, Netlify) can deploy the repository as-is.

