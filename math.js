"use strict";
function fail(message = "数学错误") {
  throw new Error(message);
}
function valid(n) {
  if (!Number.isFinite(n) || Math.abs(n) >= 1e100) fail();
  return n;
}
function closeTo(a, b) {
  return Math.abs(a - b) <= 1e-11 * Math.max(1, Math.abs(a), Math.abs(b));
}
function radians(angle) {
  return angle === "D" ? Math.PI / 180 : angle === "G" ? Math.PI / 200 : 1;
}
function integer(v, min, max) {
  if (!Number.isInteger(v) || v < min || v > max) fail("范围错误");
  return v;
}
function choices(n, k, permutation) {
  integer(n, 0, 1e10);
  integer(k, 0, n);
  const count = permutation ? k : Math.min(k, n - k);
  let v = 1;
  for (let i = 1; i <= count; i++) v = valid((v * (n - i + 1)) / (permutation ? 1 : i));
  return v;
}
function gcd(a, b) {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b)) fail();
  while (b) [a, b] = [b, a % b];
  return Math.abs(a);
}
class Complex {
  constructor(re, im) {
    this.re = valid(re);
    this.im = valid(im);
  }
  static from(v) {
    return v instanceof Complex ? v : new Complex(v, 0);
  }
  static polar(r, t) {
    const x = Math.cos(t),
      y = Math.sin(t);
    return new Complex(Math.abs(x) < 1e-15 ? 0 : r * x, Math.abs(y) < 1e-15 ? 0 : r * y);
  }
  get abs() {
    return Math.hypot(this.re, this.im);
  }
  get arg() {
    return Math.atan2(this.im, this.re);
  }
  op(op, v) {
    const { re: a, im: b } = this;
    const { re: c, im: d } = Complex.from(v);
    switch (op) {
      case "+":
        return new Complex(a + c, b + d);
      case "-":
        return new Complex(a - c, b - d);
      case "*":
        return new Complex(a * c - b * d, a * d + b * c);
      case "/":
        return new Complex((a * c + b * d) / (c * c + d * d), (b * c - a * d) / (c * c + d * d));
      case "^":
        if (!this.abs) return c > 0 && !d ? new Complex(0, 0) : fail();
        return Complex.polar(
          this.abs ** c * Math.exp(-d * this.arg),
          c * this.arg + d * Math.log(this.abs)
        );
      default:
        fail();
    }
  }
}

