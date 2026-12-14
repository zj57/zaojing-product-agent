(function () {
  "use strict";

  var lib = window.AgentLibrary;
  if (!lib || !document.getElementById("novelList")) return;

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function say(text) {
    var node = document.getElementById("worksStatus");
    if (node) node.textContent = text || "";
  }

  function emptyBlock(message, href, label) {
    var box = el("div", "work-empty");
    box.appendChild(el("p", "", message));
    var link = el("a", "btn-primary", label);
    link.href = href;
    box.appendChild(link);
    return box;
  }

  function actionButton(label, className, onClick) {
    var button = el("button", className, label);
    button.type = "button";
    button.addEventListener("click", onClick);
    return button;
  }

  function confirmTwice(first, second) {
    return window.confirm(first) && window.confirm(second);
  }

  function downloadPng(filename, source) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        try {
          var canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth || img.width || 1;
          canvas.height = img.naturalHeight || img.height || 1;
          canvas.getContext("2d").drawImage(img, 0, 0);
          canvas.toBlob(function (blob) {
            if (!blob) { reject(new Error("无法导出立绘")); return; }
            var url = URL.createObjectURL(blob);
            var a = document.createElement("a");
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
            resolve();
          }, "image/png");
        } catch (error) { reject(error); }
      };
      img.onerror = function () { reject(new Error("立绘没有载入")); };
      img.src = source;
    });
  }

  function renderNovels(items) {
    var root = document.getElementById("novelList");
    root.innerHTML = "";
    if (!items.length) {
      root.appendChild(emptyBlock("还没有保存的小说。", "novel/index.html", "去写小说"));
      return;
    }
    items.forEach(function (card) {
      var article = el("article", "work-card");
      var body = el("div", "work-body");
      body.appendChild(el("h3", "", card.title || "未题"));
      var meta = [
        card.genre || "未标题材",
        (card.chapterCount || 0) + " 章",
        (card.wordCount || 0) + " 字",
        lib.formatTime(card.updatedAt)
      ].filter(Boolean).join(" · ");
      body.appendChild(el("p", "work-meta", meta));
      var actions = el("div", "work-actions");
      var open = el("a", "btn-secondary", "继续编辑");
      open.href = "novel/index.html?work=" + encodeURIComponent(card.id);
      actions.appendChild(open);
      actions.appendChild(actionButton("导出 TXT", "btn-export", function () {
        var text = lib.novelToTxt(card.snapshot || {});
        lib.downloadText(lib.safeName(card.title) + ".txt", text, "text/plain");
      }));
      actions.appendChild(actionButton("删除", "btn-stop", function () {
        if (!confirmTwice("确定删除《" + (card.title || "未题") + "》吗？", "再次确认：删除后不能恢复。")) return;
        lib.removeNovel(card.id);
        say("已删除《" + (card.title || "未题") + "》。");
        render();
      }));
      body.appendChild(actions);
      article.appendChild(body);
      root.appendChild(article);
    });
  }

  function portraitSource(card) {
    if (card.imageId) {
      return lib.getImage(card.imageId).then(function (blob) {
        if (blob) return URL.createObjectURL(blob);
        return fallbackSource(card);
      });
    }
    return Promise.resolve(fallbackSource(card));
  }

  function fallbackSource(card) {
    var baseId = card.look && card.look.baseId;
    if (baseId && /^[a-z0-9_-]+$/i.test(baseId)) return "portraits/" + baseId + ".webp";
    return card.thumb || "";
  }

  function renderRoles(items) {
    var root = document.getElementById("roleList");
    root.innerHTML = "";
    if (!items.length) {
      root.appendChild(emptyBlock("还没有保存的角色。", "character/index.html", "去定制角色"));
      return;
    }
    items.forEach(function (card) {
      var article = el("article", "work-card role-card");
      var img = el("img", "work-thumb");
      img.alt = card.name || "角色";
      if (card.thumb) img.src = card.thumb;
      article.appendChild(img);
      var body = el("div", "work-body");
      body.appendChild(el("h3", "", card.name || "未命名角色"));
      var novelName = "未归属";
      if (card.novelId && lib.getNovel(card.novelId)) novelName = lib.getNovel(card.novelId).title || "未题";
      body.appendChild(el("p", "work-meta", [
        card.role === "lead" ? "主角" : "配角",
        novelName,
        lib.formatTime(card.updatedAt)
      ].filter(Boolean).join(" · ")));
      var actions = el("div", "work-actions");
      var open = el("a", "btn-secondary", "继续编辑");
      open.href = "character/index.html?role=" + encodeURIComponent(card.id);
      actions.appendChild(open);
      actions.appendChild(actionButton("下载立绘 PNG", "btn-export", function () {
        portraitSource(card).then(function (source) {
          if (!source) throw new Error("还没有可下载的立绘");
          return downloadPng(lib.safeName(card.name) + ".png", source).then(function () {
            if (String(source).indexOf("blob:") === 0) URL.revokeObjectURL(source);
          });
        }).then(function () {
          say("已下载「" + (card.name || "角色") + "」的立绘。");
        }).catch(function (error) {
          say((error && error.message) || "立绘没有下载下来。");
        });
      }));
      actions.appendChild(actionButton("删除", "btn-stop", function () {
        if (!confirmTwice("确定删除角色「" + (card.name || "未命名") + "」吗？", "再次确认：删除后不能恢复。")) return;
        lib.removeCharacter(card.id);
        say("已删除「" + (card.name || "角色") + "」。");
        render();
      }));
      body.appendChild(actions);
      article.appendChild(body);
      root.appendChild(article);
    });
  }

  function renderComics(items) {
    var root = document.getElementById("comicList");
    if (!root) return;
    root.innerHTML = "";
    if (!items.length) {
      root.appendChild(emptyBlock("还没有保存的漫画。", "comic/index.html", "去画漫画"));
      return;
    }
    items.forEach(function (card) {
      var article = el("article", "work-card role-card");
      var img = el("img", "work-thumb");
      img.alt = card.title || "漫画";
      if (card.thumb) img.src = card.thumb;
      article.appendChild(img);
      var body = el("div", "work-body");
      body.appendChild(el("h3", "", card.title || "未题漫画"));
      var meta = [
        card.style || "漫画",
        (card.panels ? card.panels.length : 0) + " 格",
        lib.formatTime(card.updatedAt)
      ].filter(Boolean).join(" · ");
      body.appendChild(el("p", "work-meta", meta));
      var actions = el("div", "work-actions");
      var open = el("a", "btn-secondary", "查看");
      open.href = "comic/index.html?comic=" + encodeURIComponent(card.id);
      actions.appendChild(open);
      actions.appendChild(actionButton("下载 PNG", "btn-export", function () {
        if (!card.pageImageId) { say("这页漫画还没有画面。"); return; }
        lib.getImage(card.pageImageId).then(function (blob) {
          if (!blob) throw new Error("画面不在本机了。");
          var url = URL.createObjectURL(blob);
          var a = document.createElement("a");
          a.href = url;
          a.download = lib.safeName(card.title) + ".png";
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
          say("已下载《" + (card.title || "漫画") + "》。");
        }).catch(function (error) {
          say((error && error.message) || "没有下载下来。");
        });
      }));
      actions.appendChild(actionButton("删除", "btn-stop", function () {
        if (!confirmTwice("确定删除漫画《" + (card.title || "未题") + "》吗？", "再次确认：删除后不能恢复。")) return;
        lib.removeComic(card.id);
        say("已删除《" + (card.title || "漫画") + "》。");
        render();
      }));
      body.appendChild(actions);
      article.appendChild(body);
      root.appendChild(article);
    });
  }

  function render() {
    var data = lib.library();
    renderNovels(data.novels || []);
    renderRoles(data.characters || []);
    renderComics(data.comics || []);
  }

  render();
})();
