// Tumbleworks toolbar: binds the HTML buttons and keyboard shortcuts to the
// game state. The toolbar never touches physics itself; it only changes the
// selected tool and calls the game's actions.

const TOOLS = ['ball', 'crate', 'plank', 'wrecker', 'delete'];
const TOOL_KEYS = { b: 'ball', x: 'crate', p: 'plank', w: 'wrecker', d: 'delete' };

function setupToolbar(game) {
  const buttons = Array.from(document.querySelectorAll('.tool'));
  function selectTool(tool) {
    game.tool = tool;
    for (const btn of buttons) btn.classList.toggle('active', btn.dataset.tool === tool);
  }
  for (const btn of buttons) {
    btn.addEventListener('click', () => { ensureAudio(); selectTool(btn.dataset.tool); });
  }
  document.getElementById('btn-test').addEventListener('click', () => { ensureAudio(); game.smashTest(); });
  document.getElementById('btn-pause').addEventListener('click', () => game.togglePause());
  document.getElementById('btn-gravity').addEventListener('click', () => game.toggleGravity());
  document.getElementById('btn-clear').addEventListener('click', () => game.clearAll());

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    const key = e.key.toLowerCase();
    if (TOOL_KEYS[key]) { selectTool(TOOL_KEYS[key]); return; }
    if (key === ' ') { e.preventDefault(); game.togglePause(); }
    else if (key === 'g') game.toggleGravity();
    else if (key === 'c') game.clearAll();
    else if (key === 't') game.smashTest();
  });
  return { selectTool };
}

function updateToolbarState(game) {
  const pauseBtn = document.getElementById('btn-pause');
  pauseBtn.innerHTML = game.paused ? '&#9654; Resume' : '&#10074;&#10074; Pause';
  const gravBtn = document.getElementById('btn-gravity');
  gravBtn.innerHTML = game.world.gravityOn ? '&#8595; Gravity: on' : '&#8595; Gravity: off';
}

function updateHud(game) {
  document.getElementById('hud-height').textContent = towerHeight(game.world).toFixed(1) + ' m';
  document.getElementById('hud-parts').textContent = String(game.world.bodies.length);
  const h = towerHeight(game.world);
  const goal = document.getElementById('hud-goal');
  const status = document.getElementById('hud-status');
  if (h * 50 >= FLAG_HEIGHT) {
    goal.textContent = 'Flag reached!';
    status.textContent = 'Goal met';
  } else {
    goal.textContent = 'Reach the gold flag';
    status.textContent = game.paused ? 'Paused' : 'Building';
  }
}
