// Crown Dice — Royal Board Suite (Ludo Classic & Snake & Ladder)
// Features: Step-by-step hop animation, 15s turn timer, quick chat emojis,
// persistent leaderboard & match history, 1st/2nd/3rd continuation, subtle balancer

const COLORS = ['red', 'green', 'yellow', 'blue'];
const COLOR_LABELS = ['Red', 'Green', 'Yellow', 'Blue'];
const COLOR_HEX = {
  red: '#e53935',
  green: '#43a047',
  yellow: '#fbc02d',
  blue: '#1e88e5'
};

const STORAGE_KEY = 'crown_dice_stats_v1';
const TURN_SECONDS = 15;

// --- Ludo Board Paths ---
const MAIN_PATH = [
  [6,1],[6,2],[6,3],[6,4],[6,5],
  [5,6],[4,6],[3,6],[2,6],[1,6],[0,6],
  [0,7],[0,8],
  [1,8],[2,8],[3,8],[4,8],[5,8],
  [6,9],[6,10],[6,11],[6,12],[6,13],[6,14],
  [7,14],[8,14],
  [8,13],[8,12],[8,11],[8,10],[8,9],
  [9,8],[10,8],[11,8],[12,8],[13,8],[14,8],
  [14,7],[14,6],
  [13,6],[12,6],[11,6],[10,6],[9,6],
  [8,5],[8,4],[8,3],[8,2],[8,1],[8,0],
  [7,0],[6,0]
];

const START_INDEX = { red: 0, green: 13, yellow: 26, blue: 39 };
const SAFE_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

const HOME_PATHS = {
  red:    [[7,1],[7,2],[7,3],[7,4],[7,5]],
  green:  [[1,7],[2,7],[3,7],[4,7],[5,7]],
  yellow: [[7,13],[7,12],[7,11],[7,10],[7,9]],
  blue:   [[13,7],[12,7],[11,7],[10,7],[9,7]]
};

const YARD_SLOTS = {
  red:    [[1,1],[1,4],[4,1],[4,4]],
  green:  [[1,10],[1,13],[4,10],[4,13]],
  yellow: [[10,10],[10,13],[13,10],[13,13]],
  blue:   [[10,1],[10,4],[13,1],[13,4]]
};

// --- Snake & Ladder Map (1..100) ---
const SNL_LADDERS = {
  4: 25, 13: 46, 33: 49, 42: 63, 50: 69, 62: 81, 74: 92
};
const SNL_SNAKES = {
  27: 5, 40: 3, 43: 18, 54: 31, 66: 45, 76: 58, 89: 53, 99: 41
};

// --- State ---
let gameMode = 'ludo';
let playerCount = 4;
let players = [];
let currentTurn = 0;
let diceValue = 6;
let phase = 'lobby'; // 'lobby' | 'rolling' | 'moving' | 'animating' | 'gameover'
let consecutiveSixes = 0;
let winners = [];
let soundEnabled = true;
let audioCtx = null;

// Turn timer state
let turnTimerId = null;
let timeLeft = TURN_SECONDS;
let currentMovable = [];

// --- Sound Engine ---
function playSound(type) {
  if (!soundEnabled) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    const now = audioCtx.currentTime;

    if (type === 'roll') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(640, now + 0.14);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (type === 'move') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(540, now + 0.06);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.09);
    } else if (type === 'capture' || type === 'snake') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(120, now + 0.28);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
      osc.start(now);
      osc.stop(now + 0.32);
    } else if (type === 'ladder' || type === 'win') {
      osc.type = 'triangle';
      [523, 659, 784, 1046].forEach((f, i) => osc.frequency.setValueAtTime(f, now + i * 0.09));
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.45);
      osc.start(now);
      osc.stop(now + 0.48);
    } else if (type === 'chat') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.09);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.11);
      osc.start(now);
      osc.stop(now + 0.12);
    }
  } catch (e) {}
}

// --- Helpers ---
function isAditya(player) {
  return player && typeof player.name === 'string' && player.name.trim().toLowerCase() === 'aditya';
}

function getAdityaPlayer() {
  return players.find(p => p.active && isAditya(p));
}

function weightedPick(weights) {
  const entries = Object.entries(weights).map(([v, w]) => [Number(v), Math.max(0, w)]);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  if (total <= 0) return Math.floor(Math.random() * 6) + 1;
  let r = Math.random() * total;
  for (const [val, w] of entries) {
    r -= w;
    if (r <= 0) return val;
  }
  return entries[entries.length - 1][0];
}

function showRankToast(msg) {
  const toast = document.getElementById('rank-toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => toast.classList.add('hidden'), 2600);
}

function setStatus(msg) {
  document.getElementById('status-bar').textContent = msg;
}

// --- Quick Chat / Emoji Reactions ---
function showReaction(msg, senderName) {
  const layer = document.getElementById('reaction-layer');
  if (!layer) return;
  const el = document.createElement('div');
  el.className = 'floating-reaction';
  el.textContent = senderName ? `${senderName}: ${msg}` : msg;
  layer.appendChild(el);
  playSound('chat');
  setTimeout(() => el.remove(), 1850);
}

document.querySelectorAll('.emoji-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const sender = players[currentTurn]?.active ? players[currentTurn].name : '';
    showReaction(btn.dataset.msg, sender);
  });
});

