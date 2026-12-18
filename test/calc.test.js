"use strict";
// 运行：node --test
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const context = vm.createContext({ structuredClone });
const files = ["math.js", "analysis.js", "editor.js"];
const source = files.map((name) => fs.readFileSync(path.join(__dirname, "..", name), "utf8"));
// editor.js 后半部分要用到画布，这里只取 Editor 和 linear。
source[2] = source[2].split("// Each row encodes seven LCD dots.")[0];
const exported = "({ parse, evaluate, Editor, rootsOf, inequality, solveNumeric, solveLinear, eliminate, regress })";
const calc = vm.runInContext(source.join("\n").replaceAll('"use strict";', "") + exported, context);

function run(text, extra = {}) {
  const env = { angle: "D", vars: { E: 0, x: 0 }, funcs: {}, base: 0, ...extra };
  return calc.evaluate(calc.parse(text, env.base), env);
}
const type = (...tokens) => new calc.Editor(tokens).text;
function near(actual, expected, tolerance = 1e-10) {
  assert.ok(Math.abs(actual - expected) <= tolerance * Math.abs(expected), `${actual} ≠ ${expected}`);
}
const plain = (v) => JSON.parse(JSON.stringify(v));

test("𝑒、E 与数字相邻时不当作科学记数法", () => {
  near(run(type("2", "e", "+", "3")), 2 * Math.E + 3);
  assert.equal(run(type("2", "E", "+", "3")), 3);
  near(run(type("e", "x", "pi"), { vars: { x: 2 } }), Math.E * 2 * Math.PI);
  assert.equal(run("1.5e3"), 1500);
  assert.equal(run(type("1", "E"), { base: 16 }), 30);
});

test("内积优先于乘号", () => {
  const vars = { VctA: [1, 2, 3], VctB: [4, 5, 7], VctC: [2, 1, 1] };
  assert.deepEqual(plain(run("VctA*VctB·VctC", { vars })), [20, 40, 60]);
  assert.deepEqual(plain(run("-VctA", { vars })), [-1, -2, -3]);
});

test("减法残差与取整", () => {
  assert.equal(run("1-0.9-0.1"), 0);
  assert.equal(run("9007199254740991-9007199254740990"), 1);
  assert.equal(run("Int(log(3,243))"), 5);
  assert.equal(run("Intg((0.1+0.7)*10)"), 8);
  assert.equal(run("Int(2.99999999999999)"), 2);
  assert.equal(run("1.6*10^(-19)=1.7*10^(-19)"), false);
});

test("直角整数倍的三角函数", () => {
  for (let k = -40; k <= 40; k++) {
    const quarter = ((k % 4) + 4) % 4;
    for (const [angle, unit] of [["D", 90], ["G", 100], ["R", Math.PI / 2]]) {
      const at = (name) => run(`${name}(x)`, { angle, vars: { x: k * unit } });
      assert.equal(at("sin") + 0, [0, 1, 0, -1][quarter]);
      assert.equal(at("cos") + 0, [1, 0, -1, 0][quarter]);
      if (quarter % 2) assert.throws(() => at("tan"), /数学错误/);
      else assert.equal(at("tan") + 0, 0);
    }
  }
  assert.throws(() => run("sin(9*10^(9))"), /数学错误/); // 说明书第 135 页的输入范围
  assert.equal(run("Rec(2,90)").pair[0], 0);
});

test("导数", () => {
  near(run("diff(1/x,0.0001)"), -1e8);
  near(run("diff(ln(x),0.0005)"), 2000);
  near(run("diff(x^(3),2)"), 12);
  assert.throws(() => run("diff(ln(x),-1)"), /数学错误/);
});

test("积分", () => {
  near(run("int(x^(10),0,100)"), 1e22 / 11);
  near(run("int(e^(x),0,100)"), Math.exp(100) - 1);
  near(run("int(1/sqrt(x),0,1)"), 2);
  near(run("int(x*10^(-20),0,1)"), 5e-21);
  near(run("int(x^(2),3,0)"), -9);
  assert.equal(run("int(x,2,2)"), 0);
  assert.throws(() => run("int(1/x,0,1)"), /数学错误|无法收敛/);
});

test("方程与线性方程组", () => {
  assert.deepEqual(plain(calc.rootsOf([1, 1, -2, 0])), [-2, 0, 1]);
  assert.deepEqual(plain(calc.rootsOf([1, 0, 2, 0, 1])), [{ re: 0, im: 1 }, { re: 0, im: -1 }]);
  near(calc.solveNumeric((x) => x * x - 12345678, 0), Math.sqrt(12345678));
  assert.deepEqual(plain(calc.solveLinear([[1e-15, 0, 1e-15], [0, 1e-15, 2e-15]])), [1, 2]);
  assert.throws(() => calc.solveLinear([[0.1, 0.2, 1], [0.3, 0.6, 3]]), /无穷多解/);
  assert.throws(() => calc.solveLinear([[0.1, 0.2, 1], [0.3, 0.6, 4]]), /无解/);
});

test("不等式的多段解", () => {
  const solve = (...args) => plain(calc.inequality(...args, String));
  assert.deepEqual(solve([1, 2, -3], ">="), ["x≤-3", "1≤x"]); // 说明书第 108 页
  assert.deepEqual(solve([1, -5, 7, -3], ">="), ["x=1", "3≤x"]);
});

test("年份数据的二次回归", () => {
  const x = [2018, 2019, 2020, 2021, 2022, 2023];
  const { a, b, c } = calc.regress(x, x.map((v) => 2 * (v - 2020) ** 2 + 3 * (v - 2020) + 1), 1);
  near(a, 2);
  near(b, -8077);
  near(c, 8154741);
});
