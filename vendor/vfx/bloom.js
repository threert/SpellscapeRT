// ThreeRT VFX · Blossom Bow · https://vfx.threert.dev/blossom-bow
// Adapted by scripts/import-vfx.mjs using the public source pack listed in sources.json.

// gallery:stage/cast.ts
var castControls = [
  {
    id: "playRate",
    label: "Cast speed",
    min: 0.3,
    max: 1.8,
    step: 0.05,
    value: 1,
    unit: "×",
    live: true
  },
  {
    id: "haloGain",
    label: "Bloom strength",
    min: 0,
    max: 2,
    step: 0.05,
    value: 1,
    unit: "×",
    live: true
  }
];

// gallery:math.ts
import * as T from "three/webgpu";
var form = 0.15;
var nock = 0.82;
var draw = 1;
var full = 3.1;
var release = 3.5;
var land = 5.1;
var gather = 5.9;
var drop = 7.2;
var burst = 8.5;
var fade = 10.35;
var gone = 11.5;
var petalTime = (n) => 1.2 + 0.32 * n;
var openCount = (t) => Math.max(0, Math.min(6, Math.floor((t - 1.2 + 1e-8) / 0.32) + 1));
var rad = Math.PI / 180;
var tau = Math.PI * 2;
var { sin, cos, exp, abs, max, min, pow, sqrt } = Math;
var sat = (x) => min(1, max(0, x));
var mix = (a, b, t) => a + (b - a) * t;
var frac = (x) => x - Math.floor(x);
function smooth(a, b, t) {
  const k = sat((t - a) / (b - a));
  return k * k * (3 - 2 * k);
}
function bump(u, c, w) {
  const x = (u - c) / w;
  return exp(-x * x);
}
var spring = (k, bounce = 1) => k <= 0 ? 0 : 1 - exp(-5.2 * k) * cos(8.5 * k * bounce);
var f = Math.fround;
function hash(i, salt) {
  const u = f(i * f(12.9898) + salt * f(78.233));
  const x = f(sin(u)) * f(43758.5453);
  return f(x - Math.floor(f(x)));
}
var vec = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
var up = vec(0, 1);
var right = vec(1);
var scale = (v, s) => v.clone().multiplyScalar(s);
var sub = (a, b) => a.clone().sub(b);
var add = (a, b, s = 1) => a.clone().addScaledVector(b, s);
var linear = (a, x, b, y) => scale(a, x).addScaledVector(b, y);
var lerp = (a, b, t) => a.clone().lerp(b, t);
var orbit = (a, b, t) => linear(a, cos(t), b, sin(t));
var cross = (a, b) => vec().crossVectors(b, a);
var rotate = (v, axis, degrees) => v.clone().applyAxisAngle(axis, -degrees * rad);
function facing(p, tangent, eye, w) {
  const side = cross(tangent, sub(eye, p));
  const m = side.length();
  return m > 1e-5 ? side.multiplyScalar(w / m) : vec(0, w);
}
var white = [1, 0.86, 0.93, 1];
var blush = [1, 0.5, 0.76, 1];
var rose = [1, 0.22, 0.56, 1];
var magenta = [0.86, 0.06, 0.42, 1];
var deep = [0.34, 0.015, 0.17, 1];
var warm = [1, 0.9, 0.78, 1];
var light = (c, k = 1) => [c[0] * k, c[1] * k, c[2] * k, 0];
var solid = (c, a, k = 1) => [c[0] * k, c[1] * k, c[2] * k, a];
var tint = (c, d, t) => [
  mix(c[0], d[0], t),
  mix(c[1], d[1], t),
  mix(c[2], d[2], t),
  mix(c[3], d[3], t)
];
var Pose = class _Pose {
  a0;
  a1;
  a2;
  a3;
  helix;
  twist;
  cup;
  length;
  width;
  constructor(a0, a1, a2, a3, helix, twist = 0, cup = 0.25, length = 1, width = 1) {
    this.a0 = a0;
    this.a1 = a1;
    this.a2 = a2;
    this.a3 = a3;
    this.helix = helix;
    this.twist = twist;
    this.cup = cup;
    this.length = length;
    this.width = width;
  }
  mix(to, k) {
    return new _Pose(
      mix(this.a0, to.a0, k),
      mix(this.a1, to.a1, k),
      mix(this.a2, to.a2, k),
      mix(this.a3, to.a3, k),
      mix(this.helix, to.helix, k),
      mix(this.twist, to.twist, k),
      mix(this.cup, to.cup, k),
      mix(this.length, to.length, k),
      mix(this.width, to.width, k)
    );
  }
  unfurl(to, age, duration, lag) {
    const root = spring(age / duration, 0.82), body = spring((age - lag * 0.4) / duration, 0.84), end = spring((age - lag) / duration, 0.93);
    const p = this.mix(to, sat(body));
    p.a0 = mix(this.a0, to.a0, root);
    p.a1 = mix(this.a1, to.a1, body);
    p.a2 = mix(this.a2, to.a2, (body + end) * 0.5);
    p.a3 = mix(this.a3, to.a3, end);
    p.length = mix(this.length, to.length, sat(root));
    return p;
  }
  angle(v) {
    const x = sat(v) * 3, s = min(2, Math.floor(x)), u = x - s;
    const a = s === 0 ? 2 * this.a0 - this.a1 : s === 1 ? this.a0 : this.a1;
    const b = s === 0 ? this.a0 : s === 1 ? this.a1 : this.a2;
    const c = s === 0 ? this.a1 : s === 1 ? this.a2 : this.a3;
    const d = s === 0 ? this.a2 : s === 1 ? this.a3 : 2 * this.a3 - this.a2;
    return 0.5 * (2 * b + u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (-a + 3 * b - 3 * c + d))));
  }
};

// gallery:bow.ts
var leafPose = new Pose(26, 46, 60, 52, 0.25, 0.3, 0.32);
var closed = new Pose(3, 4, 4, 2, 1, 0, 0.6, 0.5, 0.2);
var open = new Pose(39, 74, 102, 82, 0.27, 0.26, 0.34);
var bud = new Pose(28, 66, 85, 72, 0.3, 0.24, 0.34);
var small = new Pose(24, 52, 66, 54, -0.22, -0.2, 0.36);
var flying = new Pose(120, 148, 160, 166, 0.5, 0.3, 0.45, 0.9, 0.8);
var headPose = new Pose(25, 9, -13, -17, 0.1, 0.13, 0.42);
var tipSize = 2.04;
function limbCurve(s) {
  const { flex, handle, bowUp, arrow: arrow2 } = s;
  const y = new Float32Array(33), z = new Float32Array(33);
  function trace(arc, save = false) {
    const hook = 112 * rad, step = 2.08 / 32, lead = 42 * rad * (1 + 0.34 * flex);
    let a = 0, b = 0;
    for (let j = 0; j < 32; j++) {
      const u = (j + 0.5) / 32, k = sat((u - 0.78) / 0.22);
      const phi = mix(-lead, arc, smooth(0, 0.78, u)) - hook * k * k;
      a += cos(phi) * step;
      b -= sin(phi) * step;
      if (save) {
        y[j + 1] = a;
        z[j + 1] = b;
      }
    }
    return b;
  }
  let lo = 5 * rad, hi = 150 * rad;
  for (let i = 0; i < 16; i++) {
    const mid = 0.5 * (lo + hi);
    if (trace(mid) > -0.08) lo = mid;
    else hi = mid;
  }
  trace(0.5 * (lo + hi), true);
  return (u, sign) => {
    const x = u * 32, i = min(31, max(0, Math.floor(x)));
    return add(handle, bowUp, sign * mix(y[i], y[i + 1], x - i)).addScaledVector(
      arrow2,
      mix(z[i], z[i + 1], x - i)
    );
  };
}
function bow(s) {
  const { t, handle, point, arrow: arrow2, string, bowSide, flex, petals, flow, eye } = s;
  const forming = smooth(form, nock, t), gone2 = smooth(4.2, 4.95, t);
  if (!forming || gone2 >= 1) return;
  const alive = 1 - gone2, peak = t >= full ? exp(-(t - full) * 3) : 0;
  const heat2 = 0.14 + 0.3 * (1 - forming) + 0.22 * peak + (t >= release ? 0.5 * exp(-(t - release) * 6) : 0);
  const col = solid(white, alive);
  s.bowHeart.set(add(point, arrow2, 0.35), 1.3, 0.9, t);
  const limb = limbCurve(s);
  const tangent = (u, sign) => sub(limb(u + 0.01, sign), limb(u - 0.01, sign)).normalize();
  const line = [], normals = [], widths2 = [], centres = [], half2 = [], faces = [];
  for (let l = 0; l < 2; l++) {
    const sign = l ? -1 : 1;
    for (let j = 0; j <= 32; j++) {
      const u = forming * j / 32;
      line[j] = limb(u, sign);
      normals[j] = cross(bowSide, tangent(u, sign)).normalize();
      widths2[j] = (0.082 * pow(1 - u, 0.9) + 0.015) * mix(0.6, 1, smooth(0, 0.1, u)) * (1 + 0.3 * bump(u, 0.17, 0.06) + 0.22 * bump(u, 0.8, 0.05)) * smooth(0, 0.06, forming - u) * (1 + 0.38 * smooth(0.015, 0.18, u));
    }
    for (let f2 = 0; f2 < 4; f2++) {
      const sx = f2 < 2 ? 1 : -1, sy = f2 === 0 || f2 === 3 ? 1 : -1;
      for (let j = 0; j <= 32; j++) {
        const ridge = add(line[j], normals[j], widths2[j] * sx), flank = add(line[j], bowSide, widths2[j] * 0.62 * sy);
        centres[j] = lerp(ridge, flank, 0.5);
        half2[j] = sub(flank, ridge).multiplyScalar(0.5);
        faces[j] = linear(normals[j], 0.62 * sx, bowSide, sy).normalize();
      }
      petals.blade(centres, half2, faces, forming, 3 + l + f2 * 2, heat2, col);
    }
    for (let k = 0; k < 3; k++) {
      const u = 0.3 + 0.19 * k;
      if (forming <= u) continue;
      const pop = spring((forming - u) / 0.2);
      const c = limb(u, sign), tan = tangent(u, sign);
      const inPlane = cross(bowSide, tan).normalize().multiplyScalar(sign);
      const len = (0.59 - 0.34 * u) * pop * (1 + 0.07 * peak);
      const lean = linear(inPlane, 0.58, bowSide, sign * (k === 1 ? -0.82 : 0.82)).normalize();
      petals.petal(
        c,
        tan,
        lean,
        0.03,
        len,
        len * 0.22,
        leafPose,
        0.1,
        12,
        6,
        11 + k + l * 7,
        heat2 + 0.1,
        0.82,
        gone2,
        0.5,
        0,
        col,
        -28,
        0.09,
        2 * t + k,
        0,
        0.21
      );
    }
    if (forming > 0.97) {
      const c = limb(1, sign), tan = sub(c, limb(0.98, sign)).normalize(), x = cross(bowSide, tan).normalize();
      const pose = closed.mix(bud, 0.22 + 0.78 * spring((t - full) / 0.4));
      for (let k = 0; k < 5; k++) {
        const lean = rotate(x, tan, 72 * k + 20);
        petals.petal(
          c,
          tan,
          lean,
          0.01,
          0.3,
          0.086,
          pose,
          0,
          10,
          6,
          51 + k + l * 9,
          heat2 * 0.5 + 0.3 * peak,
          0.9,
          gone2,
          0.7,
          0,
          col
        );
      }
      s.halo(c, 0.121 + 0.068 * peak, light(rose, alive * (0.46 + 0.29 * peak)), 2.4, 0.12);
    }
    flow.beginStrip();
    let prev = handle;
    for (let j = 0; j <= 30; j++) {
      const u = forming * j / 30, c = limb(u, sign), tan = tangent(u, sign);
      const inPlane = cross(bowSide, tan).normalize(), a = u * 13 + sign * 0.7 + t * 0.5;
      const r = (0.14 * (1 - u) + 0.032 + 0.036 * flex * sin(u * Math.PI)) * smooth(0.06, 0.16, u);
      const p = add(c, orbit(inPlane, bowSide, a), r);
      const along = !j ? tan : sub(p, prev).normalize();
      flow.row(
        p,
        facing(p, along, eye, 0.019),
        mix(0.36, 0.84, j / 30),
        2 + l * 3,
        t * 1.2,
        [0, 6, 1.27 * alive * (1 - 0.37 * u), 0.42],
        light(rose, alive)
      );
      prev = p;
    }
    flow.endStrip();
    if (forming < 1) s.halo(limb(forming, sign), 0.11, light(blush, 0.8), 2.4, 0.25);
  }
  s.halo(
    handle,
    0.16 + 0.06 * peak,
    light(tint(rose, warm, 0.4), (0.4 + 0.25 * peak) * alive),
    2.2,
    0.25,
    1.2
  );
  const strung = smooth(0.9, 1, forming) * alive;
  if (strung <= 0) return;
  const top = limb(1, 1), bottom = limb(1, -1), tense = t < release ? flex * strung : 0;
  for (let pass = 0; pass < (tense > 0.05 ? 3 : 2); pass++) {
    flow.beginStrip();
    const rows = pass === 2 ? 16 : 8;
    for (let j = 0; j <= rows; j++) {
      const k = j / rows, u = mix(0.36, 0.84, k);
      const p = k < 0.5 ? lerp(top, string, k * 2) : lerp(string, bottom, k * 2 - 1);
      const along = k < 0.5 ? sub(string, top) : sub(bottom, string);
      if (!pass)
        flow.row(p, facing(p, along, eye, 0.022), u, 9, 0, [0, 1, 0.5 * strung, 0], light(rose, strung));
      else if (pass === 1)
        flow.row(
          p,
          facing(p, along, eye, 85e-4),
          u,
          9,
          0,
          [0, 1, (1.7 + 0.8 * flex) * strung, 1],
          light(white, strung)
        );
      else {
        p.addScaledVector(bowSide, sin(t * 120 + k * 31) * 4e-3 * tense * sin(Math.PI * k));
        flow.row(
          p,
          facing(p, along, eye, 0.02),
          u,
          10,
          t * 9 * (k < 0.5 ? 1 : -1),
          [0.62, 22, 2.4 * tense, 1],
          light(white, tense)
        );
      }
    }
    flow.endStrip();
  }
  if (tense > 0.05) {
    const glint = 0.6 + 0.4 * sin(t * 37);
    s.billboard(
      s.glow,
      string,
      0.24 * glint,
      0.24 * glint,
      1,
      0,
      [70, 2, 0.5, 0.9 * tense],
      light(blush, tense),
      0.6
    );
    s.halo(top, 0.07, light(white, 0.6 * tense * glint), 2.6, 0.4, 1.2);
    s.halo(bottom, 0.07, light(white, 0.6 * tense * glint), 2.6, 0.4, 1.2);
  }
}
function arrow(s) {
  const { t, string, point, eye, petals, flow } = s;
  if (t < nock || t >= land) return;
  const formed = smooth(nock, draw, t), held = t < release;
  const dir = held ? s.arrow : s.velocity;
  const head = held ? lerp(string, point, formed) : s.projectile;
  const tail = held ? string : add(head, dir, -mix(1.14, 2.32, smooth(release, release + 0.16, t)));
  const glow = held ? 0.35 + 0.65 * s.opened / 6 + (t >= full ? 0.6 : 0) : 1.5;
  if (head.distanceToSquared(tail) < 1e-4) return;
  for (let pass = 0; pass < 2; pass++) {
    flow.beginStrip();
    const count = pass ? 2 : 6;
    for (let j = 0; j <= count; j++) {
      const u = j / count, p = lerp(tail, head, u);
      if (!pass)
        flow.row(
          p,
          facing(p, dir, eye, 0.041 + 0.021 * glow),
          mix(0.2, 0.9, u),
          21,
          t * 5,
          [0.12, 7, 0.67 + 0.19 * glow, 0.13],
          light(rose)
        );
      else
        flow.row(
          p,
          facing(p, dir, eye, 0.013 + 5e-3 * glow),
          mix(0.4, 0.8, u),
          22,
          0,
          [0, 1, 1.37 + 0.32 * glow, 1],
          light(white)
        );
    }
    flow.endStrip();
  }
  const x = cross(dir, abs(dir.y) < 0.95 ? up : s.side).normalize(), spear = formed * (1 - smooth(land - 0.15, land, t));
  for (let k = 0; k < 3; k++) {
    const lean = rotate(x, dir, 120 * k + t * 90);
    petals.petal(
      add(head, dir, -0.056),
      dir,
      lean,
      4e-3,
      0.63 * spear,
      0.082 * spear,
      headPose,
      0,
      12,
      6,
      61 + k,
      0.2 * glow,
      0.9,
      0,
      0.8,
      0,
      white
    );
    petals.petal(
      add(tail, dir, 0.08),
      scale(dir, -1),
      lean,
      6e-3,
      0.35 * formed,
      0.072 * formed,
      leafPose,
      0,
      10,
      4,
      65 + k,
      0.2,
      0.85,
      0,
      0.5,
      0,
      white
    );
    const binormal = cross(dir, lean);
    flow.beginStrip();
    for (let j = 0; j <= 18; j++) {
      const u = j / 18, a = 6.4 * u - 3.9 * t;
      const p = lerp(tail, head, u).addScaledVector(
        orbit(lean, binormal, a),
        0.086 * sin(Math.PI * u) * formed
      );
      flow.row(
        p,
        facing(p, dir, eye, 0.012),
        u,
        53 + k,
        2.5 * t,
        [0.16, 5, (0.42 + 0.26 * glow) * formed, 0.22],
        light(k ? rose : warm)
      );
    }
    flow.endStrip();
  }
}
function tipFlower(s) {
  const { t, opened, petals, glow, view } = s;
  if (t < draw || t > land + 0.45) return;
  const origin = t < release ? s.point : t < land ? s.projectile : add(s.target, up, 0.3);
  const axis = t < release ? s.arrow : t < land ? s.velocity : vec(0, -1);
  const x = cross(axis, abs(axis.y) < 0.95 ? up : s.side).normalize();
  const fly = smooth(release, release + 0.14, t), shatter = smooth(land, land + 0.4, t);
  const peak = t >= full ? exp(-(t - full) * 2.6) : 0;
  const spin = 16 * t + 64 * exp(-(t - draw) * 1.8) + (t > release ? (t - release) * 480 * fly : 0);
  const size2 = mix(tipSize, 1.46, fly) * (s.host.params.budSize ?? 1);
  s.bowHeart.set(add(origin, axis, 0.35), size2, 0.8 + 0.1 * opened, t);
  const col = solid(white, 1 - smooth(land + 0.2, land + 0.45, t));
  let pulse = 0;
  for (let i = 0; i < opened; i++) {
    const age = t - petalTime(i), h = hash(i, 5), phase = age * (3.5 + h) + 2.4 * i;
    const heat2 = 0.44 * exp(-age * 4.5) + 0.14 * peak;
    let pose = closed.unfurl(open, age, 0.58 + h * 0.11, 0.1 + 0.045 * h);
    const free = smooth(0.07, 0.28, age);
    pose.a2 += 4 * sin(phase) * free;
    pose.a3 += (12 * (h - 0.5) + 9 * sin(phase - 0.95)) * free;
    pose.helix += 0.1 * (hash(i, 6) - 0.5);
    if (fly > 0) pose = pose.mix(flying, fly);
    const len = size2 * (0.9 + 0.2 * hash(i, 3)), lean = rotate(x, axis, 60 * i + spin);
    petals.petal(
      origin,
      axis,
      lean,
      0.04,
      len,
      len * 0.298,
      pose,
      0.12,
      28,
      12,
      i + 1,
      heat2,
      0.98,
      shatter,
      0.3,
      -1,
      col,
      -24 * free * (1 - fly),
      0.075 * free,
      phase,
      0,
      0.24 * free
    );
    pulse = max(pulse, exp(-age * 5));
  }
  if (t >= full) {
    for (let i = 0; i < 6; i++) {
      const age = t - full - hash(i, 73) * 0.085;
      if (age <= 0) continue;
      let pose = closed.unfurl(small, age, 0.46, 0.08);
      if (fly > 0) pose = pose.mix(flying, fly);
      const lean = rotate(x, axis, 60 * i + 30 + spin);
      petals.petal(
        origin,
        axis,
        lean,
        0.025,
        size2 * 0.5,
        size2 * 0.118,
        pose,
        0,
        18,
        8,
        i + 71,
        0.1 + 0.22 * peak,
        0.96,
        shatter,
        0.85,
        -1,
        col,
        -14,
        0.08,
        age * 4 + i * 1.9,
        0,
        0.2
      );
    }
  }
  if (!opened || shatter >= 1) return;
  const amount = opened / 6, vis = 1 - shatter;
  s.filigree(
    origin,
    axis,
    x,
    size2 * 0.44,
    spin * rad,
    smooth(1.2, 2.28, t) * vis * (1 - fly) * (0.57 + 0.21 * peak),
    12
  );
  s.halo(
    origin,
    size2 * (0.53 + 0.38 * amount) * (1 + 0.15 * pulse + 0.12 * peak),
    light(tint(magenta, rose, 0.26), (0.41 + 0.18 * pulse + 0.11 * peak) * vis),
    2.2,
    0
  );
  if (t < release)
    s.sprite(
      s.back,
      origin,
      size2 * 1.6,
      1,
      light(rose, (0.25 + 0.24 * peak) * amount),
      0,
      0,
      1,
      -spin * rad,
      0.17
    );
  s.halo(
    origin,
    (0.088 + 0.045 * amount) * (1 + 0.3 * pulse + 0.4 * peak),
    light(white, 0.9 * vis),
    2.6,
    0.5,
    1.1
  );
  const star = (0.26 + 0.2 * amount) * (1 + pulse * 0.25 + 0.4 * peak);
  s.billboard(
    glow,
    origin,
    star,
    star,
    1,
    0,
    [60, 3, 0.3, 0.32 + 0.2 * peak],
    light(blush, vis),
    0.35 + t * 0.2
  );
  if (t < release) {
    for (let k = 0; k < 3; k++) {
      const show = smooth(0, 0.35, t - (draw + 0.15 + 0.5 * k));
      if (show <= 0) continue;
      const tilt = (58 + 9 * k) * rad, turn = 40 * k + t * (14 + 6 * k);
      const e1 = rotate(x, axis, turn + 25);
      const e2 = linear(cross(axis, e1), cos(tilt), axis, sin(tilt));
      const r = size2 * (0.99 + 0.103 * k) * (1 + 0.04 * pulse + 0.05 * peak);
      glow.quad(
        origin,
        scale(e1, r),
        scale(e2, r),
        2,
        k * 0.31 + t * (0.19 + 0.04 * k),
        [0.93, 42e-4, 0, 0],
        light(k === 1 ? rose : magenta, show * (0.29 + 0.14 * peak + 0.12 * pulse))
      );
    }
    if (t >= full) {
      const f2 = smooth(full, full + 0.12, t), on = add(s.arrow, view, -s.arrow.dot(view)).normalize();
      glow.quad(
        add(origin, on, -0.6),
        scale(on, 6.5 * f2),
        scale(cross(view, on), 0.22),
        1,
        0,
        [40, 2, 0.06, 0.78],
        light(blush, f2)
      );
    }
  }
  s.lamp(
    s.lightA,
    add(origin, axis, 0.15).addScaledVector(view, -0.2),
    tint(magenta, rose, 0.75),
    9 + 8 * amount,
    (3.25 + 8.35 * amount + 3.2 * peak + 2.52 * pulse) * vis
  );
}
function mantle(s, amount, off) {
  const { t, mantleAspect: aspect, fov, right: right2, sky, eye, view, flow } = s;
  const gain = smooth(draw - 0.025, draw + 0.36, t) * off * (0.71 + 0.39 * amount);
  if (gain < 2e-3) return;
  const height = Math.tan(fov * rad * 0.5);
  const pace = 0.57 * (t - draw) + 0.41 * smooth(full - 0.7, release + 0.15, t);
  for (let i = 0; i < 6; i++) {
    const seed2 = hash(i, 620), phase = seed2 * tau;
    const begin = i * tau / 6 + pace + 0.19 * sin(t + phase);
    const span = 1.94 + 0.42 * seed2;
    const color = tint([0.55, 0.024, 0.36, 1], [1, 0.13, 0.36, 1], seed2);
    flow.beginStrip();
    for (let j = 0; j <= 50; j++) {
      const u = j / 50, a = begin + span * u;
      const x = cos(a), y = sin(a);
      const ripple = sin(3.4 * a + phase - 3 * t + 0.48 * cos(7 * u + t)), taper = sat(sin(Math.PI * u));
      const radius2 = 1.19 - 0.445 * u + 0.104 * ripple + 0.026 * sin(12 * u + phase - 3.7 * t) + 0.16 * (1 - off) + 0.055 * cos(phase + t * 1.56);
      const depth = 0.68 + 0.47 * seed2 + 0.19 * ripple;
      const outline = pow(pow(abs(x), 2.6) + pow(abs(y), 2.6), -1 / 2.6);
      const radial = linear(right2, aspect * x, sky, y).multiplyScalar(depth * height * outline);
      const p = add(eye, view, depth).addScaledVector(radial, radius2);
      const width = (0.108 + 0.056 * seed2 + 0.037 * ripple) * (0.19 + 0.81 * taper);
      flow.row(
        p,
        scale(radial, width),
        u,
        i + seed2,
        t * (1.22 + 0.32 * seed2),
        [0, -50, gain * taper, amount],
        color
      );
    }
    flow.endStrip();
  }
}
function charge(s) {
  const { t, opened, point, arrow: arrow2, bowUp, bowSide, string, flow, eye, base, front } = s;
  if (t < draw - 0.05 || t > release + 0.75) return;
  const charging = smooth(draw - 0.035, draw + 0.34, t) * (0.65 + 0.35 * opened / 6);
  const off = 1 - smooth(release, release + 0.18, t), amount = charging * off;
  mantle(s, charging, off);
  s.vortex(
    add(point, arrow2, -0.45),
    arrow2,
    bowUp,
    9,
    t,
    4.4,
    3.8,
    0.6,
    0.24,
    amount * 1.08,
    7,
    0.8,
    light(magenta, 1.17),
    light(rose, 1.15),
    -0.06,
    0.4,
    0.31,
    -21.5
  );
  s.vortex(
    add(point, arrow2, -0.45),
    arrow2,
    bowUp,
    6,
    t + 3.1,
    3.3,
    2.4,
    0.9,
    0.023,
    amount,
    17,
    1.2,
    solid(blush, 0.6),
    solid(rose, 0.6),
    0.2,
    0.3,
    0.25
  );
  s.vortex(
    add(point, arrow2, -0.3),
    arrow2,
    bowUp,
    7,
    t * 0.9 + 1.3,
    4.4,
    3.75,
    0.51,
    0.43,
    amount * 1.07,
    27,
    0.56,
    solid(tint(deep, rose, 0.27), 0.61, 1.83),
    solid(magenta, 0.64, 1.46),
    -0.117,
    0.56,
    0.56,
    -11.2
  );
  const wake = smooth(draw + 0.9, full, t) * off;
  if (wake > 0) {
    for (let i = 0; i < 12; i++) {
      const h1 = hash(i, 41), h2 = hash(i, 42), h3 = hash(i, 43);
      const a2 = h1 * tau, length = (2.6 + 3.2 * h2) * wake, spread2 = 0.3 + 0.95 * h3;
      const fan = linear(bowUp, sin(a2), bowSide, cos(a2) * 0.45);
      flow.beginStrip();
      let prev = point;
      for (let j = 0; j <= 12; j++) {
        const k2 = j / 12, u = 1 - k2;
        const wave = sin(u * 7 - t * (4 + 2 * h3) + h1 * 20) * 0.18 * u;
        const p = add(string, arrow2, -(0.1 + u * length)).addScaledVector(fan, spread2 * pow(u, 1.35) + wave);
        const along = !j ? arrow2 : sub(p, prev);
        const visible = wake * smooth(1.1, 2.8, eye.distanceTo(p));
        flow.row(
          p,
          facing(p, along, eye, (0.1 + 0.16 * h2) * (0.5 + 0.5 * u)),
          k2,
          40 + i,
          -t * 3.5 + h1 * 7,
          [0.15, -40, visible * 0.75, 0.32],
          solid(i % 3 ? magenta : rose, 0.7 * visible)
        );
        prev = p;
      }
      flow.endStrip();
    }
  }
  const near = 1 - sat((s.height - 1) / 2.5);
  if (near > 0 && amount > 0) {
    const lit = amount * near, anchor = add(base, front, 0.9);
    s.floor(
      add(base, up, 0.04),
      8.5,
      5,
      0.37,
      [t * 1.8, 0, 0, 0.4 * smooth(full - 0.3, full, t)],
      light(tint(magenta, rose, 0.4), 0.7 * lit)
    );
    s.floor(add(anchor, up, 0.05), 9, 10, 0, [0, 0.15, 1, 0], light(rose, (0.32 + 0.07 * opened) * lit));
    s.groundFlow(
      anchor,
      14,
      t,
      9,
      0.7,
      0.45,
      0.2,
      lit,
      81,
      0.75,
      solid(magenta, 0.7, 1.1),
      solid(deep, 0.6, 1.8),
      0.25
    );
  }
  if (t < release) return;
  const { burstAt, launch, aim, glow } = s;
  const a = t - release, k = a / 0.25;
  if (a < 0.7) {
    const q = a / 0.7, grow = 1 - exp(-a * 8);
    s.halo(burstAt, 0.45 + 1.2 * grow, light(tint(rose, warm, 0.35), (1 - q) ** 2 * 0.8), 2.4, 0.16, 1.4);
    s.billboard(
      glow,
      burstAt,
      0.4 + 1.4 * grow,
      0.4 + 1.4 * grow,
      2,
      0.7,
      [0.9, 0.02, 0, 0.08],
      light(rose, (1 - q) * 0.6)
    );
    s.billboard(
      glow,
      burstAt,
      0.9 + 1.7 * grow,
      0.9 + 1.7 * grow,
      6,
      0.19,
      [a * 2, 0.58, 1, 0],
      light(rose, (1 - q) ** 2 * 0.55),
      a
    );
    if (near > 0) {
      const foot = add(base, front, 0.5).addScaledVector(up, 0.06);
      s.floor(
        foot,
        11,
        9,
        0.4,
        [0.5, 0.12 + 0.85 * grow, 1.4 * (1 - q) ** 2, 0],
        light(tint(rose, warm, 0.3), near)
      );
      s.floor(add(foot, front, 3.5), 6, 0, 0, [2.2, 0.2, 1, 0], light(rose, 0.55 * (1 - q) * near));
    }
  }
  if (k < 1) {
    const r = 0.4 + 3.2 * (1 - (1 - k) ** 2);
    glow.quad(
      add(launch, aim, 0.3 + 1.5 * k),
      scale(bowUp, r),
      scale(bowSide, r),
      2,
      0.2,
      [0.9, 0.04 * (1 - k), 0, 0.1],
      light(rose, 1 - k)
    );
    s.halo(launch, 0.6 + 1.3 * k, light(rose, (1 - k) * 0.8), 2, 0.18);
  }
}
function flight(s) {
  const { t, flow, eye, side, projectile } = s;
  if (t < release || t > land + 0.75) return;
  const k = s.flight(t), after = max(0, t - land) / 0.75, head = min(1, k);
  const tail = mix(min(max(0, k - 0.38), head * 0.25 * smooth(0.5, 1, k)), 1, after * after);
  if (tail >= head) return;
  const gain = 1 - smooth(0.36, 1, after);
  const trail = s.host.params.arrowTrail ?? 1;
  for (let pass = 0; pass < 5; pass++) {
    flow.beginStrip();
    let prev = s.path(tail);
    for (let j = 0; j <= 64; j++) {
      const u = j / 64, v = mix(tail, head, u);
      const c = s.path(v), dir = s.direction(v);
      if (pass === 0) {
        const width = 1.15 * mix(0.45, 1, min(1, (head - tail) * 5)) * (1 - 0.7 * after) * trail;
        flow.row(
          c,
          facing(c, dir, eye, width),
          u,
          80,
          t * 4,
          [0.12, -30, 0.92 * gain, 0.43],
          solid(rose, 0.8 * gain)
        );
      } else if (pass === 1) {
        const width = (0.07 * u + 0.03) * (1 - 0.7 * after) * trail;
        flow.row(
          c,
          facing(c, dir, eye, width),
          mix(0.3, 0.84, u),
          81,
          t * 4,
          [0, 1, 0.96 * gain * smooth(0, 0.18, u), 0.62],
          light(blush)
        );
      } else if (pass === 2) {
        const width = (0.5 + 0.55 * (1 - u)) * (1 - 0.6 * after) * trail;
        flow.row(
          c,
          facing(c, dir, eye, width),
          u,
          83,
          t * 6,
          [0.05, -22.5, 0.65 * gain, 0.15],
          light(magenta, 0.85)
        );
      } else {
        const strand = pass - 3, n1 = cross(dir, side).normalize(), n2 = cross(dir, n1);
        const a = v * 40 + strand * Math.PI, r = (0.12 + 0.9 * (1 - u) * min(1, (head - v) * 6)) * (1 - 0.5 * after) * trail;
        const p = add(c, orbit(n1, n2, a), r);
        const along = !j ? dir : sub(p, prev);
        flow.row(
          p,
          facing(p, along, eye, 0.055 * (0.4 + u) * trail),
          mix(0.15, 1, u),
          84 + strand,
          t * 3,
          [0.15, 6, 0.75 * gain, 0.3],
          light(strand ? magenta : blush)
        );
        prev = p;
      }
    }
    flow.endStrip();
  }
  if (t < land) {
    s.halo(projectile, 1.4, light(magenta, 0.4), 1.8, 0);
    s.halo(projectile, 0.32, light(white), 2.4, 0.4, 1.1);
    s.lamp(s.lightA, projectile, rose, 16, 7);
  }
}
function drawBow(s) {
  if (s.t >= land + 0.75) return;
  bow(s);
  arrow(s);
  tipFlower(s);
  charge(s);
  flight(s);
}

