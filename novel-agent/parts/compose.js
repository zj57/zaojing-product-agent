/* Ink-wash part compositor.
   Stacks novel-agent/parts/webp layers, then turns each layer into ink:
   hair, robe, armor, skin and the tunic keep their shading but only a
   restrained dyed wash; aura and effects are a soft accent glow, not a
   flat fill. Eye colour is not applied.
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
  var glowCanvas = null;
  var paperNoise = null;
  var toothNoise = null;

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

  function clamp01(v) {
    return v < 0 ? 0 : v > 1 ? 1 : v;
  }

  function clampByte(v) {
    return v < 0 ? 0 : v > 255 ? 255 : v | 0;
  }

  function hash2(x, y) {
    var n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function vnoise(x, y, scale) {
    var x0 = Math.floor(x / scale);
    var y0 = Math.floor(y / scale);
    var fx = x / scale - x0;
    var fy = y / scale - y0;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    var v00 = hash2(x0, y0);
    var v10 = hash2(x0 + 1, y0);
    var v01 = hash2(x0, y0 + 1);
    var v11 = hash2(x0 + 1, y0 + 1);
    return v00 * (1 - fx) * (1 - fy) + v10 * fx * (1 - fy) + v01 * (1 - fx) * fy + v11 * fx * fy;
  }

  function ensurePaper() {
    if (paperNoise) return;
    paperNoise = new Float32Array(W * H);
    toothNoise = new Uint8Array(W * H);
    var x, y, i;
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        i = y * W + x;
        paperNoise[i] = vnoise(x, y, 40) * 0.55 + vnoise(x, y, 16) * 0.30 + vnoise(x, y, 6) * 0.15;
        toothNoise[i] = (hash2(x + 19, y + 7) * 255) | 0;
      }
    }
  }

  function rgbHsl(r, g, b) {
    r /= 255;
    g /= 255;
    b /= 255;
    var max = Math.max(r, g, b);
    var min = Math.min(r, g, b);
    var h = 0;
    var s = 0;
    var l = (max + min) / 2;
    var d = max - min;
    if (d > 1e-5) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return { h: h, s: s, l: l };
  }

  function hslRgb(h, s, l) {
    var r, g, b;
    if (s < 1e-4) {
      r = g = b = l;
    } else {
      var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      var p = 2 * l - q;
      r = hue2rgb(p, q, h + 1 / 3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1 / 3);
    }
    return [clampByte(Math.round(r * 255)), clampByte(Math.round(g * 255)), clampByte(Math.round(b * 255))];
  }

  function hue2rgb(p, q, t) {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }

  function hexHsl(hex) {
    var rgb = hexRgb(hex);
    return rgbHsl(rgb[0], rgb[1], rgb[2]);
  }

  function lerpHue(a, b, t) {
    var d = b - a;
    if (d > 0.5) d -= 1;
    if (d < -0.5) d += 1;
    var h = a + d * t;
    if (h < 0) h += 1;
    if (h >= 1) h -= 1;
    return h;
  }

  function fieldsOf(imageData) {
    var d = imageData.data;
    var n = W * H;
    var luma = new Float32Array(n);
    var alpha = new Uint8Array(n);
    var i, p, x, y, row, ym, yp, xm, xp, gx, gy, ax, ay;
    for (i = 0, p = 0; i < n; i++, p += 4) {
      alpha[i] = d[p + 3];
      luma[i] = alpha[i] ? (0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2]) / 255 : 0;
    }
    var edgeL = new Float32Array(n);
    var edgeA = new Float32Array(n);
    for (y = 0; y < H; y++) {
      ym = (y > 0 ? y - 1 : y) * W;
      yp = (y + 1 < H ? y + 1 : y) * W;
      row = y * W;
      for (x = 0; x < W; x++) {
        i = row + x;
        if (!alpha[i]) continue;
        xm = x > 0 ? x - 1 : x;
        xp = x + 1 < W ? x + 1 : x;
        gx = luma[row + xp] - luma[row + xm];
        gy = luma[yp + x] - luma[ym + x];
        ax = (alpha[row + xp] - alpha[row + xm]) / 255;
        ay = (alpha[yp + x] - alpha[ym + x]) / 255;
        edgeL[i] = Math.min(1, Math.hypot(gx, gy) * 2.4);
        edgeA[i] = Math.min(1, Math.hypot(ax, ay) * 1.6);
      }
    }
    return { luma: luma, alpha: alpha, edgeL: edgeL, edgeA: edgeA };
  }

  /* Rebuild a pale cel layer as dyed ink: dark strokes stay black, flat
     colour becomes a mottled wash, and the chosen hue only tints the ink. */
  function inkFigure(imageData, hex, opts) {
    ensurePaper();
    var f = fieldsOf(imageData);
    var hsl = hexHsl(hex);
    var chroma = opts.chroma;
    var lightLo = opts.lightLo;
    var lightHi = opts.lightHi;
    var mottle = opts.mottle || 0;
    var edgeGain = opts.edge == null ? 0.7 : opts.edge;
    var dry = !!opts.dryBrush;
    var d = imageData.data;
    var y, x, i, p, a, shade, ink, t, light, sat, rgb;
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        i = y * W + x;
        a = f.alpha[i];
        if (!a) continue;
        p = i * 4;
        shade = f.luma[i];
        if (mottle) shade *= 1 + (paperNoise[i] - 0.5) * 2 * mottle;
        shade = clamp01(shade);
        ink = 1 - shade;
        ink = clamp01(ink + Math.max(f.edgeL[i], f.edgeA[i]) * edgeGain);
        if (f.luma[i] < 0.18) ink = Math.max(ink, 0.82 + (0.18 - f.luma[i]) * 1.15);
        t = Math.pow(clamp01(ink), 0.9);
        light = lightHi + (lightLo - lightHi) * t;
        sat = chroma * (0.35 + 0.65 * Math.min(1, t));
        rgb = hslRgb(hsl.h, sat, clamp01(light));
        if (dry && f.edgeA[i] > 0.58 && toothNoise[i] < 52) a *= 0.18 + toothNoise[i] / 255;
        d[p] = rgb[0];
        d[p + 1] = rgb[1];
        d[p + 2] = rgb[2];
        d[p + 3] = a;
      }
    }
  }

  /* Shift an inked layer toward a hue. Cloth follows the dye's value so a
   dark robe does not stay a flat mid-tone slab; skin stays a light wash. */
  function dyeInk(imageData, maskData, hex, amount, chromaCap, mode) {
    ensurePaper();
    var target = hexHsl(hex);
    var d = imageData.data;
    var m = maskData.data;
    var i, mv, w, src, h, s, l, rgb, lightHi, lightLo, mapped;
    for (i = 0; i < d.length; i += 4) {
      mv = m[i];
      if (!mv || !d[i + 3]) continue;
      w = (mv / 255) * amount;
      if (w <= 0) continue;
      src = rgbHsl(d[i], d[i + 1], d[i + 2]);
      h = lerpHue(src.h, target.h, w);
      if (mode === "skin") {
        s = Math.min(chromaCap, src.s * (1 - w) + chromaCap * w);
        l = src.l;
        if (src.l > 0.38) l = src.l * (1 - w * 0.28) + 0.8 * (w * 0.28);
      } else {
        lightHi = 0.18 + target.l * 0.68;
        lightLo = 0.05 + target.l * 0.1;
        mapped = lightLo + (lightHi - lightLo) * src.l;
        l = src.l * (1 - w) + mapped * w;
        var cap = Math.min(chromaCap, Math.max(target.s * 0.9, 0));
        s = cap * (0.45 + 0.55 * (1 - Math.min(1, mapped)));
        s = src.s * (1 - w) + s * w;
        l = l * (0.9 + paperNoise[(i / 4) | 0] * 0.18);
      }
      rgb = hslRgb(h, s, clamp01(l));
      d[i] = rgb[0];
      d[i + 1] = rgb[1];
      d[i + 2] = rgb[2];
    }
  }

  /* Weapons and eyes already carry local colour (cinnabar tassels, ink
     irises). Keep a little of that hue and redraw the shading as ink. */
  function inkPreserve(imageData, keep) {
    ensurePaper();
    var f = fieldsOf(imageData);
    var d = imageData.data;
    var y, x, i, p, a, src, shade, ink, t, light, sat, rgb;
    keep = keep == null ? 0.42 : keep;
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        i = y * W + x;
        a = f.alpha[i];
        if (!a) continue;
        p = i * 4;
        src = rgbHsl(d[p], d[p + 1], d[p + 2]);
        shade = clamp01(f.luma[i] * (1 + (paperNoise[i] - 0.5) * 0.18));
        ink = clamp01(1 - shade + f.edgeL[i] * 0.42);
        if (f.luma[i] < 0.16) ink = Math.max(ink, 0.8);
        t = Math.pow(ink, 0.88);
        light = (0.9 + (0.08 - 0.9) * t) * 0.58 + src.l * 0.42;
        sat = Math.min(0.58, src.s * keep) * (0.55 + 0.45 * Math.max(t, 0.25));
        rgb = hslRgb(src.h, sat, clamp01(light));
        if (f.edgeA[i] > 0.58 && toothNoise[i] < 48) a *= 0.22 + toothNoise[i] / 255;
        d[p] = rgb[0];
        d[p + 1] = rgb[1];
        d[p + 2] = rgb[2];
        d[p + 3] = a;
      }
    }
  }

  function hairInkOpts(hex) {
    var hsl = hexHsl(hex);
    return {
      chroma: Math.min(0.48, Math.max(0.05, hsl.s * 0.8)),
      lightLo: 0.03 + hsl.l * 0.12,
      lightHi: 0.16 + hsl.l * 0.72,
      edge: 0.92,
      mottle: 0.16,
      dryBrush: true
    };
  }

  function clothInkOpts(hex) {
    var hsl = hexHsl(hex);
    return {
      chroma: Math.min(0.34, Math.max(0.04, hsl.s * 0.62)),
      lightLo: 0.04 + hsl.l * 0.1,
      lightHi: 0.2 + hsl.l * 0.68,
      edge: 0.78,
      mottle: 0.18,
      dryBrush: true
    };
  }

  function armorInkOpts(hex) {
    var hsl = hexHsl(hex);
    return {
      chroma: Math.min(0.16, Math.max(0.03, hsl.s * 0.36)),
      lightLo: 0.06 + hsl.l * 0.08,
      lightHi: 0.5 + hsl.l * 0.4,
      edge: 1.05,
      mottle: 0.08,
      dryBrush: true
    };
  }

  function blurRGBA(src, w, h, radius) {
    var tmp = new Float32Array(src.length);
    var out = new Uint8ClampedArray(src.length);
    var y, x, k, x0, y0, idx, accR, accG, accB, accA, count;
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        accR = accG = accB = accA = count = 0;
        for (k = -radius; k <= radius; k++) {
          x0 = x + k;
          if (x0 < 0 || x0 >= w) continue;
          idx = (y * w + x0) * 4;
          accR += src[idx];
          accG += src[idx + 1];
          accB += src[idx + 2];
          accA += src[idx + 3];
          count++;
        }
        idx = (y * w + x) * 4;
        tmp[idx] = accR / count;
        tmp[idx + 1] = accG / count;
        tmp[idx + 2] = accB / count;
        tmp[idx + 3] = accA / count;
      }
    }
    for (y = 0; y < h; y++) {
      for (x = 0; x < w; x++) {
        accR = accG = accB = accA = count = 0;
        for (k = -radius; k <= radius; k++) {
          y0 = y + k;
          if (y0 < 0 || y0 >= h) continue;
          idx = (y0 * w + x) * 4;
          accR += tmp[idx];
          accG += tmp[idx + 1];
          accB += tmp[idx + 2];
          accA += tmp[idx + 3];
          count++;
        }
        idx = (y * w + x) * 4;
        out[idx] = accR / count;
        out[idx + 1] = accG / count;
        out[idx + 2] = accB / count;
        out[idx + 3] = accA / count;
      }
    }
    return out;
  }

  /* Aura and effects store their shape in alpha. Paint a broken ink stroke
     plus a blurred accent, instead of flooding the shape with flat colour. */
  function paintGlow(dest, img, hex, opts) {
    ensurePaper();
    var coreOpacity = opts.core;
    var bloomOpacity = opts.bloom;
    var gamma = opts.gamma || 1.7;
    var hsl = hexHsl(hex);
    var chroma = Math.min(0.55, Math.max(0.32, hsl.s * 0.7 + 0.24));
    var smoke = hsl.l < 0.34;
    var src = readPixels(img);
    var sd = src.data;
    var f = fieldsOf(src);
    var srcAlpha = new Uint8Array(W * H);
    var ai;
    for (ai = 0; ai < srcAlpha.length; ai++) srcAlpha[ai] = sd[ai * 4 + 3];
    var sw = 192;
    var sh = 256;
    if (!glowCanvas) {
      glowCanvas = document.createElement("canvas");
      glowCanvas.width = sw;
      glowCanvas.height = sh;
    }
    var gctx = glowCanvas.getContext("2d", { willReadFrequently: true });
    gctx.clearRect(0, 0, sw, sh);
    var bloom = gctx.createImageData(sw, sh);
    var bd = bloom.data;
    var y, x, i, p, a, dens, tooth, t, light, sat, rgb, sx, sy, bi;
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        i = y * W + x;
        a = sd[i * 4 + 3] / 255;
        if (a < 0.06) {
          sd[i * 4 + 3] = 0;
          continue;
        }
        p = i * 4;
        dens = Math.pow(clamp01((a - 0.06) / 0.94), gamma);
        tooth = toothNoise[i] / 255;
        dens *= 0.75 + 0.25 * tooth;
        if (f.edgeA[i] > 0.35) dens *= 0.45 + 0.55 * tooth;
        if (dens < 0.012) {
          sd[p + 3] = 0;
          continue;
        }
        t = Math.pow(clamp01(dens), 0.72);
        if (smoke) {
          light = 0.07 + 0.12 * (1 - t);
          sat = Math.min(0.22, chroma);
        } else {
          light = 0.32 + 0.58 * t;
          light *= 0.88 + 0.12 * paperNoise[i];
          sat = chroma * (0.92 - 0.58 * t);
        }
        rgb = hslRgb(hsl.h, sat, clamp01(light));
        sd[p] = rgb[0];
        sd[p + 1] = rgb[1];
        sd[p + 2] = rgb[2];
        sd[p + 3] = clampByte(dens * coreOpacity * 255);
      }
    }
    var fringe = smoke
      ? hslRgb(hsl.h, Math.min(0.2, chroma), 0.22)
      : hslRgb(hsl.h, chroma * 0.72, 0.58);
    for (y = 0; y < sh; y++) {
      sy = Math.min(H - 1, (y * H / sh) | 0);
      for (x = 0; x < sw; x++) {
        sx = Math.min(W - 1, (x * W / sw) | 0);
        a = srcAlpha[sy * W + sx] / 255;
        bi = (y * sw + x) * 4;
        bd[bi] = fringe[0];
        bd[bi + 1] = fringe[1];
        bd[bi + 2] = fringe[2];
        bd[bi + 3] = a > 0.04 ? clampByte(Math.pow(a, 0.8) * 210) : 0;
      }
    }
    var blurred = blurRGBA(bd, sw, sh, 6);
    bloom.data.set(blurred);
    gctx.putImageData(bloom, 0, 0);
    dest.save();
    dest.globalCompositeOperation = "screen";
    dest.globalAlpha = bloomOpacity;
    dest.imageSmoothingEnabled = true;
    dest.drawImage(glowCanvas, 0, 0, W, H);
    dest.restore();
    blit(dest, src);
  }

  function inkBackground(ctx, hex) {
    ensurePaper();
    var imageData = ctx.getImageData(0, 0, W, H);
    var dye = hexHsl(hex || "#888888");
    var tint = dye.l > 0.3 && dye.l < 0.9 && dye.s > 0.08;
    var d = imageData.data;
    var y, x, i, r, g, b, yv, src, rgb, n, coarse, pix;
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        pix = y * W + x;
        i = pix * 4;
        r = d[i];
        g = d[i + 1];
        b = d[i + 2];
        yv = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        r = r * 0.74 + yv * 0.26;
        g = g * 0.74 + yv * 0.26;
        b = b * 0.74 + yv * 0.26;
        if (tint) {
          src = rgbHsl(r, g, b);
          src.h = lerpHue(src.h, dye.h, 0.1);
          src.s = Math.min(0.26, src.s);
          rgb = hslRgb(src.h, src.s, src.l);
          r = rgb[0];
          g = rgb[1];
          b = rgb[2];
        }
        n = (toothNoise[pix] - 128) * 0.04;
        coarse = (paperNoise[pix] - 0.5) * 12;
        d[i] = clampByte(r + n + coarse);
        d[i + 1] = clampByte(g + n * 0.92 + coarse);
        d[i + 2] = clampByte(b + n * 0.82 + coarse);
      }
    }
    ctx.putImageData(imageData, 0, 0);
  }

  function paperGrade(ctx) {
    ensurePaper();
    var imageData = ctx.getImageData(0, 0, W, H);
    var d = imageData.data;
    var y, x, i, pix, n, c, yv, warm;
    for (y = 0; y < H; y++) {
      for (x = 0; x < W; x++) {
        pix = y * W + x;
        i = pix * 4;
        n = (toothNoise[pix] - 128) * 0.045;
        c = (paperNoise[pix] - 0.5) * 8;
        yv = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
        warm = yv > 168 ? (yv - 168) / 87 * 0.07 : 0;
        d[i] = clampByte(d[i] + n + c + warm * 20);
        d[i + 1] = clampByte(d[i + 1] + n * 0.86 + c + warm * 8);
        d[i + 2] = clampByte(d[i + 2] + n * 0.7 + c - warm * 10);
      }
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

  var PLATE_ROOT = "parts/painted/";
  var PLATE_WEAPON = {
    fire: "sword", metal: "sword", wood: "staff", water: "fan", earth: "gauntlet",
    dark: "sword", light: "sword", thunder: "spear", ice: "saber", wind: "fan",
    void: "flysword", swordsman: "sword", heroine: "sword"
  };
  var plateCache = {};

  function loadPlate(url) {
    if (!url) return Promise.resolve(null);
    if (plateCache[url]) return plateCache[url];
    plateCache[url] = new Promise(function (resolve) {
      var img = new Image();
      img.decoding = "async";
      img.onload = function () { resolve(img); };
      img.onerror = function () { resolve(null); };
      img.src = url;
    });
    return plateCache[url];
  }

  function plateFile(id) {
    return id ? PLATE_ROOT + id + ".webp" : "";
  }

  function makeMask(region, mode) {
    var c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    var g = c.getContext("2d");
    var x = region.x * W;
    var y = region.y * H;
    var rw = region.w * W;
    var rh = region.h * H;
    g.filter = "blur(16px)";
    g.fillStyle = "#fff";
    g.beginPath();
    if (mode === "ellipse") g.ellipse(x + rw / 2, y + rh / 2, rw / 2, rh / 2, 0, 0, Math.PI * 2);
    else g.rect(x, y, rw, rh);
    g.fill();
    if (mode === "annulus") {
      g.globalCompositeOperation = "destination-out";
      g.filter = "blur(10px)";
      g.beginPath();
      g.ellipse(x + rw / 2, y + rh * 0.62, rw * 0.18, rh * 0.22, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.filter = "none";
    return c;
  }

  function pasteThrough(dest, img, mask, alpha) {
    if (!img || !mask) return;
    var c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    var g = c.getContext("2d");
    g.drawImage(img, 0, 0, W, H);
    g.globalCompositeOperation = "destination-in";
    g.drawImage(mask, 0, 0);
    dest.save();
    if (alpha) dest.globalAlpha = alpha;
    dest.drawImage(c, 0, 0);
    dest.restore();
  }

  function gentleTintRect(ctx, region, hex, amount) {
    if (!hex || !region || amount <= 0) return;
    var target = hexHsl(hex);
    var imageData = ctx.getImageData(0, 0, W, H);
    var d = imageData.data;
    var x0 = Math.max(0, Math.floor(region.x * W));
    var y0 = Math.max(0, Math.floor(region.y * H));
    var x1 = Math.min(W, Math.ceil((region.x + region.w) * W));
    var y1 = Math.min(H, Math.ceil((region.y + region.h) * H));
    var y, x, p, src, rgb, w, feather, dx, dy;
    for (y = y0; y < y1; y++) {
      for (x = x0; x < x1; x++) {
        dx = Math.min(x - x0, x1 - 1 - x) / 18;
        dy = Math.min(y - y0, y1 - 1 - y) / 18;
        feather = Math.max(0, Math.min(1, Math.min(dx, dy)));
        w = amount * feather;
        if (w <= 0) continue;
        p = (y * W + x) * 4;
        if (!d[p + 3]) continue;
        src = rgbHsl(d[p], d[p + 1], d[p + 2]);
        rgb = hslRgb(lerpHue(src.h, target.h, w), Math.min(0.55, src.s * (1 - w) + target.s * w * 0.65), src.l);
        d[p] = rgb[0];
        d[p + 1] = rgb[1];
        d[p + 2] = rgb[2];
      }
    }
    ctx.putImageData(imageData, 0, 0);
  }

  var PART_REGION = {
    hair: { x: 0.12, y: 0.0, w: 0.76, h: 0.34 },
    clothing: { x: 0.24, y: 0.22, w: 0.54, h: 0.5 },
    armor: { x: 0.26, y: 0.16, w: 0.5, h: 0.4 },
    weapon: { x: 0.0, y: 0.28, w: 0.46, h: 0.6 },
    aura: { x: 0.16, y: 0.0, w: 0.68, h: 0.36 }
  };

  /* Each element is a finished ink painting: open eyes, a real grip, and
     its own hair, robe, armor, weapon, halo, effects, and landscape.
     Swapping a part feathers that element's design into the matching area. */
  function paintPlates(spec) {
    var base = spec.plateBase || "fire";
    var picked = spec.plateParts || {};
    var urls = { base: plateFile(base) };
    ["hair", "clothing", "armor", "weapon", "aura", "background", "effects"].forEach(function (key) {
      var id = picked[key];
      if (id && id !== base) urls[key] = plateFile(id);
    });
    var weaponType = spec.weaponType || "";
    var canonical = PLATE_WEAPON[urls.weapon ? picked.weapon : base] || "";
    if (!urls.weapon && weaponType && weaponType !== canonical) {
      urls.weaponType = PLATE_ROOT + "weapons/" + weaponType + ".webp";
    }
    var keys = Object.keys(urls);
    return Promise.all(keys.map(function (key) { return loadPlate(urls[key]); })).then(function (imgs) {
      var map = {};
      keys.forEach(function (key, i) { map[key] = imgs[i]; });
      if (!map.base) throw new Error("缺少水墨成图");
      var canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      var dest = canvas.getContext("2d");
      var figure = makeMask({ x: 0.14, y: 0.02, w: 0.72, h: 0.94 }, "ellipse");
      if (map.background) {
        dest.drawImage(map.background, 0, 0, W, H);
        pasteThrough(dest, map.base, figure);
      } else {
        dest.drawImage(map.base, 0, 0, W, H);
      }
      if (map.effects) {
        var outside = document.createElement("canvas");
        outside.width = W;
        outside.height = H;
        var og = outside.getContext("2d");
        og.fillStyle = "#fff";
        og.fillRect(0, 0, W, H);
        og.globalCompositeOperation = "destination-out";
        og.drawImage(figure, 0, 0);
        pasteThrough(dest, map.effects, outside, 0.5);
      }
      if (map.aura) pasteThrough(dest, map.aura, makeMask(PART_REGION.aura, "annulus"), 0.85);
      if (map.clothing) pasteThrough(dest, map.clothing, makeMask(PART_REGION.clothing, "rect"));
      if (map.armor) pasteThrough(dest, map.armor, makeMask(PART_REGION.armor, "rect"));
      if (map.hair) pasteThrough(dest, map.hair, makeMask(PART_REGION.hair, "rect"));
      var weaponImg = map.weapon || map.weaponType;
      if (weaponImg) {
        var span = spec.weaponType === "dual" || spec.weaponType === "qin";
        var region = span ? { x: 0.0, y: 0.22, w: 1, h: 0.62 } : PART_REGION.weapon;
        pasteThrough(dest, weaponImg, makeMask(region, "rect"));
      }
      var tint = spec.tint || {};
      if (tint.hair) gentleTintRect(dest, PART_REGION.hair, tint.hair, 0.55);
      if (tint.cloth) gentleTintRect(dest, PART_REGION.clothing, tint.cloth, 0.4);
      if (tint.armor) gentleTintRect(dest, PART_REGION.armor, tint.armor, 0.4);
      if (tint.aura) gentleTintRect(dest, PART_REGION.aura, tint.aura, 0.35);
      if (tint.skin) gentleTintRect(dest, { x: 0.38, y: 0.08, w: 0.24, h: 0.16 }, tint.skin, 0.35);
      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (blob) {
          if (!blob) { reject(new Error("无法导出拼装图")); return; }
          resolve({ canvas: canvas, blob: blob, width: W, height: H });
        }, "image/png");
      });
    });
  }

  function paint(man, spec) {
    if (spec && spec.plateBase) return paintPlates(spec);
    var colors = spec.colors || {};
    var background = knownId(man.parts.background, spec.background, "mount");
    var hairId = knownId(man.parts.hair, spec.hair, "long");
    var eyes = "open";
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
        ensurePaper();
        var bg = byPath[variantFile(man.parts.background, background)];
        if (bg) {
          dest.drawImage(bg, 0, 0, W, H);
          inkBackground(dest, colors.bg);
        } else {
          dest.fillStyle = colors.bg || "#14110e";
          dest.fillRect(0, 0, W, H);
        }
        function paintLayer(path, hex, opts) {
          var img = byPath[path];
          if (!img || !hex) return;
          var data = readPixels(img);
          inkFigure(data, hex, opts);
          blit(dest, data);
        }
        function paintSprite(path, dx, dy, keep) {
          var img = byPath[path];
          if (!img) return;
          var data = readPixels(img);
          inkPreserve(data, keep);
          var ctx = scratchCtx();
          ctx.putImageData(data, 0, 0);
          dest.drawImage(scratch, dx || 0, dy || 0);
        }
        function paintHand(pair) {
          var files = man.parts.hands.files[pair[0]];
          if (!files) return;
          var img = byPath[files[pair[1]]];
          var mask = byPath[files.skinMask];
          if (!img) return;
          var data = readPixels(img);
          inkFigure(data, "#c4b5a8", {
            chroma: 0.05, lightLo: 0.14, lightHi: 0.86, edge: 0.7, mottle: 0.06, dryBrush: true
          });
          if (mask && colors.skin) dyeInk(data, readPixels(mask), colors.skin, 0.72, 0.14, "skin");
          blit(dest, data);
        }
        if (aura && colors.aura) {
          var auraImg = byPath[variantFile(man.parts.aura, aura)];
          if (auraImg) paintGlow(dest, auraImg, colors.aura, { core: 0.55, bloom: 0.42, gamma: 1.85 });
        }
        placed.back.forEach(function (item) { paintSprite(item.file, item.dx, item.dy, 0.72); });
        var hair = man.parts.hair.variants[hairId];
        if (hair && hair.back && colors.hair) paintLayer(hair.back, colors.hair, hairInkOpts(colors.hair));
        var bodyImg = byPath[man.parts.body.file];
        var tunicImg = byPath[man.parts.body.tintMasks.tunic.file];
        var skinImg = byPath[man.parts.body.tintMasks.skin.file];
        if (bodyImg) {
          var body = readPixels(bodyImg);
          inkFigure(body, "#6a635c", {
            chroma: 0.035, lightLo: 0.05, lightHi: 0.9, edge: 0.84, mottle: 0.14, dryBrush: true
          });
          if (tunicImg && colors.cloth) dyeInk(body, readPixels(tunicImg), colors.cloth, 0.9, 0.36, "cloth");
          if (skinImg && colors.skin) dyeInk(body, readPixels(skinImg), colors.skin, 0.7, 0.13, "skin");
          blit(dest, body);
        }
        hands.under.forEach(paintHand);
        if (eyes && eyes !== "open") paintSprite(variantFile(man.parts.eyes, eyes), 0, 0, 0.28);
        if (clothing === "robe" && colors.cloth) paintLayer(variantFile(man.parts.clothing, "robe"), colors.cloth, clothInkOpts(colors.cloth));
        if (armor === "on" && colors.armor) paintLayer(variantFile(man.parts.armor, "on"), colors.armor, armorInkOpts(colors.armor));
        if (hair && hair.front && colors.hair) paintLayer(hair.front, colors.hair, hairInkOpts(colors.hair));
        placed.front.forEach(function (item) { paintSprite(item.file, item.dx, item.dy, 0.72); });
        hands.over.forEach(paintHand);
        if (effects && colors.fx) {
          var fxImg = byPath[variantFile(man.parts.effects, effects)];
          if (fxImg) paintGlow(dest, fxImg, colors.fx, { core: 0.82, bloom: 0.34, gamma: 1.8 });
        }
        paperGrade(dest);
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
