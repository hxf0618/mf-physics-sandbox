// Tumbleworks physics: a small rigid-body engine written for this game.
// Every body is a circle or an oriented box with a position, an angle, a
// velocity and an angular velocity. Collisions use SAT for boxes, closest
// point for circles, and sequential impulses with friction, so crates stack
// flat, planks bridge gaps and balls roll instead of sliding. No engine is
// used; everything below is original code.

const WORLD_W = 1280;
const WORLD_H = 800;
const GROUND_Y = 740;
const GRAVITY = 0.5; // px per step squared (fixed 60 Hz steps)
const SLOP = 0.5; // tiny allowed overlap so resting contacts stay quiet

function makeBody(kind, opts) {
  const b = Object.assign({
    kind, x: 0, y: 0, angle: 0, vx: 0, vy: 0, av: 0,
    w: 0, h: 0, r: 0, mass: 1, rest: 0.2, mu: 0.5,
    color: '#888888', id: 0, dead: false,
  }, opts || {});
  b.invMass = b.mass > 0 ? 1 / b.mass : 0;
  if (b.kind === 'ball' || b.kind === 'wreckball') {
    b.inertia = 0.5 * b.mass * b.r * b.r;
  } else {
    b.inertia = (b.mass * (b.w * b.w + b.h * b.h)) / 12;
  }
  b.invInertia = b.inertia > 0 ? 1 / b.inertia : 0;
  b.cx = function () { return this.x; };
  b.cy = function () { return this.y; };
  return b;
}

function spawnBall(world, x, y, r, color) {
  const body = makeBody('ball', {
    x, y, r: r || 20, mass: 1, rest: 0.45, mu: 0.25,
    color: color || '#ef476f',
  });
  addBody(world, body);
  return body;
}

function spawnCrate(world, x, y, size, color) {
  const s = size || 56;
  const body = makeBody('crate', {
    x, y, w: s, h: s, mass: 2, rest: 0.12, mu: 0.55,
    color: color || '#4d96ff',
  });
  addBody(world, body);
  return body;
}

function spawnPlank(world, x, y, len, angle, color) {
  const body = makeBody('plank', {
    x, y, angle: angle || 0, w: len, h: 18, mass: 1.2, rest: 0.1, mu: 0.5,
    color: color || '#c98f4e',
  });
  addBody(world, body);
  return body;
}

// The wrecking ball: a heavy iron ball on a long chain from a fixed crane
// anchor. The chain is a rope: it only pulls when taut, so the ball can
// fall slack and then swing into a build.
function spawnWrecker(world, anchorX, anchorY) {
  const chain = 560;
  const ball = makeBody('wreckball', {
    x: anchorX, y: anchorY + chain, r: 34, mass: 14, rest: 0.1, mu: 0.3,
    color: '#2b2d42',
  });
  addBody(world, ball);
  const wrecker = {
    kind: 'wrecker', id: 0, dead: false,
    anchorX, anchorY, chain, ball,
    cx: function () { return this.ball.x; },
    cy: function () { return this.ball.y; },
  };
  wrecker.id = world.nextId++;
  world.wreckers.push(wrecker);
  return wrecker;
}

function createWorld() {
  return {
    bodies: [], wreckers: [], nextId: 1, gravityOn: true,
    impacts: [], shake: 0, ledges: [],
  };
}

function addBody(world, body) {
  body.id = world.nextId++;
  world.bodies.push(body);
  return body;
}

function removeBody(world, body) {
  body.dead = true;
  world.bodies = world.bodies.filter((b) => b !== body);
  world.wreckers = world.wreckers.filter((wk) => wk !== body && wk.ball !== body);
}

// ---- geometry helpers -------------------------------------------------------

// Unit axes of an oriented box.
function boxAxes(b) {
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  return [{ x: c, y: s }, { x: -s, y: c }];
}

function boxVertices(b) {
  const hx = b.w / 2;
  const hy = b.h / 2;
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  const corners = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]];
  return corners.map(([lx, ly]) => ({
    x: b.x + lx * c - ly * s,
    y: b.y + lx * s + ly * c,
  }));
}

