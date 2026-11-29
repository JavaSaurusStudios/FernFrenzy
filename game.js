const byId = (id) => document.getElementById(id);
const canvas = byId("field");
const autoplay = canvas.hasAttribute("data-autoplay");
const gameSound = autoplay ? { unlock() {}, play() {} } : runnerSound;
const rankedMode = autoplay ? null : twitchRanking;
const ctx = canvas.getContext("2d");
const overlay = byId("overlay");
const status = byId("status");
const start = byId("start");
const scoreLabel = byId("score");
const bestLabel = byId("best");
const results = byId("results");
const runCause = byId("run-cause");
const runScore = byId("run-score");
const runBest = byId("run-best");
const runBestLabel = byId("run-best-label");
const fernCount = byId("fern-count");
const powerStatus = byId("power-status");

const ground = 346;
const playerX = 108;
const gravity = 1100;
const jumpSpeed = 425;
const doubleJumpSpeed = 515;
const sprites = new Image();
const gallop = new Image();
const fernArt = new Image();
const somersaultFrameTime = 0.05;
const somersaultFrames = 10;
const hazards = {
  log: { width: 68, height: 35, pace: 0, result: "Tripped over a fallen log." },
  beetle: { width: 55, height: 43, pace: 35, cue: "beetle", result: "A beetle blocked your path." },
  bigBoulder: { width: 94, height: 101, pace: 65, cue: "boulder", result: "A giant boulder caught up." },
  boulder: { width: 55, height: 55, pace: 65, cue: "boulder", result: "A rolling boulder caught up." },
  vine: { width: 48, height: ground, clearance: 77, pace: 0, cue: "brush", result: "Jumped into a hanging vine." },
  thorns: { width: 53, height: 62, pace: 0, cue: "brush", result: "Ran into a thorn patch." },
  arrow: { width: 65, height: 47, clearance: 27, pace: 240, cue: "arrow", result: "Caught by a jungle trap arrow." },
  highArrow: { width: 65, height: 105, clearance: 85, pace: 240, cue: "arrow", result: "Jumped into a high trap arrow." },
  fire: { width: 58, height: 56, pace: 0, cue: "fire", result: "Ran into a fire." },
};
const earlyHazards = ["log", "beetle", "boulder"];
const jungleHazards = [...earlyHazards, "bigBoulder", "vine"];
const trapHazards = [...jungleHazards, "thorns", "fire", "arrow", "highArrow"];
const arrowWarningDistance = 430;
const multiplierDuration = 8;
const pickupColors = { fern: "#a6e27d", shield: "#91efdc", double: "#ffe291" };
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const palettes = {
  dust: ["#ddbf91", "#aa805e", "#795640"],
  spark: ["#edda90", "#b4cd79", "#a58aca"],
};
let width = 960;
let best = 0;
try {
  if (!autoplay) best = Number(localStorage.getItem("javasaurus-run-best")) || 0;
} catch {
  // The game can still run when storage is disabled.
}
bestLabel.textContent = best;

let state = "ready";
let elapsed = 0;
let distance = 0;
let score = 0;
let bestAtStart = best;
let nextObstacle = 0;
let obstacles = [];
let jumps = 0;
let airborneTime = 0;
let landingTime = 0;
let elevation = 0;
let velocity = 0;
let particles = [];
let nextTrail = 0;
let impact = 0;
let milestone = 0;
const deathDuration = 0.62;
let death = null;
let restartDelay = 0;
let pickups = [];
let trails = 0;
let nextPower = 8;
let nextPowerKind = "shield";
let ferns = 0;
let bonusPoints = 0;
let scoredDistance = 0;
let shield = false;
let doubleTime = 0;

function updatePowerStatus() {
  const labels = [];
  if (shield) labels.push("Shield ready");
  if (doubleTime > 0) labels.push(`2\u00d7 score \u00b7 ${Math.ceil(doubleTime)}s`);
  const text = labels.join("  /  ");
  if (powerStatus.textContent !== text) powerStatus.textContent = text;
  powerStatus.hidden = !text;
}

function fernTrail(x, power) {
  for (let i = 0; i < 4; i++) {
    const kind = i === 2 && power ? power : "fern";
    pickups.push({ x: x + i * 39, y: ground - 30, kind });
  }
}

function airborneFernTrail(x, high) {
  const heights = high ? [150, 170, 158] : [79, 108, 119, 98];
  for (let i = 0; i < heights.length; i++) {
    pickups.push({ x: x - 18 + i * 38, y: ground - heights[i], kind: "fern" });
  }
}

