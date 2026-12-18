"use strict";
const total = (data) => data.reduce((s, v) => s + v, 0);
const mean = (data) => total(data) / data.length;
const dot = (a, b) => total(a.map((v, i) => v * b[i]));
const transpose = (m) => m[0].map((_, j) => m.map((row) => row[j]));
const identity = (n) =>
  Array.from({ length: integer(n, 1, 4) }, (_, i) => Array.from({ length: n }, (_, j) => Number(i === j)));

function eliminate(matrix, reduced = true, columns = matrix[0].length) {
  const m = matrix.map((row) => row.slice());
  // Largest magnitude each row has held. A pivot far below it is only rounding residue.
  const size = m.map((row) => Math.max(...row.slice(0, columns).map(Math.abs)));
  let det = 1,
    rank = 0;
  for (let j = 0; j < columns && rank < m.length; j++) {
    let pivot = rank;
    for (let r = rank + 1; r < m.length; r++) if (Math.abs(m[r][j]) > Math.abs(m[pivot][j])) pivot = r;
    if (m.slice(rank).every((row, i) => Math.abs(row[j]) <= 1e-14 * size[rank + i])) {
      for (let r = rank; r < m.length; r++) m[r][j] = 0;
      continue;
    }
    if (pivot !== rank) {
      [m[rank], m[pivot]] = [m[pivot], m[rank]];
      [size[rank], size[pivot]] = [size[pivot], size[rank]];
      det = -det;
    }
    const scale = m[rank][j];
    det *= scale;
    m[rank] = m[rank].map((v) => v / scale);
    size[rank] /= Math.abs(scale);
    for (let r = reduced ? 0 : rank + 1; r < m.length; r++) {
      if (r === rank) continue;
      const factor = m[r][j];
      m[r] = m[r].map((v, i) => (i === j ? 0 : v - factor * m[rank][i]));
      size[r] = Math.max(size[r], Math.abs(factor) * size[rank]);
    }
    rank++;
  }
  return { m, rank, det: rank === columns ? det : 0 };
}
function solveLinear(matrix) {
  const { m, rank } = eliminate(matrix, true, matrix.length);
  if (rank < m.length) {
    const limit = 1e-10 * Math.max(...matrix.map((row) => Math.abs(row.at(-1))));
    fail(m.slice(rank).some((row) => Math.abs(row.at(-1)) > limit) ? "无解" : "无穷多解");
  }
  return m.map((row) => valid(row.at(-1)));
}
function arrayOp(op, a, b, unit) {
  const arr = Array.isArray(a) ? a : b;
  const vector = Array.isArray(arr) && !Array.isArray(arr[0]);
  const map = (fn) => (vector ? arr.map(fn) : arr.map((row, i) => row.map((v, j) => fn(v, i, j))));
  const same = () => {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a[0].length !== b[0].length)
      fail("维数错误");
  };
  if (op === "Identity") return identity(a);
  if (op === "+" || op === "-") {
    if (op === "-" && a === 0) return map((v) => 0 - v);
    same();
    return map((v, i, j) => v + (op === "+" ? 1 : -1) * (vector ? b[i] : b[i][j]));
  }
  if (op === "*" && typeof a === "number") return map((v) => a * v);
  if (typeof b === "number" && (op === "*" || op === "/")) return map((v) => (op === "*" ? v * b : v / b));
  if (vector) {
    if (op === "abs") return Math.hypot(...a);
    if (op === "Unit") return a.map((v) => v / Math.hypot(...a));
    same();
    if (op === "·") return dot(a, b);
    if (op === "Angle") {
      const ratio = dot(a, b) / (Math.hypot(...a) * Math.hypot(...b));
      return Math.acos(Math.min(1, Math.max(-1, ratio))) / unit;
    }
    if (op === "*")
      return [0, 1, 2].map((i) => {
        const j = (i + 1) % 3,
          k = (i + 2) % 3;
        return (a[j] || 0) * (b[k] || 0) - (a[k] || 0) * (b[j] || 0);
      });
    fail("维数错误");
  }
  if (op === "*") {
    if (a[0].length !== b.length) fail("维数错误");
    const cols = transpose(b);
    return a.map((row) => cols.map((col) => dot(row, col)));
  }
  if (op === "abs") return map(Math.abs);
  if (op === "Trn") return transpose(a);
  if (op === "Ref" || op === "Rref") return eliminate(a, op === "Rref").m;
  if (a.length !== a[0].length) fail("维数错误");
  if (op === "det") return eliminate(a).det;
  if (op === "^") {
    const id = identity(a.length);
    if (b === -1) {
      const { m, rank } = eliminate(
        a.map((row, i) => row.concat(id[i])),
        true,
        a.length
      );
      if (rank < a.length) fail();
      return m.map((row) => row.slice(a.length));
    }
    let result = id;
    for (let i = 0; i < integer(b, 0, 100); i++) result = arrayOp("*", result, a, unit);
    return result;
  }
  fail("参数错误");
}