// gallery:strike.ts
function fleck(k) {
  const n = Math.imul(k, 747796405) + 2891336453 >>> 0;
  return (Math.imul(n ^ n >>> 16, 2246822519) & 65535) / 65536;
}
var hitRadius = 14;
var hitLife = 0.82;
function drawStrike(s, age) {
  if (age < 0 || age >= hitLife) return;
  const { target, eye, sky, back } = s;
  const view = sub(eye, target), dist = view.length();
  if (dist < 0.68 || view.dot(s.view) > hitRadius) return;
  view.normalize();
  const right2 = cross(sky, view).normalize(), vertical = cross(view, right2);
  const u = max(0, age / hitLife), fade2 = 1 - u, flash = exp(-8.4 * u);
  const size2 = 3.2 * (0.51 + 0.49 * flash);
  const o = add(target, view, min(0.23, 0.016 * dist));
  back.quad(
    o,
    scale(right2, size2),
    scale(vertical, size2),
    21,
    0,
    [0, 0, 0, 0],
    light([1, 0.6392, 0.7976, 1], flash * fade2 * 3.7)
  );
  for (let j = 0; j < 23; j++) {
    const id = 17 + j * 37, h = fleck(id), g = fleck(id + 1);
    const spin = j * 2.4 + g * 0.71 + u * 2.7, x = cos(spin), z = sin(spin);
    const r = (0.46 + 0.52 * h) * u * (2 - u) * hitRadius;
    const at = add(target, vec(x, 0, -z), r).addScaledVector(up, hitRadius * u * (g + 0.25));
    const axis = linear(right2, x, vertical, z), normal = linear(vertical, x, right2, -z);
    const color = light([1, 0.18, 0.54, 1], (1.1 + g * 5.3) * fade2 * fade2 * 1.7);
    back.quad(at, axis.multiplyScalar(0.48), normal.multiplyScalar(0.26), 22, 0, [0, 0, 0, 0], color);
  }
}

// gallery:flower.ts
var counts = [19, 16, 13, 9, 12];
var lengths = [8.5, 7.2, 5.8, 3.8, 12];
var widths = [0.7, 0.62, 0.54, 0.44, 0.2];
var heat = [0, 0.3, 0.6, 1, 0.15];
var turns = [0, 0.5, 0.25, 0.75, 0.4];
var sprout = new Pose(8, 6, 4, 2, 0.5, 0, 0.4, 0.15, 0.5);
var spread = [
  new Pose(34, 70, 89, 92, 0.16, 0, 0.38, 1.62, 2.2),
  new Pose(27, 52, 74, 78, -0.16, 0, 0.4, 1.7, 2.23),
  new Pose(18, 38, 56, 49, 0.18, 0, 0.43, 1.78, 2.3),
  new Pose(11, 24, 32, 15, -0.15, 0, 0.45, 1.96, 2.08),
  new Pose(52, 78, 91, 78, 0.25, 0, 0.22, 1.16, 1.28)
];
var bud2 = [
  new Pose(88, 25, -38, -96, 0.55, 0, 0.22, 1, 0.36),
  new Pose(88, 25, -38, -96, -0.6, 0, 0.22, 1, 0.36),
  new Pose(86, 24, -38, -94, 0.5, 0, 0.22, 1, 0.5),
  new Pose(80, 22, -36, -90, -0.4, 0, 0.25, 1, 0.7),
  new Pose(88, 25, -38, -100, 1.1, 0, 0.2, 1, 1)
];
var droplet = [
  new Pose(72, 4, -24, -10, 0.55, 0, 0.2, 0.95, 0.44),
  new Pose(71, 4, -24, -10, 0.6, 0, 0.2, 0.95, 0.44),
  new Pose(70, 4, -23, -10, 0.5, 0, 0.2, 0.95, 0.54),
  new Pose(64, 4, -21, -9, 0.45, 0, 0.22, 0.95, 0.7),
  new Pose(72, 4, -24, -10, 0.8, 0, 0.2, 0.95, 0.9)
];
var crown = [
  new Pose(29, 60, 88, 105, 0.1, 0, 0.55, 2.28, 3.4),
  new Pose(22, 46, 68, 86, -0.12, 0, 0.55, 2.58, 3.3),
  new Pose(14, 28, 42, 52, 0.12, 0, 0.6, 2.86, 3.32),
  new Pose(10, 20, 26, 10, -0.12, 0, 0.65, 2.98, 3.14),
  new Pose(52, 74, 86, 92, 0.22, 0, 0.15, 1.68, 2)
];
function drawPetals(s, age, b, charging, gathering, late, erode) {
  const { t, target, side, giant } = s;
  const origin = add(target, up, 0.25), open2 = b >= 0;
  const { params } = s.host;
  const spin = (8 * age + 50 * gathering + 230 * charging ** 2 + (open2 ? 12 * b : 0)) * (params.flowerSpin ?? 1);
  const density = min(1, max(0.4, (params.petalDensity ?? 100) / 100));
  const tremble = open2 ? 0 : charging;
  const heatAll = 0.3 * exp(-age * 5) + (open2 ? 0.5 * exp(-b * 5) : charging ** 2 * 0.12);
  const color = tint([1, 1, 1, 1], [0.66, 0.22, 0.3, 1], smooth(fade - 0.5, fade + 0.45, t));
  const shrink = 1 - 0.07 * tremble;
  for (let l = 0; l < 5; l++) {
    const n = l === 4 ? 2 * Math.round(counts[l] * density / 2) : Math.round(counts[l] * density);
    for (let p = 0; p < n; p++) {
      if (l === 4 && open2 && (p & 1) === 1) continue;
      const id = l * 31 + p, h = hash(id, 1), h2 = hash(id, 2), h3 = hash(id, 3);
      const time = age - 0.065 * h - 0.027 * l;
      const kOpen = smooth(0, 0.21, time);
      const kBud = smooth(0.75 + 0.05 * l + 0.15 * h, 1.7 + 0.1 * h, age);
      const kDrop = smooth(1.75, 2.4, age);
      const wait = (l < 4 ? (3 - l) * 0.054 : 0.21) + 0.074 * h;
      const kb = smooth(0, 0.23, b - wait);
      const first = kOpen * (1 - kBud), free = max(first, kb);
      let pose = sprout.unfurl(spread[l], time, 0.64 + 0.08 * h2, 0.08 + 0.04 * h3);
      if (kBud > 0) pose = pose.mix(bud2[l], kBud);
      if (kDrop > 0) pose = pose.mix(droplet[l], kDrop);
      if (tremble > 0) {
        pose.helix += 0.18 * tremble * Math.sign(pose.helix);
        pose.a1 += sin(t * 43 + h * 9) * 1.3 * tremble;
      }
      if (kb > 0) {
        const folded = pose.length;
        pose = pose.unfurl(crown[l], b - wait, 0.72 + h2 * 0.09, 0.105 + h3 * 0.06);
        pose.length = mix(folded, crown[l].length, smooth(0, 0.34, b - wait));
        pose.twist += (h - 0.5) * 0.62 * kb;
        pose.a3 += (h2 - 0.5) * 26 * kb;
        pose.a1 += (h - 0.5) * 12 * kb;
        pose.a2 += (h2 - 0.5) * 14 * kb;
        pose.length *= 1 + ((h3 - 0.5) * 0.21 + 0.018 * late) * kb;
        pose.helix += (h - 0.5) * 0.26 * kb;
        pose.cup += (h3 - 0.5) * 0.2 * kb;
        pose.a2 += (l < 2 ? 5 : 2) * late;
        pose.a3 += (l < 2 ? 8 + 10 * h : l === 3 ? -10 : 4) * late;
      } else {
        pose.a2 += (h - 0.5) * 16 * first;
        pose.a3 += (h2 - 0.5) * 30 * first;
        pose.twist += (h3 - 0.5) * 1.1 * first;
        pose.length *= 1 + (h2 - 0.5) * 0.4 * first;
        pose.helix += (h3 - 0.5) * 0.3 * first;
      }
      const angle = (p + turns[l] + (h2 - 0.5) * free * 0.27) / n * 360 + spin * (l % 2 ? 0.8 : 1);
      const lean = rotate(side, up, angle);
      const budK = kBud * (1 - kb);
      const temperature = heatAll * (0.7 + 0.6 * h) + 0.05 * budK;
      if (budK > 0) {
        pose.width *= 1 + (h3 - 0.35) * 0.9 * budK;
        pose.helix += (h - 0.5) * 0.5 * budK;
        pose.a1 += (h2 - 0.5) * 12 * budK;
      }
      const stray = h > 0.72 && l !== 3 ? budK * (1 - 0.75 * kDrop) : 0;
      if (stray > 0) {
        pose.a3 += 150 * stray;
        pose.a2 += 36 * stray;
        pose.length *= 1 + 0.2 * stray;
      }
      if (l < 4) {
        pose.width *= 1 + free * ((l < 2 ? 0.19 : 0.34) + (h2 - 0.5) * 0.26);
        pose.cup += (0.016 + 0.071 * h) * free;
        pose.twist += (p & 1 ? -0.28 : 0.38) * free;
        pose.a2 += (l === 0 ? 5.8 : l === 1 ? -2.5 : 0) * kb;
        pose.a3 += (h3 - 0.5) * 19 * free;
      }
      const strap = l === 4 ? 0.3 : mix(1, mix(0.27 + 0.19 * h3, 0.31 + 0.19 * h3, kb), free);
      const hookOpen = l < 2 ? 30 + 50 * h2 : l === 2 ? 20 + 40 * h2 : -(25 + 35 * h2);
      const hook = l === 4 ? 30 * free : mix(-(25 + 50 * h2) * first, hookOpen, kb);
      const sway = l === 4 ? 0.3 + 0.3 * free : (h - 0.5) * mix(0.7, 0.3, kb) * free + 0.45 * stray;
      const phase = h * 9 + age * (l === 4 ? 3.4 : 1.8 + 0.8 * h3);
      pose.a2 += 3.8 * free * sin(phase);
      pose.a3 += 9.5 * free * sin(phase - 1.05);
      pose.length *= mix(1, params.petalLength ?? 1, free);
      giant.petal(
        origin,
        up,
        lean,
        (0.32 + 0.7 * kb) * shrink,
        lengths[l] * shrink,
        widths[l] * shrink,
        pose,
        strap,
        26,
        l === 4 ? 4 : 8,
        id + 0.5,
        temperature,
        1,
        erode,
        heat[l],
        1 + budK,
        color,
        hook,
        sway,
        phase,
        0.7 * budK,
        0.22 * free + 0.045 * budK,
        0.36
      );
    }
  }
}
function drawFlower(s) {
  const { t, target, side, front, eye, view, right: right2, sky, back, glow, veil: veil2, flow } = s;
  if (t < land || t >= gone) return;
  const age = t - land, b = t - burst, open2 = b >= 0;
  const charge2 = smooth(drop, burst, t), close = smooth(gather, drop, t);
  const erode = smooth(fade, gone, t), alive = 1 - erode;
  const late = open2 ? smooth(0.3, fade - burst, b) : 0;
  const appear = smooth(0, 0.2, age), early = smooth(0, 0.32, age) * (1 - close), opened = smooth(0, 0.42, b);
  const heart = add(target, up, mix(1.5, 2.3, close) + 1.75 * early + 2.35 * opened);
  const power2 = alive * (open2 ? 1.25 * (1 - 0.45 * late) + 3.2 * exp(-b * 2.2) : mix(
    0.94 + 1.1 * exp(-age * 3),
    0.95 + 1.7 * charge2 ** 2 * (1 + 0.09 * sin(age * 14 + 12 * charge2 ** 2)),
    close
  ));
  s.flowerHeart.set(heart, open2 ? mix(2.8, 8.7, opened) : mix(6.8, 2.8, close), power2, t);
  const dim = smooth(0, 0.5, age) * alive * mix(0.035, 0.083, close) * (open2 ? mix(0.55, 1, smooth(0, 0.6, b)) : 1);
  s.billboard(veil2, add(eye, view, 2), 9, 6, 0, 0, [0.25, 0, 1, 0], [0, 0, 0, dim]);
  drawStrike(s, b);
  const flat = view.clone().setY(0);
  const away = flat.lengthSq() > 1e-4 ? flat.normalize() : front;
  const flank = cross(up, away);
  const smoke = appear * alive * (0.5 + 0.2 * close + 0.3 * charge2 + (open2 ? 0.3 * exp(-b * 0.8) : 0));
  const swell = open2 ? 1 + 0.5 * (1 - exp(-b * 2.5)) : 0.7 + 0.3 * close, lamp = min(power2, 3.4);
  for (let i = 0; i < 12; i++) {
    const h1 = hash(i, 91), h2 = hash(i, 92), h3 = hash(i, 93), h4 = hash(i, 94);
    const low = i >= 9, size2 = (low ? 4.5 + 2 * h1 : 7.5 + 4.5 * h1) * swell;
    const p = low ? (i === 11 ? add(target, away, 5) : add(target, flank, (i === 9 ? -1 : 1) * (11 + 5 * h2)).addScaledVector(away, -(1 + 2 * h3))).addScaledVector(up, size2 * 0.45) : add(target, away, 5 + 7 * h3).addScaledVector(flank, (h2 - 0.5) * 36).addScaledVector(up, 2.5 + 8.5 * h4);
    p.addScaledVector(flank, sin(t * 0.23 + h1 * 9) * 0.8);
    p.y += sin(t * 0.31 + h2 * 7) * 0.4 + (open2 ? 1.2 * (1 - exp(-b)) : 0);
    const rel = sub(heart, p);
    s.billboard(
      back,
      p,
      size2 * 1.25,
      size2,
      20,
      h2,
      [
        rel.dot(right2) / (size2 * 1.25),
        rel.dot(sky) / size2,
        lamp * (low ? 0.058 : 0.082) * smoke,
        0.52 * age + 4.2 * h4
      ],
      [0.119, 0.016, 0.036, min(0.137, 0.113 * smoke)]
    );
  }
  const glowR = open2 ? 11 + 2 * exp(-b * 3) : mix(7.4, 4.6 + 1.6 * charge2, close);
  s.sprite(
    back,
    heart,
    glowR * 1.7,
    0,
    light(tint(magenta, rose, 0.3), min(0.26 * alive + 0.31 * power2, 0.82) * appear)
  );
  s.sprite(
    back,
    heart,
    glowR * 0.79,
    0,
    light(tint(rose, warm, 0.45), min(0.4 * power2, 0.95) * appear),
    0,
    0.3,
    1 + 0.3 * min(power2, 2.5)
  );
  const rays = (open2 ? 0.55 * exp(-b * 1.3) + 0.31 * (1 - late) : 0.5 * charge2 ** 2 + 0.12 * close + 0.38 * early) * alive;
  if (rays > 0.01) {
    const rr = open2 ? 30 * (1 - 0.6 * exp(-b * 6)) : 8 + 6 * charge2 + 10 * early;
    s.sprite(back, heart, rr, 1, light(tint(rose, warm, 0.25), rays), 0, 0.25, 1.2, t * 0.05);
    s.sprite(back, heart, rr * 1.35, 1, light(magenta, rays * 0.6), 0, 0, 1, 1.1 - t * 0.035);
    s.sprite(glow, heart, rr * 0.75, 1, light(tint(rose, warm, 0.5), rays * 0.36), 0, 0.2, 1, -t * 0.08);
  }
  drawPetals(s, age, b, charge2, close, late, erode);
  const gleam = (early + opened) * alive;
  s.filigree(heart, up, side, 5.6 + 4.2 * opened, 0.31 * age, 0.59 * gleam, 19);
  const glare = open2 ? 0.37 + 0.28 * exp(-b * 2) - 0.17 * late : 0.28 * early + 0.15 * exp(-age * 3) + close * (0.1 + 0.3 * charge2 ** 2);
  const glareR = open2 ? 3.7 + 1.2 * exp(-b * 4) : mix(3.5, 1.5 + 1.2 * charge2, close);
  s.sprite(
    glow,
    heart,
    open2 ? 21 : 6.5 + 4 * charge2,
    0,
    light(tint(magenta, rose, 0.6), min(0.05 * power2, 0.15) * appear)
  );
  s.sprite(
    glow,
    heart,
    glareR * 1.48,
    0,
    light(tint(magenta, rose, 0.7), glare * alive),
    0,
    0.1,
    1 + 0.25 * min(power2, 3)
  );
  if (gleam > 0)
    s.billboard(glow, heart, 6.8 + opened * 2.2, 1.05, 1, 0, [20, 4, 0.14, 0.64 * gleam], light(rose), 0.08);
  s.sprite(
    glow,
    heart,
    glareR * 0.36,
    0,
    light(warm, min(1, glare * 1.6) * alive),
    0,
    0.5,
    1.5 + 0.45 * min(power2, 3)
  );
  const pool = open2 ? 34 : mix(18, 15 + 7 * charge2, close);
  s.floor(
    add(target, up, 0.07),
    pool,
    10,
    0,
    [0, 0, 1, 0],
    light(tint(magenta, rose, 0.6), min(0.13 * power2, 0.42) * appear)
  );
  s.floor(
    add(target, up, 0.08),
    pool * 0.36,
    10,
    0,
    [0, 0.2, 1, 0],
    light(tint(rose, warm, 0.35), min(0.12 * power2, 0.36) * appear)
  );
  if (age < 0.6) {
    const q = age / 0.6, cr = 3 + 11 * (1 - (1 - q) ** 2);
    s.floor(add(target, up, 0.09), cr, 14, 0, [0.2, 0.4, 1.1 * (1 - q), 0], light(rose, 1 - q));
  }
  if (open2 && b < 1) {
    const cr = 36 * (1 - exp(-b * 3.4)), cf = pow(1 - b, 1.3);
    s.floor(add(target, up, 0.09), cr, 14, 0, [0.2, 0.45, 1.2 * cf, 0], light(tint(rose, warm, 0.2), cf));
  }
  const inward = 0.5 * age + 1.3 * max(0, t - gather) - (open2 ? 9 * (1 - exp(-b * 2.5)) + 1.4 * b : 0);
  const ring = age < 0.6 ? 0.05 + 0.5 * age / 0.6 : open2 && b < 0.9 ? 1 - exp(-b * 4) : 0;
  const ringGain = age < 0.6 ? 1 - age / 0.6 : open2 && b < 0.9 ? (1 - b / 0.9) * 0.3 : 0;
  const emblem = smooth(0, 0.25, age) * (1 - smooth(gather, gather + 0.7, t)) + 0.7 * smooth(drop - 0.2, drop + 0.3, t) * (open2 ? exp(-b * 1.2) * 1.4 : 1);
  const floor = (0.2 + 0.1 * close + 0.16 * charge2 + (open2 ? 0.15 * exp(-b * 2.5) - 0.12 * smooth(0.5, 1.2, b) : 0)) * alive * appear;
  s.floor(
    add(target, up, 0.05),
    24,
    5,
    0.61,
    [inward, ring, ringGain * 0.7, emblem * 0.8],
    light(tint(magenta, rose, 0.5), floor)
  );
  const suck = smooth(gather - 0.15, gather + 0.5, t) * (1 - smooth(burst - 0.12, burst, t));
  if (suck > 0) {
    s.vortex(
      add(target, up, 4.7 + 1.2 * charge2),
      up,
      side,
      8,
      t,
      11.8,
      4.5 + 1.2 * charge2,
      0.74,
      0.54,
      suck * 0.85,
      126,
      0.43,
      solid(deep, 0.72, 1.7),
      solid(magenta, 0.7),
      0.13,
      0.46,
      0.4,
      -11.6
    );
    s.groundFlow(
      target,
      30,
      t,
      21,
      3.4,
      0.55,
      0.42,
      suck,
      61,
      0.5,
      solid(magenta, 0.55, 0.95),
      solid(deep, 0.5, 1.8),
      0
    );
    s.groundFlow(
      target,
      14,
      t + 1.7,
      13,
      2.6,
      0.9,
      0.16,
      suck,
      71,
      0.85,
      solid(rose, 0.6),
      solid(magenta, 0.55),
      0.15
    );
  }
  const pillar = smooth(drop - 0.15, drop + 0.25, t) * (1 - smooth(burst, burst + 0.25, t));
  if (pillar > 0) {
    const foot = add(target, up, 5.2), top = add(foot, up, 46 * pillar);
    const w = (0.13 + 0.09 * charge2 + 0.02 * sin(t * 31)) * pillar + 0.7 * smooth(burst - 0.08, burst + 0.05, t);
    for (let pass = 0; pass < 2; pass++) {
      flow.beginStrip();
      for (let j = 0; j <= 8; j++) {
        const u = j / 8, p = lerp(foot, top, u);
        flow.row(
          p,
          facing(p, up, eye, pass ? w * 0.3 : w),
          mix(0.34, 0.84, u),
          95 + pass,
          t * 5,
          pass ? [0, 1, 1.5, 1] : [0.1, 4, 0.7, 0.2],
          light(pass ? blush : rose)
        );
      }
      flow.endStrip();
    }
  }
  if (open2) shock(s, heart, b);
  s.lamp(
    s.lightB,
    add(heart, up, 0.5),
    tint(magenta, rose, 0.58 + 0.12 * min(power2, 3)),
    44 + 24 * (open2 ? 1 : charge2),
    2.2 * alive + 5 * min(power2, 2.6)
  );
}
function shock(s, heart, b) {
  const { eye, view, flow, glow, target, side, front } = s;
  if (b < 0.6) {
    const to = sub(heart, eye), dist = to.length();
    if (to.dot(view) > 0.5) {
      const depth = max(2, dist * 0.8), half2 = depth * Math.tan(s.fov * 0.5 * rad) * 1.78 * 1.7;
      const horizon = -depth * (to.y / max(0.1, sqrt(max(0.01, dist * dist - to.y * to.y)))) / half2;
      const a = exp(-max(0, b - 0.09) * 5.5) * smooth(0.03, 0.05, b);
      const clear = mix(-0.6, 1.25, smooth(0.07, 0.52, b));
      const at = add(eye, to, depth / dist);
      s.billboard(
        glow,
        at,
        half2,
        half2,
        8,
        horizon,
        [clear, 0.6, 1, 0.35],
        solid([1, 0.16, 0.41, 1], 0.45 * a, 0.49 * a)
      );
      if (b > 0.03 && b < 0.5) {
        const lf = pow(1 - b / 0.5, 1.2);
        s.billboard(
          glow,
          add(at, to, -0.3 / dist),
          half2 * 1.1,
          half2 * 0.6,
          15,
          0,
          [0.22, 0.45, lf, 0.1 + 0.5 * b],
          light(tint(rose, warm, 0.35), 0.7 * lf)
        );
      }
    }
  }
  if (b < 0.34) {
    const q = b / 0.34, size2 = 5 + 27 * (1 - pow(1 - q, 3)), f2 = pow(1 - q, 1.5);
    s.sprite(glow, heart, size2, 3, solid(tint(magenta, rose, 0.75), 0.5 * f2), 0.12, 0.17, 0.96 * f2, 0.4);
  }
  if (b < 0.55) {
    const q = b / 0.55, size2 = 8 + 36 * (1 - (1 - q) ** 2), f2 = pow(1 - q, 1.4);
    s.sprite(glow, heart, size2, 7, light(tint(rose, warm, 0.15), f2), 0.1, 0.3, 1.1 * f2, -0.7);
    const fade2 = 1 - q;
    for (let i = 0; i < 34; i++) {
      const h1 = hash(i, 51), h2 = hash(i, 52), h3 = hash(i, 53), h4 = hash(i, 54);
      const az = h1 * tau, el = mix(4, 64, h2 * h2) * rad;
      const d = orbit(side, front, az).multiplyScalar(cos(el)).addScaledVector(up, sin(el));
      const reach = (10 + 24 * h3) * (1 - exp(-b * 7)), from = max(1.5, reach - (5 + 9 * h4));
      flow.beginStrip();
      for (let j = 0; j <= 6; j++) {
        const u = j / 6, p = add(heart, d, mix(from, reach, u));
        flow.row(
          p,
          facing(p, d, eye, (0.4 + 0.9 * h4) * fade2),
          u,
          100 + i,
          b * 6,
          [0.14, -30, 0.9 * fade2, 0.5],
          light(i % 3 ? magenta : tint(rose, warm, 0.5), 1.3)
        );
      }
      flow.endStrip();
    }
  }
  if (b < 1.05) {
    const fade2 = pow(1 - b / 1.05, 1.2), radius2 = 30 * (1 - exp(-b * 2.6)), high = mix(3.4, 0.9, b / 1.05);
    for (let pass = 0; pass < 2; pass++) {
      const rr = pass ? radius2 : radius2 * 0.93, hh = pass ? high : high * 1.5;
      flow.beginStrip();
      for (let j = 0; j <= 64; j++) {
        const d = orbit(side, front, j / 64 * tau);
        const p = add(target, d, rr).addScaledVector(up, hh * 0.5);
        flow.row(
          p,
          scale(up, hh * 0.5).addScaledVector(d, hh * 0.12),
          mix(0.36, 0.84, j / 64),
          140 + pass,
          b * 2,
          pass ? [0.12, -29, 0.8 * fade2, 0.25] : [0.3, 46, fade2, 0],
          pass ? light(rose) : solid(deep, 0.55 * fade2, 0.45)
        );
      }
      flow.endStrip();
    }
  }
}