function collectPickups(step, feet) {
  pickups = pickups.filter((item) => {
    item.x -= step;
    if (item.x < -20) return false;
    if (Math.abs(item.x - (playerX + 12)) > 32 || item.y < feet - 65 || item.y > feet + 5) return true;
    if (item.kind === "shield") shield = true;
    if (item.kind === "double") doubleTime = multiplierDuration;
    if (item.kind === "fern") {
      ferns++;
      fernCount.textContent = ferns;
      bonusPoints += doubleTime > 0 ? 20 : 10;
    }
    gameSound.play(item.kind === "fern" ? "fern" : "power");
    burst("spark", item.x, item.y, item.kind === "fern" ? 5 : 14, 160, 84);
    return false;
  });
}

function burst(kind, x, y, count, spread, rise) {
  if (reducedMotion.matches) return;
  const colors = palettes[kind];
  for (let i = 0; i < count; i++) {
    const life = 0.24 + Math.random() * 0.28;
    particles.push({
      kind, x, y, life, remaining: life,
      vx: (Math.random() - 0.55) * spread,
      vy: -rise * (0.35 + Math.random() * 0.65),
      size: 3 + Math.random() * (kind === "dust" ? 7 : 4),
      color: colors[i % colors.length],
    });
  }
}

function updateEffects(dt) {
  impact = Math.max(0, impact - dt);
  milestone = Math.max(0, milestone - dt);
  if (state === "dying") {
    death.age += dt;
    if (death.age >= deathDuration) endRun(death.kind);
  }
  for (const particle of particles) {
    particle.remaining -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += dt * (particle.kind === "dust" ? 30 : 250);
  }
  particles = particles.filter((particle) => particle.remaining > 0);
}

function begin() {
  gameSound.unlock();
  state = "running";
  elapsed = 0;
  distance = 0;
  score = 0;
  bestAtStart = best;
  nextObstacle = 0.25;
  obstacles = [];
  particles = [];
  nextTrail = 0;
  impact = 0;
  milestone = 0;
  death = null;
  pickups = [];
  trails = 0;
  nextPower = 8;
  nextPowerKind = "shield";
  ferns = 0;
  bonusPoints = 0;
  scoredDistance = 0;
  shield = false;
  doubleTime = 0;
  fernTrail(Math.max(playerX + 155, width - 245));
  fernCount.textContent = ferns;
  updatePowerStatus();
  jumps = 0;
  landingTime = 0;
  elevation = 0;
  velocity = 0;
  scoreLabel.textContent = "0";
  overlay.hidden = true;
  if (!autoplay) canvas.focus({ preventScroll: true });
}

function jump() {
  if (rankedMode && !rankedMode.ready()) return;
  if (state === "dying") return;
  if (state !== "running") begin();
  if (jumps === 2) return;
  jumps++;
  airborneTime = 0;
  velocity = jumps === 1 ? jumpSpeed : doubleJumpSpeed;
  gameSound.play(jumps === 1 ? "jump" : "somersault");
  nextTrail = elapsed + 0.05;
  if (jumps === 1) burst("dust", playerX - 15, ground - 4, 6, 180, 44);
  else burst("spark", playerX - 20, ground - elevation - 16, 6, 140, 58);
}

function endRun(kind) {
  state = "over";
  status.textContent = autoplay ? "Next run soon" : "Game over";
  runCause.textContent = hazards[kind].result;
  runScore.textContent = score;
  runBest.textContent = best;
  runBestLabel.textContent = score > bestAtStart ? "New personal best" : "Personal best";
  results.hidden = false;
  powerStatus.hidden = true;
  overlay.classList.add("is-over");
  overlay.hidden = false;
  if (autoplay) {
    restartDelay = 2.4;
    return;
  }
  start.textContent = "Run again";
  start.focus({ preventScroll: true });
  if (rankedMode) void rankedMode.postScore(score);
}

function crash(kind, feet) {
  gameSound.play("crash");
  if (reducedMotion.matches) {
    endRun(kind);
    return;
  }
  state = "dying";
  death = { kind, y: feet - 37, age: 0 };
  impact = 0.16;
  milestone = 0;
  burst("dust", playerX + 17, Math.min(ground - 7, feet - 5), 22, 320, 94);
}

