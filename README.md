# 中文精读 · Chinese Intensive Reader (PWA)

离线中文精读网页应用，面向外国人学中文。手机浏览器打开后可「添加到主屏幕」当作 App 使用，支持离线。

## 功能
- **分词 + 拼音**：基于词典最长匹配 + pinyin-pro，逐词标注拼音（ruby 显示）。
- **HSK 3.0 等级高亮**：词表覆盖 HSK 3.0 new 1–5 级（4240 词），按等级着色，可设高亮上限。
- **英 / 法释义**：顶部 EN/FR 一键切换（法语覆盖 99%）。
- **点读 TTS**：浏览器内置语音合成朗读整句或单词（零成本、可离线）。
- **生词本 + Anki 导出**：点击单词加入生词本，导出 CSV（直接导入 Anki）或 JSON。
- **语法提示**：常见虚词/结构（了、的、把、被、着、过…）附带简短英/法说明。
- **离线 PWA**：Service Worker 缓存全部资源，无网络也可用。

## 使用
1. 直接用浏览器打开 `index.html`（或部署到任意静态托管）。
2. 粘贴中文文本 → 点「分析」。点击任意词查看释义/发音，🔊 朗读，＋ 加入生词本。
3. 手机：浏览器打开后「添加到主屏幕」即类原生 App。

## 部署（任选其一，均免费）
- **GitHub Pages**：把本目录推到仓库，Settings → Pages 选分支根目录。参考示例 https://bravoswiss.github.io/Datong-Guide/ 的部署方式。
- **Netlify / Vercel / Cloudflare Pages**：拖拽本目录即可。
- **本地**：`python3 -m http.server 8123` 后访问 `http://localhost:8123`。

## 重新生成词表（词表更新时）
```bash
# 1) 在 Skill 端更新 data/hsk_annotated.json（见 fetch_hsk.py --online）
# 2) 在本目录运行：
python3 build_vocab_js.py   # 重新生成 js/vocab.js
```
`make_icon.py` 可重新生成应用图标。

## 数据来源与许可
- 词表 + 拼音 + 英文：**drkameleon/complete-hsk-vocabulary**（MIT）
- 法语：**CFDICT**（CC-BY-SA 3.0，chine.in）
- 拼音引擎：**pinyin-pro**（MIT）
- HSK 等级体系依据《国际中文教育中文水平等级标准》(HSK 3.0)。