// gallery:materials.ts
import { PackLoader } from "../../src/fx/media.ts";

// gallery:assetUrl.ts
var assetUrl = (name) => "bloom/" + name;

// gallery:materials.ts
import * as T2 from "three/webgpu";
import {
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  positionGeometry,
  positionWorld,
  sampler,
  texture,
  uniform,
  wgslFn
} from "three/tsl";

// gallery:wash.ts
var washShader = `
fn bloomWash(data: vec4f) -> vec4f {
  let p = data.xy;
  let r = length(p);
  let t = 1.2 * data.z;
  let drift = vec2f(.13,-.21) * t;
  let n = washNoise(p*4.6+drift)*.66 + washNoise(p*12.5-drift)*.34 - .5;
  let angle = atan2(p.y, p.x+.00001);
  let phase = angle*6. - 2.*r + t;
  let lobe = .5 + .5*cos(phase + n*1.4);
  let d = r*(1.19-.39*lobe*lobe)+.032*sin(phase*2.-r*8.) - n*.24;
  let vein = .5+.5*cos(phase*2.+r*16.+n*5.);
  let pool = 1.-smoothstep(.34,.75,d);
  let lip = smoothstep(.43,.56,d)*(1.-smoothstep(.58,.86,d));
  let wisp = smoothstep(.4,.8,vein+n)*smoothstep(.55,.68,d)*(1.-smoothstep(.7,.97,d));
  let haze = max(0.,mix(r,d,.27));
  let falloff = exp2(-5.74*haze*haze)*(1.-smoothstep(.67,1.,r));
  let mask = falloff*(.84+.10*pool+.045*wisp+.057*lobe+.08*n);
  let c = mix(vec3f(.061,.003,.055),vec3f(.29,.017,.123),saturate(.24+.21*lip+.12*vein+.13*n));
  let a = mask*data.w*.385*.34;
  return vec4f(c*a,a);
}
fn washHash(p: vec2f) -> f32 {
  var a = fract(p.xyx * vec3f(.1031,.11369,.13787));
  a += dot(a,a.yzx+19.19);
  return fract((a.x+a.y)*a.z);
}
fn washNoise(p: vec2f) -> f32 {
  let i = floor(p);
  var f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(washHash(i),washHash(i+vec2f(1.,0.)),f.x),
             mix(washHash(i+vec2f(0.,1.)),washHash(i+1.),f.x),f.y);
}
`;
function drawWash(s) {
  const { t, eye, view, fov, wash, target } = s;
  const window = (a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t));
  function air(p, w, h, strength2) {
    const depth = sub(p, eye).dot(view);
    if (depth < 0.08 || strength2 < 5e-3) return;
    w *= 1.12;
    h *= 0.99;
    const k = min(1, depth * Math.tan(0.5 * rad * fov) * 1.16 / max(1e-3, w * 0.62, h));
    s.billboard(
      wash,
      add(p, view, 0.08 * h * k),
      w * k,
      h * k,
      t,
      strength2 * smooth(0.09, 0.48, k),
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    );
  }
  const open2 = smooth(0.82, 3.1, t);
  air(s.point, 0.54 + 0.74 * open2, 0.61 + 0.65 * open2, 0.79 * window(0.4, 1.3, 3.45, 3.64));
  air(s.projectile, 1.25, 0.91, 0.8 * window(3.5, 3.62, 4.96, 5.1));
  const gather2 = smooth(5.1, 5.52, t) * (1 - 0.43 * smooth(6.34, 7.97, t));
  const bloom = smooth(8.35, 8.81, t), fade2 = 1 - smooth(10.12, 11.47, t);
  const size2 = 14 * (0.32 + gather2 + 0.78 * bloom), strength = fade2 * 0.86 * smooth(5.02, 5.32, t);
  if (strength >= 5e-3)
    wash.quad(
      add(target, up, 0.1),
      scale(right, size2),
      vec(0, 0, -size2),
      t,
      strength,
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    );
  air(add(target, up, 3.6), 11.4, 8.8, 0.67 * bloom * fade2);
}

// gallery:crust.ts
var radius = 0.87 * hitRadius;
var power = 0.128 + 0.022 * 16 + 0.015 * radius;
var depthScale = 1.48;
var half = Math.ceil(1.19 * radius) + 1;
var size = half * 2 + 1;
function gradient(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z), u = frac(x), v = frac(z);
  const sample = (a, b) => {
    const angle = hash(a + ix, b + iz) * 2 * Math.PI;
    return cos(angle) * (u - a) + sin(angle) * (v - b);
  };
  const curve = (x2) => x2 ** 3 * (x2 * (x2 * 6 - 15) + 10);
  return 0.65 * mix(mix(sample(0, 0), sample(1, 0), curve(u)), mix(sample(0, 1), sample(1, 1), curve(u)), curve(v));
}
var Crust = class {
  basin = { cells: size - 1, positions: [], ground: [] };
  first;
  second;
  constructor(at) {
    const x0 = Math.floor(at.x) - half, z0 = Math.floor(at.z) - half;
    const pixels = new Float32Array(size * size);
    const points = this.basin.positions;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const x = i + x0, z = j + z0;
        const f2 = Math.hypot(x - at.x, z - at.z) / radius;
        const chip = gradient((768 + x) * 0.38, (768 - z) * 0.38);
        const value2 = power * smooth(0, 1, (1.02 - f2 + chip * 0.31) * 1.82) * (1 - 0.21 * f2 + 0.21 * chip);
        const depth = Math.round(sat(value2) * 255) / 255;
        pixels[j * size + i] = depth;
        points.push(vec(x, at.y - depthScale * depth, z));
      }
    }
    const field = (x, z) => {
      const i = Math.floor(x), j = Math.floor(z);
      if (i < x0 || j < z0 || i + 1 >= x0 + size || j + 1 >= z0 + size) return 0;
      const a = i - x0 + (j - z0) * size, b = a + size, u = x - i, v = z - j;
      return mix(mix(pixels[a], pixels[a + 1], u), mix(pixels[b], pixels[b + 1], u), v);
    };
    for (const p of points) {
      const gx = (field(p.x + 0.72, p.z) - field(p.x - 0.72, p.z)) * depthScale;
      const gz = (field(p.x, p.z + 0.72) - field(p.x, p.z - 0.72)) * depthScale;
      const light2 = max(
        0,
        vec(gx, 1.44, gz).normalize().dot(vec(-0.42, 0.79, -0.38))
      );
      this.basin.ground.push([p.x, -p.z, 0.74 + 0.61 * light2, field(p.x, p.z)]);
    }
    function scar(r, seed2) {
      const x = rotate(right, up, 360 * seed2), z = rotate(vec(0, 0, -1), up, 360 * seed2);
      const cells = 2 * Math.ceil(r * 1.4), positions = [];
      for (let j = 0; j <= cells; j++) {
        for (let i = 0; i <= cells; i++) {
          const p = add(at, x, r * (2 * i / cells - 1)).addScaledVector(z, r * (2 * j / cells - 1));
          p.y += 0.03 - depthScale * field(p.x, p.z);
          positions.push(p);
        }
      }
      return { cells, positions };
    }
    this.first = scar(3.2, 0.728);
    this.second = scar(7.7, 0.173);
  }
};
var crustVertex = `
fn bloomCrustPosition(p: vec3f, eye: vec3f, view: mat4x4f, proj: mat4x4f) -> vec4f {
  var clip = proj * (view * vec4f(p,1.));
  if (p.y < .015 && eye.y > .02 && clip.w > .0001) {
    let cover = mix(eye,p,(eye.y-.015)/(eye.y-p.y));
    let ground = proj * (view * vec4f(cover,1.));
    clip.z = ground.z * clip.w / max(ground.w,.0001);
  }
  return clip;
}
`;
var crustShade = `
fn bloomSoilHash(st: vec2f) -> f32 {
  let p = fract(vec3f(st,7.3)*.3183099+.1)*17.;
  return fract(p.x*p.y*p.z*(p.x+p.y+p.z));
}
fn bloomSoilNoise(p: vec2f) -> f32 {
  let i = floor(p); var f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(bloomSoilHash(i),bloomSoilHash(i+vec2f(1.,0.)),f.x),
             mix(bloomSoilHash(i+vec2f(0.,1.)),bloomSoilHash(i+1.),f.x),f.y);
}
fn bloomSoil(prm: vec4f, raw: vec3f) -> vec4f {
  let p = prm.xy; let depth = prm.w;
  let d = depth*1.35;
  let uv = vec2f(dot(p,vec2f(.813,.582)),dot(p,vec2f(-.582,.813)));
  let strata = bloomSoilNoise(uv*.83+vec2f(.43,2.13));
  let grit = bloomSoilNoise(uv*4.23+strata*2.4);
  let dust = bloomSoilNoise(p*13.47+grit*.53);
  let crack = 1.56*(strata-.5) + 1.17*(grit-.5) + .67*(dust-.5);
  let lip = (1.-smoothstep(.013,.108,abs(d-.144+.082*crack)))*smoothstep(-.43,.57,crack);
  let wall = vec3f(.009,.012,.022)*(.73+.28*crack)*(.66+.34*saturate(1.-d));
  let gate = smoothstep(.012,.091,depth);
  let alpha = .89*smoothstep(.012,.32,d)*gate;
  var shade = wall*alpha + vec3f(.165,.039,.014)*lip*gate;
  shade *= prm.z*(.51+raw*vec3f(1.95,2.75,4.61));
  shade += raw*vec3f(.21,.07,.026)*smoothstep(.018,.19,depth)*(.53+.52*grit)*gate;
  return vec4f(shade,alpha);
}`;

// gallery:scar.ts
var scarShader = `
fn bloomScar(data: vec4f, prm: vec4f, col: vec4f, atlas: texture_2d<f32>, stone: texture_2d<f32>, rep: sampler) -> vec4f {
  let uv = .5 * (data.xy + 1.);
  let age = prm.x; let life = prm.y; let seed = data.w; let line = data.z < .5;
  let a = saturate(age / life);
  let texel = textureSampleBias(atlas, rep, uv, -.72);
  let nuv = uv * 1.7 + seed * vec2f(3.71,1.93);
  let n = textureSample(atlas, rep, nuv).a;
  let n2 = textureSample(atlas, rep, nuv * 2.3 + .37).a;
  if (data.z > 1.5) {
    let dustUV = prm.xy*.188 - vec2f(.054,-.09) * (prm.w * 1.48);
    let rock = textureSampleLevel(stone, rep, dustUV, 0.).rgb;
    return bloomSoil(prm,rock);
  }
  let r = length(uv - .5) * 2.;
  let along = select(r, uv.x, line);
  let depth = select(texel.g, texel.r, line) * smoothstep(0., .2, age / .09 * 1.2 - along);
  let flash = exp(-age * 9.);
  let shrink = smoothstep(.3,.95,a);
  let th = mix(.2,.3,saturate(age/.25)) + shrink * .56;
  let e = smoothstep(th, th+.1, depth + (n-.5)*(.1+.5*shrink)) * (1.-smoothstep(.86,.97,a));
  let core = smoothstep(th+.16,th+.34,depth) * .85 * mix(1.,.35,shrink);
  let breathe = 1. - .3 * (.5 + .5*sin(prm.z*(7.+seed*5.) + seed*40. + n2*9.)) * saturate(age*3.);
  let energy = mix(col.rgb, vec3f(1.15), core);
  var light = energy * e * (3.2 * 1.7 * mix(1., .6, shrink) + 5. * flash) * breathe;
  let warm = depth * (1.-smoothstep(.35,.92,a)) * (.5+.5*n) * 3.;
  light += col.rgb * warm * .5 * (1.+3.*flash);
  let bloom = select(saturate(1.-r),saturate(1.-abs(uv.y-.5)*2.6)*sin(saturate(uv.x)*3.14159),line);
  light += col.rgb * bloom * bloom * flash * .9;
  let gone = smoothstep(.8,1.,a)*1.05;
  let eat = n * .72 + depth * .28;
  let left = smoothstep(gone - .06,gone + .02,eat) * step(1e-4,1.05-gone);
  let dark = smoothstep(.03,.22,depth+(n2-.5)*.1) * .86 * left;
  let ember = saturate(1.-abs(eat-gone-.03)/.05) * step(.02,gone) * smoothstep(.08,.3,depth);
  light += col.rgb * ember * .7 * (1.-smoothstep(.9,1.,a));
  return vec4f(vec3f(.012,.012,.016)*dark + light*left*.74, dark);
}
`;
function drawScars(s, time) {
  const { t, front, base, target, side, scars } = s;
  if (s.height < 3.5 && t >= release && t < release + 3) {
    const centre = add(base, front, 6.5).addScaledVector(up, 0.03);
    sparks(s, centre, t - release, 5, 140, true);
    scars.quad(centre, scale(front, 5), scale(side, 0.75), 0, 0.39, [t - release, 3, time, 0], rose);
  }
  if (t >= burst) scars.surface(s.crust.basin, 2, 0, [0, 0, 0, 0], rose);
  function crater(start, life, radius2, seed2) {
    if (t < start || t >= start + life) return;
    sparks(s, target, t - start, radius2, start === land ? 146 : 152);
    if (t >= burst) {
      scars.surface(
        start === land ? s.crust.first : s.crust.second,
        1,
        seed2,
        [t - start, life, time, 0],
        rose
      );
      return;
    }
    const r = rotate(right, up, 360 * seed2).multiplyScalar(radius2);
    const f2 = rotate(vec(0, 0, -1), up, 360 * seed2).multiplyScalar(radius2);
    scars.quad(add(target, up, 0.03), r, f2, 1, seed2, [t - start, life, time, 0], rose);
  }
  crater(land, 6, 3.2, 0.728);
  crater(burst, 7, 7.7, 0.173);
}
function sparks(s, at, age, size2, seed2, gash = false) {
  if (age < 0 || age >= 0.6) return;
  const k = size2 * 0.45, drag = 1.5, travel = (1 - exp(-drag * age)) / drag;
  const axis = gash ? add(s.front, up, 1.2).normalize() : up;
  const tangent = cross(axis, s.side).normalize();
  const tint2 = [1, 0.415, 0.67, 1];
  const origin = add(at, up, 0.05);
  if (age < 0.2) {
    const u = age / 0.2;
    const width = u < 0.3 ? mix(0.4, 1, u / 0.3) : mix(1, 1.2, (u - 0.3) / 0.7);
    s.floor(origin, 1.6 * width * k, 10, 0, [0, 0.1, 1, 0], light(tint2, 0.55 * (1 - u)));
  }
  for (let i = 0; i < 9; i++) {
    const u = age / mix(0.25, 0.6, hash(i, seed2));
    if (u >= 1) continue;
    const radial = orbit(s.side, tangent, tau * hash(i, seed2 + 1));
    const f2 = Math.sqrt(max(0, hash(i, seed2 + 2))), theta = 38 * rad * f2;
    const speed = k * mix(4, 11, hash(i, seed2 + 3)), gravity = 9.81 * 1.3 / drag;
    const velocity = scale(axis, speed * cos(theta)).addScaledVector(radial, speed * sin(theta));
    const p = add(origin, radial, f2 * 0.35 * k).addScaledVector(velocity, travel);
    p.y -= gravity * (age - travel);
    velocity.multiplyScalar(1 - drag * travel);
    velocity.y -= gravity * drag * travel;
    const width = k * mix(0.02, 0.045, hash(i, seed2 + 4));
    const reach = 2.2 * width + velocity.length() * 0.02;
    const side = cross(velocity, s.view).normalize().multiplyScalar(width);
    s.glow.quad(p, velocity.setLength(reach), side, 0, 0, [2, 0.4, 1.4, 0], light(tint2, sat(2 - 2 * u)));
  }
}