function spawnWave(speed) {
  const pool = elapsed >= 14 ? trapHazards : elapsed >= 6 ? jungleHazards : earlyHazards;
  const kind = pool[Math.floor(Math.random() * pool.length)];
  const hazard = hazards[kind];
  const edge = Math.max(width + 30, playerX + speed * .65);
  const lead = (edge - playerX) / speed;
  const x = edge + hazard.pace * lead;
  obstacles.push({ x, kind, ...hazard });

  // Two low obstacles fit inside one well-timed jump at higher speeds.
  const pairGap = elapsed >= 38 && (kind === "log" || kind === "boulder") && Math.random() < .43 ? .20 : 0;
  if (pairGap) obstacles.push({ x: x + (speed + hazard.pace) * pairGap, kind, ...hazard });

  let power = null;
  if (elapsed >= nextPower) {
    power = nextPowerKind;
    nextPowerKind = power === "shield" ? "double" : "shield";
    nextPower = elapsed + 14;
  }
  trails++;
  if (kind === "bigBoulder") airborneFernTrail(edge, true);
  if (power) fernTrail(edge + speed * (.88 + pairGap), power);
  else if (kind !== "bigBoulder") {
    const overhead = kind === "vine" || kind === "highArrow";
    if (!overhead && !pairGap && trails % 3 !== 1) airborneFernTrail(edge, false);
    else fernTrail(edge + speed * (.58 + pairGap));
  }

  const interval = Math.max(.88, 1.65 - elapsed * .013);
  // Allow time to finish the high arc before a following low-clearance hazard.
  const recovery = kind === "bigBoulder" ? 1.56 : (kind === "vine" || kind === "highArrow") ? 1.16 : interval;
  nextObstacle = elapsed + Math.max(interval, recovery) + pairGap + Math.random() * .32;
}

function autoplayJump(speed) {
  let next = null;
  let arrival = Infinity;
  for (const obstacle of obstacles) {
    if (obstacle.x + obstacle.width - 4 <= playerX - 21) continue;
    const seconds = (obstacle.x - playerX - 21) / (speed + obstacle.pace);
    if (seconds < arrival) {
      next = obstacle;
      arrival = seconds;
    }
  }
  if (!next || next.clearance > 57) return;

  if (!jumps) {
    const takeoff = next.kind === "bigBoulder" ? .44 : .25;
    if (arrival <= takeoff) jump();
  } else if (jumps === 1) {
    if (next.kind === "bigBoulder" && arrival <= .25) jump();
    else if (velocity < 0 && arrival >= .08 && arrival <= .18 &&
      elevation + velocity * arrival - gravity * arrival * arrival / 2 < next.height + 5) jump();
  }
}

function update(dt) {
  elapsed += dt;
  landingTime = Math.max(0, landingTime - dt);
  const speed = Math.min(790, 300 + elapsed * 8);
  if (autoplay) autoplayJump(speed);
  const step = speed * dt;
  distance += step;
  scoredDistance += step + speed * Math.min(dt, doubleTime);
  doubleTime = Math.max(0, doubleTime - dt);
  if (jumps) {
    airborneTime += dt;
    elevation += velocity * dt - gravity * dt * dt / 2;
    velocity -= gravity * dt;
    if (elevation <= 0 && velocity < 0) {
      gameSound.play("land");
      burst("dust", playerX - 12, ground - 6, jumps === 2 ? 20 : 14, 290, 108);
      nextTrail = elapsed + 0.12;
      landingTime = 0.13;
      jumps = 0;
      elevation = 0;
      velocity = 0;
    }
  }
  if (elapsed >= nextTrail) {
    if (jumps === 2) burst("spark", playerX - 28, ground - elevation - 32, 2, 150, 48);
    if (!jumps) burst("dust", playerX - 35, ground - 5, 2, 115, 32);
    nextTrail = elapsed + 0.085;
  }

  if (elapsed >= nextObstacle) spawnWave(speed);
  const feet = ground - elevation;
  collectPickups(step, feet);
  let crashKind = null;
  for (const obstacle of obstacles) {
    obstacle.x -= (speed + obstacle.pace) * dt;
    const cueX = obstacle.cue === "arrow" ? width + arrowWarningDistance :
      Math.min(width, playerX + (speed + obstacle.pace) * .7);
    if (obstacle.cue && !obstacle.announced && obstacle.x <= cueX) {
      obstacle.announced = true;
      gameSound.play(obstacle.cue);
    }
    if (obstacle.x + obstacle.width - 4 > playerX - 21 &&
        obstacle.x + 4 < playerX + 25 &&
        feet > ground - obstacle.height + 5 &&
        feet - 57 < ground - (obstacle.clearance ?? 0)) {
      if (shield) {
        gameSound.play("shield");
        shield = false;
        obstacle.x = -obstacle.width;
        impact = reducedMotion.matches ? 0 : 0.10;
        burst("spark", playerX + 16, feet - 26, 18, 255, 121);
        continue;
      }
      crashKind = obstacle.kind;
      break;
    }
  }
  obstacles = obstacles.filter((obstacle) => obstacle.x + obstacle.width > 0);

  const previousScore = score;
  score = Math.floor(scoredDistance / 35) + bonusPoints;
  updatePowerStatus();
  if (Math.floor(score / 50) > Math.floor(previousScore / 50) && !reducedMotion.matches) {
    milestone = 0.85;
    burst("spark", playerX, ground - elevation - 64, 12, 230, 130);
  }
  scoreLabel.textContent = score;
  if (score > best) {
    best = score;
    bestLabel.textContent = best;
    try {
      if (!autoplay) localStorage.setItem("javasaurus-run-best", best);
    } catch {
      // Keep the session best in memory.
    }
  }
  if (crashKind) crash(crashKind, feet);
}

