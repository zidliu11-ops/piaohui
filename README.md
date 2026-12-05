<div align="center">

# 🧾 票汇 Pro（Piaohui Pro v1.3）

**100% 浏览器纯本地运行的中国电子发票（PDF / OFD / XML）批量解析、自动查重、财务三表 Excel 导出与 A4 双拼/四拼打印工作台**

[![Deploy Status](https://github.com/zidliu11-ops/piaohui/actions/workflows/deploy.yml/badge.svg)](https://github.com/zidliu11-ops/piaohui/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Listed in 1c7](https://img.shields.io/badge/入选-中国独立开发者项目列表(62k★)-brightgreen)](https://github.com/1c7/chinese-independent-developer)

### 👉 [点击立即免费在线使用（免登录 · 自带 8 张测试样例）↗](https://zidliu11-ops.github.io/piaohui/)

</div>

---

## ✨ 为什么财务、行政和打工人都在用票汇 Pro？

年底报销动辄几十张电子发票，手工录入 Excel、核对是否重复报销、再用 Word 排版裁剪贴票极其耗时，而把公司税号和金额传到陌生云端网站又有隐私风险。

**票汇 Pro 全部代码 MIT 开源，且通过 GitHub Actions 自动化运行 8/8 单元测试直接从明文 `src/` 构建发布，100% 可审计、纯浏览器内存计算、断网也能运行：**

- **三格式全兼容**：原生支持国家税务总局数电票 **PDF / OFD / XML**、增值税电子普票/专票、铁路电子客票、滴滴出行电子发票批量拖入解析。
- **毫秒级自动查重防打回**：自动比对 20 位/8 位发票号码与金额指纹，重复发票实时标红拦截，导出报销单与打印件时默认自动剔除。
- **一键导出财务三表 Excel**：自动生成包含「明细台账 + 费用分类汇总 + 查重核查表」的标准 `.xlsx` 工作簿，支持自定义报销抬头、报销人与部门。
- **一键生成 A4 双拼 / 四拼打印 PDF**：自带居中裁剪虚线（`✂ 沿虚线裁剪`），直接打印贴票省一半纸张。

---

## 📸 实测界面预览

| 智能解析、自动查重与费用分类台账 | A4 双拼 / 四拼带虚线裁剪打印预览 |
| :---: | :---: |
| ![工作台实测](https://raw.githubusercontent.com/zidliu11-ops/piaohui/main/shot-workbench.png) | ![A4 双拼预览](https://raw.githubusercontent.com/zidliu11-ops/piaohui/main/shot-a4-preview.png) |

---

## 🔒 纯本地零上传验证与本地运行

```bash
git clone https://github.com/zidliu11-ops/piaohui.git
cd piaohui
npm install
npm test        # 运行全部 8 项 PDF / OFD / XML 解析与激活校验单元测试
npm run dev     # 本地启动开发服务器（可断开网络测试）
```

核心源码完全明文公开：
- [`src/parser.js`](src/parser.js) — PDF.js + 本地中文 CMap 发票字段提取、自动分类与查重引擎
- [`src/ofdXmlParser.js`](src/ofdXmlParser.js) — 数电票 OFD（ZIP+XML）与税局标准 XML 纯本地解析器
- [`src/exporter.js`](src/exporter.js) — 财务三表 Excel（SheetJS）与 A4 双拼/四拼 PDF（pdf-lib）生成器
- [`tests/parser.test.mjs`](tests/parser.test.mjs) — 8 项自动化回归单元测试

---

## ☕ 支持开源维护 / 解锁 ¥9.9 双工具永久 Pro

免费版支持 8 张测试样例全功能体验 + 单次处理 5 张真实发票，零广告零弹窗。

如果票汇 Pro 帮您省下了宝贵的加班贴票时间，欢迎微信扫码随心请作者喝杯咖啡（**¥1 / ¥5**）：
- **赞赏满 ¥9.9**：将截图发至 `zid.liu11@gmail.com`，极速回复**永久离线 Pro 激活码**（无限张数批量解析，且与同工坊 [**红薯卡 CardCraft**](https://zidliu11-ops.github.io/cardcraft/) 激活码通用，一次买断无年费！）。

<p align="left">
  <img src="https://raw.githubusercontent.com/zidliu11-ops/piaohui/main/wechat-tip-qr.jpg" width="210" alt="微信赞赏码" />
</p>

> 💼 **企业定制与代处理服务**：承接企业财务报销自动化、Python/Excel/PDF 批处理、n8n/RAG AI 工作流与 Three.js 3D 定制开发，欢迎发需求至 `zid.liu11@gmail.com`（[更多开源作品集 ↗](https://zidliu11-ops.github.io/)）。
