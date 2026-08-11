(() => {
  'use strict';

  const PAYOUT = 1.90;
  const STARTING_BALANCE = 100;
  const MIN_BET = 1;
  const FIB = [1, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987, 1597, 2584];
  const SEQ_1326 = [1, 3, 2, 6];
  const RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

  const STRATEGY_HINTS = {
    flat: 'Flat Bet: wager the same amount every round.',
    martingale: 'Martingale: double your stake after every loss, drop back to base after a win.',
    fibonacci: 'Fibonacci: step forward in the sequence after a loss, step back two places after a win.',
    '1326': '1-3-2-6: multiply your base stake by 1, 3, 2, then 6 across a winning streak. Any loss resets to 1.'
  };

  const state = {
    balance: STARTING_BALANCE,
    totalBets: 0,
    wins: 0,
    losses: 0,
    currentGame: 'coin',
    selectedChoice: { coin: null, dice: null, roulette: null },
    strategy: 'flat',
    baseUnit: 1,
    martingaleStreak: 0,
    fibIndex: 0,
    seqIndex: 0,
    lastResultLabel: '—',
    busy: false,
    history: []
  };

  // ---------- DOM refs ----------
  const $ = (id) => document.getElementById(id);
  const balanceValue = $('balanceValue');
  const statBalance = $('statBalance');
  const statCurrentBet = $('statCurrentBet');
  const statResult = $('statResult');
  const statTotalBets = $('statTotalBets');
  const statWins = $('statWins');
  const statLosses = $('statLosses');
  const statProfit = $('statProfit');
  const resetBtn = $('resetBtn');

  const gameTabs = $('gameTabs');
  const strategySelect = $('strategySelect');
  const recommendValue = $('recommendValue');
  const useRecommendedBtn = $('useRecommendedBtn');
  const betInput = $('betInput');
  const betMinus = $('betMinus');
  const betPlus = $('betPlus');
  const placeBetBtn = $('placeBetBtn');
  const strategyHint = $('strategyHint');
  const historyList = $('historyList');
  const outcomeBanner = $('outcomeBanner');

  const coinEl = $('coin');
  const dieEl = $('die');
  const wheelEl = $('wheel');
  const rouletteResultSlot = $('rouletteResultSlot');

  const money = (n) => `R${n.toFixed(2)}`;

  // ---------- Strategy engine ----------
  function currentMultiplier() {
    switch (state.strategy) {
      case 'martingale':
        return Math.pow(2, Math.min(state.martingaleStreak, 12));
      case 'fibonacci':
        return FIB[Math.min(state.fibIndex, FIB.length - 1)];
      case '1326':
        return SEQ_1326[state.seqIndex % SEQ_1326.length];
      case 'flat':
      default:
        return 1;
    }
  }

  function isStrategyAtBaseline() {
    switch (state.strategy) {
      case 'martingale': return state.martingaleStreak === 0;
      case 'fibonacci': return state.fibIndex === 0;
      case '1326': return state.seqIndex === 0;
      default: return true;
    }
  }

  function recommendedStake() {
    return Math.max(MIN_BET, roundMoney(state.baseUnit * currentMultiplier()));
  }

  function roundMoney(n) {
    return Math.round(n * 100) / 100;
  }

  function advanceStrategy(won) {
    switch (state.strategy) {
      case 'martingale':
        state.martingaleStreak = won ? 0 : state.martingaleStreak + 1;
        break;
      case 'fibonacci':
        state.fibIndex = won ? Math.max(0, state.fibIndex - 2) : Math.min(FIB.length - 1, state.fibIndex + 1);
        break;
      case '1326':
        if (won) {
          state.seqIndex = state.seqIndex + 1 >= SEQ_1326.length ? 0 : state.seqIndex + 1;
        } else {
          state.seqIndex = 0;
        }
        break;
      default:
        break;
    }
  }

  function resetStrategyProgress() {
    state.martingaleStreak = 0;
    state.fibIndex = 0;
    state.seqIndex = 0;
  }

  // ---------- Rendering ----------
  function renderDashboard() {
    const bal = money(state.balance);
    balanceValue.textContent = bal;
    statBalance.textContent = bal;
    statCurrentBet.textContent = money(clampBetDisplay());
    statResult.textContent = state.lastResultLabel;
    statTotalBets.textContent = state.totalBets;
    statWins.textContent = state.wins;
    statLosses.textContent = state.losses;
    const profit = roundMoney(state.balance - STARTING_BALANCE);
    statProfit.textContent = (profit >= 0 ? '+' : '') + money(Math.abs(profit)).replace('R', profit < 0 ? '-R' : 'R');
    statProfit.style.color = profit > 0 ? 'var(--green)' : profit < 0 ? 'var(--red)' : 'var(--text)';
  }

  function clampBetDisplay() {
    const v = parseFloat(betInput.value);
    return isNaN(v) ? 0 : v;
  }

  function renderRecommended() {
    recommendValue.textContent = money(recommendedStake());
    strategyHint.textContent = STRATEGY_HINTS[state.strategy] || '';
  }

  function renderHistory() {
    if (state.history.length === 0) {
      historyList.innerHTML = '<li class="history-empty">No bets placed yet.</li>';
      return;
    }
    historyList.innerHTML = state.history
      .slice(-12)
      .reverse()
      .map((h) => `
        <li class="history-item ${h.won ? 'win' : 'loss'}">
          <span class="h-game">${h.gameLabel} · ${h.choiceLabel} · ${h.strategyLabel}</span>
          <span class="h-amt">${h.won ? '+' : '-'}${money(h.won ? h.payout - h.bet : h.bet)}</span>
        </li>
      `)
      .join('');
  }

  function updatePlaceBetButton() {
    const choice = state.selectedChoice[state.currentGame];
    const bet = clampBetDisplay();
    const insufficientFunds = bet > state.balance;
    const invalidBet = isNaN(bet) || bet < MIN_BET;

    if (state.busy) {
      placeBetBtn.disabled = true;
      return;
    }
    if (!choice) {
      placeBetBtn.textContent = 'Select an option above to bet';
      placeBetBtn.disabled = true;
      return;
    }
    if (invalidBet) {
      placeBetBtn.textContent = `Minimum bet is ${money(MIN_BET)}`;
      placeBetBtn.disabled = true;
      return;
    }
    if (insufficientFunds) {
      placeBetBtn.textContent = 'Insufficient balance';
      placeBetBtn.disabled = true;
      return;
    }
    placeBetBtn.textContent = `Place Bet — ${money(bet)} on ${labelForChoice(state.currentGame, choice)}`;
    placeBetBtn.disabled = false;
  }

  function labelForChoice(game, choice) {
    const map = {
      coin: { heads: 'Heads', tails: 'Tails' },
      dice: { lower: 'Lower (1-3)', higher: 'Higher (4-6)' },
      roulette: { red: 'Red', black: 'Black' }
    };
    return map[game][choice] || choice;
  }

  function gameLabel(game) {
    return { coin: 'Coin Flip', dice: 'Dice', roulette: 'Red/Black' }[game];
  }

  // ---------- Tabs ----------
  gameTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (!btn || state.busy) return;
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    document.querySelectorAll('.game-view').forEach((v) => v.classList.remove('active'));
    btn.classList.add('active');
    state.currentGame = btn.dataset.game;
    $(`game-${state.currentGame}`).classList.add('active');
    outcomeBanner.className = 'outcome-banner';
    outcomeBanner.textContent = '';
    updatePlaceBetButton();
  });

  // ---------- Choice selection ----------
  function wireChoiceButtons(containerId, game) {
    $(containerId).addEventListener('click', (e) => {
      const btn = e.target.closest('.choice-btn');
      if (!btn || state.busy) return;
      const container = $(containerId);
      container.querySelectorAll('.choice-btn').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      state.selectedChoice[game] = btn.dataset.choice;
      updatePlaceBetButton();
    });
  }
  wireChoiceButtons('coinChoices', 'coin');
  wireChoiceButtons('diceChoices', 'dice');
  wireChoiceButtons('rouletteChoices', 'roulette');

  // ---------- Bet amount controls ----------
  function setBetValue(v) {
    v = Math.max(MIN_BET, Math.round(v));
    betInput.value = v;
    updatePlaceBetButton();
    renderDashboard();
  }

  betMinus.addEventListener('click', () => setBetValue(clampBetDisplay() - 1));
  betPlus.addEventListener('click', () => setBetValue(clampBetDisplay() + 1));
  betInput.addEventListener('input', () => {
    updatePlaceBetButton();
    renderDashboard();
  });
  betInput.addEventListener('blur', () => {
    if (isNaN(clampBetDisplay()) || clampBetDisplay() < MIN_BET) setBetValue(MIN_BET);
  });

  document.querySelectorAll('.quick-bet').forEach((b) => {
    b.addEventListener('click', () => {
      if (state.busy) return;
      const amt = b.dataset.amt;
      setBetValue(amt === 'max' ? Math.max(MIN_BET, Math.floor(state.balance)) : parseFloat(amt));
    });
  });

  useRecommendedBtn.addEventListener('click', () => {
    if (state.busy) return;
    setBetValue(recommendedStake());
  });

  strategySelect.addEventListener('change', () => {
    state.strategy = strategySelect.value;
    resetStrategyProgress();
    state.baseUnit = Math.max(MIN_BET, clampBetDisplay() || MIN_BET);
    renderRecommended();
  });

  // ---------- Reset demo ----------
  resetBtn.addEventListener('click', () => {
    if (state.busy) return;
    state.balance = STARTING_BALANCE;
    state.totalBets = 0;
    state.wins = 0;
    state.losses = 0;
    state.lastResultLabel = '—';
    state.history = [];
    state.baseUnit = MIN_BET;
    resetStrategyProgress();
    setBetValue(MIN_BET);
    outcomeBanner.className = 'outcome-banner';
    outcomeBanner.textContent = '';
    renderAll();
  });

  // ---------- Place bet ----------
  placeBetBtn.addEventListener('click', () => {
    if (state.busy) return;
    const game = state.currentGame;
    const choice = state.selectedChoice[game];
    const bet = clampBetDisplay();
    if (!choice || isNaN(bet) || bet < MIN_BET || bet > state.balance) return;

    if (isStrategyAtBaseline()) {
      state.baseUnit = bet;
    }

    state.busy = true;
    disableChoiceButtons(true);
    placeBetBtn.disabled = true;
    strategySelect.disabled = true;

    state.balance = roundMoney(state.balance - bet);
    renderDashboard();

    outcomeBanner.className = 'outcome-banner';
    outcomeBanner.textContent = '';

    if (game === 'coin') runCoinFlip(choice, bet);
    else if (game === 'dice') runDice(choice, bet);
    else runRoulette(choice, bet);
  });

  function disableChoiceButtons(disabled) {
    document.querySelectorAll('.choice-btn').forEach((b) => (b.disabled = disabled));
  }

  function finishRound({ won, bet, choiceLabel, resultLabel, strategyLabel }) {
    const payout = won ? roundMoney(bet * PAYOUT) : 0;
    if (won) state.balance = roundMoney(state.balance + payout);

    state.totalBets += 1;
    won ? (state.wins += 1) : (state.losses += 1);
    state.lastResultLabel = won ? `Win (${resultLabel})` : `Loss (${resultLabel})`;

    state.history.push({
      gameLabel: gameLabel(state.currentGame),
      choiceLabel,
      strategyLabel,
      won,
      bet,
      payout
    });

    advanceStrategy(won);

    outcomeBanner.classList.add('show', won ? 'win' : 'loss');
    outcomeBanner.textContent = won
      ? `🎉 You won! Result: ${resultLabel}. +${money(payout - bet)}`
      : `😔 You lost. Result: ${resultLabel}. -${money(bet)}`;

    state.busy = false;
    strategySelect.disabled = false;
    disableChoiceButtons(false);

    const nextStake = recommendedStake();
    setBetValue(Math.min(nextStake, Math.max(MIN_BET, state.balance)));
    renderAll();
  }

  // ---------- Coin Flip ----------
  function runCoinFlip(choice, bet) {
    const result = Math.random() < 0.5 ? 'heads' : 'tails';
    coinEl.classList.remove('flipping', 'to-tails', 'show-tails');
    void coinEl.offsetWidth; // reflow to restart animation
    coinEl.classList.add('flipping');
    if (result === 'tails') coinEl.classList.add('to-tails');

    setTimeout(() => {
      coinEl.classList.remove('flipping', 'to-tails');
      if (result === 'tails') coinEl.classList.add('show-tails');
      else coinEl.classList.remove('show-tails');

      finishRound({
        won: choice === result,
        bet,
        choiceLabel: labelForChoice('coin', choice),
        resultLabel: result === 'heads' ? 'Heads' : 'Tails',
        strategyLabel: strategySelect.options[strategySelect.selectedIndex].text
      });
    }, 1150);
  }

  // ---------- Dice ----------
  function runDice(choice, bet) {
    const roll = Math.floor(Math.random() * 6) + 1;
    const rollIsHigher = roll >= 4;
    dieEl.classList.remove('rolling');
    void dieEl.offsetWidth;
    dieEl.classList.add('rolling');

    setTimeout(() => {
      dieEl.setAttribute('data-value', String(roll));
    }, 400);

    setTimeout(() => {
      dieEl.classList.remove('rolling');
      finishRound({
        won: (choice === 'higher' && rollIsHigher) || (choice === 'lower' && !rollIsHigher),
        bet,
        choiceLabel: labelForChoice('dice', choice),
        resultLabel: `Rolled ${roll}`,
        strategyLabel: strategySelect.options[strategySelect.selectedIndex].text
      });
    }, 800);
  }

  // ---------- Roulette ----------
  function runRoulette(choice, bet) {
    const number = Math.floor(Math.random() * 37); // 0-36
    let color = 'black';
    if (number === 0) color = 'green';
    else if (RED_NUMBERS.has(number)) color = 'red';

    const spins = 4 + Math.floor(Math.random() * 3);
    const currentRotation = getCurrentRotation(wheelEl);
    const targetRotation = currentRotation + spins * 360 + Math.floor(Math.random() * 360);
    wheelEl.style.transform = `rotate(${targetRotation}deg)`;
    rouletteResultSlot.textContent = 'Spinning…';

    setTimeout(() => {
      const colorLabel = color === 'green' ? 'Green (0)' : `${color === 'red' ? 'Red' : 'Black'} (${number})`;
      rouletteResultSlot.textContent = colorLabel;
      finishRound({
        won: choice === color,
        bet,
        choiceLabel: labelForChoice('roulette', choice),
        resultLabel: colorLabel,
        strategyLabel: strategySelect.options[strategySelect.selectedIndex].text
      });
    }, 2450);
  }

  function getCurrentRotation(el) {
    const style = window.getComputedStyle(el);
    const matrix = style.transform;
    if (!matrix || matrix === 'none') return 0;
    const values = matrix.match(/matrix\(([^)]+)\)/);
    if (!values) return 0;
    const parts = values[1].split(',').map(parseFloat);
    const a = parts[0], b = parts[1];
    let angle = Math.round(Math.atan2(b, a) * (180 / Math.PI));
    return angle < 0 ? angle + 360 : angle;
  }

  // ---------- Init ----------
  function renderAll() {
    renderDashboard();
    renderRecommended();
    renderHistory();
    updatePlaceBetButton();
  }

  strategySelect.value = state.strategy;
  betInput.value = MIN_BET;
  renderAll();
})();
