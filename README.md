# dsh-scifig（SciFig / 科绘）

简体中文 | [English](README_EN.md)

`@louisultra/dsh-scifig` 是面向 DeepSeek Harness（DSH）与 EduWork 的科研出版级绘图插件，回应 ECNU/EduWork #126 与 #127 中的可复现科研制图、期刊版式规范与多面板排版需求。许可证为纯 MIT。

## 能力范围

插件注册 6 个确定性模型工具、2 个原创技能与 1 个左栏四页签面板：

- `scifig_env_check`：并发探测本机 Python 3、matplotlib、numpy、scipy、PyMuPDF、`rsvg-convert` 与 Inkscape，只探测不捆绑，缺失时给出安装命令。
- `scifig_dataset_profile`：纯 TypeScript 解析工作区内 CSV、TSV 与表格型 JSON，返回行列数、缺失计数、数值统计量（min/max/mean/median/sd/四分位数）、分类频数与候选分组/X/Y 列。
- `scifig_palettes`：提供 Nature、Science、IEEE、Cell、PNAS、ACS 栏宽与字号线宽规范，Okabe-Ito、Paul Tol、Wong、Viridis 与蓝橙发散色盲友好调色板，以及可直接使用的 matplotlib `rcParams` 代码片段。
- `scifig_audit_svg`：纯 TypeScript 审计工作区 SVG 的五类排版缺陷（文字重叠、超出 `viewBox`、字号小于 6pt、缺少描述性轴标/标题、线宽小于 0.4pt），输出评分与坐标框。
- `scifig_compose_panels`：将 2 至 6 张工作区 SVG 按 `1x2`、`2x2`、`1x3` 等网格对齐拼图，自动隔离内部 `clipPath`/渐变 ID 并添加期刊风格面板标号，经 `ctx.fs` 原子写入。
- `scifig_render`：在工作区内以 `PYTHONDONTWRITEBYTECODE=1` 与 `MPLBACKEND=Agg` 执行可复现 Python 绘图脚本，并自动对生成的 `.svg` 输出运行质检。

随包技能 `publication-figure` 与 `statistical-comparison` 提供从数据剖析到多面板组图的标准流程与小样本如实绘图约定。浏览器端通过 `sidebar.panellist` 与 `main` 挂载「SciFig 科研绘图」面板，含环境、数据、图件质检与技能四个页签。

## 安装与开发

要求 Node.js `>=24.22.1`，开发与运行探针锁定 DSH `0.2.2-rc.3` 与 `@deepseek-ai/cordis` `4.1.0`，peer 范围兼容 `0.2.1-rc.5` 与 `0.2.2-rc.*`。

```sh
npm ci
npm run check
npm pack --dry-run --json
```

外部绘图依赖（Python 3、matplotlib、numpy、scipy、PyMuPDF、`rsvg-convert`、Inkscape）由用户按需安装，插件不随包分发二进制。详细验证范围与未覆盖项见 [DEVELOPMENT.md](DEVELOPMENT.md)。
