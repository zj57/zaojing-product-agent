/* Chat and voice calls with a character on the novel page. */
(function () {
  "use strict";

  if (!document.getElementById("call")) return;

  var SLOTS = 5;
  var SLOT_KEY = "novel_agent_talk_slots";
  var SLOT_PICK = "novel_agent_talk_pick";
  var SLOT_LABELS = ["角色一", "角色二", "角色三", "角色四", "角色五"];
  var PEN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L18.5 9.5a2.1 2.1 0 0 0-3-3L5 17v3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M13.2 6.8l3.9 3.9" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  var selected = 0;

  var API_URL = "https://api.deepseek.com/chat/completions";
  var STORE = "novel_agent_chats";
  var person = null;
  var calling = false;
  var muted = false;
  var speaking = false;
  var recognition = null;
  var startedAt = 0;
  var timerId = 0;
  var callMode = false;

  function $(id) { return document.getElementById(id); }

  function say(text) {
    var node = $("talkStatus");
    if (node) node.textContent = text || "";
  }

  function clip(value, max) {
    var text = String(value || "").replace(/\s+/g, " ").trim();
    return text.length > max ? text.slice(0, max) + "…" : text;
  }

  function work() {
    return (window.NovelDesk && NovelDesk.snapshot && NovelDesk.snapshot()) || {};
  }

  function novelId() {
    return work().libraryId || "current";
  }

  function defaultLook(card) {
    var chosen = null;
    (card.looks || []).forEach(function (look) {
      if (look && look.id === card.defaultLookId) chosen = look;
    });
    return chosen || (card.looks || [])[0] || null;
  }

  function blurbOf(card) {
    var look = defaultLook(card);
    var stored = (look && look.look) || card.look || {};
    var bits = [];
    if (stored.elementText) {
      ["hair", "clothing", "weapon", "extra"].forEach(function (key) {
        if (stored.elementText[key]) bits.push(stored.elementText[key]);
      });
    }
    if (stored.description) bits.push(stored.description);
    return bits.join("。");
  }

  function people() {
    var snap = work();
    var id = snap.libraryId || "";
    var lib = window.AgentLibrary;
    var cast = lib ? lib.library().characters.filter(function (card) {
      return card && (card.novelId || "") === id;
    }) : [];
    if (cast.length) {
      return cast.map(function (card) {
        var look = defaultLook(card);
        return {
          id: card.id,
          name: card.name || "未命名",
          role: card.role === "lead" ? "主角" : "配角",
          thumb: (look && look.thumb) || card.thumb || "",
          blurb: blurbOf(card)
        };
      });
    }
    return ((snap.world && snap.world.characters) || []).map(function (ch, index) {
      var name = String((ch && ch.name) || "").trim();
      if (!name) return null;
      return {
        id: "world:" + name,
        name: name,
        role: /主角/.test(ch.role || "") || index === 0 ? "主角" : (ch.role || "配角"),
        thumb: "",
        blurb: [ch.role, ch.personality, ch.motivation, ch.relationship].filter(Boolean).join("。")
      };
    }).filter(Boolean);
  }

  function loadAll() {
    try { return JSON.parse(localStorage.getItem(STORE) || "{}"); }
    catch (e) { return {}; }
  }

  function slotNames() {
    var all = {};
    try { all = JSON.parse(localStorage.getItem(SLOT_KEY) || "{}"); } catch (e) { all = {}; }
    var list = all[novelId()];
    var out = [];
    for (var i = 0; i < SLOTS; i++) out.push(list && list[i] ? String(list[i]) : "");
    return out;
  }

  function writeSlotNames(list) {
    var all = {};
    try { all = JSON.parse(localStorage.getItem(SLOT_KEY) || "{}"); } catch (e) { all = {}; }
    all[novelId()] = list.slice(0, SLOTS);
    try { localStorage.setItem(SLOT_KEY, JSON.stringify(all)); } catch (err) { /* ignore */ }
  }

  function readPick() {
    try {
      var all = JSON.parse(localStorage.getItem(SLOT_PICK) || "{}");
      var n = Number(all[novelId()]);
      return n >= 0 && n < SLOTS ? n : 0;
    } catch (e) { return 0; }
  }

  function writePick(n) {
    var all = {};
    try { all = JSON.parse(localStorage.getItem(SLOT_PICK) || "{}"); } catch (e) { all = {}; }
    all[novelId()] = n;
    try { localStorage.setItem(SLOT_PICK, JSON.stringify(all)); } catch (err) { /* ignore */ }
  }

  function defaultName(index) {
    return SLOT_LABELS[index] || ("角色" + (index + 1));
  }

  function displayName(index) {
    var saved = String(slotNames()[index] || "").trim();
    return saved || defaultName(index);
  }

  function resolveName(name) {
    var trimmed = String(name || "").trim();
    if (!trimmed) return null;
    var found = people().filter(function (item) { return item.name === trimmed; })[0];
    if (found) return found;
    return { id: "name:" + trimmed, name: trimmed, role: "角色", thumb: "", blurb: "", unmatched: true };
  }

  function currentPerson() {
    return resolveName(slotNames()[selected]);
  }

  function chatKey() {
    return novelId() + "::slot:" + selected;
  }

  function messages() {
    var all = loadAll();
    return all[chatKey()] || [];
  }

  function saveMessages(list) {
    var all = loadAll();
    all[chatKey()] = list.slice(-40);
    try { localStorage.setItem(STORE, JSON.stringify(all)); } catch (e) { /* ignore */ }
  }

  function voiceTune(who) {
    var blob = ((who && who.blurb) || "") + ((who && who.role) || "") + ((who && who.name) || "");
    var pitch = 1;
    var rate = 1;
    if (/女|她|妹|娘|姑|姐|少女/.test(blob)) pitch = 1.18;
    if (/男|他|汉|少侠|公子/.test(blob) && pitch === 1) pitch = 0.94;
    if (/老|翁|爷|婆婆|叔|伯/.test(blob)) { pitch = 0.82; rate = 0.92; }
    if (/童|孩|小孩|少年/.test(blob)) { pitch = 1.28; rate = 1.06; }
    return { pitch: pitch, rate: rate };
  }

  function avatarNode(who, large) {
    var node = document.createElement("div");
    node.className = "talk-avatar" + (large ? " talk-avatar-lg" : "");
    if (who && who.thumb) {
      var img = document.createElement("img");
      img.alt = "";
      img.src = who.thumb;
      node.appendChild(img);
    } else {
      node.textContent = who && who.name ? who.name.slice(0, 1) : "人";
    }
    return node;
  }

  function tabAt(index) {
    return $("talkCast").querySelector('[data-slot="' + index + '"]');
  }

  function paintTab(index) {
    var tab = tabAt(index);
    if (!tab) return;
    var input = tab.querySelector("input");
    if (input && document.activeElement === input) return;
    tab.classList.toggle("is-current", index === selected);
    if (input) input.remove();
    var main = tab.querySelector(".talk-tab-main");
    var edit = tab.querySelector(".talk-tab-edit");
    var label = displayName(index);
    if (main) {
      main.hidden = false;
      main.textContent = label;
      main.title = label;
      main.setAttribute("aria-selected", index === selected ? "true" : "false");
      main.tabIndex = index === selected ? 0 : -1;
    }
    if (edit) {
      edit.hidden = false;
      edit.setAttribute("aria-label", "修改「" + label + "」的名字");
    }
  }

  function renderCurrent() {
    var root = $("talkCurrent");
    if (!root) return;
    root.innerHTML = "";
    var who = person;
    var faceWho = who || { name: ["一", "二", "三", "四", "五"][selected] || "" };
    var face = avatarNode(faceWho, false);
    face.classList.add("talk-avatar-md");
    root.appendChild(face);
    var meta = document.createElement("div");
    meta.className = "talk-current-meta";
    var title = document.createElement("strong");
    title.textContent = who ? who.name : displayName(selected);
    meta.appendChild(title);
    if (who && !who.unmatched && who.role) {
      var role = document.createElement("span");
      role.className = "talk-current-role";
      role.textContent = who.role;
      meta.appendChild(role);
    }
    root.appendChild(meta);
  }

  function selectSlot(index) {
    var saved = String(slotNames()[index] || "").trim();
    var shown = person && person.name ? person.name : "";
    if (index === selected && shown === saved) {
      paintTab(index);
      renderCurrent();
      return;
    }
    selected = index;
    writePick(index);
    person = currentPerson();
    for (var i = 0; i < SLOTS; i++) paintTab(i);
    renderCurrent();
    renderLog();
  }

  function beginEdit(index, event) {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    selectSlot(index);
    var tab = tabAt(index);
    if (!tab || tab.querySelector("input")) return;
    var main = tab.querySelector(".talk-tab-main");
    var edit = tab.querySelector(".talk-tab-edit");
    var input = document.createElement("input");
    input.type = "text";
    input.maxLength = 24;
    input.value = String(slotNames()[index] || "");
    input.placeholder = defaultName(index);
    input.setAttribute("list", "talkPeople");
    input.setAttribute("aria-label", defaultName(index) + "的名字");
    input.autocomplete = "off";
    input.spellcheck = false;
    if (main) main.hidden = true;
    if (edit) edit.hidden = true;
    tab.insertBefore(input, edit || null);
    input.focus();
    input.select();
    var closed = false;
    function close(save) {
      if (closed) return;
      closed = true;
      var next = input.value.trim().slice(0, 24);
      if (input.parentNode) input.remove();
      if (save) {
        var names = slotNames();
        names[index] = next;
        writeSlotNames(names);
      }
      person = currentPerson();
      paintTab(index);
      renderCurrent();
      renderLog();
    }
    input.addEventListener("keydown", function (e) {
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === "Enter") {
        e.preventDefault();
        close(true);
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close(false);
      }
    });
    input.addEventListener("blur", function () { close(true); });
  }

  function ensurePeopleList(root) {
    var known = document.getElementById("talkPeople");
    if (!known) {
      known = document.createElement("datalist");
      known.id = "talkPeople";
      root.parentNode.insertBefore(known, root);
    }
    known.innerHTML = "";
    var seen = {};
    people().forEach(function (item) {
      if (!item.name || seen[item.name]) return;
      seen[item.name] = true;
      var option = document.createElement("option");
      option.value = item.name;
      known.appendChild(option);
    });
  }

  function ensureTabs(root) {
    if (root.querySelectorAll(".talk-tab").length === SLOTS) return;
    root.innerHTML = "";
    for (var i = 0; i < SLOTS; i++) {
      (function (index) {
        var tab = document.createElement("div");
        tab.className = "talk-tab";
        tab.setAttribute("data-slot", String(index));
        var main = document.createElement("button");
        main.type = "button";
        main.className = "talk-tab-main";
        main.setAttribute("role", "tab");
        main.setAttribute("aria-controls", "talkLog");
        main.addEventListener("click", function () { selectSlot(index); });
        main.addEventListener("dblclick", function (event) { beginEdit(index, event); });
        var edit = document.createElement("button");
        edit.type = "button";
        edit.className = "talk-tab-edit";
        edit.innerHTML = PEN;
        edit.addEventListener("click", function (event) { beginEdit(index, event); });
        tab.appendChild(main);
        tab.appendChild(edit);
        root.appendChild(tab);
      })(i);
    }
  }

  function renderCast() {
    var root = $("talkCast");
    selected = readPick();
    ensurePeopleList(root);
    ensureTabs(root);
    person = currentPerson();
    for (var n = 0; n < SLOTS; n++) paintTab(n);
    renderCurrent();
  }

  function renderLog() {
    var root = $("talkLog");
    root.innerHTML = "";
    var list = messages();
    if (!list.length) {
      var empty = document.createElement("p");
      empty.className = "talk-empty";
      empty.textContent = person
        ? "还没有和「" + person.name + "」的对话。"
        : "先给这个角色起个名字，再开始对话。";
      root.appendChild(empty);
      return;
    }
    list.forEach(function (msg, index) {
      var row = document.createElement("div");
      row.className = "talk-row " + (msg.role === "user" ? "is-user" : "is-role");
      if (msg.role !== "user" && person) row.appendChild(avatarNode(person, false));
      var bubble = document.createElement("div");
      bubble.className = "talk-bubble";
      var text = document.createElement("p");
      text.textContent = msg.text;
      bubble.appendChild(text);
      if (msg.role !== "user") {
        var tools = document.createElement("div");
        tools.className = "talk-bubble-tools";
        var read = document.createElement("button");
        read.type = "button";
        read.className = "btn-ghost";
        read.textContent = "朗读";
        read.addEventListener("click", function () { speak(msg.text, false); });
        tools.appendChild(read);
        var add = document.createElement("button");
        add.type = "button";
        add.className = "btn-secondary";
        add.textContent = "加入下一章大纲";
        add.addEventListener("click", function () {
          if (!window.NovelDesk || !NovelDesk.addNextBeat) return;
          if (NovelDesk.addNextBeat(msg.text)) say("已加入下一章大纲。");
        });
        tools.appendChild(add);
        bubble.appendChild(tools);
      }
      row.appendChild(bubble);
      root.appendChild(row);
      if (index === list.length - 1) row.scrollIntoView({ block: "nearest" });
    });
  }

  function contextText() {
    var snap = work();
    var lines = [];
    var world = snap.world || {};
    if (world.title || world.world_name) lines.push("世界：" + clip([world.world_name, world.title, world.era, world.core_conflict].filter(Boolean).join("，"), 280));
    (world.characters || []).slice(0, 6).forEach(function (ch) {
      lines.push(clip((ch.name || "") + "（" + (ch.role || "") + "）" + (ch.personality || "") + (ch.motivation || ""), 120));
    });
    ((snap.outline && snap.outline.chapters) || []).slice(0, 8).forEach(function (ch) {
      var beats = Array.isArray(ch.beats) ? ch.beats.join("；") : (ch.beats || "");
      lines.push(clip("第" + ch.number + "章 " + (ch.title || "") + " " + beats, 140));
    });
    (((snap.memory && snap.memory.summaries) || []).slice(-5)).forEach(function (item) {
      lines.push(clip("已写第" + item.number + "章：" + (item.summary || ""), 160));
    });
    return lines.join("\n").slice(0, 1800);
  }

  function systemPrompt(voice) {
    var style = work().language || "白话";
    var who = person || { name: "角色", role: "", blurb: "" };
    var persona = who.unmatched
      ? "资料里没有这份现成的人设，请按名字「" + who.name + "」和下面的世界观来演这个人。"
      : ("人设：" + clip(who.role + "。" + who.blurb, 500) + "。");
    var base = "你是小说角色「" + who.name + "」，只用第一人称说话。不要说自己是模型，不要写旁白标签。" +
      persona + "语言用" + style + "。" +
      "可以回答剧情和你自己的问题。如果对方问接下来该怎么办，用你的立场说出下一步打算，要具体。" +
      "\n资料（不要整段复述）：\n" + contextText();
    if (voice) base += "\n这是电话。只用口语，一到两句，不超过60个字。";
    return base;
  }

  function deepseekKey() {
    var input = $("apiKey");
    if (input && input.value.trim()) return input.value.trim();
    try {
      if (localStorage.getItem("novel_agent_remember") === "1") return (localStorage.getItem("novel_agent_api_key") || "").trim();
    } catch (e) { /* ignore */ }
    return "";
  }

  function explain(status, body) {
    var message = "";
    try { message = ((JSON.parse(body).error || {}).message) || ""; } catch (e) { /* ignore */ }
    if (status === 401 || /invalid|api key|unauthorized/i.test(message)) return "密钥错误：DeepSeek API Key 无效或已过期。";
    if (status === 402 || /insufficient|quota|balance/i.test(message)) return "余额不足：DeepSeek 账户额度已用完。";
    if (status === 429) return "请求过于频繁，请稍后再试。";
    return "对话失败（HTTP " + status + "）" + (message ? "：" + message.slice(0, 120) : "");
  }

  async function complete(history, voice) {
    var key = deepseekKey();
    if (!key) throw new Error("请先填写 DeepSeek API Key。");
    var messages = [{ role: "system", content: systemPrompt(voice) }];
    history.slice(-8).forEach(function (msg) {
      messages.push({ role: msg.role === "user" ? "user" : "assistant", content: msg.text });
    });
    var res;
    try {
      res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key },
        credentials: "omit",
        body: JSON.stringify({
          model: "deepseek-chat",
          messages: messages,
          temperature: 0.8,
          max_tokens: voice ? 180 : 500,
          stream: false
        })
      });
    } catch (e) {
      throw new Error("网络错误：连不上 DeepSeek，请检查网络后再试。");
    }
    var body = await res.text();
    if (!res.ok) throw new Error(explain(res.status, body));
    var content = ((((JSON.parse(body).choices || [])[0] || {}).message || {}).content) || "";
    content = String(content).trim();
    if (!content) throw new Error("模型返回空内容。");
    return content;
  }

  async function ask(text, opts) {
    opts = opts || {};
    person = currentPerson();
    if (!person) { say("先给这个角色起个名字。"); return; }
    text = String(text || "").trim();
    if (!text || callMode) return;
    callMode = true;
    var list = messages();
    list.push({ role: "user", text: text });
    saveMessages(list);
    renderLog();
    say(opts.voice ? "对方在听…" : "对方在想…");
    if ($("talkLive")) $("talkLive").textContent = text;
    try {
      var reply = await complete(list, !!opts.voice);
      list = messages();
      list.push({ role: "assistant", text: reply });
      saveMessages(list);
      renderLog();
      say("");
      if (opts.voice || calling) speak(reply, true);
    } catch (error) {
      say((error && error.message) || "没有说成。");
      if (calling) scheduleListen();
    } finally {
      callMode = false;
    }
  }

  function recognizer() {
    var Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    return Ctor ? new Ctor() : null;
  }

  function stopHearing() {
    if (!recognition) return;
    try { recognition.onend = null; recognition.stop(); } catch (e) { /* ignore */ }
    recognition = null;
  }

  function listen() {
    if (!calling || muted || speaking) return;
    var rec = recognizer();
    if (!rec) {
      showFallback("这个浏览器不能语音识别。可以在下面打字，回复仍会朗读。");
      return;
    }
    recognition = rec;
    rec.lang = "zh-CN";
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = function (event) {
      var said = "";
      try { said = event.results[0][0].transcript; } catch (e) { said = ""; }
      if ($("talkLive")) $("talkLive").textContent = said;
      if (said) ask(said, { voice: true });
    };
    rec.onerror = function (event) {
      var code = event && event.error;
      if (code === "not-allowed" || code === "service-not-allowed") {
        showFallback("没有麦克风权限。可以改用文字，回复仍会朗读。");
        return;
      }
      if (code === "no-speech" || code === "aborted") return;
      if ($("talkCallHint")) $("talkCallHint").textContent = "没有听清，可以再说一次，或改用文字。";
    };
    rec.onend = function () {
      if (calling && !muted && !speaking && !callMode && $("talkCallFallback").hidden) listen();
    };
    try { rec.start(); if ($("talkLive")) $("talkLive").textContent = "在听…"; }
    catch (e) { showFallback("麦克风没有打开。可以改用文字，回复仍会朗读。"); }
  }

  function showFallback(message) {
    stopHearing();
    $("talkCallHint").textContent = message;
    $("talkCallFallback").hidden = false;
  }

  function speak(text, resume) {
    if (!window.speechSynthesis || !text) {
      if (resume) scheduleListen();
      return;
    }
    speaking = true;
    stopHearing();
    window.speechSynthesis.cancel();
    var utter = new SpeechSynthesisUtterance(text);
    utter.lang = "zh-CN";
    var tune = voiceTune(person);
    utter.pitch = tune.pitch;
    utter.rate = tune.rate;
    var done = function () {
      speaking = false;
      if (resume) scheduleListen();
    };
    var guard = setTimeout(done, Math.min(8000, 1200 + text.length * 120));
    utter.onend = function () { clearTimeout(guard); done(); };
    utter.onerror = function () { clearTimeout(guard); done(); };
    window.speechSynthesis.speak(utter);
  }

  function scheduleListen() {
    if (calling && !muted) listen();
  }

  function tick() {
    var sec = Math.floor((Date.now() - startedAt) / 1000);
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    $("talkTimer").textContent = (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s;
  }

  function openCall() {
    person = currentPerson();
    if (!person) { say("先给这个角色起个名字。"); return; }
    calling = true;
    muted = false;
    $("talkMute").textContent = "静音";
    $("talkCallPane").hidden = false;
    $("talkCallName").textContent = person.name;
    var holder = $("talkCallAvatar");
    holder.innerHTML = "";
    holder.appendChild(avatarNode(person, true));
    $("talkCallHint").textContent = "";
    $("talkCallFallback").hidden = true;
    $("talkLive").textContent = "";
    startedAt = Date.now();
    tick();
    timerId = setInterval(tick, 1000);
    if (!recognizer()) showFallback("这个浏览器不能语音识别。可以在下面打字，回复仍会朗读。");
    else listen();
  }

  function closeCall() {
    calling = false;
    muted = false;
    speaking = false;
    stopHearing();
    if (window.speechSynthesis) window.speechSynthesis.cancel();
    clearInterval(timerId);
    $("talkCallPane").hidden = true;
  }

  $("talkCast").addEventListener("keydown", function (event) {
    if (event.target && event.target.tagName === "INPUT") return;
    if (!event.target.matches(".talk-tab-main")) return;
    if (!["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft"].includes(event.key)) return;
    event.preventDefault();
    var next = selected + (event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1);
    if (next < 0) next = SLOTS - 1;
    if (next >= SLOTS) next = 0;
    selectSlot(next);
    var tab = tabAt(next);
    var btn = tab && tab.querySelector(".talk-tab-main");
    if (btn) btn.focus();
  });
  $("talkForm").addEventListener("submit", function (event) {
    event.preventDefault();
    var input = $("talkInput");
    var text = input.value;
    input.value = "";
    ask(text, { voice: false });
  });
  document.querySelectorAll(".talk-quick button").forEach(function (btn) {
    btn.addEventListener("click", function () { ask(btn.getAttribute("data-q"), { voice: false }); });
  });
  $("talkClear").addEventListener("click", function () {
    person = currentPerson();
    if (!person) { say("这个角色还没有名字。"); return; }
    if (!window.confirm("清空和「" + person.name + "」的对话？")) return;
    saveMessages([]);
    renderLog();
  });
  $("talkCall").addEventListener("click", openCall);
  $("talkHang").addEventListener("click", closeCall);
  $("talkMute").addEventListener("click", function () {
    muted = !muted;
    $("talkMute").textContent = muted ? "取消静音" : "静音";
    if (muted) stopHearing();
    else listen();
  });
  $("talkCallFallback").addEventListener("submit", function (event) {
    event.preventDefault();
    var input = $("talkCallText");
    var text = input.value;
    input.value = "";
    ask(text, { voice: true });
  });

  window.NovelTalk = {
    refresh: function () {
      renderCast();
      renderLog();
    }
  };
  renderCast();
  renderLog();
})();