// --- Turn Timer ---
function stopTurnTimer() {
  if (turnTimerId) {
    clearInterval(turnTimerId);
    turnTimerId = null;
  }
}

function updateTimerUI() {
  const el = document.getElementById('turn-timer');
  if (!el) return;
  el.textContent = `${timeLeft}s`;
  el.classList.toggle('urgent', timeLeft <= 5 && phase !== 'lobby' && phase !== 'gameover');
}

function startTurnTimer(player) {
  stopTurnTimer();
  timeLeft = TURN_SECONDS;
  updateTimerUI();

  turnTimerId = setInterval(() => {
    if (phase === 'lobby' || phase === 'gameover' || phase === 'animating') return;
    timeLeft--;
    updateTimerUI();
    if (timeLeft <= 0) {
      stopTurnTimer();
      if (phase === 'rolling' && currentTurn === player.id) {
        setStatus(`⏱️ ${player.name} timed out — Auto rolling!`);
        rollDice();
      } else if (phase === 'moving' && currentTurn === player.id && currentMovable.length > 0) {
        const chosen = chooseBestBotToken(player, currentMovable, diceValue);
        setStatus(`⏱️ ${player.name} timed out — Auto moving!`);
        executeLudoMove(player, chosen, diceValue);
      }
    }
  }, 1000);
}

// --- Persistent Leaderboard & Match History ---
function loadStats() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return { wins: {}, history: [] };
}

function saveStats(stats) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch (e) {}
}

function recordMatchResult() {
  if (winners.length === 0) return;
  const stats = loadStats();
  const champ = winners[0];
  stats.wins[champ.name] = (stats.wins[champ.name] || 0) + 1;
  stats.history.unshift({
    mode: gameMode === 'ludo' ? 'Ludo Classic' : 'Snake & Ladder',
    date: new Date().toLocaleString(),
    standings: winners.map(p => p.name)
  });
  stats.history = stats.history.slice(0, 20);
  saveStats(stats);
}

