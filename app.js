"use strict";
const defaults = {
  angle: "D",
  io: 0,
  notation: "Norm1",
  digits: 3,
  mixed: false,
  polar: false,
  separator: false,
  contrast: 8,
  timeout: 10,
  comma: false,
  engineering: false,
  small: false,
  english: false,
  manual: false,
  complexRoots: true,
};
const variableNames = Array.from("ABCDEFxyz");
const emptyVars = () => Object.fromEntries([...variableNames, "Ans"].map((name) => [name, 0]));
const storageKey = "fx-991CN-CW-v1";
// Match the photographed unit on first load. A full reset uses the manual defaults.
let settings = { ...defaults, angle: "R", notation: "Sci", digits: 10 },
  vars = emptyVars(),
  funcs = { f: "", g: "" };
let savedFunctions = {};
try {
  const data = JSON.parse(localStorage.getItem(storageKey));
  if (data) {
    Object.assign(settings, data.settings);
    Object.assign(vars, data.vars);
    for (const [key, value] of Object.entries(vars)) {
      if (typeof value?.im === "number") vars[key] = new Complex(value.re, value.im);
    }
    Object.assign(funcs, data.funcs);
    savedFunctions = data.savedFunctions || {};
  }
} catch {
  /* File URLs can have storage disabled. */
}
function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ settings, vars, funcs, savedFunctions }));
  } catch {}
}
const bases = [10, 16, 2, 8];
const baseLabels = ["十进制", "十六进制", "二进制", "八进制"];
let baseIndex = 0,
  app = 0,
  power = true,
  shift = false,
  verify = false,
  error = "",
  timer;
let tableRange = [1, 5, 1],
  tableType = 0,
  statRows = [],
  statColumns = 1,
  frequency = false;
let history = [],
  historyIndex = 0;
const stack = [];
const current = () => stack.at(-1);
function inputScreen(type = "calc", tokens = []) {
  return { type, ed: new Editor(tokens), result: null, format: null };
}
function menu(items, index = 0, options = {}) {
  const trigger = current()?.trigger;
  stack.push({ type: "menu", items, index, columns: 1, top: 0, trigger, ...options });
  return current();
}
function report(lines) {
  stack.push({ type: "report", lines, index: 0 });
}
function closeMenus() {
  while (current()?.type === "menu" && !current().fixed) stack.pop();
}
function selectList(names, run, index = 0, options = {}) {
  return menu(
    names.map((name, i) => [name, () => run(i)]),
    index,
    options
  );
}
function radio(labels, selected, onChange) {
  const s = selectList(
    labels,
    (i) => {
      onChange(i);
      s.checked = i;
      save();
    },
    selected,
    { checked: selected }
  );
  return s;
}
function branch(name, fn) {
  return [name, fn, "▶"];
}
function field(label, tokens, submit) {
  stack.push({ ...inputScreen("field", tokens), label, submit, replace: !!tokens.length });
}
function env(extra = {}) {
  return {
    angle: settings.angle,
    vars,
    funcs,
    complex: app === 5,
    base: app === 6 ? bases[baseIndex] : 0,
    digits: settings.digits,
    notation: settings.notation,
    ...extra,
  };
}
function compute(text, extra = {}) {
  const context = env(extra);
  return evaluate(parse(text, context.base), context);
}
function scalar(text) {
  return valid(compute(text, { base: 0, complex: false }));
}
function openApp(index) {
  stack.length = 0;
  stack.push(inputScreen());
  app = index;
  baseIndex = 0;
  verify = false;
  history = [];
  historyIndex = 0;
  const initial = stack.length;
  switch (app) {
    case 1:
      statMenu();
      break;
    case 2:
      tableScreen();
      break;
    case 3:
      equationMenu();
      break;
    case 4:
      degreeMenu("inequality");
      break;
    case 9:
      ratioMenu();
      break;
  }
  if (stack.length > initial && current().type === "menu") current().fixed = true;
}
function home() {
  stack.length = 0;
  stack.push({ type: "home", index: app, top: app >= 6 ? 2 : 0 });
}
function back() {
  if (stack.length === 1) {
    home();
    return;
  }
  stack.pop();
  if (stack.length === 1 && [1, 2, 3, 4, 9].includes(app)) home();
}
function statusBar() {
  const s = current();
  const calc = s.type === "calc";
  const menu = s.type === "menu" || s.type === "contrast" || s.type === "home";
  const maths =
    settings.io < 2 &&
    app !== 6 &&
    !(s.type === "grid" && ["stat", "answer", "array"].includes(s.kind)) &&
    !(app === 1 && s.type === "report");
  const complex = app === 5 || (app === 3 && (s.kind === "poly" || s.polynomial));
  const up =
    s.type === "solutions"
      ? s.index > 0
      : calc && history.length > 0 && (s.result === null || historyIndex > 0 || history.length === 1);
  const down =
    s.type === "solutions" ? s.index + 1 < s.pages.length : calc && historyIndex < history.length - 1;
  const flags = [
    [0, shift ? "⇧" : ""],
    [11, maths ? '<b class="math-flag">√▱◩</b>' : ""],
    [settings.angle === "D" ? 19 : settings.angle === "R" ? 24 : 29, "<i>" + settings.angle + "</i>"],
    [34, settings.notation === "Fix" ? "FIX" : ""],
    [39, settings.notation === "Sci" ? "SCI" : ""],
    [49, settings.engineering ? "E" : ""],
    [56, complex ? (settings.polar ? "∠" : "𝒊") : ""],
    [62, app === 0 && settings.manual ? "⇩" : ""],
    [68, verify ? "☑" : ""],
    [78, down ? "▼" : ""],
    [82, up ? "▲" : ""],
    [88, calc && s.queue?.length ? "▶" : ""],
    [96, "☀"],
  ];
  return (
    '<div class="status">' +
    flags
      .filter(([pos, value]) => value && (!menu || pos === 0 || pos === 96 || pos === 68))
      .map(([pos, v]) => '<span style="left:' + pos + '%">' + v + "</span>")
      .join("") +
    "</div>"
  );
}
function line(html, height, classes = "") {
  return `<div class="line ${classes}" data-height="${height}"><span class="scaled">${html}</span></div>`;
}
function render() {
  housing.classList.toggle("shifted", shift);
  lcd.style.opacity = 0.48 + settings.contrast * 0.0325;
  lcd.style.filter = "contrast(" + (0.7 + settings.contrast * 0.04) + ")";
  const screen = current();
  if (!power) {
    lcd.innerHTML = "";
    return;
  }
  if (error) {
    lcd.innerHTML =
      statusBar() +
      '<div class="fault">' +
      escapeText(error) +
      '</div><div class="warning">⚠</div><button class="item selected" data-return>返回</button>';
  } else {
    lcd.innerHTML = statusBar() + screenHTML(screen);
  }
  localizeScreen();
  fitLines();
}
function baseText(n) {
  const base = bases[baseIndex];
  return base === 10 ? String(n) : (n >>> 0).toString(base).toUpperCase();
}
function cycleBase() {
  const screen = current();
  if (screen.result === null && !screen.ed.empty) execute(screen);
  baseIndex = (baseIndex + 1) % 4;
  if (screen.result !== null) screen.inputBase ??= (baseIndex + 3) % 4;
}
function execute(screen, approx = false) {
  if (screen.type === "grid") return commitCell(screen);
  if (screen.type === "form") return commitForm(screen);
  if (screen.type === "field") {
    const ed = screen.ed;
    stack.pop();
    try {
      screen.submit(ed);
    } catch (e) {
      stack.push(screen);
      throw e;
    }
    return;
  }
  if (screen.result !== null && !screen.queue?.length) {
    if (approx) screen.format = "decimal";
    return;
  }
  if (screen.ed.empty) return;
  const statements = screen.queue?.length ? screen.queue.slice() : screen.ed.text.split(":");
  const [source, store] = statements.shift().split("→");
  screen.manual = null;
  screen.eng = null;
  screen.resultScroll = 0;
  const value = app === 0 && settings.manual ? simplifyInput(screen, source) : compute(source);
  if (verify && typeof value !== "boolean") fail("请输入等式或不等式");
  if (store && !variableNames.includes(store)) fail("语法错误");
  if (Array.isArray(value)) {
    vars[app === 7 ? "MatAns" : "VctAns"] = value;
    const rows = Array.isArray(value[0]) ? value : [value];
    grid(
      "answer",
      rows[0].map((_, j) => String(j + 1)),
      rows
    );
  } else {
    if (typeof value !== "boolean") {
      vars.Ans = value?.pair?.[0] ?? value;
      if (store) vars[store] = vars.Ans;
      if (value?.labels?.[0]) [vars.x, vars.y] = value.pair;
    }
    screen.result = value;
    screen.source = source;
    screen.format = approx ? "decimal" : source.includes("°") ? "dms" : null;
    if (!screen.format && settings.io === 2 && source.includes(".")) screen.format = "decimal";
    screen.queue = statements;
    history.push({
      tokens: structuredClone(screen.ed.tokens),
      value,
      source,
      format: screen.format,
      manual: screen.manual,
      baseIndex,
    });
    if (history.length > 60) history.shift();
    historyIndex = history.length - 1;
  }
  save();
}
function recall(step) {
  if (!history.length) return;
  historyIndex = Math.max(0, Math.min(history.length, historyIndex + step));
  const entry = history[historyIndex];
  const screen = current();
  Object.assign(screen, inputScreen("calc", entry?.tokens || []), {
    result: entry?.value ?? null,
    source: entry?.source,
    format: entry?.format ?? null,
    manual: entry?.manual,
    eng: null,
    resultScroll: 0,
    inputBase: entry?.baseIndex,
    queue: [],
  });
}
function undo(screen) {
  if (!screen.undo) return;
  const previous = screen.ed.snapshot();
  screen.ed.restore(screen.undo);
  screen.undo = previous;
  screen.result = null;
  screen.queue = [];
}
function input(token) {
  closeMenus();
  const screen = current();
  if (!screen.ed || screen.readonly) return;
  if (token === "▶Simp" && !settings.manual) fail("请选择手动化简");
  screen.undo = screen.ed.snapshot();
  screen.inputBase = null;
  screen.resultScroll = 0;
  if (screen.replace) {
    screen.ed = new Editor();
    screen.replace = false;
  }
  if (screen.result != null && token === "▶Simp" && screen.manual) {
    const { p, q } = screen.manual;
    screen.ed = new Editor([{ type: "frac", fields: [[String(p)], [String(q)]] }]);
    screen.result = null;
  }
  if (screen.result != null) {
    const continuation = [
      "+",
      "-",
      "*",
      "/",
      "^",
      "pow",
      "square",
      "inverse",
      "!",
      "%",
      "nPr",
      "nCr",
      "÷R",
      "∠",
      "frac",
      "and",
      "or",
      "xor",
      "xnor",
      "=",
      "<",
      ">",
      "<=",
      ">=",
      "!=",
      "→",
      "°",
    ];
    screen.ed = new Editor(
      continuation.includes(token) ||
      token === "exp" ||
      (typeof token === "string" && token.startsWith("→"))
        ? ["Ans"]
        : []
    );
    screen.result = null;
    screen.queue = [];
  }
  const ed = screen.ed;
  if ((token === ")" || token === ",") && ed.path.length) {
    const open = ed.list
      .slice(0, ed.pos)
      .reduce((n, t) => n + (typeof t === "string" && t.endsWith("(") ? 1 : t === ")" ? -1 : 0), 0);
    if (!open) {
      ed.nextField();
      return;
    }
  }
  if (token === "exp" && !ed.pos) ed.insert("1");
  if (token === "-" && !ed.pos && app === 6) ed.insert("0");
  if (token === "neg") token = "-";
  if (!ed.path.length && ed.list.length >= 300) fail("堆栈错误");
  ed.insert(token);
}
function formatMenu() {
  const screen = current();
  if (app === 6 && screen.type === "calc") return cycleBase();
  if (screen.type !== "calc" && screen.type !== "solutions") return;
  if (screen.result === null) return;
  const value = screen.result;
  if (value === null || typeof value === "boolean" || value?.pair) return;
  const options = [
    ["标准", "standard"],
    ["小数", "decimal"],
  ];
  if (Number.isInteger(value) && value >= 2 && value < 1e10) options.push(["质因数分解", "factor"]);
  if (app === 5) options.push(["代数形式(a+bi)", "rect"], ["极坐标形式(r∠θ)", "polar"]);
  if (typeof value === "number") {
    const ratio = rational(value);
    if (
      Math.abs(value) > 1 &&
      ratio?.[1] > 1 &&
      String(Math.abs(ratio[0])).length + String(ratio[1]).length <= 9
    )
      options.push(["假分数", "standard"], ["带分数", "mixed"]);
    options.push(["工程记数法", "eng"], ["六十进制", "dms"]);
  }
  menu(
    options.map(([name, mode]) => [
      name,
      () => {
        stack.pop();
        screen.format = mode;
        screen.eng = mode === "eng" ? engineeringExponent(value) : null;
        screen.resultScroll = 0;
      },
    ])
  );
}

