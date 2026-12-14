(function () {
  "use strict";

  var lib = window.AgentLibrary;
  if (!lib || !document.getElementById("settingsForm")) return;

  function $(id) { return document.getElementById(id); }

  function fill() {
    var data = lib.settings();
    $("setGenre").value = data.writing.genre;
    $("setPov").value = data.writing.pov;
    $("setWords").value = String(data.writing.chapterWords);
    $("setLang").value = data.writing.language;
    $("setStyle").value = data.image.style;
    $("setRatio").value = data.image.ratio;
    $("setAutosave").checked = data.editor.autosave;
    $("setFont").value = String(data.editor.fontSize);
    $("setLeading").value = String(data.editor.lineHeight);
    $("aboutVersion").textContent = "版本 " + lib.VERSION;
  }

  function say(id, text) {
    var node = $(id);
    if (node) node.textContent = text;
  }

  $("settingsForm").addEventListener("submit", function (event) {
    event.preventDefault();
    lib.saveSettings({
      writing: {
        genre: $("setGenre").value,
        pov: $("setPov").value,
        chapterWords: parseInt($("setWords").value, 10),
        language: $("setLang").value
      },
      image: { style: $("setStyle").value, ratio: $("setRatio").value },
      editor: {
        autosave: $("setAutosave").checked,
        fontSize: Number($("setFont").value),
        lineHeight: Number($("setLeading").value)
      }
    });
    fill();
    say("settingsStatus", "已保存。之后打开定制小说和定制角色时会用这些默认。");
  });

  $("btnExport").addEventListener("click", function () {
    say("dataStatus", "正在整理本机作品…");
    lib.buildBackup().then(function (backup) {
      lib.downloadText("我的作品.json", JSON.stringify(backup, null, 2), "application/json");
      say("dataStatus", "已导出 " + backup.novels.length + " 部小说、" + backup.characters.length + " 个角色。");
    }).catch(function () {
      say("dataStatus", "导出没有完成，请再试一次。");
    });
  });

  $("btnImport").addEventListener("click", function () { $("importFile").click(); });
  $("importFile").addEventListener("change", function () {
    var file = $("importFile").files && $("importFile").files[0];
    $("importFile").value = "";
    if (!file) return;
    if (!window.confirm("导入会按编号合并到本机作品，相同编号会被文件里的版本覆盖。继续吗？")) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(String(reader.result || ""));
        lib.importBackup(data).then(function (result) {
          fill();
          say("dataStatus", "已导入 " + result.novels + " 部小说、" + result.characters + " 个角色。");
        }).catch(function (error) {
          say("dataStatus", (error && error.message) || "导入没有完成。");
        });
      } catch (error) {
        say("dataStatus", (error && error.message) || "这个文件读不出来。");
      }
    };
    reader.readAsText(file);
  });

  $("btnClear").addEventListener("click", function () {
    if (!window.confirm("确定清空本机的小说、角色、立绘图和设置吗？密钥会保留。")) return;
    if (!window.confirm("再次确认：清空后不能恢复。")) return;
    lib.clearCreativeData().then(function () {
      fill();
      say("settingsStatus", "");
      say("dataStatus", "已清空本机作品和设置。密钥还在。");
    });
  });

  fill();
})();
