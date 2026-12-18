# fx-991CN CW 中文版网页模拟器

用原生 HTML、CSS 和 JavaScript 实现的科学计算器，支持鼠标、触屏和键盘操作。项目依据实机照片和[卡西欧中文说明书](https://www.casio.com/content/dam/casio/global/support/manuals/calculators/pdf/004-zh-cn/f/fx-991CNCW_999CNCW_CN.pdf)制作，属于非官方模拟器。

## 运行

[下载源码](https://github.com/yao1145/fx-991CN-CW/archive/refs/heads/main.zip)，解压后用浏览器打开 `index.html` 即可离线使用。

首次打开采用参考实机的弧度设置（R）和 10 位有效数字科学记数法（SCI 10）。要用角度计算三角函数，按「设置 → 计算设置 → 角度单位 → 度(D)」，再按 AC 返回。

<img src="docs/calculator.png" width="320" alt="计算器显示二分之一加根号三的科学记数法结果">

## 操作

- 按「主屏幕」选择计算、统计、函数表格、方程、不等式、复数、基数、矩阵、向量或比例。
- 按 SHIFT 后再按对应按键，调用键帽左上方的蓝色功能。
- 用方向键在分子、分母、根式和指数之间移动。按 EXE 计算，按「格式」切换结果显示方式。
- 电脑键盘可用 Enter 执行、Backspace 删除、Esc 清除、Home 返回主屏幕。

部分深层菜单、根式化简和数值结果可能与实机有差异。

## 提交 Pull Request

每个 PR 都需要提供**修改部分、原机图片和修改后效果图**。请用相同的计算模式、设置和按键顺序复现两张图中的状态。涉及多个页面或操作时，请逐项配对，便于维护者核对。

创建 PR 时请填写[中文 PR 模板](.github/pull_request_template.md)，可直接将图片拖入对应位置。
