# WitJay Demo — Simulated Betting Platform

A static, front-end-only demo of a betting platform UI. **No real money, payments, withdrawals, or user accounts** — everything is simulated client-side with `Math.random()`.

## Run it

No build step required. Either:

- Open `index.html` directly in a browser, or
- Serve the folder locally, e.g.:

  ```bash
  python3 -m http.server 8080
  ```

  then visit `http://localhost:8080`.

## Features

- Dark, mobile-friendly UI
- Starting demo balance: R100, minimum bet R1
- Three games, all paying **1.90x** on a win:
  - **Coin Flip** — Heads / Tails
  - **Dice** — Higher (4-6) / Lower (1-3) than 3.5
  - **Red / Black** — simplified roulette (European-style 0-36, single green zero)
- Betting strategy selector with a live "recommended next stake":
  - Flat Bet
  - Fibonacci
  - Martingale
  - 1-3-2-6
- Dashboard: balance, current bet, last result, total bets, wins, losses, profit/loss
- **Reset Demo** button restores the balance to R100 and clears all stats/history

## Files

- `index.html` — markup
- `styles.css` — dark theme styling, responsive layout
- `app.js` — game logic, strategy engine, state/dashboard updates
