"use strict";

// Each two-dimensional template owns an ordered set of editable token lists.
const templateSize = {
  abs: 1,
  frac: 2,
  mixed: 3,
  sqrt: 1,
  root: 2,
  pow: 1,
  log: 2,
  int: 3,
  diff: 2,
  sum: 3,
  prod: 3,
  exp: 1,
};
const symbols = {
  "+": "+",
  "-": "−",
  "*": "×",
  "/": "÷",
  pi: "π",
  "asin(": "sin⁻¹(",
  "acos(": "cos⁻¹(",
  "atan(": "tan⁻¹(",
  Ran: "Ran#",
  "RanInt(": "RanInt#(",
  "conj(": "Conjg(",
  "arg(": "Arg(",
  "÷R": "÷R",
  nPr: "P",
  nCr: "C",
  neg: "−",
  ">=": "≥",
  "<=": "≤",
  "!=": "≠",
};
function escapeText(value) {
  return String(value).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}
function linear(tokens) {
  return tokens
    .map((token) => {
      // Keep 2𝑒+3 and 2E+3 from reading as 2×10³, and 𝑒xπ from reading as exp.
      if (/^[A-Fexyzi]$/.test(token)) return " " + token + " ";
      if (typeof token === "string") return token;
      if (token.source) return token.source;
      const args = token.fields.map(linear);
      const [a, b, c] = args;
      switch (token.type) {
        case "convert":
          return token.reverse
            ? "((" + a + ")/" + token.factor + "+" + token.offset + ")"
            : "((" + a + "-" + token.offset + ")*" + token.factor + ")";
        case "frac":
          return "((" + a + ")/(" + b + "))";
        case "mixed":
          return "(" + a + "+(" + b + ")/(" + c + "))";
        case "pow":
          return "^(" + a + ")";
        case "exp":
          return "*10^(" + a + ")";
        default:
          return token.type + "(" + args.join(",") + ")";
      }
    })
    .join("");
}
class Editor {
  constructor(tokens = []) {
    this.tokens = structuredClone(tokens);
    this.path = [];
    this.pos = this.tokens.length;
  }
  get list() {
    return this.path.at(-1)?.list || this.tokens;
  }
  get text() {
    return linear(this.tokens);
  }
  snapshot() {
    return {
      tokens: structuredClone(this.tokens),
      pos: this.pos,
      path: this.path.map(({ index, field }) => [index, field]),
    };
  }
  restore(snapshot) {
    this.tokens = snapshot.tokens;
    this.path = [];
    for (const [index, field] of snapshot.path) this.enter(index, field);
    this.pos = snapshot.pos;
  }
  get empty() {
    return this.tokens.length === 0;
  }
  enter(index, field, end = false) {
    const list = this.list[index].fields[field];
    this.path.push({ index, field, list });
    this.pos = end ? list.length : 0;
  }
  move(step) {
    const next = this.pos + (step < 0 ? -1 : 0);
    const token = this.list[next];
    if (token !== undefined) {
      if (typeof token === "string" || token.source || token.fixed) this.pos += step;
      else this.enter(next, step < 0 ? token.fields.length - 1 : 0, step < 0);
    } else if (this.path.length) {
      const { index, field } = this.path.pop();
      if (this.list[index].fields[field + step]) this.enter(index, field + step, step < 0);
      else this.pos = step < 0 ? index : index + 1;
    }
  }
  nextField() {
    if (!this.path.length) return false;
    this.pos = this.list.length;
    this.move(1);
    return true;
  }
  vertical(step) {
    const current = this.path.at(-1);
    if (!current) return false;
    const { index, field } = current;
    const node = (this.path.at(-2)?.list || this.tokens)[index];
    let next = field + step;
    if (["int", "sum", "prod"].includes(node.type)) next = step < 0 ? 2 : 1;
    if (node.type === "mixed") next = step < 0 ? 1 : 2;
    if (!node.fields[next] || next === field) return true;
    this.path.pop();
    this.enter(index, next, true);
    return true;
  }
  erase() {
    if (this.pos) {
      const previous = this.list[this.pos - 1];
      if (typeof previous === "string" || previous.source || previous.fixed)
        this.list.splice(--this.pos, 1);
      else this.move(-1);
    } else if (this.path.length) {
      const { index } = this.path.pop();
      const content = this.list[index].fields.flat();
      this.list.splice(index, 1, ...content);
      this.pos = index;
    }
  }
  insert(value) {
    if (typeof value === "object") {
      this.list.splice(this.pos++, 0, value);
      return;
    }
    if (value === "square" || value === "inverse") {
      this.insert("pow");
      this.insert(value === "square" ? "2" : "-1");
      this.nextField();
      this.list[this.pos - 1].fixed = true;
      return;
    }
    if (this.wrap) {
      this.wrap = false;
      let end = this.pos;
      while (end < this.list.length && !["+", "-", "*", "/", "=", ","].includes(this.list[end])) end++;
      const content = this.list.splice(this.pos, end - this.pos);
      if (Object.hasOwn(templateSize, value)) {
        const fields = Array.from({ length: templateSize[value] }, () => []);
        const target = ["root", "log"].includes(value) ? 1 : 0;
        fields[target] = content;
        this.list.splice(this.pos, 0, { type: value, fields });
        if (fields.length > 1) this.enter(this.pos, target === 0 ? 1 : 0);
        else this.pos++;
        return;
      }
      if (value.endsWith("(")) {
        this.list.splice(this.pos, 0, value, ...content, ")");
        this.pos += content.length + 2;
        return;
      }
      this.list.splice(this.pos, 0, ...content);
    }
    if (this.overwrite && this.pos < this.list.length) this.list.splice(this.pos, 1);
    if (!Object.hasOwn(templateSize, value)) {
      this.list.splice(this.pos++, 0, value);
      return;
    }
    const fields = Array.from({ length: templateSize[value] }, () => []);
    let field = 0;
    if (["frac", "mixed", "root"].includes(value) && this.pos) {
      let start = this.pos;
      let depth = 0;
      while (start) {
        const t = this.list[start - 1];
        if (!depth && ["+", "-", "*", "/", "=", ",", ":", "nCr", "nPr"].includes(t)) break;
        if (typeof t === "string" && t.endsWith("(")) {
          if (!depth) break;
          depth--;
        }
        if (t === ")") depth++;
        start--;
      }
      if (start < this.pos) {
        fields[0] = this.list.splice(start, this.pos - start);
        this.pos = start;
        field = 1;
      }
    }
    this.list.splice(this.pos, 0, { type: value, fields });
    this.enter(this.pos, field);
  }
}