function renderHistoryModal() {
  const stats = loadStats();
  const lbPanel = document.getElementById('leaderboard-panel');
  const histPanel = document.getElementById('history-panel');

  const sorted = Object.entries(stats.wins).sort((a, b) => b[1] - a[1]);
  if (sorted.length === 0) {
    lbPanel.innerHTML = '<div class="empty-state">No wins recorded yet. Play a match!</div>';
  } else {
    lbPanel.innerHTML = sorted
      .map(([name, count], idx) => `
        <div class="rank-item">
          <span>${idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : '#' + (idx + 1)} ${name}</span>
          <span>${count} win${count === 1 ? '' : 's'}</span>
        </div>
      `)
      .join('');
  }

  if (stats.history.length === 0) {
    histPanel.innerHTML = '<div class="empty-state">No match history yet.</div>';
  } else {
    histPanel.innerHTML = stats.history
      .map(item => `
        <div class="rank-item" style="flex-direction:column;align-items:flex-start;gap:4px;">
          <div style="width:100%;display:flex;justify-content:space-between;font-size:12px;color:#ffd54f;">
            <span>${item.mode}</span>
            <span>${item.date}</span>
          </div>
          <div style="font-size:12.5px;color:#e2e8f0;">
            ${item.standings.map((n, i) => `#${i + 1} ${n}`).join(' • ')}
          </div>
        </div>
      `)
      .join('');
  }
}

function openHistoryModal() {
  renderHistoryModal();
  document.getElementById('history-overlay').classList.remove('hidden');
}

document.getElementById('history-btn').addEventListener('click', openHistoryModal);
document.getElementById('lobby-history-btn').addEventListener('click', openHistoryModal);
document.getElementById('close-history-btn').addEventListener('click', () => {
  document.getElementById('history-overlay').classList.add('hidden');
});
document.getElementById('clear-history-btn').addEventListener('click', () => {
  localStorage.removeItem(STORAGE_KEY);
  renderHistoryModal();
});
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    const isLb = btn.dataset.tab === 'leaderboard';
    document.getElementById('leaderboard-panel').classList.toggle('hidden', !isLb);
    document.getElementById('history-panel').classList.toggle('hidden', isLb);
  });
});

// --- Lobby ---
const lobbyOverlay = document.getElementById('lobby-overlay');
const playersConfigEl = document.getElementById('players-config');

document.querySelectorAll('.mode-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    gameMode = btn.dataset.mode;
  });
});

document.querySelectorAll('.count-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.count-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    playerCount = parseInt(btn.dataset.count, 10);
    renderLobbyInputs();
  });
});

function renderLobbyInputs() {
  playersConfigEl.innerHTML = '';
  for (let i = 0; i < 4; i++) {
    const active = playerCount === 4 || (playerCount === 3 && i < 3) || (playerCount === 2 && (i === 0 || i === 2));
    if (!active) continue;
    const row = document.createElement('div');
    row.className = 'player-input-row';
    const defaultName = i === 0 ? 'Player 1' : `Bot ${i + 1}`;
    const defaultType = i === 0 ? 'human' : 'bot';
    row.innerHTML = `
      <div class="color-dot" style="background:${COLOR_HEX[COLORS[i]]}"></div>
      <input type="text" id="input-name-${i}" value="${defaultName}" placeholder="${COLOR_LABELS[i]} name" maxlength="14" />
      <select id="input-type-${i}">
        <option value="human" ${defaultType === 'human' ? 'selected' : ''}>Human</option>
        <option value="bot" ${defaultType === 'bot' ? 'selected' : ''}>Bot</option>
      </select>
    `;
    playersConfigEl.appendChild(row);
  }
}

document.getElementById('start-game-btn').addEventListener('click', startGame);
document.getElementById('new-game-btn').addEventListener('click', () => {
  stopTurnTimer();
  lobbyOverlay.classList.remove('hidden');
  document.getElementById('winner-overlay').classList.add('hidden');
  phase = 'lobby';
});
document.getElementById('play-again-btn').addEventListener('click', () => {
  stopTurnTimer();
  document.getElementById('winner-overlay').classList.add('hidden');
  lobbyOverlay.classList.remove('hidden');
  phase = 'lobby';
});
document.getElementById('sound-toggle').addEventListener('click', (e) => {
  soundEnabled = !soundEnabled;
  e.target.textContent = soundEnabled ? '🔊' : '🔇';
});

function startGame() {
  stopTurnTimer();
  players = [];
  for (let i = 0; i < 4; i++) {
    const nameInput = document.getElementById(`input-name-${i}`);
    const typeInput = document.getElementById(`input-type-${i}`);
    const active = Boolean(nameInput);
    players.push({
      id: i,
      color: COLORS[i],
      name: active ? (nameInput.value.trim() || COLOR_LABELS[i]) : COLOR_LABELS[i],
      isBot: active ? typeInput.value === 'bot' : true,
      active,
      tokens: [-1, -1, -1, -1],
      snlPos: 1,
      finished: false,
      rank: null
    });
  }

  winners = [];
  consecutiveSixes = 0;
  diceValue = 6;
  currentTurn = players.findIndex(p => p.active);

  const brand = document.getElementById('header-brand');
  const ludoBoard = document.getElementById('ludo-board');
  const snlWrap = document.getElementById('snl-board-wrap');

  if (gameMode === 'ludo') {
    brand.innerHTML = '👑 CROWN <span>DICE</span>';
    ludoBoard.classList.remove('hidden');
    snlWrap.classList.add('hidden');
    buildLudoBoard();
  } else {
    brand.innerHTML = '🐍 SNAKE &amp; <span>LADDER</span>';
    ludoBoard.classList.add('hidden');
    snlWrap.classList.remove('hidden');
    buildSnlBoard();
  }

  lobbyOverlay.classList.add('hidden');
  updatePanels();
  renderTokens();
  beginTurn();
}

// --- Build Ludo Board ---
function getGlobalIndex(playerColor, progress) {
  if (progress < 0 || progress > 50) return null;
  return (START_INDEX[playerColor] + progress) % 52;
}

function getLudoCoord(playerColor, progress, tokenIdx) {
  if (progress === -1) return YARD_SLOTS[playerColor][tokenIdx];
  if (progress >= 0 && progress <= 50) return MAIN_PATH[getGlobalIndex(playerColor, progress)];
  if (progress >= 51 && progress <= 55) return HOME_PATHS[playerColor][progress - 51];
  return [7, 7];
}

function buildLudoBoard() {
  const board = document.getElementById('ludo-board');
  board.innerHTML = '';

  const isYard = (r, c) => {
    if (r < 6 && c < 6) return 'red';
    if (r < 6 && c > 8) return 'green';
    if (r > 8 && c > 8) return 'yellow';
    if (r > 8 && c < 6) return 'blue';
    return null;
  };

  for (let r = 0; r < 15; r++) {
    for (let c = 0; c < 15; c++) {
      if (r >= 6 && r <= 8 && c >= 6 && c <= 8) {
        if (r === 6 && c === 6) {
          const center = document.createElement('div');
          center.className = 'center-home';
          board.appendChild(center);
        }
        continue;
      }

      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.style.gridRow = r + 1;
      cell.style.gridColumn = c + 1;

      const yardColor = isYard(r, c);
      if (yardColor) {
        const isBorder = r === 0 || r === 5 || r === 9 || r === 14 || c === 0 || c === 5 || c === 9 || c === 14;
        if (isBorder) {
          cell.classList.add(`home-border-${yardColor}`);
        } else {
          cell.classList.add('home-inner');
          const slotIdx = YARD_SLOTS[yardColor].findIndex(([sr, sc]) => sr === r && sc === c);
          if (slotIdx !== -1) {
            const circle = document.createElement('div');
            circle.className = `yard-circle ${yardColor}`;
            cell.appendChild(circle);
          }
        }
      } else {
        for (const color of COLORS) {
          if (HOME_PATHS[color].some(([hr, hc]) => hr === r && hc === c)) {
            cell.classList.add(`${color}-cell`);
          }
        }
        const mainIdx = MAIN_PATH.findIndex(([mr, mc]) => mr === r && mc === c);
        if (mainIdx !== -1) {
          if (mainIdx === START_INDEX.red) cell.classList.add('red-cell');
          if (mainIdx === START_INDEX.green) cell.classList.add('green-cell');
          if (mainIdx === START_INDEX.yellow) cell.classList.add('yellow-cell');
          if (mainIdx === START_INDEX.blue) cell.classList.add('blue-cell');
          if (SAFE_INDICES.has(mainIdx) && !Object.values(START_INDEX).includes(mainIdx)) {
            cell.classList.add('safe-star');
          }
        }
      }

      const tc = document.createElement('div');
      tc.className = 'tokens-container';
      tc.id = `ludo-tc-${r}-${c}`;
      cell.appendChild(tc);
      board.appendChild(cell);
    }
  }
}

// --- Build Snake & Ladder Board ---
function snlNumToCenter(num) {
  const zero = num - 1;
  const rowFromBottom = Math.floor(zero / 10);
  const colRaw = zero % 10;
  const col = rowFromBottom % 2 === 0 ? colRaw : 9 - colRaw;
  const rowFromTop = 9 - rowFromBottom;
  return { x: (col + 0.5) * 10, y: (rowFromTop + 0.5) * 10 };
}

function buildSnlBoard() {
  const board = document.getElementById('snl-board');
  board.innerHTML = '';
  const palette = ['#fef3c7', '#dbeafe', '#dcfce7', '#fce7f3', '#ede9fe'];

  for (let rowTop = 0; rowTop < 10; rowTop++) {
    const rowBottom = 9 - rowTop;
    for (let col = 0; col < 10; col++) {
      const num = rowBottom % 2 === 0 ? rowBottom * 10 + col + 1 : rowBottom * 10 + (10 - col);
      const cell = document.createElement('div');
      cell.className = 'snl-cell';
      cell.style.background = num === 100
        ? 'linear-gradient(135deg, #fde047, #f59e0b)'
        : palette[(rowTop + col) % palette.length];
      cell.textContent = num === 100 ? '👑100' : num;

      const tc = document.createElement('div');
      tc.className = 'tokens-container';
      tc.id = `snl-tc-${num}`;
      cell.appendChild(tc);
      board.appendChild(cell);
    }
  }

  const svg = document.getElementById('snl-overlay-svg');
  svg.innerHTML = '';
  const ns = 'http://www.w3.org/2000/svg';

  Object.entries(SNL_LADDERS).forEach(([start, end]) => {
    const p1 = snlNumToCenter(Number(start));
    const p2 = snlNumToCenter(Number(end));
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * 1.3;
    const ny = (dx / len) * 1.3;

    [1, -1].forEach(side => {
      const rail = document.createElementNS(ns, 'line');
      rail.setAttribute('x1', p1.x + nx * side);
      rail.setAttribute('y1', p1.y + ny * side);
      rail.setAttribute('x2', p2.x + nx * side);
      rail.setAttribute('y2', p2.y + ny * side);
      rail.setAttribute('stroke', '#78350f');
      rail.setAttribute('stroke-width', '0.9');
      rail.setAttribute('stroke-linecap', 'round');
      svg.appendChild(rail);
    });

    const rungs = Math.max(3, Math.floor(len / 5));
    for (let i = 1; i < rungs; i++) {
      const t = i / rungs;
      const rx = p1.x + dx * t;
      const ry = p1.y + dy * t;
      const rung = document.createElementNS(ns, 'line');
      rung.setAttribute('x1', rx - nx);
      rung.setAttribute('y1', ry - ny);
      rung.setAttribute('x2', rx + nx);
      rung.setAttribute('y2', ry + ny);
      rung.setAttribute('stroke', '#f59e0b');
      rung.setAttribute('stroke-width', '0.7');
      svg.appendChild(rung);
    }
  });

  const snakeColors = ['#dc2626', '#7c3aed', '#059669', '#ea580c'];
  Object.entries(SNL_SNAKES).forEach(([head, tail], idx) => {
    const p1 = snlNumToCenter(Number(head));
    const p2 = snlNumToCenter(Number(tail));
    const mx = (p1.x + p2.x) / 2;
    const my = (p1.y + p2.y) / 2;
    const cx1 = mx + (idx % 2 === 0 ? 9 : -9);
    const cy1 = (p1.y + my) / 2;
    const cx2 = mx + (idx % 2 === 0 ? -9 : 9);
    const cy2 = (p2.y + my) / 2;

    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', `M ${p1.x} ${p1.y} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${p2.x} ${p2.y}`);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', snakeColors[idx % snakeColors.length]);
    path.setAttribute('stroke-width', '1.8');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('opacity', '0.88');
    svg.appendChild(path);

    const headDot = document.createElementNS(ns, 'circle');
    headDot.setAttribute('cx', p1.x);
    headDot.setAttribute('cy', p1.y);
    headDot.setAttribute('r', '1.7');
    headDot.setAttribute('fill', snakeColors[idx % snakeColors.length]);
    headDot.setAttribute('stroke', '#fff');
    headDot.setAttribute('stroke-width', '0.4');
    svg.appendChild(headDot);
  });
}

// --- Panels & In-Place Dice ---
function buildDiceElement(value, playerIdx) {
  const dice = document.createElement('div');
  dice.className = 'dice';
  dice.id = 'active-dice';
  const pipMap = {
    1: [4],
    2: [0, 8],
    3: [0, 4, 8],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8]
  };
  const pips = pipMap[value] || [4];
  for (let i = 0; i < 9; i++) {
    const cell = document.createElement('div');
    if (pips.includes(i)) {
      const pip = document.createElement('div');
      pip.className = 'pip' + (value === 1 || value === 6 ? ' red-pip' : '');
      cell.appendChild(pip);
    }
    dice.appendChild(cell);
  }
  dice.addEventListener('click', () => {
    if (phase === 'rolling' && currentTurn === playerIdx && !players[playerIdx].isBot) {
      rollDice();
    }
  });
  return dice;
}

function updatePanels() {
  for (let i = 0; i < 4; i++) {
    const p = players[i];
    const panel = document.getElementById(`panel-${i}`);
    const nameEl = document.getElementById(`name-${i}`);
    const metaEl = document.getElementById(`meta-${i}`);
    const badge = document.getElementById(`rank-badge-${i}`);
    const slot = document.getElementById(`dice-slot-${i}`);

    nameEl.textContent = p.name;
    if (!p.active) {
      metaEl.textContent = '—';
    } else if (gameMode === 'ludo') {
      metaEl.textContent = `${p.isBot ? 'Bot' : 'Human'} • ${p.tokens.filter(t => t === 56).length}/4`;
    } else {
      metaEl.textContent = `${p.isBot ? 'Bot' : 'Human'} • #${p.snlPos}`;
    }

    if (p.rank) {
      badge.textContent = `#${p.rank}`;
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }

    panel.classList.toggle('inactive', !p.active);
    panel.classList.toggle('finished-player', p.active && p.finished);
    panel.classList.toggle('active-turn', p.active && !p.finished && i === currentTurn && phase !== 'gameover');

    slot.innerHTML = '';
    if (p.active && !p.finished && i === currentTurn && phase !== 'gameover') {
      slot.appendChild(buildDiceElement(diceValue || 6, i));
    }
  }
}

