"use strict";

const panel = document.querySelector("main");
const housing = document.querySelector(".case");
const lcd = document.querySelector("#lcd");
const keypad = document.querySelector("#keys");

function fitPanel() {
  const width = document.documentElement.clientWidth;
  const height = window.innerHeight;
  const scale = Math.min(0.82, (width - 14) / 690, Math.max(0.36, (height - 30) / 1452));
  panel.style.width = 690 * scale + "px";
  panel.style.height = 1452 * scale + "px";
  housing.style.transform = "scale(" + scale + ")";
}
window.addEventListener("resize", fitPanel);
fitPanel();

function addTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 180;
  const ctx = canvas.getContext("2d");
  const pixels = ctx.createImageData(180, 180);
  for (let i = 0; i < pixels.data.length; i += 4) {
    const grey = Math.random() * 255;
    pixels.data.set([grey, grey, grey, 255], i);
  }
  ctx.putImageData(pixels, 0, 0);
  housing.style.setProperty("--grain", "url(" + canvas.toDataURL() + ")");
}
addTexture();

const icons = {
  on: "M25 0v13",
  home: "M10 22 25 9 40 22v16H10Z",
  settings: "M8 12H42 M8 24H42 M8 36H42 M30 9v6 M17 21v6 M32 33v6",
  back: "M18 9 9 16l9 7 M10 16h19a10 10 0 0 1 0 20H13",
  up: "M12 31 25 13 38 31",
  down: "M12 16 25 34 38 16",
  left: "M31 10 12 23 31 36",
  right: "M18 10 37 23 18 36",
  pgup: "M10 23 25 9 40 23 M10 39 25 25 40 39",
  pgdn: "M10 8 25 22 40 8 M10 24 25 38 40 24",
  shift: "M19 43V23H10L25 4 40 23H31V43Z",
  variable: "M16 12V7H46V38H16V33 M0 16H12L7 11 M0 27H12 M0 27 5 22 M0 27 5 32",
  catalog: "M6 10 25 16 44 10V33L25 40 6 33Z M25 16V40",
  tools:
    "M4 23a5 5 0 1 0 10 0 5 5 0 1 0 -10 0 M20 23a5 5 0 1 0 10 0 5 5 0 1 0 -10 0 M36 23a5 5 0 1 0 10 0 5 5 0 1 0 -10 0",
  frac: "M8 23H42 M15 30H35V39H15Z",
  sqrt: "M6 26H11L18 38 24 12H43",
  pow: "M34 6h9v9h-9Z",
  format: "M8 11Q22 -3 40 12 M40 5V12H32 M42 36Q27 50 10 35 M10 42V35H18",
  del: "M21 15 34 29 M21 29 34 15",
};
const extraInk = {
  variable: '<text x="23" y="30" font-family="Cambria" font-style="italic" font-size="28">x</text>',
  frac: '<rect x="14" y="6" width="22" height="11"/>',
  sqrt: '<rect x="25" y="21" width="15" height="16"/>',
  pow: '<rect x="12" y="17" width="21" height="21"/>',
  square: '<rect x="12" y="17" width="21" height="21"/><text x="33" y="20" font-size="22">2</text>',
  format: '<text x="3" y="30" font-size="19" font-weight="500">格 式</text>',
  del: '<path d="M2 23 14 7H46V38H14Z"/>',
  log: '<text x="-2" y="32" font-size="26" textLength="29" lengthAdjust="spacingAndGlyphs">log</text><rect x="29" y="24" width="9" height="10"/><rect x="41" y="12" width="10" height="18" fill="none" stroke="currentColor" stroke-width="3"/>',
};