// gallery:petal.ts
var petalShader = `
fn bloomPetal(uv: vec4f, prm: vec4f, col: vec4f,
  worldPos: vec3f, worldN: vec3f, eye: vec3f, centre: vec4f, powerTime: vec2f,
  streak: texture_2d<f32>, vein: texture_2d<f32>, tipTex: texture_2d<f32>, rep: sampler, lipSampler: sampler) -> vec4f {
  var x: f32 = uv.x; var u: f32 = saturate(uv.y); var seed: f32 = uv.z; var heat: f32 = uv.w;
  var fill: f32 = prm.x; var gone: f32 = prm.y; var tier: f32 = prm.z; var mode: f32 = prm.w;
  var tip: f32 = saturate(-mode); var lily: f32 = step(.99,mode); var bud: f32 = saturate(mode-1.);
  var flower: f32 = tip+lily; var crystal: f32 = 1.-flower; var t: f32 = powerTime.y;
  var a: f32 = saturate(abs(x)); var px: f32 = max(fwidth(x),.0001);
  var edge: f32 = exp2(-10.*(1.-a)); var root: f32 = exp2(-7.8*u);
  var phase: f32 = t*(3.4+.65*fract(seed*.379))-7.3*u+2.4*seed;
  var warp: f32 = x*(.98-.18*u)+.038*sin(phase)*u+.026*sin(seed+9.*u);
  var fiber: f32 = bloomValue(textureSampleLevel(streak, rep, vec2f(.38*warp+.618*seed,.47*u+seed*.37-t*.035), 0.));
  var stream: f32 = bloomValue(textureSampleLevel(vein, rep, vec2f(1.16*u+.53*seed-.30*t,warp*.32+.5+seed*.7), 0.));
  var lipTex: f32 = sqrt(saturate(textureSampleLevel(tipTex, lipSampler, vec2f(.28*x+seed*.71,min(u*.95,.98)), 0.).r));

  var fine: f32 = 1.-smoothstep(.042,.19,px);
  fiber=mix(.5,fiber,fine); stream=mix(.14,stream,.22+.78*fine);
  var sweep: f32 = .5+.5*sin(phase+stream*1.42+fiber*.28);
  var pearl: f32 = smoothstep(.69,.98,sweep);

  var view: vec3f = normalize(eye - worldPos);
  var n: vec3f = normalize(worldN);
  n *= select(1., -1., dot(n,view) < 0.);
  var face: f32 = saturate(dot(n,view));
  var grazing: f32 = pow(1.-face,2.6);
  var delta: vec3f = centre.xyz-worldPos;
  var dist2: f32 = max(1e-5,dot(delta,delta)); var rr: f32 = max(.001,centre.w*centre.w);
  var lightDir: vec3f = delta*inverseSqrt(dist2);
  var flux: f32 = powerTime.x*rr/(rr+dist2);
  var softFlux: f32 = flux/(1.+.54*flux);
  var incidence: f32 = dot(n,lightDir);
  var lit: f32 = smoothstep(-.45,.63,incidence);
  var transmission: f32 = saturate(.58-.49*incidence)*(.4+.6*edge+.25*(1.-fiber));
  var spec: f32 = saturate(dot(n,normalize(view+vec3f(-.42,.79,-.38))));
  var specular: f32 = pow(spec,18.)*(.24+.47*fiber)+pow(spec,74.)*.40;
  var sheet: f32 = abs(warp-(.33*sin(phase*.54)+.09*(fiber-.5)));
  var sheen: f32 = (1.-smoothstep(.025,.26+px,sheet))*(.34+.66*sweep);


  var rib: f32 = bloomTrace(x,.019*(1.-.65*u),px);
  var branch: f32 = (u-.23*a-.115*a*a+.014*sin(9.*u+seed+2.9*x))*(6.7-2.2*lily)+seed*.76;
  var fork: f32 = 2.*branch+.58*a+.067*sin(19.*u+4.*x+seed);
  var cover: f32 = smoothstep(.02,.19,a)*(1.-smoothstep(.68,.98,a));
  var veins: f32 = bloomTrace(fract(branch)-.5,.024,fwidth(branch))*cover;
  var splits: f32 = bloomTrace(fract(fork)-.5,.016,fwidth(fork))*cover*smoothstep(.19,.61,a);
  var rim: f32 = 1.-smoothstep(.13,1.,(1.-a)/(px*max(.25,2.)*(.64+.29*tip)));
  rim*=1.-.65*smoothstep(.17,.8,px);
  var seam: f32 = bloomTrace(.896-a+.022*sin(13.*u+seed),.007,px);
  var luminous: f32 = stream*(.39+.61*pearl)*fine;
  var pulse: f32 = .56+.44*sweep;
  var nacre: vec3f = mix(vec3f(1., .66, .84)*vec3f(.84,.73,1.16),vec3f(1., .88, .94)*vec3f(1.18,.91,.82),saturate(.21+.52*sweep+.29*tier));
  var ruby: vec3f = vec3f(1., .12, .44)*mix(vec3f(1.,.84,.89),vec3f(1.,.88,.63),lily);
  var wine: vec3f = mix(vec3f(.15, 0., .075),vec3f(.56, .025, .25),.11+.31*lit+.18*fiber)*vec3f(.95,.92,.87);
  var pigment: vec3f = mix(ruby,vec3f(.56, .025, .25),smoothstep(.29,1.,u)*(.55+.26*lily));
  var tierLight: f32 = mix(1.,.79+.52*tier,lily);
  var day: f32 = saturate(.25+.41*lit+.28*softFlux+.57*heat+.14*tip-.12*bud);
  var variation: f32 = .75+.24*fiber+.16*stream+.09*sweep;
  var body: vec3f = mix(wine*.69,pigment*tierLight*variation,day);
  body*=1.-.28*exp2(-130.*(a-.76)*(a-.76));
  body+=ruby*(.21*edge+.27*grazing+.17*sheen+.17*stream+.32*softFlux*transmission);
  body+=mix(ruby,vec3f(2.1, 1.62, 1.3),.34+.28*root)*softFlux*root*(.79+.26*tier);
  body+=mix(ruby,vec3f(2.1, 1.62, 1.3),.27)*heat*(.36+.48*edge);
  body+=nacre*specular*(.18+.22*lit)*(.44+.56*pulse);
  var veinsColor: vec3f = mix(nacre,ruby*1.4,lily*.56);
  var lines: f32 = (rib*.71+veins*.57+splits*.26+seam*.44)*(.38+.62*fine);
  lines*=mix(.29+.23*lit,.97,tip)+.19*crystal;
  var rimGain: f32 = mix(.16+.26*lit+.13*tier,1.24,tip)+crystal*.44;
  var light: vec3f = veinsColor*(lines*(.47+.77*pulse)+luminous*(.31+.29*tip));
  light+=nacre*rim*rimGain*(.51+.62*pulse+.22*heat);
  light+=ruby*(.22*sheen+.12*edge+.16*grazing)*(.36+.64*softFlux);
  light*=1.-.35*bud;

  var g: vec2f = vec2f(x*10.,u*29.)+seed;
  var tag: f32 = bloomGrain(floor(g)); var q: vec2f = fract(g)-.5;
  var spark: f32 = exp2(-dot(q,q)*145.)*smoothstep(.89,1.,tag)*(1.-smoothstep(.34,.94,length(fwidth(g))));
  light+=vec3f(2.1, 1.62, 1.3)*spark*flower*(.54+.46*sin(6.*t+tag*180.));
  var alpha: f32 = mix(.52+.16*fiber+.12*grazing,.82+.09*lit+.05*fiber-.1*bud,lily);
  alpha=mix(alpha,.39+.16*fiber+.17*grazing+.19*edge,tip);
  alpha=saturate(fill*(alpha+.19*root+.1*heat+.14*rim));


  var breakup: f32 = bloomGrain(floor(vec2f(x*6.+seed,u*14.+seed*.78)));
  var order: f32 = .05+.49*(1.-u)+.21*lipTex+.14*fiber+.11*breakup;
  var d: f32 = order-1.13*gone;
  var keep: f32 = smoothstep(-.06,.042,d);
  var burn: f32 = (1.-smoothstep(.0,.087,abs(d)))*smoothstep(.01,.22,gone);
  var rgb: vec3f = body*alpha+light*saturate(1.65*fill)+burn*veinsColor*.63;
  var peak: f32 = max(rgb.r,max(rgb.g,rgb.b));
  rgb/=1.+.39*max(0.,peak-1.21);
  var visibility: f32 = keep*col.a;
  let shoulder = smoothstep(.45,1.00,rgb.r);
  let lift = mix(vec3f(.66,1.51,1.22),vec3f(1.02,1.29,1.04),col.g);
  rgb *= lift + vec3f(.62,.29,.19)*shoulder;
  rgb.g += rgb.r*.016;
  return vec4f(rgb*col.rgb*visibility,alpha*visibility);

}
fn bloomGrain(id: vec2f) -> f32 {
  var h = fract(id.xyx * vec3f(.1031,.1030,.0973));
  h += dot(h, h.yzx + 33.33);
  return fract((h.x+h.y)*h.z);
}
`;

// gallery:flow.ts
var flowShader = `
fn bloomFlow(uv: vec4f, prm: vec4f, col: vec4f,
  f1: texture_2d<f32>, f2: texture_2d<f32>, f3: texture_2d<f32>, f4: texture_2d<f32>, rep: sampler, edgeSampler: sampler) -> vec4f {
  var u: f32 = uv.x; var v: f32 = uv.y; var seed: f32 = uv.z; var scroll: f32 = uv.w;

  var drawLight: bool = prm.x<0.;
  var cut: f32 = abs(prm.x); var density: f32 = prm.y; var gain: f32 = prm.z; var coreW: f32 = prm.w;

  if (density < -49.5) { return bloomMantle(u, v, seed, scroll, gain, coreW, col.rgb, f1, f2, rep); }

  var ends: f32 = smoothstep(0.0, 0.32, u) * (1.0 - smoothstep(0.86, 1.0, u));
  var across: f32 = 1.0 - abs(v);

  var m: f32; var texCore: f32 = -1.0; var body: f32 = 1.0; var filament: f32 = 0.0; var sheen: f32 = 0.0;
  if (density < -0.5)
  {
      var code: f32 = -density; var id: f32 = floor(code * 0.1 + 1e-3); var tiles: f32 = code - id * 10.0;


      var along: f32 = u * max(tiles, 1.0);
      var billow: f32 = bloomNoise(vec2f(along * 3.2 - scroll * 0.74, seed * 7.1 + v * 1.45));
      var crossUV: f32 = v + (billow - 0.5) * (0.31 * across);
      var vv: f32 = clamp(crossUV * 0.5 + 0.5, 0.003, 0.997);
      var tx: vec4f;
      if (id < 1.5) { tx = textureSampleLevel(f1, rep, vec2f(u * tiles - scroll * 0.2 + seed * 0.37, vv), 0); }
      else if (id < 2.5) { tx = textureSampleLevel(f2, rep, vec2f(u * tiles - scroll * 0.2 + seed * 0.37, vv), 0); }
      else if (id < 3.5) { tx = textureSampleLevel(f3, rep, vec2f(clamp(u, 0.005, 0.995), vv), 0); }
      else { tx = textureSampleLevel(f4, edgeSampler, vec2f(clamp(1.0 - u, 0.005, 0.995), vv), 0); }
      var tv: f32 = sqrt(max(tx.r, max(tx.g, tx.b))) * tx.a;
      var eddyUV: vec2f = vec2f(along * 1.62 - scroll * 0.49 + seed * 0.29,
                            0.5 + crossUV * 0.28 + 0.045 * (billow - 0.5));
      var mist: f32 = bloomValue(textureSampleLevel(f2, rep, eddyUV, 0));
      var strandUV: f32 = crossUV * 5.8 + 0.73 * billow + 0.38 * mist + 0.35 * along - 0.12 * scroll + seed;
      var grain: f32 = bloomNoise(vec2f(along * 4.2 - scroll * 1.65, strandUV * 1.6));
      var threadMask: f32 = bloomTrace(fract(strandUV) - 0.5, 0.059, fwidth(strandUV));
      var tile: f32 = step(id, 2.5);
      var envelope: f32 = mix(1.0, ends, tile) * smoothstep(0.0, 0.13, across);
      m = tv * (0.63 + 0.40 * billow + 0.39 * mist) * envelope;
      body = saturate(0.16 + tv * 0.25 + mist * 0.68 + grain * 0.48);
      sheen = smoothstep(0.25, 0.75, mist) * (0.24 + 0.76 * grain);
      filament = threadMask * smoothstep(0.24, 0.67, grain) * (0.22 + 0.78 * body);
      texCore = smoothstep(0.76, 0.98, tv) * (0.16 + 0.59 * sheen);
  }
  else
  {
      var n: f32 = bloomNoise(vec2f(u * density - scroll, v * 2.6 + seed * 17.0)) * 0.62
              + bloomNoise(vec2f(u * density * 2.7 - scroll * 1.6, v * 6.0 + seed * 41.0)) * 0.38;
      m = across * ends * (0.55 + 0.9 * n);
  }
  var w: f32 = max(fwidth(m) * 1.2, 0.012);
  var lo: f32 = mix(0.04, 0.62, cut);
  var soft: f32 = select(0.0, 0.20, density < -0.5);
  var shape: f32 = smoothstep(lo * (1.0-soft), lo + w + soft, m);
  if (density < -0.5)
  {
      var unravel: f32 = smoothstep(0.01, 0.24, u) * (1.0 - smoothstep(.77,.997,u));
      shape *= unravel * smoothstep(.015,.35,across) * (0.24 + 0.76 * saturate(1.16*m));
  }
  var hi: f32 = lo + 0.18 + (1.0 - coreW) * 0.5;
  var core: f32 = smoothstep(hi, hi + w * 1.5, m) * saturate(coreW * 1.25);

  if (texCore >= 0.0) { core = max(texCore, core * 0.5) * saturate(coreW * 1.25) * shape; }

  var lip: f32 = 1.0 - 0.3 * (1.0 - smoothstep(lo + w, lo + w + 0.12, m));

  var tint: vec3f = col.rgb * lip;
  var a: f32 = shape * col.a;
  var fine: f32 = 1.0 - smoothstep(0.085, 0.24, fwidth(v));
  if (density < -0.5)
  {

      var strandLight: f32 = filament * fine;
      tint *= mix(vec3f(0.29, 0.14, 0.40), vec3f(1.14, 1.0, 1.17), body * body);
      tint += vec3f(1.0, 0.17, 0.53) * (0.78 * sheen + 0.16 * body);
      tint += vec3f(1.74, 0.75, 1.14) * strandLight;
      tint += vec3f(0.86, 0.072, 0.25) * sheen * body;
      a *= 0.56 + 0.44 * body;
      if(drawLight){
          var crest: f32 = v-.19*sin(8.3*u-1.36*scroll+seed)-.084*sin(17.*u+seed);
          var pulse: f32 = .5+.5*sin(12.8*u-2.57*scroll+seed+2.74*v);
          var ridge: f32 = exp2(-32.*crest*crest)*(.24+.76*pulse);
          tint+=vec3f(1.84,.42,.78)*(ridge+.53*strandLight);
          tint+=vec3f(.56,.093,.32)*body*(.57+.43*pulse);
          a*=.72;
      }
  }
  var rgb: vec3f = mix(tint, vec3f(1., .86, .93), core) * shape * gain;
  var peak: f32 = max(rgb.r, max(rgb.g, rgb.b));
  rgb /= 1.0 + 0.4 * max(0.0, peak - 1.30);
  return vec4f(rgb * vec3f(1.08,1.23,1.04), a);

}
fn bloomMantle(u: f32, v: f32, seed: f32, scroll: f32, gain: f32, charge: f32, tint: vec3f,
  f1: texture_2d<f32>, f2: texture_2d<f32>, rep: sampler) -> vec4f {
  var twist: f32 = sin(9.6 * u - scroll * 2.3 + seed) + 0.38 * sin(18.7 * u - scroll * 3.1 + seed * 5.1);
  var along: f32 = u * 1.41 + seed * 0.71 - scroll * 0.31;
  var roll: f32 = v + twist * 0.22;
  var vapor: f32 = bloomValue(textureSampleLevel(f2, rep, vec2f(along, 0.5 + roll * 0.32), 0));
  var fold: f32 = roll + (vapor - 0.22) * 0.21;
  var current: f32 = bloomValue(textureSampleLevel(f1, rep, vec2f(along * 0.76 - scroll * 0.12, saturate(0.5 + fold * 0.34)), 0));
  var mist: f32 = bloomValue(textureSampleLevel(f2, rep, vec2f(along * 1.73 + scroll * 0.24, 0.5 - fold * 0.23), 0));
  var envelope: f32 = smoothstep(0.0, 0.21, u) * (1.0 - smoothstep(0.72, 1.0, u)) * (1.0 - smoothstep(0.52, 1.0, abs(v)));
  var silk: f32 = exp2(-3.1 * fold * fold);
  var shine: f32 = 0.5 + 0.5 * sin(14.0 * u - 3.9 * scroll + seed + fold * 3.7);
  var base: f32 = silk * (0.043 + 0.27 * current + 0.51 * vapor + 0.29 * mist);
  var strand: f32 = 4.7 * roll + 0.21 * twist + 0.35 * sin(7.0 * u + seed - scroll) + seed;
  var strands: f32 = bloomTrace(fract(strand) - 0.5, 0.035, fwidth(strand));
  var coreDist: f32 = roll - 0.16 * sin(6.1 * u + seed - 1.6 * scroll);
  var lineLight: f32 = bloomTrace(coreDist, 0.014, fwidth(coreDist));
  var weave: f32 = (0.19 + 0.81 * shine) * (0.27 + current * 0.52 + mist * 0.78);
  var thread: f32 = strands * weave * (0.35 + 0.34 * charge) + lineLight * (0.13 + 0.45 * weave);
  var color: vec3f = tint * base * (0.84 + 0.89 * shine);

  var pearl: f32 = smoothstep(.33,.91,shine*.64+current*.38+.25*mist);
  var braid: f32 = exp2(-44.*coreDist*coreDist)*(.25+pearl+.35*weave);
  color += vec3f(1.51,.21,.65)*braid + vec3f(1.82,.85,.69)*lineLight*(.48+pearl);
  color += vec3f(.47,.049,.24)*silk*(.27+.53*current+.21*shine);
  color += vec3f(0.14, 0.035, 0.26) * (vapor + mist) * silk;
  color += mix(vec3f(0.93, 0.15, 0.52), vec3f(1.22, 0.53, 0.68), shine) * thread;

  var mask: f32 = gain * envelope;
  color *= vec3f(.82,.91,.76) + vec3f(.24,.32,.22)*smoothstep(.45,1.6,color.r*mask);
  return vec4f(color * mask, saturate(mask * (0.41 * base + 0.21 * thread)));
}
`;