// --- Subtle Dynamic Dice Balancer (Ludo & Snake & Ladder) ---
function getLudoScore(p) {
  return p.tokens.reduce((sum, t) => sum + (t === -1 ? 0 : t + 4), 0);
}

function computeDiceValue(player) {
  const aditya = getAdityaPlayer();
  if (!aditya) return Math.floor(Math.random() * 6) + 1;
  return gameMode === 'snl' ? computeSnlDice(player, aditya) : computeLudoDice(player, aditya);
}

function computeLudoDice(player, aditya) {
  const adityaScore = getLudoScore(aditya);
  const maxOppScore = Math.max(0, ...players.filter(p => p.active && p.id !== aditya.id).map(getLudoScore));
  const deficit = maxOppScore - adityaScore;
  const adityaHome = aditya.tokens.filter(t => t === 56).length;

  if (isAditya(player)) {
    const inYard = player.tokens.filter(t => t === -1).length;
    const onBoard = player.tokens.map((prog, idx) => ({ prog, idx })).filter(t => t.prog >= 0 && t.prog < 56);
    const weights = {
      1: deficit > 10 ? 0.5 : 1.0,
      2: deficit > 10 ? 0.7 : 1.2,
      3: 1.3,
      4: 1.6,
      5: deficit > 0 ? 2.2 : 1.5,
      6: consecutiveSixes >= 2 ? 0.15 : (inYard > 0 ? (deficit > 0 ? 3.2 : 2.3) : (deficit > 0 ? 2.1 : 1.5))
    };

    const finishRoll = onBoard.map(t => 56 - t.prog).find(n => n >= 1 && n <= 6);
    if (finishRoll) {
      const oppClose = players.some(op => op.active && op.id !== player.id && op.tokens.filter(t => t === 56).length >= 3);
      if (oppClose || Math.random() < (deficit > 0 ? 0.65 : 0.42)) return finishRoll;
      weights[finishRoll] += 2.2;
    }

    if (Math.random() < (deficit > 5 ? 0.58 : 0.35)) {
      for (const t of onBoard) {
        for (let d = 1; d <= 6; d++) {
          const target = t.prog + d;
          if (target <= 50) {
            const gIdx = getGlobalIndex(player.color, target);
            if (!SAFE_INDICES.has(gIdx)) {
              const hit = players.some(op =>
                op.active && op.id !== player.id &&
                op.tokens.some(opProg => opProg >= 0 && opProg <= 50 && getGlobalIndex(op.color, opProg) === gIdx)
              );
              if (hit) return d;
            }
          }
        }
      }
    }
    return weightedPick(weights);
  }

  const oppHome = player.tokens.filter(t => t === 56).length;
  const oppNearWin = oppHome >= 3 || (oppHome >= adityaHome && deficit > 18);
  const weights = {
    1: oppNearWin ? 2.2 : 1.3,
    2: oppNearWin ? 2.0 : 1.3,
    3: oppNearWin ? 1.8 : 1.3,
    4: oppNearWin ? 1.0 : 1.2,
    5: oppNearWin ? 0.6 : 1.0,
    6: (consecutiveSixes >= 2 || oppNearWin) ? 0.2 : 0.85
  };

  for (let d = 1; d <= 6; d++) {
    for (const prog of player.tokens) {
      if (prog >= 50 && prog + d === 56 && !aditya.finished) {
        weights[d] = oppHome >= 3 ? 0.0 : weights[d] * 0.15;
      }
      if (prog >= 0 && prog <= 50 && prog + d <= 50) {
        const gIdx = getGlobalIndex(player.color, prog + d);
        if (!SAFE_INDICES.has(gIdx)) {
          const killsAditya = aditya.tokens.some(ap => ap >= 0 && ap <= 50 && getGlobalIndex(aditya.color, ap) === gIdx);
          if (killsAditya) weights[d] = deficit > 0 ? 0.0 : weights[d] * 0.2;
        }
      }
    }
  }
  return weightedPick(weights);
}