const priority = {
  "=": 1,
  "!=": 1,
  "<": 1,
  ">": 1,
  ">=": 1,
  "<=": 1,
  or: 2,
  xor: 2,
  xnor: 2,
  and: 3,
  "+": 4,
  "-": 4,
  "*": 5,
  "/": 5,
  "÷R": 5,
  "·": 5,
  nPr: 6,
  nCr: 6,
  "∠": 6,
  "^": 9,
  "!": 10,
  "%": 10,
  "°": 10,
};
const basicFunctions = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  asinh: Math.asinh,
  acosh: Math.acosh,
  atanh: Math.atanh,
  ln: Math.log,
  exp: Math.exp,
  cbrt: Math.cbrt,
  Int: Math.trunc,
  Intg: Math.floor,
  gcd,
  lcm: (a, b) => (a && b ? Math.abs((a / gcd(a, b)) * b) : 0),
  min: Math.min,
  max: Math.max,
  Not: (a) => ~a,
  Neg: (a) => -a,
  Rnd: (a) => Number(a.toPrecision(10)),
  RanInt: (a, b) => integer(a, -1e10, b) + Math.floor(Math.random() * (integer(b, a, 1e10) - a + 1)),
};
const specialNames = [
  "int",
  "sum",
  "diff",
  "prod",
  "sqrt",
  "root",
  "log",
  "abs",
  "Pol",
  "Rec",
  "arg",
  "conj",
  "Re",
  "Im",
  "det",
  "Trn",
  "Identity",
  "Ref",
  "Rref",
  "Unit",
  "Angle",
  "f",
  "g",
  "deg",
  "rad",
  "grad",
];
const names = [
  ...Object.keys(basicFunctions),
  ...specialNames,
  "MatAns",
  "VctAns",
  "Ans",
  "Ran",
  "pi",
  "nPr",
  "nCr",
  "÷R",
  "and",
  "or",
  "xor",
  "xnor",
].sort((a, b) => b.length - a.length);
function tokenize(source, base) {
  let rest = source
    .replace(/\s/g, "")
    .replaceAll("×", "*")
    .replace(/÷(?!R)/g, "/")
    .replaceAll("−", "-")
    .replaceAll("π", "pi")
    .replaceAll("√", "sqrt")
    .replaceAll("²", "^2")
    .replaceAll("∫", "int")
    .replaceAll("≥", ">=")
    .replaceAll("≤", "<=")
    .replaceAll("≠", "!=");
  if (rest.length > 1600) fail("堆栈错误");
  const tokens = [];
  while (rest) {
    if (base && rest.startsWith("Ans")) {
      tokens.push("Ans");
      rest = rest.slice(3);
      continue;
    }
    const prefix = base && rest.match(/^([dhbo])(?=[0-9A-F])/);
    const radix = prefix ? { d: 10, h: 16, b: 2, o: 8 }[prefix[1]] : base;
    if (prefix) rest = rest.slice(1);
    const match = rest.match(base ? /^[0-9A-F]+/ : /^(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?/);
    if (match) {
      if (radix && [...match[0]].some((c) => parseInt(c, 16) >= radix)) fail("语法错误");
      let number = valid(radix ? parseInt(match[0], radix) : Number(match[0]));
      if (radix && radix !== 10) number = integer(number, 0, 4294967295) | 0;
      tokens.push(number);
      rest = rest.slice(match[0].length);
      if (rest.startsWith(".")) fail("语法错误");
      continue;
    }
    const value =
      rest.match(/^(?:(?:Mat|Vct)(?:Ans|[A-D])|!=|<=|>=)/)?.[0] ||
      names.find((n) => rest.startsWith(n)) ||
      rest[0];
    tokens.push(value);
    rest = rest.slice(value.length);
  }
  return tokens;
}

// Parse to a small expression tree so integrals, functions and solvers can rebind x.
function parse(source, base) {
  const tokens = tokenize(source, base);
  let i = 0;
  function take(t) {
    if (tokens[i] === t) {
      i++;
      return true;
    }
    return false;
  }
  function endGroup() {
    if (!take(")") && i !== tokens.length) fail("语法错误");
  }
  function expression(min = 1) {
    const first = tokens[i++];
    let left;
    if (typeof first === "number") left = first;
    else if (first === "+" || first === "-") left = first === "-" ? ["-", 0, expression(8)] : expression(8);
    else if (first === "(") {
      left = expression();
      endGroup();
    } else if (Object.hasOwn(basicFunctions, first) || specialNames.includes(first)) {
      if (!take("(")) fail("语法错误");
      left = [first, expression()];
      while (take(",")) left.push(expression());
      endGroup();
      if (specialNames.includes(first)) {
        const arity = { int: 3, sum: 3, diff: 2, prod: 3, root: 2, Pol: 2, Rec: 2, Angle: 2 };
        const count = left.length - 1;
        if (first === "log" ? count > 2 : count !== (arity[first] ?? 1)) fail("参数错误");
      }
    } else if (
      typeof first === "string" &&
      /^(?:[A-Fxyzei]|pi|Ans|Ran|(?:Mat|Vct)(?:[A-D]|Ans))$/.test(first)
    )
      left = first;
    else fail("语法错误");
    while (i < tokens.length) {
      const token = tokens[i];
      if ([")", ","].includes(token)) break;
      const implicit = !Object.hasOwn(priority, token);
      const level = implicit ? 7 : priority[token];
      if (level < min) break;
      if (!implicit) i++;
      if (token === "!" || token === "%") left = [token, left];
      else if (token === "°") {
        let m = 0,
          s = 0;
        if (typeof tokens[i] === "number" && tokens[i + 1] === "°") {
          m = tokens[i];
          i += 2;
          if (typeof tokens[i] === "number" && tokens[i + 1] === "°") {
            s = tokens[i];
            i += 2;
          }
        }
        left = ["dms", left, m, s];
      } else {
        // Exiting an exponent template completes the power before the next key.
        const nestedPower = token === "^" && tokens[i] !== "(";
        left = [implicit ? "*" : token, left, expression(nestedPower ? level : level + 1)];
      }
    }
    return left;
  }
  const tree = expression();
  if (i !== tokens.length) fail("语法错误");
  return tree;
}
function integrate(fn, a, b) {
  function refine(l, r, fl, fm, fr, area, tol, depth) {
    const mid = (l + r) / 2,
      f1 = fn((l + mid) / 2),
      f2 = fn((mid + r) / 2);
    const left = ((mid - l) * (fl + 4 * f1 + fm)) / 6,
      right = ((r - mid) * (fm + 4 * f2 + fr)) / 6;
    const delta = left + right - area;
    if (Math.abs(delta) < 15 * tol) return left + right + delta / 15;
    if (!depth) fail("无法收敛");
    return (
      refine(l, mid, fl, f1, fm, left, tol / 2, depth - 1) +
      refine(mid, r, fm, f2, fr, right, tol / 2, depth - 1)
    );
  }
  let value = 0;
  for (let i = 0; i < 12; i++) {
    const l = a + ((b - a) * i) / 12,
      r = a + ((b - a) * (i + 1)) / 12;
    const fl = fn(l),
      fm = fn((l + r) / 2),
      fr = fn(r);
    value += refine(l, r, fl, fm, fr, ((r - l) * (fl + 4 * fm + fr)) / 6, 1e-11, 19);
  }
  return value;
}
function derivative(fn, x) {
  const h = Math.max(1, Math.abs(x)) * 0.0003;
  return (fn(x - 2 * h) - fn(x + 2 * h) + 8 * (fn(x + h) - fn(x - h))) / (12 * h);
}
function evaluate(tree, env) {
  const unit = radians(env.angle);
  let steps = 0;
  const definitions = {};
  function calc(node, x, depth = 0) {
    if (++steps > 450000 || depth > 18) fail("超时错误");
    if (typeof node === "number") return node;
    if (typeof node === "string") {
      if (node === "x") return x;
      if (node === "pi") return Math.PI;
      if (node === "e") return Math.E;
      if (node === "Ran") return Math.floor(1000 * Math.random()) / 1000;
      if (node === "i") return new Complex(0, 1);
      return env.vars[node] ?? fail("变量未定义");
    }
    const [op, ...args] = node;
    if (["int", "diff", "sum", "prod"].includes(op)) {
      if (args.length !== (op === "diff" ? 2 : 3)) fail("参数错误");
      const fn = (v) => valid(calc(args[0], v, depth + 1));
      const a = calc(args[1], x, depth);
      if (op === "diff") {
        const d = derivative(fn, a);
        return Math.abs(d - Math.round(d)) < 1e-11 ? Math.round(d) : d;
      }
      const b = calc(args[2], x, depth);
      if (op === "int") return integrate(fn, a, b);
      integer(a, -1e10, 1e10);
      integer(b, a, a + 100000);
      let value = op === "sum" ? 0 : 1;
      for (let n = a; n <= b; n++) value = op === "sum" ? value + fn(n) : value * fn(n);
      return value;
    }
    const values = args.map((arg) => calc(arg, x, depth));
    const [a, b, c] = values;
    if (values.some((v) => typeof v === "boolean" || v?.pair)) fail("语法错误");
    if (op === "f" || op === "g") {
      const source = env.funcs[op];
      if (!source) fail("未定义函数");
      definitions[op] ??= parse(source);
      return calc(definitions[op], a, depth + 1);
    }
    if (values.some(Array.isArray) || op === "Identity") return arrayOp(op, a, b, unit);
    if (env.base && !["+", "-", "*", "/", "Not", "Neg", "and", "or", "xor", "xnor"].includes(op))
      fail("语法错误");
    const complex = a instanceof Complex || b instanceof Complex;
    if (op === "=" || op === "!=") {
      const equal = complex ? Complex.from(a).op("-", b).abs < 1e-11 : closeTo(a, b);
      return op === "=" ? equal : !equal;
    }
    if (complex && ["+", "-", "*", "/", "^"].includes(op)) return Complex.from(a).op(op, b);
    if (Object.hasOwn(basicFunctions, op)) {
      if (args.length !== (["gcd", "lcm", "RanInt", "min", "max"].includes(op) ? 2 : 1)) fail("参数错误");
      const fn = basicFunctions[op];
      if (op === "Rnd") {
        if (env.notation === "Fix") return Number(a.toFixed(env.digits));
        if (env.notation === "Sci") return Number(a.toPrecision(env.digits));
      }
      if (["sin", "cos", "tan"].includes(op)) {
        if (op === "tan" && Math.abs(Math.cos(a * unit)) < 1e-14) fail();
        const v = fn(a * unit);
        return Math.abs(v) < 1e-15 && Math.abs(a * unit) > 1 ? 0 : v;
      }
      if (["asin", "acos", "atan"].includes(op)) return valid(fn(a) / unit);
      return valid(fn(...values));
    }
    switch (op) {
      case "+":
        return a + b;
      case "-":
        return a - b;
      case "*":
        return a * b;
      case "/":
        return valid(env.base ? Math.trunc(a / b) : a / b);
      case "^":
        if (a === 0 && b === 0) fail();
        if (a < 0 && !Number.isInteger(b)) {
          if (env.complex) return Complex.from(a).op("^", b);
          const pair = rational(b);
          if (pair && pair[1] % 2) return (-1) ** pair[0] * (-a) ** b;
        }
        return valid(a ** b);
      case "sqrt":
        return complex || (a < 0 && env.complex) ? Complex.from(a).op("^", 0.5) : valid(Math.sqrt(a));
      case "root":
        if (a === 0) fail();
        return b < 0 && Math.abs(a % 2) === 1 ? -((-b) ** (1 / a)) : valid(b ** (1 / a));
      case "log":
        return b === undefined
          ? valid(Math.log10(a))
          : a > 0 && a !== 1
            ? valid(Math.log(b) / Math.log(a))
            : fail();
      case "abs":
        return Complex.from(a).abs;
      case "arg":
        return Complex.from(a).arg / unit;
      case "Re":
        return Complex.from(a).re;
      case "Im":
        return Complex.from(a).im;
      case "conj":
        return new Complex(Complex.from(a).re, -Complex.from(a).im);
      case "∠":
        return Complex.polar(a, b * unit);
      case "nPr":
      case "nCr":
        return choices(a, b, op === "nPr");
      case "!":
        return choices(a, a, true);
      case "%":
        return a / 100;
      case "÷R":
        if (a < 0 || b < 0 || !Number.isInteger(a) || !Number.isInteger(b) || !Number.isSafeInteger(a))
          return valid(a / b);
        return { pair: [Math.trunc(valid(a / b)), a % b], labels: ["", "R="] };
      case "dms":
        return a + b / 60 + c / 3600;
      case "deg":
        return (a * Math.PI) / 180 / unit;
      case "rad":
        return a / unit;
      case "grad":
        return (a * Math.PI) / 200 / unit;
      case "Pol":
        return { pair: [Math.hypot(a, b), Math.atan2(b, a) / unit], labels: ["r=", " θ="] };
      case "Rec":
        return { pair: [a * Math.cos(b * unit), a * Math.sin(b * unit)], labels: ["x=", " y="] };
      case "<":
        return a < b;
      case ">":
        return a > b;
      case "<=":
        return a <= b;
      case ">=":
        return a >= b;
      case "and":
        return a & b;
      case "or":
        return a | b;
      case "xor":
        return a ^ b;
      case "xnor":
        return ~(a ^ b);
      default:
        fail("语法错误");
    }
  }
  const result = calc(tree, env.vars.x);
  if (typeof result === "number") {
    valid(result);
    if (env.base) {
      if (!Number.isInteger(result) || result < -2147483648 || result > 2147483647) fail();
      return result | 0;
    }
  }
  if (result?.pair) result.pair.forEach(valid);
  if (Array.isArray(result)) result.flat().forEach(valid);
  return result;
}

function rational(value, max = 9999) {
  let v = Math.abs(value),
    p = 1,
    q = 0,
    prevP = 0,
    prevQ = 1;
  for (let i = 0; i < 24; i++) {
    const n = Math.floor(v);
    [prevP, p] = [p, n * p + prevP];
    [prevQ, q] = [q, n * q + prevQ];
    if (q > max || p > 999999999) break;
    if (Math.abs(Math.abs(value) - p / q) <= 1e-12 * Math.min(100, Math.abs(value)))
      return [Math.sign(value) * p, q];
    v = 1 / (v - n);
  }
  return null;
}