function setting(name, property, labels, values = labels) {
  return branch(name, () =>
    radio(labels, Math.max(0, values.indexOf(settings[property])), (i) => {
      if (property === "io" && settings.io !== values[i]) {
        history = [];
        historyIndex = 0;
      }
      settings[property] = values[i];
    })
  );
}
function notationMenu() {
  const modes = ["Fix", "Sci", "Norm"];
  const active = modes.findIndex((v) => settings.notation.startsWith(v));
  const s = menu(
    modes.map((mode, i) =>
      branch(["位数(Fix)", "科学(Sci)", "常规(Norm)"][i], () => {
        const labels = Array.from(
          { length: i === 2 ? 2 : 10 },
          (_, j) => mode + " " + (i === 0 ? j : j + 1)
        );
        const selected =
          i === 2 ? Number(settings.notation === "Norm2") : Math.max(0, Math.min(9, settings.digits - i));
        selectList(
          labels,
          (j) => {
            settings.notation = i === 2 ? "Norm" + (j + 1) : mode;
            if (i !== 2) settings.digits = j + i;
            save();
            stack.pop();
            s.checked = i;
          },
          selected,
          { checked: i === active ? selected : -1 }
        );
      })
    ),
    active,
    { checked: active }
  );
}
function settingsMenu() {
  if (current().type === "home") return report(["计算器 ID", "fx-991CN CW", "网页版"]);
  const binary = ["开", "关"];
  menu([
    branch("计算设置", () =>
      menu([
        setting(
          "输入/输出",
          "io",
          ["数学输入/数学输出", "数学输入/小数输出", "线性输入/线性输出", "线性输入/小数输出"],
          [0, 1, 2, 3]
        ),
        setting("角度单位", "angle", ["度(D)", "弧度(R)", "百分度(G)"], ["D", "R", "G"]),
        branch("显示格式", notationMenu),
        setting("工程符号", "engineering", binary, [true, false]),
        setting("分数结果", "mixed", ["带分数", "假分数"], [true, false]),
        setting("复数结果", "polar", ["代数形式(a+bi)", "极坐标形式(r∠θ)"], [false, true]),
        setting("小数点显示", "comma", ["句点", "逗号"], [false, true]),
        setting("数字分隔符", "separator", binary, [true, false]),
      ])
    ),
    branch("系统设置", () =>
      menu([
        branch("对比度", () => stack.push({ type: "contrast" })),
        setting("语言", "english", ["English", "中文"], [true, false]),
        setting("多行 字体", "small", ["普通字体", "小字体"], [false, true]),
      ])
    ),
    branch("复位", () =>
      selectList(["设置 & 数据", "变量存储器", "全部初始化"], (i) =>
        selectList(
          ["是", "否"],
          (j) => {
            if (!j) {
              if (i !== 1) {
                settings =
                  i === 0
                    ? { ...defaults, english: settings.english, contrast: settings.contrast }
                    : { ...defaults };
                funcs = { f: "", g: "" };
                savedFunctions = {};
                statRows = [];
                tableRange = [1, 5, 1];
                tableType = 0;
                frequency = false;
                for (const key of Object.keys(vars)) if (/^(Mat|Vct)/.test(key)) delete vars[key];
              }
              if (i !== 0) Object.assign(vars, emptyVars());
              save();
              openApp(0);
              home();
            } else stack.pop();
          },
          1
        )
      )
    ),
  ]);
}
function variables(selected = 0) {
  const target = current();
  menu(
    variableNames.map((name, index) => [
      name + "=" + plain(vars[name]),
      () => {
        const assign = () => {
          const val =
            target.type === "grid" ? target.rows[target.row][target.col] : (target.result ?? vars.Ans);
          if (typeof val !== "number" && !(val instanceof Complex)) fail();
          vars[name] = val;
          save();
          closeMenus();
          variables(index);
        };
        const actions = [
          ["赋值", assign],
          ["调用", () => input(name)],
          ["编辑", () => editVariable(name)],
        ];
        menu(actions);
      },
    ]),
    selected,
    { variables: true, columns: 2 }
  );
}
function editVariable(name, first) {
  field(name + "=", first ? [first] : [], (ed) => {
    vars[name] = scalar(ed.text);
    save();
    closeMenus();
    variables(variableNames.indexOf(name));
  });
  current().replace = false;
}
function defineFunction(name) {
  field(name + "(x)=", savedFunctions[name] || [], (ed) => {
    if (ed.text) parse(ed.text);
    funcs[name] = ed.text;
    savedFunctions[name] = ed.tokens;
    save();
    closeMenus();
    if (current().kind === "table") refreshTable(current());
  });
}
function functionMenu() {
  const definitions = ["f", "g"].map((name) => ["定义" + name + "(x)", () => defineFunction(name)]);
  if (current().kind === "table") return menu(definitions);
  menu([["f(x)", () => input("f(")], ["g(x)", () => input("g(")], ...definitions]);
}

