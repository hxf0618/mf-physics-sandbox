// Tumbleworks renderer: draws the world on one canvas with plain 2D shapes.
// Materials are flat colours with a darker edge and a highlight stripe, so
// wood, steel and rubber read apart at a glance. Impact bursts and screen
// shake make force visible.

const FLAG_HEIGHT = 260; // the gold flag line: build above it to win.

function drawWorld(ctx, world, view) {
  ctx.save();
  if (world.shake > 0.4) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  drawSky(ctx);
  drawLedges(ctx, world);
  drawGround(ctx);
  drawFlag(ctx);
  drawCrane(ctx, world);
  drawChains(ctx, world);
  for (const b of world.bodies) drawBody(ctx, b);
  drawImpacts(ctx, world);
  if (view.ghost) drawGhost(ctx, view.ghost);
  ctx.restore();
}

function drawSky(ctx) {
  const g = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  g.addColorStop(0, '#1b2a44');
  g.addColorStop(0.62, '#274067');
  g.addColorStop(1, '#33507a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  // Distant hills and a few stars, purely decorative.
  ctx.fillStyle = '#1e2f4d';
  ctx.beginPath();
  ctx.moveTo(0, 640); ctx.quadraticCurveTo(300, 540, 640, 630);
  ctx.quadraticCurveTo(950, 700, WORLD_W, 610);
  ctx.lineTo(WORLD_W, WORLD_H); ctx.lineTo(0, WORLD_H); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (const [x, y, r] of [[120, 90, 2], [420, 60, 1.5], [760, 110, 2], [1080, 70, 1.5], [980, 150, 1.2]]) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // Moon.
  ctx.fillStyle = '#f4ead5';
  ctx.beginPath(); ctx.arc(1120, 120, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d9cba8';
  ctx.beginPath(); ctx.arc(1110, 112, 8, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(1132, 132, 5, 0, Math.PI * 2); ctx.fill();
}

function drawGround(ctx) {
  ctx.fillStyle = '#3d5a3a';
  ctx.fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);
  ctx.fillStyle = '#4a6b45';
  ctx.fillRect(0, GROUND_Y, WORLD_W, 8);
  ctx.fillStyle = '#2c4229';
  for (let x = 20; x < WORLD_W; x += 90) {
    ctx.fillRect(x, GROUND_Y + 22, 26, 5);
    ctx.fillRect(x + 40, GROUND_Y + 40, 18, 4);
  }
}

function drawLedges(ctx, world) {
  ctx.fillStyle = '#5b4a3a';
  for (const ledge of world.ledges || []) {
    ctx.fillRect(ledge.x, ledge.y, ledge.w, ledge.h);
    ctx.fillStyle = '#6e5c49';
    ctx.fillRect(ledge.x, ledge.y, ledge.w, 6);
    ctx.fillStyle = '#5b4a3a';
  }
}

function drawFlag(ctx) {
  const flagY = GROUND_Y - FLAG_HEIGHT;
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(90, flagY); ctx.lineTo(90, GROUND_Y); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.moveTo(90, flagY); ctx.lineTo(150, flagY + 16); ctx.lineTo(90, flagY + 32); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillText('GOAL', 96, flagY - 8);
}

function drawChains(ctx, world) {
  ctx.strokeStyle = '#8d99ae';
  ctx.lineWidth = 4;
  for (const wk of world.wreckers) {
    ctx.beginPath();
    ctx.moveTo(wk.anchorX, wk.anchorY);
    ctx.lineTo(wk.ball.x, wk.ball.y);
    ctx.stroke();
  }
}

function drawCrane(ctx, world) {
  // The rail the wrecking ball hangs from.
  ctx.fillStyle = '#8d99ae';
  ctx.fillRect(0, 0, WORLD_W, 10);
  ctx.fillStyle = '#6c7a92';
  for (let x = 40; x < WORLD_W; x += 120) ctx.fillRect(x, 0, 14, 10);
  for (const wk of world.wreckers) {
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(wk.anchorX - 16, 0, 32, 22);
  }
}

// ---- bodies ----------------------------------------------------------------

function drawBody(ctx, b) {
  if (b.kind === 'ball') drawBall(ctx, b);
  else if (b.kind === 'crate') drawRectBody(ctx, b, crateFace);
  else if (b.kind === 'plank') drawRectBody(ctx, b, plankFace);
  else if (b.kind === 'wreckball') drawWrecker(ctx, b);
}

function drawBall(ctx, b) {
  const g = ctx.createRadialGradient(b.x - 6, b.y - 8, 4, b.x, b.y, b.r);
  g.addColorStop(0, '#ff8fa3');
  g.addColorStop(0.55, b.color);
  g.addColorStop(1, '#a4133c');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.arc(b.x - 7, b.y - 9, 5, 0, Math.PI * 2); ctx.fill();
}

function drawRectBody(ctx, b, face) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  ctx.fillStyle = b.color;
  ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
  face(ctx, b);
  ctx.restore();
}

function crateFace(ctx, b) {
  // Steel crate: rivets and a cross brace.
  const hx = b.w / 2;
  const hy = b.h / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-hx, -hy); ctx.lineTo(hx, hy);
  ctx.moveTo(hx, -hy); ctx.lineTo(-hx, hy);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  for (const [x, y] of [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]]) {
    ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
  }
}