// Project a box onto an axis; returns [min, max].
function projectBox(b, axis) {
  const vs = boxVertices(b);
  let min = Infinity;
  let max = -Infinity;
  for (const v of vs) {
    const d = v.x * axis.x + v.y * axis.y;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return [min, max];
}

function pointInBox(b, px, py) {
  const c = Math.cos(-b.angle);
  const s = Math.sin(-b.angle);
  const dx = px - b.x;
  const dy = py - b.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) <= b.w / 2 + SLOP && Math.abs(ly) <= b.h / 2 + SLOP;
}

// ---- simulation step -------------------------------------------------------

function stepWorld(world, dt) {
  const g = world.gravityOn ? GRAVITY : 0;
  for (const b of world.bodies) {
    if (b.invMass === 0) continue;
    b.vy += g * dt;
    b.vx *= 0.999;
    b.vy *= 0.999;
    b.av *= 0.995;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.av * dt;
  }
  // The crane chains: keep each wrecking ball on its circle.
  for (const wk of world.wreckers) solveChain(wk);
  // Contacts, solved a few times so stacks settle. Ten passes lets the
  // impulse from the bottom of a tall stack reach the top in one step.
  impactWorld = world;
  for (let iter = 0; iter < 10; iter++) {
    const groups = findContacts(world);
    for (const g of groups) applyContactGroup(g);
  }
  impactWorld = null;
  for (const wk of world.wreckers) solveChain(wk);
  // Rest: a body barely moving is put to sleep so stacks stop jittering.
  for (const b of world.bodies) {
    if (Math.abs(b.vx) < 0.02 && Math.abs(b.vy) < 0.02 && Math.abs(b.av) < 0.0005) {
      b.vx = 0; b.vy = 0; b.av = 0;
    }
  }
  world.impacts = world.impacts.filter((im) => im.life > 0);
  for (const im of world.impacts) im.life -= 1;
  if (world.shake > 0) world.shake *= 0.86;
}

function solveChain(wk) {
  const ball = wk.ball;
  const dx = ball.x - wk.anchorX;
  const dy = ball.y - wk.anchorY;
  const dist = Math.hypot(dx, dy) || 0.0001;
  // A rope, not a rod: slack while the ball is inside the circle, taut
  // once it reaches the chain's length.
  if (dist <= wk.chain) return;
  const nx = dx / dist;
  const ny = dy / dist;
  ball.x = wk.anchorX + nx * wk.chain;
  ball.y = wk.anchorY + ny * wk.chain;
  // Only the outward radial velocity is removed: the ball may swing back
  // in, but never stretch the chain.
  const vr = ball.vx * nx + ball.vy * ny;
  if (vr > 0) {
    ball.vx -= nx * vr;
    ball.vy -= ny * vr;
  }
}

// ---- contacts ---------------------------------------------------------------
// Contacts come in groups: one group per body pair, holding every contact
// point of that pair and the pair's shared normal. A box resting on another
// box has two points (its bottom corners); the two impulses are solved
// TOGETHER (a 2x2 block solve), because solving one corner and then the
// other feeds the first corner's torque into the second and the stack
// walks itself into a tip-over.

function findContacts(world) {
  const groups = [];
  const statics = staticBodies(world);
  const all = world.bodies.concat(statics);
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const A = all[i];
      const B = all[j];
      if (A.invMass === 0 && B.invMass === 0) continue;
      collidePair(A, B, groups);
    }
  }
  return groups;
}

// Ground, walls and ledges as immovable boxes.
function staticBodies(world) {
  const list = [
    makeBody('static', { x: WORLD_W / 2, y: GROUND_Y + 50, w: WORLD_W * 2, h: 100, mass: 0 }),
    makeBody('static', { x: -50, y: WORLD_H / 2, w: 100, h: WORLD_H * 2, mass: 0 }),
    makeBody('static', { x: WORLD_W + 50, y: WORLD_H / 2, w: 100, h: WORLD_H * 2, mass: 0 }),
  ];
  for (const ledge of world.ledges) {
    list.push(makeBody('static', {
      x: ledge.x + ledge.w / 2, y: ledge.y + ledge.h / 2,
      w: ledge.w, h: ledge.h, mass: 0,
    }));
  }
  return list;
}