// gallery:glow.ts
var glowShader = `
fn bloomGlow(uv: vec4f, prm: vec4f, col: vec4f, worldPos: vec3f,
  t0: texture_2d<f32>, t1: texture_2d<f32>, t2: texture_2d<f32>, t3: texture_2d<f32>, t4: texture_2d<f32>, t5: texture_2d<f32>, t6: texture_2d<f32>, t7: texture_2d<f32>, rep: sampler, edgeSampler: sampler) -> vec4f {
  var p: vec2f = uv.xy;
  var kind: f32 = uv.z; var seed: f32 = uv.w;
  var q: vec4f = prm;
  var radialAA: f32 = fwidth(length(p)); var diamondAA: f32 = fwidth(abs(p.x) * 2.4 + abs(p.y));
  var r: f32 = length(p); var ang: f32 = atan2(p.y, p.x) / 6.2831853 + 0.5;
  var shape: f32 = 0.0; var core: f32 = 0.0; var dark: f32 = 0.0; var gain: f32 = 1.0;
  var extra: vec3f = vec3f(0.);

  var hotK: f32 = saturate(max(col.r, max(col.g, col.b)));
  var tuv: vec2f = saturate(p * 0.5 + 0.5);

  if (kind > 20.5) {
      let d = p.y + .42 * p.x * p.x;
      let flake = saturate(1. - p.x * p.x - 2. * d * d) * (.48 + .52 * smoothstep(-.15, .2, d));
      let flash = (exp2(-9. * r * r) + 3.4 * exp2(-69. * r * r)) * saturate(1. - r * r);
      return vec4f(col.rgb * select(flash, flake, kind > 21.5), 0.);
  }
  if (kind > 19.5)
  {

      var suv: vec2f = tuv;
      if (seed > 0.5) { suv.x = 1.0 - suv.x; }


      var drift: f32 = q.w;
      var flow: vec2f = vec2f(sin(drift + 6.28 * seed), cos(1.21 * drift + 4.2 * seed));
      var detailUV: vec2f = 0.5 + (suv - 0.5) * 1.23 + 0.14 * flow;
      var plume: f32 = bloomValue(textureSampleLevel(t2, edgeSampler, saturate(detailUV), 0));
      var distortion: vec2f = flow * ((plume - 0.5) * 0.10) * (1.0 - saturate(r));
      var m: f32 = bloomValue(textureSampleLevel(t2, edgeSampler, saturate(suv + distortion), 0));
      var separation: vec2f = p - q.xy;
      var lightK: f32 = q.z / (1.0 + dot(separation, separation) * 3.7);
      var billow: f32 = m * (0.71 + 0.35 * plume);
      shape = smoothstep(.01, .85, billow) * (1.0 - smoothstep(.18,.96,r)) * .68;
      gain = (0.44 + 0.67 * m) * col.a;
      var transmitted: vec3f = vec3f(1.5,.30,.55) * mix(vec3f(.73,.67,.84), vec3f(1.18,1.22,.63), saturate(4.3 * lightK));
      extra = transmitted * lightK * (0.29 + 0.66 * billow) * shape;
  }
  else if (kind > 9.5)
  {
      var chosen: vec4f;
      if (kind < 10.5) { chosen = textureSampleLevel(t0, rep, tuv, 0.); }
      else if (kind < 11.5) { chosen = textureSampleLevel(t1, edgeSampler, tuv, 0.); }
      else if (kind < 12.5) { chosen = textureSampleLevel(t2, edgeSampler, tuv, 0.); }
      else if (kind < 13.5) { chosen = textureSampleLevel(t3, rep, tuv, 0.); }
      else if (kind < 14.5) { chosen = textureSampleLevel(t4, rep, tuv, 0.); }
      else if (kind < 15.5) { chosen = textureSampleLevel(t5, rep, tuv, 0.); }
      else if (kind < 16.5) { chosen = textureSampleLevel(t6, edgeSampler, tuv, 0.); }
      else { chosen = textureSampleLevel(t7, rep, tuv, 0.); }
      var m: f32 = bloomValue(chosen);
      m *= mix(1.0, smoothstep(q.w * 0.6, q.w + 1e-3, r), step(0.001, q.w));
      shape = select(m, smoothstep(q.x, q.x + 0.06, m), q.x > 0.001);
      core = select(0., saturate((m - (1.0 - q.y)) / max(.001, q.y)), q.y > 0.001);
      if (kind < 11.5 && seed < 0.) {
        shape *= smoothstep(-.04, -seed, worldPos.y);
      }
      gain = q.z;
  }
  else if (kind < 0.5)
  {
      var g: f32 = saturate(1.0 - r);
      shape = pow(g, max(q.x, 0.5)) ;
      var width: f32 = max(q.y, 0.001);
      core = smoothstep(1.0 - width, 1.0 - width * 0.4, g) * step(0.01, q.y);
      gain = q.z;
  }
  else if (kind < 1.5)
  {

      var streakLine: f32 = exp(-abs(p.y) * q.x) * pow(saturate(1.0 - abs(p.x)), 1.6);
      var rays: f32 = pow(abs(cos(ang * 3.14159265 * q.y)), 26.0) * pow(saturate(1.0 - r), 2.2) * q.z;
      var dot0: f32 = pow(saturate(1.0 - r * 3.0), 2.0);
      shape = saturate(streakLine + rays + dot0);
      core = saturate(streakLine * 1.6 - 0.5 + dot0);
      gain = q.w;
  }
  else if (kind < 2.5)
  {
      var w: f32 = max(q.y, radialAA * 1.2);
      var flame: f32 = bloomRing(ang + seed, 24.0, r * 7.0 - seed * 3.0);
      var d: f32 = abs(r - q.x);
      var ring: f32 = 1.0 - smoothstep(w * 0.5, w, d);
      var corona: f32 = (1.0 - smoothstep(q.x, q.x + max(1e-4, q.w * (0.10 + 0.5 * flame)), r)) * step(q.x, r) * q.w;
      shape = saturate(ring + corona * 0.85);


      if (q.w < 0.001 && q.z < 0.001)
      {
          var sweep: f32 = fract(ang - seed);
          var head: f32 = exp2(-1450.0 * (sweep - .41) * (sweep - .41));
          var window: f32 = smoothstep(.0, .39, sweep) * (1.0 - smoothstep(.64, .99, sweep));
          shape *= (.09 + .93 * window + .69 * head) * saturate(q.y * 1.8 / max(w, 1e-4));
          core = .5 * head;
      }
      else { core = ring * saturate(q.w * 4.0 + q.z); }
      dark = (1.0 - smoothstep(q.x - w, q.x, r)) * q.z;
  }
  else if (kind < 3.5)
  {

      var d: f32 = abs(p.x) * 2.4 + abs(p.y);
      var w: f32 = max(diamondAA * 1.2, 0.02);
      shape = 1.0 - smoothstep(1.0 - w, 1.0, d);
      core = smoothstep(0.72, 0.8, d) * shape + step(0.0, p.x * (seed - 0.5)) * 0.35 * shape;
  }
  else if (kind < 4.5)
  {


      var cell: f32 = floor(seed * 3.999);
      var cuv: vec2f = (vec2f(cell % 2.0, floor(cell * 0.5)) + clamp(tuv, vec2f(.02), vec2f(.98))) * 0.5;
      var pt: vec4f = textureSampleLevel(t6, edgeSampler, cuv, 0);
      shape = smoothstep(0.30, 0.55, pt.a);
      var lum: f32 = sqrt(max(pt.r, max(pt.g, pt.b)));
      core = (1. - smoothstep(.30, .75, pt.a)) * shape * 0.35;
      gain = mix(0.50, 1.08, smoothstep(0.55, 1.0, lum)) * mix(0.8, 1.0, step(0.0, p.x * (seed - 0.5)));
  }
  else if (kind < 5.5)
  {

      var fade: f32 = (1. - smoothstep(.72, 1., r));
      var k: f32 = 36.0;
      var s1: f32 = bloomRing(ang + seed, k, r * 3.2 + q.x);
      var s2: f32 = bloomRing(ang + seed * 2.0 + r * 0.22, k * 2.0, r * 6.0 + q.x * 1.7);
      var streak: f32 = smoothstep(0.66, 0.72, s1 * 0.65 + s2 * 0.35) * smoothstep(0.05, 0.3, r) * fade;
      var wr: f32 = 0.035;
      var ring: f32 = (1.0 - smoothstep(0.0, wr, abs(r - q.y))) + (1.0 - smoothstep(0.0, wr * 4.0, q.y - r)) * step(r, q.y) * 0.18;
      ring *= q.z;

      var pet: f32 = abs(cos(ang * 6.2831853 * 4.0));
      var edge1: f32 = abs(r - (0.20 + 0.20 * pow(pet, 0.7)));
      var pet2: f32 = abs(sin(ang * 6.2831853 * 4.0));
      var edge2: f32 = abs(r - (0.12 + 0.12 * pow(pet2, 0.7)));
      var ew: f32 = max(radialAA * 1.5, 0.004);
      var emblem: f32 = ((1.0 - smoothstep(ew, ew * 2.0, edge1)) + (1.0 - smoothstep(ew, ew * 2.0, edge2)) * 0.7 + (1.0 - smoothstep(ew, ew * 2.0, abs(r - 0.46))) * 0.6) * q.w;
      var pool: f32 = pow(saturate(1.0 - r * 2.6), 2.0) * 0.4;
      shape = saturate(streak * 0.4 + ring + emblem * 0.8 + pool) * fade;
      core = saturate(ring * 0.7 + emblem * 0.25 + pool * 0.6);
  }
  else if (kind < 6.5)
  {

      var n1: f32 = bloomRing(ang + seed, 26.0, q.x); var n2: f32 = bloomRing(ang + seed * 3.1, 60.0, q.x * 1.7 + 5.0);
      var s: f32 = smoothstep(q.y, q.y + 0.22, n1 * 0.65 + n2 * 0.35);
      var fall: f32 = pow(saturate(1.0 - r), 1.5) * smoothstep(0.0, 0.07, r);
      shape = saturate(s * fall + pow(saturate(1.0 - r * 2.6), 2.0) * 0.5);
      core = pow(saturate(1.0 - r * 2.6), 2.0) * s * 0.4;
      gain = q.z;
  }
  else if (kind < 7.5)
  {

      var sp: vec2f = p * vec2f(2.2, 1.6);
      var n: f32 = bloomNoise(sp + vec2f(seed * 7.0, -q.x)) * 0.5 + bloomNoise(sp * 2.3 + vec2f(-seed * 3.0, -q.x * 1.7)) * 0.32 + bloomNoise(sp * 5.1 + vec2f(seed, -q.x * 2.6)) * 0.18;
      var mask: f32 = pow(saturate(1.0 - r), max(q.y, 0.3)) * smoothstep(-1.0, -0.55, p.y);
      var m: f32 = n * mask * 2.0;
      var lo: f32 = mix(0.15, 0.6, q.w);
      shape = smoothstep(lo, lo + 0.3, m) * mix(0.6, 1.0, smoothstep(lo + 0.2, lo + 0.5, m));
      gain = q.z;
  }
  else if (kind < 8.5)
  {

      var st: f32 = bloomRing(ang + seed, 48.0, 0.5) * 0.6 + bloomRing(ang + seed * 2.0, 110.0, 3.5) * 0.4;
      var edge: f32 = q.x + (st - 0.5) * q.y;
      var m: f32 = smoothstep(edge - q.w, edge, r);

      m *= mix(0.16, 1.0, smoothstep(seed - 0.03, seed + 0.12, p.y));
      shape = m * mix(1.0, 0.5 + 0.5 * st, saturate(q.x * 2.0 + 0.6));
      core = m * 0.21 * (1.0 - smoothstep(edge, edge + 0.5, r));
      gain = q.z;
  }
  else
  {

      var dir: vec2f = p / max(r, 1e-4);
      var sector: f32 = smoothstep(cos(q.x), cos(q.x * 0.55), dir.y);
      var st: f32 = bloomRing(ang + seed, 64.0, r * 2.0);
      var body: f32 = smoothstep(0.38, 0.62, st * 0.7 + sector * 0.42);
      var front: f32 = (1. - smoothstep(q.y - .3, q.y, r)) * smoothstep(0.02, 0.1, r);
      var rim: f32 = 1.0 - smoothstep(0.0, 0.045, abs(r - q.y));
      shape = saturate(sector * front * body + rim * sector) * (1. - smoothstep(.85, 1., r));
      core = saturate(rim + pow(saturate(1.0 - r / max(q.y, 0.01)), 3.0) * 0.5);
      gain = q.z;
  }

  var rgb: vec3f = (mix(col.rgb, vec3f(1.,.88,.94) * hotK, saturate(core)) * shape * gain + extra);
  var a: f32 = saturate(shape * col.a + dark);
  var peak: f32 = max(rgb.r, max(rgb.g, rgb.b));
  rgb /= 1.0 + 0.36 * max(0.0, peak - 1.25);
  return vec4f(rgb * vec3f(1.14,1.25,1.08), a);

}
fn bloomRing(ang: f32, k: f32, r: f32) -> f32 {
  var a: f32 = fract(ang) * k; var i0: f32 = floor(a); var f: f32 = a - i0; f = f * f * (3.0 - 2.0 * f);
  var r0: f32 = floor(r); var fr: f32 = r - r0; fr = fr * fr * (3.0 - 2.0 * fr);
  var i1: f32 = (i0 + 1.0) % k;
  return mix(mix(bloomHash(vec2f(i0, r0)), bloomHash(vec2f(i1, r0)), f), mix(bloomHash(vec2f(i0, r0 + 1.0)), bloomHash(vec2f(i1, r0 + 1.0)), f), fr);
}
`;

// gallery:materials.ts
var value = `
fn bloomValue(t: vec4f) -> f32 {
  return sqrt(max(t.r, max(t.g, t.b))) * t.a;
}
`;
var hair = `
fn bloomTrace(d: f32, w: f32, width: f32) -> f32 {
  let px = max(width, .0001);
  return saturate((w + .57 * px - abs(d)) / px) * saturate(2. * w / px);
}
`;
var noise = `
fn bloomHash(p: vec2f) -> f32 {
  var q = fract(p.xyx * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
fn bloomNoise(uv: vec2f) -> f32 {
  let p = floor(uv);
  var f = fract(uv);
  f = f * f * (3. - 2. * f);
  return mix(mix(bloomHash(p), bloomHash(p + vec2f(1., 0.)), f.x),
             mix(bloomHash(p + vec2f(0., 1.)), bloomHash(p + vec2f(1., 1.)), f.x), f.y);
}
`;
var veil = `
fn bloomVeil(uv: vec4f, col: vec4f) -> vec4f {
  return vec4f(0., 0., 0., sqrt(saturate(1. - length(uv.xy))) * col.a);
}
`;
var names = [
  "StreakTex",
  "VeinTex",
  "TipTex",
  "F1",
  "F2",
  "F3",
  "F4",
  "T0",
  "T1",
  "T2",
  "T3",
  "T4",
  "T5",
  "T6",
  "T7",
  "Scar",
  "Stone"
];
async function textures() {
  const loader = new PackLoader();
  const result = {};
  const loaded = await Promise.allSettled(
    names.map(async (name) => {
      const tex = await loader.loadAsync(assetUrl("fx/bloom/tex/") + name + (name === "Stone" ? ".jpg" : ".png"));
      tex.name = "Bloom " + name;
      tex.colorSpace = name === "Scar" ? T2.NoColorSpace : T2.SRGBColorSpace;
      const clamp = ["T1", "T2", "T6", "F4"].includes(name);
      tex.wrapS = clamp ? T2.ClampToEdgeWrapping : T2.RepeatWrapping;
      tex.wrapT = clamp || name === "TipTex" ? T2.ClampToEdgeWrapping : T2.RepeatWrapping;
      tex.generateMipmaps = name === "Scar";
      tex.minFilter = name === "Scar" ? T2.LinearMipMapLinearFilter : T2.LinearFilter;
      if (name === "Scar") tex.anisotropy = 4;
      tex.magFilter = T2.LinearFilter;
      result[name] = tex;
    })
  );
  const failed = loaded.find((x) => x.status === "rejected");
  if (failed?.status === "rejected") {
    for (const tex of Object.values(result)) tex.dispose();
    throw failed.reason;
  }
  return result;
}
function material(fragment, depth = true) {
  const mat = new T2.NodeMaterial();
  mat.fragmentNode = fragment;
  mat.transparent = true;
  mat.fog = false;
  mat.depthTest = depth;
  mat.depthWrite = false;
  mat.side = T2.DoubleSide;
  mat.forceSinglePass = true;
  mat.blending = T2.CustomBlending;
  mat.blendSrc = T2.OneFactor;
  mat.blendDst = T2.OneMinusSrcAlphaFactor;
  mat.blendSrcAlpha = T2.ZeroFactor;
  mat.blendDstAlpha = T2.OneFactor;
  return mat;
}
var Heart = class {
  centre = uniform(new T2.Vector4(0, 0, 0, 2));
  power = uniform(new T2.Vector2(1, 0));
  set(origin, radius2, energy, time) {
    this.centre.value.set(origin.x, origin.y, origin.z, radius2);
    this.power.value.set(energy, time);
  }
};
function materials(tex) {
  const uv = attribute("bData", "vec4"), prm = attribute("bParams", "vec4"), col = attribute("bColor", "vec4");
  const common = { uv, prm, col };
  const petalFn = wgslFn(petalShader + value + hair);
  const flowFn = wgslFn(flowShader + value + noise + hair.replace(".0001", ".0003"));
  const glowFn = wgslFn(glowShader + value + noise);
  const veilFn = wgslFn(veil);
  function petals(heart) {
    return material(
      petalFn({
        ...common,
        worldPos: positionWorld,
        worldN: attribute("bNormal", "vec3"),
        eye: cameraPosition,
        centre: heart.centre,
        powerTime: heart.power,
        streak: texture(tex.StreakTex),
        vein: texture(tex.VeinTex),
        tipTex: texture(tex.TipTex),
        rep: sampler(tex.StreakTex),
        lipSampler: sampler(tex.TipTex)
      })
    );
  }
  const glow = glowFn({
    ...common,
    worldPos: positionWorld,
    t0: texture(tex.T0),
    t1: texture(tex.T1),
    t2: texture(tex.T2),
    t3: texture(tex.T3),
    t4: texture(tex.T4),
    t5: texture(tex.T5),
    t6: texture(tex.T6),
    t7: texture(tex.T7),
    rep: sampler(tex.T0),
    edgeSampler: sampler(tex.T1)
  });
  const flow = flowFn({
    ...common,
    f1: texture(tex.F1),
    f2: texture(tex.F2),
    f3: texture(tex.F3),
    f4: texture(tex.F4),
    rep: sampler(tex.F1),
    edgeSampler: sampler(tex.F4)
  });
  const scars = material(
    wgslFn(scarShader + crustShade)({
      data: uv,
      prm,
      col,
      atlas: texture(tex.Scar),
      stone: texture(tex.Stone),
      rep: sampler(tex.Scar)
    })
  );
  scars.vertexNode = wgslFn(crustVertex)({
    p: positionGeometry,
    eye: cameraPosition,
    view: cameraViewMatrix,
    proj: cameraProjectionMatrix
  });
  const wash = material(wgslFn(washShader)({ data: uv }));
  return {
    petals,
    wash,
    scars,
    veil: material(veilFn({ uv, col }), false),
    back: material(glow),
    glow: material(glow),
    flow: material(flow)
  };
}

// gallery:motes.ts
var dot = 0;
var shard = 3;
var flake = 4;
var dt = 1 / 60;
var rates = 6;
var seed = 408077211;
function copy(m) {
  return { ...m, p: m.p.clone(), v: m.v.clone() };
}
var Motes = class {
  rng = seed;
  emit = new Array(rates).fill(0);
  particles = [];
  checkpoints = [];
  tick = 0;
  rnd() {
    let x = this.rng;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rng = x >>> 0;
    return this.rng / 4294967296;
  }
  range(lo, hi) {
    return mix(lo, hi, this.rnd());
  }
  sphere(inside = false) {
    const h = this.range(-1, 1), a = this.rnd() * tau, r = sqrt(max(0, 1 - h * h));
    const p = vec(cos(a) * r, h, -sin(a) * r);
    return inside ? p.multiplyScalar(Math.cbrt(this.rnd())) : p;
  }
  spawn(kind, p, v, life, size2, col, drag = 0, gravity = 0, goal = 0, pull = 0, swirl = 0, flutter = 0) {
    if (this.particles.length >= 4200) return;
    this.particles.push({
      p,
      v,
      age: 0,
      life,
      size: size2,
      col,
      drag,
      gravity,
      goal,
      pull,
      swirl,
      flutter,
      kind,
      seed: this.rnd(),
      spin: (this.rnd() - 0.5) * 14,
      axis: this.sphere()
    });
  }
  amount(index, rate) {
    const total = this.emit[index] + dt * rate, n = Math.floor(total);
    this.emit[index] = total - n;
    return n;
  }
  step(s, t) {
    const { target, front, side, aim, launch, burstAt } = s;
    const crossed = (time) => this.tick === Math.ceil(time * 60 - 1e-6);
    const rnd = () => this.rnd(), range = (a, b) => this.range(a, b);
    const sample = s.host.at(max(0, t - 2 * dt));
    const point = s.tip(sample), arrow2 = sample.marks.m_ArrowDir ?? aim;
    const heart = add(target, up, 2.3), ring = add(target, up, 5.6);
    const goals = [point, heart, ring];
    for (let i = 0; i < 6; i++) {
      if (!crossed(petalTime(i))) continue;
      for (let n = 0; n < 16; n++) {
        const d = this.sphere();
        d.addScaledVector(arrow2, -min(0, d.dot(arrow2)) * 1.6);
        this.spawn(
          n % 3 ? shard : dot,
          add(point, d, 0.1),
          d.normalize().multiplyScalar(range(1.2, 3.6)),
          range(0.35, 0.7),
          range(0.02, 0.05),
          light(n % 2 ? white : blush, 1.2),
          3.5
        );
      }
    }
    if (crossed(full)) {
      for (let n = 0; n < 60; n++) {
        const d = this.sphere();
        this.spawn(
          n % 2 ? shard : dot,
          add(point, d, 0.15),
          scale(d, range(2, 6)),
          range(0.4, 0.9),
          range(0.025, 0.06),
          light(n % 3 ? blush : white, 1.3),
          4
        );
      }
    }
    if (crossed(release)) {
      for (let n = 0; n < 150; n++) {
        const d = this.sphere();
        this.spawn(
          n % 3 ? dot : shard,
          add(burstAt, d, range(0.1, 0.5)),
          linear(d, range(1.5, 7), aim, 3),
          range(0.4, 1),
          range(0.02, 0.06),
          light(n % 2 ? blush : warm, range(1.2, 2.4)),
          3.5
        );
      }
      for (let n = 0; n < 110; n++) {
        const d = add(aim, this.sphere(true), 0.55).normalize();
        const kind = n % 3 === 0 ? dot : n % 3 === 1 ? shard : flake;
        this.spawn(
          kind,
          add(launch, d, range(0, 0.6)),
          scale(d, range(5, 22)),
          range(0.35, 0.9),
          kind === flake ? range(0.06, 0.14) : range(0.03, 0.07),
          kind === flake ? solid(blush, 0.85) : light(n % 2 ? blush : white, 1.3),
          2.6,
          kind === flake ? 2 : 0
        );
      }
    }
    if (t >= release && t <= land) {
      const k = s.flight(t - dt);
      const head = s.path(k), velocity = s.direction(k).multiplyScalar(target.distanceTo(launch) / (land - release));
      for (let n = this.amount(1, 150); n > 0; n--) {
        const d = this.sphere(true);
        this.spawn(
          rnd() < 0.8 ? flake : dot,
          add(head, d, 0.35),
          linear(velocity, 0.18, d, 1.6),
          range(0.8, 1.7),
          range(0.09, 0.24),
          solid(rnd() < 0.5 ? blush : rose, 0.85, 1.1),
          1.6,
          1.6,
          0,
          0,
          0,
          3
        );
      }
    }
    if (crossed(land)) {
      for (let n = 0; n < 220; n++) {
        const d = orbit(side, front, rnd() * tau).multiplyScalar(range(0.3, 1)).addScaledVector(up, range(0.25, 1.3));
        const kind = n % 4 === 0 ? dot : n % 4 === 1 ? flake : shard;
        this.spawn(
          kind,
          add(target, up, 0.3).addScaledVector(d, 0.4),
          d.normalize().multiplyScalar(range(4, 17)),
          range(0.5, 1.2),
          kind === flake ? range(0.08, 0.2) : range(0.04, 0.1),
          kind === flake ? solid(rose, 0.85) : light(n % 2 ? blush : white, 1.3),
          2.2,
          5
        );
      }
    }
    if (crossed(burst)) {
      const count = s.host.params.burstMotes ?? 900;
      for (let n = 0; n < count; n++) {
        const a = rnd() * tau, e = range(0.04, 1.25);
        const d = orbit(side, front, a).multiplyScalar(cos(e)).addScaledVector(up, sin(e));
        const kind = n % 5 === 0 ? dot : n % 5 === 1 ? shard : flake;
        const speed = range(6, 34);
        this.spawn(
          kind,
          add(target, up, 2).addScaledVector(d, range(0.5, 2.5)),
          scale(d, speed),
          range(1, 2.3),
          kind === flake ? range(0.14, 0.42) : range(0.05, 0.14),
          kind === flake ? solid(n % 2 ? rose : blush, 0.9) : light(n % 3 ? rose : white, 1.1),
          kind === flake ? 2.4 : 1.6,
          kind === flake ? 3 : 4,
          0,
          0,
          0,
          kind === flake ? 5 : 0
        );
      }
    }
    if (t > draw && t < release) {
      for (let n = this.amount(0, 40 + 38 * openCount(t)); n > 0; n--) {
        const d = this.sphere();
        d.addScaledVector(arrow2, -max(0, d.dot(arrow2)) * 1.5).normalize();
        this.spawn(
          dot,
          add(point, d, range(1.6, 3.4)),
          scale(cross(d, up), 1.5),
          range(0.5, 0.9),
          range(0.018, 0.04),
          light(rnd() < 0.4 ? white : blush, 1.2),
          1.2,
          0,
          0,
          16,
          3
        );
      }
    }
    if (t > gather - 0.2 && t < burst - 0.1) {
      for (let n = this.amount(2, 150 * smooth(gather - 0.2, gather + 0.5, t)); n > 0; n--) {
        const p = add(target, orbit(side, front, rnd() * tau), range(7, 17)).addScaledVector(
          up,
          range(0.1, 1.6)
        );
        const leaf = rnd() < 0.35;
        this.spawn(
          leaf ? flake : dot,
          p,
          vec(),
          range(0.9, 1.5),
          leaf ? range(0.08, 0.18) : range(0.03, 0.07),
          leaf ? solid(rose, 0.8) : light(rnd() < 0.3 ? white : blush, 1.2),
          0.9,
          0,
          1,
          26,
          9
        );
      }
    }
    if (t > drop - 0.3 && t < burst) {
      for (let n = this.amount(3, 170); n > 0; n--) {
        const round = orbit(side, front, rnd() * tau);
        const p = add(target, round, range(1.8, 5.5)).addScaledVector(up, range(0.2, 3));
        this.spawn(
          dot,
          p,
          linear(cross(up, round), 7, up, 2),
          range(0.8, 1.3),
          range(0.03, 0.06),
          light(rnd() < 0.35 ? white : rose, 1.25),
          0.8,
          0,
          2,
          14,
          16
        );
      }
    }
    if (t > burst + 0.3 && t < fade + 0.5) {
      for (let n = this.amount(0, 110); n > 0; n--) {
        const p = add(target, orbit(side, front, rnd() * tau), sqrt(rnd()) * 16).addScaledVector(
          up,
          range(4, 13)
        );
        this.spawn(
          flake,
          p,
          vec(range(-1, 1), -1.5, range(-1, 1)),
          range(1.4, 2.6),
          range(0.1, 0.46),
          solid(rnd() < 0.3 ? deep : rnd() < 0.5 ? blush : rose, 0.9, range(0.45, 1.5)),
          1.2,
          2.2,
          0,
          0,
          0,
          5
        );
      }
    }
    if (t >= land && t < fade + 0.3) {
      const open2 = t >= burst;
      const rate = 60 + 90 * smooth(drop, burst, t) + (open2 ? 60 + 190 * exp(-(t - burst) * 0.9) : 0);
      for (let n = this.amount(4, rate); n > 0; n--) {
        const p = add(target, orbit(side, front, rnd() * tau), sqrt(rnd()) * (open2 ? 15 : 6)).addScaledVector(
          up,
          range(0.1, open2 ? 5 : 2.5)
        );
        const pick = rnd();
        this.spawn(
          dot,
          p,
          vec(range(-0.7, 0.7), range(1.2, 4.6), range(-0.7, 0.7)),
          range(1.2, 2.6),
          rnd() > 0.9 ? range(0.09, 0.17) : range(0.02, 0.06),
          light(pick < 0.35 ? warm : pick < 0.65 ? blush : rose, range(0.7, 2.6)),
          0.5,
          -0.8,
          0,
          0,
          0,
          3.5
        );
      }
      if (open2) {
        const eye = sample.marks.m_Eye ?? add(sample.hero, front, -7).addScaledVector(up, 3);
        const view = sample.marks.m_CamF ?? sub(heart, eye).normalize();
        const r = cross(up, view).normalize(), u = cross(view, r);
        for (let n = this.amount(5, 16); n > 0; n--) {
          const p = add(eye, view, range(2.5, 7)).addScaledVector(r, range(-3.5, 3.5)).addScaledVector(u, range(0.6, 2.4));
          this.spawn(
            flake,
            p,
            vec(range(-1, 1), -1.2, range(-1, 1)),
            range(1.2, 2),
            range(0.06, 0.13),
            solid(rnd() < 0.5 ? deep : magenta, 0.92, range(0.5, 1.3)),
            1.2,
            1.8,
            0,
            0,
            0,
            5
          );
        }
      }
    }
    const all = this.particles, to = vec();
    for (let i = 0; i < all.length; i++) {
      const m = all[i];
      m.age += dt;
      let dead = m.age >= m.life;
      if (!dead && (m.pull || m.swirl)) {
        to.copy(goals[m.goal]).sub(m.p);
        const d = to.length();
        if (m.pull > 0 && d < 0.22) dead = true;
        else {
          to.divideScalar(max(d, 1e-4));
          m.v.addScaledVector(to, m.pull * dt);
          m.v.x -= to.z * m.swirl * dt;
          m.v.z += to.x * m.swirl * dt;
        }
      }
      if (dead) {
        all[i] = all[all.length - 1];
        all.pop();
        i--;
        continue;
      }
      m.v.y -= m.gravity * dt;
      if (m.flutter) {
        const a = m.age * (3.1 + m.seed * 2.3) + m.seed * 40;
        m.v.x += sin(a) * m.flutter * dt;
        m.v.y += sin(a * 1.31 + 1.7) * 0.35 * m.flutter * dt;
        m.v.z -= cos(a * 0.83) * m.flutter * dt;
      }
      m.v.divideScalar(1 + m.drag * dt);
      m.p.addScaledVector(m.v, dt);
    }
  }
  draw(s) {
    const { t, glow, view } = s;
    if (t < draw || t >= 11.8) return;
    const target = Math.floor(t * 60 + 1e-4);
    const block = Math.floor(target / 30);
    if (target < this.tick || this.tick < block * 30 && this.checkpoints[block]) {
      const snapshot = this.checkpoints[block];
      this.tick = snapshot ? block * 30 : 0;
      this.rng = snapshot?.rng ?? seed;
      this.emit = snapshot?.emit.slice() ?? new Array(rates).fill(0);
      this.particles = snapshot?.particles.map(copy) ?? [];
    }
    while (this.tick < target) {
      this.tick++;
      this.step(s, this.tick / 60);
      if (this.tick % 30 === 0 && !this.checkpoints[this.tick / 30]) {
        this.checkpoints[this.tick / 30] = {
          rng: this.rng,
          emit: this.emit.slice(),
          particles: this.particles.map(copy)
        };
      }
    }
    const partial = max(0, t - target / 60);
    for (const m of this.particles) {
      const age = m.age + partial, k = age / m.life;
      const fade2 = sat(k * 8) * sat((1 - k) * 3.2);
      const c = solid(m.col, m.col[3] * fade2, fade2);
      const p = add(m.p, m.v, partial);
      if (m.kind === dot) {
        const sv = add(m.v, view, -m.v.dot(view)), speed = sv.length();
        const along = speed > 0.05 ? sv.divideScalar(speed) : s.right;
        const across = cross(along, view);
        const len = m.size * (1 + min(speed * 0.09, 7));
        glow.quad(p, scale(along, len), scale(across, m.size), 0, m.seed, [2.2, 0.45, 1.5, 0], c);
      } else {
        const angle = m.spin * age + m.seed * 6.283;
        const a = cross(m.axis, abs(m.axis.y) < 0.9 ? up : right).normalize(), b = cross(m.axis, a);
        const size2 = m.size * (0.4 + 0.6 * sat(k * 10) * sat((1 - k) * 2.5));
        const r = orbit(a, b, angle).multiplyScalar(size2 * (m.kind === shard ? 0.5 : 0.62));
        const u = linear(m.axis, 0.82, linear(b, cos(angle), a, -sin(angle)), 0.57).normalize().multiplyScalar(size2);
        glow.quad(p, r, u, m.kind, m.seed, [0, 0, 0, 0], c);
      }
    }
  }
  dispose() {
    this.checkpoints.length = this.particles.length = 0;
  }
};