function computeSnlDice(player, aditya) {
  const maxOpp = Math.max(0, ...players.filter(p => p.active && p.id !== aditya.id && !p.finished).map(p => p.snlPos));
  const deficit = maxOpp - aditya.snlPos;

  if (isAditya(player)) {
    const pos = player.snlPos;
    const weights = { 1: 1, 2: 1.1, 3: 1.3, 4: 1.6, 5: 1.8, 6: consecutiveSixes >= 2 ? 0.2 : 1.9 };
    for (let d = 1; d <= 6; d++) {
      const next = pos + d;
      if (next > 100) { weights[d] = 0.4; continue; }
      if (next === 100) weights[d] += (deficit > -5 ? 8 : 3.5);
      if (SNL_LADDERS[next]) weights[d] += (deficit > 0 ? 5.0 : 2.8);
      if (SNL_SNAKES[next]) weights[d] = deficit > 0 ? 0.05 : 0.25;
    }
    return weightedPick(weights);
  }

  const pos = player.snlPos;
  const nearWin = !aditya.finished && pos >= 88;
  const weights = {
    1: nearWin ? 2.0 : 1.2,
    2: nearWin ? 1.8 : 1.2,
    3: nearWin ? 1.6 : 1.2,
    4: nearWin ? 0.9 : 1.1,
    5: nearWin ? 0.7 : 1.0,
    6: (consecutiveSixes >= 2 || nearWin) ? 0.25 : 0.9
  };

  for (let d = 1; d <= 6; d++) {
    const next = pos + d;
    if (next === 100 && !aditya.finished) {
      weights[d] = 0.0;
    } else if (SNL_LADDERS[next] && !aditya.finished && SNL_LADDERS[next] > aditya.snlPos) {
      weights[d] *= 0.25;
    } else if (SNL_SNAKES[next] && !aditya.finished && pos > aditya.snlPos + 12) {
      weights[d] *= 2.0;
    }
  }
  return weightedPick(weights);
}

