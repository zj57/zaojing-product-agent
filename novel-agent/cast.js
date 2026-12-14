/* Novel switcher and the cast for the character page. */
(function (global) {
  "use strict";

  var ACTIVE_KEY = "novel_agent_active_novel";
  var api = null;
  var activeNovel = "unassigned";

  function lib() { return global.AgentLibrary; }

  function rail() { return document.getElementById("novelRail"); }

  function novelKey(card) { return (card && card.novelId) || ""; }

  function people() {
    return lib().library().characters.filter(function (card) {
      var key = activeNovel === "unassigned" ? "" : activeNovel;
      return novelKey(card) === key;
    });
  }

  function countFor(id) {
    var key = id === "unassigned" ? "" : id;
    return lib().library().characters.filter(function (card) { return novelKey(card) === key; }).length;
  }

  function remember(id) {
    activeNovel = id || "unassigned";
    global.__activeNovel = activeNovel === "unassigned" ? "" : activeNovel;
    try { localStorage.setItem(ACTIVE_KEY, activeNovel); } catch (e) { /* ignore */ }
    var url = new URL(location.href);
    url.searchParams.set("novel", activeNovel);
    url.hash = "novels";
    history.replaceState(null, "", url.pathname + url.search + url.hash);
  }

  function worldPeople(novel) {
    var world = novel && novel.snapshot && novel.snapshot.world;
    return (world && world.characters) || [];
  }

  function ensureWorld(novelId) {
    if (!novelId || novelId === "unassigned") return;
    var novel = lib().getNovel(novelId);
    if (!novel) return;
    var dismissed = (novel.snapshot && novel.snapshot.dismissedCast) || [];
    var existing = {};
    people().forEach(function (card) { existing[card.name] = true; });
    worldPeople(novel).forEach(function (person, index) {
      var name = String((person && person.name) || "").trim().slice(0, 24);
      if (!name || existing[name] || dismissed.indexOf(name) >= 0) return;
      existing[name] = true;
      var described = [person.role, person.personality, person.motivation].filter(Boolean).join("。");
      var role = /主角/.test(person.role || "") ? "lead" : "support";
      if (index === 0 && !/配角|反派/.test(person.role || "")) role = "lead";
      if (role === "lead" && people().some(function (card) { return card.role === "lead"; })) {
        if (!/主角/.test(person.role || "")) role = "support";
      }
      createPerson(name, role, described || name);
    });
  }

  function createPerson(name, role, description) {
    var id = "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    var lookId = "l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    lib().upsertCharacter({
      id: id,
      name: name,
      novelId: activeNovel === "unassigned" ? "" : activeNovel,
      role: role,
      lookId: lookId,
      lookName: "默认",
      imageId: "",
      thumb: "",
      look: {
        description: description || name,
        baseId: "fire",
        partPick: {},
        partText: {},
        tint: {},
        weapons: [],
        currentId: "",
        libraryId: id,
        lookId: lookId,
        gallery: [],
        elementText: { hair: "", eyes: "", clothing: "", armor: "", weapon: "", aura: "", background: "", effects: "", extra: description || name }
      }
    });
    return id;
  }

  function button(label, className, onClick) {
    var node = document.createElement("button");
    node.type = "button";
    node.className = className || "btn-ghost";
    node.textContent = label;
    node.addEventListener("click", function (event) {
      event.stopPropagation();
      onClick(event);
    });
    return node;
  }

  function openLook(card, lookId) {
    if (!card) return;
    if (api.lookState.libraryId) api.commitCharacterLibrary(true);
    var entry = null;
    (card.looks || []).forEach(function (look) {
      if (look && look.id === (lookId || card.defaultLookId)) entry = look;
    });
    entry = entry || (card.looks || [])[0];
    if (!entry) return;
    var data = JSON.parse(JSON.stringify(entry.look || {}));
    data.libraryId = card.id;
    data.lookId = entry.id;
    data.keepFace = !!data.keepFace;
    try { localStorage.setItem("novel_agent_look", JSON.stringify(data)); } catch (e) { /* ignore */ }
    api.lookState.libraryId = card.id;
    api.lookState.lookId = entry.id;
    api.lookState.lookName = entry.name || "默认";
    api.lookState.novelId = card.novelId || "";
    api.lookState.castRole = card.role;
    api.lookState.keepFace = !!data.keepFace;
    api.lookState.faceRef = "";
    api.loadLook();
    api.renderChrome();
    if (entry.imageId && global.Seedream) {
      lib().getImage(entry.imageId).then(function (blob) {
        if (!blob) { api.renderParametric(); return; }
        return global.Seedream.blobToDataUrl(blob).then(function (url) { api.showPainting(url); });
      }).catch(function () { api.renderParametric(); });
    } else api.renderParametric();
    render();
  }

  function renderRail() {
    var list = rail();
    if (!list) return;
    var top = list.scrollTop;
    list.innerHTML = "";
    function addCard(id, title, meta) {
      var card = document.createElement("button");
      card.type = "button";
      card.className = "novel-card" + (id === activeNovel ? " is-current" : "");
      card.dataset.id = id;
      var strong = document.createElement("strong");
      strong.textContent = title;
      var span = document.createElement("span");
      span.textContent = meta;
      card.appendChild(strong);
      card.appendChild(span);
      card.addEventListener("click", function () { selectNovel(id); });
      list.appendChild(card);
    }
    addCard("unassigned", "未归属角色", countFor("unassigned") + " 人");
    (lib().library().novels || []).forEach(function (novel) {
      var genre = novel.genre || (novel.snapshot && novel.snapshot.genre) || "未标题材";
      addCard(novel.id, novel.title || "未题", genre + " · " + countFor(novel.id) + " 人");
    });
    var create = document.createElement("button");
    create.type = "button";
    create.className = "novel-card novel-card-new";
    create.textContent = "新建小说";
    create.addEventListener("click", newNovel);
    list.appendChild(create);
    list.scrollTop = top;
    var current = list.querySelector(".novel-card.is-current");
    if (current) {
      var pos = current.offsetTop;
      if (pos < list.scrollTop || pos > list.scrollTop + list.clientHeight - current.offsetHeight) list.scrollTop = pos;
    }
  }

  function selectNovel(id) {
    if (api.lookState.libraryId) api.commitCharacterLibrary(true);
    remember(id);
    ensureWorld(id);
    render();
  }

  function newNovel() {
    var title = window.prompt("新小说的标题", "");
    if (!title || !title.trim()) return;
    title = title.trim().slice(0, 24);
    var card = lib().upsertNovel({
      idea: title,
      libraryId: "",
      genre: "未标题材",
      targetChapters: 3,
      world: { title: title, world_name: title, characters: [] },
      outline: { title: title, chapters: [] },
      memory: { idea: title, title: title, written: 0, summaries: [] },
      chapters: []
    });
    if (!card) return;
    selectNovel(card.id);
  }

  function moveOptions(current) {
    var select = document.createElement("select");
    select.setAttribute("aria-label", "移到某小说");
    function add(value, label) {
      var option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      select.appendChild(option);
    }
    add("", "移到…");
    add("unassigned", "未归属角色");
    (lib().library().novels || []).forEach(function (novel) {
      add(novel.id, novel.title || "未题");
    });
    select.value = "";
    select.addEventListener("click", function (event) { event.stopPropagation(); });
    select.addEventListener("change", function () {
      if (!select.value) return;
      var novelId = select.value === "unassigned" ? "" : select.value;
      lib().updateCharacter(current, { novelId: novelId });
      render();
    });
    return select;
  }

  function dismissIfNeeded(card) {
    if (!card.novelId) return;
    var novel = lib().getNovel(card.novelId);
    var names = worldPeople(novel).map(function (person) { return person && person.name; });
    if (names.indexOf(card.name) < 0) return;
    lib().patchNovel(card.novelId, function (item) {
      item.snapshot = item.snapshot || {};
      item.snapshot.dismissedCast = item.snapshot.dismissedCast || [];
      if (item.snapshot.dismissedCast.indexOf(card.name) < 0) item.snapshot.dismissedCast.push(card.name);
    });
  }

  function renderPerson(card) {
    var article = document.createElement("article");
    article.className = "cast-card" + (api.lookState.libraryId === card.id ? " is-current" : "");
    article.addEventListener("click", function () { openLook(lib().getCharacter(card.id) || card); });
    var head = document.createElement("div");
    head.className = "cast-card-head";
    var title = document.createElement("strong");
    title.textContent = card.name || "未命名";
    head.appendChild(title);
    head.appendChild(button("重命名", "btn-ghost", function () {
      var name = window.prompt("人物名字", card.name || "");
      if (!name || !name.trim()) return;
      lib().updateCharacter(card.id, { name: name.trim() });
      render();
    }));
    head.appendChild(button(card.role === "lead" ? "设为配角" : "设为主角", "btn-ghost", function () {
      lib().updateCharacter(card.id, { role: card.role === "lead" ? "support" : "lead" });
      render();
    }));
    head.appendChild(moveOptions(card.id));
    head.appendChild(button("删除", "btn-stop", function () {
      if (!window.confirm("确定删除「" + (card.name || "角色") + "」吗？")) return;
      dismissIfNeeded(card);
      lib().removeCharacter(card.id);
      if (api.lookState.libraryId === card.id) {
        api.lookState.libraryId = "";
        api.lookState.lookId = "";
      }
      render();
    }));
    article.appendChild(head);

    var strip = document.createElement("div");
    strip.className = "look-strip";
    (card.looks || []).forEach(function (look) {
      var thumb = document.createElement("button");
      thumb.type = "button";
      thumb.className = "look-thumb" + (look.id === card.defaultLookId ? " is-default" : "") + (api.lookState.lookId === look.id ? " is-current" : "");
      thumb.title = look.name || "形象";
      thumb.addEventListener("click", function (event) {
        event.stopPropagation();
        openLook(lib().getCharacter(card.id) || card, look.id);
      });
      if (look.thumb) {
        var img = document.createElement("img");
        img.alt = look.name || "形象";
        img.src = look.thumb;
        thumb.appendChild(img);
      } else {
        thumb.textContent = (look.name || "形象").slice(0, 2);
      }
      var caption = document.createElement("small");
      caption.textContent = look.name || "形象";
      thumb.appendChild(caption);
      strip.appendChild(thumb);
    });
    strip.appendChild(button("新增形象", "btn-secondary", function () { addLook(card); }));
    article.appendChild(strip);

    var tools = document.createElement("div");
    tools.className = "cast-look-tools";
    var currentLook = null;
    (card.looks || []).forEach(function (look) { if (look.id === api.lookState.lookId && card.id === api.lookState.libraryId) currentLook = look; });
    if (!currentLook) currentLook = (card.looks || []).filter(function (look) { return look.id === card.defaultLookId; })[0];
    if (currentLook) {
      tools.appendChild(button("重命名形象", "btn-ghost", function () {
        var name = window.prompt("形象名称", currentLook.name || "");
        if (!name || !name.trim()) return;
        lib().updateCharacter(card.id, { lookId: currentLook.id, lookName: name.trim() });
        if (api.lookState.lookId === currentLook.id) api.lookState.lookName = name.trim();
        render();
      }));
      if (currentLook.id !== card.defaultLookId) {
        tools.appendChild(button("设为默认", "btn-ghost", function () {
          lib().updateCharacter(card.id, { defaultLookId: currentLook.id });
          render();
        }));
      }
      if ((card.looks || []).length > 1) {
        tools.appendChild(button("删除形象", "btn-stop", function () {
          if (!window.confirm("确定删除形象「" + (currentLook.name || "") + "」吗？")) return;
          lib().updateCharacter(card.id, { removeLookId: currentLook.id });
          if (api.lookState.lookId === currentLook.id) api.lookState.lookId = "";
          render();
        }));
      }
    }
    article.appendChild(tools);
    var pending = !(card.imageId || (card.looks || []).some(function (look) { return look.imageId || look.thumb; }));
    if (pending) {
      article.appendChild(button("生成立绘", "btn-primary", function () {
        openLook(lib().getCharacter(card.id) || card);
        api.generateCharacter();
      }));
    }
    return article;
  }

  function addLook(card) {
    var note = window.prompt("这套新形象要改成什么样？例如：少年、战斗、日常便服", "");
    if (note == null) return;
    note = note.trim();
    var name = window.prompt("形象名称", (note || "新形象").slice(0, 8));
    if (!name || !name.trim()) return;
    if (api.lookState.libraryId) api.commitCharacterLibrary(true);
    var fresh = lib().getCharacter(card.id) || card;
    var source = null;
    (fresh.looks || []).forEach(function (look) {
      if (look.id === (api.lookState.lookId || fresh.defaultLookId)) source = look;
    });
    source = source || (fresh.looks || [])[0] || {};
    var lookId = "l" + Date.now().toString(36);
    var data = JSON.parse(JSON.stringify(source.look || {}));
    data.elementText = data.elementText || {};
    if (note) data.elementText.extra = ((data.elementText.extra || "") + "。" + note).replace(/^。/, "");
    if (note) data.description = ((data.description || fresh.name || "") + "。" + note).replace(/^。/, "");
    data.keepFace = true;
    data.lookId = lookId;
    data.libraryId = fresh.id;
    data.currentId = "";
    lib().upsertCharacter({
      id: fresh.id,
      name: fresh.name,
      novelId: fresh.novelId,
      role: fresh.role,
      lookId: lookId,
      lookName: name.trim(),
      imageId: "",
      thumb: "",
      look: data
    });
    var faceId = source.imageId || (source.look && source.look.currentId) || "";
    openLook(lib().getCharacter(fresh.id), lookId);
    api.lookState.keepFace = true;
    if (faceId && global.Seedream) {
      lib().getImage(faceId).then(function (blob) {
        if (!blob) return;
        return global.Seedream.blobToDataUrl(blob).then(function (url) {
          api.lookState.faceRef = url;
          api.lookState.keepFace = true;
          if (note && api.getSeedreamKey()) api.generateCharacter();
        });
      }).catch(function () { /* the new look is still saved */ });
    }
  }

  function renderGroup(id, role, emptyText) {
    var root = document.getElementById(id);
    if (!root) return;
    root.innerHTML = "";
    var list = people().filter(function (card) { return card.role === role; });
    if (!list.length) {
      var empty = document.createElement("p");
      empty.className = "cast-empty";
      empty.textContent = emptyText;
      root.appendChild(empty);
      return;
    }
    list.forEach(function (card) { root.appendChild(renderPerson(card)); });
  }

  function render() {
    renderRail();
    renderGroup("castLead", "lead", "还没有主角。");
    renderGroup("castSupport", "support", "还没有配角。");
  }

  function resolveNovel() {
    var params = new URLSearchParams(location.search);
    var roleId = params.get("role") || "";
    if (roleId) {
      var fromRole = lib().getCharacter(roleId);
      if (fromRole) return fromRole.novelId || "unassigned";
    }
    var query = params.get("novel");
    if (query === "unassigned") return "unassigned";
    if (query && lib().getNovel(query)) return query;
    var saved = "";
    try { saved = localStorage.getItem(ACTIVE_KEY) || ""; } catch (e) { /* ignore */ }
    if (saved === "unassigned") return "unassigned";
    if (saved && lib().getNovel(saved)) return saved;
    if (api.lookState.libraryId) {
      var current = lib().getCharacter(api.lookState.libraryId);
      if (current) return current.novelId || "unassigned";
    }
    return "unassigned";
  }

  function boot(next) {
    api = next;
    if (!rail() || !lib()) return;
    var url = new URL(location.href);
    if (url.searchParams.has("role")) {
      url.searchParams.delete("role");
      history.replaceState(null, "", url.pathname + (url.search ? url.search : "") + url.hash);
    }
    activeNovel = resolveNovel();
    remember(activeNovel);
    ensureWorld(activeNovel);
    if (api.lookState.libraryId) {
      var current = lib().getCharacter(api.lookState.libraryId);
      if (current && (current.novelId || "unassigned") === (activeNovel === "unassigned" ? "unassigned" : activeNovel)) {
        api.lookState.lookName = api.lookState.lookName || "默认";
      }
    }
    var up = document.getElementById("novelUp");
    var down = document.getElementById("novelDown");
    if (up) up.addEventListener("click", function () { rail().scrollBy({ top: -120, behavior: "smooth" }); });
    if (down) down.addEventListener("click", function () { rail().scrollBy({ top: 120, behavior: "smooth" }); });
    var lead = document.getElementById("btnAddLead");
    var support = document.getElementById("btnAddSupport");
    if (lead) lead.addEventListener("click", function () { askPerson("lead"); });
    if (support) support.addEventListener("click", function () { askPerson("support"); });
    global.refreshCast = render;
    render();
  }

  function askPerson(role) {
    var name = window.prompt(role === "lead" ? "主角的名字" : "配角的名字", "");
    if (!name || !name.trim()) return;
    var id = createPerson(name.trim(), role, name.trim());
    var card = lib().getCharacter(id);
    if (card) openLook(card);
    else render();
  }

  global.CastBoard = { boot: boot };
})(window);