// gallery:optics.ts
import * as T3 from "three/webgpu";
import {
  cameraFar,
  cameraNear,
  perspectiveDepthToViewZ,
  positionGeometry as positionGeometry2,
  sampler as sampler2,
  screenUV,
  uniform as uniform2,
  vec4,
  viewportTexture,
  wgslFn as wgslFn2
} from "three/tsl";
var lensShader = `
fn bloomOptics(uv: vec2f, buf: texture_2d<f32>, smp: sampler, lens: vec4f, wave: vec4f, blur: vec4f,
               ctl: vec4f, ink: vec4f, depth: f32, nearLimit: f32, front: vec4f, air: vec4f, actor: vec4f) -> vec4f {
  let aspect = vec2f(ctl.x, 1.);
  var src = uv;
  let cover = smoothstep(nearLimit * .82, nearLimit * .95, depth);
  if (lens.w * cover > 0.) {
    let delta = (uv - lens.xy) * aspect;
    let r = length(delta) + 1e-5;
    let radius = lens.z;
    let fall = saturate(1. - r / (radius * 8.));
    let k = min(cover * lens.w * radius * radius / (r * r + radius * radius) * fall * fall, .985);
    var twist = cover * ctl.z * min(radius / r, 1.6) * fall * fall;
    twist += sin(ctl.w * 2.6 - r / radius * 5.) * .09 * min(radius / r, 1.) * fall * saturate(ctl.z * 4.);
    let p = delta * (1. - k);
    let sn = sin(twist); let cs = cos(twist);
    src = lens.xy + vec2f(p.x * cs - p.y * sn, p.x * sn + p.y * cs) / aspect;
  }
  var kick = vec2f(0.);
  var deflect = vec2f(0.);
  if (front.w > 0.) {
    let v = (uv-front.xy)*aspect / max(.002, front.z);
    let r = max(length(v), .00001);
    if (r < 1.) {
      let n = v/r;
      let phase = air.y;
      let swirl = sin(6.4*v.x + 3.6*v.y + phase*1.3)*cos(5.8*v.y - 2.2*v.x + phase*.87);
      let pulse = r - air.z + .082*swirl;
      let compress = exp2(-36.*pulse*pulse) - .72*exp2(-52.*(pulse-.225)*(pulse-.225));
      let heat = .38*sin(17.*v.y + phase*1.84 + swirl*2.) + .62*swirl;
      let gate = smoothstep(.083,air.z*.71,r)*(1.-smoothstep(.78,1.,r));
      let visible = smoothstep(air.x-.54,air.x+.23,depth);
      deflect += (n*(compress+.47*heat)+vec2f(n.y,-n.x)*(.57*heat))*gate*visible*front.w;
    }
  }
  if (wave.w > 0.) {
    let d = (uv - wave.xy) * aspect;
    let r = length(d) + 1e-5;
    let x = (r - wave.z) / max(ctl.y, .0001);
    kick = -d / r * (x * exp(-x * x) * 2.33 * wave.w);
    if (wave.w > .004 && wave.z > .02) {
      let ratio = r/wave.z;
      if (ratio < 1.1 && ratio > .21) {
        let n = d/r;
        let phase = 17.*ctl.w;
        let curl = sin(n.x*12.+phase)*sin(n.y*16.-.72*phase);
        let edge = (ratio-.78+.057*curl)*6.;
        let fade = smoothstep(.004,.039,wave.w)*smoothstep(.026,.135,wave.z);
        deflect += (n*edge+vec2f(n.y,-n.x)*curl*.33)*exp2(-edge*edge)*fade*.0165;
      }
    }
  }
  if (front.w + wave.w > 0.) {
    let inset = min(uv,1.-uv)*aspect;
    let edge = smoothstep(.001,.036,min(inset.x,inset.y));
    let drag = deflect * edge * inverseSqrt(1.+dot(deflect,deflect)*2150.);
    var cover = 1.;
    if (actor.z > 0.) {
      let scale = vec2f(1.,.49)/max(.005,actor.z);
      let toActor = (uv-actor.xy)*aspect*scale;
      cover = smoothstep(.61,1.26,min(length(toActor),length(toActor+drag*scale)));
    }
    src += (kick+drag*cover)/aspect;
  }
  var c: vec3f;
  if (blur.z < 1e-5) {
    c = textureSampleLevel(buf, smp, src, 0.).rgb;
  } else {
    let delta = src - blur.xy;
    let s = blur.z * saturate(length(delta) / .4);
    let px = uv * vec2f(textureDimensions(buf));
    let grain = fract(52.9829189 * fract(dot(px,vec2f(.06711056,.00583715))));
    let base = delta * (s * (-.2 + grain * .1));
    let spread = delta * (s * .12);
    let fringe = (src - .5) * (s * .05);
    for (var channel = 0; channel < 3; channel++) {
      let p = src + fringe * f32(channel) + base;
      c[channel] = mix(textureSampleLevel(buf,smp,p,0.)[channel], textureSampleLevel(buf,smp,p+spread,0.)[channel], .75);
    }
  }
  if (ink.x > .001) {
    let p = src * aspect;
    let n = bloomInkNoise(p * 90.) * .6 + bloomInkNoise(p * 23. + 7.3) * .4;
    let blot = bloomInkNoise(p * 6. + 3.1);
    let lum = dot(c, vec3f(.299, .587, .114));
    let thr = ink.z; let rough = ink.w;
    let x = lum + (n - .5) * thr * rough;
    let solid = smoothstep(thr * .92, thr * 1.08, x);
    let falloff = min(thr,1.57);
    let wash = smoothstep(falloff * .22, falloff * .8, lum + (blot - .5) * falloff * rough * 1.6) * (.3 + .25 * n);
    let paper = mix(vec3f(.004, .004, .012), vec3f(1.87, 1.85, 2.03), max(solid, wash * .55 * (1. - solid)));
    c = mix(c, paper, ink.x);
  }
  return vec4f(mix(c, vec3f(1.25, 1.22, 1.3), ink.y), 1.);
}
fn bloomInkHash(p: vec2f) -> f32 {
  return fract(sin(dot(p, vec2f(127.1,311.7))) * 43758.5453);
}
fn bloomInkNoise(p: vec2f) -> f32 {
  let i = floor(p); var f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(bloomInkHash(i), bloomInkHash(i + vec2f(1.,0.)), f.x),
             mix(bloomInkHash(i + vec2f(0.,1.)), bloomInkHash(i + vec2f(1.,1.)), f.x), f.y);
}
`;
var Optics = class {
  image = new T3.FramebufferTexture(1, 1);
  source = viewportTexture(screenUV, null, this.image);
  depthImage = new T3.DepthTexture(1, 1);
  depth = new T3.ViewportDepthTextureNode(screenUV, null, this.depthImage);
  nearLimit = uniform2(0.5);
  starts = /* @__PURE__ */ new Map();
  mesh;
  lens = uniform2(new T3.Vector4());
  front = uniform2(new T3.Vector4());
  actor = uniform2(new T3.Vector4());
  air = uniform2(new T3.Vector4());
  wave = uniform2(new T3.Vector4());
  blur = uniform2(new T3.Vector4());
  ctl = uniform2(new T3.Vector4());
  ink = uniform2(new T3.Vector4());
  constructor(s) {
    for (const start of [full, release, land, burst]) {
      const first = s.host.samples.find((v) => (v.marks.Clock?.x ?? v.t) >= start);
      this.starts.set(start, first?.marks.game?.z ?? start * 60);
    }
    this.image.type = T3.HalfFloatType;
    this.image.minFilter = this.image.magFilter = T3.LinearFilter;
    const mat = new T3.NodeMaterial();
    mat.vertexNode = vec4(positionGeometry2.xy, 0, 1);
    mat.fragmentNode = wgslFn2(lensShader)({
      depth: perspectiveDepthToViewZ(this.depth, cameraNear, cameraFar).negate(),
      nearLimit: this.nearLimit,
      uv: screenUV,
      buf: this.source,
      smp: sampler2(this.source),
      air: this.air,
      actor: this.actor,
      front: this.front,
      lens: this.lens,
      wave: this.wave,
      blur: this.blur,
      ctl: this.ctl,
      ink: this.ink
    });
    mat.transparent = true;
    mat.blending = T3.NoBlending;
    mat.depthTest = mat.depthWrite = mat.fog = false;
    this.mesh = new T3.Mesh(new T3.PlaneGeometry(2, 2), mat);
    this.mesh.name = "Bloom Optics";
    this.mesh.layers.set(2);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 951;
    this.mesh.visible = false;
    s.host.root.add(this.mesh);
  }
  draw(s, f2) {
    const m = f2.marks, time = m.game?.x ?? s.t;
    const { t, target, host } = s;
    const lens = this.lens.value.set(0, 0, 0, 0), wave = this.wave.value.set(0, 0, 0, 0);
    const blur = this.blur.value.set(0, 0, 0, 0), ink = this.ink.value.set(0, 0, 0, 0);
    const front = this.front.value.set(0, 0, 0, 0), actor = this.actor.value.set(0, 0, 0, 0);
    const ctl = this.ctl.value.set(s.aspect, 0.05, 0, time);
    const project = (point, radius2, strength, output, limit) => {
      const z = -point.clone().applyMatrix4(host.camera.matrixWorldInverse).z;
      if (output === lens) this.nearLimit.value = max(0.5, z - radius2);
      if (z < 0.3) return;
      const size2 = radius2 / (z * Math.tan(s.fov * 0.5 * rad) * 2);
      const p = point.clone().project(host.camera);
      output.set(0.5 + 0.5 * p.x, 0.5 - 0.5 * p.y, min(size2, limit), strength);
    };
    const ageOf = (start) => t < start ? -1 : (s.frame - this.starts.get(start) + 1) / 60;
    const impact = (point, start, peak, span2) => {
      const age = ageOf(start);
      if (age < 0 || age >= span2) return;
      project(point, 1, 0, blur, 1);
      if (blur.z > 0) blur.z = peak * (1 - age / span2) ** 2;
    };
    if (t > draw + 0.3 && t < release) {
      project(s.point, 1.1, 0.16 * smooth(draw + 0.3, full, t), lens, 0.6);
      ctl.z = 0.08;
    } else if (t > gather + 0.2 && t < burst) {
      const k = smooth(gather + 0.2, drop, t) * (0.7 + 0.3 * smooth(drop, burst, t));
      project(add(target, up, 2.3), 5.5, 0.26 * k, lens, 0.6);
      ctl.z = 0.16 * k;
    }
    impact(s.point, full, 0.32, 0.3);
    impact(s.launch, release, 0.5, 0.3);
    impact(add(target, up), land, 0.4, 0.3);
    impact(add(target, up, 2), burst, 1.18, 0.52);
    const a = t - land, b = t - burst;
    if (a >= 0 && a < 0.04) ink.set(1, 0, 0.54, 0.35);
    else if (a >= 0.04 && a < 0.2) ink.y = 0.3 * (1 - (a - 0.04) / 0.16) ** 2;
    const landing = ageOf(land), pulse = ageOf(burst);
    const when = b < 0 ? landing : pulse;
    const span = b < 0 ? 0.45 : 0.7;
    if (when >= 0 && when < span) {
      if (b < 0) project(target, 12, 0.045, wave, 1.6);
      else project(add(target, up), 2.4 * hitRadius, 0.09, wave, 1.6);
      const decay = (1 - sat(when / span)) ** 2;
      ctl.y = max(wave.z * 0.16, 0.012);
      wave.z *= 1 - decay;
      wave.w *= decay;
    }
    if (m.scBlur && m.scWarp && m.scLens && m.scRipple && m.scLens4 && m.scRipple4 && m.scWarp4) {
      const aspect = m.scWarp.x / s.aspect;
      const u = (x) => 0.5 + (x - 0.5) * aspect;
      if (f2.source && m.scBlurCenter) blur.set(m.scBlurCenter.x, m.scBlurCenter.y, m.scBlur.x, 0);
      else if (blur.z > 0) blur.z = m.scBlur.x;
      const power2 = m.scLens4.x, drift = m.scRipple4.x;
      if (f2.source) {
        lens.set(u(m.scLens.x), m.scLens.y, m.scLens.z, power2);
        this.nearLimit.value = max(0.5, m.scWarp.z);
        wave.set(u(m.scRipple.x), m.scRipple.y, m.scRipple.z, drift);
        ctl.y = m.scWarp.y;
      } else {
        const charging = t < land;
        if (power2 <= 0) lens.w = 0;
        else project(charging ? s.point : add(target, up, 2.3), charging ? 1.1 : 5.5, power2, lens, 0.6);
        wave.w = 0;
        if (drift > 0) {
          const scale2 = m.scRipple.z * 0.16 / max(1e-4, m.scWarp.y);
          project(b < 0 ? target : add(target, up), b < 0 ? 12 : hitRadius * 2.4, drift, wave, 1.6);
          ctl.y = max(0.012, 0.16 * wave.z);
          wave.z *= scale2;
        }
      }
      ctl.z = m.scWarp4.x;
    }
    if (t < release && lens.w > 0) lens.z *= host.params.budSize ?? 1;
    if (b >= 0 && b < hitLife) {
      const phase = min(1, 1.16 * b / hitLife), rise = phase * (2 - phase);
      const span2 = (0.23 + rise) * hitRadius * 1.58, power2 = 7.4 * (1 - phase * phase);
      const z = -target.clone().applyMatrix4(host.camera.matrixWorldInverse).z;
      this.air.value.set(z - 0.72 * span2, 22 * b + 17, 0.48 + 0.18 * phase, 0);
      project(target, span2, 1.96 * power2 / 1080, front, 0.38);
      front.w = min(front.w, 0.29 * front.z);
      project(add(host.at(t - 1 / 60).hero, up, 0.74), 0.57, 1, actor, 0.226);
    }
    if (b >= 0) {
      if (b < 0.035) ink.set(1, 0, 1.765, 0.4);
      else if (b < 0.07) ink.y = 0.14;
      else if (b < 0.2) ink.y = 0.1 * (1 - (b - 0.07) / 0.13) ** 2;
    }
    this.mesh.visible = front.w + lens.w + wave.w + blur.z + ink.x + ink.y > 1e-4;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.depth.value.dispose();
    if (this.depth.value !== this.depthImage) this.depthImage.dispose();
    this.source.value.dispose();
    if (this.source.value !== this.image) this.image.dispose();
  }
};

// gallery:stage.ts
import * as T5 from "three/webgpu";

// gallery:geometry.ts
import * as T4 from "three/webgpu";

