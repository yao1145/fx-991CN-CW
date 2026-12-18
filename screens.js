"use strict";

function screenHTML(s) {
  switch (s.type) {
    case "home":
      return homeHTML(s);
    case "menu":
      return listHTML(s);
    case "verdict":
      return (
        line(mathText(s.pass ? "True" : "False"), 64) +
        '<button data-return class="item selected verdict">' +
        (s.pass && app === 3 ? "返回方程" : "返回") +
        "</button>"
      );
    case "contrast":
      return '<div class="shades"></div><div class="spread"><span>浅<br>[ ◀ ]</span><span>深<br>[ ▶ ]</span></div>';
    case "report":
      return reportHTML(s);
    case "form":
      return formHTML(s);
    case "solutions":
      return solutionHTML(s);
    case "grid":
      return gridHTML(s);
    case "field":
      return line(mathText(s.label) + editHTML(s.ed, true, settings.io >= 2), 151);
    case "calc":
      return calcHTML(s);
  }
}
function answerHTML(s) {
  if (s.manual && !s.format) {
    const { p, q, f } = s.manual;
    return (
      (f ? mathText("F=" + f + ",") : "") +
      mathText(p < 0 ? "-" : "") +
      (q === 1 ? mathText(Math.abs(p)) : fractionResult(Math.abs(p), q)) +
      (gcd(p, q) > 1 ? "⇩" : "")
    );
  }
  if (s.result?.pair && settings.io >= 2) {
    return s.result.pair
      .map(
        (n, i) =>
          '<div class="spread">' +
          mathText(s.result.labels[i].trim()) +
          "<span>" +
          decimal(n) +
          "</span></div>"
      )
      .join("");
  }
  if (
    settings.io === 0 &&
    (s.format === "standard" || (!s.format && settings.notation.startsWith("Norm")))
  ) {
    const surd = radicalExpression(s.source, s.result);
    if (surd) return surd;
  }
  return (
    outputHTML(s.result, s.format) + (s.eng != null ? '<small class="eng-arrows">▶<br>◀</small>' : "")
  );
}
function baseHTML(s) {
  const label = '<div class="baseLabel">[ ' + baseLabels[baseIndex] + " ]</div>";
  const expression = line(editHTML(s.ed, s.result === null), 36, "base-line");
  if (s.result === null)
    return label + expression + (s.ed.empty ? '<div class="guide">按[ 格式 ]键<br>切换进制。</div>' : "");
  const width = [0, 8, 32, 11][baseIndex];
  let text = baseText(s.result).padStart(width, "0");
  if (baseIndex === 2) text = text.match(/.{4}/g).join(" ");
  const lines = baseIndex === 2 ? [text.slice(0, 19), text.slice(20)] : [text];
  return (
    label +
    expression +
    lines
      .map((t) =>
        line(t.split(" ").map(mathText).join('<span style="width:.34em"></span>'), 34, "base-line result")
      )
      .join("")
  );
}
function calcHTML(s) {
  if (app === 6) return baseHTML(s);
  const editing = s.result === null;
  const linearMode = settings.io >= 2 || s.statistics;
  const input = editHTML(s.ed, editing, linearMode);
  let guide = "";
  if (s.ed.empty) {
    if (
      [7, 8].includes(app) &&
      !Object.keys(vars).some((name) => name.startsWith(app === 7 ? "Mat" : "Vct"))
    )
      guide = "按[ 工具 ]键<br>以定义" + appNames[app] + "。";
    if (s.statistics) guide = "统计<br>" + (statColumns === 1 ? "单变量" : "双变量") + "统计计算";
  }
  if (linearMode) {
    const height = settings.small ? 26 : 40;
    const multi = settings.small ? "linear small" : "linear";
    const count = settings.small ? 6 : 4;
    const available = count - (editing ? 1 : 2);
    const prior = history
      .slice(0, historyIndex)
      .slice(-Math.floor(available / 2))
      .map(
        (entry) =>
          line(editHTML(new Editor(entry.tokens), false, true), height, "expression") +
          line(outputHTML(entry.value, entry.format), height, "result")
      )
      .join("");
    return (
      '<div class="' +
      multi +
      '">' +
      prior +
      line(input, height, "expression") +
      (editing ? "" : s.result.pair ? answerHTML(s) : line(answerHTML(s), height, "result")) +
      '</div><div class="guide">' +
      guide +
      "</div>"
    );
  }
  const result = editing ? "" : answerHTML(s);
  const limit = result.includes('class="fraction"') ? 74 : 108;
  return (
    '<div class="mathbody">' +
    line(input, editing ? 156 : limit, "expression") +
    (editing ? "" : line(result, 80, "result")) +
    '</div><div class="guide">' +
    guide +
    "</div>"
  );
}
function reportHTML(s) {
  const start = Math.floor(s.index / 6) * 6;
  const rows = s.lines.slice(start, start + 6).map((text) => {
    const parts = String(text).split(" = ");
    if (parts.length === 1) return "<div>" + escapeText(text) + "</div>";
    return "<div><span>" + escapeText(parts[0]) + "</span>=" + escapeText(parts[1]) + "</div>";
  });
  return '<div class="report">' + rows.join("") + scrollMark(s.lines.length, start, 6) + "</div>";
}
function formHTML(s) {
  const solver = s.title === "输入";
  const items = s.labels.map((label, i) => [label, null, ": " + plain(s.values[i])]);
  if (solver) {
    items.splice(items.length - 1, 0, ["初始值"]);
    items[items.length - 1][2] = "= " + plain(s.values.at(-1));
  }
  items.push(["◉执行"]);
  const selected = s.index + Number(solver && s.index >= s.values.length - 1);
  if (!s.ed.empty)
    return '<div class="item">' + escapeText(s.labels[s.index]) + "</div>" + line(editHTML(s.ed), 112);
  const top = Math.max(0, selected - 2);
  return (
    '<div class="item">' +
    s.title +
    '</div><div class="formList">' +
    items
      .slice(top, top + 3)
      .map(([name, _, val], i) => {
        const idx = top + i;
        const mapped = idx - Number(solver && idx >= s.values.length);
        return (
          '<button class="item ' +
          (selected === idx ? "selected" : "") +
          '" data-index="' +
          mapped +
          '"><span>' +
          name +
          "</span><b>" +
          escapeText(val || "") +
          "</b></button>"
        );
      })
      .join("") +
    scrollMark(items.length, top, 3) +
    "</div>"
  );
}
function solutionHTML(s) {
  const p = s.pages[s.index];
  const title = p.title ? line(mathText(p.title), 37, "equation") : "";
  if (p.expression) {
    return (
      line(editHTML(p.expression, false, settings.io >= 2), 70) +
      '<div class="spread"><span>' +
      mathText(p.label) +
      "</span><span>" +
      decimal(p.value) +
      "</span></div>" +
      '<div class="spread"><span>L−R=</span><span>' +
      decimal(p.residual) +
      "</span></div>"
    );
  }
  const custom = p.coef && !s.format && !settings.polar ? quadraticAnswer(p.coef, p.value) : null;
  const answer = typeof p.value === "string" ? mathText(p.value) : custom || answerHTML(s);
  return (
    '<div class="mathbody">' +
    title +
    line(mathText(p.label), 36, "equation") +
    line(answer, 77, "result") +
    "</div>"
  );
}
function gridCell(s, row, col, width, label) {
  const active = s.row === row && s.col === col;
  return (
    '<button class="cell ' +
    (active ? "selected" : "") +
    '" style="width:' +
    width +
    'px" data-cell="' +
    row +
    "," +
    col +
    '">' +
    escapeText(label) +
    "</button>"
  );
}
function shortNumber(v, digits = 6) {
  if (v == null) return "";
  if (typeof v !== "number") return String(v);
  const text = String(Number(v.toPrecision(digits)));
  return (text.length > digits + 2 ? v.toExponential(2) : text).replace("-", "−");
}
function dataGrid(s) {
  const start = windowStart(s, s.row, 4);
  const width = s.kind === "table" ? 115 : 110;
  let html = '<div class="data-columns"><div class="indices"><div></div>';
  for (let r = start; r < start + 4; r++) html += "<div>" + (r + 1) + "</div>";
  html += "</div>";
  s.heads.forEach((name, c) => {
    html += '<div class="data-col"><div>' + escapeText(name) + "</div>";
    for (let r = start; r < start + 4; r++) {
      const row = s.rows[r] || [];
      const val = row[c] ?? (s.kind === "stat" && row.length ? (name === "Freq" ? 1 : 0) : null);
      html += gridCell(s, r, c, width, shortNumber(val));
    }
    html += "</div>";
  });
  return html + "</div>";
}
function arrayGrid(s) {
  const start = windowStart(s, s.row, 3);
  const left = Math.max(0, s.col - 3);
  let html =
    '<div class="matrixTitle">' +
    escapeText(s.caption || (app === 7 ? "MatAns" : "VctAns")) +
    '=</div><div class="matrix-body">';
  for (let r = start; r < Math.min(start + 3, s.rows.length); r++) {
    html += "<div>";
    for (let c = left; c < s.heads.length; c++) html += gridCell(s, r, c, 116, shortNumber(s.rows[r][c]));
    html += "</div>";
  }
  return html + "</div>";
}
function ratioGrid(s) {
  const cell = (i) => gridCell(s, 0, i, 92, shortNumber(s.rows[0][i]));
  const pair = s.heads[2] === "D" ? "X:" + cell(2) : cell(2) + ":X";
  return '<div class="ratio">' + cell(0) + ":" + cell(1) + " = " + pair + "</div>";
}
function coefficientGrid(s) {
  const poly = s.kind === "poly";
  const start = windowStart(s, s.row, 3);
  const left = Math.max(0, s.col - 2);
  let html = poly ? '<div class="matrixTitle">' + escapeText(s.title) + "</div>" : "";
  html += '<div class="coefficients ' + (poly ? "" : "system") + '">';
  for (let r = start; r < Math.min(s.rows.length, start + 3); r++) {
    const row = s.rows[r];
    html += "<div>";
    for (let c = left; c < Math.min(s.heads.length, left + 3); c++) {
      const last = c === s.heads.length - 1;
      const val = row[c];
      const prefix = c === 0 ? "" : !poly && last ? "=" : val < 0 ? "−" : "+";
      html +=
        "<span>" +
        prefix +
        "</span>" +
        gridCell(s, r, c, 121, shortNumber(prefix === "−" ? -val : val)) +
        (last ? s.ending || "" : s.heads[c]);
    }
    html += "</div>";
  }
  return html + "</div>";
}
function gridHTML(s) {
  s.top ??= 0;
  const gridView = {
    table: dataGrid,
    stat: dataGrid,
    array: arrayGrid,
    answer: arrayGrid,
    linear: coefficientGrid,
    poly: coefficientGrid,
    ratio: ratioGrid,
  };
  const grid = gridView[s.kind](s);
  const value = s.rows[s.row]?.[s.col];
  const missing =
    s.kind === "table" && value == null
      ? tableFunctions()
          .filter((n) => !funcs[n])
          .map((n) => n + "(x)")
          .join(",")
      : "";
  const text = !s.ed.empty
    ? editHTML(s.ed, true, true)
    : missing
      ? missing + ":无"
      : value == null
        ? ""
        : mathText(plain(value));
  return (
    '<div class="grid-body">' +
    grid +
    "</div>" +
    line(text, 34, "inputRow" + (s.ed.empty && !missing ? " result" : ""))
  );
}
const translations = {
  计算: "Calculate",
  统计: "Statistics",
  函数表格: "Table",
  方程: "Equation",
  不等式: "Inequality",
  复数: "Complex",
  基数: "Base-N",
  矩阵: "Matrix",
  向量: "Vector",
  比例: "Ratio",
  计算设置: "Calc Settings",
  系统设置: "System Settings",
  复位: "Reset",
  "输入/输出": "Input/Output",
  角度单位: "Angle Unit",
  显示格式: "Number Format",
  工程符号: "Engineer Symbol",
  分数结果: "Fraction Result",
  复数结果: "Complex Result",
  小数点显示: "Decimal Mark",
  数字分隔符: "Digit Separator",
  "数学输入/数学输出": "MathI/MathO",
  "数学输入/小数输出": "MathI/DecimalO",
  "线性输入/线性输出": "LineI/LineO",
  "线性输入/小数输出": "LineI/DecimalO",
  "度(D)": "Degree",
  "弧度(R)": "Radian",
  "百分度(G)": "Gradian",
  "位数(Fix)": "Fix",
  "科学(Sci)": "Sci",
  "常规(Norm)": "Norm",
  开: "On",
  关: "Off",
  带分数: "Mixed Fraction",
  假分数: "Improper Fraction",
  句点: "Dot",
  逗号: "Comma",
  语言: "Language",
  对比度: "Contrast",
  "多行 字体": "Multiline Font",
  普通字体: "Normal Font",
  小字体: "Small Font",
  "设置 & 数据": "Settings & Data",
  变量存储器: "Variable Memory",
  全部初始化: "Initialize All",
  是: "Yes",
  否: "No",
  标准: "Standard",
  小数: "Decimal",
  质因数分解: "Prime Factor",
  工程记数法: "Engineering",
  六十进制: "Sexagesimal",
  "代数形式(a+bi)": "Rectangular",
  "极坐标形式(r∠θ)": "Polar",
  撤消: "Undo",
  化简: "Simplify",
  手动: "Manual",
  自动: "Auto",
  运算验证开启: "Verify ON",
  运算验证关闭: "Verify OFF",
  函数与分析: "Func Analysis",
  概率: "Probability",
  数值计算: "Numeric Calc",
  "角度/坐标/六十进制": "Angle/Coord/Sexa",
  "双曲/反双曲/三角/反三角": "Hyperbolic/Trig",
  科学常数: "Sci Constants",
  单位换算: "Unit Conversions",
  "多语句/赋值": "Multi-Statement",
  运算验证: "Verify",
  其他: "Other",
  "导数(d/dx)": "Derivative",
  "积分(∫)": "Integration",
  "求和(Σ)": "Summation",
  求余数: "Remainder",
  "对数(log)": "Logarithm",
  "自然对数(ln)": "Natural Log",
  "对数(logab)": "Log Base",
  "阶乘(!)": "Factorial",
  "排列(nPr)": "Permutation",
  "组合(nCr)": "Combination",
  随机数: "Random Number",
  随机整数: "Random Integer",
  绝对值: "Absolute Value",
  舍入: "Round Off",
  取整: "Integer Part",
  向下取整: "Round Down",
  最大公约数: "GCD",
  最小公倍数: "LCM",
  度: "Degree",
  弧度: "Radian",
  百分度: "Gradian",
  直角坐标转极坐标: "To Polar",
  极坐标转直角坐标: "To Rectangular",
  度分秒: "DMS",
  通用常数: "Universal",
  电磁常数: "Electromagnetic",
  原子与核常数: "Atomic & Nuclear",
  物理与化学常数: "Physico-Chemical",
  采用值: "Adopted Values",
  长度: "Length",
  面积: "Area",
  体积: "Volume",
  质量: "Mass",
  速度: "Speed",
  压强: "Pressure",
  能量: "Energy",
  温度: "Temperature",
  功率: "Power",
  赋值: "Store",
  调用: "Recall",
  编辑: "Edit",
  新建: "New",
  删除: "Delete",
  "定义f(x)": "Define f(x)",
  "定义g(x)": "Define g(x)",
  表格范围: "Table Range",
  表格类型: "Table Type",
  "定义f(x),g(x)": "Define f(x),g(x)",
  起始值: "Start",
  终止值: "End",
  步长: "Step",
  执行: "Execute",
  输入: "Input",
  初始值: "Initial Value",
  单变量: "1-Variable",
  双变量: "2-Variable",
  单变量结果: "1-Var Results",
  双变量结果: "2-Var Results",
  回归计算结果: "Reg Results",
  统计计算: "Statistics Calc",
  排序: "Sort",
  频数: "Frequency",
  全部删除: "Delete All",
  插入行: "Insert Row",
  删除行: "Delete Row",
  线性方程组: "Simul Equation",
  多项式方程: "Polynomial",
  求解方程: "Solver",
  "2个未知数": "2 Unknowns",
  "3个未知数": "3 Unknowns",
  "4个未知数": "4 Unknowns",
  二进制: "Binary",
  十进制: "Decimal",
  八进制: "Octal",
  十六进制: "Hexadecimal",
  位运算: "Bitwise",
  进制前缀: "Base Prefix",
  十六进制数码: "Hex Digits",
  辐角: "Argument",
  共轭复数: "Conjugate",
  实部提取: "Real Part",
  虚部提取: "Imaginary Part",
  "矩阵行列数？": "Matrix Size?",
  "向量维数？": "Vector Size?",
  行数: "Rows",
  列数: "Columns",
  维数: "Dimensions",
  确认: "Confirm",
  矩阵计算: "Matrix Calc",
  向量计算: "Vector Calc",
  数学错误: "Math ERROR",
  语法错误: "Syntax ERROR",
  返回: "Back",
  维数错误: "Dimension ERROR",
  范围错误: "Range ERROR",
  无解: "No Solution",
  所有实数: "All Real Numbers",
  无实根: "No Real Roots",
  复数根: "Complex Roots",
  最大值: "Maximum",
  最小值: "Minimum",
  输入解: "Enter Solution",
  返回方程: "Return to Equation",
  回归: "Regression",
  求和: "Summation",
  变量: "Variable",
};
function emphasizeFunctions() {
  if (settings.english) return;
  const nodes = lcd.querySelectorAll(".list:not(.two) .item span");
  for (const node of nodes) {
    const name = node.textContent;
    if (!/[\u4e00-\u9fff]/.test(name) || !name.includes("(")) continue;
    const label = escapeText(name);
    node.innerHTML = label.replace(/\([^()]+\)/g, (part) => '<b class="menu-formula">' + part + "</b>");
  }
}
function localizeScreen() {
  emphasizeFunctions();
  if (!settings.english) return;
  const walker = document.createTreeWalker(lcd, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const value = node.data.replace(/^[○◉]/, "");
    if (value !== "中文" && Object.hasOwn(translations, value))
      node.data = node.data.replace(value, translations[value]);
  }
}