function polygon(points, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.closePath();
  ctx.fill();
}

function oval(x, y, rx, ry, color, tilt = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2);
  ctx.fill();
}

function shape(path, color, outline = true) {
  const contour = new Path2D(path);
  ctx.fillStyle = color;
  ctx.fill(contour);
  if (outline) ctx.stroke(contour);
}

function paintedFern(x, y, size, mirror, opacity) {
  if (!fernArt.complete || !fernArt.naturalWidth) return;
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(x, y);
  if (mirror) ctx.scale(-1, 1);
  ctx.drawImage(fernArt, -size * .18, -size * .61, size, size * .64);
  ctx.restore();
}

function jungleLayer(spacing, speed, canopyY, leaves, bark, undergrowth) {
  const offset = distance * (reducedMotion.matches ? 0 : speed);
  const first = Math.floor(offset / spacing) - 1;
  const last = first + Math.ceil(width / spacing) + 2;
  for (let i = first; i <= last; i++) {
    const x = i * spacing - offset + Math.sin(i * 3.4) * spacing * .2;
    const top = canopyY + Math.sin(i * 2.1) * 39;
    const lean = Math.sin(i * 1.8) * 36;
    const trunk = spacing * .09;
    ctx.save();
    ctx.translate(x, top);
    const depth = ground - top;
    shape(`M ${-trunk * 1.6} ${depth}
      Q ${-trunk * .3} ${depth - 15} ${-trunk * .67} ${depth - 55}
      Q ${lean - trunk} 90 ${lean - trunk * .7} 0
      L ${lean + trunk * .58} 0 Q ${lean + trunk} 76 ${trunk * .7} ${depth - 33}
      Q ${trunk * .62} ${depth - 12} ${trunk * 2} ${depth} Z`, bark, false);
    shape(`M ${lean} 135 Q ${lean - spacing * .19} 74 ${lean - spacing * .45} 33
      Q ${lean - spacing * .1} 47 ${lean + trunk * .35} 105 Z`, bark, false);
    ctx.restore();
    for (let cluster = -1; cluster <= 1; cluster++) {
      const crownX = x + lean + cluster * spacing * .28;
      oval(crownX, top + cluster * 17, spacing * .35, 29, leaves, cluster * .18);
      oval(crownX + 14, top + cluster * 15 - 21, spacing * .26, 22, leaves);
      oval(crownX - 10, top + cluster * 17 - 11, spacing * .23, 12, "#c3e4a519", cluster * .18);
    }
    oval(x + spacing * .42, ground + 4, spacing * .4, 13, undergrowth);
    if (speed > .2) {
      paintedFern(x + spacing * .33, ground, 95 + 31 * Math.cos(i * 4), i % 2 === 0, speed > .4 ? .89 : .4);
    }
  }
}

function jungleFloor() {
  const earth = ctx.createLinearGradient(0, ground, 0, 440);
  earth.addColorStop(0, "#694939");
  earth.addColorStop(.5, "#4f3640");
  earth.addColorStop(1, "#302538");
  ctx.fillStyle = earth;
  ctx.fillRect(0, ground, width, 94);

  const spacing = 104;
  const first = Math.floor(distance / spacing) - 1;
  const last = first + Math.ceil(width / spacing) + 2;
  ctx.save();
  ctx.lineWidth = 2.4;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#302638";
  for (let i = first; i <= last; i++) {
    const x = i * spacing - distance;
    ctx.save();
    ctx.translate(x, ground);
    shape("M -1 0 C 10 -5 20 -4 32 -1 C 43 1 49 -5 63 -4 C 76 -4 95 -3 105 0 L 105 5 C 93 9 83 12 70 9 C 57 7 47 15 34 12 Q 16 8 -1 5 Z", "#718953");
    shape("M 4 0 Q 19 -4 33 0 Q 48 4 56 0 Q 78 -6 99 0 Q 82 1 69 4 Q 51 2 39 6 Q 19 2 4 4 Z", "#a3b974", false);
    const rockY = 29 + 11 * Math.cos(i * 3.1);
    ctx.translate(22 + 9 * Math.sin(i * 2), rockY);
    shape("M -11 4 Q -12 -2 -4 -6 Q 2 -10 8 -4 Q 13 -2 12 3 Q 9 8 0 7 Z", "#76627c");
    shape("M -8 1 Q -7 -4 -1 -5 Q 4 -7 8 -3 Q 3 -2 -1 2 Z", "#a58ba7", false);
    oval(35, 24, 7, 2.1, "#96775a55", -.15);
    oval(59, 5, 5, 2, "#a28a735c", .1);
    ctx.restore();
  }
  ctx.restore();
}