function tokenMenu(entries) {
  menu(entries.map(([name, token]) => [name, () => input(token)]));
}
function constantMenu() {
  menu(
    Object.entries(constantGroups).map(([group, values]) =>
      branch(group, () => {
        menu(
          Object.entries(values).map(([name, value]) => [
            name,
            () => input({ type: "constant", label: name, source: "(" + value + ")", fields: [] }),
          ]),
          0,
          { columns: 2 }
        );
      })
    )
  );
}
function conversionMenu() {
  menu(
    Object.entries(conversions).map(([group, pairs]) =>
      branch(group, () => {
        const items = [];
        for (const [a, b, factor, offset = 0] of pairs) {
          function convert(reverse) {
            closeMenus();
            const screen = current();
            const ed = screen.ed;
            screen.undo = ed.snapshot();
            const source = screen.result != null || ed.empty ? ["Ans"] : ed.tokens;
            const label = reverse ? b + "▶" + a : a + "▶" + b;
            screen.ed = new Editor([{ type: "convert", fields: [source], label, reverse, offset, factor }]);
            screen.result = null;
          }
          items.push([a + " ▶ " + b, () => convert(false)], [b + " ▶ " + a, () => convert(true)]);
        }
        menu(items);
      })
    )
  );
}
function arrayCatalog() {
  const prefix = app === 7 ? "Mat" : "Vct";
  const names = ["A", "B", "C", "D", "Ans"].map((key) => prefix + key);
  const operations =
    app === 7
      ? [
          ["行列式", "det("],
          ["转置矩阵", "Trn("],
          ["单位矩阵", "Identity("],
          ["行阶梯形", "Ref("],
          ["简化行阶梯形", "Rref("],
          ["逆矩阵", "inverse"],
        ]
      : [
          ["数量积", "·"],
          ["向量积", "*"],
          ["夹角", "Angle("],
          ["单位向量", "Unit("],
          ["绝对值", "abs"],
        ];
  menu([
    ...names.map((name) => [name, () => input(name)]),
    branch(appNames[app] + "计算", () => tokenMenu(operations)),
  ]);
}
function catalog() {
  if (app === 6)
    return menu([
      branch("位运算", () => tokenMenu(["and", "or", "xor", "xnor", "Not(", "Neg("].map((t) => [t, t]))),
      branch("进制前缀", () => tokenMenu(baseLabels.map((label, i) => [label, ["d", "h", "b", "o"][i]]))),
      branch("十六进制数码", () => tokenMenu(Array.from("ABCDEF", (t) => [t, t]))),
    ]);
  const items = [
    branch("函数与分析", () =>
      tokenMenu([
        ["导数(d/dx)", "diff"],
        ["积分(∫)", "int"],
        ["求和(Σ)", "sum"],
        ["求余数", "÷R"],
        ...(app === 0 ? [["化简", "▶Simp"]] : []),
        ["对数(logab)", "log"],
        ["对数(log)", "log("],
        ["自然对数(ln)", "ln("],
      ])
    ),
    branch("概率", () =>
      tokenMenu([
        ["%", "%"],
        ["阶乘(!)", "!"],
        ["排列(nPr)", "nPr"],
        ["组合(nCr)", "nCr"],
        ["随机数", "Ran"],
        ["随机整数", "RanInt("],
      ])
    ),
    branch("数值计算", () =>
      tokenMenu([
        ["绝对值", "abs"],
        ["舍入", "Rnd("],
        ["取整", "Int("],
        ["向下取整", "Intg("],
        ["最大公约数", "gcd("],
        ["最小公倍数", "lcm("],
      ])
    ),
    branch("角度/坐标/六十进制", () =>
      tokenMenu([
        ["度", "deg("],
        ["弧度", "rad("],
        ["百分度", "grad("],
        ["直角坐标转极坐标", "Pol("],
        ["极坐标转直角坐标", "Rec("],
        ["度分秒", "°"],
      ])
    ),
    branch("双曲/反双曲/三角/反三角", () =>
      tokenMenu(
        [
          "sinh",
          "cosh",
          "tanh",
          "asinh",
          "acosh",
          "atanh",
          "sin",
          "cos",
          "tan",
          "asin",
          "acos",
          "atan",
        ].map((n) => [n, n + "("])
      )
    ),
    branch("科学常数", constantMenu),
    branch("单位换算", conversionMenu),
    branch("多语句/赋值", () => tokenMenu([":", ...variableNames.map((n) => "→" + n)].map((t) => [t, t]))),
    branch("运算验证", () => tokenMenu(["=", "!=", "<", ">", "<=", ">="].map((t) => [symbols[t] || t, t]))),
    branch("其他", () =>
      tokenMenu([
        ["Ans", "Ans"],
        ["π", "pi"],
        ["e", "e"],
        ["平方根", "sqrt"],
        ["乘方根", "root"],
        ["倒数", "inverse"],
        ["平方", "square"],
        ["乘方", "pow"],
        ["立方根", "cbrt("],
      ])
    ),
  ];
  if (!verify)
    items.splice(
      items.findIndex((row) => row[0] === "运算验证"),
      1
    );
  items.splice(
    5,
    0,
    branch("工程符号", () => {
      const prefixes = engineeringSymbols.flatMap((label, i) =>
        label
          ? [
              [
                label + "  10^" + (i * 3 - 15),
                () => input({ type: "constant", source: "(1e" + (i * 3 - 15) + ")", label, fields: [] }),
              ],
            ]
          : []
      );
      menu(prefixes, 0, { columns: 2 });
    })
  );
  if (current().statistics) items.unshift(branch("统计", statisticsCatalog));
  if (app === 5)
    items.unshift(
      branch("复数", () =>
        tokenMenu([
          ["i", "i"],
          ["∠", "∠"],
          ["辐角", "arg("],
          ["共轭复数", "conj("],
          ["实部提取", "Re("],
          ["虚部提取", "Im("],
        ])
      )
    );
  if (app === 7 || app === 8) items.unshift(branch(appNames[app], arrayCatalog));
  menu(items);
}
function toolsMenu() {
  const s = current();
  if (s.kind === "stat") return statTools(s);
  if (s.kind === "table") return tableTools();
  if ([7, 8].includes(app)) return arrayTools();
  const undoItem = [
    "撤消",
    () => {
      stack.pop();
      undo(s);
    },
  ];
  const items = [undoItem];
  if (app === 3 && s.kind === "poly")
    items.push(setting("复数根", "complexRoots", ["开", "关"], [true, false]));
  if (app === 0) items.push(setting("化简", "manual", ["自动", "手动"], [false, true]));
  if ([0, 2, 3, 5].includes(app)) items.push(verifyItem());
  menu(items);
}
function verifyItem() {
  return [
    "运算验证" + (verify ? "关闭" : "开启"),
    () => {
      const target = stack.at(-2);
      if (!verify && app === 3 && (!["linear", "poly"].includes(target.kind) || target.heads.length !== 3))
        fail("运算验证不可用");
      verify = !verify;
      stack.pop();
      if (target.kind === "table") {
        target.rows = target.rows.map((row) => (verify ? [row[0]] : tableRow(row[0])));
        target.row = target.col = 0;
      }
      if (target.type === "calc") clearScreen();
    },
  ];
}
function verdict(pass, done) {
  stack.push({
    type: "verdict",
    pass,
    exit() {
      stack.pop();
      if (pass && done) done();
    },
  });
}
function verifyEquation(s) {
  const finish = () => {
    while (current() !== s) stack.pop();
  };
  const check = (pass) => verdict(pass, finish);
  if (s.kind === "linear") {
    let actual, reason;
    try {
      actual = solveLinear(s.rows);
    } catch (e) {
      reason = e.message;
    }
    menu([
      [
        "输入解",
        () =>
          form("输入解", ["x", "y"], [0, 0], (v) =>
            check(!!actual && v.every((n, i) => closeTo(n, actual[i])))
          ),
      ],
      ["无解", () => check(reason === "无解")],
      ["无数解", () => check(reason === "无穷多解")],
    ]);
    return;
  }
  const row = s.rows[0];
  const roots = rootsOf(row).filter((x) => typeof x === "number");
  function checkExtremum(minimum) {
    form(minimum ? "最小值" : "最大值", ["x", "y"], [0, 0], ([x, y]) => {
      check(row[0] > 0 === minimum && closeTo(x, -row[1] / (2 * row[0])) && closeTo(y, polynomial(row, x)));
    });
  }
  menu([
    branch("解", () =>
      selectList(["2个解", "1个解", "无实根"], (i) => {
        const n = 2 - i;
        if (n === 0) return check(roots.length === 0);
        form("输入解", ["x₁", "x₂"].slice(0, n), Array(n).fill(0), (v) => {
          const sorted = v.slice().sort((a, b) => a - b);
          check(roots.length === n && sorted.every((x, j) => closeTo(x, roots[j])));
        });
      })
    ),
    ["最大值", () => checkExtremum(false)],
    ["最小值", () => checkExtremum(true)],
  ]);
}
function simplifyInput(s, source) {
  const [expr, factor] = source.split("▶Simp");
  let p, q;
  const first = s.ed.tokens[0];
  if (first?.type === "frac" && (s.ed.tokens.length === 1 || s.ed.tokens[1] === "▶Simp")) {
    [p, q] = first.fields.map((tokens) => scalar(linear(tokens)));
  } else {
    const tree = parse(expr);
    if (tree[0] !== "/") return compute(source);
    p = evaluate(tree[1], env());
    q = evaluate(tree[2], env());
  }
  const value = valid(p / q);
  if (!Number.isSafeInteger(p) || !Number.isSafeInteger(q)) return value;
  let f = null;
  if (factor !== undefined) {
    const common = gcd(p, q);
    if (factor !== "") f = integer(Number(factor), 2, common);
    else {
      f = 2;
      while (f * f <= common && common % f && f < 100000) f++;
      if (f * f > common) f = common;
    }
    if (f < 2 || common % f) fail();
    p /= f;
    q /= f;
  }
  s.manual = { p: p * Math.sign(q), q: Math.abs(q), f };
  return value;
}

