"use strict";
const constantGroups = {
  通用常数: {
    h: 6.62607015e-34,
    ℏ: 1.0545718176461565e-34,
    c: 299792458,
    "ε₀": 8.8541878128e-12,
    "μ₀": 1.25663706212e-6,
    "Z₀": 376.730313668,
    G: 6.6743e-11,
    lₚ: 1.616255e-35,
    tₚ: 5.391247e-44,
  },
  电磁常数: {
    μN: 5.0507837461e-27,
    μB: 9.2740100783e-24,
    e: 1.602176634e-19,
    "Φ₀": 2.0678338484619295e-15,
    "G₀": 7.748091729863649e-5,
    KJ: 4.835978484169836e14,
    RK: 25812.807459304506,
  },
  原子与核常数: {
    mₚ: 1.67262192369e-27,
    mₙ: 1.67492749804e-27,
    mₑ: 9.1093837015e-31,
    mμ: 1.883531627e-28,
    "a₀": 5.29177210903e-11,
    α: 7.2973525693e-3,
    rₑ: 2.8179403262e-15,
    λC: 2.42631023867e-12,
    γₚ: 2.6752218744e8,
    λCₚ: 1.32140985539e-15,
    λCₙ: 1.31959090581e-15,
    "R∞": 10973731.56816,
    μₚ: 1.41060679736e-26,
    μₑ: -9.2847647043e-24,
    μₙ: -9.6623651e-27,
    μμ: -4.4904483e-26,
    mτ: 3.16754e-27,
  },
  物理与化学常数: {
    mᵤ: 1.6605390666e-27,
    F: 96485.33212331001,
    NA: 6.02214076e23,
    k: 1.380649e-23,
    Vm: 0.022413969545014,
    R: 8.31446261815324,
    "c₁": 3.741771852e-16,
    "c₂": 0.014387768775,
    σ: 5.670374419e-8,
  },
  采用值: { gₙ: 9.80665, atm: 101325, "RK-90": 25812.807, "KJ-90": 483597.9e9 },
  其他: { t: 273.15 },
};
const conversions = {
  长度: [
    ["in", "cm", 2.54],
    ["ft", "m", 0.3048],
    ["yd", "m", 0.9144],
    ["mile", "km", 1.609344],
    ["n mile", "m", 1852],
    ["pc", "km", 3.085677581491367e13],
  ],
  面积: [["acre", "m²", 4046.8564224]],
  体积: [
    ["gal(US)", "L", 3.785411784],
    ["gal(UK)", "L", 4.54609],
  ],
  质量: [
    ["oz", "g", 28.349523125],
    ["lb", "kg", 0.45359237],
  ],
  速度: [["km/h", "m/s", 1 / 3.6]],
  压强: [
    ["atm", "Pa", 101325],
    ["mmHg", "Pa", 133.322387415],
    ["kgf/cm²", "Pa", 98066.5],
    ["lbf/in²", "kPa", 6.894757293168],
  ],
  能量: [
    ["kgf·m", "J", 9.80665],
    ["cal₁₅", "J", 4.1858],
  ],
  功率: [["hp", "kW", 0.74569987158227]],
  温度: [["°F", "°C", 5 / 9, 32]],
};

