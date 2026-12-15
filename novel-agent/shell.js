/* Shared sidebar and top bar. Paths are relative to novel-agent/. */
(function () {
  "use strict";

  function icon(path) {
    var paths = Array.isArray(path) ? path : [path];
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + paths.map(function (d) {
      return '<path d="' + d + '" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/>';
    }).join("") + "</svg>";
  }

  var items = [
    { key: "novel", href: "novel/index.html", label: "定制小说", d: "M6 4h9l3 3v13H6zM9 4v4h6M9 12h6M9 16h4" },
    { key: "character", href: "character/index.html", label: "定制角色", d: "M12 12a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 12 12zM5.5 19.2a6.5 6.5 0 0 1 13 0",
      children: [{ key: "novels", href: "character/index.html#novels", label: "切换小说" }] },
    { key: "comic", href: "comic/index.html", label: "剧情漫画", d: ["M4 4h7v7H4z", "M13 4h7v7h-7z", "M4 13h7v7H4z", "M13 13h7v7h-7z"] },
    { key: "works", href: "works/index.html", label: "我的作品", d: "M5 7h14v12H5zM8 7V5h8v2" },
    { key: "settings", href: "settings/index.html", label: "设置", d: ["M4 8h16", "M4 16h16", "M9 6v4", "M15 14v4"] }
  ];

  function currentKey() {
    var path = location.pathname || "";
    if (path.indexOf("/works/") >= 0) return "works";
    if (path.indexOf("/settings/") >= 0) return "settings";
    if (path.indexOf("/character/") >= 0) return "character";
    if (path.indexOf("/comic/") >= 0) return "comic";
    if (path.indexOf("/novel/") >= 0) return "novel";
    return "home";
  }

  var note = document.createElement("p");
  note.id = "soonNote";
  note.className = "soon-note";
  note.hidden = true;
  note.setAttribute("role", "status");

  function showSoon() {
    note.hidden = false;
    note.textContent = "即将上线";
    clearTimeout(showSoon.timer);
    showSoon.timer = setTimeout(function () { note.hidden = true; }, 1800);
  }

  var aside = document.createElement("aside");
  aside.className = "side-nav";
  aside.innerHTML = '<a class="side-brand" href="index.html">' +
    icon("M5 8.5 12 4l7 4.5V20H5zM9 20v-6h6v6") +
    '<span>自主小说写作 Agent</span></a><nav class="side-links" aria-label="站点导航"></nav>';
  var nav = aside.querySelector(".side-links");
  function markNav() {
    var key = currentKey();
    nav.querySelectorAll(".side-link").forEach(function (el) {
      var on = el.getAttribute("data-key") === key;
      el.classList.toggle("is-current", on);
      el.setAttribute("aria-current", on ? "page" : "false");
    });
    nav.querySelectorAll(".side-group").forEach(function (group) {
      var link = group.querySelector(".side-link");
      if (link && link.getAttribute("data-key") === key) group.classList.add("is-open");
    });
    nav.querySelectorAll(".side-sublink").forEach(function (sub) {
      var href = sub.getAttribute("href") || "";
      var hash = href.slice(href.indexOf("#"));
      var parent = sub.closest(".side-group");
      var parentKey = parent && parent.querySelector(".side-link").getAttribute("data-key");
      sub.classList.toggle("is-current", parentKey === key && hash === location.hash);
    });
    nav.querySelectorAll(".side-more").forEach(function (more) {
      var group = more.closest(".side-group");
      more.textContent = group && group.classList.contains("is-open") ? "▾" : "▸";
    });
  }

  items.forEach(function (item) {
    var el = document.createElement("a");
    el.className = "side-link";
    el.setAttribute("data-key", item.key);
    el.href = item.href;
    el.innerHTML = icon(item.d) + "<span>" + item.label + "</span>";
    el.addEventListener("click", function () { setOpen(false); });
    if (!item.children) {
      nav.appendChild(el);
      return;
    }
    var group = document.createElement("div");
    group.className = "side-group" + (currentKey() === item.key ? " is-open" : "");
    var row = document.createElement("div");
    row.className = "side-row";
    row.appendChild(el);
    var more = document.createElement("button");
    more.type = "button";
    more.className = "side-more";
    more.setAttribute("aria-label", "展开子菜单");
    more.textContent = "▸";
    more.addEventListener("click", function () {
      group.classList.toggle("is-open");
      more.textContent = group.classList.contains("is-open") ? "▾" : "▸";
    });
    if (group.classList.contains("is-open")) more.textContent = "▾";
    row.appendChild(more);
    group.appendChild(row);
    var sub = document.createElement("div");
    sub.className = "side-sub";
    item.children.forEach(function (child) {
      var link = document.createElement("a");
      link.className = "side-sublink";
      link.href = child.href;
      link.innerHTML = icon("M4 5h5l3 2 3-2h5v14h-5l-3 2-3-2H4zM12 7v14") + "<span>" + child.label + "</span>";
      link.addEventListener("click", function () { setOpen(false); });
      sub.appendChild(link);
    });
    group.appendChild(sub);
    nav.appendChild(group);
  });
  markNav();

  var backdrop = document.createElement("button");
  backdrop.type = "button";
  backdrop.className = "nav-backdrop";
  backdrop.hidden = true;
  backdrop.setAttribute("aria-label", "关闭菜单");

  var main = document.querySelector(".app-main");
  if (!main) {
    main = document.createElement("div");
    main.className = "app-main";
    while (document.body.firstChild) main.appendChild(document.body.firstChild);
  }
  var top = document.createElement("header");
  top.className = "app-top";
  top.innerHTML = '<button type="button" class="nav-toggle" aria-expanded="false" aria-label="打开菜单">' +
    icon("M4 7h16M4 12h16M4 17h16") + '</button><div class="app-top-spacer"></div>' +
    '<button type="button" class="icon-btn" aria-label="通知">' + icon("M6 16V10a6 6 0 1 1 12 0v6l1.5 2h-15zM10 19a2 2 0 0 0 4 0") + '</button>' +
    '<button type="button" class="avatar-btn" aria-label="访客">访客</button>';
  main.insertBefore(top, main.firstChild);
  main.appendChild(note);
  document.body.insertBefore(aside, main);
  document.body.insertBefore(backdrop, main);
  document.body.classList.add("has-shell");

  var compactKey = "novel.sidebar.iconsOnly";
  var compactSwitch = document.getElementById("compactNav");
  var navLinks = aside.querySelectorAll("a");
  navLinks.forEach(function (link) {
    link.setAttribute("aria-label", link.textContent.trim());
  });
  function applyCompact(enabled) {
    var compact = enabled && currentKey() !== "home";
    document.body.classList.toggle("icons-only", compact);
    if (compactSwitch) compactSwitch.checked = enabled;
    navLinks.forEach(function (link) {
      if (compact) link.title = link.getAttribute("aria-label");
      else link.removeAttribute("title");
    });
  }
  function syncCompact() {
    var enabled = true;
    try { enabled = localStorage.getItem(compactKey) !== "off"; } catch (e) {}
    applyCompact(enabled);
  }
  syncCompact();
  if (compactSwitch) compactSwitch.addEventListener("change", function () {
    applyCompact(compactSwitch.checked);
    try { localStorage.setItem(compactKey, compactSwitch.checked ? "on" : "off"); }
    catch (e) { document.getElementById("navHint").textContent = "浏览器无法保存偏好，此次更改仅在当前页面生效。"; }
  });
  window.addEventListener("storage", function (event) {
    if (event.key === compactKey || event.key === null) syncCompact();
  });
  window.addEventListener("pageshow", syncCompact);

  var toggle = top.querySelector(".nav-toggle");
  function setOpen(open) {
    aside.classList.toggle("is-open", open);
    backdrop.hidden = !open;
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.setAttribute("aria-label", open ? "关闭菜单" : "打开菜单");
  }
  toggle.addEventListener("click", function () { setOpen(!aside.classList.contains("is-open")); });
  backdrop.addEventListener("click", function () { setOpen(false); });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") setOpen(false);
  });
  top.querySelector(".icon-btn").addEventListener("click", function () {
    setOpen(false);
    showSoon();
  });
  top.querySelector(".avatar-btn").addEventListener("click", function () {
    setOpen(false);
    showSoon();
  });
  window.addEventListener("hashchange", markNav);
})();