// Editable numeric grids share cell navigation and a separate pending expression.
function grid(kind, heads, rows, finish, extra = {}) {
  const screen = {
    ...inputScreen("grid"),
    kind,
    heads,
    rows,
    finish,
    row: 0,
    col: 0,
    readonly: kind === "answer",
    ...extra,
  };
  stack.push(screen);
  return screen;
}
function moveGrid(s, dr, dc) {
  const r = Math.max(0, Math.min(s.rows.length - 1, s.row + dr)),
    c = Math.max(0, Math.min(s.heads.length - 1, s.col + dc));
  if (s.row !== r || s.col !== c) {
    s.row = r;
    s.col = c;
    s.ed = new Editor();
  }
}
function commitCell(s) {
  if (s.readonly) return back();
  if (s.ed.empty) {
    if (s.kind === "stat") return statTools(s, true);
    if (s.kind === "table") return tableTools();
    if (s.kind === "array") {
      s.persist();
      return back();
    }
    if (verify && app === 3) return verifyEquation(s);
    return s.finish(s.rows);
  }
  if (s.kind === "table" && s.col !== 0 && !verify) fail("无法编辑");
  const value = scalar(s.ed.text);
  if (s.kind === "table" && s.col !== 0) {
    const x = s.rows[s.row][0];
    if (x == null) fail("缺少变量");
    const answer = tableRow(x)[s.col];
    const pass = typeof answer === "number" && closeTo(answer, value);
    s.ed = new Editor();
    if (pass) {
      s.rows[s.row][s.col] = answer;
      moveGrid(s, 1, 0);
    }
    return verdict(pass);
  }
  if (s.kind === "stat" && s.heads[s.col] === "Freq") integer(value, 1, 10000);
  s.rows[s.row][s.col] = value;
  s.ed = new Editor();
  if (s.kind === "stat") {
    if (s.row === s.rows.length - 1 && s.rows.length < Math.floor(160 / s.heads.length)) s.rows.push([]);
    moveGrid(s, 1, 0);
  } else if (s.kind === "table") {
    s.rows[s.row] = verify ? [value] : tableRow(value);
    if (s.row === s.rows.length - 1 && s.rows.length < (tableType ? 45 : 30)) s.rows.push([]);
    moveGrid(s, 1, 0);
  } else {
    if (s.kind === "array") s.persist();
    if (s.col + 1 < s.heads.length) moveGrid(s, 0, 1);
    else if (s.row + 1 < s.rows.length) moveGrid(s, 1, -s.col);
  }
}
function statMenu() {
  selectList(["单变量", "双变量"], (i) => {
    if (statColumns !== i + 1) statRows = [];
    statColumns = i + 1;
    if (!statRows.length) statRows.push([]);
    grid("stat", statHeaders(), statRows);
  });
}
function statHeaders() {
  const heads = statColumns === 1 ? ["x"] : ["x", "y"];
  if (frequency) heads.push("Freq");
  return heads;
}
function statData() {
  const xs = [],
    ys = [];
  for (const row of statRows) {
    if (row[0] == null && (statColumns === 1 || row[1] == null)) continue;

    const count = frequency ? (row[statColumns] ?? 1) : 1;
    if (xs.length + count > 200000) fail("范围错误");
    for (let i = 0; i < count; i++) {
      xs.push(row[0] ?? 0);
      ys.push(row[1] ?? 0);
    }
  }
  if (!xs.length) fail("没有数据");
  return [xs, ys];
}
const entriesOf = (obj) => Object.entries(obj).map(([name, v]) => name + " = " + plain(v));
function statisticsCatalog() {
  const [xs, ys] = statData();
  const x = statistics(xs, "x"),
    y = statistics(ys, "y");
  const entries = Object.entries(x);
  if (statColumns === 2)
    entries.push(...Object.entries(y).filter(([n]) => n.includes("y")), ["Σxy", dot(xs, ys)]);
  function values(items) {
    menu(
      items.map(([name, value]) => [
        name,
        () => {
          if (!Number.isFinite(value)) fail();
          input({ type: "constant", source: "(" + value + ")", label: name, fields: [] });
        },
      ])
    );
  }
  const items = [
    branch("求和", () => values(entries.filter(([n]) => n.startsWith("Σ")))),
    branch("变量", () => values(entries.filter(([n]) => /^[xyσsn]/.test(n)))),
    branch("最小值/最大值/四分位数", () => values(entries.filter(([n]) => /^(min|max|Q|Med)/.test(n)))),
  ];
  if (statColumns === 2)
    items.push(
      branch("回归", () => selectList(regressionTypes, (i) => values(Object.entries(regress(xs, ys, i)))))
    );
  menu(items);
}
function statTools(s, resultsOnly = false) {
  const items = [
    [
      statColumns === 1 ? "单变量结果" : "双变量结果",
      () => {
        const [xs, ys] = statData();
        const lines = entriesOf(statistics(xs, "x"));
        if (statColumns === 2) lines.push(...entriesOf(statistics(ys, "y")), "Σxy = " + plain(dot(xs, ys)));
        closeMenus();
        report(lines);
      },
    ],
  ];
  if (statColumns === 2)
    items.push(
      branch("回归计算结果", () =>
        selectList(regressionTypes, (i) => {
          const [x, y] = statData();
          const values = regress(x, y, i);
          closeMenus();
          report([regressionTypes[i], ...entriesOf(values)]);
        })
      )
    );
  if (resultsOnly) {
    items.push([
      "统计计算",
      () => {
        stack.pop();
        const calc = inputScreen();
        calc.statistics = true;
        stack.push(calc);
      },
    ]);
    return menu(items);
  }
  items.push(
    branch("频数", () =>
      radio(["开", "关"], frequency ? 0 : 1, (i) => {
        if (frequency === !i) return;
        frequency = !i;
        statRows.splice(0, statRows.length, []);
        s.heads = statHeaders();
        s.row = s.col = 0;
        s.ed = new Editor();
      })
    ),
    branch("编辑", () =>
      menu([
        [
          "插入行",
          () => {
            if (statRows.length >= Math.floor(160 / s.heads.length)) fail("范围错误");
            statRows.splice(s.row, 0, []);
            closeMenus();
          },
        ],
        [
          "全部删除",
          () => {
            statRows.splice(0, statRows.length, []);
            s.row = s.col = 0;
            closeMenus();
          },
        ],
      ])
    ),
    branch("排序", () =>
      selectList(["x升序", "x降序", ...(statColumns === 2 ? ["y升序", "y降序"] : [])], (i) => {
        const col = Math.floor(i / 2);
        const filled = statRows
          .filter((row) => row[col] != null)
          .sort((a, b) => (a[col] - b[col]) * (i % 2 ? -1 : 1));
        statRows.splice(0, statRows.length, ...filled, ...statRows.filter((row) => row[col] == null));
        closeMenus();
      })
    )
  );
  menu(items);
}
function tableRow(x) {
  const row = [x];
  for (const name of tableFunctions()) {
    try {
      row.push(funcs[name] ? compute(name + "(x)", { vars: { ...vars, x } }) : null);
    } catch {
      row.push("错误");
    }
  }
  return row;
}
function tableFunctions() {
  return [["f", "g"], ["f"], ["g"]][tableType];
}
function refreshTable(s) {
  const [start, end, step] = tableRange;
  const count = Math.min(tableType === 0 ? 30 : 45, Math.floor((end - start) / step + 1e-9) + 1);
  s.heads = ["x", ...tableFunctions().map((name) => name + "(x)")];
  s.rows = Array.from({ length: count }, (_, i) => tableRow(Number((start + i * step).toPrecision(14))));
  s.row = s.col = 0;
  s.top = 0;
}
function tableScreen() {
  const s = grid("table", ["x", "f(x)", "g(x)"], [[]]);
  if (funcs.f || funcs.g) refreshTable(s);
  else s.heads = ["x", ...tableFunctions().map((name) => name + "(x)")];
}
function tableTools() {
  const s = current();
  menu([
    [
      "表格范围",
      () => {
        stack.pop();
        form("表格范围", ["起始值", "终止值", "步长"], tableRange, (values) => {
          const [a, b, h] = values;
          if (!h || (b - a) / h < 0 || (b - a) / h >= (tableType === 0 ? 30 : 45)) fail("表格范围错误");
          tableRange = values;
          stack.pop();
          refreshTable(s);
        });
      },
    ],
    branch("定义f(x),g(x)", () =>
      menu(["f", "g"].map((n) => ["定义" + n + "(x)", () => defineFunction(n)]))
    ),
    branch("表格类型", () =>
      radio(["f(x),g(x)", "f(x)", "g(x)"], tableType, (i) => {
        tableType = i;
        refreshTable(s);
      })
    ),
    branch("编辑", () =>
      menu([
        [
          "插入行",
          () => {
            if (s.rows.length >= (tableType === 0 ? 30 : 45)) fail("表格范围错误");
            s.rows.splice(s.row, 0, []);
            closeMenus();
          },
        ],
        [
          "删除行",
          () => {
            s.rows.splice(s.row, 1);
            if (!s.rows.length) s.rows.push([]);
            s.row = Math.min(s.row, s.rows.length - 1);
            closeMenus();
          },
        ],
        [
          "全部删除",
          () => {
            s.rows = [[]];
            s.row = 0;
            closeMenus();
          },
        ],
      ])
    ),
    verifyItem(),
  ]);
}
function form(title, labels, values, submit) {
  stack.push({ ...inputScreen("form"), title, labels, values: values.slice(), submit, index: 0 });
}
function commitForm(s) {
  if (s.index === s.values.length) return s.submit(s.values);
  if (!s.ed.empty) s.values[s.index] = scalar(s.ed.text);
  s.ed = new Editor();
  s.index++;
}
function solutions(pages, polynomial = false) {
  stack.push({ type: "solutions", pages, index: 0, polynomial, format: null, result: pages[0].value });
}
function equationMenu() {
  menu([
    branch("线性方程组", () => degreeMenu("linear")),
    branch("多项式方程", () => degreeMenu("poly")),
    [
      "求解方程",
      () =>
        field("", [], (ed) => {
          const parts = ed.text.split("=");
          if (parts.length > 2) fail("语法错误");
          const tree = parse("(" + parts[0] + ")-(" + (parts[1] ?? "0") + ")");
          const leaves = tree.flat(Infinity);
          const possible = variableNames.filter((n) => leaves.includes(n));
          if (!possible.length) fail("缺少变量");
          function solveFor(name) {
            const names = [...possible.filter((n) => n !== name), name];
            form(
              "输入",
              names,
              names.map((n) => vars[n]),
              (values) => {
                const assigned = Object.fromEntries(names.map((key, i) => [key, values[i]]));
                const fn = (v) => evaluate(tree, env({ vars: { ...vars, ...assigned, [name]: v } }));
                const x = solveNumeric(fn, assigned[name]);
                Object.assign(vars, assigned, { [name]: x });
                save();
                solutions([{ expression: ed, label: name + "=", value: x, residual: fn(x) }]);
              }
            );
          }
          if (possible.length === 1) solveFor(possible[0]);
          else
            menu(
              variableNames.map((n) => [
                n + "=" + plain(vars[n]),
                () => {
                  if (possible.includes(n)) solveFor(n);
                  else fail("缺少变量");
                },
              ]),
              variableNames.indexOf(possible.includes("x") ? "x" : possible[0]),
              { columns: 2 }
            );
        }),
    ],
  ]);
}
const polyNames = ["ax²+bx+c", "ax³+bx²+cx+d", "ax⁴+bx³+cx²+dx+e"];
function degreeMenu(kind) {
  const system = kind === "linear";
  selectList(system ? ["2个未知数", "3个未知数", "4个未知数"] : polyNames, (i) => {
    const n = i + 2;
    if (system) {
      const labels = ["x", "y", "z", "w"].slice(0, n);
      grid(
        "linear",
        [...labels, "常数"],
        Array.from({ length: n }, () => Array(n + 1).fill(0)),
        (rows) => {
          try {
            solutions(solveLinear(rows).map((v, j) => ({ label: labels[j] + "=", value: v })));
          } catch (e) {
            if (["无解", "无穷多解"].includes(e.message)) report([e.message]);
            else throw e;
          }
        }
      );
      return;
    }
    const heads = ["x⁴", "x³", "x²", "x", ""].slice(4 - n);
    function coefficients(relation) {
      const title = polyNames[i];
      const ending = relation ? (symbols[relation] || relation) + "0" : "";
      grid(
        "poly",
        heads,
        [Array(n + 1).fill(0)],
        ([row]) => {
          if (relation) {
            const intervals = inequality(row, relation, plain);
            const answer = intervals.join(settings.comma ? ";" : ",");
            const label = answer.replace(/−?\d+(?:\.\d+)?(?:e[+−]?\d+)?/g, (_, offset) =>
              offset === 0 ? "a" : "b"
            );
            solutions([
              {
                label:
                  intervals.length > 1
                    ? "x≤a,b≤x".replaceAll("≤", relation.length === 2 ? "≤" : "<")
                    : label,
                value: answer,
              },
            ]);
            return;
          }
          const roots = rootsOf(row).filter((v) => settings.complexRoots || !(v instanceof Complex));
          if (!roots.length) return report(["无实根"]);
          if (n === 2) roots.reverse();
          const pages = roots.map((v, j) => ({
            title: title + "=0",
            label: "x" + (roots.length === 1 ? "" : "₁₂₃₄"[j]) + "=",
            value: v,
            coef: n === 2 ? row : null,
          }));
          if (n === 2) {
            const x = -row[1] / (2 * row[0]);
            const heading = "y=" + title + (row[0] > 0 ? "有最小值" : "有最大值");
            pages.push(
              { title: heading, label: "x=", value: x },
              { title: heading, label: "y=", value: polynomial(row, x) }
            );
          }
          solutions(pages, true);
        },
        { title: title + ending, ending }
      );
    }
    if (kind === "inequality") {
      const relations = [">", "<", ">=", "<="];
      selectList(
        relations.map((op) => polyNames[i] + (symbols[op] || op) + "0"),
        (k) => coefficients(relations[k])
      );
    } else coefficients();
  });
}
function ratioMenu() {
  selectList(["A:B=X:D", "A:B=C:X"], (i) => {
    grid("ratio", i ? ["A", "B", "C"] : ["A", "B", "D"], [[0, 0, 0]], ([[a, b, c]]) => {
      const x = valid(i ? (b * c) / a : (a * c) / b);
      vars.x = vars.Ans = x;
      save();
      solutions([{ label: "X=", value: x }]);
    });
  });
}
function copyArray(s) {
  const prefix = app === 7 ? "Mat" : "Vct";
  menu([
    branch("赋值", () =>
      selectList(
        Array.from("ABCD", (n) => prefix + n),
        (i) => {
          const name = prefix + "ABCD"[i];
          vars[name] = structuredClone(app === 7 ? s.rows : s.rows[0]);
          save();
          closeMenus();
          s.caption = name;
        }
      )
    ),
  ]);
}
function arrayTools() {
  const matrix = app === 7;
  const prefix = matrix ? "Mat" : "Vct";
  function edit(name, rows) {
    closeMenus();
    const s = grid(
      "array",
      rows[0].map((_, i) => String(i + 1)),
      rows,
      (values) => {
        vars[name] = matrix ? values : values[0];
        save();
        stack.pop();
      },
      { caption: name }
    );
    s.persist = () => {
      vars[name] = matrix ? s.rows : s.rows[0];
      save();
    };
  }
  function create(name) {
    if (!matrix) {
      let size = 2;
      const options = [
        branch("维数", () =>
          selectList(
            ["2", "3"],
            (i) => {
              size = i + 2;
              options[0][2] = size + " ▶";
              stack.pop();
            },
            size - 2
          )
        ),
        ["◉确认", () => edit(name, [Array(size).fill(0)])],
      ];
      options[0][2] = "2 ▶";
      return menu(options, 0, { title: "向量维数？" });
    }
    let rows = 2,
      cols = 2;
    const options = [
      branch("行数", () =>
        selectList(
          ["1", "2", "3", "4"],
          (i) => {
            rows = i + 1;
            options[0][2] = rows + " ▶";
            stack.pop();
          },
          rows - 1
        )
      ),
      branch("列数", () =>
        selectList(
          ["1", "2", "3", "4"],
          (i) => {
            cols = i + 1;
            options[1][2] = cols + " ▶";
            stack.pop();
          },
          cols - 1
        )
      ),
      [
        "确认",
        () =>
          edit(
            name,
            Array.from({ length: rows }, () => Array(cols).fill(0))
          ),
      ],
    ];
    options[0][2] = options[1][2] = "2 ▶";
    options[2][0] = "◉确认";
    menu(options, 0, { title: "矩阵行列数？" });
  }
  menu(
    Array.from("ABCD", (letter) => {
      const name = prefix + letter;
      const value = vars[name];
      const size = !value ? "无" : matrix ? value.length + "×" + value[0].length : value.length + "维";
      return [
        name + ":" + size,
        () => {
          if (!value) return create(name);
          menu([
            ["编辑", () => edit(name, structuredClone(matrix ? value : [value]))],
            ["新建", () => create(name)],
            ["调用", () => input(name)],
            [
              "删除",
              () => {
                delete vars[name];
                save();
                closeMenus();
              },
            ],
          ]);
        },
      ];
    })
  );
}
const alternate = {
  x: "°",
  frac: "mixed",
  sqrt: "root",
  pow: "inverse",
  square: "log(",
  log: "ln(",
  neg: "e",
  sin: "asin(",
  cos: "acos(",
  tan: "atan(",
  "(": "=",
  ")": ",",
  7: "pi",
  8: "∠",
  9: "i",
  4: "A",
  5: "B",
  6: "C",
  "×": "int",
  "÷": "diff",
  1: "D",
  2: "E",
  3: "F",
  "+": "nPr",
  "−": "nCr",
  0: "x",
  ".": "y",
  exp: "z",
  format: "Ans",
};
const normal = { "×": "*", "÷": "/", "−": "-", sin: "sin(", cos: "cos(", tan: "tan(" };
const direction = { up: -1, down: 1, pgup: -4, pgdn: 4, left: -1, right: 1 };
function handleMenu(s, key) {
  if (s.variables && /^[0-9]$/.test(key)) return editVariable(variableNames[s.index], key);
  const n = s.items.length;
  if (s.columns === 2 && direction[key]) {
    const step = { up: -2, down: 2, left: -1, right: 1, pgup: -10, pgdn: 10 }[key];
    s.index = Math.max(0, Math.min(n - 1, s.index + step));
    return;
  }
  if (key === "left") return back();
  if (key === "ok" || key === "exe" || (key === "right" && String(s.items[s.index][2]).includes("▶")))
    return s.items[s.index][1]();
  if (direction[key]) {
    const step = direction[key];
    if (key.startsWith("pg")) {
      s.index = Math.max(0, Math.min(n - 1, s.index + step));
      s.top = Math.max(0, Math.min(n - 1, s.top + step, s.index));
    } else s.index = (s.index + step + n) % n;
  } else if (/^[1-9]$/.test(key) && s.items[Number(key) - 1]) {
    s.index = Number(key) - 1;
    s.items[s.index][1]();
  }
}
function navigate(s, key) {
  const step = direction[key];
  if (s.type === "home") {
    if (key === "exe" || key === "ok") return openApp(s.index);
    const delta = { up: -3, down: 3, left: -1, right: 1, pgup: -6, pgdn: 6 }[key];
    if (delta) s.index = Math.max(0, Math.min(9, s.index + delta));
    if (key === "pgdn") s.top = 2;
    if (key === "pgup") s.top = 0;
    if (/^\d$/.test(key)) openApp(key === "0" ? 9 : Number(key) - 1);
    return;
  }
  if (s.type === "solutions") {
    if (key === "format" && typeof s.result !== "string") return formatMenu();
    const next = step || (["ok", "exe"].includes(key) ? 1 : 0);
    if (!next) return;
    if (s.index === s.pages.length - 1 && !step) return back();
    s.index = Math.max(0, Math.min(s.pages.length - 1, s.index + Math.sign(next)));
    s.result = s.pages[s.index].value;
    s.format = null;
    s.resultScroll = 0;
    return;
  }
  if (s.type === "menu") return handleMenu(s, key);
  if (s.type === "form" && s.ed.empty) {
    s.index = Math.max(0, Math.min(s.values.length, s.index + step));
    return;
  }
  if (s.type === "contrast") {
    if (step) {
      settings.contrast = Math.max(1, Math.min(16, settings.contrast + Math.sign(step)));
      save();
    } else back();
    return;
  }
  if (s.type === "report") {
    if (step) s.index = Math.max(0, Math.min(s.lines.length - 1, s.index + Math.sign(step) * 6));
    else if (key === "exe" || key === "ok") {
      if (s.index + 1 < s.lines.length) s.index++;
      else back();
    }
    return;
  }
  if (s.type === "grid" && s.ed.empty) {
    if (
      s.kind === "table" &&
      key === "down" &&
      s.row === s.rows.length - 1 &&
      s.rows.length < (tableType ? 45 : 30)
    )
      s.rows.push([]);
    return ["left", "right"].includes(key) ? moveGrid(s, 0, step) : moveGrid(s, step, 0);
  }
  s.replace = false;
  if (["left", "right"].includes(key)) {
    if (s.result != null) {
      if (s.overflow > 0) {
        const dest = (s.resultScroll || 0) + step * 36;
        if (dest >= 0 || (s.resultScroll || 0) > 0) {
          s.resultScroll = Math.max(0, Math.min(s.overflow, dest));
          return;
        }
      }
      s.result = null;
      s.queue = [];
      s.ed = new Editor(s.ed.tokens);
      if (key === "right") s.ed.pos = 0;
    } else s.ed.move(step);
  } else if (s.type === "calc" && (s.result !== null || !s.ed.vertical(Math.sign(step)))) recall(step);
}
function clearScreen() {
  if (current().type === "menu" || current().type === "contrast") {
    if (current().type === "contrast") stack.pop();
    closeMenus();
    return;
  }
  const s = current();
  if (s.type === "home") return openApp(app);
  if (s.readonly) {
    back();
    current().ed = new Editor();
    return;
  }
  if (s.type === "contrast" || s.type === "report") return back();
  if (s.kind === "array" && s.ed.empty) {
    s.persist();
    return back();
  }
  if (s.type === "solutions") return back();
  if (["poly", "linear", "ratio"].includes(s.kind) && s.ed.empty) {
    for (const row of s.rows) row.fill(0);
    s.row = 0;
    s.col = 0;
    return;
  }
  if (s.type === "grid" || s.type === "field" || s.type === "form") {
    s.ed = new Editor();
    s.replace = false;
    return;
  }
  if ([1, 2, 3, 4, 9].includes(app) && !s.statistics) return openApp(app);
  Object.assign(s, inputScreen(), {
    queue: [],
    undo: null,
    eng: null,
    manual: null,
    inputBase: null,
    overflow: 0,
  });
  historyIndex = history.length;
}
const menuKeys = ["settings", "variable", "catalog", "function", "tools", "format"];
function dispatch(key, secondary) {
  let s = current();
  if (key === "home") return home();
  if (s.type === "verdict") {
    if (["ok", "exe", "back", "ac"].includes(key)) s.exit();
    return;
  }
  if (s.eng != null) {
    if (key === "left" || key === "right")
      s.eng = Math.max(-99, Math.min(99, s.eng + (key === "left" ? 3 : -3)));
    else if (["ok", "exe", "ac", "back", "format"].includes(key)) {
      s.eng = null;
      s.format = "decimal";
    }
    return;
  }
  if (key === "ac") return clearScreen();
  if (key === "back") {
    if (s.statistics) return back();
    if (s.type === "calc") return clearScreen();
    if (s.kind === "array") s.persist();
    if (s.kind === "poly" || s.kind === "linear") verify = false;
    return back();
  }
  if (menuKeys.includes(key) && !secondary) {
    if (s.type === "menu" && !s.fixed) {
      const old = s.trigger;
      closeMenus();
      s = current();
      if (key === old) return;
    }
    const open = {
      settings: settingsMenu,
      variable: variables,
      function: functionMenu,
      catalog,
      tools: toolsMenu,
      format: formatMenu,
    };
    if (key === "settings" || s.ed || (["format", "variable"].includes(key) && s.type === "solutions")) {
      if (s.kind === "array" && key === "catalog") {
        s.persist();
        back();
        s = current();
      }
      if (s.kind === "answer" && key === "tools") return copyArray(s);
      if (key === "format" && typeof s.result === "string") return;
      open[key]();
      if (current().type === "menu") current().trigger = key;
      return;
    }
  }
  if (s.type === "form" && s.index === s.values.length && !direction[key] && !["ok", "exe"].includes(key))
    return;
  if (s.ed && (key === "pgup" || key === "pgdn") && s.type !== "grid") {
    s.result = null;
    if (s.ed.path.length) {
      const { index } = s.ed.path.pop();
      s.ed.pos = index + (key === "pgdn" ? 1 : 0);
    } else s.ed.pos = key === "pgup" ? 0 : s.ed.tokens.length;
    return;
  }
  if (s.ed && secondary && (key === "left" || key === "right")) {
    s.result = null;
    s.ed.path = [];
    s.ed.pos = key === "left" ? 0 : s.ed.tokens.length;
    return;
  }
  if (s.kind === "table" && !s.col && s.row > 0 && s.ed.empty && !secondary && ["+", "−"].includes(key)) {
    const last = s.rows[s.row - 1][0];
    if (last != null) {
      s.ed = new Editor([String(last + (key === "+" ? 1 : -1) * tableRange[2])]);
      return commitCell(s);
    }
  }
  if (direction[key] || !s.ed) return navigate(s, key);
  if (s.readonly && ["+", "−", "×", "÷", "pow", "square"].includes(key)) {
    back();
    const target = current();
    target.ed = new Editor([app === 7 ? "MatAns" : "VctAns"]);
    return input(secondary ? alternate[key] : (normal[key] ?? key));
  }
  if (key === "exe" || key === "ok") return execute(s, secondary);
  if (key === "del") {
    if (secondary) {
      s.result = null;
      s.replace = false;
      if (settings.io >= 2) s.ed.overwrite = !s.ed.overwrite;
      else s.ed.wrap = !s.ed.wrap;
      return;
    }
    s.undo = s.ed.snapshot();
    if (s.ed.empty && s.kind === "stat") {
      s.rows.splice(s.row, 1);
      if (!s.rows.length || s.rows.at(-1).length) s.rows.push([]);
      s.row = Math.min(s.row, s.rows.length - 1);
      return;
    }
    s.result = null;
    s.queue = [];
    s.replace = false;
    s.ed.erase();
    return;
  }
  if (secondary && Object.hasOwn(alternate, key)) return input(alternate[key]);
  if (key === "format") return formatMenu();
  if (key === "next") {
    s.ed.nextField();
    return;
  }
  input(normal[key] ?? key);
}
function safeAction(action) {
  try {
    action();
    render();
  } catch (e) {
    error = e instanceof RangeError ? "堆栈错误" : e.message;
    const s = current();
    if (s.ed) {
      const at = s.ed.list.findIndex(
        (t, i, list) => t === "/" && list[i + 1] === "0" && !/^[0-9.]$/.test(list[i + 2])
      );
      if (at >= 0) s.ed.pos = at + 1;
      s.replace = false;
    }
    render();
  }
}
function restartTimer() {
  clearTimeout(timer);
  if (power)
    timer = setTimeout(() => {
      power = false;
      shift = false;
      render();
    }, settings.timeout * 60000);
}
function press(key) {
  if (!power && key !== "on") return;
  const button = keys[key];
  if (button) {
    button.classList.add("pressed");
    setTimeout(() => button.classList.remove("pressed"), 115);
  }
  safeAction(() => {
    const secondary = shift;
    shift = false;
    if (key === "on") {
      power = true;
      for (const name of Object.keys(vars)) if (/^(Mat|Vct)/.test(name)) delete vars[name];
      funcs = { f: "", g: "" };
      savedFunctions = {};
      statRows = [];
      tableRange = [1, 5, 1];
      save();
      error = "";
      openApp(0);
      return;
    }
    if (secondary && key === "ac") {
      power = false;
      error = "";
      return;
    }
    if (error) {
      if (!["ok", "exe", "back", "ac", "left", "right", "home", "del"].includes(key)) return;
      error = "";
      if (key !== "home" && key !== "del") return;
    }
    if (key === "shift") {
      shift = !secondary;
      return;
    }
    dispatch(key, secondary);
  });
  restartTimer();
}
let repeatTimeout,
  heldKey = null,
  repeated = false;