function isCircle(b) { return b.kind === 'ball' || b.kind === 'wreckball'; }

function collidePair(A, B, groups) {
  if (isCircle(A) && isCircle(B)) collideCircles(A, B, groups);
  else if (isCircle(A)) collideCircleBox(A, B, groups);
  else if (isCircle(B)) collideCircleBox(B, A, groups);
  else collideBoxes(A, B, groups);
}

function collideCircles(A, B, groups) {
  const dx = B.x - A.x;
  const dy = B.y - A.y;
  const min = A.r + B.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= min * min || d2 === 0) return;
  const dist = Math.sqrt(d2);
  groups.push({
    A, B,
    nx: dx / dist, ny: dy / dist,
    pen: min - dist,
    points: [{ px: A.x + (dx / dist) * A.r, py: A.y + (dy / dist) * A.r }],
  });
}

function collideCircleBox(circle, box, groups) {
  // Closest point on the box to the circle's centre, in the box's frame.
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const dx = circle.x - box.x;
  const dy = circle.y - box.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const hx = box.w / 2;
  const hy = box.h / 2;
  const cx = Math.max(-hx, Math.min(hx, lx));
  const cy = Math.max(-hy, Math.min(hy, ly));
  const inside = lx >= -hx && lx <= hx && ly >= -hy && ly <= hy;
  let nx;
  let ny;
  let pen;
  let px;
  let py;
  if (inside) {
    // Centre inside the box: exit through the nearest face.
    const dLeft = lx + hx;
    const dRight = hx - lx;
    const dTop = ly + hy;
    const dBottom = hy - ly;
    const m = Math.min(dLeft, dRight, dTop, dBottom);
    if (m === dLeft) { nx = -1; ny = 0; }
    else if (m === dRight) { nx = 1; ny = 0; }
    else if (m === dTop) { nx = 0; ny = -1; }
    else { nx = 0; ny = 1; }
    pen = circle.r + m;
    px = circle.x; py = circle.y;
  } else {
    const ddx = lx - cx;
    const ddy = ly - cy;
    const dist = Math.hypot(ddx, ddy);
    if (dist >= circle.r || dist === 0) return;
    nx = ddx / dist; ny = ddy / dist;
    pen = circle.r - dist;
    px = box.x + (cx * Math.cos(box.angle) - cy * Math.sin(box.angle));
    py = box.y + (cx * Math.sin(box.angle) + cy * Math.cos(box.angle));
  }
  // Rotate the normal back to world space. It must point from the circle
  // to the box (the contact convention): the closest-point direction points
  // the other way, so negate it.
  const wc = Math.cos(box.angle);
  const ws = Math.sin(box.angle);
  const wnx = -(nx * wc - ny * ws);
  const wny = -(nx * ws + ny * wc);
  groups.push({
    A: circle, B: box, nx: wnx, ny: wny, pen,
    points: [{ px, py }],
  });
}

function collideBoxes(A, B, groups) {
  const axes = boxAxes(A).concat(boxAxes(B));
  let minOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const [minA, maxA] = projectBox(A, axis);
    const [minB, maxB] = projectBox(B, axis);
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return; // separated on this axis
    if (overlap < minOverlap) { minOverlap = overlap; bestAxis = axis; }
  }
  // The normal points from A to B.
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if ((B.x - A.x) * nx + (B.y - A.y) * ny < 0) { nx = -nx; ny = -ny; }
  // Contact points: vertices of each box inside the other. The same corner
  // appears once from each box, so deduplicate: one physical point must get
  // one impulse, or the solver chases the same point twice and pumps the
  // stack into a tip-over.
  const points = [];
  const addPoint = (v) => {
    for (const p of points) {
      if (Math.abs(p.px - v.x) < 2 && Math.abs(p.py - v.y) < 2) return;
    }
    points.push({ px: v.x, py: v.y });
  };
  for (const v of boxVertices(A)) if (pointInBox(B, v.x, v.y)) addPoint(v);
  for (const v of boxVertices(B)) if (pointInBox(A, v.x, v.y)) addPoint(v);
  if (points.length === 0) {
    // Edge-to-edge touch with no vertex inside: use the midpoint of the
    // overlapping region as a single contact point.
    points.push({ px: (A.x + B.x) / 2, py: (A.y + B.y) / 2 });
  }
  groups.push({ A, B, nx, ny, pen: minOverlap, points });
}

