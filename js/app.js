/* 中文精读 PWA — 主逻辑 (纯前端, 离线可用) */
(function () {
  "use strict";
  const HSK = window.HSK || { maxLevel: 5, dict: {} };
  const pp = window.pinyinPro;
  const MAXLEN = Object.keys(HSK.dict).reduce((m, w) => Math.max(m, w.length), 1);

  // ---- 语法提示 (常见虚词/结构) ----
  const GRAMMAR = {
    "了": { en: "Aspect particle: marks a completed action or a change of state.", fr: "Particule d'aspect : marque une action accomplie ou un changement." },
    "的": { en: "Structural particle linking modifier and noun (like 's / of').", fr: "Particule structurelle liant modificateur et nom (équiv. 'de')." },
    "是": { en: "Copula / verb 'to be'.", fr: "Verbe 'être' / copule." },
    "有": { en: "Verb 'to have'.", fr: "Verbe 'avoir'." },
    "吗": { en: "Question particle: turns a statement into a yes/no question.", fr: "Particule d'interrogation (oui/non)." },
    "呢": { en: "Question particle: '...then? / how about...?'.", fr: "Particule : 'et... ? / comment ça ?'." },
    "吧": { en: "Particle: suggestion or tentative ('let's...', 'probably').", fr: "Particule : suggestion ou supposition." },
    "把": { en: "把-construction: places the object before the verb (disposal).", fr: "Construction 把 : place le complément avant le verbe." },
    "被": { en: "Passive marker: 'by' (agent of a passive sentence).", fr: "Marqueur passif : 'par'." },
    "着": { en: "Aspect particle: ongoing state / continuation.", fr: "Particule : état en cours / continuité." },
    "过": { en: "Aspect particle: experienced action ('have ever done').", fr: "Particule : expérience ('déjà fait')." },
    "和": { en: "Conjunction 'and'.", fr: "Conjonction 'et'." },
    "但是": { en: "Conjunction 'but'.", fr: "Conjonction 'mais'." },
    "因为": { en: "Conjunction 'because'.", fr: "Conjonction 'parce que'." },
    "所以": { en: "Conjunction 'so'.", fr: "Conjonction 'donc'." },
    "很": { en: "Adverb 'very' (often needed to predicate adjectives).", fr: "Adverbe 'très' (souvent requis avec un adjectif)." },
    "也": { en: "Adverb 'also'.", fr: "Adverbe 'aussi'." },
    "都": { en: "Adverb 'all'.", fr: "Adverbe 'tous'." },
    "会": { en: "Modal verb 'can / will'.", fr: "Verbe modal 'pouvoir / savoir'." },
    "要": { en: "Modal verb 'want to / will'.", fr: "Verbe modal 'vouloir / aller'." },
    "能": { en: "Modal verb 'can / be able to'.", fr: "Verbe modal 'pouvoir'." },
    "给": { en: "Verb/preposition 'give / for'.", fr: "Verbe/préposition 'donner / pour'." },
    "在": { en: "Preposition 'at / in' (location).", fr: "Préposition 'à / dans' (lieu)." },
    "比": { en: "Used in comparisons ('A 比 B + adj').", fr: "Sert aux comparaisons ('A 比 B + adj')." },
  };

  const SAMPLE = "我的老师很友好，我们一起去图书馆学习中文。他说中文很有意思，我也想学会。昨天天气很好，我们去了公园，看到了很多美丽的花。";

  // ---- 状态 ----
  let lang = "en";
  let showPinyin = true;
  let levelFilter = 5;
  let lastTokens = []; // 用于重渲染拼音开关

  // ---- DOM ----
  const $ = (s) => document.querySelector(s);
  const reader = $("#reader");
  const toast = $("#toast");

  function isCJK(ch) { return /[一-鿿]/.test(ch); }

  // 中文串：最长匹配 HSK 词典
  function segmentRun(str) {
    const out = [];
    let i = 0;
    while (i < str.length) {
      let matched = null;
      for (let L = Math.min(MAXLEN, str.length - i); L >= 1; L--) {
        const w = str.substr(i, L);
        if (HSK.dict[w]) { matched = w; break; }
      }
      if (matched) {
        out.push({ zh: true, text: matched, entry: HSK.dict[matched] });
        i += matched.length;
      } else {
        const c = str[i];
        out.push({ zh: true, text: c, entry: null, fallback: true });
        i += 1;
      }
    }
    return out;
  }

  // 整句分词：中文连续段 vs 其它(标点/空格/拉丁/数字)
  function tokenize(text) {
    const tokens = [];
    let buf = "", bufZh = null;
    const flush = () => {
      if (!buf) return;
      if (bufZh) segmentRun(buf).forEach((t) => tokens.push(t));
      else tokens.push({ zh: false, text: buf });
      buf = ""; bufZh = null;
    };
    for (const ch of text) {
      const zh = isCJK(ch);
      if (buf === "") { buf = ch; bufZh = zh; }
      else if (zh === bufZh) { buf += ch; }
      else { flush(); buf = ch; bufZh = zh; }
    }
    flush();
    return tokens;
  }

  function pinyinOf(tok) {
    if (tok.entry) return tok.entry.p;
    if (tok.fallback) return pp ? pp.pinyin(tok.text, { toneType: "symbol" }) : "";
    return "";
  }

  function render() {
    const text = $("#textInput").value.trim();
    if (!text) { reader.innerHTML = '<p class="hint">请输入或粘贴中文文本后点击「分析」。</p>'; return; }
    // 按句切分（保留标点）
    const parts = text.split(/(?<=[。！？!?；;\n])/);
    reader.innerHTML = "";
    reader.classList.toggle("nopy", !showPinyin);
    lastTokens = [];
    parts.forEach((sent) => {
      if (!sent.trim()) return;
      const div = document.createElement("div");
      div.className = "sentence";
      const toks = tokenize(sent);
      toks.forEach((tok) => {
        if (!tok.zh) {
          const s = document.createElement("span");
          s.className = "punct";
          s.textContent = tok.text;
          div.appendChild(s);
          return;
        }
        const w = document.createElement("span");
        const py = pinyinOf(tok);
        if (tok.entry) {
          const lv = tok.entry.lv;
          w.className = "w known lv" + lv + (lv > levelFilter ? " faded" : "");
          w.dataset.w = tok.text;
          w.dataset.py = py;
          w.dataset.pos = tok.entry.pos;
          w.dataset.lv = lv;
          w.dataset.en = tok.entry.en;
          w.dataset.fr = tok.entry.fr;
        } else {
          w.className = "w unk";
          w.dataset.w = tok.text;
          w.dataset.py = py;
          w.dataset.unk = "1";
        }
        const rb = document.createElement("ruby");
        rb.textContent = tok.text;
        const rt = document.createElement("rt");
        rt.textContent = py;
        rb.appendChild(rt);
        w.appendChild(rb);
        w.addEventListener("click", () => openModal(tok, sent));
        div.appendChild(w);
      });
      const sp = document.createElement("button");
      sp.className = "speak";
      sp.textContent = "🔊";
      sp.title = "朗读本句";
      sp.addEventListener("click", () => speak(sent.replace(/\s/g, "")));
      div.appendChild(sp);
      reader.appendChild(div);
    });
  }

  // ---- 弹层 ----
  const modal = $("#modal");
  function openModal(tok, ctx) {
    const word = tok.text;
    const py = pinyinOf(tok);
    $("#mWord").childNodes[0].nodeValue = word;
    $("#mPinyin").textContent = py;
    $("#mSpeak").onclick = () => speak(word);
    const grammarBox = $("#mGrammar");
    if (tok.entry) {
      const e = tok.entry;
      $("#mPos").textContent = e.pos || "";
      const lv = $("#mLevel");
      lv.textContent = "HSK " + e.lv;
      lv.className = "lvtag lv" + e.lv;
      $("#mEn").textContent = e.en || "—";
      $("#mFr").textContent = e.fr || "—";
      const g = GRAMMAR[word];
      if (g) { grammarBox.hidden = false; grammarBox.innerHTML = "<b>💡 语法</b> " + (lang === "fr" ? g.fr : g.en); }
      else grammarBox.hidden = true;
    } else {
      $("#mPos").textContent = "未收录";
      const lv = $("#mLevel");
      lv.textContent = "?"; lv.className = "lvtag";
      $("#mEn").textContent = "—"; $("#mFr").textContent = "—";
      grammarBox.hidden = true;
    }
    $("#mCtx").textContent = ctx ? "例句：" + ctx.trim() : "";
    modal._word = tok.entry ? {
      word, pinyin: py, pos: tok.entry ? tok.entry.pos : "",
      en: tok.entry ? tok.entry.en : "", fr: tok.entry ? tok.entry.fr : "",
      lv: tok.entry ? tok.entry.lv : "?", ctx: ctx ? ctx.trim() : ""
    } : { word, pinyin: py, pos: "", en: "", fr: "", lv: "?", ctx: ctx ? ctx.trim() : "" };
    modal.hidden = false;
  }
  $("#modalClose").onclick = () => (modal.hidden = true);
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.hidden = true; });
  $("#mAdd").onclick = () => { addWord(modal._word); modal.hidden = true; };

  // ---- 生词本 ----
  const WB_KEY = "cn_reader_wb";
  function loadWB() { try { return JSON.parse(localStorage.getItem(WB_KEY) || "[]"); } catch { return []; } }
  function saveWB(list) { localStorage.setItem(WB_KEY, JSON.stringify(list)); }
  function addWord(w) {
    const list = loadWB();
    if (list.some((x) => x.word === w.word)) { showToast("已在生词本"); renderWB(); return; }
    const entry = Object.assign({}, w);
    entry.srs = entry.srs || (window.Quiz ? window.Quiz.newSrs() : { due: Date.now(), interval: 0, reps: 0, state: "new", last: 0 });
    list.push(entry); saveWB(list); renderWB(); showToast("已加入生词本 ✓");
  }
  function renderWB() {
    const list = loadWB();
    $("#wbCount").textContent = list.length;
    const box = $("#wordbookList");
    if (!list.length) { box.innerHTML = '<p class="hint">还没有生词。点击带 🔊 的词加入生词本。</p>'; return; }
    box.innerHTML = "";
    list.forEach((w, idx) => {
      const item = document.createElement("div");
      item.className = "wb-item";
      const lvCls = typeof w.lv === "number" ? "lv" + w.lv : "";
      const gloss = lang === "fr" ? (w.fr || w.en) : (w.en || w.fr);
      item.innerHTML =
        '<button class="speak" title="朗读">🔊</button>' +
        '<span class="wb-word">' + esc(w.word) + '</span>' +
        '<span class="wb-py">' + esc(w.pinyin || "") + '</span>' +
        '<span class="wb-gloss">' + esc(gloss || "") + '</span>' +
        '<span class="wb-lv ' + lvCls + '">' + (typeof w.lv === "number" ? "HSK" + w.lv : "?") + '</span>' +
        '<button class="del" title="删除">🗑</button>';
      item.querySelector(".speak").onclick = () => speak(w.word);
      item.querySelector(".del").onclick = () => { const l = loadWB(); l.splice(idx, 1); saveWB(l); renderWB(); };
      box.appendChild(item);
    });
  }
  function exportAnki() {
    const list = loadWB();
    if (!list.length) { showToast("生词本为空"); return; }
    const head = ["汉字", "拼音", "词性", "释义", "例句", "等级"];
    const rows = list.map((w) => [
      w.word, w.pinyin || "", w.pos || "",
      lang === "fr" ? (w.fr || w.en || "") : (w.en || w.fr || ""),
      w.ctx || "", typeof w.lv === "number" ? "HSK" + w.lv : "?"
    ]);
    const csv = [head].concat(rows).map((r) => r.map(csvCell).join(",")).join("\r\n");
    download("vocab-anki.csv", csv, "text/csv");
  }
  function exportJson() {
    const list = loadWB();
    if (!list.length) { showToast("生词本为空"); return; }
    download("vocab.json", JSON.stringify(list, null, 2), "application/json");
  }
  function csvCell(s) { s = String(s).replace(/"/g, '""'); return '"' + s + '"'; }
  function download(name, content, type) {
    const blob = new Blob([content], { type });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    URL.revokeObjectURL(a.href);
  }
  $("#exportAnki").onclick = exportAnki;
  $("#exportJson").onclick = exportJson;
  $("#clearWb").onclick = () => { if (confirm("清空生词本？")) { saveWB([]); renderWB(); } };

  // ---- TTS ----
  let voices = [];
  let selectedVoice = null;
  let ttsRate = parseFloat(localStorage.getItem("cnr_rate") || "0.92");
  let ttsPitch = parseFloat(localStorage.getItem("cnr_pitch") || "1.0");

  // 质量评分：优先 neural/online/natural/premium，其次知名好嗓音名
  function voiceScore(v) {
    const n = (v.name || "").toLowerCase();
    const l = (v.lang || "").toLowerCase();
    if (!/zh|cmn|chinese|中文|普通话|国语/i.test(l + " " + n)) return -1; // 非中文排后
    let s = 0;
    if (/(neural|online|natural|premium|enhanced)/.test(n)) s += 100;
    if (!v.localService) s += 25; // 在线嗓音通常更自然
    if (/(xiaoxiao|yunyang|yunxi|ting[- ]?ting|huihui|yaoyao|kangkang|xiaoyi|google|晓|云|涵|彤|豪|梓|仁|佳|睿|萱|双|曼|健)/i.test(n)) s += 40;
    return s;
  }
  function zhVoices() {
    return voices.filter((v) => voiceScore(v) >= 0);
  }
  function bestZhVoice() {
    const zh = zhVoices();
    if (!zh.length) return null;
    zh.sort((a, b) => voiceScore(b) - voiceScore(a));
    return zh[0];
  }
  function renderVoiceOptions() {
    const sel = $("#voiceSel");
    if (!sel) return;
    const cur = selectedVoice ? selectedVoice.name : "";
    const zh = zhVoices();
    if (!zh.length) {
      sel.innerHTML = '<option value="">（未找到中文嗓音）</option>';
      $("#voiceName").textContent = "无中文嗓音";
      return;
    }
    sel.innerHTML = zh.map((v) => `<option value="${esc(v.name)}"${v.name === cur ? " selected" : ""}>${esc(v.name)}${v.localService ? "" : " · 在线"}</option>`).join("");
    if (!selectedVoice) selectedVoice = bestZhVoice();
    if (selectedVoice) { sel.value = selectedVoice.name; $("#voiceName").textContent = selectedVoice.name; }
  }
  function loadVoices() {
    if (!window.speechSynthesis) return;
    voices = speechSynthesis.getVoices() || [];
    const saved = localStorage.getItem("cnr_voice");
    if (saved) selectedVoice = voices.find((v) => v.name === saved) || null;
    if (!selectedVoice) selectedVoice = bestZhVoice();
    renderVoiceOptions();
  }
  if (window.speechSynthesis) { loadVoices(); speechSynthesis.onvoiceschanged = loadVoices; }

  function speak(text) {
    if (!window.speechSynthesis) { showToast("当前浏览器不支持朗读"); return; }
    if (!text) return;
    const u = new SpeechSynthesisUtterance(String(text).replace(/\s+/g, " "));
    u.lang = "zh-CN";
    if (selectedVoice) u.voice = selectedVoice;
    u.rate = ttsRate;
    u.pitch = ttsPitch;
    try { speechSynthesis.cancel(); } catch (e) {}
    speechSynthesis.speak(u);
    if (speechSynthesis.paused) speechSynthesis.resume(); // 修复 Chrome 偶发卡住
  }

  // ---- 工具 ----
  function esc(s) { return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
  let toastTimer;
  function showToast(msg) { toast.textContent = msg; toast.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => (toast.hidden = true), 1600); }

  // ---- 事件 ----
  $("#analyzeBtn").onclick = render;
  $("#sampleBtn").onclick = () => { $("#textInput").value = SAMPLE; render(); };
  $("#pinyinToggle").onchange = (e) => { showPinyin = e.target.checked; render(); };
  $("#levelFilter").onchange = (e) => { levelFilter = parseInt(e.target.value, 10); render(); };
  document.querySelectorAll("#langToggle .seg-btn").forEach((b) => {
    b.onclick = () => {
      lang = b.dataset.lang;
      document.querySelectorAll("#langToggle .seg-btn").forEach((x) => x.classList.toggle("active", x === b));
      renderWB();
    };
  });

  // ---- 发音设置 ----
  const voiceSel = $("#voiceSel"), rateRange = $("#rateRange"), rateVal = $("#rateVal");
  if (voiceSel) {
    voiceSel.onchange = () => {
      selectedVoice = voices.find((v) => v.name === voiceSel.value) || null;
      localStorage.setItem("cnr_voice", selectedVoice ? selectedVoice.name : "");
      $("#voiceName").textContent = selectedVoice ? selectedVoice.name : "自动选嗓";
    };
    if (rateRange) {
      rateRange.value = ttsRate; rateVal.textContent = ttsRate.toFixed(2);
      rateRange.oninput = () => {
        ttsRate = parseFloat(rateRange.value);
        rateVal.textContent = ttsRate.toFixed(2);
        localStorage.setItem("cnr_rate", String(ttsRate));
      };
    }
    $("#voiceTest").onclick = () => {
      if (selectedVoice || bestZhVoice()) speak("你好，欢迎使用中文精读。");
      else showToast("未找到中文嗓音");
    };
  }

  // ---- Tab 切换 ----
  document.querySelectorAll("#tabs .tab").forEach((t) => {
    t.onclick = () => {
      document.querySelectorAll("#tabs .tab").forEach((x) => x.classList.toggle("active", x === t));
      const name = t.dataset.tab;
      ["read", "quiz", "wb"].forEach((n) => { $("#panel-" + n).hidden = n !== name; });
      if (name === "quiz" && $("#quizMode").value === "srs") refreshSrsInfo();
    };
  });

  // ---- 测验 ----
  let deck = null;
  let curCard = null;
  const qArea = $("#quizArea"), qControls = $(".quiz-controls"), qResult = $("#quizResult");
  const qCardEl = $("#quizCard"), qFeed = $("#quizFeedback");
  const qProg = $("#quizProg"), qCorrect = $("#quizCorrect"), qWrong = $("#quizWrong");

  $("#quizMode").onchange = () => {
    const m = $("#quizMode").value;
    $("#levelOpts").hidden = m !== "level";
    $("#srsOpts").hidden = m !== "srs";
    if (m === "srs") refreshSrsInfo();
  };
  function refreshSrsInfo() {
    const due = loadWB().filter((w) => (w.srs || window.Quiz.newSrs()).due <= Date.now()).length;
    $("#srsInfo").textContent = "到期待复习词：" + due;
  }
  function selectedTypes() {
    const ts = [...document.querySelectorAll(".qtype")].filter((c) => c.checked).map((c) => c.value);
    return ts.length ? ts : ["choice"];
  }
  $("#quizStart").onclick = startQuiz;
  $("#quizAgain").onclick = () => { qResult.hidden = true; qControls.hidden = false; };

  function startQuiz() {
    const mode = $("#quizMode").value;
    const types = selectedTypes();
    if (mode === "srs") {
      let list = loadWB();
      let changed = false;
      list = list.map((w) => { if (!w.srs) { w.srs = window.Quiz.newSrs(); changed = true; } return w; });
      if (changed) saveWB(list);
      const due = list.filter((w) => w.srs.due <= Date.now());
      if (!due.length) { showToast("暂无到期待复习词"); return; }
      deck = window.Quiz.buildDeck({ mode: "srs", words: due, types, lang, limit: due.length });
    } else {
      const lv = parseInt($("#quizLevel").value, 10);
      const g = $("#quizGran").value;
      const limit = parseInt($("#quizLimit").value, 10);
      deck = window.Quiz.buildDeck({ mode: "level", level: lv, granularity: g, types, lang, limit });
    }
    if (!deck.total) { showToast("没有可用题目"); return; }
    qControls.hidden = true; qResult.hidden = true; qArea.hidden = false;
    qCorrect.textContent = "0"; qWrong.textContent = "0";
    showCard();
  }

  function renderCardBase(card) {
    let html = "";
    if (card.type === "listen") html += '<div class="q-prompt">🎧 听音，选出你听到的词</div>';
    else if (card.type === "spell") {
      const gloss = lang === "fr" ? (card.fr || card.en) : (card.en || card.fr);
      html += '<div class="q-prompt">✍️ 拼写：<b>' + esc(gloss) + '</b></div>';
    } else html += '<div class="q-prompt">📘 选出正确释义</div>';
    if (card.sentence) html += '<div class="q-sentence">' + esc(card.sentence) + '</div>';
    if (card.type !== "spell") {
      html += '<div class="q-word"><ruby>' + esc(card.word) + '<rt>' + esc(card.py) + '</rt></ruby></div>';
    }
    return html;
  }

  function showCard() {
    curCard = window.Quiz.current(deck);
    if (!curCard) return finishQuiz();
    qProg.textContent = (deck.index + 1) + " / " + deck.total;
    qFeed.hidden = true; qFeed.innerHTML = "";
    $("#quizNext").hidden = true;
    qCardEl.innerHTML = renderCardBase(curCard);
    if (curCard.type === "choice" || curCard.type === "listen") {
      const opts = curCard.options.map((o) =>
        '<button class="q-opt" data-v="' + esc(o) + '">' + esc(o) + '</button>').join("");
      qCardEl.insertAdjacentHTML("beforeend", '<div class="q-opts">' + opts + '</div>');
      qCardEl.querySelectorAll(".q-opt").forEach((b) => { b.onclick = () => answer(b.dataset.v); });
    } else if (curCard.type === "spell") {
      qCardEl.insertAdjacentHTML("beforeend",
        '<input id="qInput" class="q-input" placeholder="输入汉字…" autocomplete="off" />' +
        '<button id="qSubmit" class="primary">提交</button>');
      const input = $("#qInput"), submit = $("#qSubmit");
      const go = () => answer(input.value);
      submit.onclick = go;
      input.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
      setTimeout(() => input.focus(), 50);
    }
  }

  function answer(userInput) {
    const card = curCard;
    const ok = window.Quiz.check(card, userInput);
    if (ok) deck.correct++; else deck.wrong++;
    qCorrect.textContent = deck.correct; qWrong.textContent = deck.wrong;
    let fb = ok ? '<div class="ok">✓ 正确</div>' : '<div class="bad">✗ 正确应为：<b>' + esc(card.answer) + '</b></div>';
    fb += '<div class="q-explain">' + esc(card.py) + ' · ' + esc(lang === "fr" ? (card.fr || card.en) : (card.en || card.fr)) + '</div>';
    if (!ok) fb += '<button id="qAddWb" class="ghost">＋ 加入生词本</button>';
    qFeed.innerHTML = fb;
    qFeed.hidden = false;
    const addBtn = $("#qAddWb");
    if (addBtn) addBtn.onclick = () => {
      addWord({ word: card.word, pinyin: card.py, pos: card.pos, en: card.en, fr: card.fr, lv: card.lv, ctx: card.sentence || "" });
    };
    // 生词本复习模式：更新 SRS 调度
    if ($("#quizMode").value === "srs") {
      const list = loadWB();
      const e = list.find((x) => x.word === card.word);
      if (e) { e.srs = window.Quiz.schedule(e.srs, ok ? 2 : 0); saveWB(list); }
    }
    // 答错 → 近期重测（重新插入队列末尾）
    if (!ok) { deck.queue.push(card); deck.total += 1; }
    $("#quizNext").hidden = false;
  }
  $("#quizNext").onclick = () => { window.Quiz.advance(deck); showCard(); };
  $("#quizSpeak").onclick = () => {
    if (curCard) speak(curCard.type === "listen" ? curCard.word : (curCard.sentence || curCard.word));
  };
  function finishQuiz() {
    qArea.hidden = true;
    qResult.hidden = false;
    const total = deck.correct + deck.wrong;
    $("#quizSummary").innerHTML = "共 " + total + " 题 · 对 <b class='ok'>" + deck.correct + "</b> · 错 <b class='bad'>" + deck.wrong + "</b>";
    if ($("#quizMode").value === "srs") refreshSrsInfo();
  }

  // ---- Service Worker (离线) ----
  if ("serviceWorker" in navigator && location.protocol.indexOf("http") === 0) {
    window.addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }

  renderWB();
})();