function drawHazard({ x, kind, width: w, height, clearance, cue }) {
  if (kind === "fire") {
    const moving = !reducedMotion.matches;
    const phase = moving ? elapsed * 10 + x * .012 : 0;
    const flicker = Math.sin(phase);
    const curl = Math.sin(phase * 1.7 + .8);
    oval(x + w * .5, ground, 40 + flicker * 4, 7, "#d6925636");
    ctx.save();
    ctx.translate(x, ground);
    ctx.lineWidth = 2.6;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#443044";
    shape("M 2 -9 Q 9 -16 15 -14 Q 28 -20 36 -12 Q 48 -16 56 -6 Q 58 0 41 1 H 14 Q 3 1 2 -9 Z", "#77545c");
    shape("M 9 -8 L 22 -15 L 48 -8 L 38 -3 Z", "#9f6d55", false);
    ctx.translate(29, -6);
    shape(`M -23 -15 C -25 -24 -18 -27 ${-17 + curl * 4} ${-35 - curl * 6}
      Q -9 -30 -10 -24 C 1 -29 -5 -41 ${4 + flicker * 7} ${-51 - flicker * 6}
      C 5 -43 16 -37 13 -27 Q 18 -28 ${22 + flicker * 3} ${-33 + flicker * 5}
      C 29 -21 27 -9 17 -4 C 6 1 -14 0 -21 -7 Z`, "#cd655e");
    shape(`M -18 -13 Q -21 -20 ${-16 + flicker * 3} ${-27 + curl * 5}
      Q -9 -19 -5 -26 Q 3 -29 ${5 - curl * 5} ${-39 - curl * 6}
      C 10 -33 8 -27 15 -22 L 21 -25 Q 25 -14 16 -7 Q 2 2 -14 -6 Z`, "#f2a15e", false);
    shape(`M -10 -11 Q -11 -16 -6 -21 Q -1 -14 3 -23 L ${7 + curl * 4} ${-27 + flicker * 4}
      Q 15 -20 14 -13 Q 12 -6 1 -6 Q -7 -6 -10 -11 Z`, "#ffe6a2", false);
    if (moving) {
      for (let i = 0; i < 5; i++) {
        const age = (elapsed * (.58 + i * .055) + i * .213) % 1;
        const drift = Math.sin(phase * .4 + i * 2) * age * 10;
        const radius = (i % 2 ? 1.7 : 2.5) * (1 - age * .62);
        ctx.globalAlpha = Math.min(age * 8, (1 - age) * 1.8);
        oval((i - 2) * 7 + drift, -23 - age * 60, radius, radius * 1.3, i % 2 ? "#eeb97c" : "#ffe0a1");
      }
    } else {
      oval(-11, -43, 2, 2.5, "#eeb97c");
      oval(15, -50, 1.6, 2, "#ffd58c");
    }
    ctx.restore();
    return;
  }
  if (cue === "arrow") {
    ctx.save();
    ctx.translate(x, ground - (height + clearance) / 2);
    ctx.lineWidth = 2;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#37243a";
    shape("M 10 -2 H 61 V 2 H 10 Z", "#b98758");
    shape("M 48 -2 L 54 -7 L 64 -7 L 61 0 L 65 7 H 55 L 48 2 Z", "#c38bc7");
    shape("M 0 0 L 15 -8 L 12 -1 L 15 8 Z", "#fff0b7");
    ctx.restore();
    return;
  }
  if (kind === "thorns") {
    oval(x + w * .5, ground + 2, w * .57, 5, "#231d2c69");
    ctx.save();
    ctx.translate(x, ground);
    ctx.lineWidth = 2.6;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#322539";
    shape("M 2 -3 Q 0 -22 7 -35 L 4 -49 L 19 -38 Q 21 -46 28 -47 L 32 -62 L 40 -43 Q 48 -42 49 -31 L 54 -36 L 52 -15 Q 50 1 31 -1 Z", "#537554");
    shape("M 9 -29 Q 20 -36 20 -22 Q 31 -41 43 -32 Q 40 -23 32 -16 Q 18 -12 9 -29 Z", "#88a867", false);
    shape("M 9 -11 L 20 -28 L 24 -15 L 36 -31 L 40 -17 L 50 -20 L 46 -6 Q 32 3 9 -11 Z", "#688458", false);
    ctx.restore();
    return;
  }

  if (kind === "vine") {
    ctx.save();
    ctx.translate(x, ground - hazards.vine.clearance);
    ctx.lineWidth = 2.4;
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#2c3437";
    shape("M 10 -282 C 19 -195 4 -142 17 -77 Q 27 -31 15 -17 Q 8 -8 16 -3 Q 30 3 34 -15 Q 44 -38 29 -83 C 16 -145 33 -202 25 -282 Z", "#5d613b");
    shape("M 17 -282 C 26 -194 10 -145 23 -78 Q 34 -32 23 -16 Q 39 -25 28 -79 C 15 -144 29 -199 22 -282 Z", "#98a35f", false);
    for (let y = -141; y <= -15; y += 31) {
      ctx.save();
      ctx.translate(23, y);
      shape("M 0 5 Q -18 7 -23 -9 Q -8 -13 0 5 Q 4 -12 22 -13 Q 20 5 0 5 Z", "#828f4f");
      shape("M -17 -7 L 0 4 L 16 -9 L 5 2 Z", "#b1b77b", false);
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  oval(x + w * .5, ground + 2, w * .55, 5, "#231d2c69");
  const stride = reducedMotion.matches ? 0 : Math.sin(elapsed * 20 + x * .07);
  ctx.save();
  ctx.translate(x, ground);
  ctx.lineWidth = 2.6;
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#322539";

  if (kind === "boulder" || kind === "bigBoulder") {
    ctx.translate(w / 2, -height / 2);
    ctx.scale(w / 55, height / 55);
    if (!reducedMotion.matches) ctx.rotate(x / (w / 2));
    shape("M -26 -3 Q -24 -24 -6 -26 Q 12 -31 23 -14 Q 32 -1 23 14 Q 14 30 -7 26 Q -28 24 -26 -3 Z", "#83718b");
    shape("M -23 -6 Q -20 -23 -5 -24 Q 9 -27 17 -18 Q 8 -12 -2 -14 Q -14 -10 -22 1 Z", "#b5a0b0", false);
    shape("M 17 -11 Q 30 2 20 17 Q 7 30 -8 24 Q 7 18 13 8 Z", "#5b4a66", false);
    shape("M -10 21 Q -17 14 -11 8 L -4 11 L 3 6 L 6 8 L -2 15 Z", "#65546e", false);
    ctx.restore();
    return;
  }

  if (kind === "log") {
    shape("M 12 -32 Q 33 -38 53 -32 Q 64 -33 67 -20 Q 70 -5 56 -3 L 12 -2 Z", "#805544");
    shape("M 15 -30 Q 40 -36 57 -28 L 62 -24 Q 43 -30 20 -22 Z", "#b17c58", false);
    shape("M 18 -11 Q 41 -19 65 -14 L 64 -8 Q 47 -12 20 -5 Z", "#5b3c3c", false);
    shape("M 12 -32 Q 23 -31 25 -18 Q 27 -3 14 -2 Q 1 -2 1 -15 Q 0 -28 12 -32 Z", "#d8a673");
    shape("M 12 -26 Q 19 -26 21 -17 Q 22 -8 14 -7 Q 6 -7 6 -16 Q 6 -23 12 -26 Z", "#a47252", false);
    shape("M 12 -22 Q 17 -23 18 -17 Q 18 -12 14 -11 Q 10 -11 10 -16 Z", "#e1ba88", false);
    shape("M 27 -32 Q 33 -36 39 -31 Q 48 -35 54 -30 Q 64 -32 66 -25 Q 60 -24 55 -26 Q 51 -21 44 -24 Q 39 -21 35 -26 Q 29 -24 27 -32 Z", "#83a369");
    oval(44, -29, 7, 1.9, "#b0c788", -.13);
    ctx.restore();
    return;
  }

  if (kind === "beetle") {
    ctx.lineCap = "round";
    for (let i = 0; i < 3; i++) {
      const leg = 16 + i * 12;
      const step = stride * (i % 2 ? 6 : -6);
      ctx.beginPath();
      ctx.moveTo(leg, -16);
      ctx.quadraticCurveTo(leg - 7, -10, leg - 5 + step, -3);
      ctx.stroke();
    }
    shape("M 14 -15 Q 10 -36 29 -40 Q 50 -44 54 -24 Q 58 -8 39 -7 Q 23 -4 14 -15 Z", "#9276b4");
    shape("M 22 -25 Q 21 -37 36 -37 Q 46 -37 50 -29 Q 40 -32 32 -25 Z", "#c9a4db", false);
    shape("M 24 -15 Q 46 -10 52 -23 Q 53 -10 37 -9 Q 29 -7 24 -15 Z", "#684e89", false);
    shape("M 18 -24 Q 16 -29 8 -29 Q 1 -27 1 -19 Q 1 -11 11 -10 Q 22 -10 23 -17 Z", "#a782bb");
    shape("M 9 -27 Q 0 -29 1 -35 Q 3 -31 13 -30 Z", "#d9bfdf");
    oval(8, -20, 4, 5, "#382849", -.2);
    oval(7, -22, 1.5, 1.7, "#fff0d9");
    oval(16, -15, 2.6, 1.2, "#e4accc");
    oval(38, -23, 2.5, 2, "#d8a7d4");
    oval(44, -19, 1.6, 1.4, "#d8a7d4");
    ctx.restore();
    return;
  }

  ctx.restore();
}

function drawDeath() {
  ctx.save();
  for (const [delay, count, speed, color] of [
    [0, 8, 205, "#cb8fff"],
    [.10, 6, 115, "#85eee3"],
  ]) {
    const time = death.age - delay;
    if (time < 0) continue;
    const progress = time / (deathDuration - delay);
    ctx.globalAlpha = Math.max(0, 1 - progress);
    const reach = 9 + time * speed;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5 * (1 - progress) + 0.5;
    ctx.beginPath();
    ctx.arc(playerX, death.y, reach * .72, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < count; i++) {
      const angle = (i + .5) * Math.PI * 2 / count;
      const x = playerX + Math.cos(angle) * reach;
      const y = death.y + Math.sin(angle) * reach;
      const radius = 3 + 7 * (1 - progress);
      oval(x, y, radius, radius, color);
      oval(x, y, radius * .58, radius * .58, "#fff4ea");
    }
  }
  ctx.restore();
}

function drawPickup(item) {
  ctx.save();
  const bob = reducedMotion.matches ? 0 : Math.sin(elapsed * 5 + item.x * .038) * 2;
  ctx.translate(item.x, item.y + bob);
  const color = pickupColors[item.kind];
  if (item.kind !== "fern") {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    shape("M 0 -17 Q 10 -17 16 -10 L 16 9 Q 11 17 0 18 Q -11 17 -16 9 L -16 -10 Q -10 -17 0 -17 Z", "#352945");
    ctx.fillStyle = color;
    ctx.font = "bold 14px system-ui";
    ctx.textAlign = "center";
    if (item.kind === "double") ctx.fillText("2\u00d7", 0, 5);
    else shape("M 0 -9 Q 5 -7 8 -7 L 7 2 Q 6 7 0 10 Q -6 7 -7 2 L -8 -7 Q -3 -7 0 -9 Z", color, false);
  } else {
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#354435";
    shape("M -3 13 Q -1 4 4 -11 Q 13 -15 14 -8 Q 14 -3 7 0 Q 5 7 0 9 L -1 14 Z", color);
    shape("M 3 8 Q -11 9 -12 1 Q -12 -3 -8 -3 Q -1 -2 3 8 Z", "#81b862");
    shape("M 5 2 Q -5 0 -4 -7 Q -2 -11 2 -8 Q 6 -5 5 2 Z", "#bddb79");
    shape("M 3 7 Q 8 0 13 2 Q 15 5 10 8 Q 7 10 3 7 Z", "#c4e39a");
  }
  ctx.restore();
}

function draw() {
  ctx.save();
  if (impact > 0) {
    ctx.fillStyle = "#160d38";
    ctx.fillRect(0, 0, width, 440);
    ctx.translate(Math.sin(impact * 160) * impact * 24, 0);
  }
  const sky = ctx.createLinearGradient(0, 0, 0, ground);
  sky.addColorStop(0, "#3b6462");
  sky.addColorStop(.66, "#97b28c");
  sky.addColorStop(1, "#e4cfaa");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, ground);

  jungleLayer(116, .11, 130, "#72956e", "#668865", "#7a9c73");
  jungleLayer(178, .25, 70, "#436d55", "#385f4e", "#557e59");
  jungleLayer(243, .46, 10, "#284c43", "#21443c", "#416b49");
  jungleFloor();
  for (const item of pickups) drawPickup(item);
  for (const obstacle of obstacles) drawHazard(obstacle);
  for (const arrow of obstacles) {
    if (arrow.cue !== "arrow" || arrow.x <= width - 8 || arrow.x >= width + arrowWarningDistance) continue;
    const x = width - 22;
    const y = ground - (arrow.height + arrow.clearance) / 2;
    oval(x, y, 14, 14, "#3a263f");
    polygon([[x - 7, y], [x + 3, y - 6], [x + 3, y - 2], [x + 8, y - 2],
      [x + 8, y + 2], [x + 3, y + 2], [x + 3, y + 6]], "#ffe49d");
  }

  const height = elevation;
  if (!death) oval(playerX, ground + 4, 33 - height / 12, 6, `rgba(13, 8, 20, ${0.45 - height / 500})`);
  if (shield && !death) {
    oval(playerX, ground - height - 40, 65, 51, "#91efdc35");
    ctx.strokeStyle = "#91efdcb0";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(playerX, ground - height - 40, 64, 50, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (!death && sprites.complete && sprites.naturalWidth) {
    let frame = state === "ready" || landingTime > 0.08 ? 2 : Math.floor(elapsed * 12) % 5;
    ctx.save();
    ctx.translate(playerX, ground - height - 34);
    const rollFrame = Math.floor(airborneTime / somersaultFrameTime);
    const somersaulting = jumps === 2 && rollFrame < somersaultFrames;
    if (somersaulting) {
      frame = 5 + rollFrame;
    } else if (jumps) {
      frame = 3;
      if (!reducedMotion.matches) {
        const tilt = -0.19 * Math.tanh(velocity / 270);
        const kick = Math.sin(Math.PI * Math.min(1, airborneTime / 0.23));
        ctx.rotate(tilt);
        ctx.scale(1 - 0.05 * kick, 1 + 0.10 * kick);
      }
    } else if (landingTime && !reducedMotion.matches) {
      const compression = Math.sin(Math.PI * landingTime / .13);
      ctx.translate(0, 4 * compression);
      ctx.scale(1 + .08 * compression, 1 - .13 * compression);
    }
    if (!somersaulting && state === "running" && gallop.complete && gallop.naturalWidth) {
      const pose = jumps ? 0 : landingTime > 0.08 ? 2 : Math.floor(elapsed * 10) % 4;
      ctx.drawImage(gallop, pose * 256, 0, 256, 192, -62, -55, 124, 93);
    } else {
      ctx.drawImage(sprites, frame % 5 * 256, Math.floor(frame / 5) * 192, 256, 192, -62, -55, 124, 93);
    }
    ctx.restore();
  }
  for (const particle of particles) {
    const fade = particle.remaining / particle.life;
    ctx.globalAlpha = fade * (particle.kind === "dust" ? .68 : 1);
    if (particle.kind === "dust") {
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size * (1.6 - fade), 0, Math.PI * 2);
      ctx.fill();
    } else {
      const { x, y, size, color } = particle;
      polygon([[x, y - size], [x + size * .5, y], [x, y + size], [x - size * .5, y]], color);
    }
  }
  if (state === "dying") drawDeath();
  ctx.restore();
  if (milestone > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, milestone * 4);
    ctx.font = "bold 25px monospace";
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff1a3";
    ctx.fillText(Math.floor(score / 50) * 50 + " POINTS", width / 2, 66 - (1 - milestone) * 24);
    ctx.restore();
  }
}

function resize() {
  const rect = canvas.getBoundingClientRect();
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * ratio);
  canvas.height = Math.round(rect.height * ratio);
  width = 440 * rect.width / rect.height;
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / 440, 0, 0);
  draw();
}