// ---- impulse solver ---------------------------------------------------------

function pointVelocity(b, px, py) {
  const rx = px - b.x;
  const ry = py - b.y;
  return { vx: b.vx - b.av * ry, vy: b.vy + b.av * rx, rx, ry };
}

// (r x n), the torque arm of an impulse along n at offset r.
function crossRN(rx, ry, nx, ny) { return rx * ny - ry * nx; }

function applyContactGroup(g) {
  const { A, B } = g;
  const totalInv = A.invMass + B.invMass;
  if (totalInv === 0) return;
  const n = g.points.length;
  // Positional correction: split the overlap by inverse mass and share it
  // between the group's points.
  const corr = Math.max(0, g.pen - SLOP) / totalInv / n;
  for (const p of g.points) {
    A.x -= g.nx * corr * A.invMass * 0.6;
    A.y -= g.ny * corr * A.invMass * 0.6;
    B.x += g.nx * corr * B.invMass * 0.6;
    B.y += g.ny * corr * B.invMass * 0.6;
  }

  // Normal impulses. One point: the plain sequential impulse. Two points:
  // a 2x2 block solve, so the two corners get consistent impulses instead
  // of the second one reacting to the first one's torque.
  if (n === 2) {
    solveTwoPointNormal(g);
  } else {
    for (const p of g.points) solveOnePointNormal(g, p);
  }

  // Friction, one point at a time from the post-normal velocities.
  for (const p of g.points) solveFriction(g, p);
}

function solveOnePointNormal(g, p) {
  const { A, B } = g;
  const pa = pointVelocity(A, p.px, p.py);
  const pb = pointVelocity(B, p.px, p.py);
  const vn = (pb.vx - pa.vx) * g.nx + (pb.vy - pa.vy) * g.ny;
  if (vn > 0) return;
  const rest = vn < -1.0 ? Math.min(A.rest, B.rest) : 0;
  const cA = crossRN(pa.rx, pa.ry, g.nx, g.ny);
  const cB = crossRN(pb.rx, pb.ry, g.nx, g.ny);
  const eff = A.invMass + B.invMass + cA * cA * A.invInertia + cB * cB * B.invInertia;
  const jn = Math.max(0, -(vn * (1 + rest)) / eff);
  p.jn = jn;
  applyImpulse(A, -g.nx * jn, -g.ny * jn, pa.rx, pa.ry);
  applyImpulse(B, g.nx * jn, g.ny * jn, pb.rx, pb.ry);
  noteImpact(g, p, jn);
}

