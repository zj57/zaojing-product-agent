/* Settings and the local library of novels and characters.
   Everything here stays in this browser. API keys are not part of the backup. */
(function (global) {
  "use strict";

  var VERSION = "1.3.0";
  var LS_SETTINGS = "novel_agent_settings";
  var LS_LIBRARY = "novel_agent_library";
  var LS_WORK = "novel_agent_work";
  var LS_LOOK = "novel_agent_look";
  var LS_ELEMENTS = "novel_agent_elements";
  var DB_NAME = "novel_agent_paintings";
  var DB_STORE = "images";

  var GENRES = ["古风武侠", "仙侠", "都市", "悬疑", "科幻", "言情"];
  var POVS = ["第一人称", "第三人称"];
  var LANGS = ["白话", "半文言"];
  var STYLES = ["水墨", "工笔", "写实"];
  var RATIOS = ["3:4", "1:1", "16:9", "9:16"];
  var FONT_SIZES = [15, 17, 19, 22];
  var LINE_HEIGHTS = [1.6, 1.95, 2.3];
  var SIZES = { "3:4": "1344x1792", "1:1": "1536x1536", "16:9": "1792x1024", "9:16": "1024x1792" };
  var STYLE_TEXT = {
    "水墨": "2D 国风水墨动画立绘，墨线勾勒，全身站姿，山水云雾背景。保持参考图的绘画风格。",
    "工笔": "2D 国风工笔重彩立绘，线条精细，设色匀净，全身站姿，素净浅色背景。",
    "写实": "写实风格角色立绘，光影自然，全身站姿，背景简洁。"
  };

  function defaults() {
    return {
      writing: { genre: "古风武侠", pov: "第三人称", chapterWords: 2000, language: "白话" },
      image: { style: "水墨", ratio: "3:4" },
      editor: { autosave: true, fontSize: 17, lineHeight: 1.95 }
    };
  }

  function oneOf(value, list, fallback) {
    return list.indexOf(value) >= 0 ? value : fallback;
  }

  function settings() {
    var base = defaults();
    try {
      var raw = JSON.parse(localStorage.getItem(LS_SETTINGS) || "null");
      if (!raw || typeof raw !== "object") return base;
      var writing = raw.writing || {};
      var image = raw.image || {};
      var editor = raw.editor || {};
      var words = parseInt(writing.chapterWords, 10);
      base.writing.genre = oneOf(writing.genre, GENRES, base.writing.genre);
      base.writing.pov = oneOf(writing.pov, POVS, base.writing.pov);
      base.writing.language = oneOf(writing.language, LANGS, base.writing.language);
      if (words >= 400 && words <= 8000) base.writing.chapterWords = words;
      base.image.style = oneOf(image.style, STYLES, base.image.style);
      base.image.ratio = oneOf(image.ratio, RATIOS, base.image.ratio);
      if (typeof editor.autosave === "boolean") base.editor.autosave = editor.autosave;
      var size = Number(editor.fontSize);
      var leading = Number(editor.lineHeight);
      if (FONT_SIZES.indexOf(size) >= 0) base.editor.fontSize = size;
      if (LINE_HEIGHTS.indexOf(leading) >= 0) base.editor.lineHeight = leading;
    } catch (e) { /* keep defaults */ }
    return base;
  }

  function saveSettings(next) {
    var current = settings();
    var writing = Object.assign({}, current.writing, next && next.writing);
    var image = Object.assign({}, current.image, next && next.image);
    var editor = Object.assign({}, current.editor, next && next.editor);
    var stored = { writing: writing, image: image, editor: editor };
    localStorage.setItem(LS_SETTINGS, JSON.stringify(stored));
    applyEditor();
    return settings();
  }

  function autosave() {
    return !!settings().editor.autosave;
  }

  function applyEditor() {
    var editor = settings().editor;
    var root = document.documentElement;
    root.style.setProperty("--editor-font", editor.fontSize + "px");
    root.style.setProperty("--editor-leading", String(editor.lineHeight));
  }

  function emptyLibrary() {
    return { novels: [], characters: [], comics: [] };
  }

  function defaultLookEntry(card) {
    var look = card && card.look && typeof card.look === "object" ? JSON.parse(JSON.stringify(card.look)) : {};
    return {
      id: uid("l"),
      name: "默认",
      look: look,
      imageId: (card && (card.imageId || look.currentId)) || "",
      thumb: (card && card.thumb) || ""
    };
  }

  function normalizeCharacter(card, index) {
    if (!card || typeof card !== "object") return false;
    var changed = false;
    if (card.novelId == null) { card.novelId = ""; changed = true; }
    if (card.role !== "lead" && card.role !== "support") {
      card.role = index === 0 ? "lead" : "support";
      changed = true;
    }
    if (!Array.isArray(card.looks) || !card.looks.length) {
      card.looks = [defaultLookEntry(card)];
      card.defaultLookId = card.looks[0].id;
      changed = true;
    }
    if (!card.defaultLookId || !card.looks.some(function (look) { return look && look.id === card.defaultLookId; })) {
      card.defaultLookId = card.looks[0].id;
      changed = true;
    }
    var chosen = null;
    card.looks.forEach(function (look) { if (look && look.id === card.defaultLookId) chosen = look; });
    if (chosen && chosen.look) {
      card.look = chosen.look;
      card.imageId = chosen.imageId || (chosen.look && chosen.look.currentId) || "";
      if (chosen.thumb) card.thumb = chosen.thumb;
    }
    return changed;
  }

  function library() {
    var lib = emptyLibrary();
    try {
      var raw = JSON.parse(localStorage.getItem(LS_LIBRARY) || "null");
      if (raw && typeof raw === "object") {
        lib.novels = Array.isArray(raw.novels) ? raw.novels : [];
        lib.characters = Array.isArray(raw.characters) ? raw.characters : [];
        lib.comics = Array.isArray(raw.comics) ? raw.comics : [];
      }
    } catch (e) { /* keep empty */ }
    var dirty = false;
    lib.characters.forEach(function (card, index) {
      if (normalizeCharacter(card, index)) dirty = true;
    });
    if (dirty) saveLibrary(lib);
    return lib;
  }

  function saveLibrary(lib) {
    localStorage.setItem(LS_LIBRARY, JSON.stringify(lib));
  }

  function uid(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function textCount(snapshot) {
    var words = 0;
    var chapters = 0;
    (snapshot.chapters || []).forEach(function (ch) {
      var text = String((ch && ch.text) || "").trim();
      if (!text) return;
      chapters += 1;
      words += text.replace(/\s+/g, "").length;
    });
    return { wordCount: words, chapterCount: chapters };
  }

  function novelTitle(snapshot) {
    return (snapshot.outline && snapshot.outline.title)
      || (snapshot.world && (snapshot.world.title || snapshot.world.world_name))
      || (snapshot.idea ? String(snapshot.idea).trim().slice(0, 24) : "")
      || "未题";
  }

  function novelWorthSaving(snapshot) {
    if (!snapshot) return false;
    if (snapshot.world) return true;
    if ((snapshot.chapters || []).some(function (ch) { return ch && String(ch.text || "").trim(); })) return true;
    return !!String(snapshot.idea || "").trim();
  }

  function upsertNovel(snapshot) {
    if (!novelWorthSaving(snapshot)) return null;
    var lib = library();
    var id = snapshot.libraryId || uid("n");
    var copy = JSON.parse(JSON.stringify(snapshot));
    copy.libraryId = id;
    var counts = textCount(copy);
    var existing = null;
    lib.novels.forEach(function (item) { if (item && item.id === id) existing = item; });
    var card = {
      id: id,
      title: novelTitle(copy),
      genre: copy.genre || "",
      chapterCount: counts.chapterCount,
      wordCount: counts.wordCount,
      updatedAt: Date.now(),
      createdAt: existing && existing.createdAt ? existing.createdAt : Date.now(),
      snapshot: copy
    };
    var next = lib.novels.filter(function (item) { return item && item.id !== id; });
    next.unshift(card);
    lib.novels = next;
    saveLibrary(lib);
    return card;
  }

  function upsertCharacter(record) {
    if (!record || !record.look) return null;
    var lib = library();
    var id = record.id || (record.look && record.look.libraryId) || uid("c");
    var look = JSON.parse(JSON.stringify(record.look));
    look.libraryId = id;
    var existing = null;
    lib.characters.forEach(function (item) { if (item && item.id === id) existing = item; });
    if (existing) normalizeCharacter(existing, 0);
    var looks = existing && existing.looks ? JSON.parse(JSON.stringify(existing.looks)) : [];
    var lookId = record.lookId || (looks[0] && looks[0].id) || uid("l");
    var previous = null;
    looks.forEach(function (item) { if (item && item.id === lookId) previous = item; });
    var entry = {
      id: lookId,
      name: String(record.lookName || (previous && previous.name) || "默认").slice(0, 12),
      look: look,
      imageId: record.imageId || look.currentId || (previous && previous.imageId) || "",
      thumb: record.thumb || (previous && previous.thumb) || ""
    };
    if (previous) {
      looks = looks.map(function (item) { return item && item.id === lookId ? entry : item; });
    } else looks.unshift(entry);
    var novelId = record.novelId != null ? String(record.novelId) : (existing && existing.novelId) || "";
    var role = record.role === "lead" || record.role === "support" ? record.role : (existing && existing.role) || "";
    if (role !== "lead" && role !== "support") {
      var hasLead = lib.characters.some(function (item) {
        return item && item.id !== id && (item.novelId || "") === novelId && item.role === "lead";
      });
      role = hasLead ? "support" : "lead";
    }
    var defaultLookId = record.defaultLookId || (existing && existing.defaultLookId) || lookId;
    if (!looks.some(function (item) { return item && item.id === defaultLookId; })) defaultLookId = lookId;
    var chosen = null;
    looks.forEach(function (item) { if (item && item.id === defaultLookId) chosen = item; });
    var card = {
      id: id,
      name: String(record.name || (existing && existing.name) || "未命名角色").slice(0, 24),
      novelId: novelId,
      role: role,
      defaultLookId: defaultLookId,
      looks: looks,
      thumb: (chosen && chosen.thumb) || record.thumb || "",
      imageId: (chosen && chosen.imageId) || "",
      look: (chosen && chosen.look) || look,
      updatedAt: Date.now(),
      createdAt: existing && existing.createdAt ? existing.createdAt : Date.now()
    };
    var next = lib.characters.filter(function (item) { return item && item.id !== id; });
    next.unshift(card);
    lib.characters = next;
    saveLibrary(lib);
    return card;
  }

  function updateCharacter(id, patch) {
    var lib = library();
    var card = null;
    lib.characters.forEach(function (item) { if (item && item.id === id) card = item; });
    if (!card) return null;
    normalizeCharacter(card, 0);
    patch = patch || {};
    if (patch.name != null) card.name = String(patch.name).slice(0, 24);
    if (patch.novelId != null) card.novelId = String(patch.novelId);
    if (patch.role === "lead" || patch.role === "support") card.role = patch.role;
    if (patch.defaultLookId && card.looks.some(function (look) { return look && look.id === patch.defaultLookId; })) {
      card.defaultLookId = patch.defaultLookId;
    }
    if (patch.lookName && patch.lookId) {
      card.looks.forEach(function (look) {
        if (look && look.id === patch.lookId) look.name = String(patch.lookName).slice(0, 12);
      });
    }
    if (patch.removeLookId && card.looks.length > 1) {
      card.looks = card.looks.filter(function (look) { return look && look.id !== patch.removeLookId; });
      if (card.defaultLookId === patch.removeLookId) card.defaultLookId = card.looks[0].id;
    }
    var chosen = null;
    card.looks.forEach(function (look) { if (look && look.id === card.defaultLookId) chosen = look; });
    if (chosen) {
      card.look = chosen.look;
      card.imageId = chosen.imageId || "";
      if (chosen.thumb) card.thumb = chosen.thumb;
    }
    card.updatedAt = Date.now();
    saveLibrary(lib);
    return card;
  }

  function patchNovel(id, fn) {
    var lib = library();
    var card = null;
    lib.novels.forEach(function (item) { if (item && item.id === id) card = item; });
    if (!card || typeof fn !== "function") return null;
    fn(card);
    card.updatedAt = Date.now();
    saveLibrary(lib);
    return card;
  }

  function leadLook(novelId) {
    var people = library().characters.filter(function (card) {
      return card && card.role === "lead" && (novelId ? (card.novelId || "") === novelId : true);
    });
    var card = people[0];
    if (!card) return null;
    var chosen = null;
    (card.looks || []).forEach(function (look) { if (look && look.id === card.defaultLookId) chosen = look; });
    chosen = chosen || (card.looks || [])[0];
    var stored = (chosen && chosen.look) || card.look || {};
    return {
      name: card.name || "",
      description: stored.description || "",
      imageId: (chosen && chosen.imageId) || stored.currentId || card.imageId || ""
    };
  }

  function getNovel(id) {
    var found = null;
    library().novels.forEach(function (item) { if (item && item.id === id) found = item; });
    return found;
  }

  function getCharacter(id) {
    var found = null;
    library().characters.forEach(function (item) { if (item && item.id === id) found = item; });
    return found;
  }

  function removeNovel(id) {
    var lib = library();
    lib.novels = lib.novels.filter(function (item) { return item && item.id !== id; });
    saveLibrary(lib);
    try {
      var raw = JSON.parse(localStorage.getItem(LS_WORK) || "null");
      if (raw && raw.libraryId === id) localStorage.removeItem(LS_WORK);
    } catch (e) { /* ignore */ }
  }

  function upsertComic(record) {
    if (!record) return null;
    var lib = library();
    var id = record.id || uid("m");
    var existing = null;
    lib.comics.forEach(function (item) { if (item && item.id === id) existing = item; });
    var panels = (record.panels || []).map(function (panel) {
      panel = panel || {};
      return {
        shot: String(panel.shot || "").slice(0, 12),
        scene: String(panel.scene || "").slice(0, 200),
        characters: String(panel.characters || "").slice(0, 120),
        action: String(panel.action || "").slice(0, 200),
        dialogue: String(panel.dialogue || "").slice(0, 80),
        narration: String(panel.narration || "").slice(0, 80),
        imageId: String(panel.imageId || "").slice(0, 80)
      };
    });
    var card = {
      id: id,
      title: String(record.title || "未题漫画").slice(0, 40),
      style: String(record.style || "").slice(0, 12),
      chapter: Number(record.chapter) || 0,
      chapterTitle: String(record.chapterTitle || "").slice(0, 40),
      novelId: String(record.novelId || "").slice(0, 40),
      plot: String(record.plot || "").slice(0, 8000),
      pageImageId: String(record.pageImageId || "").slice(0, 80),
      thumb: record.thumb || (existing && existing.thumb) || "",
      panels: panels,
      updatedAt: Date.now(),
      createdAt: existing && existing.createdAt ? existing.createdAt : Date.now()
    };
    var next = lib.comics.filter(function (item) { return item && item.id !== id; });
    next.unshift(card);
    lib.comics = next;
    saveLibrary(lib);
    return card;
  }

  function getComic(id) {
    var found = null;
    library().comics.forEach(function (item) { if (item && item.id === id) found = item; });
    return found;
  }

  function removeComic(id) {
    var lib = library();
    var imageIdsToDrop = [];
    lib.comics.forEach(function (item) {
      if (!item || item.id !== id) return;
      if (item.pageImageId) imageIdsToDrop.push(item.pageImageId);
      (item.panels || []).forEach(function (panel) {
        if (panel && panel.imageId) imageIdsToDrop.push(panel.imageId);
      });
    });
    lib.comics = lib.comics.filter(function (item) { return item && item.id !== id; });
    saveLibrary(lib);
    imageIdsToDrop.forEach(function (imageId) { deleteImage(imageId); });
  }

  function removeCharacter(id) {
    var lib = library();
    var imageId = "";
    lib.characters.forEach(function (item) {
      if (!item || item.id !== id) return;
      if (item.imageId) imageId = item.imageId;
      (item.looks || []).forEach(function (look) {
        if (look && look.imageId) imageId = imageId || look.imageId;
        if (look && look.imageId) deleteImage(look.imageId);
      });
    });
    lib.characters = lib.characters.filter(function (item) { return item && item.id !== id; });
    saveLibrary(lib);
    try {
      var raw = JSON.parse(localStorage.getItem(LS_LOOK) || "null");
      if (raw && raw.libraryId === id) localStorage.removeItem(LS_LOOK);
    } catch (e) { /* ignore */ }
    if (imageId) deleteImage(imageId);
  }

  function novelToTxt(snapshot) {
    snapshot = snapshot || {};
    var title = novelTitle(snapshot);
    var parts = [title, "", "灵感：" + (snapshot.idea || "（由模型自主构思）"), ""];
    if (snapshot.genre) parts.push("文风：" + snapshot.genre);
    if (snapshot.pov) parts.push("视角：" + snapshot.pov);
    if (snapshot.language) parts.push("语言：" + snapshot.language);
    parts.push("", "正文", "");
    var chapters = snapshot.chapters || [];
    var planned = (snapshot.outline && snapshot.outline.chapters) || [];
    function pushChapter(number, titleText, text) {
      if (!String(text || "").trim()) return;
      parts.push("第 " + number + " 章　" + (titleText || ""));
      parts.push("");
      parts.push(String(text).trim());
      parts.push("");
    }
    if (planned.length) {
      planned.forEach(function (ch) {
        var found = null;
        chapters.forEach(function (item) {
          if (Number(item.number) === Number(ch.number) && item.text) found = item;
        });
        if (found) pushChapter(ch.number, ch.title || found.title, found.text);
      });
    } else {
      chapters.forEach(function (item) { pushChapter(item.number, item.title, item.text); });
    }
    return parts.join("\n").trim() + "\n";
  }

  function downloadText(filename, text, mime) {
    var blob = new Blob([text], { type: (mime || "text/plain") + ";charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function safeName(name) {
    var cleaned = String(name || "作品").replace(/[\\/:*?"<>|]/g, "").trim();
    return cleaned || "作品";
  }

  function paintSuffix(style, ratio) {
    var text = STYLE_TEXT[style] || STYLE_TEXT["水墨"];
    var chosen = RATIOS.indexOf(ratio) >= 0 ? ratio : "3:4";
    return text + "画面比例 " + chosen + "。";
  }

  function paintSize(ratio) {
    return SIZES[ratio] || SIZES["3:4"];
  }

  function openDb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error("打不开本机图库")); };
    });
  }

  function withStore(mode, fn) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        if (!db.objectStoreNames.contains(DB_STORE)) { resolve(undefined); return; }
        var tx = db.transaction(DB_STORE, mode);
        var result;
        try { result = fn(tx.objectStore(DB_STORE)); } catch (e) { reject(e); return; }
        if (!result) { resolve(undefined); return; }
        result.onsuccess = function () { resolve(result.result); };
        result.onerror = function () { reject(result.error || new Error("图库读写失败")); };
      });
    });
  }

  function getImage(id) {
    if (!id) return Promise.resolve(null);
    return withStore("readonly", function (store) { return store.get(id); }).catch(function () { return null; });
  }

  function putImage(id, blob) {
    return withStore("readwrite", function (store) { return store.put(blob, id); });
  }

  function deleteImage(id) {
    if (!id) return Promise.resolve();
    return withStore("readwrite", function (store) { return store.delete(id); }).catch(function () {});
  }

  function clearImages() {
    return withStore("readwrite", function (store) { return store.clear(); }).catch(function () {});
  }

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || "")); };
      reader.onerror = function () { reject(reader.error || new Error("图片读不出来")); };
      reader.readAsDataURL(blob);
    });
  }

  function dataUrlToBlob(dataUrl) {
    var parts = String(dataUrl || "").split(",");
    var mime = ((parts[0] || "").match(/data:([^;]+)/) || [])[1] || "image/png";
    var binary = atob(parts[1] || "");
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  function imageIds(lib) {
    var ids = [];
    (lib.characters || []).forEach(function (card) {
      if (!card) return;
      if (card.imageId) ids.push(card.imageId);
      var gallery = (card.look && card.look.gallery) || [];
      gallery.forEach(function (item) { if (item && item.id) ids.push(item.id); });
    });
    (lib.comics || []).forEach(function (card) {
      if (!card) return;
      if (card.pageImageId) ids.push(card.pageImageId);
      (card.panels || []).forEach(function (panel) { if (panel && panel.imageId) ids.push(panel.imageId); });
    });
    return ids.filter(function (id, index) { return id && ids.indexOf(id) === index; });
  }

  function buildBackup() {
    var lib = library();
    var ids = imageIds(lib);
    return Promise.all(ids.map(function (id) {
      return getImage(id).then(function (blob) {
        if (!blob) return null;
        return blobToDataUrl(blob).then(function (dataUrl) { return { id: id, dataUrl: dataUrl }; });
      });
    })).then(function (images) {
      return {
        kind: "novel-agent-backup",
        version: 1,
        appVersion: VERSION,
        exportedAt: new Date().toISOString(),
        settings: settings(),
        novels: lib.novels,
        characters: lib.characters,
        comics: lib.comics,
        elements: JSON.parse(localStorage.getItem(LS_ELEMENTS) || "null"),
        images: images.filter(Boolean)
      };
    });
  }

  function importBackup(data) {
    if (!data || data.kind !== "novel-agent-backup" || !Array.isArray(data.novels) || !Array.isArray(data.characters)) {
      throw new Error("这不是本站导出的作品文件。");
    }
    var lib = library();
    data.novels.forEach(function (card) {
      if (!card || !card.snapshot) return;
      if (!card.id) card.id = card.snapshot.libraryId || uid("n");
      card.snapshot.libraryId = card.id;
      lib.novels = lib.novels.filter(function (item) { return item && item.id !== card.id; });
      lib.novels.unshift(card);
    });
    data.characters.forEach(function (card) {
      if (!card || !card.look) return;
      if (!card.id) card.id = card.look.libraryId || uid("c");
      card.look.libraryId = card.id;
      lib.characters = lib.characters.filter(function (item) { return item && item.id !== card.id; });
      lib.characters.unshift(card);
    });
    (data.comics || []).forEach(function (card) {
      if (!card || !card.id) card = card || {};
      if (!card.id) card.id = uid("m");
      lib.comics = (lib.comics || []).filter(function (item) { return item && item.id !== card.id; });
      lib.comics.unshift(card);
    });
    saveLibrary(lib);
    if (data.settings) saveSettings(data.settings);
    if (data.elements && typeof data.elements === "object") {
      localStorage.setItem(LS_ELEMENTS, JSON.stringify(data.elements));
    }
    var writes = (data.images || []).map(function (item) {
      if (!item || !item.id || !item.dataUrl) return Promise.resolve();
      try { return putImage(item.id, dataUrlToBlob(item.dataUrl)); }
      catch (e) { return Promise.resolve(); }
    });
    return Promise.all(writes).then(function () {
      return { novels: data.novels.length, characters: data.characters.length, comics: (data.comics || []).length };
    });
  }

  function clearCreativeData() {
    [LS_LIBRARY, LS_WORK, LS_LOOK, LS_ELEMENTS, LS_SETTINGS].forEach(function (key) {
      try { localStorage.removeItem(key); } catch (e) { /* ignore */ }
    });
    applyEditor();
    return clearImages();
  }

  function formatTime(ts) {
    if (!ts) return "";
    var date = new Date(ts);
    if (isNaN(date.getTime())) return "";
    function pad(n) { return n < 10 ? "0" + n : String(n); }
    return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate()) + " " + pad(date.getHours()) + ":" + pad(date.getMinutes());
  }

  global.AgentLibrary = {
    VERSION: VERSION,
    GENRES: GENRES,
    POVS: POVS,
    LANGS: LANGS,
    STYLES: STYLES,
    RATIOS: RATIOS,
    FONT_SIZES: FONT_SIZES,
    LINE_HEIGHTS: LINE_HEIGHTS,
    settings: settings,
    saveSettings: saveSettings,
    autosave: autosave,
    applyEditor: applyEditor,
    library: library,
    novelWorthSaving: novelWorthSaving,
    novelTitle: novelTitle,
    upsertNovel: upsertNovel,
    upsertCharacter: upsertCharacter,
    updateCharacter: updateCharacter,
    patchNovel: patchNovel,
    leadLook: leadLook,
    getNovel: getNovel,
    getCharacter: getCharacter,
    upsertComic: upsertComic,
    getComic: getComic,
    removeComic: removeComic,
    removeNovel: removeNovel,
    removeCharacter: removeCharacter,
    novelToTxt: novelToTxt,
    downloadText: downloadText,
    safeName: safeName,
    paintSuffix: paintSuffix,
    paintSize: paintSize,
    getImage: getImage,
    putImage: putImage,
    buildBackup: buildBackup,
    importBackup: importBackup,
    clearCreativeData: clearCreativeData,
    formatTime: formatTime
  };

  applyEditor();
})(window);
