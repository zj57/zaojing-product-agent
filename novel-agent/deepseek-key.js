(function () {
  "use strict";
  const key = "novel_agent_api_key";
  const remember = "novel_agent_remember";
  window.readDeepSeekKey = function () {
    try {
      const store = localStorage.getItem(remember) === "1" ? localStorage : sessionStorage;
      return (store.getItem(key) || "").trim();
    } catch (e) { return ""; }
  };

  const input = document.getElementById("apiKey");
  if (!input) return;
  const check = document.getElementById("rememberKey");
  const status = document.getElementById("keyStatus");
  function load() {
    input.value = window.readDeepSeekKey();
    try { check.checked = localStorage.getItem(remember) === "1"; }
    catch (e) { check.checked = false; }
    status.textContent = "";
  }
  function save() {
    const value = input.value.trim();
    try {
      if (value && check.checked) {
        localStorage.setItem(key, value);
        localStorage.setItem(remember, "1");
        sessionStorage.removeItem(key);
      } else {
        localStorage.removeItem(key);
        localStorage.setItem(remember, "0");
        if (value) sessionStorage.setItem(key, value);
        else sessionStorage.removeItem(key);
      }
      status.textContent = !value ? "未保存密钥。" : check.checked ? "密钥已保存在此浏览器。" : "密钥仅在当前标签页使用。";
    } catch (e) { status.textContent = "保存失败，请检查浏览器的存储权限。"; }
  }
  load();
  input.addEventListener("change", save);
  check.addEventListener("change", save);
  window.addEventListener("pageshow", function (event) { if (event.persisted) load(); });
  window.addEventListener("storage", function (event) {
    if (event.key === key || event.key === remember || event.key === null) {
      sessionStorage.removeItem(key);
      load();
    }
  });
})();
