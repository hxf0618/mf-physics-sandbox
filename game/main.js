// Tumbleworks main: the game loop, mouse input, demo scenes for screenshots
// and the smash test. The game runs at a fixed 60 Hz step so the simulation
// behaves the same on any machine.

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const game = {
  world: createWorld(),
  tool: 'ball',
  paused: false,
  mouse: { x: 0, y: 0, down: false, startX: 0, startY: 0, dragging: null },
  ghost: null,
  bestHeight: 0,
  celebrated: false,
};

game.world.ledges = [
  { x: 60, y: 560, w: 380, h: 24 },
  { x: 840, y: 560, w: 380, h: 24 },
];

const BALL_COLORS = ['#ef476f', '#f77f00', '#06d6a0', '#ffd166', '#118ab2'];
let ballColorIdx = 0;

// ---- actions the toolbar calls ---------------------------------------------

game.togglePause = function () {
  game.paused = !game.paused;
  updateToolbarState(game);
  updateHud(game);
};

game.toggleGravity = function () {
  game.world.gravityOn = !game.world.gravityOn;
  updateToolbarState(game);
};

game.clearAll = function () {
  game.world = createWorld();
  game.world.ledges = [
    { x: 60, y: 560, w: 380, h: 24 },
    { x: 840, y: 560, w: 380, h: 24 },
  ];
  game.bestHeight = 0;
  game.celebrated = false;
  updateHud(game);
};

// The smash test: hang a wrecking ball from the crane and swing it into the
// build, then let the player rebuild and try again.
game.smashTest = function () {
  let wrecker = game.world.wreckers[0];
  if (!wrecker) {
    wrecker = spawnWrecker(game.world, 640, 10);
  }
  const ball = wrecker.ball;
  // Pull the ball up and to the left to full chain extension, then let go:
  // a pendulum swing into the build.
  ball.x = 280; ball.y = 439;
  ball.vx = 0; ball.vy = 0;
  playCrash();
  updateHud(game);
};

// ---- spawning ----------------------------------------------------------------

function spawnAt(tool, x, y) {
  if (tool === 'ball') {
    spawnBall(game.world, x, y, 20, BALL_COLORS[ballColorIdx++ % BALL_COLORS.length]);
  } else if (tool === 'crate') {
    spawnCrate(game.world, x, y, 56);
  } else if (tool === 'wrecker') {
    spawnWrecker(game.world, Math.max(60, Math.min(1220, x)), 10);
  }
  playPop();
  updateHud(game);
}

// ---- mouse input ---------------------------------------------------------------

function canvasPos(e) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left) * (WORLD_W / rect.width),
    y: (e.clientY - rect.top) * (WORLD_H / rect.height),
  };
}

canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  const pos = canvasPos(e);
  game.mouse.down = true;
  game.mouse.startX = pos.x;
  game.mouse.startY = pos.y;
  game.mouse.x = pos.x;
  game.mouse.y = pos.y;
  if (game.tool === 'delete') {
    const hit = bodyAt(game.world, pos.x, pos.y);
    if (hit) { removeBody(game.world, hit); playPop(); updateHud(game); }
    return;
  }
  if (game.tool === 'plank') return; // plank is placed on drag release.
  const hit = bodyAt(game.world, pos.x, pos.y);
  if (hit && game.tool !== 'wrecker') {
    game.mouse.dragging = hit; // grab a part and throw it.
  } else {
    spawnAt(game.tool, pos.x, pos.y);
  }
});

canvas.addEventListener('pointermove', (e) => {
  const pos = canvasPos(e);
  game.mouse.x = pos.x;
  game.mouse.y = pos.y;
  if (game.mouse.dragging) {
    const b = game.mouse.dragging;
    // Throw the part: its velocity follows the pointer.
    b.vx = (pos.x - b.x) * 0.35;
    b.vy = (pos.y - b.y) * 0.35;
    b.x = pos.x;
    b.y = pos.y;
  }
  updateGhost();
});

canvas.addEventListener('pointerup', (e) => {
  const pos = canvasPos(e);
  if (game.tool === 'plank' && game.mouse.down) {
    const dx = pos.x - game.mouse.startX;
    const dy = pos.y - game.mouse.startY;
    const len = Math.max(70, Math.min(320, Math.hypot(dx, dy)));
    const angle = Math.atan2(dy, dx);
    spawnPlank(game.world, game.mouse.startX, game.mouse.startY, len, angle);
    playPop();
    updateHud(game);
  }
  game.mouse.down = false;
  game.mouse.dragging = null;
  game.ghost = null;
});

canvas.addEventListener('pointerleave', () => {
  game.mouse.down = false;
  game.mouse.dragging = null;
  game.ghost = null;
});