function solveNumeric(fn, start) {
  for (const seed of [start, start + 1, start - 1, 0, 10, -10]) {
    let x = seed;
    for (let i = 0; i < 90; i++) {
      try {
        const f = valid(fn(x)),
          slope = derivative(fn, x);
        if (f === 0 || (Math.abs(f) < 1e-13 && Math.abs(f / slope) < 1e-13)) return x;
        if (!slope) break;
        const next = valid(x - f / slope);
        // A large equation never reaches f=0 exactly. Stop once the step is below the precision of x.
        if (next && Math.abs(next - x) <= 1e-15 * Math.abs(next)) return next;
        x = next;
      } catch {
        break;
      }
    }
  }
  fail("无法求解");
}
function polynomial(coef, x) {
  return coef.reduce((p, c) => p * x + c, 0);
}
// Stationary points partition the real axis into monotonic intervals, including repeated roots.
function realRoots(coef) {
  if (!coef[0]) fail("首项系数不能为零");
  if (coef.length === 2) return [-coef[1] / coef[0]];
  const bound = 1 + Math.max(...coef.slice(1).map((c) => Math.abs(c / coef[0])));
  const deriv = coef.slice(0, -1).map((c, i) => c * (coef.length - 1 - i));
  const points = [-bound, ...realRoots(deriv).filter((x) => Math.abs(x) < bound), bound];
  const roots = [];
  const at = (x) => polynomial(coef, x);
  const zero = (x) => Math.abs(at(x)) <= 1e-13 * polynomial(coef.map(Math.abs), Math.abs(x));
  for (let i = 1; i < points.length; i++) {
    let l = points[i - 1],
      r = points[i];
    if (zero(r)) {
      roots.push(r);
      continue;
    }
    if (zero(l) || Math.sign(at(l)) === Math.sign(at(r))) continue;
    // Bisection only creeps towards zero, so take a zero root straight from the constant term.
    if (!coef.at(-1) && l < 0 && r > 0) l = r = 0;
    for (let j = 0; j < 140 && l !== r; j++) {
      const m = (l + r) / 2;
      if (at(m) === 0) {
        l = r = m;
        break;
      }
      if (Math.sign(at(m)) === Math.sign(at(l))) l = m;
      else r = m;
    }
    roots.push((l + r) / 2);
  }
  return roots;
}
function rootsOf(coef) {
  const roots = realRoots(coef);
  let rest = coef;
  for (const x of roots) {
    do {
      const q = [rest[0]];
      for (let i = 1; i < rest.length - 1; i++) q.push(rest[i] + x * q.at(-1));
      rest = q;
    } while (
      rest.length > 1 &&
      Math.abs(polynomial(rest, x)) < 1e-11 * polynomial(rest.map(Math.abs), Math.abs(x))
    );
  }
  if (rest.length === 3) {
    const [a, b, c] = rest;
    const re = -b / (2 * a),
      im = Math.sqrt(Math.abs(4 * a * c - b * b)) / (2 * Math.abs(a));
    return [...roots, new Complex(re, im), new Complex(re, -im)];
  }
  if (rest.length === 5) {
    // A repeated pair a(x²+px+q)² converges too slowly below. Solve x²+px+q instead.
    const [, b, c, d, e] = rest.map((v) => v / rest[0]);
    const p = b / 2,
      q = (c - p * p) / 2;
    if (closeTo(2 * p * q, d) && closeTo(q * q, e)) return rootsOf([1, p, q]);
    // Simultaneous complex root iteration for a quartic with no real roots.
    let guesses = [0, 1, 2, 3].map((i) => Complex.polar(1.4, (Math.PI * (i + 0.31)) / 2));
    for (let k = 0; k < 200; k++) {
      const next = guesses.map((z, i) => {
        const value = rest.reduce((p, c) => p.op("*", z).op("+", c / rest[0]), new Complex(0, 0));
        if (value.abs < 1e-15) return z;
        const divisor = guesses.reduce(
          (p, w, j) => (j === i ? p : p.op("*", z.op("-", w))),
          new Complex(1, 0)
        );
        return z.op("-", value.op("/", divisor));
      });
      if (next.every((z, i) => z.op("-", guesses[i]).abs < 1e-12 * Math.max(1, z.abs)))
        return next.map((z) => {
          const clean = (v) => (Math.abs(v) < 1e-14 * z.abs ? 0 : v);
          return new Complex(clean(z.re), clean(z.im));
        });
      guesses = next;
    }
    fail("无法收敛");
  }
  return roots;
}
function inequality(coef, relation, fmt) {
  const roots = realRoots(coef);
  const inclusive = relation.length === 2;
  const sign = relation[0] === ">" ? 1 : -1;
  const points = [-Infinity, ...roots, Infinity];
  const intervals = [];
  for (let i = 1; i < points.length; i++) {
    const l = points[i - 1],
      r = points[i];
    const test = !Number.isFinite(l)
      ? Number.isFinite(r)
        ? r - 1
        : 0
      : !Number.isFinite(r)
        ? l + 1
        : (l + r) / 2;
    if (polynomial(coef, test) * sign > 0) {
      if (inclusive && intervals.at(-1)?.[1] === l) intervals.at(-1)[1] = r;
      else intervals.push([l, r]);
    } else if (inclusive && Number.isFinite(l) && intervals.at(-1)?.[1] !== l) intervals.push([l, l]);
  }
  if (!intervals.length) return ["无解"];
  return intervals.map(([l, r], i) => {
    const lt = inclusive ? "≤" : "<";
    if (l === r) return "x=" + fmt(l);
    if (l === -Infinity) return r === Infinity ? "所有实数" : "x" + lt + fmt(r);
    if (r === Infinity && i) return fmt(l) + lt + "x";
    if (r === Infinity) return "x" + (inclusive ? "≥" : ">") + fmt(l);
    return fmt(l) + lt + "x" + lt + fmt(r);
  });
}

