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
    { key: "character", href: "character/index.html", label: "定制角色", d: "M12 12a3.2 3.2 0 1 0 0-6.4A3.2 3.2 0 0 0 12 12zM5.5 19.2a6.5 6.5 0 0 1 13 0" },
    { key: "toc", href: "novel/index.html#toc", label: "章节目录", d: "M8 6h11M8 12h11M8 18h11M5 6h.01M5 12h.01M5 18h.01" },
    { key: "works", label: "我的作品", soon: true, d: "M5 7h14v12H5zM8 7V5h8v2" },
    { key: "settings", label: "设置", soon: true, d: ["M4 8h16", "M4 16h16", "M9 6v4", "M15 14v4"] }
  ];

  function currentKey() {
    var path = location.pathname || "";
    var hash = location.hash || "";
    if (path.indexOf("/novel/") >= 0 && hash === "#toc") return "toc";
    if (path.indexOf("/novel/") >= 0) return "novel";
    if (path.indexOf("/character/") >= 0) return "character";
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
  items.forEach(function (item) {
    var el = document.createElement(item.soon ? "button" : "a");
    el.className = "side-link";
    el.innerHTML = icon(item.d) + "<span>" + item.label + "</span>";
    if (item.soon) {
      el.type = "button";
      el.addEventListener("click", function () {
        setOpen(false);
        showSoon();
      });
    } else {
      el.href = item.href;
      if (item.key === currentKey()) el.classList.add("is-current");
      el.setAttribute("aria-current", item.key === currentKey() ? "page" : "false");
    }
    nav.appendChild(el);
  });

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
  window.addEventListener("hashchange", function () {
    var key = currentKey();
    nav.querySelectorAll(".side-link").forEach(function (el, index) {
      var item = items[index];
      var on = item && item.key === key;
      el.classList.toggle("is-current", !!on);
      if (!item.soon) el.setAttribute("aria-current", on ? "page" : "false");
    });
  });
})();