function face(id, label) {
  if (!(id in icons || id in extraInk)) return "<span>" + label + "</span>";
  const stroke = id === "del" ? "#566171" : "currentColor";
  const weight = ["format", "variable", "pow"].includes(id) ? 2.5 : 3.8;
  return `<svg viewBox="0 0 50 46" fill="currentColor" aria-hidden="true">
    ${extraInk[id] || ""}
    <path d="${icons[id] || ""}" fill="none" stroke="${stroke}" stroke-width="${weight}" stroke-linejoin="round" stroke-linecap="round"/>
  </svg>`;
}
const keys = {};
function key(id, x, y, label, kind = "", legend = "", alt = "", size = "") {
  const button = document.createElement("button");
  button.className = "key " + kind;
  button.dataset.key = id;
  button.style.cssText = `left:${x}px;top:${y}px;transform:translate(-50%,-50%)`;
  button.innerHTML =
    (legend ? '<span class="label">' + legend + "</span>" : "") +
    (alt ? '<span class="alt">' + alt + "</span>" : "") +
    '<span class="cap ' +
    size +
    '">' +
    face(id, label) +
    "</span>";
  button.setAttribute("aria-label", legend || label);
  if (alt) button.title = "SHIFT  " + button.querySelector(".alt").textContent;
  keypad.appendChild(button);
  keys[id] = button;
}
key("on", 80, 559, "开机", "on", "开机");
key("home", 184, 567, "主屏幕", "nav", "主屏幕");
key("settings", 80, 659, "设置", "nav", "设置");
key("back", 184, 659, "返回", "nav");
key("up", 394, 567, "上", "nav");
key("left", 289, 659, "左", "nav");
key("ok", 394, 659, "OK", "nav");
key("right", 499, 659, "右", "nav");
key("down", 394, 750, "下", "nav");
key("pgup", 602, 573, "向上翻页", "page");
key("pgdn", 602, 653, "向下翻页", "page");
key("shift", 80, 768, "SHIFT", "shift", "SHIFT");
key("variable", 184, 768, "变量", "", "变量");
key("function", 289, 768, "f(𝑥)", "", "功能");
key("catalog", 499, 768, "目录", "", "目录");
key("tools", 602, 768, "工具", "", "工具");

const scientific = [
  ["x", "x", "° ′ ″", "italic"],
  ["frac", "分数", '<span class="mixed-icon">▪<b>▭<br>▭</b></span>'],
  ["sqrt", "平方根", "ˣ√□"],
  ["pow", "乘方", "▪⁻¹"],
  ["square", "平方", "log"],
  ["log", "对数", "ln"],
  ["neg", "(−)", "𝑒"],
  ["sin", "sin", "sin⁻¹"],
  ["cos", "cos", "cos⁻¹"],
  ["tan", "tan", "tan⁻¹"],
  ["(", "(", "="],
  [")", ")", ","],
];

scientific.forEach(([id, label, alt, size], i) =>
  key(id, 80 + (i % 6) * 104.5, 858 + Math.floor(i / 6) * 93, label, "", "", alt, size)
);
const numbers = [
  ["7", "7", "π"],
  ["8", "8", "∠"],
  ["9", "9", "𝑖"],
  ["del", "删除", "插 入"],
  ["ac", "AC", "关 机", "compact"],
  ["4", "4", "A"],
  ["5", "5", "B"],
  ["6", "6", "C"],
  ["×", "×", '<span class="mixed-icon">∫<b>▫<br>▫</b>▪</span>'],
  ["÷", "÷", '<span class="mixed-icon"><b>d<br>dx</b>▪</span>'],
  ["1", "1", "D"],
  ["2", "2", "E"],
  ["3", "3", "F"],
  ["+", "+", "nPr"],
  ["−", "−", "nCr"],
  ["0", "0", "𝑥"],
  [".", ".", "𝑦"],
  ["exp", "×10⁺", "𝑧", "compact"],
  ["format", "格式", "Ans"],
  ["exe", "EXE", "≈", "tiny"],
];
numbers.forEach(([id, label, alt, size], i) =>
  key(id, 84 + (i % 5) * 128, 1051 + Math.floor(i / 5) * 107.5, label, "big", "", alt, size)
);
keys.exp.querySelector(".cap span").innerHTML = "×10<sup>▪</sup>";