function statistics(data, name) {
  const list = data.slice().sort((a, b) => a - b);
  const n = list.length,
    avg = mean(list);
  const variance = mean(list.map((v) => (v - avg) ** 2));
  const median = (xs) => mean(xs.slice(Math.floor((xs.length - 1) / 2), Math.floor(xs.length / 2) + 1));
  const result = {
    [name + "̅"]: avg,
    ["Σ" + name]: total(list),
    ["Σ" + name + "²"]: dot(list, list),
    ["σ" + name + "²"]: variance,
    ["σ" + name]: Math.sqrt(variance),
  };
  if (n > 1) {
    result["s" + name + "²"] = (variance * n) / (n - 1);
    result["s" + name] = Math.sqrt(result["s" + name + "²"]);
  }
  result.n = n;
  result["min(" + name + ")"] = list[0];
  result["Q₁"] = median(list.slice(0, Math.floor(n / 2) || 1));
  result.Med = median(list);
  result["Q₃"] = median(list.slice(-Math.floor(n / 2)));
  result["max(" + name + ")"] = list.at(-1);
  return result;
}
const regressionTypes = ["y=a+bx", "y=ax²+bx+c", "y=a+b ln(x)", "y=aeᵇˣ", "y=abˣ", "y=axᵇ", "y=a+b/x"];
function regress(x, y, type) {
  if (type === 1) {
    // Fit around the mean. Raw years such as 2018–2023 make the normal equations ill-conditioned.
    const m = mean(x),
      t = x.map((v) => v - m);
    const basis = [t.map((v) => v * v), t, t.map(() => 1)];
    const [a, b, c] = solveLinear(basis.map((row) => [...basis.map((col) => dot(row, col)), dot(row, y)]));
    return { a, b: sum(b, -2 * a * m), c: sum(sum(a * m * m, -b * m), c) };
  }
  const logY = [3, 4, 5].includes(type);
  const u = [2, 5].includes(type) ? x.map(Math.log) : type === 6 ? x.map((v) => 1 / v) : x;
  const v = logY ? y.map(Math.log) : y;
  const mx = mean(u),
    my = mean(v);
  const dx = u.map((p) => p - mx),
    dy = v.map((p) => p - my);
  const b = valid(dot(dx, dy) / dot(dx, dx)),
    a = my - b * mx;
  const r = dot(dx, dy) / Math.sqrt(dot(dx, dx) * dot(dy, dy));
  return { a: logY ? Math.exp(a) : a, b: type === 4 ? Math.exp(b) : b, r };
}