const observer = new ResizeObserver(resize);
observer.observe(canvas);
sprites.addEventListener("load", draw);
sprites.src = "assets/javasaurus.webp";
gallop.addEventListener("load", draw);
gallop.src = "assets/gallop.webp";
fernArt.addEventListener("load", draw);
fernArt.src = "assets/jungle-fern.webp";

if (autoplay) {
  begin();
} else {
  start.addEventListener("click", () => {
    if (rankedMode && !rankedMode.ready()) {
      void rankedMode.signIn();
      return;
    }
    begin();
  });
  canvas.addEventListener("pointerdown", (event) => {
    if (state === "running" && event.isPrimary && event.button === 0) jump();
  });
  window.addEventListener("keydown", (event) => {
    if (event.code !== "Space" || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof HTMLButtonElement) {
      if (event.repeat) event.preventDefault();
      return;
    }
    event.preventDefault();
    if (!event.repeat) jump();
  });
}

let lastTime = null;
function tick(now) {
  if (!document.hidden && (autoplay || state === "running" || state === "dying" || particles.length || impact || milestone)) {
    const dt = lastTime === null ? 0 : Math.min((now - lastTime) / 1000, 0.04);
    updateEffects(dt);
    if (autoplay && state === "over") {
      restartDelay -= dt;
      if (restartDelay <= 0) begin();
    }
    if (state === "running") update(dt);
    draw();
  }
  lastTime = now;
  requestAnimationFrame(tick);
}
document.addEventListener("visibilitychange", () => { lastTime = null; });
requestAnimationFrame(tick);