// gallery:bands.ts
var bands = {
  0: [
    31627,
    36458,
    31610,
    22783,
    16843,
    17947,
    22606,
    24066,
    21810,
    17446,
    18424,
    26038,
    35129,
    37351,
    30303,
    23723,
    26797,
    34554,
    32649,
    22905,
    17258,
    22710,
    29188,
    26096,
    18694,
    17494,
    25206
  ],
  1: [
    27641,
    27622,
    29199,
    31139,
    32536,
    32706,
    32415,
    32743,
    35397,
    37129,
    34530,
    29192,
    25269,
    27313,
    30264,
    27528,
    19070,
    10253,
    8149,
    16124,
    25813,
    30397,
    36200,
    39670,
    36509,
    30232,
    25166
  ],
  2: [
    10014,
    15814,
    23883,
    33657,
    40705,
    43079,
    43911,
    39970,
    26248,
    14810,
    15293,
    23987,
    31955,
    33351,
    28169,
    24170,
    24891,
    32227,
    40673,
    41460,
    34684,
    25827,
    17675,
    14940,
    16528,
    17186,
    21928
  ],
  3: [
    33649,
    32729,
    36225,
    41277,
    40122,
    32309,
    23633,
    23222,
    31200,
    36789,
    32050,
    21538,
    10439,
    10035,
    20807,
    31512,
    40146,
    43219,
    38711,
    33365,
    32695,
    32674,
    32649,
    32640,
    32647,
    32658,
    32664
  ],
  4: [
    42765,
    41456,
    43883,
    46108,
    43523,
    36987,
    31357,
    32188,
    38498,
    42962,
    41741,
    44007,
    51176,
    55275,
    51951,
    44913,
    38766,
    36282,
    36688,
    35881,
    33699,
    31564,
    29459,
    27325,
    25144,
    25733,
    32011
  ],
  5: [
    25365,
    20953,
    11336,
    5695,
    8560,
    15652,
    23213,
    27377,
    26712,
    25435,
    25249,
    23459,
    19301,
    14648,
    11788,
    11492,
    18397,
    30577,
    39972,
    43068,
    45871,
    47516,
    46069,
    43247,
    41434,
    43329,
    46008
  ],
  6: [
    38049,
    36913,
    28598,
    24304,
    30371,
    39247,
    43281,
    39502,
    33759,
    32642,
    28813,
    22188,
    21451,
    28371,
    37156,
    38402,
    31406,
    26261,
    30865,
    38448,
    36303,
    27833,
    24391,
    31172,
    42269,
    51095,
    47397
  ],
  7: [
    8278,
    7116,
    13359,
    19573,
    21208,
    25735,
    33487,
    39419,
    40633,
    39615,
    38268,
    37249,
    36954,
    36965,
    38206,
    40230,
    36795,
    27660,
    18072,
    12220,
    16798,
    28820,
    36534,
    36337,
    29017,
    19639,
    18182
  ],
  8: [
    29236,
    24163,
    17857,
    18422,
    24382,
    35912,
    44515,
    44403,
    39281,
    34594,
    30033,
    22998,
    13776,
    4798,
    4259,
    15783,
    28415,
    29907,
    25613,
    29009,
    38023,
    43393,
    40280,
    34813,
    32249,
    35342,
    40442
  ],
  9: [
    25353,
    25209,
    25057,
    25306,
    31574,
    41760,
    45414,
    39797,
    31954,
    32172,
    38977,
    42368,
    36441,
    29202,
    29081,
    32314,
    31038,
    23097,
    19164,
    25582,
    33928,
    33498,
    24873,
    14345,
    11625,
    21394,
    33684
  ],
  10: [
    39509,
    33458,
    24200,
    14225,
    5849,
    9227,
    22128,
    32816,
    41344,
    44776,
    41063,
    36456,
    35945,
    35945,
    35945,
    35945,
    35945,
    35650,
    33062,
    28776,
    25605,
    25030,
    26047,
    29696,
    34226,
    36772,
    36885
  ],
  11: [
    37994,
    43779,
    40928,
    36633,
    36128,
    42226,
    49946,
    55672,
    60354,
    60184,
    55702,
    52369,
    48089,
    34915,
    21353,
    17194,
    21505,
    26240,
    30752,
    37680,
    46862,
    55949,
    56750,
    43094,
    25225,
    18351,
    19713
  ],
  12: [
    34955,
    28746,
    20252,
    18718,
    26465,
    35420,
    36877,
    35702,
    34735,
    35059,
    36284,
    37156,
    33463,
    26684,
    25121,
    30917,
    38456,
    38567,
    32580,
    29939,
    36118,
    46531,
    55696,
    53529,
    42067,
    32426,
    29145
  ],
  13: [
    37871,
    27873,
    24166,
    29935,
    36526,
    34314,
    25866,
    24555,
    30810,
    34928,
    29746,
    22461,
    25558,
    34903,
    38571,
    31627,
    20242,
    11096,
    14507,
    26380,
    36475,
    48113,
    53683,
    46133,
    33902,
    23706,
    11453
  ],
  14: [
    23776,
    30107,
    31593,
    29671,
    30117,
    35826,
    42631,
    43069,
    32224,
    18026,
    9804,
    8880,
    20388,
    36113,
    42866,
    40321,
    30882,
    20091,
    17353,
    22700,
    29849,
    36344,
    41154,
    45062,
    49704,
    52801,
    50250
  ],
  15: [
    11927,
    13582,
    17407,
    20094,
    19667,
    17558,
    17376,
    24337,
    37078,
    47481,
    52971,
    47624,
    33737,
    23944,
    25687,
    29616,
    30569,
    30482,
    32541,
    37267,
    44497,
    50545,
    49694,
    44370,
    39118,
    32446,
    27057
  ],
  16: [
    29346,
    36489,
    43011,
    41185,
    32820,
    21827,
    11655,
    13325,
    24821,
    35003,
    38549,
    31536,
    23163,
    24238,
    33104,
    39737,
    38564,
    31868,
    28364,
    28334,
    28329,
    28315,
    28297,
    28283,
    25870,
    20382,
    19786
  ],
  17: [
    13444,
    9725,
    17432,
    29355,
    36885,
    35813,
    25668,
    18039,
    21549,
    31201,
    40979,
    44903,
    42539,
    40396,
    41157,
    45019,
    45568,
    39918,
    31564,
    20118,
    10986,
    13419,
    23059,
    31439,
    35502,
    31286,
    23308
  ],
  18: [
    49502,
    45813,
    33053,
    21285,
    12558,
    8168,
    9271,
    10816,
    8074,
    8109,
    15317,
    22749,
    23169,
    18477,
    22762,
    38281,
    52175,
    53505,
    48702,
    47222,
    46018,
    40926,
    32228,
    23282,
    19025,
    22404,
    27688
  ],
  31: [
    7128,
    15448,
    19898,
    19968,
    17124,
    18080,
    25065,
    35174,
    49461,
    57285,
    51775,
    41405,
    31019,
    20790,
    19578,
    26769,
    33307,
    38635,
    40419,
    36661,
    31811,
    29707,
    28291,
    30123,
    35713,
    41141,
    44463
  ],
  32: [
    43479,
    38642,
    29888,
    26917,
    33065,
    41606,
    43829,
    45279,
    46922,
    42695,
    33224,
    23488,
    10559,
    1157,
    4231,
    13997,
    22989,
    34526,
    43258,
    45115,
    43916,
    41602,
    33935,
    24104,
    18057,
    17155,
    16802
  ],
  33: [
    34903,
    25628,
    18385,
    19042,
    26750,
    32348,
    32651,
    32654,
    32666,
    32684,
    32698,
    34042,
    39445,
    41761,
    36421,
    27270,
    21804,
    26245,
    33565,
    33300,
    24973,
    22186,
    28481,
    34569,
    31405,
    21538,
    9751
  ],
  34: [
    11412,
    14743,
    24842,
    38370,
    47317,
    49077,
    46336,
    35256,
    21097,
    12828,
    12056,
    19151,
    35415,
    48892,
    50911,
    46381,
    44368,
    46550,
    49660,
    49391,
    47460,
    45291,
    40049,
    32076,
    24506,
    16858,
    10900
  ],
  35: [
    28307,
    22433,
    27342,
    40089,
    48523,
    49077,
    49077,
    49077,
    49077,
    49077,
    49646,
    51646,
    50455,
    44301,
    36857,
    29176,
    25365,
    31882,
    43438,
    51247,
    50974,
    40182,
    30442,
    32083,
    40615,
    42772,
    37432
  ],
  36: [
    25202,
    13078,
    10065,
    19318,
    30273,
    38899,
    41723,
    36303,
    29535,
    28397,
    32504,
    39889,
    41441,
    34898,
    26132,
    24884,
    31868,
    36995,
    32377,
    23426,
    19125,
    23321,
    30618,
    32699,
    32352,
    31002,
    29308
  ],
  37: [
    35933,
    40823,
    33655,
    21738,
    13699,
    6945,
    8671,
    20377,
    31817,
    37934,
    34172,
    23083,
    16424,
    20588,
    27030,
    27932,
    22581,
    17417,
    17372,
    15857,
    13387,
    15817,
    23237,
    31797,
    40707,
    45028,
    43117
  ],
  38: [
    19007,
    35445,
    48677,
    52175,
    50619,
    43389,
    34425,
    29953,
    30838,
    32586,
    35995,
    42218,
    49119,
    54552,
    53914,
    42387,
    26969,
    19223,
    18774,
    26621,
    38217,
    43671,
    40280,
    33903,
    25512,
    17421,
    11681
  ],
  39: [
    20042,
    20958,
    24446,
    25405,
    31868,
    42049,
    45531,
    39800,
    31081,
    25286,
    27045,
    33271,
    35931,
    37731,
    42398,
    42873,
    36430,
    27609,
    24431,
    32388,
    42078,
    42044,
    33143,
    21235,
    15759,
    22817,
    33810
  ],
  40: [
    28967,
    25006,
    30341,
    37074,
    32937,
    22893,
    19248,
    26410,
    37839,
    46518,
    42612,
    30848,
    21009,
    9003,
    2510,
    8826,
    20139,
    30156,
    42134,
    45359,
    36343,
    25380,
    16462,
    12423,
    16456,
    22681,
    24145
  ],
  41: [
    40481,
    32780,
    26542,
    17938,
    11957,
    16421,
    26818,
    36236,
    42248,
    38013,
    26558,
    19119,
    16622,
    19385,
    23912,
    24349,
    19708,
    17934,
    26951,
    42054,
    51408,
    52288,
    54282,
    56785,
    56452,
    53281,
    48846
  ],
  42: [
    33923,
    25377,
    18341,
    15286,
    18496,
    23376,
    23929,
    21319,
    18002,
    20397,
    28422,
    36850,
    40949,
    38875,
    36801,
    40900,
    49742,
    60234,
    62291,
    52593,
    41250,
    31115,
    21030,
    17190,
    19169,
    20793,
    26384
  ],
  43: [
    33837,
    25544,
    14249,
    8347,
    15628,
    28345,
    37895,
    44308,
    42805,
    36047,
    32764,
    32567,
    31410,
    29664,
    28452,
    28237,
    28644,
    30054,
    31748,
    32667,
    32748,
    32734,
    32699,
    32665,
    32652,
    31746,
    24870
  ],
  44: [
    49050,
    49459,
    49720,
    44498,
    33741,
    23397,
    13215,
    7449,
    14990,
    29679,
    40167,
    49532,
    53478,
    49149,
    43448,
    40529,
    33744,
    28009,
    29573,
    36206,
    40743,
    32515,
    16900,
    8434,
    12818,
    20382,
    28065
  ],
  45: [
    11919,
    12798,
    14369,
    14582,
    12976,
    11219,
    16320,
    29143,
    40438,
    42764,
    40142,
    34711,
    27418,
    21509,
    18542,
    16844,
    20139,
    31047,
    43472,
    51348,
    54073,
    45430,
    29820,
    19863,
    17610,
    19561,
    27596
  ],
  46: [
    38088,
    37404,
    29889,
    26238,
    32480,
    39003,
    35675,
    28113,
    27077,
    35068,
    42477,
    42109,
    34470,
    28616,
    27833,
    23292,
    19184,
    22263,
    30878,
    41210,
    51887,
    51883,
    40695,
    29764,
    18490,
    8997,
    11874
  ],
  62: [
    20903,
    29135,
    36991,
    44748,
    47525,
    45442,
    43735,
    38341,
    24447,
    13236,
    12981,
    19953,
    29693,
    38681,
    41772,
    40784,
    40615,
    46585,
    53346,
    52580,
    44677,
    33586,
    20900,
    18088,
    26288,
    35422,
    39056
  ],
  63: [
    38050,
    27739,
    15872,
    8451,
    14129,
    26124,
    35601,
    41580,
    39244,
    31766,
    28253,
    28420,
    29550,
    31250,
    32433,
    32651,
    32660,
    32690,
    32727,
    32747,
    32917,
    36848,
    41604,
    39716,
    31560,
    22453,
    17566
  ],
  64: [
    31618,
    27924,
    31280,
    38312,
    40592,
    35306,
    25012,
    10470,
    3289,
    6961,
    14111,
    20013,
    20519,
    15765,
    12093,
    12271,
    16917,
    25772,
    33305,
    35560,
    36268,
    38216,
    36642,
    30238,
    22821,
    14210,
    7836
  ],
  65: [
    21481,
    9252,
    -1095,
    -181,
    8167,
    15733,
    25076,
    34084,
    39348,
    41844,
    44784,
    49598,
    50238,
    44391,
    36856,
    30159,
    27485,
    30705,
    34938,
    35497,
    32289,
    24080,
    15647,
    12034,
    11658,
    10696,
    14146
  ],
  66: [
    37981,
    49575,
    51695,
    41762,
    30662,
    21783,
    17742,
    21517,
    27266,
    28397,
    32488,
    39832,
    41348,
    34797,
    25101,
    12722,
    7337,
    14935,
    26342,
    34237,
    33736,
    27816,
    26213,
    33377,
    38989,
    34198,
    25964
  ],
  67: [
    43472,
    47565,
    45992,
    43629,
    44328,
    45168,
    41503,
    32163,
    22654,
    16798,
    21845,
    33913,
    39892,
    33923,
    25880,
    25183,
    32676,
    39829,
    40061,
    35277,
    28082,
    26935,
    33180,
    41116,
    43351,
    39567,
    37314
  ],
  68: [
    37142,
    46618,
    50515,
    52050,
    53199,
    50141,
    41653,
    32643,
    27815,
    23070,
    19677,
    21537,
    26418,
    30604,
    37093,
    41743,
    39648,
    33826,
    28063,
    22900,
    22341,
    25902,
    28618,
    29217,
    26184,
    21735,
    19800
  ],
  69: [
    42675,
    33434,
    25835,
    25035,
    24855,
    24310,
    23603,
    23129,
    23245,
    26503,
    32364,
    36963,
    37955,
    39714,
    46166,
    49438,
    44775,
    35959,
    28096,
    26688,
    32394,
    37537,
    37514,
    31300,
    22948,
    21684,
    28411
  ],
  70: [
    36089,
    35955,
    35945,
    37725,
    44861,
    49399,
    45492,
    36594,
    29962,
    29894,
    31792,
    28727,
    20681,
    20683,
    31793,
    41764,
    39696,
    31372,
    30034,
    34549,
    36232,
    29823,
    21651,
    19999,
    26854,
    34559,
    35900
  ],
  71: [
    45967,
    50579,
    52680,
    50504,
    42458,
    34279,
    31863,
    33550,
    35368,
    35280,
    32975,
    30683,
    28061,
    23858,
    23181,
    27592,
    33302,
    37461,
    35453,
    27297,
    20182,
    18036,
    18922,
    23944,
    29852,
    32352,
    32676
  ],
  72: [
    26391,
    35599,
    43974,
    52553,
    51424,
    40363,
    29640,
    18882,
    10947,
    14519,
    25113,
    33052,
    35912,
    33157,
    31764,
    37101,
    45915,
    48332,
    39278,
    26089,
    20680,
    21569,
    28208,
    33909,
    32485,
    25740,
    23308
  ],
  73: [
    31591,
    32696,
    32691,
    32698,
    32706,
    32703,
    33238,
    38756,
    44341,
    42424,
    34176,
    24991,
    19308,
    21240,
    26686,
    28238,
    28637,
    30052,
    31753,
    32672,
    32723,
    32057,
    30484,
    28932,
    28305,
    28277,
    28253
  ],
  74: [
    24846,
    28030,
    33940,
    35117,
    28038,
    18322,
    9113,
    6462,
    16535,
    31035,
    39587,
    51217,
    62332,
    62103,
    53079,
    43479,
    34527,
    32363,
    37490,
    41992,
    43742,
    43238,
    41435,
    40889,
    42604,
    45300,
    47423
  ],
  93: [
    28393,
    28201,
    24159,
    17615,
    17189,
    24292,
    34124,
    46881,
    52583,
    45301,
    34192,
    24996,
    19337,
    21307,
    26778,
    28329,
    25359,
    18549,
    16586,
    22661,
    31906,
    39937,
    41507,
    36592,
    32823,
    33469,
    38929
  ],
  94: [
    29264,
    34467,
    37555,
    32222,
    20643,
    11646,
    7885,
    16270,
    32234,
    42335,
    41657,
    39831,
    37314,
    32865,
    27521,
    23542,
    30483,
    45747,
    54807,
    50426,
    41820,
    38938,
    43623,
    49222,
    48796,
    45481,
    41229
  ],
  95: [
    25382,
    23003,
    20266,
    23697,
    32588,
    42080,
    50922,
    54220,
    51421,
    49104,
    48606,
    45315,
    40128,
    36350,
    35567,
    36058,
    36100,
    32877,
    27265,
    22181,
    19806,
    20398,
    19603,
    14703,
    7935,
    6608,
    15603
  ],
  96: [
    26299,
    20799,
    23440,
    30208,
    32650,
    34903,
    41694,
    44675,
    39455,
    30260,
    18212,
    9685,
    14128,
    25751,
    35279,
    41493,
    39500,
    32090,
    28364,
    28339,
    28325,
    28298,
    28281,
    28285,
    25903,
    20459,
    19890
  ],
  97: [
    19207,
    10641,
    12665,
    22195,
    30911,
    38900,
    42574,
    41268,
    40175,
    40050,
    34182,
    27668,
    27685,
    33923,
    41030,
    44813,
    43250,
    40374,
    40731,
    45516,
    52711,
    53858,
    47613,
    38769,
    26822,
    21068,
    27772
  ],
  98: [
    21113,
    30279,
    35642,
    32802,
    27331,
    23986,
    25048,
    27920,
    28607,
    31785,
    40770,
    49720,
    52809,
    51136,
    45100,
    34156,
    23922,
    19177,
    18933,
    27006,
    36689,
    37911,
    30322,
    21511,
    17814,
    21919,
    27635
  ],
  99: [
    38443,
    30817,
    31092,
    39882,
    52063,
    58760,
    52475,
    41029,
    31066,
    19264,
    16177,
    25343,
    36433,
    42960,
    38606,
    28974,
    26095,
    33466,
    40406,
    39173,
    30696,
    24400,
    23804,
    19109,
    13669,
    15080,
    22891
  ],
  100: [
    44960,
    35544,
    24206,
    17249,
    20210,
    28540,
    31028,
    23691,
    18384,
    22743,
    29846,
    29513,
    21439,
    16610,
    21311,
    31581,
    36893,
    36433,
    33190,
    27961,
    23997,
    23039,
    25518,
    33920,
    39419,
    36005,
    27337
  ],
  101: [
    38705,
    48836,
    53360,
    52183,
    44381,
    37646,
    38406,
    42757,
    36449,
    20218,
    7741,
    8209,
    14669,
    23452,
    30147,
    32313,
    32409,
    34349,
    36720,
    33126,
    24085,
    14845,
    12139,
    21542,
    35378,
    40753,
    39901
  ],
  124: [
    16503,
    25250,
    29956,
    30540,
    31790,
    37508,
    42165,
    39240,
    33515,
    33146,
    39430,
    43872,
    39512,
    28162,
    19874,
    17347,
    16203,
    19994,
    28069,
    34838,
    41508,
    52179,
    56680,
    50676,
    41121,
    27959,
    13077
  ],
  125: [
    42768,
    38297,
    23347,
    10116,
    8810,
    16122,
    30713,
    46693,
    53084,
    50151,
    43478,
    29792,
    18427,
    17752,
    24128,
    29783,
    28383,
    20029,
    12848,
    11949,
    13780,
    18468,
    23282,
    25345,
    26308,
    35426,
    48471
  ],
  126: [
    23156,
    12045,
    10743,
    21315,
    32577,
    43565,
    53756,
    52113,
    40631,
    30311,
    18274,
    9757,
    14210,
    25843,
    35379,
    41573,
    39512,
    32029,
    28269,
    28237,
    28242,
    28256,
    28274,
    28288,
    31230,
    38723,
    41811
  ],
  127: [
    22638,
    28e3,
    33884,
    31697,
    22916,
    17585,
    22384,
    33621,
    40036,
    39461,
    29078,
    15663,
    11142,
    17157,
    24974,
    27917,
    23682,
    18114,
    17105,
    14389,
    10307,
    11080,
    17218,
    25112,
    36390,
    42824,
    37991
  ],
  128: [
    37898,
    37161,
    35826,
    32677,
    28348,
    24999,
    27798,
    35259,
    41477,
    45080,
    43917,
    40699,
    40555,
    44123,
    47332,
    45869,
    39377,
    33405,
    29683,
    28266,
    31670,
    37356,
    40412,
    42619,
    45033,
    45361,
    43626
  ],
  129: [
    22872,
    23344,
    23861,
    24141,
    24307,
    24115,
    23582,
    23130,
    22373,
    19559,
    20129,
    27186,
    36460,
    44137,
    44332,
    35611,
    26668,
    25040,
    25040,
    25040,
    25040,
    25040,
    25030,
    24892,
    24734,
    24769,
    24982
  ],
  130: [
    19741,
    21484,
    23034,
    21655,
    16751,
    15466,
    21571,
    30853,
    39985,
    44745,
    42383,
    38411,
    37933,
    37648,
    37124,
    36797,
    36871,
    36769,
    33825,
    28459,
    24132,
    23039,
    21289,
    16365,
    15735,
    22375,
    31738
  ],
  131: [
    25838,
    28256,
    28671,
    31274,
    35094,
    35076,
    30694,
    24447,
    13352,
    3894,
    3174,
    8202,
    15390,
    26877,
    35052,
    35362,
    31800,
    33695,
    46050,
    57225,
    56871,
    47884,
    35955,
    28491,
    31520,
    38709,
    44631
  ],
  132: [
    12024,
    18895,
    27023,
    28599,
    26077,
    27035,
    34772,
    42145,
    40209,
    28845,
    18846,
    16687,
    12873,
    9540,
    12784,
    20938,
    29580,
    38241,
    41787,
    39410,
    37055,
    33415,
    21871,
    12490,
    13735,
    22314,
    34948
  ],
  133: [
    36951,
    27729,
    19681,
    18148,
    23531,
    28078,
    27840,
    23121,
    19125,
    22435,
    31123,
    40139,
    44719,
    41108,
    34479,
    32700,
    32686,
    32668,
    32656,
    32653,
    32633,
    31997,
    30474,
    28964,
    28351,
    27560,
    22087
  ],
  134: [
    38896,
    32448,
    30157,
    30791,
    29392,
    23478,
    17647,
    19302,
    29561,
    39664,
    42842,
    37468,
    22151,
    9568,
    9177,
    15980,
    22467,
    29578,
    38287,
    47714,
    56788,
    61004,
    55553,
    46152,
    42041,
    39452,
    36800
  ],
  135: [
    11409,
    11181,
    14701,
    18785,
    19578,
    17461,
    16036,
    21618,
    34699,
    47e3,
    54838,
    50749,
    33235,
    16109,
    11909,
    14878,
    25653,
    37777,
    43066,
    41496,
    35736,
    28893,
    28464,
    34378,
    41094,
    42464,
    37566
  ]
};

