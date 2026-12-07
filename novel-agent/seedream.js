/* Seedream image calls go through the Cloudflare proxy, which forwards
   the body and Authorization header to Ark and adds browser CORS headers.
   Reference portraits are converted to JPEG here: the public WebP files are
   reachable, and Ark lists WebP as an input type, but whether Ark's Beijing
   fetcher can pull GitHub Pages was not verifiable, so the page sends JPEG
   data URLs instead. */
(function (global) {
  "use strict";

  var DEFAULT_PROXY = "https://novel-agent-seedream-proxy.zj57.workers.dev/api/v3/images/generations";
  var DEFAULT_MODEL = "doubao-seedream-5-5-261028";
  var SIZE = "1344x1792";
  var DB_NAME = "novel_agent_paintings";
  var STORE = "images";

  function explainError(status, body) {
    var code = "";
    var message = "";
    try {
      var parsed = JSON.parse(body || "{}");
      var err = parsed.error || {};
      code = String(err.code || "");
      message = String(err.message || "");
    } catch (e) { /* ignore */ }
    var blob = (code + " " + message).toLowerCase();
    if (status === 401 || code === "AuthenticationError" || /api key|authentication/.test(blob)) {
      return "密钥错误：Seedream API Key 无效或不存在，请检查后重试。";
    }
    if (status === 402 || /accountoverdue|serviceoverdue|insufficient|balance|overdue|欠费/.test(blob)) {
      return "余额不足：火山方舟账户欠费或额度已用完，请充值后再试。";
    }
    if (code === "AccountOverdueError" || code.indexOf("ServiceOverdue") >= 0) {
      return "账户欠费：请到火山引擎费用中心充值后再试。";
    }
    if (/quotaexceeded|accountquotaexceeded|setlimitexceeded|free trial/.test(blob)) {
      return "额度不足：免费额度或用量上限已用完，请到方舟控制台开通模型或提高限额。";
    }
    if (status === 429 || /ratelimit|toomanyrequests|ipm|rpm|serveroverloaded|requestburst/.test(blob)) {
      return "请求过于频繁，请稍后再试。";
    }
    if (/sensitive|violation|policyviolation|riskdetection|privacyinformation/.test(blob)) {
      return "内容未通过审核：请改写描述或换一张参考图后再试。";
    }
    if (!status) return "网络错误：连不上绘图服务，请检查网络后再试。";
    var detail = message ? "：" + message.slice(0, 140) : "";
    return "绘图失败（" + (code || ("HTTP " + status)) + "）" + detail;
  }

  function request(proxyUrl, apiKey, body) {
    var url = String(proxyUrl || DEFAULT_PROXY).trim() || DEFAULT_PROXY;
    return fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + apiKey
      },
      body: JSON.stringify(body),
      credentials: "omit"
    }).then(function (res) {
      return res.text().then(function (text) {
        if (!res.ok) {
          var error = new Error(explainError(res.status, text));
          error.status = res.status;
          throw error;
        }
        var parsed;
        try { parsed = JSON.parse(text); } catch (e) {
          throw new Error("绘图服务没有返回可用的图片。");
        }
        var item = (parsed.data || [])[0] || {};
        if (item.error) {
          throw new Error(explainError(200, JSON.stringify({ error: item.error })));
        }
        var b64 = item.b64_json || "";
        if (!b64) throw new Error("绘图服务没有返回图片数据。");
        var format = String(item.output_format || parsed.output_format || "png").toLowerCase();
        var mime = format === "jpeg" || format === "jpg" ? "image/jpeg" : "image/png";
        if (b64.indexOf("data:") === 0) return b64;
        return "data:" + mime + ";base64," + b64;
      });
    }, function () {
      throw new Error("网络错误：连不上绘图服务，请检查网络后再试。");
    });
  }

  function openDb() {
    return new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error("无法打开本机图库。")); };
    });
  }

  function withStore(mode, fn) {
    return openDb().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(STORE, mode);
        var store = tx.objectStore(STORE);
        var result;
        try { result = fn(store); } catch (e) { reject(e); return; }
        result.onsuccess = function () { resolve(result.result); };
        result.onerror = function () { reject(result.error || new Error("图库读写失败。")); };
      });
    });
  }

  function putImage(id, blob) {
    return withStore("readwrite", function (store) { return store.put(blob, id); });
  }

  function getImage(id) {
    return withStore("readonly", function (store) { return store.get(id); });
  }

  function deleteImage(id) {
    return withStore("readwrite", function (store) { return store.delete(id); }).catch(function () {});
  }

  function dataUrlToBlob(dataUrl) {
    var parts = String(dataUrl || "").split(",");
    var mime = ((parts[0] || "").match(/data:([^;]+)/) || [])[1] || "image/png";
    var binary = atob(parts[1] || "");
    var bytes = new Uint8Array(binary.length);
    for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: mime });
  }

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(String(reader.result || "")); };
      reader.onerror = function () { reject(reader.error || new Error("图片读不出来。")); };
      reader.readAsDataURL(blob);
    });
  }

  function jpegDataUrlFromUrl(url) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        var ctx = canvas.getContext("2d");
        ctx.fillStyle = "#120c0a";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL("image/jpeg", 0.86));
      };
      img.onerror = function () { reject(new Error("参考立绘没有载入。")); };
      img.src = url;
    });
  }

  global.Seedream = {
    DEFAULT_PROXY: DEFAULT_PROXY,
    DEFAULT_MODEL: DEFAULT_MODEL,
    SIZE: SIZE,
    explainError: explainError,
    request: request,
    putImage: putImage,
    getImage: getImage,
    deleteImage: deleteImage,
    dataUrlToBlob: dataUrlToBlob,
    blobToDataUrl: blobToDataUrl,
    jpegDataUrlFromUrl: jpegDataUrlFromUrl
  };
})(window);
