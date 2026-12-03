// Car physics and the AI driver.
// One model drives every car: a velocity vector split into forward and
// lateral parts, so hard steering at speed slides the tail out (drift) and
// grip pulls it back. No random numbers anywhere: AI behaviour is fixed
// per car, which keeps races and screenshots reproducible.

const Car = (() => {
  const LENGTH = 36;
  const WIDTH = 19;
  const RADIUS = 16;
  const MAX_SPEED = 345;
  const ACCEL = 265;
  const BRAKE = 430;
  const REVERSE_MAX = 95;
  const GRIP = 8.5;
  const DRIFT_GRIP = 2.1;

  function makeCar(spec) {
    return {
      name: spec.name,
      color: spec.color,
      stripe: spec.stripe,
      number: spec.number,
      isPlayer: !!spec.isPlayer,
      x: spec.x, y: spec.y, angle: spec.angle,
      vx: 0, vy: 0,
      steer: 0,
      throttle: 0,
      brake: 0,
      handbrake: false,
      drifting: false,
      offTrack: false,
      scraping: false,
      speed: 0,
      u: spec.u || 0,
      totalU: spec.u || 0,
      prevU: spec.u || 0,
      dist: 0,
      prevDist: 0,
      startOffset: 0,
      nearIndex: Track.pointAt(spec.u || 0).index,
      nearDist: 0,
      lap: 0,
      gatesHit: 0,
      lapStartTime: 0,
      lastLapTime: 0,
      bestLapTime: 0,
      finished: false,
      finishTime: 0,
      position: 6,
      // AI tuning, fixed per car.
      aiTopSpeed: spec.aiTopSpeed || 0,
      aiLane: spec.aiLane || 0,
      aiLookahead: spec.aiLookahead || 150,
      aiSkill: spec.aiSkill || 1,
    };
  }

  function forwardSpeed(car) {
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    return car.vx * fx + car.vy * fy;
  }

  function stepPhysics(car, dt) {
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const px = -fy;
    const py = fx;
    let vFwd = car.vx * fx + car.vy * fy;
    let vLat = car.vx * px + car.vy * py;

    // Throttle / brake / reverse.
    if (car.throttle > 0) {
      const top = car.offTrack ? 150 : MAX_SPEED;
      if (vFwd < top) vFwd += ACCEL * car.throttle * dt;
    }
    if (car.brake > 0) {
      if (vFwd > 12) vFwd -= BRAKE * car.brake * dt;
      else if (vFwd > -REVERSE_MAX) vFwd -= ACCEL * 0.7 * car.brake * dt;
    }
    // Rolling drag and off-track drag.
    vFwd -= vFwd * (car.offTrack ? 0.55 : 0.12) * dt;
    if (Math.abs(vFwd) < 2 && car.throttle === 0 && car.brake === 0) vFwd = 0;

    // Steering: sharper at low speed, and sharper still while drifting.
    const speedRatio = Math.min(1, Math.abs(vFwd) / 120);
    const driftBoost = car.handbrake && Math.abs(vFwd) > 120 ? 1.55 : 1;
    const turnRate = 2.5 * driftBoost * speedRatio * (vFwd < 0 ? -1 : 1);
    car.angle += car.steer * turnRate * dt;

    // Lateral grip: low while the handbrake is down at speed (drift).
    const hardSteer = Math.abs(car.steer) > 0.85 && Math.abs(vFwd) > 210;
    car.drifting = car.handbrake || hardSteer;
    const grip = car.drifting ? DRIFT_GRIP : GRIP;
    vLat *= Math.exp(-grip * dt);
    if (car.drifting) vFwd *= Math.exp(-0.25 * dt);

    const nfx = Math.cos(car.angle);
    const nfy = Math.sin(car.angle);
    const npx = -nfy;
    const npy = nfx;
    car.vx = nfx * vFwd + npx * vLat;
    car.vy = nfy * vFwd + npy * vLat;
    car.x += car.vx * dt;
    car.y += car.vy * dt;
    car.speed = Math.hypot(car.vx, car.vy);
  }

  // Keep the car on the road: soft edge first, hard barrier at the wall.
  function stepTrack(car) {
    let near = Track.nearest(car.x, car.y, car.nearIndex);
    if (near.dist > 200) {
      // Lost the thread (a teleport or a scene placement): re-acquire
      // with a full scan instead of trusting the local window.
      near = Track.nearestFull(car.x, car.y);
    }
    car.nearIndex = near.index;
    car.nearDist = near.dist;
    const prevU = car.u;
    car.u = near.u;
    let du = car.u - prevU;
    if (du > Track.totalLength / 2) du -= Track.totalLength;
    if (du < -Track.totalLength / 2) du += Track.totalLength;
    car.prevU = prevU;
    car.totalU += du;
    car.prevDist = car.dist;
    car.dist += du;
    car.offTrack = near.dist > Track.HALF_WIDTH - 10;
    car.scraping = false;
    if (near.dist > Track.HALF_WIDTH + 4) {
      // Push back inside the barrier and kill the outward velocity.
      const dx = car.x - near.px;
      const dy = car.y - near.py;
      const d = Math.hypot(dx, dy) || 1;
      const over = near.dist - (Track.HALF_WIDTH + 4);
      car.x -= (dx / d) * over;
      car.y -= (dy / d) * over;
      const vn = car.vx * (dx / d) + car.vy * (dy / d);
      if (vn > 0) {
        car.vx -= (dx / d) * vn * 1.4;
        car.vy -= (dy / d) * vn * 1.4;
      }
      car.scraping = true;
      car.speed = Math.hypot(car.vx, car.vy);
    }
    return near;
  }

  // Simple circle-vs-circle bump between two cars.
  function collide(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    const min = RADIUS * 2 - 2;
    if (d >= min || d === 0) return 0;
    const nx = dx / d;
    const ny = dy / d;
    const overlap = (min - d) / 2;
    a.x -= nx * overlap;
    a.y -= ny * overlap;
    b.x += nx * overlap;
    b.y += ny * overlap;
    const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rel < 0) {
      const imp = -rel * 0.55;
      a.vx -= nx * imp;
      a.vy -= ny * imp;
      b.vx += nx * imp;
      b.vy += ny * imp;
      return -rel;
    }
    return 0;
  }

  // AI: chase a point up the centreline in its own lane, braking for
  // corners. A fixed per-car lane and top speed keep the field close.
  function driveAI(car, playerTotalU, dt) {
    const ahead = Track.pointAt(car.u + car.aiLookahead);
    const px = -Math.sin(ahead.angle);
    const py = Math.cos(ahead.angle);
    const tx = ahead.x + px * car.aiLane;
    const ty = ahead.y + py * car.aiLane;
    const want = Math.atan2(ty - car.y, tx - car.x);
    let diff = want - car.angle;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    car.steer = Math.max(-1, Math.min(1, diff * 2.4));
    car.handbrake = false;

    // Corner ahead? Ease off.
    const far = Track.pointAt(car.u + car.aiLookahead + 130);
    let turn = far.angle - ahead.angle;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    let top = car.aiTopSpeed;
    if (Math.abs(turn) > 0.35) top *= 0.62;
    else if (Math.abs(turn) > 0.18) top *= 0.8;

    // Rubber band: a car far behind the player gains a little, a car far
    // ahead loses a little, so the field stays close for a whole race.
    const gap = playerTotalU - car.totalU;
    if (gap > 260) top *= 1.07;
    else if (gap < -320) top *= 0.94;

    const fwd = forwardSpeed(car);
    if (fwd < top) {
      car.throttle = 1;
      car.brake = 0;
    } else {
      car.throttle = 0;
      car.brake = fwd > top + 40 ? 0.6 : 0;
    }
    void dt;
  }

  return {
    LENGTH, WIDTH, RADIUS, MAX_SPEED,
    makeCar, stepPhysics, stepTrack, collide, driveAI, forwardSpeed,
  };
})();
