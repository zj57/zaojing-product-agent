(function () {
  "use strict";

  if (!document.getElementById("comicPlot")) return;

  var lib = window.AgentLibrary;
  var API_URL = "https://api.deepseek.com/chat/completions";
  var LS_KEY = "novel_agent_api_key";
  var LS_REMEMBER = "novel_agent_remember";
  var LS_SEEDREAM_KEY = "novel_agent_seedream_key";
  var LS_SEEDREAM_REMEMBER = "novel_agent_seedream_remember";
  var LS_SEEDREAM_MODEL = "novel_agent_seedream_model";
  var LS_SEEDREAM_PROXY = "novel_agent_seedream_proxy";
  var JUMP_KEY = "novel_agent_comic_jump";
  var SHOTS = ["远景", "全景", "中景", "近景", "特写"];
  var STYLES = ["水墨漫画", "工笔", "日漫", "国漫"];
  var STYLE_PROMPT = {
    "水墨漫画": "黑白水墨漫画分镜，墨线清晰，大块留白，灰墨渲染",
    "工笔": "工笔重彩漫画分镜，线条精细，设色匀净",
    "日漫": "日式漫画分镜，干净线稿，网点阴影",
    "国漫": "中国漫画分镜，清晰线稿，色彩干净"
  };

  var state = {
    panels: [],
    busy: false,
    comicId: "",
    title: "",
    novelId: "",
    chapter: 0,
    chapterTitle: ""
  };

  function $(id) { return document.getElementById(id); }

  function say(text) {
    var node = $("comicStatus");
    if (node) node.textContent = text || "";
  }

  function clip(value, max) {
    return String(value || "").replace(/\s+/g, " ").trim().slice(0, max);
  }

  function defaultStyle() {
    var image = lib ? lib.settings().image.style : "水墨";
    if (image === "工笔") return "工笔";
    if (image === "写实") return "国漫";
    return "水墨漫画";
  }

  function loadKeys() {
    try {
      var remember = localStorage.getItem(LS_REMEMBER) === "1";
      $("rememberKey").checked = remember;
      if (remember) $("apiKey").value = localStorage.getItem(LS_KEY) || "";
      var rememberImage = localStorage.getItem(LS_SEEDREAM_REMEMBER) === "1";
      $("rememberSeedream").checked = rememberImage;
      if (rememberImage) $("seedreamKey").value = localStorage.getItem(LS_SEEDREAM_KEY) || "";
    } catch (e) { /* ignore */ }
  }

  function persistKeys() {
    try {
      if ($("rememberKey").checked && $("apiKey").value.trim()) {
        localStorage.setItem(LS_REMEMBER, "1");
        localStorage.setItem(LS_KEY, $("apiKey").value.trim());
      } else {
        localStorage.setItem(LS_REMEMBER, "0");
        localStorage.removeItem(LS_KEY);
      }
      if ($("rememberSeedream").checked && $("seedreamKey").value.trim()) {
        localStorage.setItem(LS_SEEDREAM_REMEMBER, "1");
        localStorage.setItem(LS_SEEDREAM_KEY, $("seedreamKey").value.trim());
      } else {
        localStorage.setItem(LS_SEEDREAM_REMEMBER, "0");
        localStorage.removeItem(LS_SEEDREAM_KEY);
      }
    } catch (e) { /* ignore */ }
  }

  function deepseekKey() { return ($("apiKey").value || "").trim(); }
  function seedreamKey() { return ($("seedreamKey").value || "").trim(); }

  function explainDeepseek(status, body) {
    var message = "";
    try { message = ((JSON.parse(body).error || {}).message) || ""; } catch (e) { /* ignore */ }
    var blob = message.toLowerCase();
    if (status === 401 || /invalid|authentication|api key|unauthorized/.test(blob)) return "密钥错误：DeepSeek API Key 无效或已过期。";
    if (status === 402 || /insufficient|balance|quota|欠费/.test(blob)) return "余额不足：DeepSeek 账户额度已用完。";
    if (status === 429) return "请求过于频繁，请稍后再试。";
    return "分镜失败（HTTP " + status + "）" + (message ? "：" + message.slice(0, 140) : "");
  }

  function extractJson(text) {
    var raw = String(text || "").trim();
    if (raw.indexOf("```") === 0) raw = raw.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "").trim();
    try { return JSON.parse(raw); } catch (e) { /* fall through */ }
    var start = raw.indexOf("{");
    var end = raw.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(raw.slice(start, end + 1));
    throw new Error("分镜没有解析出来，请再试一次。");
  }

  async function chat(messages) {
    var key = deepseekKey();
    if (!key) throw new Error("请先填写 DeepSeek API Key。");
    var res;
    try {
      res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key },
        credentials: "omit",
        body: JSON.stringify({
          model: "deepseek-chat",
          messages: messages,
          temperature: 0.7,
          max_tokens: 4096,
          stream: false,
          response_format: { type: "json_object" }
        })
      });
    } catch (e) {
      throw new Error("网络错误：连不上 DeepSeek，请检查网络后再试。");
    }
    var body = await res.text();
    if (!res.ok) throw new Error(explainDeepseek(res.status, body));
    var content = ((((JSON.parse(body).choices || [])[0] || {}).message || {}).content) || "";
    if (!String(content).trim()) throw new Error("模型返回空内容。");
    return content;
  }

  function protagonistLook() {
    var novelId = $("comicNovel") && $("comicNovel").value;
    if (lib && lib.leadLook) {
      var lead = lib.leadLook(novelId || "");
      if (lead && lead.description) return clip(lead.description, 280);
    }
    try {
      var data = JSON.parse(localStorage.getItem("novel_agent_look") || "null");
      if (!data || typeof data !== "object") return "";
      return clip(data.description || "", 280);
    } catch (e) { return ""; }
  }

  async function referenceImage() {
    try {
      var novelId = $("comicNovel") && $("comicNovel").value;
      var id = "";
      if (lib && lib.leadLook) {
        var lead = lib.leadLook(novelId || "");
        id = (lead && lead.imageId) || "";
      }
      if (!id) {
        var data = JSON.parse(localStorage.getItem("novel_agent_look") || "null");
        id = data && data.currentId;
      }
      if (!id || !window.Seedream) return "";
      var blob = await lib.getImage(id);
      if (!blob) return "";
      return Seedream.blobToDataUrl(blob);
    } catch (e) { return ""; }
  }

  function novelChapters(card) {
    var snapshot = (card && card.snapshot) || {};
    var chapters = snapshot.chapters || [];
    var titled = {};
    ((snapshot.outline && snapshot.outline.chapters) || []).forEach(function (ch) {
      if (ch) titled[Number(ch.number)] = ch.title || "";
    });
    return chapters.filter(function (ch) {
      return ch && String(ch.text || "").trim();
    }).map(function (ch) {
      return {
        number: Number(ch.number) || 0,
        title: ch.title || titled[Number(ch.number)] || "",
        text: String(ch.text)
      };
    });
  }

  function fillNovels(selectedId) {
    var select = $("comicNovel");
    var current = selectedId || select.value;
    select.innerHTML = "";
    var blank = document.createElement("option");
    blank.value = "";
    blank.textContent = "不选，直接贴剧情";
    select.appendChild(blank);
    (lib.library().novels || []).forEach(function (card) {
      var option = document.createElement("option");
      option.value = card.id;
      option.textContent = card.title || "未题";
      select.appendChild(option);
    });
    select.value = current;
    if (select.value !== current) select.value = "";
    fillChapters();
  }

  function selectedNovel() {
    var id = $("comicNovel").value;
    return id ? lib.getNovel(id) : null;
  }

  function fillChapters(selectedNumber) {
    var select = $("comicChapter");
    var novel = selectedNovel();
    select.innerHTML = "";
    var chapters = novelChapters(novel);
    if (!novel) {
      select.disabled = true;
      var wait = document.createElement("option");
      wait.value = "";
      wait.textContent = "先选小说";
      select.appendChild(wait);
      return;
    }
    select.disabled = !chapters.length;
    if (!chapters.length) {
      var empty = document.createElement("option");
      empty.value = "";
      empty.textContent = "这部小说还没有正文";
      select.appendChild(empty);
      return;
    }
    var none = document.createElement("option");
    none.value = "";
    none.textContent = "不指定章节";
    select.appendChild(none);
    chapters.forEach(function (ch) {
      var option = document.createElement("option");
      option.value = String(ch.number);
      option.textContent = "第 " + ch.number + " 章" + (ch.title ? "　" + ch.title : "");
      select.appendChild(option);
    });
    if (selectedNumber) select.value = String(selectedNumber);
  }

  function applyChapter(number) {
    var novel = selectedNovel();
    var found = novelChapters(novel).filter(function (ch) { return String(ch.number) === String(number); })[0];
    if (!found) return;
    $("comicPlot").value = found.text;
    state.novelId = novel.id;
    state.chapter = found.number;
    state.chapterTitle = found.title || "";
    state.title = (novel.title || "未题") + " · 第" + found.number + "章";
  }

  function readJump() {
    try {
      var raw = sessionStorage.getItem(JUMP_KEY);
      if (!raw) return null;
      sessionStorage.removeItem(JUMP_KEY);
      var data = JSON.parse(raw);
      return data && typeof data === "object" ? data : null;
    } catch (e) { return null; }
  }

  function panelCount() {
    var n = parseInt($("comicCount").value, 10);
    return n === 4 || n === 8 ? n : 6;
  }

  function currentStyle() {
    var value = $("comicStyle").value;
    return STYLES.indexOf(value) >= 0 ? value : "水墨漫画";
  }

  function blankPanel() {
    return { shot: "中景", scene: "", characters: "", action: "", dialogue: "", narration: "", imageUrl: "", imageId: "", error: "" };
  }

  function normalizePanels(raw, count) {
    var list = Array.isArray(raw) ? raw : [];
    var panels = [];
    for (var i = 0; i < count; i++) {
      var item = list[i] || {};
      var shot = SHOTS.indexOf(item.shot) >= 0 ? item.shot : "中景";
      panels.push({
        shot: shot,
        scene: clip(item.scene, 200),
        characters: clip(item.characters, 120),
        action: clip(item.action, 200),
        dialogue: clip(item.dialogue, 80),
        narration: clip(item.narration, 80),
        imageUrl: "",
        imageId: item.imageId || "",
        error: ""
      });
    }
    return panels;
  }

  async function buildBoard() {
    if (state.busy) return;
    var plot = $("comicPlot").value.trim();
    if (!plot) {
      say("先选一章，或贴一段剧情。");
      $("comicPlot").focus();
      return;
    }
    persistKeys();
    var count = panelCount();
    var look = protagonistLook();
    state.busy = true;
    $("btnBoard").disabled = true;
    say("正在拆成 " + count + " 格…");
    try {
      var raw = await chat([
        { role: "system", content: "你是漫画分镜编辑。把剧情拆成恰好指定格数。每格只写这一格看得到的事。shot 只能是远景、全景、中景、近景、特写。dialogue 是角色说的话，没有就空字符串。narration 是旁白，没有就空字符串。不要把对白写进 scene 或 action。只输出 JSON：{\"title\":\"\",\"panels\":[{\"shot\":\"中景\",\"scene\":\"\",\"characters\":\"\",\"action\":\"\",\"dialogue\":\"\",\"narration\":\"\"}]}" },
        { role: "user", content: "格数：" + count + "\n主角外貌（出场的主角要符合，不要把这段写成对白）：\n" + (look || "（未定制，请按剧情里的描写）") + "\n\n剧情：\n" + plot.slice(0, 4000) }
      ]);
      var data = extractJson(raw);
      state.panels = normalizePanels(data.panels, count);
      state.title = clip(data.title, 40) || state.title || "未题漫画";
      state.novelId = $("comicNovel").value || state.novelId || "";
      state.chapter = parseInt($("comicChapter").value, 10) || state.chapter || 0;
      renderBoard();
      composePage();
      say("分镜好了，可以改字，再生成画面。");
    } catch (error) {
      say((error && error.message) || "分镜没有完成。");
    } finally {
      state.busy = false;
      $("btnBoard").disabled = false;
    }
  }

  function field(label, value, onInput, multiline) {
    var wrap = document.createElement("label");
    wrap.className = "field";
    var span = document.createElement("span");
    span.textContent = label;
    wrap.appendChild(span);
    var input = document.createElement(multiline ? "textarea" : "input");
    if (!multiline) input.type = "text";
    input.value = value || "";
    input.addEventListener("input", function () { onInput(input.value); });
    wrap.appendChild(input);
    return wrap;
  }

  function renderBoard() {
    var root = $("board");
    root.innerHTML = "";
    $("boardSection").hidden = false;
    state.panels.forEach(function (panel, index) {
      var card = document.createElement("article");
      card.className = "comic-card";
      var head = document.createElement("div");
      head.className = "comic-card-head";
      var title = document.createElement("h3");
      title.textContent = "第 " + (index + 1) + " 格";
      head.appendChild(title);
      var again = document.createElement("button");
      again.type = "button";
      again.className = "btn-secondary";
      again.textContent = "重新生成";
      again.addEventListener("click", function () { drawOne(index); });
      head.appendChild(again);
      card.appendChild(head);

      var body = document.createElement("div");
      body.className = "comic-card-body";
      var thumb = document.createElement("img");
      thumb.className = "comic-thumb";
      thumb.alt = "第 " + (index + 1) + " 格";
      thumb.id = "comicThumb" + index;
      if (panel.imageUrl) thumb.src = panel.imageUrl;
      else thumb.hidden = true;
      body.appendChild(thumb);

      var fields = document.createElement("div");
      fields.className = "comic-fields";
      var shot = document.createElement("label");
      shot.className = "field";
      var shotLabel = document.createElement("span");
      shotLabel.textContent = "景别";
      shot.appendChild(shotLabel);
      var shotSelect = document.createElement("select");
      SHOTS.forEach(function (name) {
        var option = document.createElement("option");
        option.textContent = name;
        shotSelect.appendChild(option);
      });
      shotSelect.value = panel.shot;
      shotSelect.addEventListener("change", function () {
        panel.shot = shotSelect.value;
        composePage();
      });
      shot.appendChild(shotSelect);
      fields.appendChild(shot);
      fields.appendChild(field("场景", panel.scene, function (value) { panel.scene = value; }, true));
      fields.appendChild(field("出场角色", panel.characters, function (value) { panel.characters = value; }, false));
      fields.appendChild(field("动作表情", panel.action, function (value) { panel.action = value; }, true));
      fields.appendChild(field("对白", panel.dialogue, function (value) { panel.dialogue = value; composePage(); }, false));
      fields.appendChild(field("旁白", panel.narration, function (value) { panel.narration = value; composePage(); }, false));
      body.appendChild(fields);
      card.appendChild(body);
      var note = document.createElement("p");
      note.className = "comic-note";
      note.id = "comicNote" + index;
      note.textContent = panel.error || (panel.imageUrl ? "完成" : "还没有画面");
      card.appendChild(note);
      root.appendChild(card);
    });
    $("btnDownload").disabled = false;
    $("btnSaveComic").disabled = false;
  }

  function setNote(index, text) {
    var note = $("comicNote" + index);
    if (note) note.textContent = text;
  }

  function showThumb(index) {
    var img = $("comicThumb" + index);
    var panel = state.panels[index];
    if (!img || !panel || !panel.imageUrl) return;
    img.hidden = false;
    img.src = panel.imageUrl;
  }

  function panelPrompt(panel, index) {
    var look = protagonistLook();
    var parts = [
      STYLE_PROMPT[currentStyle()] || STYLE_PROMPT["水墨漫画"],
      "单格漫画画面，" + (panel.shot || "中景"),
      "场景：" + clip(panel.scene, 120),
      "角色：" + clip(panel.characters, 80),
      "动作与表情：" + clip(panel.action, 120)
    ];
    if (look) parts.push("主角外貌保持一致：" + look);
    parts.push("画面中不要出现任何文字、对白、旁白、字幕、水印或印章");
    return parts.filter(Boolean).join("。").slice(0, 700);
  }

  async function requestPanel(panel, index) {
    var images = await referenceImage();
    var body = {
      model: (localStorage.getItem(LS_SEEDREAM_MODEL) || "").trim() || Seedream.DEFAULT_MODEL,
      prompt: panelPrompt(panel, index),
      size: Seedream.SIZE,
      response_format: "b64_json",
      output_format: "png",
      watermark: false
    };
    if (images) body.image = images;
    var proxy = (localStorage.getItem(LS_SEEDREAM_PROXY) || "").trim() || Seedream.DEFAULT_PROXY;
    return Seedream.request(proxy, seedreamKey(), body);
  }

  async function drawOne(index) {
    if (state.busy) return;
    if (!seedreamKey()) {
      say("请先填写 Seedream API Key。");
      $("seedreamKey").focus();
      return;
    }
    persistKeys();
    var panel = state.panels[index];
    if (!panel) return;
    state.busy = true;
    setBusy(true);
    setNote(index, "正在绘制…");
    say("正在绘制第 " + (index + 1) + " 格…");
    try {
      panel.imageUrl = await requestPanel(panel, index);
      panel.error = "";
      setNote(index, "完成");
      showThumb(index);
      await composePage();
      say("第 " + (index + 1) + " 格画好了。");
    } catch (error) {
      panel.error = (error && error.message) || "这一格没有画出来。";
      setNote(index, panel.error);
      say(panel.error);
    } finally {
      state.busy = false;
      setBusy(false);
    }
  }

  async function drawAll() {
    if (state.busy || !state.panels.length) return;
    if (!seedreamKey()) {
      say("请先填写 Seedream API Key。");
      $("seedreamKey").focus();
      return;
    }
    persistKeys();
    state.busy = true;
    setBusy(true);
    for (var i = 0; i < state.panels.length; i++) {
      setNote(i, "正在绘制…");
      say("正在绘制第 " + (i + 1) + " / " + state.panels.length + " 格…");
      try {
        state.panels[i].imageUrl = await requestPanel(state.panels[i], i);
        state.panels[i].error = "";
        setNote(i, "完成");
        showThumb(i);
      } catch (error) {
        state.panels[i].error = (error && error.message) || "这一格没有画出来。";
        setNote(i, state.panels[i].error);
      }
      await composePage();
    }
    var failed = state.panels.filter(function (panel) { return panel.error; }).length;
    say(failed ? "有 " + failed + " 格没画成，可以单格重新生成。" : "全部画好了。可以下载，或保存到我的作品。");
    state.busy = false;
    setBusy(false);
  }

  function setBusy(busy) {
    $("btnBoard").disabled = busy;
    $("btnDraw").disabled = busy;
    document.querySelectorAll(".comic-card .btn-secondary").forEach(function (button) { button.disabled = busy; });
  }

  function wrapText(ctx, text, maxWidth) {
    var lines = [];
    var line = "";
    var source = String(text || "").trim();
    for (var i = 0; i < source.length; i++) {
      var next = line + source.charAt(i);
      if (ctx.measureText(next).width > maxWidth && line) {
        lines.push(line);
        line = source.charAt(i);
      } else line = next;
    }
    if (line) lines.push(line);
    if (lines.length > 3) {
      lines = lines.slice(0, 3);
      lines[2] = lines[2].replace(/.$/, "…");
    }
    return lines;
  }

  function roundRect(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawCover(ctx, img, x, y, w, h) {
    var scale = Math.max(w / img.width, h / img.height);
    var dw = img.width * scale;
    var dh = img.height * scale;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    ctx.restore();
  }

  function drawCaption(ctx, text, x, y, w, place) {
    if (!String(text || "").trim()) return;
    ctx.font = "22px Songti SC, STSong, serif";
    var lines = wrapText(ctx, text, w - 28);
    if (!lines.length) return;
    var lineH = 30;
    var boxH = lines.length * lineH + 16;
    var boxY = place === "top" ? y + 12 : y - boxH - 12;
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#1a1a1a";
    ctx.lineWidth = 2;
    roundRect(ctx, x + 10, boxY, w - 20, boxH, place === "bottom" ? 18 : 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#1a1a1a";
    ctx.textBaseline = "top";
    lines.forEach(function (line, i) {
      ctx.fillText(line, x + 22, boxY + 8 + i * lineH);
    });
  }

  var composeToken = 0;

  function composePage() {
    var token = ++composeToken;
    var canvas = $("comicPage");
    var count = state.panels.length || panelCount();
    var cols = 2;
    var rows = Math.ceil(count / cols);
    var pageW = 1200;
    var margin = 36;
    var gap = 16;
    var cellW = (pageW - margin * 2 - gap) / cols;
    var cellH = Math.round(cellW * 0.86);
    var pageH = margin * 2 + rows * cellH + (rows - 1) * gap;
    canvas.width = pageW;
    canvas.height = pageH;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, pageW, pageH);
    var jobs = [];
    state.panels.forEach(function (panel, index) {
      var col = index % cols;
      var row = Math.floor(index / cols);
      var x = margin + col * (cellW + gap);
      var y = margin + row * (cellH + gap);
      ctx.fillStyle = "#f7f5f2";
      ctx.fillRect(x, y, cellW, cellH);
      ctx.strokeStyle = "#1a1a1a";
      ctx.lineWidth = 6;
      ctx.strokeRect(x + 3, y + 3, cellW - 6, cellH - 6);
      if (!panel.imageUrl) {
        drawCaption(ctx, panel.narration, x, y, cellW, "top");
        drawCaption(ctx, panel.dialogue, x, y + cellH, cellW, "bottom");
        return;
      }
      jobs.push(new Promise(function (resolve) {
        var img = new Image();
        img.onload = function () {
          if (token === composeToken) {
            drawCover(ctx, img, x + 8, y + 8, cellW - 16, cellH - 16);
            drawCaption(ctx, panel.narration, x, y, cellW, "top");
            drawCaption(ctx, panel.dialogue, x, y + cellH, cellW, "bottom");
          }
          resolve();
        };
        img.onerror = function () { resolve(); };
        img.src = panel.imageUrl;
      }));
    });
    $("btnDownload").disabled = !state.panels.length;
    $("btnSaveComic").disabled = !state.panels.length;
    return Promise.all(jobs);
  }

  function canvasBlob() {
    return new Promise(function (resolve) {
      $("comicPage").toBlob(function (blob) { resolve(blob); }, "image/png");
    });
  }

  function downloadPage() {
    composePage().then(canvasBlob).then(function (blob) {
      if (!blob) return;
      var url = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = url;
      a.download = (lib.safeName ? lib.safeName(state.title) : "漫画") + ".png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });
  }

  function thumbOf(blob) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        var canvas = document.createElement("canvas");
        canvas.width = 180;
        canvas.height = Math.max(1, Math.round(img.height * (180 / img.width)));
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL("image/jpeg", 0.72));
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(""); };
      img.src = url;
    });
  }

  async function saveComic() {
    if (!state.panels.length) return;
    say("正在保存…");
    await composePage();
    var pageBlob = await canvasBlob();
    if (!pageBlob) { say("这一页还拼不出来。"); return; }
    if (!state.comicId) state.comicId = "m" + Date.now().toString(36);
    var pageImageId = state.comicId + "-page";
    await lib.putImage(pageImageId, pageBlob);
    for (var i = 0; i < state.panels.length; i++) {
      var panel = state.panels[i];
      if (!panel.imageUrl) continue;
      panel.imageId = state.comicId + "-p" + (i + 1);
      try { await lib.putImage(panel.imageId, Seedream.dataUrlToBlob(panel.imageUrl)); }
      catch (e) { panel.imageId = ""; }
    }
    var thumb = await thumbOf(pageBlob);
    var card = lib.upsertComic({
      id: state.comicId,
      title: state.title || "未题漫画",
      style: currentStyle(),
      chapter: state.chapter,
      chapterTitle: state.chapterTitle,
      novelId: state.novelId || $("comicNovel").value || "",
      plot: $("comicPlot").value.trim(),
      pageImageId: pageImageId,
      thumb: thumb,
      panels: state.panels
    });
    if (!card) { say("没有存下。请稍后再试，或先清一点本机空间。"); return; }
    state.comicId = card.id;
    say("已保存到我的作品。");
  }

  async function loadSaved(id) {
    var card = lib.getComic(id);
    if (!card) { say("没有找到这页漫画。"); return; }
    state.comicId = card.id;
    state.title = card.title || "";
    state.novelId = card.novelId || "";
    state.chapter = card.chapter || 0;
    state.chapterTitle = card.chapterTitle || "";
    state.panels = (card.panels || []).map(function (panel) {
      return {
        shot: panel.shot || "中景",
        scene: panel.scene || "",
        characters: panel.characters || "",
        action: panel.action || "",
        dialogue: panel.dialogue || "",
        narration: panel.narration || "",
        imageUrl: "",
        imageId: panel.imageId || "",
        error: ""
      };
    });
    if (card.style && STYLES.indexOf(card.style) >= 0) $("comicStyle").value = card.style;
    if ($("comicPlot") && card.plot) $("comicPlot").value = card.plot;
    if (card.novelId) {
      $("comicNovel").value = card.novelId;
      fillChapters(card.chapter);
    }
    renderBoard();
    await Promise.all(state.panels.map(function (panel, index) {
      if (!panel.imageId) return Promise.resolve();
      return lib.getImage(panel.imageId).then(function (blob) {
        if (!blob) return;
        return Seedream.blobToDataUrl(blob).then(function (url) {
          panel.imageUrl = url;
          showThumb(index);
        });
      });
    }));
    composePage();
    say("已打开保存的漫画。");
  }

  function bootSource() {
    var params = new URLSearchParams(location.search);
    var savedId = (params.get("comic") || "").trim();
    if (savedId && lib.getComic(savedId)) {
      loadSaved(savedId);
      return;
    }
    var jump = readJump();
    var workId = (params.get("work") || (jump && jump.novelId) || "").trim();
    var chapter = params.get("chapter") || (jump && jump.chapter) || "";
    if (workId && lib.getNovel(workId)) {
      $("comicNovel").value = workId;
      fillChapters(chapter);
      if (chapter) applyChapter(chapter);
    }
    if (jump && jump.text && (!chapter || String(jump.chapter) === String(chapter))) {
      $("comicPlot").value = jump.text;
      state.title = jump.title ? (jump.title + (jump.chapter ? " · 第" + jump.chapter + "章" : "")) : state.title;
      state.chapterTitle = jump.chapterTitle || state.chapterTitle;
      state.chapter = Number(jump.chapter) || state.chapter;
      state.novelId = jump.novelId || state.novelId;
    }
    if (savedId) say("没有找到这页漫画。");
  }

  $("comicStyle").value = defaultStyle();
  loadKeys();
  fillNovels();
  $("comicNovel").addEventListener("change", function () {
    state.novelId = $("comicNovel").value;
    fillChapters();
  });
  $("comicChapter").addEventListener("change", function () {
    if ($("comicChapter").value) applyChapter($("comicChapter").value);
  });
  $("comicStyle").addEventListener("change", function () { if (state.panels.length) composePage(); });
  ["apiKey", "seedreamKey", "rememberKey", "rememberSeedream"].forEach(function (id) {
    $(id).addEventListener("change", persistKeys);
  });
  $("btnBoard").addEventListener("click", buildBoard);
  $("btnDraw").addEventListener("click", drawAll);
  $("btnDownload").addEventListener("click", downloadPage);
  $("btnSaveComic").addEventListener("click", saveComic);
  bootSource();
})();
