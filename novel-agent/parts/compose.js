/* Ink-wash part compositor.
   Stacks novel-agent/parts/webp layers the way scripts/compose.py does:
   multiply for hair / robe / armor, LAB color-blend through masks for skin
   and the base tunic, solid fill for aura and effects. Eye colour is not applied.
   Paths in manifest.json use a .png suffix; the files on disk are .webp. */
(function (global) {
  "use strict";

  var W = 768;
  var H = 1024;
  var BASE = "parts/webp/";
  var imageCache = {};
  var manifestP = null;
  var paintChain = Promise.resolve();
  var scratch = null;

  function assetUrl(path) {
    if (!path) return "";
    return BASE + String(path).replace(/\.png$/i, ".webp");
  }

  function loadImage(path) {
    var url = assetUrl(path);
    if (!url) return Promise.resolve(null);
    if (imageCache[url]) return imageCache[url];
    imageCache[url] = new Promise(function (resolve) {
      var img = new Image();
      img.decoding = "async";
      img.onload = function () { resolve(img); };
      img.onerror = function () {
        console.warn("水墨图层没有载入：" + url);
        resolve(null);
      };
      img.src = url;
    });
    return imageCache[url];
  }

  function loadManifest() {
    if (!manifestP) {
      manifestP = fetch("parts/manifest.json").then(function (res) {
        if (!res.ok) throw new Error("无法读取水墨图层清单");
        return res.json();
      });
    }
    return manifestP;
  }

  function scratchCtx() {
    if (!scratch) {
      scratch = document.createElement("canvas");
      scratch.width = W;
      scratch.height = H;
    }
    var ctx = scratch.getContext("2d", { willReadFrequently: true });
    ctx.clearRect(0, 0, W, H);
    return ctx;
  }

  function readPixels(img) {
    var ctx = scratchCtx();
    ctx.drawImage(img, 0, 0, W, H);
    return ctx.getImageData(0, 0, W, H);
  }

  function blit(dest, imageData) {
    var ctx = scratchCtx();
    ctx.putImageData(imageData, 0, 0);
    dest.drawImage(scratch, 0, 0);
  }

  function hexRgb(hex) {
    var h = String(hex || "").replace("#", "");
    if (!/^[0-9a-fA-F]{6}$/.test(h)) h = "888888";
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }

  function srgbToLinear(c) {
    c = c / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function linearToSrgb(c) {
    var v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(Math.max(c, 0), 1 / 2.4) - 0.055;
    return Math.max(0, Math.min(255, Math.round(v * 255)));
  }

  function fLab(t) {
    var d = 6 / 29;
    return t > d * d * d ? Math.cbrt(t) : (t / (3 * d * d)) + 4 / 29;
  }

  function fLabInv(t) {
    var d = 6 / 29;
    return t > d ? t * t * t : (3 * d * d) * (t - 4 / 29);
  }

  var XN = 0.95047;
  var YN = 1;
  var ZN = 1.08883;

  function rgbToLab(r, g, b) {
    var R = srgbToLinear(r);
    var G = srgbToLinear(g);
    var B = srgbToLinear(b);
    var x = (0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / XN;
    var y = (0.2126729 * R + 0.7151522 * G + 0.0721750 * B) / YN;
    var z = (0.0193339 * R + 0.1191920 * G + 0.9503041 * B) / ZN;
    var fx = fLab(x);
    var fy = fLab(y);
    var fz = fLab(z);
    return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
  }

  function labToRgb(L, a, b) {
    var fy = (L + 16) / 116;
    var fx = fy + a / 500;
    var fz = fy - b / 200;
    var X = fLabInv(fx) * XN;
    var Y = fLabInv(fy) * YN;
    var Z = fLabInv(fz) * ZN;
    var R = 3.2404542 * X + -1.5371385 * Y + -0.4985314 * Z;
    var G = -0.9692660 * X + 1.8760108 * Y + 0.0415560 * Z;
    var B = 0.0556434 * X + -0.2040259 * Y + 1.0572252 * Z;
    return [linearToSrgb(R), linearToSrgb(G), linearToSrgb(B)];
  }

  function colorBlend(imageData, maskData, hex, amount) {
    var target = rgbToLab.apply(null, hexRgb(hex));
    var d = imageData.data;
    var m = maskData.data;
    var i, mv, weight, src, rgb;
    for (i = 0; i < d.length; i += 4) {
      mv = m[i];
      if (!mv || !d[i + 3]) continue;
      weight = (mv / 255) * amount;
      if (weight <= 0) continue;
      src = rgbToLab(d[i], d[i + 1], d[i + 2]);
      rgb = labToRgb(src[0], target[1], target[2]);
      d[i] = d[i] * (1 - weight) + rgb[0] * weight;
      d[i + 1] = d[i + 1] * (1 - weight) + rgb[1] * weight;
      d[i + 2] = d[i + 2] * (1 - weight) + rgb[2] * weight;
    }
  }

  function multiply(imageData, hex, strength) {
    var rgb = hexRgb(hex);
    var fr = (1 - strength) + strength * (rgb[0] / 255);
    var fg = (1 - strength) + strength * (rgb[1] / 255);
    var fb = (1 - strength) + strength * (rgb[2] / 255);
    var d = imageData.data;
    var i;
    for (i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      d[i] = d[i] * fr;
      d[i + 1] = d[i + 1] * fg;
      d[i + 2] = d[i + 2] * fb;
    }
  }

  function fillAlpha(imageData, hex, opacity, gamma) {
    var rgb = hexRgb(hex);
    var d = imageData.data;
    var i, a;
    for (i = 0; i < d.length; i += 4) {
      a = d[i + 3];
      if (!a) continue;
      d[i] = rgb[0];
      d[i + 1] = rgb[1];
      d[i + 2] = rgb[2];
      d[i + 3] = 255 * Math.pow(a / 255, gamma) * opacity;
    }
  }

  function tintBackground(ctx, hex) {
    var imageData = ctx.getImageData(0, 0, W, H);
    var rgb = hexRgb(hex);
    var fr = 0.75 + 0.25 * (rgb[0] / 255);
    var fg = 0.75 + 0.25 * (rgb[1] / 255);
    var fb = 0.75 + 0.25 * (rgb[2] / 255);
    var d = imageData.data;
    var i;
    for (i = 0; i < d.length; i += 4) {
      d[i] = d[i] * fr;
      d[i + 1] = d[i + 1] * fg;
      d[i + 2] = d[i + 2] * fb;
    }
    ctx.putImageData(imageData, 0, 0);
  }

  function variantFile(part, id) {
    if (!part || !id) return "";
    if (id === "none" || id === "off" || id === "open") return "";
    var variants = part.variants || {};
    if (!Object.prototype.hasOwnProperty.call(variants, id)) return "";
    var file = variants[id];
    return typeof file === "string" ? file : "";
  }

  function knownId(part, id, fallback) {
    if (!part || !part.variants) return fallback || "";
    if (id && Object.prototype.hasOwnProperty.call(part.variants, id)) return id;
    return fallback || "";
  }

  function handPlan(weapons) {
    var held = [];
    (weapons || []).forEach(function (w) {
      if (w && w.placement === "hand" && w.type) held.push(w.type);
    });
    if (held.indexOf("dual") >= 0) {
      return { under: [], over: [["fist", "r"], ["fist", "l"]] };
    }
    if (held.some(function (t) { return t !== "gauntlet"; })) {
      return { under: [["open", "l"]], over: [["fist", "r"]] };
    }
    if (held.indexOf("gauntlet") >= 0) {
      return { under: [["fist", "r"], ["fist", "l"]], over: [] };
    }
    return { under: [["open", "r"], ["open", "l"]], over: [] };
  }

  function expandWeapons(man, weapons) {
    var back = [];
    var front = [];
    (weapons || []).forEach(function (w) {
      if (!w || !w.type) return;
      var variant = man.weapons.variants[w.type];
      if (!variant || !variant.placed) return;
      var placement = variant.placed[w.placement] ? w.placement : "hand";
      var file = variant.placed[placement];
      if (!file) return;
      var z = (placement === "back" || placement === "orbit") ? "back" : "front";
      var count = parseInt(w.count, 10);
      if (!count || count < 1) count = 1;
      if (count > 6) count = 6;
      var copies = placement === "float" ? Math.min(count, 4) : 1;
      var i;
      for (i = 0; i < copies; i++) {
        var dx = 0;
        var dy = 0;
        if (placement === "float" && copies > 1) {
          dx = Math.round((i - (copies - 1) / 2) * 46);
          dy = Math.round((i - (copies - 1) / 2) * -16);
        }
        (z === "back" ? back : front).push({ file: file, dx: dx, dy: dy });
      }
    });
    return { back: back, front: front };
  }

  function collectPaths(man, spec, hands, placed) {
    var paths = [];
    function add(p) { if (p) paths.push(p); }
    add(variantFile(man.parts.background, spec.background));
    add(variantFile(man.parts.aura, spec.aura));
    var hair = man.parts.hair.variants[spec.hair];
    if (hair && typeof hair === "object") { add(hair.back); add(hair.front); }
    add(man.parts.body.file);
    add(man.parts.body.tintMasks.tunic.file);
    add(man.parts.body.tintMasks.skin.file);
    function addHands(list) {
      list.forEach(function (pair) {
        var files = man.parts.hands.files[pair[0]];
        if (!files) return;
        add(files[pair[1]]);
        add(files.skinMask);
      });
    }
    addHands(hands.under);
    addHands(hands.over);
    add(variantFile(man.parts.eyes, spec.eyes));
    add(variantFile(man.parts.clothing, spec.clothing));
    add(variantFile(man.parts.armor, spec.armor));
    add(variantFile(man.parts.effects, spec.effects));
    placed.back.forEach(function (item) { add(item.file); });
    placed.front.forEach(function (item) { add(item.file); });
    return paths;
  }

  function drawShifted(dest, img, dx, dy) {
    dest.drawImage(img, dx || 0, dy || 0);
  }

  function paint(man, spec) {
    var colors = spec.colors || {};
    var background = knownId(man.parts.background, spec.background, "mount");
    var hairId = knownId(man.parts.hair, spec.hair, "long");
    var eyes = knownId(man.parts.eyes, spec.eyes, "open");
    var clothing = knownId(man.parts.clothing, spec.clothing, "none");
    var armor = knownId(man.parts.armor, spec.armor, "off");
    var aura = knownId(man.parts.aura, spec.aura, "");
    var effects = knownId(man.parts.effects, spec.effects, "");
    var resolved = {
      background: background,
      hair: hairId,
      eyes: eyes,
      clothing: clothing,
      armor: armor,
      aura: aura,
      effects: effects
    };
    var weapons = spec.weapons || [];
    var hands = handPlan(weapons);
    var placed = expandWeapons(man, weapons);
    var paths = collectPaths(man, resolved, hands, placed);
    return Promise.all(paths.map(loadImage)).then(function (imgs) {
        var byPath = {};
        paths.forEach(function (p, i) { byPath[p] = imgs[i]; });
        var canvas = document.createElement("canvas");
        canvas.width = W;
        canvas.height = H;
        var dest = canvas.getContext("2d", { willReadFrequently: true });
        var bg = byPath[variantFile(man.parts.background, background)];
        if (bg) {
          dest.drawImage(bg, 0, 0, W, H);
          if (colors.bg) tintBackground(dest, colors.bg);
        } else {
          dest.fillStyle = colors.bg || "#120c0a";
          dest.fillRect(0, 0, W, H);
        }
        function paintFill(path, opacity, gamma, color) {
          var img = byPath[path];
          if (!img || !color) return;
          var data = readPixels(img);
          fillAlpha(data, color, opacity, gamma);
          blit(dest, data);
        }
        function paintMul(path, color, strength) {
          var img = byPath[path];
          if (!img || !color) return;
          var data = readPixels(img);
          multiply(data, color, strength);
          blit(dest, data);
        }
        function paintImage(path, dx, dy) {
          var img = byPath[path];
          if (img) drawShifted(dest, img, dx || 0, dy || 0);
        }
        function paintHand(pair) {
          var files = man.parts.hands.files[pair[0]];
          if (!files) return;
          var img = byPath[files[pair[1]]];
          var mask = byPath[files.skinMask];
          if (!img || !mask || !colors.skin) return;
          var data = readPixels(img);
          colorBlend(data, readPixels(mask), colors.skin, 0.5);
          blit(dest, data);
        }
        if (aura) paintFill(variantFile(man.parts.aura, aura), 0.7, 1.4, colors.aura);
        placed.back.forEach(function (item) { paintImage(item.file, item.dx, item.dy); });
        var hair = man.parts.hair.variants[hairId];
        if (hair && hair.back) paintMul(hair.back, colors.hair, 1);
        var bodyImg = byPath[man.parts.body.file];
        var tunicImg = byPath[man.parts.body.tintMasks.tunic.file];
        var skinImg = byPath[man.parts.body.tintMasks.skin.file];
        if (bodyImg) {
          var body = readPixels(bodyImg);
          if (tunicImg && colors.cloth) colorBlend(body, readPixels(tunicImg), colors.cloth, 0.85);
          if (skinImg && colors.skin) colorBlend(body, readPixels(skinImg), colors.skin, 0.5);
          blit(dest, body);
        }
        hands.under.forEach(paintHand);
        if (eyes && eyes !== "open") paintImage(variantFile(man.parts.eyes, eyes));
        if (clothing === "robe") paintMul(variantFile(man.parts.clothing, "robe"), colors.cloth, 0.75);
        if (armor === "on") paintMul(variantFile(man.parts.armor, "on"), colors.armor, 0.6);
        if (hair && hair.front) paintMul(hair.front, colors.hair, 1);
        placed.front.forEach(function (item) { paintImage(item.file, item.dx, item.dy); });
        hands.over.forEach(paintHand);
        if (effects) paintFill(variantFile(man.parts.effects, effects), 0.85, 1.3, colors.fx);
        return new Promise(function (resolve, reject) {
          canvas.toBlob(function (blob) {
            if (!blob) { reject(new Error("无法导出拼装图")); return; }
            resolve({ canvas: canvas, blob: blob, width: W, height: H });
          }, "image/png");
        });
    });
  }

  function render(spec) {
    var run = paintChain.then(function () {
      return loadManifest().then(function (man) { return paint(man, spec || {}); });
    });
    paintChain = run.then(function () {}, function () {});
    return run;
  }

  function prefetch(spec) {
    loadManifest().then(function (man) {
      var background = knownId(man.parts.background, spec.background, "mount");
      var hairId = knownId(man.parts.hair, spec.hair, "long");
      var resolved = {
        background: background,
        hair: hairId,
        eyes: knownId(man.parts.eyes, spec.eyes, "open"),
        clothing: knownId(man.parts.clothing, spec.clothing, "none"),
        armor: knownId(man.parts.armor, spec.armor, "off"),
        aura: knownId(man.parts.aura, spec.aura, ""),
        effects: knownId(man.parts.effects, spec.effects, "")
      };
      var hands = handPlan(spec.weapons || []);
      var placed = expandWeapons(man, spec.weapons || []);
      collectPaths(man, resolved, hands, placed).forEach(loadImage);
    }).catch(function () { /* first paint does not depend on this */ });
  }

  global.InkCompose = {
    WIDTH: W,
    HEIGHT: H,
    loadManifest: loadManifest,
    render: render,
    prefetch: prefetch
  };
})(window);