function solveTwoPointNormal(g) {
  const { A, B } = g;
  const [p1, p2] = g.points;
  const a1 = pointVelocity(A, p1.px, p1.py);
  const b1 = pointVelocity(B, p1.px, p1.py);
  const a2 = pointVelocity(A, p2.px, p2.py);
  const b2 = pointVelocity(B, p2.px, p2.py);
  const vn1 = (b1.vx - a1.vx) * g.nx + (b1.vy - a1.vy) * g.ny;
  const vn2 = (b2.vx - a2.vx) * g.nx + (b2.vy - a2.vy) * g.ny;
  if (vn1 > 0 && vn2 > 0) return;
  const rest = Math.min(vn1, vn2) < -1.0 ? Math.min(A.rest, B.rest) : 0;
  const c1A = crossRN(a1.rx, a1.ry, g.nx, g.ny);
  const c1B = crossRN(b1.rx, b1.ry, g.nx, g.ny);
  const c2A = crossRN(a2.rx, a2.ry, g.nx, g.ny);
  const c2B = crossRN(b2.rx, b2.ry, g.nx, g.ny);
  const im = A.invMass + B.invMass;
  const k11 = im + c1A * c1A * A.invInertia + c1B * c1B * B.invInertia;
  const k22 = im + c2A * c2A * A.invInertia + c2B * c2B * B.invInertia;
  const k12 = im + c1A * c2A * A.invInertia + c1B * c2B * B.invInertia;
  const rhs1 = -(vn1 * (1 + rest));
  const rhs2 = -(vn2 * (1 + rest));
  const det = k11 * k22 - k12 * k12;
  let l1 = 0;
  let l2 = 0;
  if (Math.abs(det) > 1e-9) {
    l1 = (rhs1 * k22 - rhs2 * k12) / det;
    l2 = (rhs2 * k11 - rhs1 * k12) / det;
    if (l1 < 0) { l1 = 0; l2 = Math.max(0, rhs2 / k22); }
    if (l2 < 0) { l2 = 0; l1 = Math.max(0, rhs1 / k11); }
  } else {
    l1 = Math.max(0, rhs1 / k11);
    l2 = Math.max(0, rhs2 / k22);
  }
  if (l1 > 0) {
    p1.jn = l1;
    applyImpulse(A, -g.nx * l1, -g.ny * l1, a1.rx, a1.ry);
    applyImpulse(B, g.nx * l1, g.ny * l1, b1.rx, b1.ry);
    noteImpact(g, p1, l1);
  }
  if (l2 > 0) {
    p2.jn = l2;
    applyImpulse(A, -g.nx * l2, -g.ny * l2, a2.rx, a2.ry);
    applyImpulse(B, g.nx * l2, g.ny * l2, b2.rx, b2.ry);
    noteImpact(g, p2, l2);
  }
}

function solveFriction(g, p) {
  const { A, B } = g;
  const pa = pointVelocity(A, p.px, p.py);
  const pb = pointVelocity(B, p.px, p.py);
  const rvx = pb.vx - pa.vx;
  const rvy = pb.vy - pa.vy;
  const tx = -g.ny;
  const ty = g.nx;
  const vt = rvx * tx + rvy * ty;
  const cA = crossRN(pa.rx, pa.ry, tx, ty);
  const cB = crossRN(pb.rx, pb.ry, tx, ty);
  const eff = A.invMass + B.invMass + cA * cA * A.invInertia + cB * cB * B.invInertia;
  let jt = -vt / eff;
  const mu = Math.min(A.mu, B.mu);
  // Friction is capped by the normal impulse at this same point.
  const cap = mu * (p.jn || 0);
  jt = Math.max(-cap, Math.min(cap, jt));
  applyImpulse(A, -tx * jt, -ty * jt, pa.rx, pa.ry);
  applyImpulse(B, tx * jt, ty * jt, pb.rx, pb.ry);
}

// The world the current contact belongs to, set while stepWorld solves
// contacts so impacts land in the right world's list.
let impactWorld = null;
function noteImpact(g, p, jn) {
  if (!impactWorld || impactWorld.impacts.length >= 24) return;
  if (jn <= 2.2) return;
  impactWorld.impacts.push({
    x: p.px, y: p.py,
    strength: Math.min(1, jn / 14), life: 10,
  });
  if (jn > 6) impactWorld.shake = Math.min(7, impactWorld.shake + jn * 0.2);
}

function applyImpulse(b, jx, jy, rx, ry) {
  b.vx += jx * b.invMass;
  b.vy += jy * b.invMass;
  b.av += (rx * jy - ry * jx) * b.invInertia;
}

// ---- measurements the HUD and the goal use ---------------------------------

function towerHeight(world) {
  // Highest part above the ground, in "metres" (50 px = 1 m).
  let top = GROUND_Y;
  for (const b of world.bodies) {
    if (b.kind === 'wreckball') continue;
    if (isCircle(b)) top = Math.min(top, b.y - b.r);
    else for (const v of boxVertices(b)) top = Math.min(top, v.y);
  }
  return Math.max(0, (GROUND_Y - top) / 50);
}

function bodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (isCircle(b)) {
      if (Math.hypot(b.x - x, b.y - y) < b.r + 10) return b;
    } else if (pointInBox(b, x, y)) {
      return b;
    }
  }
  return null;
}