// Each row encodes seven LCD dots. Rasterize at native resolution, then scale with nearest-neighbor.
const glyphs = {
  0: [62, 127, 99, 99, 99, 99, 99, 99, 99, 127, 62],
  1: [12, 28, 60, 12, 12, 12, 12, 12, 12, 63, 63],
  2: [62, 127, 99, 3, 7, 14, 28, 56, 112, 127, 127],
  3: [62, 127, 99, 3, 30, 30, 3, 3, 99, 127, 62],
  4: [6, 14, 30, 54, 102, 102, 127, 127, 6, 6, 6],
  5: [127, 127, 96, 96, 126, 127, 3, 3, 99, 127, 62],
  6: [30, 62, 96, 96, 126, 127, 99, 99, 99, 127, 62],
  7: [127, 127, 3, 6, 6, 12, 12, 24, 24, 24, 24],
  8: [62, 127, 99, 99, 62, 62, 99, 99, 99, 127, 62],
  9: [62, 127, 99, 99, 99, 127, 63, 3, 3, 62, 60],
  "+": [0, 0, 12, 12, 12, 127, 127, 12, 12, 12, 0],
  "−": [0, 0, 0, 0, 0, 127, 127, 0, 0, 0, 0],
  "×": [0, 0, 65, 99, 54, 28, 28, 54, 99, 65, 0],
  "÷": [0, 0, 12, 12, 0, 127, 127, 0, 12, 12, 0],
  ".": [0, 0, 0, 0, 0, 0, 0, 0, 0, 12, 12],
  "=": [0, 0, 0, 127, 127, 0, 0, 127, 127, 0, 0],
};
Object.assign(glyphs, {
  "(": [6, 14, 28, 24, 48, 48, 48, 24, 28, 14, 6],
  ")": [48, 56, 28, 12, 6, 6, 6, 12, 28, 56, 48],
  ",": [0, 0, 0, 0, 0, 0, 0, 12, 12, 8, 16],
  π: [0, 0, 0, 63, 127, 54, 54, 54, 54, 103, 99],
  x: [0, 0, 0, 3, 103, 62, 28, 28, 62, 103, 96],
  y: [0, 0, 0, 51, 51, 51, 31, 3, 6, 60, 56],
  i: [12, 12, 0, 60, 60, 12, 12, 12, 12, 63, 63],
  s: [0, 0, 0, 63, 127, 96, 62, 63, 3, 127, 126],
  n: [0, 0, 0, 126, 127, 99, 99, 99, 99, 99, 99],
  c: [0, 0, 0, 62, 127, 99, 96, 96, 99, 127, 62],
  o: [0, 0, 0, 62, 127, 99, 99, 99, 99, 127, 62],
  t: [24, 24, 24, 126, 126, 24, 24, 24, 24, 31, 15],
  a: [0, 0, 0, 62, 63, 3, 63, 127, 99, 127, 63],
  l: [60, 60, 12, 12, 12, 12, 12, 12, 12, 63, 63],
  g: [0, 0, 62, 127, 99, 99, 127, 63, 3, 62, 60],
  d: [3, 3, 3, 63, 127, 99, 99, 99, 99, 127, 63],
  A: [28, 62, 54, 99, 99, 99, 127, 127, 99, 99, 99],
  B: [126, 127, 99, 99, 126, 126, 99, 99, 99, 127, 126],
  C: [62, 127, 99, 96, 96, 96, 96, 96, 99, 127, 62],
  D: [124, 126, 103, 99, 99, 99, 99, 99, 103, 126, 124],
  E: [127, 127, 96, 96, 124, 124, 96, 96, 96, 127, 127],
  F: [127, 127, 96, 96, 124, 124, 96, 96, 96, 96, 96],
  r: [0, 0, 0, 110, 127, 113, 96, 96, 96, 96, 96],
  e: [0, 0, 0, 62, 127, 99, 127, 126, 96, 127, 62],
  u: [0, 0, 0, 99, 99, 99, 99, 99, 99, 127, 63],
  T: [127, 127, 12, 12, 12, 12, 12, 12, 12, 12, 12],
  f: [14, 31, 24, 126, 126, 24, 24, 24, 24, 24, 24],
  R: [126, 127, 99, 99, 127, 126, 108, 102, 99, 99, 99],
});
const raster = {};
function glyph(char) {
  if (char === "𝑖" || char === "𝒊") return '<em class="imaginary">i</em>';
  if (!glyphs[char]) return escapeText(char);
  if (!raster[char]) {
    const canvas = document.createElement("canvas");
    canvas.width = char === "." ? 5 : 9;
    canvas.height = 11;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#172a25";
    glyphs[char].forEach((row, y) => {
      for (let x = 0; x < 7; x++) if (row & (64 >> x)) ctx.fillRect(x + (char === "." ? -2 : 1), y, 1, 1);
    });
    raster[char] = canvas.toDataURL();
  }
  return `<img alt="${char}" class="digits" src="${raster[char]}" style="width:${char === "." ? 0.57 : 0.75}em">`;
}
function mathText(text) {
  return Array.from(
    String(text).replaceAll("-", "−").replaceAll("*", "×").replaceAll("/", "÷"),
    glyph
  ).join("");
}
function fraction(a, b) {
  return (
    '<span class="fraction"><span class="math">' + a + '</span><span class="math">' + b + "</span></span>"
  );
}
function upper(a) {
  return '<span class="upper math">' + a + "</span>";
}
function root(a) {
  return '<span class="root"><b>√</b><span class="math">' + a + "</span></span>";
}
function templateHTML(type, fields, linearMode) {
  const [a, b, c] = fields;
  if (linearMode) {
    if (["frac", "mixed"].includes(type)) return fields.join("┘");
    if (type === "root") return a + "ˣ√(" + b + ")";
    const name = {
      sqrt: "√",
      log: "log",
      sum: "Σ",
      int: "∫",
      prod: "Π",
      diff: "d/dx",
      exp: "×10^",
      pow: "^",
      abs: "Abs",
    }[type];
    return name + "(" + fields.join(",") + ")";
  }
  switch (type) {
    case "abs":
      return '<span class="abs math">' + a + "</span>";
    case "frac":
      return fraction(a, b);
    case "mixed":
      return a + fraction(b, c);
    case "pow":
      return upper(a);
    case "exp":
      return mathText("×10") + upper(a);
    case "sqrt":
      return root(a);
    case "root":
      return upper(a) + root(b);
    case "log":
      return (
        mathText("log") + '<span class="lower math">' + a + "</span>" + mathText("(") + b + mathText(")")
      );
    case "diff":
      return (
        fraction(mathText("d"), mathText("dx")) +
        mathText("(") +
        a +
        mathText(")") +
        '<span class="evalbar"></span><span class="lower math">x=' +
        b +
        "</span>"
      );
    case "int":
      return (
        '<span class="integral">∫</span><span class="bounds">' + c + b + "</span>" + a + mathText("dx")
      );
    default:
      return (
        '<span class="limits">' +
        c +
        "<b>" +
        (type === "sum" ? "Σ" : "Π") +
        '</b><span class="math">x=' +
        b +
        "</span></span>" +
        mathText("(") +
        a +
        mathText(")")
      );
  }
}
function editHTML(ed, active = true, linearMode = false) {
  function render(list) {
    let html = "";
    for (let i = 0; i <= list.length; i++) {
      if (active && ed.list === list && ed.pos === i) {
        const style = ed.wrap ? "wrap" : ed.overwrite ? "overwrite" : "";
        html += '<span class="caret ' + style + '"></span>';
      }
      const token = list[i];
      if (typeof token === "string") {
        if (token === "i") html += glyph("𝑖");
        else if (token !== ",") html += mathText(symbols[token] ?? token);
        else html += mathText(settings.comma ? ";" : ",");
      } else if (token?.source) html += escapeText(token.label);
      else if (token?.type === "convert") html += render(token.fields[0]) + escapeText(token.label);
      else if (token) html += templateHTML(token.type, token.fields.map(render), linearMode);
    }
    if (!list.length && list !== ed.tokens) {
      const focus = active && ed.list === list;
      html = focus ? '<span class="slot focused caret"></span>' : '<span class="slot"></span>';
    }
    return '<span class="math">' + html + "</span>";
  }
  return render(ed.tokens);
}
