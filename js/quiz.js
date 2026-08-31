/* 中文精读 PWA — 测验引擎 (SRS 间隔重复 + HSK 等级进阶 + 题型生成) */
window.Quiz = (function () {
  "use strict";
  const HSK = window.HSK || { maxLevel: 5, dict: {} };
  const pp = window.pinyinPro;

  // ---- 工具 ----
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function pinyinOf(w) {
    const e = HSK.dict[w];
    if (e && e.p) return e.p;
    try { return pp.pinyin(w, { toneType: "symbol" }); } catch (e) { return ""; }
  }
  function glossOf(w, lang) {
    const e = HSK.dict[w];
    if (!e) return "";
    return lang === "fr" ? (e.fr || e.en) : (e.en || e.fr);
  }

  // ---- SRS 调度 (SM-2 简化) ----
  // quality: 0=完全不会, 1=不熟练, 2=答对, 3=熟练
  function newSrs() { return { due: Date.now(), interval: 0, reps: 0, state: "new", last: 0 }; }
  function schedule(srs, q) {
    srs = srs || newSrs();
    if (q >= 2) {
      srs.reps += 1;
      srs.interval = srs.reps === 1 ? 1 : srs.reps === 2 ? 3 : Math.round(srs.interval * 2.2);
      if (srs.interval >= 30 && srs.reps >= 4) srs.state = "mastered";
      else srs.state = "review";
      srs.due = Date.now() + srs.interval * 86400000;
    } else {
      srs.reps = 0;
      srs.interval = 0;
      srs.state = "learning";
      // 完全不会 → 10 分钟内再测；不熟练 → 次日
      srs.due = Date.now() + (q === 0 ? 10 * 60000 : 86400000);
    }
    srs.last = Date.now();
    return srs;
  }

  // ---- HSK 词库筛选 ----
  function levelWords(lv) {
    return Object.keys(HSK.dict).filter((w) => HSK.dict[w].lv === lv);
  }
  function byGranularity(words, g) {
    if (g === "char") return words.filter((w) => w.length === 1);
    if (g === "word") return words.filter((w) => w.length >= 2);
    return words.slice();
  }

  // ---- 句子模板 (按词性生成含目标词的简单句) ----
  const TEMPLATES = {
    n: ["我看到了{0}。", "这个{0}很有意思。", "我喜欢这个{0}。"],
    v: ["我每天{0}中文。", "我们一起去{0}。", "他{0}得很好。"],
    adj: ["天气很{0}。", "这个老师很{0}。", "今天很{0}。"],
  };
  function posKey(w) {
    const pos = (HSK.dict[w] && HSK.dict[w].pos || "").toLowerCase();
    if (pos.startsWith("v")) return "v";
    if (pos.startsWith("adj") || pos.startsWith("a")) return "adj";
    return "n";
  }
  function makeSentence(w) {
    const arr = TEMPLATES[posKey(w)] || TEMPLATES.n;
    const t = arr[Math.floor(Math.random() * arr.length)];
    return t.replace("{0}", w);
  }

  // ---- 题目生成 ----
  // types: ["choice","listen","spell"]; lang: "en"|"fr"; g: char|word|sentence
  function makeCard(word, types, lang, g) {
    const e = HSK.dict[word] || {};
    const type = types[Math.floor(Math.random() * types.length)];
    const card = {
      word: word,
      py: pinyinOf(word),
      pos: e.pos || "",
      en: e.en || "",
      fr: e.fr || "",
      lv: e.lv != null ? e.lv : "?",
      type: type,
      g: g,
    };
    if (g === "sentence") card.sentence = makeSentence(word);

    if (type === "choice") {
      const ans = glossOf(word, lang);
      const pool = Object.keys(HSK.dict)
        .filter((w) => w !== word && glossOf(w, lang))
        .map((w) => glossOf(w, lang));
      const opts = [ans];
      const used = new Set([ans]);
      while (opts.length < 4 && pool.length) {
        const i = Math.floor(Math.random() * pool.length);
        const v = pool.splice(i, 1)[0];
        if (!used.has(v)) { opts.push(v); used.add(v); }
      }
      shuffle(opts);
      card.options = opts;
      card.answer = ans;
    } else if (type === "listen") {
      const opts = [word];
      const pool = Object.keys(HSK.dict).filter((w) => w !== word && w.length === word.length);
      while (opts.length < 4 && pool.length) {
        const i = Math.floor(Math.random() * pool.length);
        const v = pool.splice(i, 1)[0];
        if (!opts.includes(v)) opts.push(v);
      }
      shuffle(opts);
      card.options = opts;
      card.answer = word;
    } else if (type === "spell") {
      card.answer = word; // 用户需输入该汉字/词
    }
    return card;
  }

  // ---- 构建牌组 ----
  // opts: { mode:"level"|"srs", level, granularity, types, lang, limit, words }
  function buildDeck(opts) {
    opts = opts || {};
    let words = [];
    if (opts.mode === "srs") {
      words = (opts.words || []).map((x) => x.word);
    } else {
      let lv = opts.level || 1;
      words = byGranularity(levelWords(lv), opts.granularity || "word");
    }
    if (opts.limit && words.length > opts.limit) words = shuffle(words.slice()).slice(0, opts.limit);
    else words = shuffle(words.slice());

    const queue = words.map((w) => makeCard(w, opts.types || ["choice"], opts.lang || "en", opts.granularity || "word"));
    return {
      queue: queue,
      index: 0,
      total: queue.length,
      correct: 0,
      wrong: 0,
      lang: opts.lang || "en",
    };
  }

  function current(deck) { return deck.queue[deck.index] || null; }
  function advance(deck) { deck.index += 1; return current(deck); }
  function isDone(deck) { return deck.index >= deck.total; }

  // 校验用户答案 (拼写题做宽松匹配: 去空格)
  function check(card, userInput) {
    if (card.type === "spell") {
      return (userInput || "").replace(/\s/g, "") === card.answer;
    }
    return userInput === card.answer;
  }

  return {
    newSrs, schedule, levelWords, byGranularity, makeCard, buildDeck,
    current, advance, isDone, check, glossOf, pinyinOf, makeSentence,
  };
})();