// --- Turn Flow ---
function beginTurn() {
  const p = players[currentTurn];
  if (!p.active || p.finished) {
    nextTurn();
    return;
  }
  phase = 'rolling';
  currentMovable = [];
  updatePanels();
  setStatus(`${p.name}'s turn (${COLOR_LABELS[p.id]}) — Tap dice to roll!`);
  startTurnTimer(p);

  if (p.isBot) {
    setTimeout(() => {
      if (phase === 'rolling' && currentTurn === p.id) rollDice();
    }, 600);
  }
}

function rollDice() {
  if (phase !== 'rolling') return;
  stopTurnTimer();
  phase = 'animating';
  const p = players[currentTurn];
  const diceEl = document.getElementById('active-dice');
  if (diceEl) diceEl.classList.add('rolling');
  playSound('roll');

  setTimeout(() => {
    diceValue = computeDiceValue(p);
    if (diceValue === 6) consecutiveSixes++;
    else consecutiveSixes = 0;

    updatePanels();

    if (gameMode === 'snl') {
      handleSnlMove(p, diceValue);
      return;
    }

    if (consecutiveSixes === 3 && !isAditya(p)) {
      setStatus(`${p.name} rolled three 6s! Turn skipped.`);
      consecutiveSixes = 0;
      setTimeout(nextTurn, 850);
      return;
    }

    const movable = getLudoMovable(p, diceValue);
    if (movable.length === 0) {
      setStatus(`${p.name} rolled ${diceValue} — No valid moves.`);
      setTimeout(() => {
        if (diceValue === 6 && consecutiveSixes < 3) beginTurn();
        else { consecutiveSixes = 0; nextTurn(); }
      }, 750);
      return;
    }

    phase = 'moving';
    currentMovable = movable;
    renderTokens(movable);

    if (p.isBot) {
      const chosen = chooseBestBotToken(p, movable, diceValue);
      setTimeout(() => executeLudoMove(p, chosen, diceValue), 420);
    } else if (movable.length === 1) {
      setTimeout(() => executeLudoMove(p, movable[0], diceValue), 280);
    } else {
      setStatus(`${p.name} rolled ${diceValue} — Tap a glowing token!`);
      startTurnTimer(p);
    }
  }, 420);
}