// gallery:geometry.ts
var Batch = class {
  mesh;
  pos;
  normal;
  uv;
  prm;
  color;
  indices;
  triangles;
  patches = [];
  attrs = [];
  sorted;
  count = 0;
  patch = 0;
  strip = 0;
  vertices = 0;
  constructor(root, name, order, mat, capacity, sorted = false) {
    this.sorted = sorted;
    const g = new T4.BufferGeometry();
    const attr = (key, stride) => {
      const data = new Float32Array(capacity * stride);
      const a = new T4.BufferAttribute(data, stride).setUsage(T4.DynamicDrawUsage);
      g.setAttribute(key, a);
      this.attrs.push(a);
      return data;
    };
    this.pos = attr("position", 3);
    if (sorted) this.normal = attr("bNormal", 3);
    this.uv = attr("bData", 4);
    this.prm = attr("bParams", 4);
    this.color = attr("bColor", 4);
    this.indices = new Uint16Array(capacity * 6);
    this.triangles = sorted ? new Uint16Array(this.indices.length) : this.indices;
    g.setIndex(new T4.BufferAttribute(this.indices, 1).setUsage(T4.DynamicDrawUsage));
    this.mesh = new T4.Mesh(g, mat);
    this.mesh.name = "Bloom " + name;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
    root.add(this.mesh);
  }
  begin() {
    this.count = this.vertices = this.patches.length = 0;
  }
  end(eye) {
    const g = this.mesh.geometry;
    this.mesh.visible = this.count > 0;
    g.setDrawRange(0, this.count);
    if (!this.count) return;
    if (this.vertices * 3 > this.pos.length || this.count > this.indices.length)
      throw Error("Bloom capacity exceeded on " + this.mesh.name);
    if (this.sorted) {
      for (const patch of this.patches) {
        let x = 0, y = 0, z = 0;
        for (let i = patch.start; i < patch.end; i += 3) {
          const k = 3 * this.triangles[i];
          x += this.pos[k];
          y += this.pos[k + 1];
          z += this.pos[k + 2];
        }
        const inv = 3 / (patch.end - patch.start);
        x = x * inv - eye.x;
        y = y * inv - eye.y;
        z = z * inv - eye.z;
        patch.depth = x * x + y * y + z * z;
      }
      this.patches.sort((a, b) => b.depth - a.depth);
      let offset = 0;
      for (const p of this.patches) {
        this.indices.set(this.triangles.subarray(p.start, p.end), offset);
        offset += p.end - p.start;
      }
    }
    for (const attr of this.attrs) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, this.vertices * attr.itemSize);
      attr.needsUpdate = true;
    }
    const index = g.index;
    index.clearUpdateRanges();
    index.addUpdateRange(0, this.count);
    index.needsUpdate = true;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
  vert(p, n, x, y, z, w, prm, col) {
    const i = this.vertices++;
    p.toArray(this.pos, i * 3);
    if (n && this.normal) n.toArray(this.normal, i * 3);
    const k = i * 4;
    this.uv[k] = x;
    this.uv[k + 1] = y;
    this.uv[k + 2] = z;
    this.uv[k + 3] = w;
    this.prm.set(prm, k);
    this.color.set(col, k);
  }
  grid(start, rows, cols) {
    const w = cols + 1, idx = this.triangles;
    let k = this.count;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = start + j * w + i, b = a + 1, c = a + w, d = c + 1;
        idx[k++] = a;
        idx[k++] = c;
        idx[k++] = b;
        idx[k++] = b;
        idx[k++] = c;
        idx[k++] = d;
      }
    }
    this.count = k;
  }
  quad(c, r, u, kind, seed2, prm, col) {
    const a = this.vertices;
    const p = add(c, r, -1).sub(u);
    this.vert(p, null, -1, -1, kind, seed2, prm, col);
    this.vert(p.addScaledVector(r, 2), null, 1, -1, kind, seed2, prm, col);
    this.vert(p.addScaledVector(u, 2), null, 1, 1, kind, seed2, prm, col);
    this.vert(p.addScaledVector(r, -2), null, -1, 1, kind, seed2, prm, col);
    const idx = this.triangles, k = this.count;
    idx[k] = a;
    idx[k + 1] = a + 2;
    idx[k + 2] = a + 1;
    idx[k + 3] = a;
    idx[k + 4] = a + 3;
    idx[k + 5] = a + 2;
    this.count += 6;
  }
  surface(grid, kind, seed2, prm, col) {
    const first = this.vertices, n = grid.cells;
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const k = j * (n + 1) + i;
        this.vert(
          grid.positions[k],
          null,
          2 * i / n - 1,
          2 * j / n - 1,
          kind,
          seed2,
          grid.ground?.[k] ?? prm,
          col
        );
      }
    }
    this.grid(first, n, n);
  }
  beginStrip() {
    this.strip = this.vertices;
  }
  row(p, half2, u, seed2, scroll, prm, col) {
    this.vert(add(p, half2, -1), null, u, -1, seed2, scroll, prm, col);
    this.vert(p, null, u, 0, seed2, scroll, prm, col);
    this.vert(add(p, half2), null, u, 1, seed2, scroll, prm, col);
  }
  endStrip() {
    this.grid(this.strip, (this.vertices - this.strip) / 3 - 1, 2);
  }
  beginPatch() {
    this.patch = this.count;
  }
  endPatch() {
    this.patches.push({ start: this.patch, end: this.count, depth: 0 });
  }
  blade(centres, widths2, normals, form2, seed2, heat2, color) {
    this.beginPatch();
    const start = this.vertices, rows = centres.length - 1;
    for (let j = 0; j <= rows; j++) {
      const along = j / rows, prm = [mix(0.97, 0.3, along * along), 0, 0.6, 0.85];
      for (let x = -1; x <= 1; x++)
        this.vert(add(centres[j], widths2[j], x), normals[j], x, form2 * along, seed2, heat2, prm, color);
    }
    this.grid(start, rows, 2);
    this.endPatch();
  }
  petal(origin, axis, radial, rootRadius, length, width, pose, strap, rows, cols, seed2, heat2, fill, gone2, layer, silk, color, hook = 0, sway = 0, phase = 0, rough = 0, flutter = 0, floorLift = 0) {
    length *= pose.length;
    width *= pose.width;
    if (length < 1e-3 || width < 1e-4) return;
    const p = add(origin, radial, rootRadius), step = length / rows;
    this.beginPatch();
    const start = this.vertices, cosH = cos(pose.helix), sinH = sin(pose.helix);
    let outward = radial;
    const profile = rough ? bands[Math.floor(seed2)] : void 0;
    const relief = cols >= 8 ? sat(2 - silk) : 0;
    const prm = [fill, gone2, layer, silk];
    const q = vec(), n = vec();
    for (let j = 0; j <= rows; j++) {
      const v = j / rows;
      const rel = p.clone().sub(origin);
      rel.addScaledVector(axis, -rel.dot(axis));
      const rm = rel.length();
      if (rm > 0.02) outward = rel.multiplyScalar((rel.dot(outward) < 0 ? -1 : 1) / rm);
      const round = cross(axis, outward);
      const hk = sat((v - 0.76) / 0.24), ang = (pose.angle(v) + hook * hk * hk) * rad;
      const ca = cos(ang), sa = sin(ang), meridian = linear(axis, ca, outward, sa);
      let inner = linear(axis, sa, outward, -ca);
      let dir = linear(meridian, cosH, round, sinH), side = linear(round, cosH, meridian, -sinH);
      if (sway) {
        const sw = sway * sin(v * 4.2 + phase) * v;
        const d = linear(dir, cos(sw), side, sin(sw));
        side = linear(side, cos(sw), dir, -sin(sw));
        dir = d;
      }
      const wave = flutter * v * v;
      const tw = pose.twist * v + wave * sin(phase - 8.4 * v), cup = pose.cup + wave * sin(phase - 8.4 * v + 1.6) * 0.55;
      if (tw) {
        const s = linear(side, cos(tw), inner, sin(tw));
        inner = linear(inner, cos(tw), side, -sin(tw));
        side = s;
      }
      const leaf = max(pow(max(0, sin(Math.PI * pow(v, 1.22))), 0.85), 0.16 * (1 - v) ** 2 * sat(v * 14));
      const band = pow(sat((v + 0.02) / 0.16), 0.6) * pow(max(0, 1 - v ** 4), 0.75);
      let half2 = width * mix(leaf, band, strap);
      if (profile) half2 *= 1 + rough * (profile[j] / 65536 - 0.5) * 1.5;
      const flange = relief * v * (0.081 * sin(v * 17 + seed2 + phase * 0.38) + 0.08);
      const roll = relief * v * 0.077 * sin(v * 13 + seed2 * 3.2 - phase * 0.43);
      const rib = relief * (0.05 + 0.012 * sin(v * 9 + seed2)), bias = relief * 0.082 * sin(seed2 * 4.88 + v * 5.8);
      for (let i = 0; i <= cols; i++) {
        const x = 2 * i / cols - 1, x2 = x * x, ridge = 1 / (1 + x2 * 22);
        const offset = (cup + roll * x + flange * x2) * x2 + rib * ridge;
        const slope = x * (2 * cup + 3 * roll * x + 4 * flange * x2 - 44 * rib * ridge * ridge);
        q.copy(p).addScaledVector(side, (x + bias * x2) * half2).addScaledVector(inner, offset * half2);
        n.copy(inner).multiplyScalar(1 + 2 * bias * x).addScaledVector(side, -slope).normalize();
        if (floorLift && q.y < origin.y + floorLift) {
          const s = floorLift / (2 * floorLift + origin.y - q.y);
          q.y = origin.y + floorLift * s;
          n.set(n.x * s * s, n.y, n.z * s * s).normalize();
        }
        this.vert(q, n, x, v, seed2, heat2, prm, color);
      }
      p.addScaledVector(dir, step);
    }
    this.grid(start, rows, cols);
    this.endPatch();
  }
};

// gallery:stage.ts
var Cast = class {
  host;
  base;
  front;
  side;
  target;
  aim;
  launch;
  ctrl;
  burstAt;
  height;
  constructor(h) {
    this.host = h;
    const held = h.at(3.3), flight2 = h.at(4.1);
    const marks = flight2.marks;
    this.aim = (marks.m_AimDir ?? held.marks.m_AimDir ?? held.forward.clone().setY(0).normalize().multiplyScalar(cos(33 * rad)).addScaledVector(up, sin(33 * rad))).clone().normalize();
    this.front = (marks.Front ?? this.aim).clone().setY(0).normalize();
    this.side = cross(up, this.front).normalize();
    this.target = marks.Target ?? held.marks.Target ?? add(held.hero, this.front, 26);
    this.base = marks.BasePoint ?? held.hero;
    this.height = max(0, held.hero.y - this.base.y);
    this.launch = marks.m_Launch ?? this.tip(h.at(release - 0.01));
    const span = sub(this.target, this.launch).setY(0).length();
    this.ctrl = marks.m_Ctrl ?? add(this.launch, this.aim, 0.8 * span / cos(33 * rad));
    this.burstAt = add(this.launch, this.aim, 2.4);
  }
  grip(s) {
    return s.marks.m_Grip ?? add(s.bones.LeftHand ?? add(s.hero, up, 1.5), this.aim, 0.059);
  }
  tip(s) {
    return s.marks.m_Tip ?? add(this.grip(s), this.aim, 0.8);
  }
  path(u) {
    const k = sat(u), a = 1 - k;
    return linear(this.launch, a * a, this.ctrl, 2 * a * k).addScaledVector(this.target, k * k);
  }
  direction(u) {
    const k = sat(u);
    return linear(sub(this.ctrl, this.launch), 1 - k, sub(this.target, this.ctrl), k).normalize();
  }
  flight(t) {
    return (t - release) / (land - release);
  }
};
var Stage = class extends Cast {
  wash;
  scars;
  crust = new Crust(this.target);
  veil;
  back;
  giant;
  petals;
  flow;
  glow;
  batches;
  bowHeart = new Heart();
  flowerHeart = new Heart();
  lightA = new T5.PointLight(16777215, 0, 10, 2);
  lightB = new T5.PointLight(16777215, 0, 10, 2);
  eye = vec();
  view = vec();
  right = vec();
  sky = vec();
  bowUp = vec();
  bowSide = vec();
  arrow = vec();
  string = vec();
  handle = vec();
  point = vec();
  projectile = vec();
  velocity = vec();
  flex = 0;
  t = 0;
  frame = 0;
  opened = 0;
  aspect = 16 / 9;
  mantleAspect = 4 / 3;
  fov = 66;
  constructor(h, tex) {
    super(h);
    const m = materials(tex);
    this.wash = new Batch(h.root, "Air wash", 4, m.wash, 16);
    this.wash.mesh.layers.set(2);
    this.scars = new Batch(h.root, "Scars", 5, m.scars, 1850);
    this.scars.mesh.layers.set(2);
    this.veil = new Batch(h.root, "Veil", 8, m.veil, 8);
    this.back = new Batch(h.root, "Ground", 10, m.back, 256);
    this.giant = new Batch(h.root, "Flower", 20, m.petals(this.flowerHeart), 16e3, true);
    this.petals = new Batch(h.root, "Bow", 22, m.petals(this.bowHeart), 7e3, true);
    this.flow = new Batch(h.root, "Flow", 30, m.flow, 6e3);
    this.glow = new Batch(h.root, "Glow", 40, m.glow, 17400);
    this.veil.mesh.layers.set(2);
    this.batches = [
      this.wash,
      this.scars,
      this.veil,
      this.back,
      this.giant,
      this.petals,
      this.flow,
      this.glow
    ];
    this.lightA.name = "Bloom Light Tip";
    this.lightB.name = "Bloom Light Flower";
    h.root.add(this.lightA, this.lightB);
  }
  // The actor rig interpolates between recordings. Keep both hands and the bow
  // in phase with that motion at high refresh rates and when scrubbing slowly.
  poseAt(f2) {
    const list = this.host.samples;
    const i = Math.round(f2.marks.game?.z ?? -1);
    const near = list[i];
    if (!near || Math.abs(near.t - f2.t) < 1e-7) return f2;
    const a = f2.t < near.t ? list[i - 1] : near;
    const b = f2.t < near.t ? near : list[i + 1];
    if (!a || !b || !(a.t < f2.t && f2.t < b.t)) return f2;
    const u = (f2.t - a.t) / (b.t - a.t);
    const marks = Object.create(f2.marks);
    const blend = (...names2) => {
      for (const k of names2) {
        if (a.marks[k] && b.marks[k]) marks[k] = lerp(a.marks[k], b.marks[k], u);
      }
    };
    blend(
      "game",
      "Clock",
      "m_Grip",
      "m_BowUp",
      "m_BowSide",
      "m_Nock",
      "m_StringNock",
      "m_Tip",
      "m_ArrowDir",
      "m_CamF",
      "m_Eye"
    );
    if (a.marks.scLens4?.x && b.marks.scLens4?.x) blend("scLens", "scLens4", "scWarp", "scWarp4");
    if (a.marks.scRipple4?.x && b.marks.scRipple4?.x) blend("scRipple", "scRipple4", "scWarp");
    if (a.marks.scBlur?.x && b.marks.scBlur?.x) blend("scBlur", "scBlurCenter");
    return { ...f2, marks };
  }
  begin(f2) {
    for (const b of this.batches) b.begin();
    this.lightA.intensity = this.lightB.intensity = 0;
    const { marks, camera } = f2;
    const t = marks.Clock?.x ?? f2.t;
    this.t = t;
    this.frame = marks.game?.z ?? t * 60;
    this.opened = openCount(t);
    this.handle = this.grip(f2);
    this.point = this.tip(f2);
    this.arrow = (marks.m_ArrowDir ?? sub(this.point, this.handle)).clone().normalize();
    if (this.arrow.lengthSq() < 1e-6) this.arrow.copy(this.aim);
    this.bowSide = (marks.m_BowSide ?? rotate(cross(up, this.arrow), this.arrow, -9)).clone().normalize();
    this.bowUp = (marks.m_BowUp ?? cross(this.arrow, this.bowSide)).clone().normalize();
    const ring = t < release ? 0 : exp(-(t - release) * 9) * cos((t - release) * 58);
    const rest = add(this.handle, this.arrow, -0.08 - 0.11 * ring);
    const hand = marks.m_Nock ?? f2.bones.RightHand ?? rest;
    const reach = max(0.08, sub(this.handle, hand).dot(this.arrow));
    this.string = marks.m_StringNock ?? (t < release ? lerp(rest, add(this.handle, this.arrow, -reach), smooth(nock, 1, t)) : rest);
    this.flex = t >= release ? 0.22 * ring : sat((sub(this.handle, this.string).dot(this.arrow) - 0.08) / 0.2);
    this.projectile = this.path(this.flight(t));
    this.velocity = this.direction(this.flight(t));
    camera.getWorldPosition(this.eye);
    camera.getWorldDirection(this.view);
    this.right.setFromMatrixColumn(camera.matrixWorld, 0).normalize();
    this.sky.setFromMatrixColumn(camera.matrixWorld, 1).normalize();
    if (f2.source && marks.m_CamF && marks.m_Eye) {
      this.eye.copy(marks.m_Eye);
      this.view.copy(marks.m_CamF).normalize();
      this.right.copy(cross(up, this.view)).normalize();
      this.sky.copy(cross(this.view, this.right)).normalize();
    }
    this.aspect = max(0.4, camera.aspect);
    this.mantleAspect = f2.source ? 4 / 3 : this.aspect;
    this.fov = camera.fov;
  }
  end() {
    for (const b of this.batches) b.end(this.eye);
    const state = this.host.state;
    if (!state) return;
    for (const [index, lamp] of [this.lightA, this.lightB].entries()) {
      if (!lamp.intensity) continue;
      lamp.position.toArray(state.lamps.value.elements, 4 * index);
      state.lamps.value.elements[4 * index + 3] = 1 / (lamp.distance * lamp.distance);
      const { r, g, b } = lamp.color;
      state.colors.value.elements[4 * index] = r * lamp.intensity;
      state.colors.value.elements[4 * index + 1] = g * lamp.intensity;
      state.colors.value.elements[4 * index + 2] = b * lamp.intensity;
      if (index === 0) {
        state.target.value.copy(lamp.position);
        state.lightColor.value.set(r, g * 0.5, b * 0.26);
        state.charge.value = 0.036 * lamp.intensity;
      }
    }
  }
  dispose() {
    for (const b of this.batches) b.dispose();
    this.lightA.removeFromParent();
    this.lightB.removeFromParent();
    this.lightA.dispose();
    this.lightB.dispose();
  }
  lamp(l, p, color, range, intensity) {
    l.position.copy(p);
    l.distance = range;
    l.intensity = intensity;
    l.color.setRGB(color[0], color[1], color[2]);
  }
  billboard(b, p, halfX, halfY, kind, seed2, prm, col, turn = 0) {
    const r = linear(this.right, cos(turn) * halfX, this.sky, sin(turn) * halfX);
    const u = linear(this.sky, cos(turn) * halfY, this.right, -sin(turn) * halfY);
    b.quad(p, r, u, kind, seed2, prm, col);
  }
  halo(p, size2, color, tight = 2, core = 0.3, gain = 1) {
    this.billboard(this.glow, p, size2, size2, 0, 0, [tight, core, gain, 0], color);
  }
  sprite(b, p, size2, tex, c, cut = 0, core = 0, gain = 1, turn = 0, hole = 0) {
    const softness = tex <= 1 ? -min(1.6, size2 * 0.1) : 0;
    this.billboard(b, p, size2, size2, 10 + tex, softness, [cut, core, gain, hole], c, turn);
  }
  floor(p, radius2, kind, seed2, prm, c) {
    this.back.quad(p, scale(this.side, radius2), scale(this.front, radius2), kind, seed2, prm, c);
  }
  filigree(root, axis, right2, reach, phase, gain, count) {
    if (gain < 5e-3) return;
    const vertical = cross(axis, right2), { t, flow, eye } = this;
    for (let i = 0; i < count; i++) {
      const seed2 = hash(i, 813), theta = phase + i * tau / count + seed2 * 0.14;
      const size2 = reach * (0.62 + seed2 * 0.42), bead = frac(t * 0.8 + seed2);
      let prev = root;
      flow.beginStrip();
      for (let j = 0; j <= 16; j++) {
        const u = j / 16, a = theta + u * (0.2 + 0.35 * seed2) + 0.05 * sin(2.5 * t - 3.5 * u + i);
        const outward = orbit(right2, vertical, a), h = sin(1.9 * u) * (0.45 + 0.41 * hash(i, 817));
        const p = add(root, outward, u * u * size2).addScaledVector(axis, h * size2);
        const tangent = !j ? axis : sub(p, prev);
        const width = reach * mix(0.014, 7e-3, u), power2 = gain * (0.39 + 0.42 * u + bump(u, bead, 0.08));
        flow.row(
          p,
          facing(p, tangent, eye, width),
          u * 0.8 + 0.1,
          seed2,
          1.75 * t,
          [0.06, 2, power2, 0.19],
          light(i % 3 ? blush : rose)
        );
        prev = p;
      }
      flow.endStrip();
      this.halo(
        prev,
        reach * (0.026 + 0.022 * seed2),
        light(warm, gain * (1.3 + 0.46 * sin(5 * t + i))),
        1.8,
        0.26
      );
    }
  }
  vortex(centre, axis, refX, count, clock, r0, back, turns2, width, amount, salt, speed, a, b, cut = 0.22, window = 0.36, core = 0.3, tex = 5) {
    if (amount <= 0) return;
    turns2 *= this.host.params.ribbonCurl ?? 1;
    const refY = cross(axis, refX), { flow, eye } = this;
    for (let i = 0; i < count; i++) {
      const h1 = hash(i, salt), h2 = hash(i, salt + 1), h3 = hash(i, salt + 2), h4 = hash(i, salt + 3);
      const head = frac(clock * speed * (0.7 + 0.6 * h2) + h1) * (1 + window);
      const a0 = h3 * tau, rr = r0 * (0.55 + 0.45 * h4), bb = back * (0.35 + 0.65 * h1);
      const tt = turns2 * (0.7 + 0.6 * h2) * (i % 2 ? 0.8 : 1);
      const col = tint(a, b, h4), w = width * (0.74 + 0.52 * h3);
      const start = max(head - window, 0), end = min(head, 1);
      if (end - start < 1e-3) continue;
      flow.beginStrip();
      let prev = centre;
      for (let j = 0; j <= 22; j++) {
        const s = mix(start, end, j / 22), e = 1 - s, k = 1 - (head - s) / window;
        const roll = 10 * s - clock * (2.3 + h2) + a0;
        const rho = rr * pow(e, 1.12) * (1 + 0.08 * sin(roll));
        const ang = a0 + tt * tau * s + 0.09 * cos(roll * 0.76), z = -bb * pow(e, 0.8);
        const p = add(centre, axis, z).addScaledVector(orbit(refX, refY, ang), rho);
        const along = !j ? scale(axis, bb).addScaledVector(linear(refY, cos(ang), refX, -sin(ang)), rho * tt * tau) : sub(p, prev);
        let thin = mix(0.38, 1, e) * (0.91 + 0.2 * sin(roll - 0.85));
        const clear = smooth(1.6, 3.6, p.distanceTo(eye)) * smooth(0, 0.11, s) * smooth(0, 0.13, e);
        thin *= (0.3 + 0.7 * clear) * (0.09 + 0.91 * smooth(0, 0.26, k) * smooth(1, 0.76, k));
        flow.row(
          p,
          facing(p, along, eye, w * thin),
          k,
          i + salt * 0.37,
          clock * (1.6 + h4) + h1 * 9,
          [cut, tex, amount * clear * (0.64 + 0.39 * s), core * (0.3 + s)],
          col[3] > 0 ? solid(col, col[3] * amount * clear) : light(col, clear)
        );
        prev = p;
      }
      flow.endStrip();
    }
  }
  groundFlow(centre, count, clock, outer, inner, turns2, width, amount, salt, speed, a, b, core) {
    if (amount <= 0) return;
    turns2 *= this.host.params.ribbonCurl ?? 1;
    const { flow, side, front } = this;
    for (let i = 0; i < count; i++) {
      const h1 = hash(i, salt), h2 = hash(i, salt + 1), h3 = hash(i, salt + 2), h4 = hash(i, salt + 3);
      const head = 1.5 * frac(clock * speed * (0.7 + 0.6 * h2) + h1);
      const a0 = h3 * tau, rr = outer * (0.6 + 0.4 * h4), tt = turns2 * (0.7 + 0.6 * h2), lift = 0.07 + 0.012 * (i % 6);
      const col = tint(a, b, h4), w = width * (0.55 + 0.9 * h3);
      flow.beginStrip();
      let prev = centre;
      for (let j = -1; j <= 16; j++) {
        const k = max(0, j) / 16, s = sat(head - 0.5 * (1 - k) - (j < 0 ? 0.02 : 0)), e = 1 - s;
        const rho = mix(inner, rr, pow(e, 1.2)), ang = a0 + tt * tau * s;
        const p = add(centre, orbit(side, front, ang), rho).addScaledVector(up, lift);
        if (j >= 0) {
          const d = cross(up, sub(p, prev));
          const across = d.lengthSq() > 1e-8 ? d.normalize() : side;
          flow.row(
            p,
            scale(across, w * 1.9 * mix(0.45, 1, e)),
            k,
            i + salt * 0.37,
            clock * 2.2 + h1 * 9,
            [0.2, -11.3, amount * (0.6 + 0.3 * s), max(core, 0.2)],
            solid(col, col[3] * amount)
          );
        }
        prev = p;
      }
      flow.endStrip();
    }
  }
};

// gallery:index.ts
var parameters = [
  {
    id: "budSize",
    label: "Arrow blossom size",
    min: 0.5,
    max: 1.4,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 3.2
  },
  {
    id: "ribbonCurl",
    label: "Vortex turns",
    min: 0.2,
    max: 1.7,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 3.2
  },
  {
    id: "arrowTrail",
    label: "Arrow trail width",
    min: 0.3,
    max: 2,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 4.2
  },
  {
    id: "petalDensity",
    label: "Petal density",
    min: 40,
    max: 100,
    step: 5,
    value: 100,
    unit: "%",
    previewAt: 5.8
  },
  {
    id: "petalLength",
    label: "Open petal length",
    min: 0.65,
    max: 1.25,
    step: 0.05,
    value: 1,
    unit: "×",
    previewAt: 9.3
  },
  {
    id: "flowerSpin",
    label: "Flower rotation",
    min: -2,
    max: 2,
    step: 0.1,
    value: 1,
    unit: "×",
    previewAt: 9.3
  },
  {
    id: "burstMotes",
    label: "Burst particles",
    min: 0,
    max: 1500,
    step: 50,
    value: 900,
    previewAt: 9.3
  },
  ...castControls
];
async function create(h) {
  const tex = await textures();
  const motes = new Motes();
  let stage;
  let optics;
  try {
    stage = new Stage(h, tex);
    optics = new Optics(stage);
  } catch (error) {
    stage?.dispose();
    for (const t of Object.values(tex)) t.dispose();
    throw error;
  }
  const s = stage;
  return {
    draw(frame) {
      const f2 = s.poseAt(frame);
      s.begin(f2);
      drawWash(s);
      drawScars(s, f2.marks.game?.x ?? s.t);
      drawBow(s);
      drawFlower(s);
      motes.draw(s);
      optics.draw(s, f2);
      s.end();
    },
    dispose() {
      s.dispose();
      motes.dispose();
      optics.dispose();
      for (const t of Object.values(tex)) t.dispose();
    }
  };
}
export {
  create,
  parameters
};