function releaseKey() {
  clearTimeout(repeatTimeout);
  heldKey = null;
}
keypad.addEventListener("pointerdown", (event) => {
  const button = event.target.closest(".key");
  repeated = false;
  if (
    event.button !== 0 ||
    !button ||
    !["up", "down", "left", "right", "pgup", "pgdn", "del"].includes(button.dataset.key)
  )
    return;
  heldKey = button.dataset.key;
  const repeat = () => {
    if (!heldKey) return;
    repeated = true;
    press(heldKey);
    repeatTimeout = setTimeout(repeat, 95);
  };
  repeatTimeout = setTimeout(repeat, 380);
});
window.addEventListener("pointerup", releaseKey);
window.addEventListener("pointercancel", releaseKey);
window.addEventListener("blur", releaseKey);
keypad.addEventListener("click", (event) => {
  if (repeated && event.detail) {
    repeated = false;
    return;
  }
  const button = event.target.closest(".key");
  if (button) {
    if (event.detail) button.blur();
    press(button.dataset.key);
  }
});
lcd.addEventListener("click", (event) => {
  if (event.target.closest("[data-return]")) return press("ok");
  const item = event.target.closest("[data-index]");
  const cell = event.target.closest("[data-cell]");
  const s = current();
  if (item) {
    s.index = Number(item.dataset.index);
    if (s.type === "form" && s.index < s.values.length) {
      s.ed = new Editor();
      render();
      return;
    }
    press("ok");
  } else if (cell) {
    const [r, c] = cell.dataset.cell.split(",").map(Number);
    if (r < s.rows.length) {
      moveGrid(s, r - s.row, c - s.col);
      render();
    }
  } else if (s.type === "calc" && s.result !== null) press("format");
});
const keyboard = {
  Enter: "exe",
  Backspace: "del",
  Delete: "ac",
  Escape: "ac",
  Home: "home",
  End: "on",
  PageUp: "pgup",
  PageDown: "pgdn",
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  "*": "×",
  "/": "÷",
  "-": "−",
  "=": "exe",
  F1: "settings",
  F2: "variable",
  F3: "function",
  F4: "catalog",
  F5: "tools",
  F6: "format",
  F7: "shift",
  p: "pi",
  s: "sin",
  c: "cos",
  t: "tan",
  r: "sqrt",
  l: "ln(",
  a: "Ans",
  "^": "^",
};
let shiftTap = false;
window.addEventListener("keyup", (event) => {
  if (event.key === "Shift" && shiftTap) {
    press("shift");
    shiftTap = false;
  }
});
window.addEventListener("keydown", (event) => {
  shiftTap = event.key === "Shift";
  if (event.key === "Enter" && event.shiftKey) {
    event.preventDefault();
    shift = true;
    press("exe");
    return;
  }
  if ((event.ctrlKey || event.metaKey) && event.key === "z" && current().ed) {
    event.preventDefault();
    safeAction(() => undo(current()));
    return;
  }
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  if (event.key === "Enter" && event.target.matches("button:focus-visible")) return;
  let key = keyboard[event.key];
  if (event.key === "Tab" && current().ed?.path.length) key = "next";

  if (event.key === "=" && (verify || current().type === "field")) key = "=";
  if (app === 6 && /^[a-f]$/i.test(event.key)) key = event.key.toUpperCase();
  if (!key && /^[0-9A-Fexyzi.()+,!%<>]$/.test(event.key)) key = event.key;
  if (key) {
    event.preventDefault();
    press(key);
  }
});
window.addEventListener("paste", (event) => {
  if (!power || !current().ed) return;
  const text = event.clipboardData.getData("text/plain").trim();
  if (!text || text.length > 800) return;
  event.preventDefault();
  safeAction(() => {
    error = "";
    const s = current();
    const before = s.ed.snapshot();
    if (s.result != null) {
      s.ed = new Editor();
      s.queue = [];
      s.result = null;
    }
    for (const char of text) input(char);
    s.undo = before;
  });
  restartTimer();
});

openApp(0);
restartTimer();
render();