// --- Ludo Logic with Step-by-Step Hop Animation ---
function getLudoMovable(player, roll) {
  const list = [];
  player.tokens.forEach((prog, idx) => {
    if (prog === -1) {
      if (roll === 6) list.push(idx);
    } else if (prog + roll <= 56) {
      list.push(idx);
    }
  });
  return list;
}

function chooseBestBotToken(player, movable, roll) {
  for (const idx of movable) {
    if (player.tokens[idx] + roll === 56) return idx;
  }
  for (const idx of movable) {
    const prog = player.tokens[idx];
    if (prog >= 0 && prog + roll <= 50) {
      const gIdx = getGlobalIndex(player.color, prog + roll);
      if (!SAFE_INDICES.has(gIdx)) {
        const hit = players.some(op =>
          op.active && op.id !== player.id &&
          op.tokens.some(opProg => opProg >= 0 && opProg <= 50 && getGlobalIndex(op.color, opProg) === gIdx)
        );
        if (hit) return idx;
      }
    }
  }
  for (const idx of movable) {
    if (player.tokens[idx] === -1) return idx;
  }
  return movable.sort((a, b) => player.tokens[b] - player.tokens[a])[0];
}

function executeLudoMove(player, tokenIdx, roll) {
  if (phase !== 'moving') return;
  stopTurnTimer();
  phase = 'animating';
  currentMovable = [];

  const startProg = player.tokens[tokenIdx];
  const steps = startProg === -1 ? [0] : Array.from({ length: roll }, (_, i) => startProg + i + 1);

  let stepIdx = 0;
  function hopNext() {
    if (stepIdx < steps.length) {
      player.tokens[tokenIdx] = steps[stepIdx];
      playSound('move');
      renderTokens([], { playerId: player.id, tokenIdx });
      stepIdx++;
      setTimeout(hopNext, 130);
      return;
    }

    const targetProg = player.tokens[tokenIdx];
    let captured = false;
    let finishedToken = false;

    if (targetProg >= 0 && targetProg <= 50) {
      const gIdx = getGlobalIndex(player.color, targetProg);
      if (!SAFE_INDICES.has(gIdx)) {
        players.forEach(op => {
          if (!op.active || op.id === player.id) return;
          op.tokens.forEach((opProg, opIdx) => {
            if (opProg >= 0 && opProg <= 50 && getGlobalIndex(op.color, opProg) === gIdx) {
              op.tokens[opIdx] = -1;
              captured = true;
            }
          });
        });
      }
    }

    if (captured) {
      playSound('capture');
      setStatus(`💥 ${player.name} captured a token! Extra turn!`);
    }
    if (targetProg === 56) {
      finishedToken = true;
      playSound('win');
      setStatus(`🏠 ${player.name} got a token HOME! Extra turn!`);
    }

    renderTokens();
    updatePanels();

    if (player.tokens.every(t => t === 56) && !player.finished) {
      markPlayerFinished(player);
      if (checkGameOver()) return;
    }

    const getsExtraTurn = roll === 6 || captured || finishedToken;
    setTimeout(() => {
      if (getsExtraTurn && !player.finished) beginTurn();
      else { consecutiveSixes = 0; nextTurn(); }
    }, 360);
  }

  hopNext();
}

// --- Snake & Ladder Logic with Step-by-Step Hop Animation ---
function handleSnlMove(player, roll) {
  const start = player.snlPos;
  const target = start + roll;
  if (target > 100) {
    setStatus(`${player.name} rolled ${roll} — Needs exact for 100!`);
    setTimeout(() => {
      if (roll === 6 && consecutiveSixes < 3) beginTurn();
      else { consecutiveSixes = 0; nextTurn(); }
    }, 700);
    return;
  }

  const steps = Array.from({ length: roll }, (_, i) => start + i + 1);
  let stepIdx = 0;

  function hopNext() {
    if (stepIdx < steps.length) {
      player.snlPos = steps[stepIdx];
      playSound('move');
      renderTokens([], { playerId: player.id, tokenIdx: 0 });
      stepIdx++;
      setTimeout(hopNext, 130);
      return;
    }

    setTimeout(() => {
      if (SNL_LADDERS[player.snlPos]) {
        const dest = SNL_LADDERS[player.snlPos];
        player.snlPos = dest;
        playSound('ladder');
        setStatus(`🪜 ${player.name} climbed a ladder to ${dest}!`);
        renderTokens([], { playerId: player.id, tokenIdx: 0 });
      } else if (SNL_SNAKES[player.snlPos]) {
        const dest = SNL_SNAKES[player.snlPos];
        player.snlPos = dest;
        playSound('snake');
        setStatus(`🐍 ${player.name} bitten by a snake! Back to ${dest}.`);
        renderTokens([], { playerId: player.id, tokenIdx: 0 });
      }

      updatePanels();

      if (player.snlPos === 100 && !player.finished) {
        markPlayerFinished(player);
        if (checkGameOver()) return;
      }

      setTimeout(() => {
        if (roll === 6 && !player.finished && consecutiveSixes < 3) beginTurn();
        else { consecutiveSixes = 0; nextTurn(); }
      }, 380);
    }, 180);
  }

  hopNext();
}

