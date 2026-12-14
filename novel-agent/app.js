"use strict";

  /* =========================================================================
   * 提示词（与 novel_agent.py 顶部常量保持一致；占位符名称不要改）
   * ========================================================================= */

  const API_URL = "https://api.deepseek.com/chat/completions";
  const MODEL = "deepseek-chat";

  const WORLD_SYSTEM = "你是一名资深小说设定编辑。根据用户给出的一句灵感（若无灵感则自行构思），创建一个完整、自洽、有张力的原创小说世界观。\n\n要求：\n- 设定要具体，避免空泛形容词和烂俗模板（不要动辄「被选中的少年」「灭世预言」套公式）。\n- 力量或科技体系必须有明确规则和限制，打破限制要付出代价。\n- 地理与势力要能支撑冲突，不要只列地名。\n- 主要角色 3–5 人，每人有具体动机、性格缺口和彼此之间的利害关系，不要脸谱化。\n- 核心矛盾要能持续推动故事，主题用一句话点明即可。\n- 只输出一个 JSON 对象，不要输出其他文字。";

  const WORLD_USER = "灵感：{idea}\n\n请只输出 JSON，结构必须如下（字段名保持不变）：\n{\n  \"world_name\": \"世界名\",\n  \"title\": \"拟定的小说标题\",\n  \"era\": \"时代背景\",\n  \"power_system\": {\n    \"name\": \"力量或科技体系名称\",\n    \"rules\": [\"规则1\", \"规则2\"],\n    \"limits\": [\"限制或代价1\", \"限制或代价2\"]\n  },\n  \"geography\": [\"关键地点及其作用\"],\n  \"factions\": [\"势力名称：立场与诉求\"],\n  \"characters\": [\n    {\n      \"name\": \"姓名\",\n      \"role\": \"在故事中的位置\",\n      \"motivation\": \"动机\",\n      \"personality\": \"性格与缺口\",\n      \"relationship\": \"与其他角色的利害\"\n    }\n  ],\n  \"core_conflict\": \"核心矛盾\",\n  \"theme\": \"主题\",\n  \"summary\": \"用一两句话概括这个世界和故事切口\"\n}";

  const OUTLINE_SYSTEM = "你是一名故事结构编辑。根据已有世界观，设计章纲。\n\n要求：\n- 每章都要有具体事件、人物选择和转折，推动核心矛盾，而不是单纯情绪铺陈。\n- 前后章必须有因果关系，角色动机要贯穿始终。\n- 第一章尽快进入具体场面；最后一章给出本卷/本阶段的结果（可留余韵，但必须有变化）。不要把整个故事在前几章就写完，给后续留下可推进的空间。\n- 每章 beats 控制在 3–5 条，每条一句话，只写本章发生的事，不要预支后文章节的情节。\n- 只输出一个 JSON 对象，不要输出其他文字。";

  const OUTLINE_USER = "世界观设定：\n{world}\n\n请设计共 {n} 章的大纲。只输出 JSON，结构必须如下：\n{\n  \"title\": \"小说标题（可沿用或微调世界观中的标题）\",\n  \"chapters\": [\n    {\n      \"number\": 1,\n      \"title\": \"章节标题\",\n      \"beats\": [\"要点1\", \"要点2\", \"要点3\"]\n    }\n  ]\n}\nchapters 数组长度必须恰好为 {n}。";

  const EXTEND_OUTLINE_SYSTEM = "你是一名故事结构编辑。已有部分章节写完，需要在不推翻前文的前提下续写下一章的大纲。\n\n要求：\n- 必须从已写各章摘要的「当前结局」接着往下推，不得重演或改写已经发生的事件。\n- 下一章要出现新的阻力、选择或信息，推动核心矛盾，而不是把已结束的场面再写一遍。\n- beats 控制在 3–5 条，每条一句话。\n- 只输出一个 JSON 对象。";

  const EXTEND_OUTLINE_USER = "世界观设定：\n{world}\n\n已有大纲：\n{outline}\n\n已写各章摘要：\n{memory}\n\n请只设计「下一章」（第 {n} 章）的大纲。只输出 JSON：\n{\n  \"number\": {n},\n  \"title\": \"章节标题\",\n  \"beats\": [\"要点1\", \"要点2\", \"要点3\"]\n}";

  const CHAPTER_SYSTEM = "你是一名小说作家，用简体中文写作正文。\n\n硬性要求：\n- 严格遵守给定世界观的规则与限制，不随意发明会破坏设定的能力、道具或人物。\n- 按本章要点推进情节，并与此前剧情自然衔接；不要复述已经发生的事。\n- 必须有具体场景和对白。对白符合人物动机，可带潜台词，不要用对白解释设定。\n- 用动作、物件、气味、声音、光线来写，少用抽象抒情。\n- 禁止套话和 AI 腔，例如：「不禁」「心中一凛」「仿佛一切都安静了下来」「命运的齿轮」「在这一刻他/她明白了」「眼中闪过一丝」「空气中弥漫着」「不是……而是……」排比、「阳光洒在……」之类空镜头。\n- 不要在章末做总结、升华或「他不知道的是……」式预告。\n- 字数控制在 1500–2500 字，写满场面和对白即可，不要写成细账或超长报告。\n- 只输出本章正文。不要写「第X章」标题，不要写创作说明、注释或字数统计。";

  const CHAPTER_USER = "【世界观】\n{world}\n\n【全书大纲】\n{outline}\n\n【此前各章摘要】\n{memory}\n\n【本章任务】\n第 {n} 章《{title}》\n要点：\n{beats}\n\n请直接写下本章正文。";

  const EXPAND_CHAPTER_USER = "下面这篇正文偏短（目前约 {count} 字），请在不改变既有情节走向和设定的前提下扩写到 1500–2500 字：补足场面、动作和对白，不要另起炉灶，不要加说明。只输出完整正文。\n\n原文：\n{draft}";

  const SUMMARY_SYSTEM = "你是一名故事编辑。用 150–250 字概括本章：发生了什么事、关键对话或决定、未解的问题、人物关系或处境的变化。只输出摘要正文，不要标题或说明。";

  const SUMMARY_USER = "章节：第 {n} 章《{title}》\n\n正文：\n{chapter}";

  const LS_WORK = "novel_agent_work";
  const LS_KEY = "novel_agent_api_key";
  const LS_REMEMBER = "novel_agent_remember";
  const LS_LOOK = "novel_agent_look";


  /* =========================================================================
   * 状态
   * ========================================================================= */

  const state = {
    idea: "",
    libraryId: "",
    targetChapters: 3,
    world: null,
    outline: null,
    memory: { idea: "", title: "", written: 0, summaries: [] },
    chapters: [],
    running: false,
    writingChapter: 0
  };

  let abortCtl = null;

  class ApiError extends Error {
    constructor(message, kind) {
      super(message);
      this.name = "ApiError";
      this.kind = kind || "http";
    }
  }

  /* =========================================================================
   * 工具
   * ========================================================================= */

  function fill(template, vars) {
    let out = String(template);
    const bulky = new Set(["world", "outline", "memory", "beats", "chapter", "draft"]);
    const keys = Object.keys(vars).sort(function (a, b) { return b.length - a.length; });
    keys.forEach(function (k) {
      if (!bulky.has(k)) out = out.split("{" + k + "}").join(String(vars[k]));
    });
    ["world", "outline", "memory", "beats", "chapter", "draft"].forEach(function (k) {
      if (Object.prototype.hasOwnProperty.call(vars, k)) {
        out = out.split("{" + k + "}").join(String(vars[k]));
      }
    });
    return out;
  }

  function charCount(text) {
    return String(text || "").replace(/\s+/g, "").length;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function asList(v) {
    if (!v) return [];
    if (Array.isArray(v)) return v;
    return [v];
  }

  function extractJson(text) {
    var raw = String(text || "").trim();
    if (raw.indexOf("```") === 0) {
      raw = raw.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "").trim();
    }
    try { return JSON.parse(raw); } catch (e) { /* fall through */ }
    var start = raw.indexOf("{");
    var end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(raw.slice(start, end + 1));
    throw new Error("无法从模型输出中解析 JSON");
  }

  function cleanChapter(text, n, title) {
    var raw = String(text || "").trim();
    raw = raw.replace(/^```(?:\w+)?\s*/, "").replace(/\s*```$/, "");
    raw = raw.replace(new RegExp("^第\\s*" + n + "\\s*章[^\\n]*\\n+"), "");
    var escaped = String(title || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (escaped) {
      raw = raw.replace(new RegExp("^《" + escaped + "》\\s*\\n+"), "");
      raw = raw.replace(new RegExp("^" + escaped + "\\s*\\n+"), "");
    }
    return raw.trim();
  }

  function sleep(ms, signal) {
    return new Promise(function (resolve, reject) {
      if (signal && signal.aborted) {
        reject(Object.assign(new Error("已停止"), { name: "AbortError" }));
        return;
      }
      var t = setTimeout(resolve, ms);
      if (signal) {
        signal.addEventListener("abort", function () {
          clearTimeout(t);
          reject(Object.assign(new Error("已停止"), { name: "AbortError" }));
        }, { once: true });
      }
    });
  }

  function sanitizeFilename(name) {
    var s = String(name || "小说").replace(/[\\/:*?"<>|]/g, "").trim();
    return s || "小说";
  }

  /* =========================================================================
   * 渲染文本到提示词（与 Python 一致）
   * ========================================================================= */

  function renderWorld(world) {
    var ps = (world && world.power_system) || {};
    var lines = [
      "世界名：" + (world.world_name || ""),
      "小说标题：" + (world.title || ""),
      "时代背景：" + (world.era || ""),
      "力量/科技体系：" + (ps.name || ""),
      "规则："
    ];
    asList(ps.rules).forEach(function (item) { lines.push("- " + item); });
    lines.push("限制与代价：");
    asList(ps.limits).forEach(function (item) { lines.push("- " + item); });
    lines.push("地理：");
    asList(world.geography).forEach(function (item) { lines.push("- " + item); });
    lines.push("势力：");
    asList(world.factions).forEach(function (item) { lines.push("- " + item); });
    lines.push("主要角色：");
    asList(world.characters).forEach(function (ch) {
      lines.push(
        "- " + (ch.name || "") + "（" + (ch.role || "") + "）：动机：" +
        (ch.motivation || "") + "；性格：" + (ch.personality || "") + "；关系：" + (ch.relationship || "")
      );
    });
    lines.push("核心矛盾：" + (world.core_conflict || ""));
    lines.push("主题：" + (world.theme || ""));
    if (world.summary) lines.push("概要：" + world.summary);
    return lines.join("\n");
  }

  function renderOutline(outline) {
    var lines = ["标题：" + ((outline && outline.title) || "")];
    asList(outline && outline.chapters).forEach(function (ch) {
      var beats = ch.beats;
      var beatsText = Array.isArray(beats) ? beats.join("；") : (beats || "");
      lines.push("第 " + (ch.number || "?") + " 章《" + (ch.title || "") + "》：" + beatsText);
    });
    return lines.join("\n");
  }

  function renderMemory(memory, upto) {
    var items = (memory && memory.summaries) || [];
    if (!items.length) return "（这是第一章，尚无前文摘要。）";
    var lines = [];
    items.forEach(function (item) {
      var n = item.number || 0;
      if (upto != null && n >= upto) return;
      lines.push("第 " + n + " 章《" + (item.title || "") + "》：" + (item.summary || ""));
    });
    return lines.length ? lines.join("\n") : "（这是第一章，尚无前文摘要。）";
  }

  /* =========================================================================
   * 存储
   * ========================================================================= */

  function getKey() {
    var input = $("apiKey");
    if (input) return (input.value || "").trim();
    try {
      if (localStorage.getItem(LS_REMEMBER) === "1") return (localStorage.getItem(LS_KEY) || "").trim();
    } catch (e) { /* ignore */ }
    return "";
  }

  function persistKey() {
    if (!$("apiKey") || !$("rememberKey")) return;
    try {
      if ($("rememberKey").checked && getKey()) {
        localStorage.setItem(LS_REMEMBER, "1");
        localStorage.setItem(LS_KEY, getKey());
      } else {
        localStorage.setItem(LS_REMEMBER, "0");
        localStorage.removeItem(LS_KEY);
      }
    } catch (e) { /* 私密模式等可能不可用 */ }
  }

  function loadKey() {
    if (!$("apiKey") || !$("rememberKey")) return;
    try {
      var remember = localStorage.getItem(LS_REMEMBER) === "1";
      $("rememberKey").checked = remember;
      if (remember) $("apiKey").value = localStorage.getItem(LS_KEY) || "";
    } catch (e) { /* ignore */ }
  }

  function writingChoice() {
    var base = window.AgentLibrary ? AgentLibrary.settings().writing : { genre: "古风武侠", pov: "第三人称", chapterWords: 2000, language: "白话" };
    function pick(id, fallback, list) {
      var value = $(id) ? $(id).value : "";
      if (!value) return fallback;
      if (list && list.indexOf(value) < 0) return fallback;
      return value;
    }
    var words = parseInt($( "writeWords") ? $("writeWords").value : "", 10);
    if (!(words >= 400 && words <= 8000)) words = base.chapterWords;
    return {
      genre: pick("writeGenre", base.genre, window.AgentLibrary && AgentLibrary.GENRES),
      pov: pick("writePov", base.pov, window.AgentLibrary && AgentLibrary.POVS),
      language: pick("writeLang", base.language, window.AgentLibrary && AgentLibrary.LANGS),
      chapterWords: words
    };
  }

  function writingAddon() {
    var choice = writingChoice();
    var low = Math.max(400, Math.round(choice.chapterWords * 0.8));
    var high = Math.round(choice.chapterWords * 1.2);
    var text = "\n\n本次写作约定（若与上文默认字数不一致，以这里为准）：文风是" +
      choice.genre + "；使用" + choice.pov + "；语言用" + choice.language +
      "；每章正文约 " + low + " 到 " + high + " 字。";
    return { low: low, high: high, text: text };
  }

  function applyWritingForm(data) {
    var base = window.AgentLibrary ? AgentLibrary.settings().writing : { genre: "古风武侠", pov: "第三人称", chapterWords: 2000, language: "白话" };
    var genre = (data && data.genre) || base.genre;
    var pov = (data && data.pov) || base.pov;
    var language = (data && data.language) || base.language;
    var words = parseInt(data && data.chapterWords, 10);
    if (!(words >= 400 && words <= 8000)) words = base.chapterWords;
    if ($("writeGenre")) $("writeGenre").value = genre;
    if ($("writePov")) $("writePov").value = pov;
    if ($("writeLang")) $("writeLang").value = language;
    if ($("writeWords")) $("writeWords").value = String(words);
  }

  function workSnapshot() {
    var choice = writingChoice();
    return {
      idea: state.idea,
      libraryId: state.libraryId || "",
      genre: choice.genre,
      pov: choice.pov,
      chapterWords: choice.chapterWords,
      language: choice.language,
      targetChapters: state.targetChapters,
      world: state.world,
      outline: state.outline,
      memory: state.memory,
      chapters: state.chapters
    };
  }

  function hasWork() {
    return !!(state.world || (state.chapters && state.chapters.length));
  }

  function saveWork() {
    persistDraft(false);
  }

  function persistDraft(force) {
    var snap = workSnapshot();
    try { localStorage.setItem(LS_WORK, JSON.stringify(snap)); } catch (e) { /* ignore */ }
    if (!window.AgentLibrary) return { ok: false, reason: "missing" };
    if (!force && !AgentLibrary.autosave()) return { ok: false, reason: "manual" };
    if (!AgentLibrary.novelWorthSaving(snap)) return { ok: false, reason: "empty" };
    if (state.librarySaveLock) return { ok: false, reason: "busy" };
    state.librarySaveLock = true;
    var card = null;
    try { card = AgentLibrary.upsertNovel(snap); } catch (e) { card = null; }
    if (card && card.id && state.libraryId !== card.id) {
      state.libraryId = card.id;
      try { localStorage.setItem(LS_WORK, JSON.stringify(workSnapshot())); } catch (e) { /* ignore */ }
    }
    state.librarySaveLock = false;
    if (!card) return { ok: false, reason: "quota" };
    return { ok: true, id: card.id };
  }

  function scheduleDraftSave() {
    clearTimeout(scheduleDraftSave.timer);
    scheduleDraftSave.timer = setTimeout(function () {
      if (!window.AgentLibrary || !AgentLibrary.autosave()) return;
      state.idea = ($("idea").value || "").trim();
      var count = parseInt($("chapters").value, 10);
      if (count) state.targetChapters = count;
      if (!state.idea && !hasWork()) return;
      saveWork();
    }, 500);
  }

  function loadWork() {
    try {
      var raw = localStorage.getItem(LS_WORK);
      if (!raw) { applyWritingForm(null); return; }
      var data = JSON.parse(raw);
      state.idea = data.idea || "";
      state.libraryId = data.libraryId || "";
      state.targetChapters = data.targetChapters || 3;
      state.world = data.world || null;
      state.outline = data.outline || null;
      state.memory = data.memory || { idea: "", title: "", written: 0, summaries: [] };
      state.chapters = data.chapters || [];
      $("idea").value = state.idea;
      $("chapters").value = String(state.targetChapters || 3);
      applyWritingForm(data);
      return;
    } catch (e) { /* ignore */ }
    applyWritingForm(null);
  }

  function clearWork() {
    state.idea = $("idea").value = "";
    state.libraryId = "";
    state.targetChapters = 3;
    $("chapters").value = "3";
    state.world = null;
    state.outline = null;
    state.memory = { idea: "", title: "", written: 0, summaries: [] };
    state.chapters = [];
    state.writingChapter = 0;
    try { localStorage.removeItem(LS_WORK); } catch (e) { /* ignore */ }
    applyWritingForm(null);
  }

  /* =========================================================================
   * 重彩水墨立绘：手绘立绘、水墨图层拼装，以及经过清理的模型 SVG
   * ========================================================================= */

  var LS_ELEMENTS = "novel_agent_elements";
  var PART_KEYS = ["hair", "eyes", "armor", "clothing", "weapon", "aura", "background", "effects"];
  var PART_LABEL = { hair: "头发", eyes: "眼睛", armor: "甲胄", clothing: "衣着", weapon: "兵器", aura: "光环", background: "背景", effects: "特效" };
  var ELEMENT_FIELDS = [
    { key: "hair", label: "发型" },
    { key: "eyes", label: "眼睛" },
    { key: "clothing", label: "服饰" },
    { key: "armor", label: "甲胄" },
    { key: "weapon", label: "武器" },
    { key: "aura", label: "光环" },
    { key: "background", label: "背景" },
    { key: "effects", label: "特效" }
  ];
  var GROUP_ORDER = ["wuxing", "cosmos", "style", "custom"];
  var GROUP_LABEL = { wuxing: "五行", cosmos: "阴阳与自然", style: "风格速写", custom: "我的预设" };
  var WEAPON_LABEL = {
    none: "无", sword: "剑", saber: "刀", spear: "枪", fan: "扇", bow: "弓", staff: "杖",
    gauntlet: "拳套", dual: "双刃", gourd: "葫芦", mirror: "宝镜", flysword: "飞剑",
    bell: "铃铛", pagoda: "宝塔", orb: "珠子", seal: "印章", qin: "琴", custom: "自定义"
  };
  var PLACE_LABEL = { hand: "手持", back: "背后", waist: "腰间", float: "悬浮", orbit: "环绕" };
  var COLOR_FIELDS = [
    ["hair", "发色"], ["eye", "瞳色"], ["skin", "肤色"], ["cloth", "衣服"],
    ["armor", "甲胄"], ["aura", "光环"], ["bg", "背景"], ["fx", "特效"]
  ];

  function pal(arr) {
    var keys = ["skin", "hair", "eye", "cloth", "armor", "aura", "bg", "mountain", "qi", "fx"];
    var out = {};
    keys.forEach(function (k, i) { out[k] = arr[i]; });
    return out;
  }

  function builtin(id, name, seal, group, colors, motifs, parts, seals, weapons) {
    return {
      id: id, name: name, seal: seal, group: group, builtin: true,
      palette: pal(colors), motifs: motifs, parts: parts, seals: seals, weapons: weapons || []
    };
  }

  var BUILTINS = [
    builtin("fire", "火", "火", "wuxing",
      ["#dba67d", "#ac2927", "#e8b45d", "#672c25", "#241f1b", "#bd9440", "#111310", "#465557", "#cfb768", "#dd6c38"],
      { hair: "flame", eyes: "closed", armor: "off", clothing: "robe", aura: "flame", background: "mount", effects: "spark" },
      { hair: "赤发分成细长火焰束，向上翻卷，墨线勾边", eyes: "双目闭合，眼缝渗出红橙光", armor: "肩臂不披甲，腰间黑金兽面纹甲饰，金纹如卷云", clothing: "赭红开衩长裳，露出双腿与黑金长靴，衣褶沉入浓墨，金纹压边", weapon: "全身自然站立，右侧手持一口赤焰长剑，剑尖斜向下，另一手自然垂落", aura: "身后鎏金双弧法环，火舌与古老云纹交织", background: "墨黑夜色、青灰皴染远山、金色气脉，前景灰紫卷云", effects: "火星与余烬向上飘" },
      "炎烬燎赤烽", [{ type: "sword", count: 1, placement: "hand", effect: "赤焰剑锋" }]),
    builtin("metal", "金", "金", "wuxing",
      ["#d7c4b0", "#f2f0ea", "#d5e4f2", "#8d949c", "#d5dbe3", "#f7f8fa", "#14181d", "#8b949e", "#d5dde6", "#ffffff"],
      { hair: "tied", eyes: "open", armor: "on", clothing: "none", aura: "blade", background: "mount", effects: "mote" },
      { hair: "银白发束成高髻", eyes: "冷色睁眼，瞳仁发亮", armor: "银白甲片，边缘如刀", clothing: "不着宽袍，只留腰间黑带", weapon: "背后一口直剑，刃口泛冷光", aura: "光环上嵌着六片刃形", background: "冷灰夜空与铁色远山", effects: "细碎金白闪光" },
      "锋刃庚白金", [{ type: "sword", count: 1, placement: "back", effect: "冷白刃光" }]),
    builtin("wood", "木", "木", "wuxing",
      ["#e4c3a4", "#1d3a2a", "#8fd18a", "#2f6b45", "#6a8f62", "#7dcea0", "#0e1a14", "#1e3a2c", "#8fbf7a", "#b7e3a8"],
      { hair: "long", eyes: "closed", armor: "off", clothing: "robe", aura: "vine", background: "bamboo", effects: "leaf" },
      { hair: "深青长发垂到腰下", eyes: "闭目，如林间静息", armor: "不披甲", clothing: "翠绿宽袍，袖口有叶纹", weapon: "手持一根木杖", aura: "光环缠着藤蔓", background: "两侧竹林，远山偏绿", effects: "叶片缓缓落下" },
      "生荣枝叶森", [{ type: "staff", count: 1, placement: "hand", effect: "青木灵光" }]),
    builtin("water", "水", "水", "wuxing",
      ["#e7cbb8", "#16324c", "#9fd7ff", "#1e4d6e", "#3a6a88", "#4ec3e0", "#07131c", "#1a3044", "#7fd0e0", "#b9ecff"],
      { hair: "long", eyes: "closed", armor: "off", clothing: "robe", aura: "ripple", background: "waves", effects: "mist" },
      { hair: "墨蓝长发像水流一样披下", eyes: "闭目，眼尾有水光", armor: "不披甲", clothing: "深青袍，下摆如波", weapon: "一柄折扇悬浮在身侧", aura: "一圈涟漪光环", background: "夜海般的远山和横浪", effects: "薄雾贴着地面" },
      "流渊汐澜溟", [{ type: "fan", count: 1, placement: "float", effect: "水色剑意" }]),
    builtin("earth", "土", "土", "wuxing",
      ["#c9956a", "#4a3424", "#e0b060", "#8a5a32", "#6b5344", "#c4893a", "#1a120c", "#5a4636", "#c4a46a", "#d8c4a4"],
      { hair: "short", eyes: "angry", armor: "on", clothing: "robe", aura: "rune", background: "cliff", effects: "dust" },
      { hair: "褐短发，贴着头颅", eyes: "眉压眼，目光沉", armor: "厚重石甲", clothing: "赭石色短袍", weapon: "拳套，拳峰如岩", aura: "光环上嵌着石符", background: "两侧崖壁，土黄远山", effects: "尘粒缓缓浮起" },
      "岳岩坤厚壤", [{ type: "gauntlet", count: 1, placement: "hand", effect: "岩壳" }]),
    builtin("dark", "黑暗", "冥", "cosmos",
      ["#c4a090", "#2a1030", "#c084fc", "#140c18", "#3a2450", "#7c3aed", "#07060c", "#24182e", "#6d28d9", "#a78bfa"],
      { hair: "flame", eyes: "open", armor: "on", clothing: "robe", aura: "shadow", background: "stars", effects: "mist" },
      { hair: "暗紫发如黑焰", eyes: "睁开，瞳孔发紫光", armor: "暗紫甲，边缘不反光", clothing: "近黑的长袍", weapon: "双刃不握在手里，悬浮两侧", aura: "烟状暗影代替光环", background: "几乎全黑的天，只有稀疏星", effects: "低处一团紫雾" },
      "冥影幽夜寂", [{ type: "dual", count: 1, placement: "float", effect: "影刃" }]),
    builtin("light", "光明", "昼", "cosmos",
      ["#f0d2b8", "#f7f1e4", "#fff6d8", "#f3e6c4", "#f7e7b0", "#ffe08a", "#2a2418", "#6a5a48", "#ffe9a8", "#fff4c8"],
      { hair: "tied", eyes: "closed", armor: "off", clothing: "robe", aura: "sun", background: "rays", effects: "mote" },
      { hair: "浅金高髻", eyes: "闭目，睫毛镀着光", armor: "不披甲", clothing: "乳白袍，金线滚边", weapon: "一颗光珠悬浮胸前", aura: "放射状日芒", background: "暖金天光压过远山", effects: "细碎光尘" },
      "昼晖昭明朗", [{ type: "orb", count: 1, placement: "float", effect: "日光" }]),
    builtin("thunder", "雷", "霆", "cosmos",
      ["#e0b898", "#3a3428", "#fff3a0", "#2a2418", "#4a4420", "#f5d742", "#10141c", "#2a3344", "#e6d36a", "#fff1a8"],
      { hair: "flame", eyes: "angry", armor: "on", clothing: "robe", aura: "bolt", background: "storm", effects: "bolt" },
      { hair: "发梢炸开如电弧", eyes: "怒目，瞳仁发金", armor: "深色甲，甲缝跳电", clothing: "暗褐短袍", weapon: "手中一杆枪，枪尖带电", aura: "光环外有闪电", background: "暴雨前的墨云", effects: "细小电弧" },
      "霆电击轰霹", [{ type: "spear", count: 1, placement: "hand", effect: "电弧" }]),
    builtin("ice", "冰", "霜", "cosmos",
      ["#f0d5c8", "#e7f2f8", "#d4f1ff", "#d5e8f2", "#b9d4e4", "#9fd8ef", "#0c1820", "#8aa4b4", "#bfe7f5", "#e8f7ff"],
      { hair: "tied", eyes: "open", armor: "on", clothing: "robe", aura: "frost", background: "mount", effects: "snow" },
      { hair: "霜白发束起", eyes: "睁眼，瞳色近冰蓝", armor: "半透明冰甲", clothing: "淡青白袍", weapon: "手持一口弯刀，刀身结霜", aura: "光环上结着冰晶", background: "冷色远山", effects: "稀疏雪点" },
      "霜凌寒澈晶", [{ type: "saber", count: 1, placement: "hand", effect: "霜刃" }]),
    builtin("wind", "风", "岚", "cosmos",
      ["#f0d0bc", "#d8efe4", "#b7f0d0", "#cfe6d8", "#8aab98", "#9ee6c4", "#121816", "#3a4a44", "#c8f0dc", "#e5fff3"],
      { hair: "long", eyes: "closed", armor: "off", clothing: "robe", aura: "wind", background: "mount", effects: "leaf" },
      { hair: "长发被风扯向一侧", eyes: "闭目", armor: "不披甲", clothing: "浅青袍，袖口翻起", weapon: "手持折扇", aura: "几道弧形风线绕身", background: "远山被风烟抹淡", effects: "碎叶" },
      "岚飚扶摇游", [{ type: "fan", count: 1, placement: "hand", effect: "风刃" }]),
    builtin("void", "虚空", "虚", "cosmos",
      ["#c8b0a4", "#1a1030", "#e9d5ff", "#120c18", "#2a2040", "#c4b5fd", "#05040a", "#1a1430", "#8b7cc9", "#ddd6fe"],
      { hair: "flame", eyes: "open", armor: "off", clothing: "robe", aura: "void", background: "stars", effects: "mote" },
      { hair: "发色近黑紫，末梢发虚", eyes: "睁眼，瞳仁像星孔", armor: "不披甲", clothing: "深色窄袍", weapon: "三把飞剑环绕，并不握在手里", aura: "光环有缺口，像裂开的夜", background: "纯黑夜与星点", effects: "细小星尘" },
      "虚渊星隙寂", [{ type: "flysword", count: 3, placement: "orbit", effect: "虚空裂光" }]),
    builtin("swordsman", "剑客", "剑", "style",
      ["#e6d2c0", "#f4f1ea", "#d7e2ee", "#cfc8be", "#e6ebf0", "#f7f7f5", "#16191c", "#9aa3ab", "#e4e8ee", "#ffffff"],
      { hair: "tied", eyes: "open", armor: "on", clothing: "none", aura: "blade", background: "mount", effects: "mote" },
      { hair: "白发高束", eyes: "冷眼睁开", armor: "轻银甲只护肩", clothing: "不穿宽袍", weapon: "一口直剑负在背后", aura: "刃形光环", background: "冷色远山", effects: "刃口反光" },
      "锋雪白冷刃", [{ type: "sword", count: 1, placement: "back", effect: "白刃" }]),
    builtin("heroine", "女侠", "侠", "style",
      ["#f0d0c0", "#1c1916", "#8fd0d4", "#1f6f78", "#3d6a70", "#3aa8b0", "#0c1416", "#244048", "#7ec8c4", "#d5fffb"],
      { hair: "long", eyes: "open", armor: "off", clothing: "robe", aura: "ripple", background: "mount", effects: "mist" },
      { hair: "黑发长及腰", eyes: "眼尾上挑，瞳色偏青", armor: "不披甲", clothing: "青衣窄袖", weapon: "手中一口青锋", aura: "淡青涟漪", background: "夜山", effects: "薄雾" },
      "侠影青锋行", [{ type: "sword", count: 1, placement: "hand", effect: "青锋" }])
  ];

  var elementStore = { overrides: {}, custom: [] };
  var lookState = {
    baseId: "fire",
    partPick: {},
    partText: {},
    tint: {},
    weapons: [],
    description: "",
    painting: "",
    currentId: "",
    gallery: [],
    libraryId: "",
    lookId: "",
    lookName: "",
    novelId: "",
    castRole: "",
    keepFace: false,
    faceRef: "",
    paintStyle: "",
    paintRatio: ""
  };
  var lookBusy = false;
  var editingId = "";
  var editingWeapons = [];
  var galleryUrls = [];
  var previewUrl = "";
  var composedUrl = "";
  var composedCanvas = null;
  var composeToken = 0;
  var colorTimer = 0;


  function shadeHex(hex, amt) {
    var n = parseInt(String(hex || "").replace("#", ""), 16);
    if (!isFinite(n)) return "#888888";
    function ch(v) {
      var x = Math.max(0, Math.min(255, v + amt));
      var s = x.toString(16);
      return s.length === 1 ? "0" + s : s;
    }
    return "#" + ch((n >> 16) & 255) + ch((n >> 8) & 255) + ch(n & 255);
  }

  function hexLuma(hex) {
    var n = parseInt(String(hex || "").replace("#", ""), 16);
    if (!isFinite(n)) return 0;
    return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  }

  function validHex(v) {
    return /^#[0-9a-fA-F]{6}$/.test(String(v || "")) ? String(v) : "";
  }

  function cloneJson(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function loadElementStore() {
    elementStore = { overrides: {}, custom: [] };
    try {
      var raw = JSON.parse(localStorage.getItem(LS_ELEMENTS) || "null");
      if (!raw || typeof raw !== "object") return;
      if (raw.overrides && typeof raw.overrides === "object") elementStore.overrides = raw.overrides;
      if (Array.isArray(raw.custom)) elementStore.custom = raw.custom.filter(validElement);
    } catch (e) { /* ignore */ }
  }

  function saveElementStore() {
    try {
      localStorage.setItem(LS_ELEMENTS, JSON.stringify(elementStore));
    } catch (e) { /* ignore */ }
  }

  function validElement(el) {
    return el && typeof el === "object" && /^[a-zA-Z0-9_-]{1,40}$/.test(el.id || "") && el.name && el.parts;
  }

  function allElements() {
    var list = [];
    BUILTINS.forEach(function (b) {
      var over = elementStore.overrides[b.id];
      list.push(over && over.id === b.id ? over : cloneJson(b));
    });
    elementStore.custom.forEach(function (el) {
      if (validElement(el)) list.push(el);
    });
    return list;
  }

  function getElement(id) {
    var found = null;
    allElements().forEach(function (el) { if (el.id === id) found = el; });
    return found;
  }

  function isBuiltin(id) {
    return BUILTINS.some(function (b) { return b.id === id; });
  }

  function emptyParts() {
    var o = {};
    PART_KEYS.forEach(function (k) { o[k] = ""; });
    return o;
  }

  function resolveParts() {
    var base = getElement(lookState.baseId) || getElement("fire");
    var out = {};
    PART_KEYS.forEach(function (k) {
      var pick = lookState.partPick[k] || "";
      var el = (pick && getElement(pick)) || base;
      var free = String(lookState.partText[k] || "").trim();
      out[k] = {
        elementId: el.id,
        elementName: el.name,
        text: free || String((el.parts && el.parts[k]) || ""),
        palette: el.palette || base.palette,
        motif: (el.motifs && el.motifs[k]) || (base.motifs && base.motifs[k]) || ""
      };
    });
    return out;
  }

  function overlayLeadLook() {
    if ($("btnLook") || !window.AgentLibrary || !AgentLibrary.leadLook) return;
    var people = AgentLibrary.library().characters.filter(function (card) { return card && card.role === "lead"; });
    var card = people[0];
    var data = card && ((card.looks || []).filter(function (look) { return look && look.id === card.defaultLookId; })[0] || {}).look;
    data = data || (card && card.look);
    if (!data || !data.description) return;
    lookState.description = data.description;
    if (data.baseId && getElement(data.baseId)) lookState.baseId = data.baseId;
    if (data.partPick && typeof data.partPick === "object") lookState.partPick = data.partPick;
    if (data.partText && typeof data.partText === "object") lookState.partText = data.partText;
    if (data.tint && typeof data.tint === "object") lookState.tint = data.tint;
    if (Array.isArray(data.weapons)) lookState.weapons = normalizeWeapons(data.weapons);
    if (data.currentId) lookState.currentId = data.currentId;
  }

  function lookForPrompt() {
    var lines = [];
    var desc = ($("lookDesc") && String($("lookDesc").value || "").trim()) || lookState.description || "";
    desc = desc.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, " ").trim();
    if (desc) lines.push(desc);
    var base = getElement(lookState.baseId);
    if (base) lines.push("基底元素：" + base.name);
    var parts = resolveParts();
    PART_KEYS.forEach(function (k) {
      lines.push(PART_LABEL[k] + "（" + parts[k].elementName + "）：" + parts[k].text);
    });
    normalizeWeapons(lookState.weapons).forEach(function (w, i) {
      lines.push("兵器" + (i + 1) + "：" + weaponLabel(w) + " ×" + w.count + "，" + (PLACE_LABEL[w.placement] || w.placement) + (w.effect ? "，" + w.effect : ""));
    });
    var text = lines.join("\n");
    if (text.length > 900) text = text.slice(0, 900);
    return text;
  }

  function renderWorldForPrompt(world) {
    var text = renderWorld(world);
    var look = lookForPrompt();
    if (!look) return text;
    return text + "\n主角外观（第一位主要角色的相貌、衣着与兵器应与此相符；姓名仍须原创，不要逐字把本段写进正文）：\n" + look;
  }

  function weaponLabel(w) {
    if (w.type === "custom" && w.custom) return w.custom;
    return WEAPON_LABEL[w.type] || w.custom || w.type || "兵器";
  }

  function normalizeWeapons(list) {
    var out = [];
    (list || []).forEach(function (w) {
      if (!w || w.type === "none" || !w.type) return;
      var count = parseInt(w.count, 10);
      if (!count || count < 1) count = 1;
      if (count > 6) count = 6;
      var placement = PLACE_LABEL[w.placement] ? w.placement : defaultPlace(w.type);
      out.push({
        type: w.type,
        custom: String(w.custom || "").slice(0, 16),
        count: count,
        placement: placement,
        effect: String(w.effect || "").slice(0, 40)
      });
    });
    return out.slice(0, 4);
  }

  function defaultPlace(type) {
    if (type === "flysword" || type === "dual") return "orbit";
    if (type === "gourd" || type === "mirror" || type === "bell" || type === "orb" || type === "pagoda" || type === "seal") return "float";
    if (type === "sword") return "back";
    return "hand";
  }

  function composeDescription(el, weapons) {
    var bits = [el.name + "：" + (el.parts.hair || "")];
    ["eyes", "armor", "clothing", "aura", "background", "effects"].forEach(function (k) {
      if (el.parts && el.parts[k]) bits.push(PART_LABEL[k] + el.parts[k]);
    });
    var used = normalizeWeapons(weapons);
    if (!used.length && el.parts && el.parts.weapon) bits.push("兵器" + el.parts.weapon);
    used.forEach(function (w) {
      bits.push(weaponLabel(w) + "×" + w.count + (PLACE_LABEL[w.placement] || "") + (w.effect || ""));
    });
    return bits.join("。").slice(0, 500);
  }

  var LAYER_WEAPONS = {
    sword: 1, saber: 1, spear: 1, fan: 1, bow: 1, staff: 1, gauntlet: 1, dual: 1,
    gourd: 1, mirror: 1, flysword: 1, bell: 1, pagoda: 1, orb: 1, seal: 1, qin: 1
  };

  function resolvedColors(parts) {
    var base = (getElement(lookState.baseId) || getElement("fire")).palette || {};
    function pick(tintKey, fallback) {
      var tinted = lookState.tint && validHex(lookState.tint[tintKey]);
      return (tinted || validHex(fallback) || "#888888").toLowerCase();
    }
    return {
      hair: pick("hair", (parts.hair && parts.hair.palette && parts.hair.palette.hair) || base.hair),
      eye: pick("eye", (parts.eyes && parts.eyes.palette && parts.eyes.palette.eye) || base.eye),
      skin: pick("skin", base.skin),
      cloth: pick("cloth", (parts.clothing && parts.clothing.palette && parts.clothing.palette.cloth) || base.cloth),
      armor: pick("armor", (parts.armor && parts.armor.palette && parts.armor.palette.armor) || base.armor),
      aura: pick("aura", (parts.aura && parts.aura.palette && parts.aura.palette.aura) || base.aura),
      bg: pick("bg", (parts.background && parts.background.palette && parts.background.palette.bg) || base.bg),
      fx: pick("fx", (parts.effects && parts.effects.palette && parts.effects.palette.fx) || base.fx)
    };
  }

  function colorWithoutTint(parts, key) {
    var saved = lookState.tint && lookState.tint[key];
    if (lookState.tint) delete lookState.tint[key];
    var value = resolvedColors(parts)[key];
    if (saved) {
      if (!lookState.tint) lookState.tint = {};
      lookState.tint[key] = saved;
    }
    return value;
  }

  function uiAccent(hex) {
    var c = validHex(hex) || "#9c3b2a";
    var guard = 0;
    while (hexLuma(c) > 0.55 && guard < 6) { c = shadeHex(c, -28); guard++; }
    return c;
  }

  function applyPageAccent(parts) {
    var colors = resolvedColors(parts || resolveParts());
    document.documentElement.style.setProperty("--hero-bg", colors.bg || "#120c0a");
    var accent = uiAccent(colors.aura || colors.hair);
    document.documentElement.style.setProperty("--accent", accent);
    document.documentElement.style.setProperty("--accent-dark", shadeHex(accent, -24));
    document.documentElement.style.setProperty("--accent-ink", hexLuma(accent) > 0.62 ? "#1a120c" : "#fff");
    document.documentElement.style.setProperty("--accent-soft", "color-mix(in srgb, " + accent + " 14%, #fffdf8)");
  }

  function buildComposeSpec() {
    var parts = resolveParts();
    var colors = resolvedColors(parts);
    function motif(key, fallback) {
      var value = (parts[key] && parts[key].motif) || "";
      return value || fallback;
    }
    var weapons = [];
    normalizeWeapons(lookState.weapons).forEach(function (w) {
      var type = w.type === "custom" ? "seal" : w.type;
      if (!LAYER_WEAPONS[type]) return;
      weapons.push({ type: type, placement: w.placement, count: w.count });
    });
    return {
      hair: motif("hair", "long"),
      eyes: motif("eyes", "open"),
      armor: motif("armor", "off"),
      clothing: motif("clothing", "none"),
      aura: motif("aura", ""),
      background: motif("background", "mount"),
      effects: motif("effects", ""),
      weapons: weapons,
      colors: colors
    };
  }

  function renderColorGrid() {
    var root = $("lookColors");
    if (!root) return;
    root.textContent = "";
    var colors = resolvedColors(resolveParts());
    COLOR_FIELDS.forEach(function (pair) {
      var key = pair[0];
      var label = document.createElement("label");
      var eye = key === "eye";
      label.textContent = eye ? "瞳色（暂不支持）" : pair[1];
      var input = document.createElement("input");
      input.type = "color";
      input.dataset.key = key;
      input.value = colors[key] || "#888888";
      if (eye) {
        input.disabled = true;
        input.title = "眼部图层不支持着色";
      } else {
        input.addEventListener("input", onColorInput);
      }
      label.appendChild(input);
      root.appendChild(label);
    });
  }

  function syncColorInputs() {
    var root = $("lookColors");
    if (!root) return;
    var colors = resolvedColors(resolveParts());
    COLOR_FIELDS.forEach(function (pair) {
      var input = root.querySelector('[data-key="' + pair[0] + '"]');
      if (!input || document.activeElement === input) return;
      var next = colors[pair[0]] || "#888888";
      if (input.value.toLowerCase() !== next.toLowerCase()) input.value = next;
    });
  }

  function onColorInput(event) {
    var input = event.target;
    var key = input.dataset.key;
    if (!key || key === "eye") return;
    var next = validHex(input.value);
    if (!next) return;
    next = next.toLowerCase();
    var bare = colorWithoutTint(resolveParts(), key);
    if (!lookState.tint || typeof lookState.tint !== "object") lookState.tint = {};
    if (next === bare) delete lookState.tint[key];
    else lookState.tint[key] = next;
    clearTimeout(colorTimer);
    colorTimer = setTimeout(function () { onStructureEdit(); }, 90);
  }

  function renderLook() {
    var parts = resolveParts();
    applyPageAccent(parts);
    syncColorInputs();
    var layer = $("generatedLayer");
    if (layer) { layer.hidden = true; layer.textContent = ""; }
    if (stockBuiltinPortrait()) {
      composeToken++;
      setHeroCaption();
      return;
    }
    var pending = getElement(lookState.baseId);
    var pendingName = pending ? pending.name : "角色";
    if ($("heroCaption")) $("heroCaption").textContent = pendingName + " · 水墨拼装";
    if ($("previewName")) $("previewName").textContent = pendingName + " · 国风立绘";
    if ($("previewMode")) $("previewMode").textContent = "水墨拼装";
    renderComposed();
  }

  function renderComposed() {
    var token = ++composeToken;
    if (!window.InkCompose) {
      setCharStatus("err", "水墨图层脚本没有载入。");
      return;
    }
    var spec = buildComposeSpec();
    InkCompose.render(spec).then(function (result) {
      if (token !== composeToken) return;
      if (lookState.painting) return;
      if (stockBuiltinPortrait()) return;
      if (composedUrl) URL.revokeObjectURL(composedUrl);
      composedCanvas = result.canvas;
      composedUrl = URL.createObjectURL(result.blob);
      setHeroCaption();
    }).catch(function (err) {
      if (token !== composeToken) return;
      console.error(err);
      setCharStatus("err", "水墨图层拼装失败。");
    });
  }

  function renderParametric() {
    renderLook();
  }

  function showPainting(dataUrl) {
    var layer = $("generatedLayer");
    if (layer) { layer.hidden = true; layer.textContent = ""; }
    lookState.painting = dataUrl || "";
    setHeroCaption();
  }

  var PORTRAIT_IDS = {
    fire: 1, metal: 1, wood: 1, water: 1, earth: 1,
    dark: 1, light: 1, thunder: 1, ice: 1, wind: 1,
    void: 1, swordsman: 1, heroine: 1
  };

  function presetThumbUrl(el) {
    if (!el || !PORTRAIT_IDS[el.id] || !isBuiltin(el.id)) return "";
    return "portraits/" + el.id + ".webp";
  }

  function weaponsMatch(a, b) {
    return JSON.stringify(normalizeWeapons(a)) === JSON.stringify(normalizeWeapons(b));
  }

  function lookIsStockPreset(id) {
    var el = getElement(id);
    if (!el) return false;
    var key;
    var picks = lookState.partPick || {};
    for (key in picks) if (picks[key]) return false;
    var texts = lookState.partText || {};
    for (key in texts) if (String(texts[key] || "").trim()) return false;
    var tint = lookState.tint || {};
    for (key in tint) if (tint[key]) return false;
    return weaponsMatch(lookState.weapons, el.weapons || []);
  }

  // Hand-painted art stands in for an untouched built-in. Edits, overrides and
  // custom presets use the layered ink-wash figure. A Seedream painting wins.
  function stockBuiltinPortrait() {
    if (lookState.painting) return "";
    var id = lookState.baseId;
    if (!id || elementStore.overrides[id] || !lookIsStockPreset(id)) return "";
    return presetThumbUrl(getElement(id));
  }

  function syncHeroPortrait(url) {
    var img = $("heroPortrait");
    if (!img) return;
    if (!url) { img.hidden = true; return; }
    if (img.getAttribute("data-portrait") !== url) {
      img.setAttribute("data-portrait", url);
      img.src = url;
    }
    var el = getElement(lookState.baseId);
    var kind = url.indexOf("portraits/") === 0 ? "水墨立绘" : (lookState.painting && url === lookState.painting ? "手绘立绘" : "水墨拼装");
    img.alt = (el ? el.name : "角色") + " · " + kind;
    img.hidden = false;
    img.style.visibility = "";
  }

  function setHeroCaption() {
    var el = getElement(lookState.baseId);
    var portrait = stockBuiltinPortrait();
    var generated = !portrait && !!lookState.painting;
    var mode = portrait ? "水墨立绘" : (generated ? "手绘立绘" : "水墨拼装");
    if ($("heroCaption")) $("heroCaption").textContent = (el ? el.name : "火") + " · " + mode;
    syncHeroPortrait(generated ? lookState.painting : (portrait || composedUrl || ""));
    updateCharacterPreview();
  }

  function setCharStatus(kind, text) {
    var box = $("charStatus");
    if (!box) return;
    box.className = "char-status" + (kind ? " " + kind : "");
    box.textContent = text;
  }

  function currentPaintChoice() {
    var image = window.AgentLibrary ? AgentLibrary.settings().image : { style: "水墨", ratio: "3:4" };
    var style = ($("paintStyle") && $("paintStyle").value) || lookState.paintStyle || image.style;
    var ratio = ($("paintRatio") && $("paintRatio").value) || lookState.paintRatio || image.ratio;
    return { style: style, ratio: ratio };
  }

  function paintSuffix() {
    var choice = currentPaintChoice();
    if (window.AgentLibrary) return AgentLibrary.paintSuffix(choice.style, choice.ratio);
    return "2D 国风水墨动画立绘，墨线勾勒，全身站姿，3:4，山水云雾背景。保持参考图的绘画风格。";
  }

  function applyPaintForm(data) {
    var image = window.AgentLibrary ? AgentLibrary.settings().image : { style: "水墨", ratio: "3:4" };
    var style = (data && data.paintStyle) || image.style;
    var ratio = (data && data.paintRatio) || image.ratio;
    lookState.paintStyle = style;
    lookState.paintRatio = ratio;
    if ($("paintStyle")) $("paintStyle").value = style;
    if ($("paintRatio")) $("paintRatio").value = ratio;
  }

  function characterLibraryName() {
    var el = getElement(lookState.baseId);
    if (el && el.name) return String(el.name).slice(0, 24);
    var desc = (($("lookDesc") && $("lookDesc").value) || lookState.description || "").replace(/\s+/g, " ").trim();
    return desc.slice(0, 12) || "未命名角色";
  }

  function snapshotThumb() {
    return new Promise(function (resolve) {
      var img = $("characterPreview");
      if (!img || !img.naturalWidth) { resolve(""); return; }
      try {
        var canvas = document.createElement("canvas");
        var width = 240;
        var height = Math.max(1, Math.round(img.naturalHeight * (width / img.naturalWidth)));
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      } catch (e) { resolve(""); }
    });
  }

  function queueCharacterLibrary(force) {
    clearTimeout(queueCharacterLibrary.timer);
    queueCharacterLibrary.timer = setTimeout(function () { commitCharacterLibrary(!!force); }, force ? 0 : 500);
  }

  function commitCharacterLibrary(force) {
    if (!window.AgentLibrary) return;
    if (!force && !AgentLibrary.autosave()) return;
    var choice = currentPaintChoice();
    lookState.paintStyle = choice.style;
    lookState.paintRatio = choice.ratio;
    var savedId = lookState.libraryId || "";
    var savedLookId = lookState.lookId || "";
    var savedLookName = lookState.lookName || "";
    var payload = lookPayload();
    var existing = savedId ? AgentLibrary.getCharacter(savedId) : null;
    var novelId = existing ? existing.novelId : (window.__activeNovel || "");
    snapshotThumb().then(function (thumb) {
      var card = AgentLibrary.upsertCharacter({
        id: savedId,
        name: (existing && existing.name) || characterLibraryName(),
        novelId: novelId,
        role: existing ? existing.role : "",
        lookId: savedLookId,
        lookName: savedLookName,
        thumb: thumb,
        imageId: payload.currentId || "",
        look: payload
      });
      if (!card) {
        if (force) setCharStatus("err", "没有存下。请稍后再试，或先清一点本机空间。");
        return;
      }
      if (lookState.libraryId === savedId || (!savedId && !lookState.libraryId)) {
        lookState.libraryId = card.id;
        if (!lookState.lookId) lookState.lookId = (card.looks[0] && card.looks[0].id) || "";
        saveLook({ skipLibrary: true });
      }
      if (force) setCharStatus("ok", "已保存到我的作品。");
      if (window.refreshCast) window.refreshCast();
    });
  }

  function blankElementText() {
    var out = { extra: "" };
    ELEMENT_FIELDS.forEach(function (field) { out[field.key] = ""; });
    return out;
  }

  function readElementFields() {
    if (!$("el-hair")) return;
    lookState.elementText = lookState.elementText || blankElementText();
    ELEMENT_FIELDS.forEach(function (field) {
      var input = $("el-" + field.key);
      lookState.elementText[field.key] = input ? String(input.value || "").trim() : (lookState.elementText[field.key] || "");
    });
    if ($("lookDesc")) lookState.elementText.extra = String($("lookDesc").value || "").trim();
  }

  function appearanceBits() {
    readElementFields();
    var text = lookState.elementText || blankElementText();
    var bits = [];
    ELEMENT_FIELDS.forEach(function (field) {
      var value = String(text[field.key] || "").trim();
      if (value) bits.push(field.label + "：" + value);
    });
    if (String(text.extra || "").trim()) bits.push(String(text.extra).trim());
    if (lookState.keepFace) bits.push("保持同一人物的脸部特征，不要换成另一个人");
    return bits;
  }

  function appearanceText() {
    return appearanceBits().filter(function (bit) { return bit.indexOf("保持同一人物") !== 0; }).join("。");
  }

  function fillElementFields() {
    var text = lookState.elementText || blankElementText();
    ELEMENT_FIELDS.forEach(function (field) {
      var input = $("el-" + field.key);
      if (input) input.value = text[field.key] || "";
    });
    if ($("lookDesc")) $("lookDesc").value = text.extra || "";
  }

  function deriveElementText(data) {
    var source = data && typeof data === "object" ? data : {};
    if (source.elementText && typeof source.elementText === "object" &&
        ("hair" in source.elementText || "extra" in source.elementText)) {
      lookState.elementText = blankElementText();
      ELEMENT_FIELDS.forEach(function (field) {
        lookState.elementText[field.key] = String(source.elementText[field.key] || "");
      });
      lookState.elementText.extra = String(source.elementText.extra || "");
      fillElementFields();
      return;
    }
    var base = getElement(source.baseId || lookState.baseId) || getElement("fire");
    var out = blankElementText();
    ELEMENT_FIELDS.forEach(function (field) {
      var key = field.key;
      var custom = source.partText && String(source.partText[key] || "").trim();
      var pickId = source.partPick && source.partPick[key];
      var picked = pickId && getElement(pickId);
      var fromPick = picked && picked.parts ? String(picked.parts[key] || "").trim() : "";
      var fromBase = !pickId && base && base.parts ? String(base.parts[key] || "").trim() : "";
      out[key] = custom || fromPick || fromBase || "";
    });
    var weapons = normalizeWeapons(source.weapons || lookState.weapons);
    if (weapons.length) {
      var line = weapons.map(function (w) {
        return weaponLabel(w) + "×" + w.count + (PLACE_LABEL[w.placement] || "") + (w.effect ? "，" + w.effect : "");
      }).join("；");
      out.weapon = out.weapon ? (out.weapon + "；" + line) : line;
    }
    var desc = String((source.description != null ? source.description : lookState.description) || "").trim();
    var hairProbe = String(out.hair || "").slice(0, 8);
    if (desc && !(hairProbe && desc.indexOf(hairProbe) >= 0)) out.extra = desc;
    lookState.elementText = out;
    fillElementFields();
  }

  function lookPayload() {
    readElementFields();
    if ($("el-hair") && lookState.elementText) lookState.description = appearanceText();
    return {
      description: lookState.description || "",
      elementText: lookState.elementText ? JSON.parse(JSON.stringify(lookState.elementText)) : null,
      baseId: lookState.baseId,
      partPick: lookState.partPick,
      partText: lookState.partText,
      tint: lookState.tint,
      weapons: normalizeWeapons(lookState.weapons),
      currentId: lookState.currentId || "",
      libraryId: lookState.libraryId || "",
      lookId: lookState.lookId || "",
      keepFace: !!lookState.keepFace,
      paintStyle: lookState.paintStyle || "",
      paintRatio: lookState.paintRatio || "",
      gallery: (lookState.gallery || []).slice(0, 6).map(function (item) {
        return { id: item.id, title: item.title, description: item.description, kind: "image" };
      })
    };
  }

  function saveLook(opts) {
    opts = opts || {};
    var choice = currentPaintChoice();
    if ($("paintStyle")) lookState.paintStyle = choice.style;
    if ($("paintRatio")) lookState.paintRatio = choice.ratio;
    try {
      localStorage.setItem(LS_LOOK, JSON.stringify(lookPayload()));
    } catch (e) {
      lookState.gallery = (lookState.gallery || []).slice(0, 3);
      try { localStorage.setItem(LS_LOOK, JSON.stringify({ description: lookState.description, baseId: lookState.baseId, libraryId: lookState.libraryId || "", gallery: lookState.gallery })); } catch (err) { /* ignore */ }
    }
    if (!opts.skipLibrary) queueCharacterLibrary(false);
  }

  function loadLook() {
    var data = null;
    try {
      var roleId = new URLSearchParams(location.search).get("role") || "";
      if (roleId && window.AgentLibrary) {
        var card = AgentLibrary.getCharacter(roleId);
        if (card && card.look) localStorage.setItem(LS_LOOK, JSON.stringify(card.look));
        else if ($("charStatus")) setCharStatus("warn", "没有找到这个角色，已打开当前形象。");
      }
    } catch (e) { /* ignore a bad query */ }
    try {
      data = JSON.parse(localStorage.getItem(LS_LOOK) || "null");
      if (data && typeof data === "object") {
        if (typeof data.description === "string") lookState.description = data.description;
        if (data.baseId && getElement(data.baseId)) lookState.baseId = data.baseId;
        if (data.partPick && typeof data.partPick === "object") lookState.partPick = data.partPick;
        if (data.partText && typeof data.partText === "object") lookState.partText = data.partText;
        if (data.tint && typeof data.tint === "object") lookState.tint = data.tint;
        if (Array.isArray(data.weapons)) lookState.weapons = normalizeWeapons(data.weapons);
        else if (getElement(lookState.baseId)) lookState.weapons = cloneJson(getElement(lookState.baseId).weapons || []);
        if (Array.isArray(data.gallery)) {
          lookState.gallery = [];
          data.gallery.slice(0, 6).forEach(function (item, index) {
            if (!item || item.kind !== "image" || !item.id) return;
            lookState.gallery.push({
              id: String(item.id).slice(0, 40),
              title: String(item.title || "角色").slice(0, 24),
              description: String(item.description || "").slice(0, 800),
              kind: "image"
            });
          });
          if (data.currentId && lookState.gallery.some(function (item) { return item.id === data.currentId; })) {
            lookState.currentId = data.currentId;
          } else lookState.currentId = "";
        }
        if (typeof data.libraryId === "string") lookState.libraryId = data.libraryId;
        if (typeof data.lookId === "string") lookState.lookId = data.lookId;
        if (data.keepFace) lookState.keepFace = true;
        if (typeof data.paintStyle === "string") lookState.paintStyle = data.paintStyle;
        if (typeof data.paintRatio === "string") lookState.paintRatio = data.paintRatio;
      }
    } catch (e) { /* ignore */ }
    if (!lookState.weapons.length && !localStorage.getItem(LS_LOOK)) {
      var fire = getElement("fire");
      lookState.weapons = cloneJson((fire && fire.weapons) || []);
      lookState.description = composeDescription(fire, lookState.weapons);
    }
    if (lookState.baseId === "fire" && !lookState.painting && !lookState.weapons.length && /双臂横展，双手于腹前结菱形法印，不持兵刃/.test(lookState.description)) {
      var standingFire = getElement("fire");
      lookState.weapons = cloneJson(standingFire.weapons || []);
      lookState.description = composeDescription(standingFire, lookState.weapons);
    }
    deriveElementText(data);
    if (lookState.elementText) lookState.description = appearanceText() || lookState.description;
    applyPaintForm(data);
  }

  function applyKeywords(desc) {
    var text = String(desc || "");
    var hit = false;
    var rules = [
      [/女侠/, "heroine"], [/剑客/, "swordsman"], [/火焰武僧|武僧/, "fire"],
      [/黑暗|暗夜/, "dark"], [/光明|圣光/, "light"], [/雷霆|雷电|闪电/, "thunder"],
      [/冰霜|寒冰|冰雪/, "ice"], [/虚空/, "void"], [/疾风|风之/, "wind"],
      [/金行|庚金/, "metal"], [/木行|青木/, "wood"], [/水行/, "water"],
      [/土行|厚土/, "earth"], [/火行|火焰/, "fire"]
    ];
    for (var i = 0; i < rules.length; i++) {
      if (rules[i][0].test(text)) { lookState.baseId = rules[i][1]; hit = true; break; }
    }
    if (/白发|银发/.test(text)) { lookState.tint.hair = "#f4f1ea"; hit = true; }
    else if (/红发|赤发/.test(text)) { lookState.tint.hair = "#e23b2a"; hit = true; }
    else if (/金头发|金发/.test(text)) { lookState.tint.hair = "#e6c56a"; hit = true; }
    else if (/蓝发|青丝/.test(text)) { lookState.tint.hair = "#1a3a66"; hit = true; }
    else if (/黑发|墨发/.test(text)) { lookState.tint.hair = "#1c1916"; hit = true; }
    if (/青衣/.test(text)) { lookState.tint.cloth = "#1f6f78"; hit = true; }
    if (/红衣|赤袍/.test(text)) { lookState.tint.cloth = "#8d221c"; hit = true; }
    if (/白衣/.test(text)) { lookState.tint.cloth = "#f7f4ec"; hit = true; }
    if (/冰眼|瞳.*冰|眼睛[^，。]{0,4}冰/.test(text)) { lookState.partPick.eyes = "ice"; hit = true; }
    if (/火发|火焰发|头发[^，。]{0,4}火/.test(text)) { lookState.partPick.hair = "fire"; hit = true; }
    if (/空手|无武器|不持兵刃/.test(text)) { lookState.weapons = []; hit = true; return hit; }
    var found = parseWeaponPhrases(text);
    if (found.length) { lookState.weapons = found; hit = true; }
    return hit;
  }

  function parseWeaponPhrases(text) {
    var specs = [
      [/飞剑/, "flysword"], [/双刃/, "dual"], [/拳套/, "gauntlet"], [/弓/, "bow"],
      [/枪|长矛|矛/, "spear"], [/刀/, "saber"], [/扇/, "fan"], [/杖/, "staff"],
      [/葫芦/, "gourd"], [/宝镜|镜子|镜/, "mirror"], [/铃/, "bell"], [/宝塔|塔/, "pagoda"],
      [/珠/, "orb"], [/印章|印/, "seal"], [/琴/, "qin"], [/剑/, "sword"]
    ];
    var countMap = { "1": 1, "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "一": 1, "二": 2, "两": 2, "三": 3, "四": 4, "五": 5, "六": 6 };
    var found = [];
    specs.forEach(function (pair) {
      var m = pair[0].exec(text);
      if (!m || found.length >= 4) return;
      var idx = m.index;
      if (pair[1] === "sword" && text.slice(idx, idx + 2) === "剑客") return;
      var slice = text.slice(Math.max(0, idx - 4), idx);
      var cm = slice.match(/([1-6一二两三四五六])\s*[把柄口个件]?$/);
      var count = cm ? (countMap[cm[1]] || 1) : 1;
      function pick(slice) {
        if (/环绕|轨道|绕身/.test(slice)) return "orbit";
        if (/悬浮|漂浮/.test(slice)) return "float";
        if (/背后|背着|负在/.test(slice)) return "back";
        if (/腰/.test(slice)) return "waist";
        if (/手持|握住|手中/.test(slice)) return "hand";
        return "";
      }
      var placement = pick(text.slice(idx, idx + 8)) || pick(text.slice(Math.max(0, idx - 6), idx)) || defaultPlace(pair[1]);
      found.push({ type: pair[1], count: count, placement: placement, effect: "" });
    });
    return found;
  }

  function optionList(map, current) {
    return Object.keys(map).map(function (key) {
      return '<option value="' + key + '"' + (key === current ? " selected" : "") + ">" + map[key] + "</option>";
    }).join("");
  }

  function renderPresets() {
    var root = $("presetGroups");
    if (!root) return;
    root.textContent = "";
    var elements = allElements();
    GROUP_ORDER.forEach(function (group) {
      var items = elements.filter(function (el) { return (el.group || "custom") === group; });
      if (!items.length && group !== "custom") return;
      var block = document.createElement("div");
      block.className = "preset-block";
      var label = document.createElement("p");
      label.className = "preset-label";
      label.textContent = GROUP_LABEL[group] || group;
      block.appendChild(label);
      var row = document.createElement("div");
      row.className = "seal-row";
      if (!items.length) {
        var empty = document.createElement("p");
        empty.className = "gallery-empty";
        empty.textContent = "还没有自己的预设。";
        block.appendChild(empty);
      }
      items.forEach(function (el) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "seal-btn";
        btn.setAttribute("aria-pressed", el.id === lookState.baseId ? "true" : "false");
        btn.disabled = lookBusy;
        var thumb = presetThumbUrl(el);
        if (thumb) {
          var pic = document.createElement("img");
          pic.className = "seal-thumb";
          pic.src = thumb;
          pic.alt = "";
          pic.width = 40;
          pic.height = 54;
          pic.addEventListener("error", function () {
            var mark = document.createElement("b");
            mark.textContent = (el.seal || el.name || "印").slice(0, 2);
            if (pic.parentNode) pic.parentNode.replaceChild(mark, pic);
          });
          btn.appendChild(pic);
        } else {
          var mark = document.createElement("b");
          mark.textContent = (el.seal || el.name || "印").slice(0, 2);
          btn.appendChild(mark);
        }
        var name = document.createElement("small");
        name.textContent = el.name;
        btn.appendChild(name);
        btn.addEventListener("click", function () { selectElement(el.id); });
        row.appendChild(btn);
      });
      block.appendChild(row);
      root.appendChild(block);
    });
  }

  function renderPartGrid() {
    var root = $("partGrid");
    if (!root) return;
    root.textContent = "";
    var elements = allElements();
    PART_KEYS.forEach(function (key) {
      var card = document.createElement("label");
      card.className = "part-card";
      var title = document.createElement("span");
      title.textContent = PART_LABEL[key];
      var sel = document.createElement("select");
      var opt = document.createElement("option");
      opt.value = "";
      opt.textContent = "跟随基底";
      sel.appendChild(opt);
      elements.forEach(function (el) {
        var o = document.createElement("option");
        o.value = el.id;
        o.textContent = el.name;
        if (lookState.partPick[key] === el.id) o.selected = true;
        sel.appendChild(o);
      });
      var input = document.createElement("input");
      input.type = "text";
      input.placeholder = "或写一句，盖过元素原文";
      input.value = lookState.partText[key] || "";
      sel.addEventListener("change", function () {
        lookState.partPick[key] = sel.value;
        onStructureEdit();
      });
      input.addEventListener("change", function () {
        lookState.partText[key] = input.value;
        onStructureEdit();
      });
      card.appendChild(title);
      card.appendChild(sel);
      card.appendChild(input);
      root.appendChild(card);
    });
  }

  function renderWeaponEditor(root, list, onChange) {
    root.textContent = "";
    list.forEach(function (row, index) {
      var box = document.createElement("div");
      box.className = "weapon-row";
      function addSelect(map, value, fn) {
        var wrap = document.createElement("label");
        var sel = document.createElement("select");
        sel.innerHTML = optionList(map, value);
        sel.addEventListener("change", function () { fn(sel.value); });
        wrap.appendChild(sel);
        box.appendChild(wrap);
      }
      addSelect(WEAPON_LABEL, row.type || "sword", function (v) { row.type = v; onChange(); });
      var countWrap = document.createElement("label");
      var count = document.createElement("input");
      count.type = "number"; count.min = "1"; count.max = "6"; count.value = String(row.count || 1);
      count.addEventListener("change", function () { row.count = parseInt(count.value, 10) || 1; onChange(); });
      countWrap.appendChild(count);
      box.appendChild(countWrap);
      addSelect(PLACE_LABEL, row.placement || "hand", function (v) { row.placement = v; onChange(); });
      var effectWrap = document.createElement("label");
      var effect = document.createElement("input");
      effect.type = "text"; effect.placeholder = "元素效果，例如霜刃"; effect.value = row.effect || "";
      effect.addEventListener("change", function () { row.effect = effect.value; onChange(); });
      effectWrap.appendChild(effect);
      box.appendChild(effectWrap);
      if (row.type === "custom") {
        var custom = document.createElement("input");
        custom.type = "text"; custom.placeholder = "自定义类型"; custom.value = row.custom || "";
        custom.addEventListener("change", function () { row.custom = custom.value; onChange(); });
        box.appendChild(custom);
      }
      var del = document.createElement("button");
      del.type = "button"; del.className = "btn-ghost"; del.textContent = "移除";
      del.addEventListener("click", function () { list.splice(index, 1); onChange(true); });
      box.appendChild(del);
      root.appendChild(box);
    });
  }

  function renderWeaponRows() {
    var root = $("weaponRows");
    if (!root) return;
    renderWeaponEditor(root, lookState.weapons, function () {
      lookState.weapons = normalizeWeapons(lookState.weapons);
      renderWeaponRows();
      onStructureEdit();
    });
  }

  function renderGallery() {
    var root = $("gallery");
    var empty = $("galleryEmpty");
    if (!root) return;
    galleryUrls.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) { /* ignore */ } });
    galleryUrls = [];
    root.textContent = "";
    if (empty) empty.hidden = lookState.gallery.length > 0;
    lookState.gallery.forEach(function (item) {
      var card = document.createElement("div");
      card.className = "gallery-card";
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "gallery-open";
      btn.title = item.title || "恢复";
      var img = document.createElement("img");
      img.alt = item.title || "角色";
      btn.appendChild(img);
      btn.addEventListener("click", function () { restoreGalleryItem(item); });
      var del = document.createElement("button");
      del.type = "button";
      del.className = "gallery-del";
      del.setAttribute("aria-label", "删除这个角色");
      del.title = "删除";
      del.textContent = "✕";
      del.addEventListener("click", function (event) {
        event.stopPropagation();
        deleteGalleryItem(item.id);
      });
      card.appendChild(btn);
      card.appendChild(del);
      root.appendChild(card);
      Seedream.getImage(item.id).then(function (blob) {
        if (!blob || !img.parentNode) return;
        var url = URL.createObjectURL(blob);
        galleryUrls.push(url);
        img.src = url;
      }).catch(function () { /* skip a missing picture */ });
    });
  }

  function renderChrome() {
    renderPresets();
    renderPartGrid();
    renderColorGrid();
    renderWeaponRows();
    renderGallery();
  }

  function onStructureEdit() {

    updateCharacterPreview();
    saveLook();
    if (lookState.painting) {
      setCharStatus("warn", "部位或兵器已改。画面仍是上一张手绘立绘，点「生成角色」会按新设定重画。");
      return;
    }
    var el = getElement(lookState.baseId);
    var name = el ? el.name : "角色";
    setCharStatus("", stockBuiltinPortrait()
      ? "现在是「" + name + "」的水墨立绘。"
      : "「" + name + "」已改用水墨图层拼装。");
    renderParametric();
  }

  function selectElement(id) {

    var el = getElement(id);
    if (!el || lookBusy) return;
    lookState.baseId = el.id;
    lookState.partPick = {};
    lookState.partText = {};
    lookState.tint = {};
    lookState.weapons = cloneJson(el.weapons || []);
    lookState.description = composeDescription(el, lookState.weapons);
    lookState.painting = "";
    lookState.currentId = "";
    if ($("lookDesc")) $("lookDesc").value = lookState.description;
    renderChrome();
    renderParametric();
    saveLook();
    setCharStatus("", stockBuiltinPortrait()
      ? "已换上「" + el.name + "」的水墨立绘。"
      : "已用水墨图层拼出「" + el.name + "」。填写 Seedream 密钥后可生成手绘立绘。");
  }

  function pushGallery(dataUrl, description) {
    var title = String(description || "角色").split("\n")[0].slice(0, 18);
    var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    var dropped = [];
    lookState.gallery.unshift({ id: id, title: title, description: description || "", kind: "image" });
    while (lookState.gallery.length > 6) dropped.push(lookState.gallery.pop().id);
    lookState.currentId = id;
    lookState.painting = dataUrl;
    var blob = Seedream.dataUrlToBlob(dataUrl);
    return Seedream.putImage(id, blob).then(function () {
      return Promise.all(dropped.map(function (oldId) { return Seedream.deleteImage(oldId); }));
    }).catch(function (err) {
      lookState.gallery = lookState.gallery.filter(function (item) { return item.id !== id; });
      if (lookState.currentId === id) lookState.currentId = "";
      throw err;
    });
  }

  function restoreGalleryItem(item) {
    if (!item) return;
    Seedream.getImage(item.id).then(function (blob) {
      if (!blob) { setCharStatus("err", "这张图已经不在本机图库里。"); return; }
      return Seedream.blobToDataUrl(blob).then(function (dataUrl) {
        lookState.currentId = item.id;
        lookState.description = item.description || lookState.description;
        if ($("lookDesc")) $("lookDesc").value = lookState.description;
        showPainting(dataUrl);
        setCharStatus("ok", "已恢复：「" + (item.title || "角色") + "」。");
        saveLook();
      });
    }).catch(function () {
      setCharStatus("err", "这张图读不出来。");
    });
  }

  function resetLookToDefault() {
    var fire = getElement("fire");
    lookState.baseId = "fire";
    lookState.partPick = {};
    lookState.partText = {};
    lookState.tint = {};
    lookState.currentId = "";
    lookState.painting = "";
    lookState.weapons = cloneJson((fire && fire.weapons) || []);
    lookState.libraryId = "";
    lookState.description = fire ? composeDescription(fire, lookState.weapons) : "";
    if ($("lookDesc")) $("lookDesc").value = lookState.description;
    if ($("refineDesc")) $("refineDesc").value = "";
    renderParametric();
  }

  function galleryItemIsCurrent(item) {
    if (!item) return false;
    return !!(lookState.currentId && item.id === lookState.currentId);
  }

  function showNextOrDefault(removedTitle) {
    if (lookState.gallery.length) {
      restoreGalleryItem(lookState.gallery[0]);
      renderGallery();
      setCharStatus("ok", "已删除「" + (removedTitle || "角色") + "」。正在显示：「" + (lookState.gallery[0].title || "角色") + "」。");
      return;
    }
    resetLookToDefault();
    renderChrome();
    saveLook({ skipLibrary: true });
    setCharStatus("ok", "已删除「" + (removedTitle || "角色") + "」。已回到「火」的水墨立绘。");
  }

  function deleteGalleryItem(id) {
    var item = lookState.gallery.filter(function (entry) { return entry.id === id; })[0];
    if (!item) return;
    if (!window.confirm("确定删除这个角色吗？")) return;
    var wasCurrent = galleryItemIsCurrent(item);
    lookState.gallery = lookState.gallery.filter(function (entry) { return entry.id !== id; });
    Seedream.deleteImage(id);
    if (wasCurrent) {
      showNextOrDefault(item.title);
      return;
    }
    renderGallery();
    saveLook();
    setCharStatus("ok", "已删除：「" + (item.title || "角色") + "」。");
  }

  function deleteCurrentCharacter() {
    if (!window.confirm("确定删除当前角色吗？")) return;
    var current = lookState.gallery.filter(galleryItemIsCurrent)[0];
    var title = current ? current.title : "当前角色";
    if (current) lookState.gallery = lookState.gallery.filter(function (entry) { return entry.id !== current.id; });
    if (lookState.gallery.length && (current || lookState.painting)) {
      showNextOrDefault(title);
      return;
    }
    resetLookToDefault();
    renderChrome();
    saveLook({ skipLibrary: true });
    setCharStatus("ok", "已删除当前角色。已回到「火」的水墨立绘。");
  }

  function clearAllGallery() {
    if (!lookState.gallery.length) {
      setCharStatus("warn", "图库已经是空的。");
      return;
    }
    if (!window.confirm("确定清空全部角色吗？此操作不可恢复。")) return;
    var showingSaved = lookState.gallery.some(galleryItemIsCurrent);
    var resetDefault = showingSaved || !!lookState.painting;
    var oldIds = lookState.gallery.map(function (item) { return item.id; });
    lookState.gallery = [];
    lookState.currentId = "";
    oldIds.forEach(function (id) { Seedream.deleteImage(id); });
    if (resetDefault) resetLookToDefault();
    renderChrome();
    saveLook(resetDefault ? { skipLibrary: true } : undefined);
    setCharStatus("ok", "已清空全部角色。");
  }

  var LS_SEEDREAM_KEY = "novel_agent_seedream_key";
  var LS_SEEDREAM_REMEMBER = "novel_agent_seedream_remember";
  var LS_SEEDREAM_MODEL = "novel_agent_seedream_model";
  var LS_SEEDREAM_PROXY = "novel_agent_seedream_proxy";

  function getSeedreamKey() {
    return ($("seedreamKey") && $("seedreamKey").value || "").trim();
  }

  function seedreamModel() {
    var value = ($("seedreamModel") && $("seedreamModel").value || "").trim();
    return value || Seedream.DEFAULT_MODEL;
  }

  function seedreamProxy() {
    var value = ($("seedreamProxy") && $("seedreamProxy").value || "").trim();
    return value || Seedream.DEFAULT_PROXY;
  }

  function persistSeedream() {
    try {
      localStorage.setItem(LS_SEEDREAM_MODEL, seedreamModel());
      var proxy = ($("seedreamProxy") && $("seedreamProxy").value || "").trim();
      if (proxy && proxy !== Seedream.DEFAULT_PROXY) localStorage.setItem(LS_SEEDREAM_PROXY, proxy);
      else localStorage.removeItem(LS_SEEDREAM_PROXY);
      if ($("rememberSeedream") && $("rememberSeedream").checked && getSeedreamKey()) {
        localStorage.setItem(LS_SEEDREAM_REMEMBER, "1");
        localStorage.setItem(LS_SEEDREAM_KEY, getSeedreamKey());
      } else {
        localStorage.setItem(LS_SEEDREAM_REMEMBER, "0");
        localStorage.removeItem(LS_SEEDREAM_KEY);
      }
    } catch (e) { /* ignore */ }
  }

  function loadSeedreamSettings() {
    if (!$("seedreamKey")) return;
    try {
      var remember = localStorage.getItem(LS_SEEDREAM_REMEMBER) === "1";
      $("rememberSeedream").checked = remember;
      if (remember) $("seedreamKey").value = localStorage.getItem(LS_SEEDREAM_KEY) || "";
      $("seedreamModel").value = localStorage.getItem(LS_SEEDREAM_MODEL) || Seedream.DEFAULT_MODEL;
      $("seedreamProxy").value = localStorage.getItem(LS_SEEDREAM_PROXY) || Seedream.DEFAULT_PROXY;
    } catch (e) {
      $("seedreamModel").value = Seedream.DEFAULT_MODEL;
      $("seedreamProxy").value = Seedream.DEFAULT_PROXY;
    }
  }

  function buildPaintPrompt(changeNote) {
    var bits = appearanceBits();
    if (!bits.length) bits.push("一位原创角色，全身站姿");
    var change = changeNote ? "按此修改上一张图，保持同一个人：" + String(changeNote).slice(0, 80) : "";
    var suffix = paintSuffix();
    var body = bits.join("。");
    if (body.length > 700) body = body.slice(0, 700);
    return body + "。" + (change ? change + "。" : "") + suffix;
  }

  function referencePortraitIds() {
    var ids = [];
    function add(id) {
      if (!id || !PORTRAIT_IDS[id] || !isBuiltin(id) || ids.indexOf(id) >= 0) return;
      ids.push(id);
    }
    add(lookState.baseId);
    var parts = resolveParts();
    add(parts.hair && parts.hair.elementId);
    if (ids.length < 2) add(parts.clothing && parts.clothing.elementId);
    if (ids.length < 2) add(parts.aura && parts.aura.elementId);
    if (!ids.length) add("fire");
    return ids.slice(0, 2);
  }

  function loadReferenceImages() {
    return Promise.all(referencePortraitIds().map(function (id) {
      return Seedream.jpegDataUrlFromUrl("portraits/" + id + ".webp");
    }));
  }

  async function maybePolishPrompt(prompt) {
    if (!getKey()) return prompt;
    try {
      var text = await chat({
        messages: [
          { role: "system", content: "你只润色图像提示词。保留全部具体设定和颜色代码。输出一段不超过 220 字的简体中文，不要解释，不要 Markdown。" },
          { role: "user", content: prompt }
        ],
        temperature: 0.3,
        maxTokens: 400,
        jsonMode: false,
        stream: false
      });
      var cleaned = String(text || "").replace(/```/g, "").trim();
      if (!cleaned) return prompt;
      var suffix = paintSuffix();
      var choice = currentPaintChoice();
      if (cleaned.indexOf(choice.style) < 0) cleaned += "。" + suffix;
      return cleaned.slice(0, 500);
    } catch (e) {
      return prompt;
    }
  }

  async function mapLookWithDeepSeek(desc) {
    var raw = await chat({
      messages: [
        { role: "system", content: "你根据角色描述挑选水墨拼装参数。只输出 JSON。baseId 和 partPick 的值只能是：fire metal wood water earth dark light thunder ice wind void swordsman heroine。weapons.type 只能是 sword saber spear fan bow staff gauntlet dual gourd mirror bell pagoda orb seal qin flysword。placement 只能是 hand back waist float orbit。颜色是 #rrggbb。" },
        { role: "user", content: "描述：" + desc + "\n输出 {\"baseId\":\"fire\",\"partPick\":{\"hair\":\"\"},\"tint\":{\"hair\":\"#000000\"},\"weapons\":[{\"type\":\"sword\",\"count\":1,\"placement\":\"hand\",\"effect\":\"\"}]}" }
      ],
      temperature: 0.2,
      maxTokens: 500,
      jsonMode: true,
      stream: false
    });
    var data = extractJson(raw);
    if (data.baseId && getElement(data.baseId)) lookState.baseId = data.baseId;
    if (data.partPick && typeof data.partPick === "object") {
      lookState.partPick = {};
      PART_KEYS.forEach(function (key) {
        var id = data.partPick[key];
        if (id && getElement(id)) lookState.partPick[key] = id;
      });
    }
    if (data.tint && typeof data.tint === "object") {
      lookState.tint = {};
      Object.keys(data.tint).forEach(function (key) {
        if (key === "eye") return;
        var hex = validHex(data.tint[key]);
        if (hex) lookState.tint[key] = hex.toLowerCase();
      });
    }
    if (Array.isArray(data.weapons)) lookState.weapons = normalizeWeapons(data.weapons);
  }

  async function fallbackCompose(desc) {
    var matched = applyKeywords(desc);
    if (getKey()) {
      setCharStatus("run", "正在请 DeepSeek 对照描述挑选部位…");
      try {
        await mapLookWithDeepSeek(desc);
        matched = true;
      } catch (e) {
        if (!matched) {
          setCharStatus("err", ((e && e.message) || "部位没有选出来。") + " 填写 Seedream 密钥后可直接画手绘立绘。");
          return;
        }
      }
    } else if (!matched) {
      setCharStatus("warn", "未填写 Seedream 密钥，已保留当前形象。水墨拼装只认得五行、黑暗、光明、雷、冰、风、虚空和兵器。填写 Seedream 密钥可按描述画手绘立绘。");
      return;
    }
    lookState.painting = "";
    lookState.currentId = "";
    renderChrome();
    renderParametric();
    saveLook();
    var name = (getElement(lookState.baseId) || {}).name || "角色";
    setCharStatus("warn", "未填写 Seedream 密钥，已用水墨图层拼出「" + name + "」。填写密钥后可生成手绘立绘。");
  }

  async function requestSeedream(prompt, images) {
    var body = {
      model: seedreamModel(),
      prompt: prompt,
      size: window.AgentLibrary ? AgentLibrary.paintSize(currentPaintChoice().ratio) : Seedream.SIZE,
      response_format: "b64_json",
      output_format: "png",
      watermark: false
    };
    if (images && images.length === 1) body.image = images[0];
    else if (images && images.length > 1) body.image = images;
    return Seedream.request(seedreamProxy(), getSeedreamKey(), body);
  }

  function setLookBusy(busy) {
    lookBusy = busy;
    if ($("btnLook")) $("btnLook").disabled = busy;
    if ($("btnRefine")) $("btnRefine").disabled = busy;
    renderPresets();
  }

  async function generateCharacter() {
    if (lookBusy) return;
    var desc = ($("lookDesc") && $("lookDesc").value.trim()) || lookState.description || "";
    if (!desc) {
      setCharStatus("err", "请先写下外观，或点一个元素印章。");
      if ($("lookDesc")) $("lookDesc").focus();
      return;
    }
    lookState.description = desc;
    persistSeedream();
    if (!getSeedreamKey()) {
      setCharStatus("err", "请先填写 Seedream API Key。");
      if ($("seedreamKey")) $("seedreamKey").focus();
      return;
    }
    setLookBusy(true);
    setCharStatus("run", "正在请 Seedream 绘制手绘立绘…");
    try {
      var prompt = await maybePolishPrompt(buildPaintPrompt(""));
      setCharStatus("run", "正在载入参考立绘…");
      var refs = await loadReferenceImages();
      if (lookState.keepFace && lookState.faceRef) refs = [lookState.faceRef];
      setCharStatus("run", "正在绘制手绘立绘…");
      var dataUrl = await requestSeedream(prompt, refs);
      showPainting(dataUrl);
      setCharStatus("ok", "已生成手绘立绘。这张图会当作主角样子留在本机。");
      try {
        await pushGallery(dataUrl, lookState.description);
        renderGallery();
        saveLook();
      } catch (err) {
        setCharStatus("warn", "立绘已画出，但没有存进本机图库。");
      }
    } catch (e) {
      setCharStatus("err", (e && e.message) || "绘制失败。");
    } finally {
      setLookBusy(false);
    }
  }

  async function refineCharacter() {
    if (lookBusy) return;
    var note = ($("refineDesc") && $("refineDesc").value.trim()) || "";
    if (!note) { setCharStatus("err", "先写下要改的地方。"); return; }
    if (!getSeedreamKey()) { setCharStatus("err", "按修改重画需要 Seedream API Key。"); return; }
    if (!lookState.painting) { setCharStatus("err", "还没有手绘立绘。请先点「生成角色」。"); return; }
    persistSeedream();
    setLookBusy(true);
    setCharStatus("run", "正在按修改意见重画…");
    try {
      var prompt = buildPaintPrompt(note);
      var dataUrl = await requestSeedream(prompt, [lookState.painting]);
      var desc = (($("lookDesc") && $("lookDesc").value.trim()) || lookState.description) + "\n修改：" + note;
      lookState.description = desc.slice(0, 800);
      if ($("lookDesc")) $("lookDesc").value = lookState.description;
      showPainting(dataUrl);
      setCharStatus("ok", "已按修改重画。");
      try {
        await pushGallery(dataUrl, lookState.description);
        renderGallery();
        saveLook();
      } catch (err) {
        setCharStatus("warn", "已按修改重画，但没有存进本机图库。");
      }
    } catch (e) {
      setCharStatus("err", ((e && e.message) || "修改失败") + " 仍保留上一张图。");
    } finally {
      setLookBusy(false);
    }
  }


  function extractSvg(text) {
    var raw = String(text || "");
    var start = raw.search(/<svg[\s>]/i);
    var end = raw.toLowerCase().lastIndexOf("</svg>");
    if (start < 0 || end < start) throw new Error("模型没有返回 SVG。");
    return raw.slice(start, end + 6);
  }

  var SVG_TAGS = {
    svg: 1, g: 1, path: 1, rect: 1, circle: 1, ellipse: 1, line: 1, polyline: 1, polygon: 1,
    text: 1, tspan: 1, defs: 1, lineargradient: 1, radialgradient: 1, stop: 1,
    animate: 1, animatetransform: 1,
    filter: 1, fegaussianblur: 1, feoffset: 1, femerge: 1, femergenode: 1, feflood: 1,
    fecomposite: 1, fecolormatrix: 1, feturbulence: 1, fedisplacementmap: 1, femorphology: 1,
    title: 1, desc: 1, clippath: 1, mask: 1, use: 1
  };

  function sanitizeSvg(input) {
    var raw = String(input || "").trim();
    if (raw.length > 80000) throw new Error("SVG 太大。");
    if (/<script/i.test(raw) && raw.length < 20) throw new Error("SVG 无效。");
    var doc = new DOMParser().parseFromString(raw, "image/svg+xml");
    if (doc.querySelector("parsererror")) throw new Error("SVG 无法解析。");
    var root = doc.documentElement;
    if (!root || String(root.localName).toLowerCase() !== "svg") throw new Error("根节点不是 SVG。");
    cleanSvgNode(root);
    if (/<script|foreignobject|javascript:/i.test(new XMLSerializer().serializeToString(root))) {
      throw new Error("SVG 含有不允许的内容。");
    }
    var shapes = root.querySelectorAll("path,circle,rect,ellipse,polygon,polyline,line,text");
    if (!shapes.length) throw new Error("SVG 里没有可绘制的形状。");
    stripSvgAttrs(root);
    if (!root.getAttribute("viewBox")) root.setAttribute("viewBox", "0 0 600 800");
    root.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    root.removeAttribute("width");
    root.removeAttribute("height");
    var serialized = new XMLSerializer().serializeToString(root);
    if (serialized.length > 60000) throw new Error("清理后的 SVG 仍然太大。");
    return serialized;
  }

  function stripSvgAttrs(el) {
    var tag = String(el.localName || "").toLowerCase();
    Array.prototype.slice.call(el.attributes || []).forEach(function (attr) {
      if (!keepSvgAttr(tag, attr)) el.removeAttribute(attr.name);
    });
  }

  function cleanSvgNode(node) {
    var kids = Array.prototype.slice.call(node.childNodes || []);
    kids.forEach(function (child) {
      if (child.nodeType === 3 || child.nodeType === 4) return;
      if (child.nodeType !== 1) { child.parentNode.removeChild(child); return; }
      var tag = String(child.localName || "").toLowerCase();
      if (!SVG_TAGS[tag]) { child.parentNode.removeChild(child); return; }
      stripSvgAttrs(child);
      if (tag === "use") {
        var href = child.getAttribute("href") || child.getAttribute("xlink:href") || "";
        if (href.charAt(0) !== "#") { child.parentNode.removeChild(child); return; }
      }
      cleanSvgNode(child);
    });
  }

  function keepSvgAttr(tag, attr) {
    var name = String(attr.localName || attr.name || "").toLowerCase();
    var value = String(attr.value || "");
    if (name.indexOf("on") === 0) return false;
    if (name === "style") {
      if (/url\s*\(/i.test(value) && !/url\s*\(\s*['"]?#/i.test(value)) return false;
      if (/javascript:|expression\s*\(|@import|behavior\s*:/i.test(value)) return false;
      return value.length <= 500;
    }
    if (name === "href" || name === "xlink:href") {
      if (value.charAt(0) !== "#") return false;
      return value.length < 80;
    }
    var ok = {
      id: 1, class: 1, transform: 1, fill: 1, stroke: 1, "stroke-width": 1, "stroke-linecap": 1,
      "stroke-linejoin": 1, "stroke-dasharray": 1, "stroke-dashoffset": 1, opacity: 1,
      "fill-opacity": 1, "stroke-opacity": 1, d: 1, cx: 1, cy: 1, r: 1, rx: 1, ry: 1,
      x: 1, y: 1, x1: 1, y1: 1, x2: 1, y2: 1, width: 1, height: 1, points: 1, viewbox: 1,
      preserveaspectratio: 1, offset: 1, "stop-color": 1, "stop-opacity": 1, gradientunits: 1,
      gradienttransform: 1, stddeviation: 1, dx: 1, dy: 1, in: 1, in2: 1, result: 1,
      mode: 1, values: 1, type: 1, "flood-color": 1, "flood-opacity": 1, operator: 1,
      k1: 1, k2: 1, k3: 1, k4: 1, scale: 1, basefrequency: 1, numoctaves: 1, seed: 1,
      stitchtiles: 1, "font-size": 1, "font-family": 1, "text-anchor": 1, "dominant-baseline": 1,
      "letter-spacing": 1, "clip-path": 1, mask: 1, filter: 1, xmlns: 1, "xmlns:xlink": 1,
      fx: 1, fy: 1, fr: 1, spreadmethod: 1, attributename: 1, repeatcount: 1, dur: 1,
      from: 1, to: 1, begin: 1, fill: 1
    };
    if (name === "fill" && /url\s*\(\s*['"]?(?!#)/i.test(value)) return false;
    if ((name === "filter" || name === "clip-path" || name === "mask") && value && value.charAt(0) !== "u" && value.indexOf("url(#") !== 0) {
      if (value.indexOf("url(#") !== 0) return false;
    }
    return !!ok[name];
  }

  function releaseSvgPreview() {
    if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = ""; }
  }

  function updateCharacterPreview() {
    var img = $("characterPreview");
    if (!img) return;
    var el = getElement(lookState.baseId);
    var name = el ? el.name : "角色";
    if ($("previewName")) $("previewName").textContent = name + " · 国风立绘";
    var generated = !!lookState.painting;
    var portrait = stockBuiltinPortrait();
    if (portrait) {
      releaseSvgPreview();
      if (img.getAttribute("data-portrait") !== portrait) {
        img.setAttribute("data-portrait", portrait);
        img.src = portrait;
      }
      img.style.visibility = "";
      img.alt = name + " · 水墨立绘";
      if ($("previewMode")) $("previewMode").textContent = "水墨立绘";
      if ($("previewNote")) $("previewNote").textContent = "手绘水墨全身立绘。改部位、兵器或配色后，改用同一套水墨图层拼装。";
      return;
    }
    if (generated) {
      releaseSvgPreview();
      if (img.getAttribute("data-portrait") !== lookState.painting) {
        img.setAttribute("data-portrait", lookState.painting);
        img.src = lookState.painting;
      }
      img.style.visibility = "";
      img.alt = name + " · 手绘立绘";
      if ($("previewMode")) $("previewMode").textContent = "手绘立绘";
      if ($("previewNote")) $("previewNote").textContent = "Seedream 手绘全身立绘。改部位后点「生成角色」会按新设定重画；「按修改重画」会带着这张图继续改。";
      return;
    }
    if (composedUrl) {
      releaseSvgPreview();
      if (img.getAttribute("data-portrait") !== composedUrl) {
        img.setAttribute("data-portrait", composedUrl);
        img.src = composedUrl;
      }
      img.style.visibility = "";
      img.alt = name + " · 水墨拼装";
      if ($("previewMode")) $("previewMode").textContent = "水墨拼装";
      if ($("previewNote")) $("previewNote").textContent = "水墨图层拼装。发色、衣服和甲胄为叠色，肤色与内衬按色相混合，光环与特效按颜色填充。瞳色暂不支持着色。";
      return;
    }
    if ($("previewMode")) $("previewMode").textContent = "水墨拼装";
    if ($("previewNote")) $("previewNote").textContent = "正在叠上水墨图层…";
  }

  function downloadBlob(filename, blob) {
    var a = document.createElement("a");
    var obj = URL.createObjectURL(blob);
    a.href = obj;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(obj); }, 1500);
  }

  function exportBuiltinPortrait(kind) {
    var url = stockBuiltinPortrait();
    if (!url) return false;
    var img = new Image();
    img.onload = function () {
      var canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || 768;
      canvas.height = img.naturalHeight || 1024;
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      if (kind === "png") {
        canvas.toBlob(function (out) {
          if (!out) { setCharStatus("err", "无法导出这张立绘。"); return; }
          downloadBlob("角色.png", out);
        }, "image/png");
        return;
      }
      var data = canvas.toDataURL("image/png");
      var w = canvas.width;
      var h = canvas.height;
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '"><image href="' + data + '" xlink:href="' + data + '" width="' + w + '" height="' + h + '"/></svg>';
      downloadFile("角色.svg", svg, "image/svg+xml");
    };
    img.onerror = function () {
      setCharStatus("err", "立绘没有载入，已改下载拼装图。");
      exportComposed(kind);
    };
    img.src = url;
    return true;
  }

  function exportComposed(kind) {
    if (!composedCanvas) {
      setCharStatus("err", "拼装图还没准备好。");
      return;
    }
    if (kind === "png") {
      composedCanvas.toBlob(function (out) {
        if (!out) { setCharStatus("err", "无法导出 PNG。"); return; }
        downloadBlob("角色.png", out);
      }, "image/png");
      return;
    }
    var data = composedCanvas.toDataURL("image/png");
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 768 1024" width="768" height="1024"><image href="' + data + '" xlink:href="' + data + '" width="768" height="1024"/></svg>';
    downloadFile("角色.svg", svg, "image/svg+xml");
  }

  function paintingPngBlob() {
    return new Promise(function (resolve, reject) {
      if (!lookState.painting) { reject(new Error("没有手绘立绘。")); return; }
      var img = new Image();
      img.onload = function () {
        var canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || 1344;
        canvas.height = img.naturalHeight || 1792;
        canvas.getContext("2d").drawImage(img, 0, 0);
        canvas.toBlob(function (blob) {
          if (!blob) reject(new Error("无法导出 PNG。"));
          else resolve({ blob: blob, width: canvas.width, height: canvas.height, dataUrl: canvas.toDataURL("image/png") });
        }, "image/png");
      };
      img.onerror = function () { reject(new Error("手绘立绘读不出来。")); };
      img.src = lookState.painting;
    });
  }

  function downloadSvgFile() {
    if (lookState.painting) {
      paintingPngBlob().then(function (painted) {
        var w = painted.width;
        var h = painted.height;
        var svg = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '"><image href="' + painted.dataUrl + '" xlink:href="' + painted.dataUrl + '" width="' + w + '" height="' + h + '"/></svg>';
        downloadFile("角色.svg", svg, "image/svg+xml");
      }).catch(function (e) { setCharStatus("err", e.message || "无法导出。"); });
      return;
    }
    if (exportBuiltinPortrait("svg")) return;
    exportComposed("svg");
  }

  function downloadPngFile() {
    if (lookState.painting) {
      paintingPngBlob().then(function (painted) {
        downloadBlob("角色.png", painted.blob);
      }).catch(function (e) { setCharStatus("err", e.message || "无法导出 PNG。"); });
      return;
    }
    if (exportBuiltinPortrait("png")) return;
    exportComposed("png");
  }

  function rasterizeSvgDownload(text) {
    if (!text) return;
    var blob = new Blob([text], { type: "image/svg+xml;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var img = new Image();
    img.onload = function () {
      var canvas = document.createElement("canvas");
      var doc = new DOMParser().parseFromString(text, "image/svg+xml");
      var bounds = (doc.documentElement.getAttribute("viewBox") || "0 0 600 800").trim().split(/[ ,]+/).map(Number);
      var width = bounds[2] > 0 ? bounds[2] : 400;
      var height = bounds[3] > 0 ? bounds[3] : 560;
      var scale = 1200 / Math.max(width, height);
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      var ctx = canvas.getContext("2d");
      ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--hero-bg") || "#120c0a";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(function (out) {
        if (!out) { setCharStatus("err", "无法导出 PNG。"); return; }
        var a = document.createElement("a");
        var obj = URL.createObjectURL(out);
        a.href = obj; a.download = "角色.png";
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(obj); }, 1000);
      }, "image/png");
      URL.revokeObjectURL(url);
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      setCharStatus("err", "这张图无法转成 PNG。可以先下载 SVG。");
    };
    img.src = url;
  }

  function bindEditorWeapons() {
    renderWeaponEditor($("elWeaponRows"), editingWeapons, function () {
      editingWeapons = normalizeWeapons(editingWeapons);
      bindEditorWeapons();
    });
  }

  function openElementEditor(id) {
    var source = id ? getElement(id) : null;
    var dialog = $("elementDialog");
    editingId = source ? source.id : "";
    var blank = source || {
      id: "", name: "", seal: "新", seals: "", group: "custom", builtin: false,
      palette: cloneJson(getElement("fire").palette),
      motifs: cloneJson(getElement("fire").motifs),
      parts: emptyParts(), weapons: []
    };
    $("elementDialogTitle").textContent = source ? ("编辑「" + source.name + "」") : "新增预设";
    $("elName").value = blank.name || "";
    $("elSeal").value = blank.seal || "";
    $("elSeals").value = blank.seals || "";
    var colors = $("elColors");
    colors.textContent = "";
    COLOR_FIELDS.forEach(function (pair) {
      var label = document.createElement("label");
      var eye = pair[0] === "eye";
      label.textContent = eye ? "瞳色（暂不支持）" : pair[1];
      var input = document.createElement("input");
      input.type = "color";
      input.dataset.key = pair[0];
      input.value = (validHex(blank.palette[pair[0]]) || "#888888").toLowerCase();
      if (eye) {
        input.disabled = true;
        input.title = "拼装图层不支持瞳色";
      }
      label.appendChild(input);
      colors.appendChild(label);
    });
    var parts = $("elParts");
    parts.textContent = "";
    PART_KEYS.forEach(function (key) {
      var label = document.createElement("label");
      label.className = "field-block";
      var span = document.createElement("span");
      span.textContent = PART_LABEL[key];
      var area = document.createElement("textarea");
      area.dataset.part = key;
      area.rows = 2;
      area.value = (blank.parts && blank.parts[key]) || "";
      label.appendChild(span);
      label.appendChild(area);
      parts.appendChild(label);
    });
    editingWeapons = cloneJson(blank.weapons || []);
    bindEditorWeapons();
    $("elDelete").hidden = !source || !!source.builtin || isBuiltin(source.id);
    $("elReset").hidden = !source || !isBuiltin(source.id);
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute("open", "open");
  }

  function readEditorElement() {
    var palette = {};
    COLOR_FIELDS.forEach(function (pair) {
      var input = $("elColors").querySelector('[data-key="' + pair[0] + '"]');
      palette[pair[0]] = validHex(input && input.value) || "#888888";
    });
    palette.mountain = shadeHex(palette.bg, 36);
    palette.qi = palette.aura;
    var parts = {};
    PART_KEYS.forEach(function (key) {
      var area = $("elParts").querySelector('[data-part="' + key + '"]');
      parts[key] = String(area && area.value || "").slice(0, 200);
    });
    var existing = editingId ? getElement(editingId) : null;
    var id = existing ? existing.id : ("c" + Date.now().toString(36));
    return {
      id: id,
      name: ($("elName").value || "未名").trim().slice(0, 12),
      seal: ($("elSeal").value || "印").trim().slice(0, 2),
      seals: Array.from($("elSeals").value || "").slice(0, 5).join(""),
      group: existing ? (existing.group || "custom") : "custom",
      builtin: existing ? !!existing.builtin : false,
      palette: palette,
      motifs: existing && existing.motifs ? cloneJson(existing.motifs) : cloneJson(getElement("fire").motifs),
      parts: parts,
      weapons: normalizeWeapons(editingWeapons)
    };
  }

  function saveEditor(event) {
    if (event) event.preventDefault();
    var el = readEditorElement();
    if (isBuiltin(el.id)) elementStore.overrides[el.id] = el;
    else {
      var idx = -1;
      elementStore.custom.forEach(function (item, i) { if (item.id === el.id) idx = i; });
      if (idx >= 0) elementStore.custom[idx] = el;
      else elementStore.custom.push(el);
    }
    saveElementStore();
    closeEditor();
    if (lookState.baseId === el.id) selectElement(el.id);
    else renderChrome();
  }

  function closeEditor() {
    var dialog = $("elementDialog");
    if (dialog.close) dialog.close();
    else dialog.removeAttribute("open");
  }

  function bootLook() {
    loadElementStore();
    loadLook();
    loadSeedreamSettings();
    renderChrome();
    if (lookState.currentId) {
      Seedream.getImage(lookState.currentId).then(function (blob) {
        if (!blob) { renderParametric(); return; }
        return Seedream.blobToDataUrl(blob).then(function (dataUrl) { showPainting(dataUrl); });
      }).catch(function () { renderParametric(); });
    } else {
      if (!stockBuiltinPortrait()) {
        if ($("heroPortrait")) $("heroPortrait").hidden = true;
        if ($("characterPreview")) $("characterPreview").style.visibility = "hidden";
      }
      renderParametric();
    }
    var scheduleIdle = window.requestIdleCallback || function (fn) { setTimeout(fn, 700); };
    if (!(navigator.connection && navigator.connection.saveData)) {
      scheduleIdle(function () {
        if (window.InkCompose) InkCompose.prefetch(buildComposeSpec());
      });
    }
    $("btnLook").addEventListener("click", function () { generateCharacter(); });
    $("btnRefine").addEventListener("click", function () { refineCharacter(); });
    ELEMENT_FIELDS.forEach(function (field) {
      var input = $("el-" + field.key);
      if (!input) return;
      input.addEventListener("input", function () { saveLook(); });
    });
    if ($("btnAddWeapon")) $("btnAddWeapon").addEventListener("click", function () {
      lookState.weapons.push({ type: "sword", count: 1, placement: "hand", effect: "" });
      renderWeaponRows();
      onStructureEdit();
    });
    $("btnDlSvg").addEventListener("click", downloadSvgFile);
    $("btnDlPng").addEventListener("click", downloadPngFile);
    $("btnDeleteCurrent").addEventListener("click", deleteCurrentCharacter);
    $("btnClearGallery").addEventListener("click", clearAllGallery);
    if (window.CastBoard && $("novelRail")) {
      CastBoard.boot({
        lookState: lookState,
        loadLook: loadLook,
        renderChrome: renderChrome,
        renderParametric: renderParametric,
        showPainting: showPainting,
        generateCharacter: generateCharacter,
        setCharStatus: setCharStatus,
        getSeedreamKey: getSeedreamKey,
        commitCharacterLibrary: commitCharacterLibrary
      });
    }
    if ($("lookDesc")) $("lookDesc").addEventListener("input", function () { saveLook(); });
    if ($("btnSaveRole")) $("btnSaveRole").addEventListener("click", function () { commitCharacterLibrary(true); });
    ["paintStyle", "paintRatio"].forEach(function (id) {
      if ($(id)) $(id).addEventListener("change", saveLook);
    });
    ["seedreamKey", "seedreamModel", "seedreamProxy"].forEach(function (id) {
      if ($(id)) $(id).addEventListener("change", persistSeedream);
    });
    if ($("rememberSeedream")) $("rememberSeedream").addEventListener("change", persistSeedream);
    if ($("btnEditPreset")) $("btnEditPreset").addEventListener("click", function () { openElementEditor(lookState.baseId); });
    if ($("btnEditPreset")) {
    $("btnNewPreset").addEventListener("click", function () { editingId = ""; openElementEditor(""); });
    $("btnDupPreset").addEventListener("click", function () {
      var src = getElement(lookState.baseId);
      if (!src) return;
      var copy = cloneJson(src);
      copy.id = "c" + Date.now().toString(36);
      copy.name = src.name + "副本";
      copy.group = "custom";
      copy.builtin = false;
      elementStore.custom.push(copy);
      saveElementStore();
      renderChrome();
    });
    $("btnExportPreset").addEventListener("click", function () {
      downloadFile("元素预设.json", JSON.stringify(elementStore, null, 2), "application/json");
    });
    $("btnImportPreset").addEventListener("click", function () { $("importFile").click(); });
    $("importFile").addEventListener("change", function () {
      var file = $("importFile").files && $("importFile").files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(String(reader.result || ""));
          var incoming = Array.isArray(data) ? { custom: data } : data;
          (incoming.custom || []).forEach(function (el) {
            if (!validElement(el) || isBuiltin(el.id)) return;
            elementStore.custom = elementStore.custom.filter(function (item) { return item.id !== el.id; });
            el.group = "custom";
            el.builtin = false;
            elementStore.custom.push(el);
          });
          if (incoming.overrides) {
            Object.keys(incoming.overrides).forEach(function (id) {
              if (isBuiltin(id) && validElement(incoming.overrides[id])) elementStore.overrides[id] = incoming.overrides[id];
            });
          }
          saveElementStore();
          renderChrome();
          setCharStatus("ok", "已导入元素预设。");
        } catch (e) {
          setCharStatus("err", "这个 JSON 读不了。");
        }
      };
      reader.readAsText(file);
      $("importFile").value = "";
    });
    $("elementForm").addEventListener("submit", saveEditor);
    $("elCancel").addEventListener("click", closeEditor);
    $("elAddWeapon").addEventListener("click", function () {
      editingWeapons.push({ type: "sword", count: 1, placement: "hand", effect: "" });
      bindEditorWeapons();
    });
    $("elDuplicate").addEventListener("click", function () {
      var el = readEditorElement();
      el.id = "c" + Date.now().toString(36);
      el.name = (el.name || "副本") + "副本";
      el.group = "custom";
      el.builtin = false;
      elementStore.custom.push(el);
      saveElementStore();
      closeEditor();
      renderChrome();
    });
    $("elDelete").addEventListener("click", function () {
      if (!editingId || isBuiltin(editingId)) return;
      if (!window.confirm("删除这个自建预设？")) return;
      elementStore.custom = elementStore.custom.filter(function (el) { return el.id !== editingId; });
      saveElementStore();
      if (lookState.baseId === editingId) lookState.baseId = "fire";
      closeEditor();
      renderChrome();
      renderParametric();
    });
    $("elReset").addEventListener("click", function () {
      if (!editingId || !isBuiltin(editingId)) return;
      delete elementStore.overrides[editingId];
      saveElementStore();
      closeEditor();
      if (lookState.baseId === editingId) selectElement(editingId);
      else renderChrome();
    });
    }
  }


  /* =========================================================================
   * API
   * ========================================================================= */

  function parseApiError(status, body) {
    var msg = "";
    var code = "";
    try {
      var j = JSON.parse(body);
      var err = j.error || {};
      msg = err.message || j.message || "";
      code = err.code || err.type || "";
    } catch (e) { /* ignore */ }
    var blob = (msg + " " + code).toLowerCase();
    if (status === 401 || /invalid.*key|authentication|unauthorized|api key/.test(blob)) {
      return new ApiError("密钥错误：API Key 无效或已过期，请检查后重试。", "key");
    }
    if (status === 402 || /insufficient|balance|quota|欠费|余额不足/.test(blob)) {
      return new ApiError("余额不足：当前 DeepSeek 账户额度已用完，请充值后再试。", "balance");
    }
    if (status === 429) {
      return new ApiError("请求过于频繁，请稍后再试。", "rate");
    }
    var short = msg ? "：" + String(msg).slice(0, 180) : "。";
    return new ApiError("接口错误（HTTP " + status + "）" + short, "http");
  }

  async function readSSE(res, onDelta) {
    if (!res.body || !res.body.getReader) {
      var raw = await res.text();
      var data = JSON.parse(raw);
      var content = (((data.choices || [])[0] || {}).message || {}).content || "";
      if (onDelta) onDelta(content);
      return content;
    }
    var reader = res.body.getReader();
    var decoder = new TextDecoder("utf-8");
    var buf = "";
    var content = "";
    while (true) {
      var chunk = await reader.read();
      if (chunk.done) break;
      buf += decoder.decode(chunk.value, { stream: true });
      var parts = buf.split("\n");
      buf = parts.pop();
      for (var i = 0; i < parts.length; i++) {
        var line = parts[i].trim();
        if (line.indexOf("data:") !== 0) continue;
        var dataLine = line.slice(5).trim();
        if (!dataLine || dataLine === "[DONE]") continue;
        try {
          var json = JSON.parse(dataLine);
          var delta = ((((json.choices || [])[0] || {}).delta) || {}).content || "";
          if (delta) {
            content += delta;
            if (onDelta) onDelta(content);
          }
        } catch (e) { /* 不完整行忽略 */ }
      }
    }
    return content;
  }

  async function chat(opts) {
    var key = getKey();
    if (!key) throw new ApiError("请先填写 DeepSeek API Key。", "key");
    var messages = opts.messages;
    var temperature = opts.temperature;
    var maxTokens = opts.maxTokens;
    var jsonMode = opts.jsonMode;
    var onDelta = opts.onDelta;
    var signal = opts.signal;
    var useStream = opts.stream !== false;

    var payload = {
      model: MODEL,
      messages: messages,
      temperature: temperature,
      max_tokens: maxTokens,
      stream: useStream
    };
    if (jsonMode) payload.response_format = { type: "json_object" };

    var lastErr = null;
    for (var attempt = 0; attempt < 3; attempt++) {
      if (signal && signal.aborted) {
        throw Object.assign(new Error("已停止"), { name: "AbortError" });
      }
      var timeoutCtl = new AbortController();
      var timer = setTimeout(function () { timeoutCtl.abort("timeout"); }, 180000);
      var onParentAbort = function () { timeoutCtl.abort("stop"); };
      if (signal) {
        if (signal.aborted) timeoutCtl.abort("stop");
        else signal.addEventListener("abort", onParentAbort, { once: true });
      }
      try {
        var res = await fetch(API_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + key
          },
          body: JSON.stringify(payload),
          credentials: "omit",
          signal: timeoutCtl.signal
        });
        if (!res.ok) {
          var errBody = await res.text();
          var apiErr = parseApiError(res.status, errBody);
          if ([429, 500, 502, 503].indexOf(res.status) >= 0 && attempt < 2) {
            lastErr = apiErr;
            await sleep(Math.pow(2, attempt + 1) * 1000, signal);
            continue;
          }
          throw apiErr;
        }
        var content = useStream
          ? await readSSE(res, onDelta)
          : ((((JSON.parse(await res.text()).choices || [])[0] || {}).message || {}).content || "");
        if (!useStream && onDelta) onDelta(content);
        if (!content || !String(content).trim()) throw new Error("模型返回空内容");
        return content;
      } catch (e) {
        if (e && e.name === "AbortError") {
          if (signal && signal.aborted) throw Object.assign(new Error("已停止"), { name: "AbortError" });
          throw new ApiError("请求超时，请稍后重试。", "timeout");
        }
        if (e instanceof ApiError) throw e;
        lastErr = e;
        if (attempt < 2) {
          await sleep(Math.pow(2, attempt + 1) * 1000, signal);
          continue;
        }
        throw new ApiError("网络错误，请检查网络连接后重试。若双击打开本页仍无法请求，可在本目录运行 python3 -m http.server 8000，再访问 http://localhost:8000/novel_agent.html 。", "network");
      } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener("abort", onParentAbort);
      }
    }
    throw lastErr || new ApiError("接口调用失败。", "http");
  }

  /* =========================================================================
   * 生成流程
   * ========================================================================= */

  function normalizeOutline(outline, n, world) {
    var chapters = asList(outline.chapters);
    if (n && chapters.length !== n) {
      if (chapters.length > n) chapters = chapters.slice(0, n);
      else throw new Error("大纲章数不足：期望 " + n + "，实际 " + chapters.length);
    }
    chapters.forEach(function (ch, i) {
      ch.number = i + 1;
      if (!ch.title) ch.title = "第" + (i + 1) + "章";
      if (typeof ch.beats === "string") ch.beats = [ch.beats];
      if (!ch.beats) ch.beats = [];
    });
    outline.chapters = chapters;
    if (!outline.title) {
      outline.title = (world && (world.title || world.world_name)) || "未题";
    }
    return outline;
  }

  async function generateWorld(idea, signal) {
    var ideaText = (idea && idea.trim())
      ? idea.trim()
      : "（未提供灵感，请你自行构思一个有吸引力的原创故事世界，可以是幻想、近未来或其他类型。）";
    var look = lookForPrompt();
    if (look) {
      ideaText += "\n\n主角外观（请让主要角色中的第一位符合此相貌与衣着；姓名、动机、性格必须原创，不要把外观句子当成名字）：\n" + look;
    }
    setStatus("run", "正在生成世界观…");
    var raw = await chat({
      messages: [
        { role: "system", content: WORLD_SYSTEM + writingAddon().text },
        { role: "user", content: fill(WORLD_USER, { idea: ideaText }) }
      ],
      temperature: 0.85,
      maxTokens: 4096,
      jsonMode: true,
      signal: signal
    });
    var world = extractJson(raw);
    if (!world.world_name) throw new Error("世界观缺少 world_name 字段");
    if (!world.characters || !world.characters.length) throw new Error("世界观缺少角色");
    return world;
  }

  async function generateOutline(world, n, signal) {
    setStatus("run", "正在生成 " + n + " 章大纲…");
    var raw = await chat({
      messages: [
        { role: "system", content: OUTLINE_SYSTEM + writingAddon().text },
        { role: "user", content: fill(OUTLINE_USER, { world: renderWorldForPrompt(world), n: n }) }
      ],
      temperature: 0.7,
      maxTokens: 4096,
      jsonMode: true,
      signal: signal
    });
    return normalizeOutline(extractJson(raw), n, world);
  }

  async function extendOutline(world, outline, memory, signal) {
    var n = asList(outline.chapters).length + 1;
    setStatus("run", "大纲已写完，正在增补第 " + n + " 章要点…");
    var raw = await chat({
      messages: [
        { role: "system", content: EXTEND_OUTLINE_SYSTEM + writingAddon().text },
        { role: "user", content: fill(EXTEND_OUTLINE_USER, {
          world: renderWorldForPrompt(world),
          outline: renderOutline(outline),
          memory: renderMemory(memory),
          n: n
        }) }
      ],
      temperature: 0.7,
      maxTokens: 2048,
      jsonMode: true,
      signal: signal
    });
    var item = extractJson(raw);
    item.number = n;
    if (!item.title) item.title = "第" + n + "章";
    if (typeof item.beats === "string") item.beats = [item.beats];
    if (!item.beats) item.beats = [];
    outline.chapters = asList(outline.chapters);
    outline.chapters.push(item);
    return outline;
  }

  async function writeChapter(world, outline, memory, n, signal) {
    var meta = asList(outline.chapters).filter(function (ch) { return Number(ch.number) === n; })[0];
    if (!meta) throw new Error("大纲中找不到第 " + n + " 章");
    var title = meta.title || ("第" + n + "章");
    var beats = meta.beats || [];
    var beatsText = Array.isArray(beats) ? beats.map(function (b) { return "- " + b; }).join("\n") : String(beats);

    state.writingChapter = n;
    ensureChapterSlot(n, title, "");
    renderAll();
    setStatus("run", "正在撰写第 " + n + " 章《" + title + "》…");

    function onDelta(text) {
      updateLiveChapter(n, title, cleanChapter(text, n, title), true);
    }

    var band = writingAddon();
    var text = await chat({
      messages: [
        { role: "system", content: CHAPTER_SYSTEM + band.text },
        { role: "user", content: fill(CHAPTER_USER, {
          world: renderWorldForPrompt(world),
          outline: renderOutline(outline),
          memory: renderMemory(memory, n),
          n: n,
          title: title,
          beats: beatsText
        }) }
      ],
      temperature: 0.9,
      maxTokens: 8192,
      jsonMode: false,
      onDelta: onDelta,
      signal: signal
    });
    text = cleanChapter(text, n, title);
    var count = charCount(text);
    if (count < band.low) {
      setStatus("run", "本章约 " + count + " 字，偏短，正在扩写一次…");
      text = await chat({
        messages: [
          { role: "system", content: CHAPTER_SYSTEM + band.text },
          { role: "user", content: fill(EXPAND_CHAPTER_USER, { count: count, draft: text }) + "\n目标改为约 " + band.low + " 到 " + band.high + " 字。" }
        ],
        temperature: 0.85,
        maxTokens: 8192,
        jsonMode: false,
        onDelta: onDelta,
        signal: signal
      });
      text = cleanChapter(text, n, title);
      count = charCount(text);
    }
    setChapter(n, title, text);
    state.writingChapter = 0;
    renderAll();
    setStatus("run", "第 " + n + " 章完成，约 " + count + " 字。正在生成摘要…");
    var summary = (await chat({
      messages: [
        { role: "system", content: SUMMARY_SYSTEM },
        { role: "user", content: fill(SUMMARY_USER, { n: n, title: title, chapter: text }) }
      ],
      temperature: 0.4,
      maxTokens: 1024,
      jsonMode: false,
      signal: signal
    })).trim();
    memory.summaries = asList(memory.summaries).filter(function (s) { return Number(s.number) !== n; });
    memory.summaries.push({ number: n, title: title, summary: summary });
    memory.summaries.sort(function (a, b) { return Number(a.number) - Number(b.number); });
    memory.written = Math.max(Number(memory.written || 0), n);
    if (!memory.title) memory.title = outline.title || (world && world.title) || "";
    saveWork();
    renderAll();
  }

  function ensureChapterSlot(n, title, text) {
    var found = state.chapters.filter(function (c) { return c.number === n; })[0];
    if (found) {
      found.title = title;
      if (text != null && !found.text) found.text = text;
    } else {
      state.chapters.push({ number: n, title: title, text: text || "" });
      state.chapters.sort(function (a, b) { return a.number - b.number; });
    }
  }

  function setChapter(n, title, text) {
    var found = state.chapters.filter(function (c) { return c.number === n; })[0];
    if (found) {
      found.title = title;
      found.text = text;
    } else {
      state.chapters.push({ number: n, title: title, text: text });
      state.chapters.sort(function (a, b) { return a.number - b.number; });
    }
  }

  function updateLiveChapter(n, title, text, streaming) {
    setChapter(n, title, text);
    var el = document.getElementById("chapter-body-" + n);
    var wc = document.getElementById("chapter-wc-" + n);
    if (el) {
      el.innerHTML = escapeHtml(text) + (streaming ? '<span class="cursor"></span>' : "");
    }
    if (wc) wc.textContent = charCount(text) + " 字" + (streaming ? " · 写作中" : "");
    touchChapterIndex(n, title);
  }

  function openChapter(id) {
    var el = document.getElementById(id);
    if (!el) return;
    if (el.tagName === "DETAILS") el.open = true;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function openComicChapter(n) {
    var found = (state.chapters || []).filter(function (ch) { return Number(ch.number) === n; })[0];
    if (!found || !String(found.text || "").trim()) return;
    var title = (state.outline && state.outline.title) || (state.world && state.world.title) || "未题";
    try {
      sessionStorage.setItem("novel_agent_comic_jump", JSON.stringify({
        novelId: state.libraryId || "",
        title: title,
        chapter: n,
        chapterTitle: found.title || "",
        text: String(found.text)
      }));
    } catch (e) { /* ignore */ }
    var href = "comic/index.html?chapter=" + encodeURIComponent(n);
    if (state.libraryId) href += "&work=" + encodeURIComponent(state.libraryId);
    location.href = new URL(href, document.baseURI).href;
  }

  function bindComicJumps(root) {
    if (!root) return;
    root.querySelectorAll(".comic-jump").forEach(function (button) {
      button.addEventListener("click", function (event) {
        event.preventDefault();
        event.stopPropagation();
        openComicChapter(Number(button.getAttribute("data-chapter")));
      });
    });
  }

  function bindChapterLinks(root) {
    if (!root) return;
    root.querySelectorAll("a[href^='#chapter-']").forEach(function (a) {
      a.addEventListener("click", function (ev) {
        ev.preventDefault();
        var id = a.getAttribute("href").slice(1);
        openChapter(id);
        if (history.replaceState) history.replaceState(null, "", "#" + id);
      });
    });
  }

  function renderChapterIndex() {
    var root = $("chapterIndex");
    if (!root) return;
    var chapters = (state.chapters || []).filter(function (ch) { return ch && ch.number; });
    if (!chapters.length) {
      root.innerHTML = '<p class="chapter-index-empty">还没有写好的章节。开始创作后，目录会列在这里。</p>';
      return;
    }
    var latest = writtenCount();
    var writing = state.writingChapter;
    root.innerHTML = chapters.map(function (ch) {
      var current = (ch.number === writing || ch.number === latest) ? ' class="current"' : "";
      return '<a href="#chapter-' + ch.number + '"' + current + '>第 ' + escapeHtml(ch.number) + ' 章　' + escapeHtml(ch.title || "未题") + '</a>';
    }).join("");
    bindChapterLinks(root);
  }

  function touchChapterIndex(n, title) {
    var root = $("chapterIndex");
    if (!root) return;
    var link = root.querySelector('a[href="#chapter-' + n + '"]');
    if (!link) {
      renderChapterIndex();
      return;
    }
    var label = "第 " + n + " 章　" + (title || "未题");
    if (link.textContent !== label) link.textContent = label;
  }

  function writtenCount() {
    var n = 0;
    state.chapters.forEach(function (c) {
      if (c.text && String(c.text).trim()) n = Math.max(n, Number(c.number) || 0);
    });
    return Math.max(n, Number((state.memory && state.memory.written) || 0));
  }

  /* =========================================================================
   * UI
   * ========================================================================= */

  function $(id) { return document.getElementById(id); }

  function setStatus(kind, text) {
    var box = $("status");
    box.className = "status" + (kind ? " " + kind : "");
    $("statusText").textContent = text;
  }

  function setRunning(running) {
    state.running = running;
    $("btnStart").disabled = running;
    $("btnContinue").disabled = running || !state.world;
    $("btnStop").disabled = !running;
    $("btnNew").disabled = running;
    $("btnMd").disabled = !hasWork();
    $("btnTxt").disabled = !hasWork();
    $("idea").disabled = running;
    $("chapters").disabled = running;
    $("apiKey").disabled = running;
    $("rememberKey").disabled = running;
  }

  function listHtml(items) {
    var arr = asList(items).filter(Boolean);
    if (!arr.length) return "<p>无</p>";
    return "<ul>" + arr.map(function (it) { return "<li>" + escapeHtml(it) + "</li>"; }).join("") + "</ul>";
  }

  function renderWorldCard(world) {
    var ps = world.power_system || {};
    var chars = asList(world.characters).map(function (ch) {
      return '<div class="char"><strong>' + escapeHtml(ch.name || "") +
        ' <span>' + escapeHtml(ch.role || "") + '</span></strong>' +
        '<span>动机：' + escapeHtml(ch.motivation || "") + '</span><br>' +
        '<span>性格：' + escapeHtml(ch.personality || "") + '</span><br>' +
        '<span>关系：' + escapeHtml(ch.relationship || "") + '</span></div>';
    }).join("");
    var geo = asList(world.geography).join("；");
    return '<article class="card" id="worldCard">' +
      '<div class="kicker">世界观</div>' +
      '<p class="meta-title">' + escapeHtml(world.world_name || "未命名世界") + '</p>' +
      '<p style="margin:0 0 8px;color:var(--muted)">小说标题：' + escapeHtml(world.title || "未题") + '</p>' +
      '<div class="block"><h3>背景</h3><p>' +
        escapeHtml([world.era, geo, world.summary].filter(Boolean).join("。")) +
      '</p></div>' +
      '<div class="block"><h3>体系规则</h3><p><strong>' + escapeHtml(ps.name || "") + '</strong></p>' +
        '<div class="split"><div><h3>规则</h3>' + listHtml(ps.rules) +
        '</div><div><h3>限制与代价</h3>' + listHtml(ps.limits) + '</div></div></div>' +
      '<div class="block"><h3>势力</h3>' + listHtml(world.factions) + '</div>' +
      '<div class="block"><h3>角色</h3><div class="chars">' + (chars || "<p>无</p>") + '</div></div>' +
      '<div class="block"><h3>矛盾</h3><p>' + escapeHtml(world.core_conflict || "") + '</p></div>' +
      '<div class="block"><h3>主题</h3><p>' + escapeHtml(world.theme || "") + '</p></div>' +
    '</article>';
  }

  function renderOutlineCard(outline) {
    var items = asList(outline.chapters).map(function (ch) {
      var beats = Array.isArray(ch.beats) ? ch.beats.join("；") : (ch.beats || "");
      return '<li><b>第 ' + escapeHtml(ch.number) + ' 章　' + escapeHtml(ch.title || "") +
        '</b><div class="beats">' + escapeHtml(beats) + '</div></li>';
    }).join("");
    return '<article class="card" id="outlineCard">' +
      '<div class="kicker">大纲</div>' +
      '<h2>' + escapeHtml(outline.title || "未题") + '</h2>' +
      '<ul class="outline-list">' + items + '</ul></article>';
  }

  function renderReader() {
    var title = (state.outline && state.outline.title) || (state.world && state.world.title) || "正文";
    var chapters = state.chapters || [];
    if (!chapters.length) {
      return '<section class="reader"><div class="empty"><b>还没有章节</b>世界观与大纲就绪后，正文会写在这里。</div></section>';
    }
    var latest = writtenCount();
    var writing = state.writingChapter;
    var toc = chapters.map(function (ch) {
      var cls = (ch.number === writing || ch.number === latest) ? ' class="current"' : "";
      return '<a href="#chapter-' + ch.number + '"' + cls + '>第 ' + ch.number + ' 章</a>';
    }).join("");
    var body = chapters.map(function (ch) {
      var open = (ch.number === writing || ch.number === latest) ? " open" : "";
      var streaming = writing && ch.number === writing;
      var count = charCount(ch.text);
      return '<details class="chapter"' + open + ' id="chapter-' + ch.number + '">' +
        '<summary><span>第 ' + ch.number + ' 章　' + escapeHtml(ch.title || "") +
        '</span><span class="wc" id="chapter-wc-' + ch.number + '">' +
        count + ' 字' + (streaming ? " · 写作中" : "") + '</span></summary>' +
        '<div class="chapter-body" id="chapter-body-' + ch.number + '">' +
        escapeHtml(ch.text || "") + (streaming ? '<span class="cursor"></span>' : "") +
        '</div>' +
        (String(ch.text || "").trim() ? '<div class="chapter-tools"><button type="button" class="btn-ghost comic-jump" data-chapter="' + ch.number + '">生成漫画</button></div>' : "") +
        '</details>';
    }).join("");
    return '<section class="reader">' +
      '<div class="reader-head"><h2>' + escapeHtml(title) + '</h2></div>' +
      '<nav class="toc" aria-label="章节目录">' + toc + '</nav>' +
      body + '</section>';
  }

  function renderAll() {
    var root = $("workspace");
    if (!state.world && !state.chapters.length) {
      root.hidden = true;
      root.innerHTML = "";
      renderChapterIndex();
      setRunning(state.running);
      return;
    }
    root.hidden = false;
    var html = "";
    if (state.world || state.outline) {
      html += '<div class="world-grid">';
      html += state.world ? renderWorldCard(state.world) : "";
      html += state.outline ? renderOutlineCard(state.outline) : "";
      html += "</div>";
    }
    html += renderReader();
    root.innerHTML = html;
    bindChapterLinks(root);
    bindComicJumps(root);
    renderChapterIndex();
    setRunning(state.running);
    if (window.NovelTalk && NovelTalk.refresh) NovelTalk.refresh();
  }

  function assembleMarkdown() {
    var title = (state.outline && state.outline.title) || (state.world && state.world.title) || (state.world && state.world.world_name) || "未题";
    var idea = (state.memory && state.memory.idea) || state.idea || "（由模型自主构思）";
    var parts = ["# " + title, "", "> 灵感：" + idea, "", "## 正文", ""];
    asList(state.outline && state.outline.chapters).forEach(function (ch) {
      var n = Number(ch.number);
      var found = state.chapters.filter(function (c) { return c.number === n && c.text; })[0];
      if (!found) return;
      parts.push("### 第 " + n + " 章　" + (ch.title || ""));
      parts.push("");
      parts.push(found.text.trim());
      parts.push("");
    });
    if (state.world) {
      parts.push("## 附录：世界观", "", renderWorld(state.world), "");
    }
    return parts.join("\n").trim() + "\n";
  }

  function assembleTxt() {
    var title = (state.outline && state.outline.title) || (state.world && state.world.title) || "未题";
    var idea = (state.memory && state.memory.idea) || state.idea || "（由模型自主构思）";
    var parts = [title, "", "灵感：" + idea, "", "正文", ""];
    asList(state.outline && state.outline.chapters).forEach(function (ch) {
      var n = Number(ch.number);
      var found = state.chapters.filter(function (c) { return c.number === n && c.text; })[0];
      if (!found) return;
      parts.push("第 " + n + " 章　" + (ch.title || ""));
      parts.push("");
      parts.push(found.text.trim());
      parts.push("");
    });
    if (state.world) {
      parts.push("附录：世界观", "", renderWorld(state.world), "");
    }
    return parts.join("\n").trim() + "\n";
  }

  function downloadFile(filename, text, mime) {
    var blob = new Blob([text], { type: mime + ";charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function bookTitle() {
    return sanitizeFilename((state.outline && state.outline.title) || (state.world && state.world.title) || "小说");
  }

  /* =========================================================================
   * 事件
   * ========================================================================= */

  async function runPipeline(mode) {
    if (state.running) return;
    persistKey();
    if (!getKey()) {
      setStatus("err", "请先填写 DeepSeek API Key。");
      $("apiKey").focus();
      return;
    }
    var nCh = parseInt($("chapters").value, 10);
    if (mode === "start") {
      if (!nCh || nCh < 1) {
        setStatus("err", "章数至少为 1。");
        return;
      }
      if (nCh > 30) {
        setStatus("err", "一次最多 30 章，更多请用「续写下一章」。");
        return;
      }
      if (hasWork() && !window.confirm("将覆盖当前作品并重新开始，确定吗？")) return;
      state.idea = ($("idea").value || "").trim();
      state.targetChapters = nCh;
      state.world = null;
      state.outline = null;
      state.memory = { idea: state.idea || "（由模型自主构思）", title: "", written: 0, summaries: [] };
      state.chapters = [];
      saveWork();
      renderAll();
    } else if (!state.world || !state.outline) {
      setStatus("err", "还没有作品可续写。请先点「开始创作」。");
      return;
    }

    abortCtl = new AbortController();
    setRunning(true);
    try {
      if (mode === "start") {
        state.world = await generateWorld(state.idea, abortCtl.signal);
        saveWork();
        renderAll();
        state.outline = await generateOutline(state.world, state.targetChapters, abortCtl.signal);
        if (!state.memory.title) state.memory.title = state.outline.title || state.world.title || "";
        saveWork();
        renderAll();
        for (var i = 1; i <= state.targetChapters; i++) {
          await writeChapter(state.world, state.outline, state.memory, i, abortCtl.signal);
        }
        setStatus("ok", "全部完成。小说标题：《" + (state.memory.title || state.outline.title || "未题") + "》，共 " + state.targetChapters + " 章。");
      } else {
        var done = writtenCount();
        var planned = asList(state.outline.chapters).length;
        if (done >= planned) {
          state.outline = await extendOutline(state.world, state.outline, state.memory, abortCtl.signal);
          saveWork();
          renderAll();
          planned = state.outline.chapters.length;
        }
        var n = done + 1;
        await writeChapter(state.world, state.outline, state.memory, n, abortCtl.signal);
        setStatus("ok", "续写完成：第 " + n + " 章。当前共 " + n + " 章。");
      }
      saveWork();
    } catch (e) {
      if (e && e.name === "AbortError") {
        var doneN = Number((state.memory && state.memory.written) || 0);
        state.writingChapter = 0;
        // 只保留已写完并生成摘要的章节，与命令行版一致
        state.chapters = state.chapters.filter(function (c) {
          return Number(c.number) <= doneN && c.text && String(c.text).trim();
        });
        saveWork();
        renderAll();
        setStatus("warn", "已停止。已完成的部分会保留，可点「续写下一章」继续。");
      } else {
        state.writingChapter = 0;
        renderAll();
        setStatus("err", (e && e.message) ? e.message : "发生未知错误。");
      }
    } finally {
      abortCtl = null;
      setRunning(false);
    }
  }

  if ($("btnStart")) {
    $("btnStart").addEventListener("click", function () { runPipeline("start"); });
    $("btnContinue").addEventListener("click", function () { runPipeline("continue"); });
    $("btnStop").addEventListener("click", function () {
      if (abortCtl) abortCtl.abort();
    });
    $("btnNew").addEventListener("click", function () {
      if (state.running) return;
      if (hasWork() && !window.confirm("将清空当前作品（含世界观、大纲和已写章节），确定吗？")) return;
      clearWork();
      renderAll();
      setStatus("", "已清空。可以开始一部新作品。");
    });
    $("btnMd").addEventListener("click", function () {
      if (!hasWork()) return;
      downloadFile(bookTitle() + ".md", assembleMarkdown(), "text/markdown");
    });
    $("btnTxt").addEventListener("click", function () {
      if (!hasWork()) return;
      downloadFile(bookTitle() + ".txt", assembleTxt(), "text/plain");
    });
    $("rememberKey").addEventListener("change", persistKey);
    $("apiKey").addEventListener("change", persistKey);
    $("apiKey").addEventListener("blur", persistKey);
    loadKey();
    loadElementStore();
    loadLook();
    overlayLeadLook();
    try { applyPageAccent(resolveParts()); } catch (e) { /* accent only */ }
    var lookNote = $("novelLookNote");
    if (lookNote) {
      var lookEl = getElement(lookState.baseId);
      lookNote.innerHTML = "主角的相貌、衣着和兵器沿用<a href=\"character/index.html\">定制角色</a>里的设定" +
        (lookEl ? "（当前是「" + escapeHtml(lookEl.name) + "」）" : "") + "。";
    }
    var openedLibrary = false;
    var missingLibrary = false;
    var incomingIdea = "";
    try {
      var params = new URLSearchParams(location.search);
      var workId = (params.get("work") || "").trim();
      incomingIdea = (params.get("idea") || "").trim().slice(0, 200);
      if (workId && window.AgentLibrary) {
        var savedCard = AgentLibrary.getNovel(workId);
        if (savedCard && savedCard.snapshot) {
          localStorage.setItem(LS_WORK, JSON.stringify(savedCard.snapshot));
          openedLibrary = true;
        } else missingLibrary = true;
      }
    } catch (e) { /* ignore a bad query */ }
    loadWork();
    if (!openedLibrary && incomingIdea && $("idea")) {
      $("idea").value = incomingIdea;
      state.idea = incomingIdea;
    }
    renderAll();
    if ((location.hash || "").indexOf("#chapter-") === 0) openChapter(location.hash.slice(1));
    if (missingLibrary) {
      setStatus("warn", "没有找到这部作品，已打开当前草稿。");
    } else if (hasWork()) {
      var done = writtenCount();
      var title = (state.outline && state.outline.title) || (state.world && state.world.title) || "未题";
      setStatus("ok", "已恢复作品《" + title + "》，目前完成 " + done + " 章。可继续续写或导出。");
    }
    if (!incomingIdea && window.AgentLibrary && AgentLibrary.autosave() && (hasWork() || state.idea)) saveWork();
    ["idea", "chapters", "writeGenre", "writePov", "writeWords", "writeLang"].forEach(function (id) {
      if (!$(id)) return;
      $(id).addEventListener("input", scheduleDraftSave);
      $(id).addEventListener("change", scheduleDraftSave);
    });
    if ($("btnSaveLibrary")) {
      $("btnSaveLibrary").addEventListener("click", function () {
        state.idea = ($("idea").value || "").trim();
        var count = parseInt($("chapters").value, 10);
        if (count) state.targetChapters = count;
        var result = persistDraft(true);
        if (result.reason === "empty") setStatus("warn", "还没有可保存的内容。先写下一句灵感，或开始创作。");
        else if (!result.ok) setStatus("err", "没有存下。请稍后再试，或先清一点本机空间。");
        else setStatus("ok", "已保存到我的作品。");
      });
    }
    window.NovelDesk = {
      snapshot: function () { return workSnapshot(); },
      addNextBeat: function (text) {
        var beat = String(text || "").replace(/\s+/g, " ").trim().slice(0, 180);
        if (!beat) return false;
        if (!state.outline) {
          state.outline = {
            title: (state.world && (state.world.title || state.world.world_name)) || "未题",
            chapters: []
          };
        }
        var chapters = state.outline.chapters || [];
        var written = Number((state.memory && state.memory.written) || 0);
        var next = null;
        chapters.forEach(function (ch) {
          if (!next && Number(ch.number) > written) next = ch;
        });
        if (!next) {
          next = { number: chapters.length + 1, title: "下一章", beats: [] };
          chapters.push(next);
        }
        if (!Array.isArray(next.beats)) next.beats = next.beats ? [String(next.beats)] : [];
        next.beats.push(beat);
        state.outline.chapters = chapters;
        saveWork();
        renderAll();
        return true;
      }
    };
    if (window.NovelTalk && NovelTalk.refresh) NovelTalk.refresh();
  }

  if ($("btnLook")) {
    bootLook();
    setHeroCaption();
  }