function plain(v) {
  if (v instanceof Complex) {
    const { re, im } = v;
    const imag = Math.abs(im) === 1 ? "" : plain(Math.abs(im));
    return (re || !im ? plain(re) : "") + (im ? (im < 0 ? "−" : re ? "+" : "") + imag + "i" : "");
  }
  if (typeof v !== "number") return String(v);
  return Number.isFinite(v) ? String(Number(v.toPrecision(10))).replaceAll("-", "−") : "未定义";
}
const engineeringSymbols = ["f", "p", "n", "μ", "m", "", "k", "M", "G", "T", "P", "E"];
function engineeringExponent(v) {
  return v === 0 ? 0 : 3 * Math.floor(Math.log10(Math.abs(v)) / 3);
}
function numberText(text) {
  const [whole, fractional] = String(text).split(".");
  const int = settings.separator ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ") : whole;
  return mathText(fractional === undefined ? int : int + (settings.comma ? "," : ".") + fractional);
}
function scientificText(v, exponent) {
  const digits = settings.notation === "Sci" ? settings.digits : 10;
  const value = v / 10 ** exponent;
  // Read the exponent after rounding: 0.9999999999999999 shows as 1.000000000, not 1.0000000000.
  const places = Math.max(0, digits - 1 - Number(v.toExponential(digits - 1).split("e")[1]) + exponent);
  const mantissa = settings.notation === "Sci" ? value.toFixed(Math.min(places, 18)) : plain(value);
  if (settings.engineering && exponent % 3 === 0 && exponent >= -15 && exponent <= 18)
    return numberText(mantissa) + engineeringSymbols[exponent / 3 + 5];
  return (
    numberText(mantissa) + '<span class="sci">' + mathText("×10") + upper(mathText(exponent)) + "</span>"
  );
}
function decimal(v) {
  if (!Number.isFinite(v)) return "未定义";
  const { notation, digits, engineering } = settings;
  const n = Math.abs(v);
  const exp = engineeringExponent(v);
  if (engineering && exp >= -15 && exp <= 18 && exp !== 0) return scientificText(v, exp);
  const isSmall = notation !== "Fix" && n > 0 && n < (notation === "Norm1" ? 0.01 : 1e-9);
  if (notation === "Sci" || n >= 1e10 || isSmall) {
    const exponent = Number(v.toExponential(notation === "Sci" ? digits - 1 : 9).split("e")[1]);
    return scientificText(v, exponent);
  }
  if (notation === "Fix") return numberText(v.toFixed(digits));
  // Norm 2 writes 1.5×10⁻⁷ out in full, where String() would give "1.5e-7".
  if (n && n < 1e-6)
    return numberText(v.toFixed(9 - Number(v.toExponential(9).split("e")[1])).replace(/0+$/, ""));
  return numberText(plain(v));
}
function fractionResult(p, q, mixed = false) {
  const whole = mixed ? Math.floor(p / q) : 0;
  if (settings.io >= 2) return mathText((whole ? whole + "┘" : "") + (p - whole * q) + "┘" + q);
  return (whole ? mathText(whole) : "") + fraction(mathText(p - whole * q), mathText(q));
}
// Keep at most two square-free terms. A map entry [r, c] stands for c√r.
// A candidate is displayed only if its small integer coefficients reproduce the result.
function radicalExpression(source, value) {
  if (typeof value !== "number" || !source || !/sqrt|√|sin|cos|tan/.test(source)) return null;
  const constant = (n) => new Map([[1, n]]);
  function add(terms, k, x) {
    const sum = (terms.get(k) || 0) + x;
    if (sum === 0) terms.delete(k);
    else terms.set(k, sum);
  }
  function multiply(a, b) {
    const result = new Map();
    for (const [x, p] of a)
      for (const [y, q] of b) {
        const factor = gcd(x, y);
        const key = (x / factor) * (y / factor);
        if (key > 1e6 || result.size > 4) return null;
        add(result, key, p * q * factor);
      }
    return result;
  }
  function invert(terms) {
    if (!terms.size || terms.size > 2) return null;
    const [[x, p], [y, q] = [1, 0]] = [...terms];
    const norm = x * p * p - y * q * q;
    if (!norm) return null;
    const result = new Map([[x, p / norm]]);
    if (q) result.set(y, -q / norm);
    return result;
  }
  function rootTerms(n) {
    const pair = rational(n, 999);
    if (!pair || n < 0 || !n || pair[0] * pair[1] > 1e6) return null;
    let [p, q] = pair,
      k = p * q,
      c = 1 / q;
    for (let d = 2; d * d <= k; d++)
      while (k % (d * d) === 0) {
        k /= d * d;
        c *= d;
      }
    return new Map([[k, c]]);
  }
  function terms(node) {
    if (typeof node === "number") return constant(node);
    if (!Array.isArray(node)) return null;
    const [op, left, right] = node;
    if (["sin", "cos", "tan"].includes(op) && typeof left === "number") {
      const v = Math[op](left * radians(settings.angle));
      if (Math.abs(v) < 1e-15) return constant(0);
      const r = rootTerms(v * v);
      return r && multiply(constant(Math.sign(v)), r);
    }
    const a = terms(left);
    if (!a) return null;
    if (op === "sqrt") return a.size === 1 && a.has(1) ? rootTerms(a.get(1)) : null;
    if (op === "^" && right === 2) return multiply(a, a);
    if (op === "^" && right === -1) return invert(a);
    const b = terms(right);
    if (!b) return null;
    if (op === "+" || op === "-") {
      for (const [r, c] of b) add(a, r, op === "+" ? c : -c);
      return a.size <= 4 ? a : null;
    }
    if (op === "*") return multiply(a, b);
    if (op === "/") {
      const inv = invert(b);
      return inv && multiply(a, inv);
    }
    return null;
  }
  let result;
  try {
    result = terms(parse(source));
  } catch {
    return null;
  }
  if (result?.size !== 2) return null;
  const parts = [];
  let denominator = 1,
    reconstructed = 0;
  for (const [k, c] of result) {
    const ratio = rational(c, 99);
    if (!ratio || !ratio[0] || k >= 1000) return null;
    const [p, q] = ratio;
    reconstructed += (p * Math.sqrt(k)) / q;
    denominator = (denominator * q) / gcd(denominator, q);
    parts.push({ p, q, k });
  }
  if (denominator > 99 || Math.abs(value - reconstructed) > 1e-12 * Math.max(1, Math.abs(value)))
    return null;
  parts.sort((a, b) => b.k - a.k);
  const numerator = parts.map(({ p, q, k }, i) => {
    const coef = (Math.abs(p) * denominator) / q;
    if (coef > 99) return "";
    return (
      mathText(p < 0 ? "-" : i ? "+" : "") +
      (coef === 1 && k > 1 ? "" : mathText(coef)) +
      (k === 1 ? "" : root(mathText(k)))
    );
  });
  if (numerator.includes("")) return null;
  return denominator === 1 ? numerator.join("") : fraction(numerator.join(""), mathText(denominator));
}
function exact(v, mixed = false) {
  if (Number.isInteger(v)) return decimal(v);
  const sign = v < 0 ? mathText("-") : "",
    n = Math.abs(v);
  const simple = rational(n, 99999999);
  if (simple && simple[1] === 1) return decimal(simple[0]);
  if (simple && String(simple[0]).length + String(simple[1]).length <= 9)
    return sign + fractionResult(simple[0], simple[1], mixed);
  if (settings.io >= 2) return decimal(v);
  const pi = rational(n / Math.PI, 100);
  if (pi && pi[0] <= 999) {
    const [a, b] = pi;
    return sign + (b === 1 ? (a === 1 ? "" : mathText(a)) : fractionResult(a, b)) + mathText("π");
  }
  const squared = rational(n * n, 9801);
  if (squared && squared[0] * squared[1] < 1e8) {
    let [p, q] = squared;
    let radicand = p * q,
      coef = 1;
    for (let f = 2; f * f <= radicand; f++)
      while (radicand % (f * f) === 0) {
        coef *= f;
        radicand /= f * f;
      }
    const divisor = gcd(coef, q);
    coef /= divisor;
    q /= divisor;
    if (
      radicand > 1 &&
      radicand < 1000 &&
      coef < 100 &&
      q < 100 &&
      Math.abs((coef * Math.sqrt(radicand)) / q - n) < 1e-12 * n
    ) {
      const top = (coef === 1 ? "" : mathText(coef)) + root(mathText(radicand));
      return sign + (q === 1 ? top : fraction(top, mathText(q)));
    }
  }
  return decimal(v);
}
function quadraticAnswer([a, b, c], v) {
  if (![a, b, c].every(Number.isInteger) || settings.io !== 0 || settings.notation === "Sci") return null;
  const disc = b * b - 4 * a * c;
  if (!disc || Math.abs(disc) > 1e7 || b === 0 || (disc > 0 && Number.isInteger(Math.sqrt(disc))))
    return null;
  let coefficient = 1,
    inside = Math.abs(disc);
  for (let f = 2; f * f <= inside; f++)
    while (inside % (f * f) === 0) {
      coefficient *= f;
      inside /= f * f;
    }
  const common = gcd(gcd(2 * a, b), coefficient);
  const real = (-b * Math.sign(a)) / common;
  const denom = Math.abs(2 * a) / common;
  const sign = disc < 0 ? Math.sign(v.im) : Math.sign(v + b / (2 * a));
  const m = coefficient / common;
  const top =
    mathText(real + (sign < 0 ? "−" : "+")) +
    (m === 1 ? "" : mathText(m)) +
    (inside === 1 ? "" : root(mathText(inside))) +
    (disc < 0 ? glyph("𝑖") : "");
  return denom === 1 ? top : fraction(top, mathText(denom));
}
function factorize(n) {
  integer(n, 2, 9999999999);
  const parts = [];
  for (let d = 2; d * d <= n; d += d === 2 ? 1 : 2) {
    let count = 0;
    while (n % d === 0) {
      count++;
      n /= d;
    }
    if (count) parts.push(mathText(d) + (count > 1 ? upper(mathText(count)) : ""));
  }
  if (n > 1) parts.push(mathText(n));
  return parts.join(mathText("×"));
}
function outputHTML(v, mode) {
  if (typeof v === "boolean") return mathText(v ? "True" : "False");
  if (v?.pair)
    return v.pair
      .map((n, i) => mathText(v.labels[i].trim()) + decimal(n))
      .join(mathText(settings.comma ? ";" : ","));
  if (v instanceof Complex || mode === "polar") {
    const z = Complex.from(v);
    const show = mode === "decimal" || settings.io % 2 ? decimal : exact;
    if (mode === "polar" || (!mode && settings.polar))
      return show(z.abs) + "∠" + show(z.arg / radians(settings.angle));
    if (!z.im) return show(z.re);
    return (
      (z.re ? show(z.re) : "") +
      mathText(z.im < 0 ? "-" : z.re ? "+" : "") +
      (Math.abs(z.im) === 1 ? "" : show(Math.abs(z.im))) +
      glyph("𝑖")
    );
  }
  if (mode === "factor") return factorize(v);
  if (mode === "dms") {
    const t = Math.round(Math.abs(v) * 36000000) / 10000;
    return mathText(
      (v < 0 ? "-" : "") +
        Math.floor(t / 3600) +
        "°" +
        Math.floor((t % 3600) / 60) +
        "′" +
        Number((t % 60).toFixed(4)) +
        "″"
    );
  }
  if (mode === "eng") return scientificText(v, current().eng ?? engineeringExponent(v));
  if (mode === "decimal") return decimal(v);
  if (!mode && (settings.io % 2 || ["Fix", "Sci"].includes(settings.notation))) return decimal(v);
  return exact(v, mode === "mixed" || (!mode && settings.mixed));
}
const appNames = ["计算", "统计", "函数表格", "方程", "不等式", "复数", "基数", "矩阵", "向量", "比例"];
const appIcons = [
  '<path stroke-width="5" d="M15 2l15 15M30 2 15 17M39 10h20M49 1v4m0 10v4M26 28h20M36 18v20M52 28h20"/>',
  '<path d="M18 3v31h55 M28 31V17h9v14 M41 31V5h9v26 M54 31V12h9v19"/>',
  '<path d="M18 4h50v30H18Z M18 12h50 M43 12v22 M25 20h11m-11 7h11m14-7h11m-11 7h11"/>',
  '<path d="M1 31H85" opacity=".4"/><text x="43" y="29" text-anchor="middle" font-family="Consolas" font-size="34" fill="currentColor" stroke-width="1">xy=0</text>',
  '<path d="M1 31H85" opacity=".4"/><text x="43" y="29" text-anchor="middle" font-family="Consolas" font-size="34" fill="currentColor" stroke-width="1">xy&gt;0</text>',
  '<path d="M11 3h64v32H11Z"/><path stroke="none" fill="currentColor" d="M43 3h31v31H43ZM48 30h21v-4H56L70 11l-3-3Z" fill-rule="evenodd"/><text x="20" y="29" font-size="31" fill="currentColor" stroke="none" font-style="italic">i</text>',
  '<path opacity=".4" d="M1 34h21v-5h20v-5h20v-5h22"/><text font-size="21" fill="currentColor" stroke-width="1" letter-spacing="-1"><tspan x="1" y="32">2</tspan><tspan x="18" y="27">8</tspan><tspan x="34" y="22">10</tspan><tspan x="59" y="18">16</tspan></text>',
  '<path d="M26 4h-6v30h6M60 4h6v30h-6M33 7h7v7h-7zM46 7h7v7h-7zM33 23h7v7h-7zM46 23h7v7h-7z"/>',
  '<path d="M30 4v27h37M23 10l7-7 7 7M60 24l7 7-7 6M30 31 56 5M44 5h12v12"/>',
  '<path d="M5 26H80" opacity=".4"/><path d="M18 10h16v16H18Z M52 10h16v16H52ZM43 12v4M43 20v4"/>',
];
function icon(i) {
  const content = appIcons[i];
  return (
    '<svg viewBox="0 0 86 38" fill="none" stroke="currentColor" stroke-width="4">' + content + "</svg>"
  );
}
function scrollMark(len, start, size) {
  if (len <= size) return "";
  return `<i class="scroll" style="top:${(100 * start) / len}%;height:${(100 * size) / len}%"></i>`;
}
function windowStart(s, index, rows) {
  if (index < s.top) s.top = index;
  if (index >= s.top + rows) s.top = index - rows + 1;
  return s.top;
}
function homeHTML(s) {
  const index = s.index;
  const start = windowStart(s, Math.floor(index / 3), 2) * 3;
  return (
    '<div class="apps">' +
    appNames
      .slice(start, start + 6)
      .map(
        (name, j) =>
          `<button data-index="${start + j}" class="${start + j === index ? "selected" : ""}"><strong>${icon(start + j)}</strong>${name}</button>`
      )
      .join("") +
    scrollMark(12, start, 6) +
    "</div>"
  );
}
function listHTML(s) {
  const { columns, items, index } = s;
  const rows = columns === 2 ? 5 : s.title ? 3 : 4;
  const start = windowStart(s, Math.floor(index / columns), rows);
  const first = start * columns;
  const buttons = items
    .slice(first, first + columns * rows)
    .map(([name, action, detail], j) => {
      const i = first + j;
      const check = s.checked == null ? "" : s.checked === i ? "◉" : "○";
      return (
        '<button data-index="' +
        i +
        '" class="item ' +
        (i === index ? "selected" : "") +
        '"><span>' +
        check +
        escapeText(name) +
        "</span><small>" +
        escapeText(detail ?? "") +
        "</small></button>"
      );
    })
    .join("");
  return (
    (s.title ? '<div class="item">' + escapeText(s.title) + "</div>" : "") +
    '<div class="list ' +
    (columns === 2 ? "two" : "") +
    '">' +
    buttons +
    scrollMark(Math.ceil(items.length / columns), start, rows) +
    "</div>"
  );
}
function fitLines() {
  const scale = panel.offsetWidth / 690;
  for (const line of lcd.querySelectorAll(".line")) {
    const body = line.firstElementChild;
    if (!body) continue;
    const maxHeight = Number(line.dataset.height || 156);
    const ratio = Math.min(
      1,
      maxHeight / body.offsetHeight,
      line.classList.contains("inputRow") ? 508 / body.offsetWidth : 1
    );
    if (ratio < 1) line.style.fontSize = ratio * parseFloat(getComputedStyle(line).fontSize) + "px";
    const cursor = line.querySelector(".caret");
    if (cursor) {
      const rect = cursor.getBoundingClientRect(),
        box = line.getBoundingClientRect();
      if (rect.right > box.right - 6) line.scrollLeft += (rect.right - box.right + 12) / scale;
    }
    if (line.classList.contains("result")) {
      current().overflow = Math.max(0, line.scrollWidth - line.clientWidth);
      line.scrollLeft = current().resultScroll || 0;
    }
    if (line.scrollWidth > line.clientWidth + 1) {
      line.classList.toggle("moreLeft", line.scrollLeft > 0);
      line.classList.toggle("moreRight", line.scrollLeft + line.clientWidth + 1 < line.scrollWidth);
    }
  }
}