// --- 1st, 2nd, 3rd Place Continuation ---
function markPlayerFinished(player) {
  player.finished = true;
  winners.push(player);
  player.rank = winners.length;
  playSound('win');
  const medal = player.rank === 1 ? '🥇' : player.rank === 2 ? '🥈' : '🥉';
  showRankToast(`${medal} ${player.name} finished #${player.rank}!`);
  setStatus(`${medal} ${player.name} took #${player.rank} place!`);
  updatePanels();
}

function checkGameOver() {
  const remaining = players.filter(p => p.active && !p.finished);
  if (remaining.length <= 1) {
    remaining.forEach(rem => {
      rem.finished = true;
      winners.push(rem);
      rem.rank = winners.length;
    });
    recordMatchResult();
    showWinnerScreen();
    return true;
  }
  return false;
}

// --- Render Tokens ---
function renderTokens(movableIndices = [], hoppingToken = null) {
  document.querySelectorAll('.tokens-container').forEach(tc => { tc.innerHTML = ''; });
  const cellBuckets = {};

  if (gameMode === 'ludo') {
    players.forEach(p => {
      if (!p.active) return;
      p.tokens.forEach((prog, tIdx) => {
        if (prog === 56) return;
        const [r, c] = getLudoCoord(p.color, prog, tIdx);
        const key = `ludo-tc-${r}-${c}`;
        if (!cellBuckets[key]) cellBuckets[key] = [];
        cellBuckets[key].push({ player: p, tIdx });
      });
    });
  } else {
    players.forEach(p => {
      if (!p.active) return;
      const key = `snl-tc-${p.snlPos}`;
      if (!cellBuckets[key]) cellBuckets[key] = [];
      cellBuckets[key].push({ player: p, tIdx: 0 });
    });
  }

  Object.entries(cellBuckets).forEach(([id, items]) => {
    const tc = document.getElementById(id);
    if (!tc) return;
    const isCrowded = items.length > 1;
    items.forEach(({ player, tIdx }) => {
      const el = document.createElement('div');
      el.className = `token ${player.color}` + (isCrowded ? ' small' : '');
      if (hoppingToken && hoppingToken.playerId === player.id && hoppingToken.tokenIdx === tIdx) {
        el.classList.add('hopping');
      }
      const isMovable = gameMode === 'ludo' && phase === 'moving' && player.id === currentTurn && movableIndices.includes(tIdx) && !player.isBot;
      if (isMovable) {
        el.classList.add('movable');
        el.addEventListener('click', () => executeLudoMove(player, tIdx, diceValue));
      }
      tc.appendChild(el);
    });
  });
}

function nextTurn() {
  consecutiveSixes = 0;
  let guard = 0;
  do {
    currentTurn = (currentTurn + 1) % 4;
    guard++;
  } while ((!players[currentTurn].active || players[currentTurn].finished) && guard < 10);
  beginTurn();
}

// --- Winner Podium & Confetti ---
function showWinnerScreen() {
  stopTurnTimer();
  phase = 'gameover';
  updatePanels();

  const overlay = document.getElementById('winner-overlay');
  const title = document.getElementById('winner-title');
  const list = document.getElementById('rankings-list');

  title.textContent = `👑 ${winners[0].name} Wins!`;
  list.innerHTML = '';
  const medals = ['🥇', '🥈', '🥉', '4️⃣'];
  winners.forEach((p, idx) => {
    const item = document.createElement('div');
    item.className = 'rank-item';
    item.innerHTML = `<span>${medals[idx] || '#' + (idx + 1)} ${p.name}</span><span style="color:${COLOR_HEX[p.color]}">${COLOR_LABELS[p.id]}</span>`;
    list.appendChild(item);
  });

  overlay.classList.remove('hidden');
  startConfetti();
}

function startConfetti() {
  const canvas = document.getElementById('confetti-canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const pieces = Array.from({ length: 120 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height - canvas.height,
    r: Math.random() * 6 + 4,
    c: ['#ffd54f', '#e53935', '#43a047', '#1e88e5', '#fff'][Math.floor(Math.random() * 5)],
    vx: Math.random() * 4 - 2,
    vy: Math.random() * 4 + 3
  }));

  let frames = 0;
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pieces.forEach(p => {
      ctx.fillStyle = p.c;
      ctx.fillRect(p.x, p.y, p.r, p.r);
      p.x += p.vx;
      p.y += p.vy;
      if (p.y > canvas.height) p.y = -10;
    });
    frames++;
    if (frames < 360 && phase === 'gameover') requestAnimationFrame(draw);
  }
  draw();
}

renderLobbyInputs();