function updateGhost() {
  const m = game.mouse;
  if (m.down && game.tool === 'plank') {
    const dx = m.x - m.startX;
    const dy = m.y - m.startY;
    game.ghost = {
      kind: 'plank',
      x: m.startX, y: m.startY,
      len: Math.max(70, Math.min(320, Math.hypot(dx, dy))),
      angle: Math.atan2(dy, dx),
    };
  } else if (!m.down) {
    if (game.tool === 'ball') game.ghost = { kind: 'ball', x: m.x, y: m.y, r: 20 };
    else if (game.tool === 'crate') game.ghost = { kind: 'crate', x: m.x, y: m.y, size: 56 };
    else game.ghost = null;
  }
}

// ---- demo scenes (?demo=tower|collapse|bridge|smash) ---------------------------

function buildDemo(name) {
  const w = game.world;
  if (name === 'tower') {
    // A tidy tower of crates standing under the flag: five rows of crates
    // stacked square on the ground, balls scattered nearby, and a wrecking
    // ball parked on the crane. (A bare crate tower: planks on top couple
    // the two columns and rock the stack, so the demo tower is crates only.)
    for (let row = 0; row < 5; row++) {
      const y = GROUND_Y - 28 - row * 56;
      spawnCrate(w, 560, y, 56);
      spawnCrate(w, 620, y, 56);
    }
    spawnBall(w, 300, 660, 20, '#06d6a0');
    spawnBall(w, 360, 690, 20, '#f77f00');
    spawnBall(w, 900, 680, 20, '#118ab2');
    spawnWrecker(w, 950, 10);
  } else if (name === 'collapse') {
    // The same tower, already hit: crates tumbling, the wrecking ball
    // swinging through the wreckage.
    for (let row = 0; row < 5; row++) {
      const y = GROUND_Y - 28 - row * 56;
      const left = spawnCrate(w, 554 + row * 10, y, 56);
      const right = spawnCrate(w, 626 - row * 6, y, 56);
      if (row >= 3) { left.angle = 0.3; right.angle = -0.25; }
    }
    spawnBall(w, 420, 600, 20, '#ef476f');
    spawnBall(w, 760, 640, 20, '#ffd166');
    const wrecker = spawnWrecker(w, 640, 10);
    const ball = wrecker.ball;
    ball.x = 300; ball.y = 400; ball.vx = -6; ball.vy = -3;
  } else if (name === 'bridge') {
    // A plank bridge across the gap between the two ledges, balls rolling
    // over it, crates stacked on the ground by each ledge.
    spawnPlank(w, 640, 552, 420, 0);
    spawnPlank(w, 640, 534, 380, 0.02);
    spawnCrate(w, 200, 712, 56);
    spawnCrate(w, 200, 656, 56);
    spawnCrate(w, 1060, 712, 56);
    spawnCrate(w, 1060, 656, 56);
    spawnBall(w, 300, 520, 20, '#06d6a0');
    spawnBall(w, 640, 480, 20, '#ef476f');
    spawnBall(w, 980, 520, 20, '#ffd166');
  } else if (name === 'smash') {
    // The tower with the wrecking ball already swinging in: the smash test
    // caught mid-swing.
    for (let row = 0; row < 5; row++) {
      const y = GROUND_Y - 28 - row * 56;
      spawnCrate(w, 560, y, 56);
      spawnCrate(w, 620, y, 56);
    }
    spawnBall(w, 300, 660, 20, '#06d6a0');
    spawnBall(w, 900, 680, 20, '#118ab2');
    const wrecker = spawnWrecker(w, 640, 10);
    const ball = wrecker.ball;
    ball.x = 280; ball.y = 439; ball.vx = 0; ball.vy = 0;
  }
  updateHud(game);
}

// ---- game loop -----------------------------------------------------------------

let last = performance.now();
let acc = 0;

function frame(now) {
  const dt = Math.min(50, now - last);
  last = now;
  if (!game.paused) {
    acc += dt;
    while (acc >= 1000 / 60) {
      stepWorld(game.world, 1);
      acc -= 1000 / 60;
    }
    // Sound for the hardest recent impacts.
    for (const im of game.world.impacts) {
      if (im.strength > 0.45) playThud(im.strength);
    }
    const h = towerHeight(game.world);
    if (h > game.bestHeight) game.bestHeight = h;
    if (h * 50 >= FLAG_HEIGHT && !game.celebrated) {
      game.celebrated = true;
      playFanfare();
    }
  }
  ctx.clearRect(0, 0, WORLD_W, WORLD_H);
  drawWorld(ctx, game.world, game);
  updateHud(game);
  requestAnimationFrame(frame);
}

setupToolbar(game);
const params = new URLSearchParams(window.location.search);
const demo = params.get('demo');
if (demo) buildDemo(demo);
updateToolbarState(game);
updateHud(game);
requestAnimationFrame(frame);