function plankFace(ctx, b) {
  // Wood plank: grain lines along its length.
  const hx = b.w / 2;
  ctx.strokeStyle = 'rgba(90,50,10,0.55)';
  ctx.lineWidth = 1.5;
  for (const t of [-0.2, 0.2]) {
    ctx.beginPath();
    ctx.moveTo(-hx, t * b.h);
    ctx.lineTo(hx, t * b.h);
    ctx.stroke();
  }
  // Two nail dots near the ends.
  ctx.fillStyle = 'rgba(60,30,5,0.7)';
  for (const x of [-hx + 8, hx - 8]) { ctx.beginPath(); ctx.arc(x, 0, 2.5, 0, Math.PI * 2); ctx.fill(); }
}

function drawWrecker(ctx, b) {
  const g = ctx.createRadialGradient(b.x - 10, b.y - 12, 6, b.x, b.y, b.r);
  g.addColorStop(0, '#6c7a92');
  g.addColorStop(0.6, '#2b2d42');
  g.addColorStop(1, '#14151f');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.arc(b.x - 11, b.y - 13, 8, 0, Math.PI * 2); ctx.fill();
}

// ---- effects ----------------------------------------------------------------

function drawImpacts(ctx, world) {
  for (const im of world.impacts) {
    const a = im.life / 14;
    ctx.strokeStyle = `rgba(255, 209, 102, ${a})`;
    ctx.lineWidth = 2.5;
    const r = 8 + (1 - a) * 22 * im.strength;
    ctx.beginPath(); ctx.arc(im.x, im.y, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = `rgba(255, 255, 255, ${a * 0.8})`;
    ctx.beginPath(); ctx.arc(im.x, im.y, 3, 0, Math.PI * 2); ctx.fill();
  }
}

function drawGhost(ctx, ghost) {
  // The translucent preview of the part about to be placed.
  ctx.save();
  ctx.globalAlpha = 0.45;
  ctx.strokeStyle = '#ffffff';
  ctx.fillStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  if (ghost.kind === 'ball') {
    ctx.beginPath(); ctx.arc(ghost.x, ghost.y, ghost.r, 0, Math.PI * 2); ctx.stroke();
  } else if (ghost.kind === 'crate') {
    const s = ghost.size / 2;
    ctx.strokeRect(ghost.x - s, ghost.y - s, ghost.size, ghost.size);
  } else if (ghost.kind === 'plank') {
    ctx.save();
    ctx.translate(ghost.x, ghost.y);
    ctx.rotate(ghost.angle);
    ctx.strokeRect(-ghost.len / 2, -9, ghost.len, 18);
    ctx.restore();
  }
  ctx.restore();
}
