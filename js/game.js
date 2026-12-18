/* ============================================================
   冠魂 · 三色归冠 — 游戏逻辑
   纯原生 JS，无依赖、无后端；素材全部同源，可直接静态托管。
   ============================================================ */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  /* ---------------- 数值与配置 ---------------- */
  const MAX_ROUNDS = 8;
  const MAX_LANTERN = 100;
  const MAX_BOSS = 200;
  const ENRAGE_AT = 100;
  const MAX_ENERGY = 2;
  const MAX_SHIELD = 30;
  const MAX_ORBS = 9;
  const ULT_DAMAGE = 75;
  const BOSS_PATTERN = ["wave", "charge", "devour", "gaze"];

  const HEROES = {
    hua: {
      name: "花旦",
      skill: "袖卷星河",
      video: "assets/cut_hua.mp4",
      poster: "assets/cut_hua_poster.jpg",
      effect: "墨潮 −4 · 灯火 +10 · 留一缕珠光",
      ms: 1520
    },
    sheng: {
      name: "小生",
      skill: "扇开山河",
      video: "assets/cut_sheng.mp4",
      poster: "assets/cut_sheng_poster.jpg",
      effect: "墨潮 −5 · 护盾 +12 · 可定住噬冠重击",
      ms: 1560
    },
    dao: {
      name: "刀马旦",
      skill: "一刀开天",
      video: "assets/cut_dao.mp4",
      poster: "assets/cut_dao_poster.jpg",
      effect: "墨潮 −14 · 若身负珠光，再伤 10",
      ms: 1580
    }
  };

  /* ---------------- DOM ---------------- */
  const screenTitle = $("screenTitle");
  const screenGame = $("screenGame");
  const screenResult = $("screenResult");
  const arena = $("arena");
  const cutin = $("cutin");
  const finale = $("finale");
  const rulesModal = $("rulesModal");
  const toastEl = $("toast");
  const bossBar = $("bossBar");
  const bossFill = $("bossFill");
  const bossHpText = $("bossHpText");
  const phaseTag = $("phaseTag");
  const intentChip = $("intentChip");
  const intentName = $("intentName");
  const intentVal = $("intentVal");
  const intentKicker = intentChip.querySelector(".intent-kicker");
  const crownWrap = $("crownWrap");
  const crownZone = crownWrap.closest(".crown-zone");
  const crownLabel = $("crownLabel");
  const pipsSvg = $("pipsSvg");
  const chipShield = $("chipShield");
  const chipZhu = $("chipZhu");
  const lampBar = $("lampBar");
  const lampFill = $("lampFill");
  const lampText = $("lampText");
  const roundNum = $("roundNum");
  const tempoA = $("tempoA");
  const tempoB = $("tempoB");
  const cardEls = { hua: $("cardHua"), sheng: $("cardSheng"), dao: $("cardDao") };
  const btnUlt = $("btnUlt");
  const ultSub = $("ultSub");
  const ultCount = $("ultCount");
  const cutinVideo = $("cutinVideo");
  const cutinRole = $("cutinRole");
  const cutinSkill = $("cutinSkill");
  const cutinEffect = $("cutinEffect");
  const finaleVideo = $("finaleVideo");
  const finaleKicker = $("finaleKicker");
  const finaleTitle = $("finaleTitle");
  const finaleLine = $("finaleLine");
  const endingVideo = $("endingVideo");
  const btnSound = $("btnSound");
  const hudChapter = document.querySelector(".hud-chapter");
  const resultSeal = $("resultSeal");
  const resultKicker = $("resultKicker");
  const resultTitle = $("resultTitle");
  const resultSub = $("resultSub");
  const statLabels = [$("statLabel1"), $("statLabel2"), $("statLabel3")];
  const statVals = [$("statVal1"), $("statVal2"), $("statVal3")];
  const btnAgain = $("btnAgain");

  /* ---------------- 运行状态 ---------------- */
  let state = null;
  let busy = false;
  let gameId = 0;
  let currentScreen = "title";
  let toastTimer = 0;
  let rulesReturnFocus = null;

  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const isCurrent = (id) => id === gameId;
  const totalCrown = () => (state ? state.crown.hua + state.crown.sheng + state.crown.dao : 0);
  const isEnraged = () => !!(state && state.boss > 0 && state.boss <= ENRAGE_AT);

  function newState() {
    return {
      round: 1,
      energy: MAX_ENERGY,
      hp: MAX_LANTERN,
      shield: 0,
      zhu: false,
      boss: MAX_BOSS,
      crown: { hua: 0, sheng: 0, dao: 0 },
      used: { hua: false, sheng: false, dao: false },
      next: BOSS_PATTERN[0],
      intentStunned: false,
      over: false,
      stats: { plays: 0, damage: 0, healed: 0, blocked: 0, ults: 0, maxOrbs: 0 }
    };
  }

  /* ============================================================
     音效：全部用 Web Audio 即时合成，不增加任何音频请求
     ============================================================ */
  const sound = { enabled: true, ctx: null, master: null, noise: null, bgm: null };
  try {
    const saved = window.localStorage.getItem("guanhun-sound-v1");
    if (saved === "off") sound.enabled = false;
  } catch (e) { /* 隐私模式下忽略 */ }

  function initAudio() {
    if (!sound.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        sound.ctx = new AC();
        sound.master = sound.ctx.createGain();
        sound.master.gain.value = 0.62;
        sound.master.connect(sound.ctx.destination);
        const len = Math.floor(sound.ctx.sampleRate * 1.2);
        const buf = sound.ctx.createBuffer(1, len, sound.ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        sound.noise = buf;
      } catch (e) {
        sound.ctx = null;
        return;
      }
    }
    if (sound.ctx.state === "suspended") {
      try { sound.ctx.resume().catch(function () {}); } catch (e) { /* ignore */ }
    }
    if (!sound.bgm) {
      sound.bgm = new Audio("assets/bgm.mp3");
      sound.bgm.loop = true;
      sound.bgm.preload = "auto";
      sound.bgm.volume = 0.38;
    }
  }

  function tone(opt) {
    if (!sound.enabled || !sound.ctx || !sound.master) return;
    try {
      const ctx = sound.ctx;
      const t0 = ctx.currentTime + (opt.delay || 0);
      const dur = opt.dur || 0.25;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = opt.type || "sine";
      osc.frequency.setValueAtTime(Math.max(20, opt.freq), t0);
      if (opt.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, opt.slide), t0 + dur);
      const v = Math.max(0.0001, opt.vol || 0.1);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(v, t0 + Math.min(0.025, dur * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(sound.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch (e) { /* 忽略音频节点异常 */ }
  }

  function whoosh(opt) {
    if (!sound.enabled || !sound.ctx || !sound.master || !sound.noise) return;
    try {
      const ctx = sound.ctx;
      const t0 = ctx.currentTime + (opt.delay || 0);
      const dur = opt.dur || 0.3;
      const src = ctx.createBufferSource();
      src.buffer = sound.noise;
      src.loop = true;
      const filt = ctx.createBiquadFilter();
      filt.type = opt.filter || "bandpass";
      filt.Q.value = opt.q || 0.9;
      filt.frequency.setValueAtTime(opt.from || 800, t0);
      filt.frequency.exponentialRampToValueAtTime(opt.to || 2400, t0 + dur);
      const gain = ctx.createGain();
      const v = Math.max(0.0001, opt.vol || 0.08);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(v, t0 + Math.min(0.04, dur * 0.25));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(filt);
      filt.connect(gain);
      gain.connect(sound.master);
      src.start(t0);
      src.stop(t0 + dur + 0.05);
    } catch (e) { /* ignore */ }
  }

  function sfx(name) {
    if (!sound.enabled) return;
    initAudio();
    if (!sound.ctx) return;
    switch (name) {
      case "tap":
        tone({ freq: 600, dur: 0.06, vol: 0.045, type: "triangle", slide: 460 });
        break;
      case "open":
        tone({ freq: 392, dur: 0.9, vol: 0.07, type: "triangle", delay: 0.03 });
        tone({ freq: 587.33, dur: 0.75, vol: 0.045, type: "sine", delay: 0.15 });
        whoosh({ dur: 0.4, from: 500, to: 2800, vol: 0.035 });
        break;
      case "hua":
        [659.25, 783.99, 987.77, 1174.66].forEach(function (f, i) {
          tone({ freq: f, dur: 0.44, vol: 0.055, type: "triangle", delay: i * 0.07 });
          tone({ freq: f * 2, dur: 0.3, vol: 0.018, type: "sine", delay: i * 0.07 + 0.015 });
        });
        whoosh({ dur: 0.42, from: 1600, to: 5200, vol: 0.04, q: 0.8 });
        break;
      case "sheng":
        whoosh({ dur: 0.48, from: 420, to: 2500, vol: 0.1, q: 1.1 });
        [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
          tone({ freq: f, dur: 0.8, vol: 0.046, type: "sine", delay: 0.12 + i * 0.065 });
        });
        break;
      case "dao":
        whoosh({ dur: 0.24, from: 5000, to: 680, vol: 0.12, q: 1.2 });
        tone({ freq: 148, dur: 0.38, vol: 0.19, type: "sine", slide: 46, delay: 0.09 });
        tone({ freq: 1760, dur: 0.5, vol: 0.024, type: "triangle", slide: 880, delay: 0.05 });
        break;
      case "hit":
        whoosh({ dur: 0.13, from: 340, to: 120, vol: 0.06, filter: "lowpass", q: 0.6 });
        tone({ freq: 112, dur: 0.19, vol: 0.09, type: "sine", slide: 56 });
        break;
      case "heal":
        [880, 1174.66, 1567.98].forEach(function (f, i) {
          tone({ freq: f, dur: 0.38, vol: 0.035, type: "sine", delay: i * 0.075 });
        });
        break;
      case "ward":
        [392, 523.25, 659.25].forEach(function (f, i) {
          tone({ freq: f, dur: 0.82, vol: 0.04, type: "sine", delay: i * 0.055 });
        });
        whoosh({ dur: 0.26, from: 1300, to: 4200, vol: 0.035, q: 1.1 });
        break;
      case "charge":
        whoosh({ dur: 0.9, from: 110, to: 360, vol: 0.1, filter: "lowpass", q: 1 });
        tone({ freq: 65, dur: 0.95, vol: 0.075, type: "sine", slide: 46 });
        break;
      case "enemyAttack":
        whoosh({ dur: 0.55, from: 680, to: 110, vol: 0.15, filter: "lowpass", q: 0.7 });
        tone({ freq: 90, dur: 0.55, vol: 0.17, type: "sine", slide: 38 });
        break;
      case "gong":
        [130.81, 196, 261.63, 329.63, 392].forEach(function (f, i) {
          tone({ freq: f, dur: 1.9 - i * 0.15, vol: 0.075 / (1 + i * 0.34), type: i === 0 ? "triangle" : "sine", delay: i * 0.008 });
        });
        whoosh({ dur: 0.7, from: 5200, to: 2400, vol: 0.025, q: 0.8 });
        break;
      case "win":
        [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach(function (f, i) {
          tone({ freq: f, dur: 0.9, vol: 0.055, type: "triangle", delay: i * 0.115 });
        });
        tone({ freq: 261.63, dur: 1.7, vol: 0.045, type: "sine", delay: 0.08 });
        break;
      case "lose":
        [392, 329.63, 261.63, 196].forEach(function (f, i) {
          tone({ freq: f, dur: 0.75, vol: 0.05, type: "sine", delay: i * 0.16 });
        });
        break;
      default:
        break;
    }
  }

  function playBgm(volume, restart) {
    if (!sound.enabled) return;
    initAudio();
    if (!sound.bgm) return;
    try {
      if (restart) sound.bgm.currentTime = 0;
      sound.bgm.volume = typeof volume === "number" ? volume : 0.38;
      const p = sound.bgm.play();
      if (p && p.catch) p.catch(function () {});
    } catch (e) { /* ignore */ }
  }

  function pauseBgm() {
    if (sound.bgm) {
      try { sound.bgm.pause(); } catch (e) { /* ignore */ }
    }
  }

  function syncSoundBtn() {
    btnSound.classList.toggle("off", !sound.enabled);
    btnSound.setAttribute("aria-pressed", sound.enabled ? "true" : "false");
    btnSound.setAttribute("aria-label", sound.enabled ? "关闭声音" : "开启声音");
  }

  function toggleSound() {
    sound.enabled = !sound.enabled;
    try { window.localStorage.setItem("guanhun-sound-v1", sound.enabled ? "on" : "off"); } catch (e) { /* ignore */ }
    syncSoundBtn();
    if (!sound.enabled) {
      pauseBgm();
    } else {
      initAudio();
      sfx("tap");
      if (currentScreen === "game") playBgm(state && state.over ? 0.24 : 0.38, false);
      else if (currentScreen === "result" && screenResult.classList.contains("win")) playBgm(0.22, false);
    }
  }

  /* ============================================================
     粒子特效：canvas 仅负责氛围金尘与技能粒子
     ============================================================ */
  const fx = { ctx: null, canvas: null, w: 0, h: 0, dpr: 1, parts: [], rings: [], dust: [], raf: 0, last: 0 };

  function initFx() {
    fx.canvas = $("fxCanvas");
    if (!fx.canvas) return;
    try { fx.ctx = fx.canvas.getContext("2d"); } catch (e) { fx.ctx = null; }
  }

  function resizeFx() {
    if (!fx.canvas) return;
    const r = arena.getBoundingClientRect();
    if (!r.width || !r.height) return;
    fx.dpr = Math.min(window.devicePixelRatio || 1, 2);
    fx.w = r.width;
    fx.h = r.height;
    fx.canvas.width = Math.round(r.width * fx.dpr);
    fx.canvas.height = Math.round(r.height * fx.dpr);
    if (fx.ctx) fx.ctx.setTransform(fx.dpr, 0, 0, fx.dpr, 0, 0);
    if (!fx.dust.length && fx.w) {
      for (let i = 0; i < 18; i++) {
        fx.dust.push({ x: rand(0, fx.w), y: rand(0, fx.h), vx: rand(-0.06, 0.06), vy: rand(-0.22, -0.05), r: rand(0.5, 1.6), a: rand(0.12, 0.46), ph: rand(0, Math.PI * 2) });
      }
    }
  }

  function startFx() {
    if (reduceMotion || !fx.ctx || fx.raf) return;
    resizeFx();
    fx.last = performance.now();
    fx.raf = requestAnimationFrame(fxLoop);
  }

  function stopFx() {
    if (fx.raf) cancelAnimationFrame(fx.raf);
    fx.raf = 0;
    if (fx.ctx) fx.ctx.clearRect(0, 0, fx.w, fx.h);
  }

  function fxLoop(now) {
    fx.raf = 0;
    if (currentScreen !== "game" || !fx.ctx) return;
    const dt = clamp((now - fx.last) / 16.667, 0.25, 2.4);
    fx.last = now;
    const ctx = fx.ctx;
    ctx.clearRect(0, 0, fx.w, fx.h);

    // 金尘
    for (let i = 0; i < fx.dust.length; i++) {
      const d = fx.dust[i];
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      if (d.y < -4) { d.y = fx.h + 4; d.x = rand(0, fx.w); }
      if (d.x < -4) d.x = fx.w + 4;
      if (d.x > fx.w + 4) d.x = -4;
      const a = d.a * (0.6 + 0.4 * Math.sin(now * 0.0016 + d.ph));
      ctx.globalAlpha = a;
      ctx.fillStyle = "#ffd28a";
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 冲击环
    for (let i = fx.rings.length - 1; i >= 0; i--) {
      const r = fx.rings[i];
      r.rad += r.speed * dt;
      r.life -= dt;
      if (r.life <= 0) { fx.rings.splice(i, 1); continue; }
      const k = r.life / r.maxLife;
      ctx.globalAlpha = k * 0.85;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.line * k + 0.4;
      ctx.beginPath();
      ctx.arc(r.x, r.y, Math.max(0.1, r.rad), 0, Math.PI * 2);
      ctx.stroke();
    }

    // 技能粒子
    for (let i = fx.parts.length - 1; i >= 0; i--) {
      const p = fx.parts[i];
      p.vx *= p.drag;
      p.vy = p.vy * p.drag + p.gy * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      p.life -= dt;
      if (p.life <= 0) { fx.parts.splice(i, 1); continue; }
      const k = p.life / p.maxLife;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.min(1, k * 1.5) * (p.alpha || 1);
      ctx.fillStyle = p.color;
      if (p.kind === "petal") {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.45, p.size * 0.68, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "shard") {
        ctx.beginPath();
        ctx.moveTo(-p.size * 2.1, 0);
        ctx.lineTo(p.size * 0.8, -p.size * 0.34);
        ctx.lineTo(p.size * 2.3, 0);
        ctx.lineTo(p.size * 0.6, p.size * 0.34);
        ctx.closePath();
        ctx.fill();
      } else if (p.kind === "ink") {
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size, p.size * 0.74, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    fx.raf = requestAnimationFrame(fxLoop);
  }

  function addParticle(p) {
    if (reduceMotion || !fx.ctx) return;
    if (fx.parts.length > 260) fx.parts.shift();
    fx.parts.push(p);
  }

  function fxBurst(hero) {
    if (reduceMotion || !fx.ctx) return;
    resizeFx();
    if (!fx.w || !fx.h) return;
    const w = fx.w, h = fx.h, cx = w * 0.5, cy = h * 0.38;
    if (hero === "hua") {
      const colors = ["#ff9bc9", "#ffb3d6", "#ff6fab", "#ffd6e8", "#ffd58b"];
      for (let i = 0; i < 32; i++) {
        const ang = rand(-Math.PI * 0.96, -Math.PI * 0.04);
        const sp = rand(1.4, 5.2);
        const maxLife = rand(38, 82);
        addParticle({ kind: i % 3 === 0 ? "dot" : "petal", x: cx + rand(-30, 30), y: h * rand(0.7, 0.92), vx: Math.cos(ang) * sp + rand(-0.5, 0.5), vy: Math.sin(ang) * sp, gy: 0.045, drag: 0.987, size: rand(2.2, 5), color: colors[i % colors.length], rot: rand(0, 6.3), vr: rand(-0.12, 0.12), life: maxLife, maxLife: maxLife, alpha: rand(0.65, 1) });
      }
      fx.rings.push({ x: cx, y: cy, rad: 26, speed: 3.3, line: 3, life: 36, maxLife: 36, color: "#ffc2dd" });
    } else if (hero === "sheng") {
      const colors = ["#80f6e4", "#b2fff3", "#59dcca", "#e4fff8", "#ffd991"];
      for (let i = 0; i < 30; i++) {
        const ang = rand(0, Math.PI * 2);
        const sp = rand(1.2, 4.3);
        const maxLife = rand(28, 60);
        addParticle({ kind: i % 4 === 0 ? "shard" : "dot", x: cx + rand(-10, 10), y: cy + rand(-10, 10), vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 0.3, gy: 0.012, drag: 0.978, size: rand(1.2, 3.1), color: colors[i % colors.length], rot: ang, vr: rand(-0.02, 0.02), life: maxLife, maxLife: maxLife, alpha: rand(0.65, 1) });
      }
      fx.rings.push({ x: cx, y: cy, rad: 32, speed: 3.8, line: 3.4, life: 38, maxLife: 38, color: "#96fff0" });
      fx.rings.push({ x: cx, y: cy, rad: 18, speed: 2.2, line: 1.6, life: 44, maxLife: 44, color: "#ffe0a0" });
    } else if (hero === "dao") {
      const colors = ["#95ceff", "#b9e1ff", "#6eb5ff", "#eef9ff", "#ffd084"];
      for (let i = 0; i < 34; i++) {
        const fromLeft = i % 3 !== 0;
        const maxLife = rand(24, 50);
        addParticle({ kind: i % 4 === 0 ? "dot" : "shard", x: fromLeft ? rand(-30, w * 0.22) : rand(w * 0.2, w * 0.75), y: rand(h * 0.25, h * 0.82), vx: fromLeft ? rand(5.2, 10.8) : rand(1.5, 5), vy: fromLeft ? rand(-1.2, 1.1) : rand(-3.8, 3.8), gy: 0.012, drag: 0.982, size: rand(1.7, 4.1), color: colors[i % colors.length], rot: rand(-0.4, 0.4), vr: rand(-0.05, 0.05), life: maxLife, maxLife: maxLife, alpha: rand(0.68, 1) });
      }
      fx.rings.push({ x: w * 0.64, y: h * 0.47, rad: 18, speed: 5.6, line: 3.2, life: 30, maxLife: 30, color: "#b5dcff" });
    } else if (hero === "gold") {
      const colors = ["#ffe8a8", "#ffd16f", "#fff7d7", "#ffba57", "#ff9a64"];
      for (let i = 0; i < 48; i++) {
        const ang = rand(0, Math.PI * 2);
        const sp = rand(1.1, 6.5);
        const maxLife = rand(36, 92);
        addParticle({ kind: i % 5 === 0 ? "shard" : "dot", x: cx + rand(-14, 14), y: cy + rand(-14, 14), vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, gy: -0.012, drag: 0.982, size: rand(1.2, 4), color: colors[i % colors.length], rot: ang, vr: rand(-0.09, 0.09), life: maxLife, maxLife: maxLife, alpha: rand(0.65, 1) });
      }
      fx.rings.push({ x: cx, y: cy, rad: 20, speed: 4.8, line: 4, life: 44, maxLife: 44, color: "#ffe9aa" });
      fx.rings.push({ x: cx, y: cy, rad: 8, speed: 2.6, line: 2, life: 58, maxLife: 58, color: "#fff5d5" });
    } else if (hero === "ink") {
      for (let i = 0; i < 26; i++) {
        const maxLife = rand(26, 50);
        addParticle({ kind: "ink", x: rand(0, w), y: rand(-30, h * 0.15), vx: rand(-1.4, 1.4), vy: rand(1.5, 5.2), gy: 0.03, drag: 0.989, size: rand(2.5, 8), color: i % 4 === 0 ? "#e2564e" : "#0b0306", rot: rand(0, 6.3), vr: rand(-0.09, 0.09), life: maxLife, maxLife: maxLife, alpha: rand(0.42, 0.88) });
      }
    }
  }

  /* ============================================================
     渲染
     ============================================================ */
  const PIP_ANGLES = [-130, -90, -50, -10, 30, 70, 110, 150, 190];
  const PIP_HEROES = ["hua", "hua", "hua", "sheng", "sheng", "sheng", "dao", "dao", "dao"];
  const NS = "http://www.w3.org/2000/svg";

  function buildPips() {
    pipsSvg.innerHTML = "";
    const cx = 75, cy = 75, radius = 68.6, arc = 32;
    for (let i = 0; i < 9; i++) {
      const a0 = PIP_ANGLES[i] * Math.PI / 180;
      const a1 = (PIP_ANGLES[i] + arc) * Math.PI / 180;
      const x0 = cx + radius * Math.cos(a0), y0 = cy + radius * Math.sin(a0);
      const x1 = cx + radius * Math.cos(a1), y1 = cy + radius * Math.sin(a1);
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", "M " + x0.toFixed(2) + " " + y0.toFixed(2) + " A " + radius + " " + radius + " 0 0 1 " + x1.toFixed(2) + " " + y1.toFixed(2));
      p.setAttribute("class", "pip " + PIP_HEROES[i]);
      p.dataset.hero = PIP_HEROES[i];
      p.dataset.index = String(i % 3);
      pipsSvg.appendChild(p);
    }
  }

  function intentFor(key, enraged) {
    switch (key) {
      case "charge":
        return { cls: "charge", name: "墨潮蓄势", val: "此手不伤灯 · 下招重击", dmg: 0 };
      case "devour":
        return { cls: "devour", name: "噬冠重击", val: "灯火 −" + (enraged ? 34 : 28) + " · 小生可定", dmg: enraged ? 34 : 28 };
      case "gaze":
        return { cls: "attack", name: "吞灯之视", val: "灯火 −" + (enraged ? 12 : 10), dmg: enraged ? 12 : 10 };
      case "wave":
      default:
        return { cls: "attack", name: "墨浪拍岸", val: "灯火 −" + (enraged ? 20 : 16), dmg: enraged ? 20 : 16 };
    }
  }

  function render() {
    if (!state) return;
    const st = state;
    const enraged = isEnraged();
    const total = totalCrown();

    bossFill.style.width = (st.boss / MAX_BOSS * 100) + "%";
    bossBar.setAttribute("aria-valuenow", String(st.boss));
    bossHpText.textContent = st.boss + " / " + MAX_BOSS;
    arena.classList.toggle("enraged", enraged);
    phaseTag.textContent = st.boss <= 0 ? "已破" : enraged ? "怒涛" : "初澜";
    hudChapter.textContent = enraged ? "第二折 · 怒涛吞冠" : "第一折 · 墨潮压船";

    if (st.intentStunned) {
      intentChip.className = "intent-chip stunned";
      intentKicker.textContent = "下一手 · 已定住";
      intentName.textContent = "重击已定";
      intentVal.textContent = "小生一扇 · 此招落空";
    } else {
      const it = intentFor(st.next, enraged);
      intentChip.className = "intent-chip " + it.cls;
      intentKicker.textContent = "下一手 · 墨潮";
      intentName.textContent = it.name;
      intentVal.textContent = it.val;
    }

    lampFill.style.width = clamp(st.hp, 0, MAX_LANTERN) + "%";
    lampText.textContent = String(Math.max(0, st.hp));
    lampBar.setAttribute("aria-valuenow", String(st.hp));
    lampBar.classList.toggle("low", st.hp <= 30);

    chipShield.textContent = "护盾 " + st.shield;
    chipShield.classList.toggle("dim", st.shield <= 0);
    chipZhu.hidden = !st.zhu;

    pipsSvg.querySelectorAll(".pip").forEach(function (pip) {
      const hero = pip.dataset.hero;
      const idx = Number(pip.dataset.index);
      pip.classList.toggle("lit", st.crown[hero] > idx);
    });
    crownLabel.textContent = "三色灯 · " + total + " / " + MAX_ORBS;
    crownWrap.classList.toggle("ready", total >= MAX_ORBS && st.boss > 0);
    crownZone.classList.toggle("ready", total >= MAX_ORBS && st.boss > 0);

    roundNum.textContent = String(st.round);
    tempoA.classList.toggle("on", st.energy >= 1);
    tempoB.classList.toggle("on", st.energy >= 2);

    Object.keys(HEROES).forEach(function (hero) {
      const card = cardEls[hero];
      const used = !!st.used[hero];
      card.classList.toggle("used", used);
      card.disabled = busy || st.over || st.energy <= 0 || used;
    });

    const ultReady = total >= MAX_ORBS && !st.over;
    btnUlt.disabled = busy || !ultReady;
    ultCount.textContent = total + " / " + MAX_ORBS;
    if (total >= MAX_ORBS) {
      ultSub.textContent = "九灯齐明 · 轻点归冠，请金凤清场";
    } else {
      const orbNames = { hua: "粉灯", sheng: "青灯", dao: "蓝灯" };
      const fullHeroes = Object.keys(orbNames).filter(function (k) { return st.crown[k] >= 3; });
      const needHeroes = Object.keys(orbNames).filter(function (k) { return st.crown[k] < 3; });
      if (fullHeroes.length && needHeroes.length) {
        // 已亮满的颜色不必再攒：直接告诉玩家还缺哪几种灯，避免无效重复出手。
        const fullText = fullHeroes.map(function (k) { return orbNames[k]; }).join("、");
        const needText = needHeroes.map(function (k) { return orbNames[k] + (3 - st.crown[k]) + "盏"; }).join("、");
        ultSub.textContent = fullText + "已满 · 还需" + needText;
      } else if (total >= 6) {
        ultSub.textContent = "只差 " + (MAX_ORBS - total) + " 盏 · 三色灯各亮三盏";
      } else {
        ultSub.textContent = "三色各亮三盏 · 集满九灯请金凤清场";
      }
    }
  }

  function toast(msg, tone, ms) {
    toastEl.textContent = msg;
    toastEl.className = "arena-toast show" + (tone ? " " + tone : "");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("show");
      setTimeout(function () { toastEl.className = "arena-toast"; }, 220);
    }, ms || 1600);
  }

  /* ============================================================
     特写与终幕（可轻点跳过，Promise 统一收口）
     ============================================================ */
  let cutinToken = 0;
  let activeCutin = null;

  function playCutin(hero, id) {
    return new Promise(function (resolve) {
      const token = ++cutinToken;
      const info = HEROES[hero];
      let settled = false;
      let timer = 0;
      const finish = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { cutinVideo.pause(); } catch (e) { /* ignore */ }
        cutin.hidden = true;
        if (activeCutin && activeCutin.token === token) activeCutin = null;
        resolve();
      };
      activeCutin = { token: token, finish: finish };
      cutin.dataset.hero = hero;
      cutinRole.textContent = info.name;
      cutinSkill.textContent = info.skill;
      cutinEffect.textContent = info.effect;
      cutinVideo.poster = info.poster;
      try {
        if (cutinVideo.getAttribute("src") !== info.video) cutinVideo.setAttribute("src", info.video);
        cutinVideo.currentTime = 0;
        const p = cutinVideo.play();
        if (p && p.catch) p.catch(function () { /* 海报仍可展示 */ });
      } catch (e) { /* ignore */ }
      cutin.hidden = false;
      timer = setTimeout(finish, reduceMotion ? 420 : info.ms);
      // 以游戏代号兜底：若已重开，立即收口，后续逻辑会自行退出
      if (!isCurrent(id)) finish();
    });
  }

  function skipCutin() {
    if (activeCutin) activeCutin.finish();
  }

  function cancelCutin() {
    cutinToken++;
    const a = activeCutin;
    activeCutin = null;
    if (a) a.finish();
    cutin.hidden = true;
    try { cutinVideo.pause(); } catch (e) { /* ignore */ }
  }

  let finaleToken = 0;
  let activeFinale = null;

  function playFinale(id, via) {
    return new Promise(function (resolve) {
      const token = ++finaleToken;
      let settled = false;
      let timer = 0;
      const finish = function () {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { finaleVideo.pause(); } catch (e) { /* ignore */ }
        finale.classList.remove("out");
        finale.hidden = true;
        if (activeFinale && activeFinale.token === token) activeFinale = null;
        resolve();
      };
      activeFinale = { token: token, finish: finish };
      finaleKicker.textContent = via === "attack" ? "终幕 · 一刀定潮" : "终幕 · 九火归一";
      finaleTitle.textContent = "三色归冠";
      finaleLine.textContent = via === "attack" ? "三伶同心 · 金凤归位" : "金凤觉醒 · 墨潮尽散";
      finaleVideo.poster = "assets/finale_poster.jpg";
      try {
        finaleVideo.currentTime = 0;
        finaleVideo.playbackRate = 1;
        const p = finaleVideo.play();
        if (p && p.catch) p.catch(function () {});
      } catch (e) { /* ignore */ }
      finale.hidden = false;
      finaleVideo.onended = finish;
      timer = setTimeout(finish, reduceMotion ? 900 : 5900);
      if (!isCurrent(id)) finish();
    });
  }

  function skipFinale() {
    if (activeFinale) activeFinale.finish();
  }

  function cancelFinale() {
    finaleToken++;
    const a = activeFinale;
    activeFinale = null;
    if (a) a.finish();
    finale.hidden = true;
    try { finaleVideo.pause(); finaleVideo.onended = null; } catch (e) { /* ignore */ }
  }

  /* ============================================================
     回合运算
     ============================================================ */
  function dealDamage(amount) {
    const st = state;
    const before = st.boss;
    st.boss = Math.max(0, before - amount);
    const done = before - st.boss;
    st.stats.damage += done;
    return { done: done, enragedNow: before > ENRAGE_AT && st.boss <= ENRAGE_AT && st.boss > 0 };
  }

  function addPip(hero) {
    const before = state.crown[hero];
    state.crown[hero] = Math.min(3, before + 1);
    state.stats.maxOrbs = Math.max(state.stats.maxOrbs, totalCrown());
    return state.crown[hero] > before;
  }

  function applyHeroAction(hero) {
    const st = state;
    const bits = [];
    let enragedNow = false;

    if (hero === "hua") {
      const r = dealDamage(4);
      enragedNow = enragedNow || r.enragedNow;
      const beforeHp = st.hp;
      st.hp = Math.min(MAX_LANTERN, st.hp + 10);
      const healed = st.hp - beforeHp;
      st.stats.healed += healed;
      st.zhu = true;
      const pipGain = addPip("hua");
      fxBurst("hua");
      sfx("heal");
      tone({ freq: 120, dur: 0.15, vol: 0.07, type: "sine", slide: 58 });
      bits.push("花旦 · 袖卷星河", "墨潮 −" + r.done, healed > 0 ? "灯火 +" + healed : "灯火已满", "留一缕珠光");
      if (totalCrown() >= MAX_ORBS) bits.push("三色齐明！");
      else if (!pipGain) bits.push("粉灯已满");
      if (enragedNow) { bits.push("墨潮怒涛！"); sfx("charge"); }
      toast(bits.join(" · "), "hua", 2050);
    } else if (hero === "sheng") {
      const r = dealDamage(5);
      enragedNow = enragedNow || r.enragedNow;
      const beforeShield = st.shield;
      st.shield = Math.min(MAX_SHIELD, st.shield + 12);
      const added = st.shield - beforeShield;
      let stunnedNow = false;
      if (st.next === "devour" && !st.intentStunned) {
        st.intentStunned = true;
        stunnedNow = true;
      }
      const pipGain = addPip("sheng");
      fxBurst("sheng");
      sfx("ward");
      tone({ freq: 118, dur: 0.14, vol: 0.06, type: "sine", slide: 62 });
      bits.push("小生 · 扇开山河", "墨潮 −" + r.done, added > 0 ? "护盾 +" + added : "护盾已满");
      if (stunnedNow) { bits.push("扇定『噬冠重击』！"); fxBurst("gold"); }
      if (totalCrown() >= MAX_ORBS) bits.push("三色齐明！");
      else if (!pipGain) bits.push("青灯已满");
      if (enragedNow) { bits.push("墨潮怒涛！"); sfx("charge"); }
      toast(bits.join(" · "), "teal", stunnedNow ? 2350 : 1950);
    } else if (hero === "dao") {
      const first = dealDamage(14);
      let total = first.done;
      enragedNow = enragedNow || first.enragedNow;
      let consumed = false;
      if (st.zhu) {
        const bonus = dealDamage(10);
        total += bonus.done;
        enragedNow = enragedNow || bonus.enragedNow;
        st.zhu = false;
        consumed = true;
      }
      const pipGain = addPip("dao");
      fxBurst("dao");
      sfx("hit");
      tone({ freq: 148, dur: 0.3, vol: 0.14, type: "sine", slide: 48, delay: 0.015 });
      bits.push(consumed ? "刀马旦 · 借珠光一刀两断" : "刀马旦 · 一刀开天", "墨潮 −" + total);
      if (totalCrown() >= MAX_ORBS) bits.push("三色齐明！");
      else if (!pipGain) bits.push("蓝灯已满");
      if (enragedNow) { bits.push("墨潮怒涛！"); sfx("charge"); }
      toast(bits.join(" · "), "dao", 2000);
    }
    render();
  }

  function playCard(hero) {
    if (busy || !state || state.over || state.energy <= 0 || state.used[hero]) return;
    initAudio();
    const id = gameId;
    busy = true;
    state.used[hero] = true;
    state.energy = Math.max(0, state.energy - 1);
    state.stats.plays++;
    sfx(hero);
    render();
    runPlayerAction(hero, id).catch(function (err) { handleError(err, id); });
  }

  async function runPlayerAction(hero, id) {
    await playCutin(hero, id);
    if (!isCurrent(id) || state.over) return;
    applyHeroAction(hero);
    await wait(reduceMotion ? 100 : 520);
    if (!isCurrent(id)) return;
    if (state.boss <= 0) {
      await victoryByAttack(id);
      return;
    }
    if (state.energy <= 0) {
      await enemyPhase(id);
      if (!isCurrent(id)) return;
      return;
    }
    busy = false;
    render();
  }

  async function enemyPhase(id) {
    if (!isCurrent(id) || state.over) return;
    busy = true;
    render();
    await wait(reduceMotion ? 80 : 380);
    if (!isCurrent(id) || state.over) return;

    if (state.intentStunned) {
      tone({ freq: 660, dur: 0.6, vol: 0.045, type: "sine", slide: 880 });
      toast("小生扇定『噬冠重击』——此手落空，灯火无损！", "teal", 1800);
      await wait(reduceMotion ? 140 : 780);
      if (!isCurrent(id)) return;
    } else {
      const intent = intentFor(state.next, isEnraged());
      if (intent.dmg > 0) {
        const raw = intent.dmg;
        const absorbed = Math.min(state.shield, raw);
        state.shield -= absorbed;
        state.stats.blocked += absorbed;
        const actual = Math.max(0, raw - absorbed);
        state.hp = Math.max(0, state.hp - actual);
        render();
        arena.classList.remove("shake");
        void arena.offsetWidth;
        arena.classList.add("shake");
        fxBurst("ink");
        sfx("enemyAttack");
        if (absorbed > 0) {
          tone({ freq: 880, dur: 0.25, vol: 0.04, type: "triangle", slide: 1320, delay: 0.02 });
          toast("墨潮 · " + intent.name + "：护盾挡下 " + absorbed + (actual > 0 ? "，灯火 −" + actual : "，灯火无损！"), actual > 0 ? "red" : "teal", 1900);
        } else {
          toast("墨潮 · " + intent.name + "：灯火 −" + actual, "red", 1800);
        }
        await wait(reduceMotion ? 140 : 860);
        if (!isCurrent(id)) return;
        arena.classList.remove("shake");
        if (state.hp <= 0) {
          finishLose(id, "lamp");
          return;
        }
      } else {
        sfx("charge");
        toast("墨潮正在蓄势……此手不伤灯，下一手是重击！", "gold", 1900);
        await wait(reduceMotion ? 140 : 780);
        if (!isCurrent(id)) return;
      }
    }

    if (state.round >= MAX_ROUNDS) {
      finishLose(id, "time");
      return;
    }

    state.round++;
    state.energy = MAX_ENERGY;
    state.used = { hua: false, sheng: false, dao: false };
    state.intentStunned = false;
    state.next = BOSS_PATTERN[(state.round - 1) % BOSS_PATTERN.length];
    busy = false;
    render();

    const hint = intentFor(state.next, isEnraged());
    if (hint.cls === "charge") {
      toast("墨潮蓄势，此手不伤灯；重击将至，留韵给小生！", "gold", 2450);
    } else if (hint.cls === "devour") {
      toast("重击将至：出小生，一扇定住『噬冠重击』！", "red", 2450);
    }
  }

  async function onUltimate() {
    if (busy || !state || state.over || totalCrown() < MAX_ORBS) return;
    initAudio();
    const id = gameId;
    busy = true;
    state.stats.ults++;
    // 先保留满环的九灯，让它在归冠的一瞬保持最盛的光；收幕后或续战时再归还三色。
    const r = dealDamage(ULT_DAMAGE);
    sfx("gong");
    fxBurst("gold");
    arena.classList.remove("shake");
    void arena.offsetWidth;
    arena.classList.add("shake");
    render();
    toast("九火归一 · 三色归冠！墨潮 −" + r.done, "gold", 1700);
    try {
      await wait(reduceMotion ? 80 : 1150);
      arena.classList.remove("shake");
      if (!isCurrent(id)) return;
      if (state.boss <= 0) {
        state.over = true;
        busy = true;
        render();
        await playFinale(id, "ult");
        if (!isCurrent(id)) return;
        showResult(true, "ult");
      } else {
        state.crown = { hua: 0, sheng: 0, dao: 0 };
        busy = false;
        render();
        toast("墨潮受创未散！再聚九灯，可再请金凤归冠。", "gold", 2300);
      }
    } catch (err) {
      handleError(err, id);
    }
  }

  async function victoryByAttack(id) {
    if (!isCurrent(id)) return;
    state.over = true;
    state.crown = { hua: 3, sheng: 3, dao: 3 };
    state.stats.maxOrbs = MAX_ORBS;
    busy = true;
    render();
    sfx("gong");
    fxBurst("gold");
    toast("墨潮溃散！三伶同心，金凤归位。", "gold", 1800);
    await wait(reduceMotion ? 100 : 780);
    if (!isCurrent(id)) return;
    await playFinale(id, "attack");
    if (!isCurrent(id)) return;
    showResult(true, "attack");
  }

  function finishLose(id, reason) {
    if (!isCurrent(id) || state.over) return;
    state.over = true;
    busy = true;
    render();
    showResult(false, reason);
  }

  /* ============================================================
     流程与页面切换
     ============================================================ */
  function setScreen(name) {
    currentScreen = name;
    screenTitle.hidden = name !== "title";
    screenGame.hidden = name !== "game";
    screenResult.hidden = name !== "result";
    if (name === "game") startFx(); else stopFx();
  }

  function showResult(win, detail) {
    state.over = true;
    busy = true;
    lastResult = { win: win, detail: detail };
    screenResult.classList.toggle("win", win);
    screenResult.classList.toggle("lose", !win);
    setScreen("result");
    if (win) {
      state.stats.maxOrbs = MAX_ORBS;
      resultKicker.textContent = detail === "attack" ? "终幕 · 一刀定潮" : "终幕 · 九火归一";
      resultTitle.textContent = "三色归冠";
      resultSub.textContent = state.hp >= 65
        ? "三伶同心，金凤归位。红船灯火未熄。"
        : "三伶同心，金凤归位。这一夜，冠魂重燃。";
      resultSeal.textContent = state.hp >= 65 ? "上上签" : state.hp >= 35 ? "上签" : "好签";
      statLabels[0].textContent = "回合";
      statLabels[1].textContent = "余灯";
      statLabels[2].textContent = "三色灯";
      statVals[0].textContent = String(state.round);
      statVals[1].textContent = String(state.hp);
      statVals[2].textContent = "9 / 9";
      try {
        endingVideo.currentTime = 0;
        endingVideo.muted = true;
        endingVideo.playbackRate = 1;
        const p = endingVideo.play();
        if (p && p.catch) p.catch(function () {});
      } catch (e) { /* 没有视频时仍有渐变背景 */ }
      playBgm(0.22, false);
      sfx("win");
    } else {
      try { endingVideo.pause(); } catch (e) { /* ignore */ }
      pauseBgm();
      resultKicker.textContent = "墨潮未退";
      resultTitle.textContent = detail === "time" ? "灯火待明" : "曲终灯暗";
      resultSub.textContent = detail === "time"
        ? "八回合已尽，墨潮未散。快些聚齐九灯，再请金凤。"
        : "红船灯火已尽，冠影没入墨潮。再开一台，让三色重燃。";
      resultSeal.textContent = "再战签";
      statLabels[0].textContent = "回合";
      statLabels[1].textContent = "余灯";
      statLabels[2].textContent = "三色灯";
      statVals[0].textContent = String(state.round);
      statVals[1].textContent = String(Math.max(0, state.hp));
      statVals[2].textContent = state.stats.maxOrbs + " / " + MAX_ORBS;
      sfx("lose");
    }
  }

  let lastResult = null;

  function startGame() {
    gameId++;
    const id = gameId;
    cancelCutin();
    cancelFinale();
    clearTimeout(toastTimer);
    toastEl.className = "arena-toast";
    toastEl.textContent = "";
    rulesModal.hidden = true;
    arena.classList.remove("shake", "danger", "enraged");
    try { endingVideo.pause(); endingVideo.currentTime = 0; } catch (e) { /* ignore */ }
    state = newState();
    lastResult = null;
    busy = true;
    initAudio();
    setScreen("game");
    resizeFx();
    render();
    sfx("open");
    if (sound.enabled) playBgm(0.38, true);
    setTimeout(function () {
      if (!isCurrent(id) || !state || state.over) return;
      busy = false;
      render();
      toast("每回合择二出手 · 三色灯各亮三盏，即可归冠", "gold", 3400);
    }, reduceMotion ? 80 : 520);
  }

  function showTitle() {
    gameId++;
    cancelCutin();
    cancelFinale();
    clearTimeout(toastTimer);
    rulesModal.hidden = true;
    state = null;
    busy = false;
    lastResult = null;
    pauseBgm();
    try { endingVideo.pause(); endingVideo.currentTime = 0; } catch (e) { /* ignore */ }
    arena.classList.remove("shake", "danger", "enraged");
    setScreen("title");
    sfx("tap");
  }

  /* ---------------- 规则弹层 ---------------- */
  function openRules() {
    rulesReturnFocus = document.activeElement;
    rulesModal.hidden = false;
    sfx("tap");
    setTimeout(function () { $("rulesCta").focus({ preventScroll: true }); }, 30);
  }

  function closeRules() {
    if (rulesModal.hidden) return;
    rulesModal.hidden = true;
    sfx("tap");
    if (rulesReturnFocus && typeof rulesReturnFocus.focus === "function") {
      try { rulesReturnFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
    rulesReturnFocus = null;
  }

  function handleError(err, id) {
    if (window.console && console.error) console.error("[冠魂] 演出中断：", err);
    if (!isCurrent(id)) return;
    cancelCutin();
    cancelFinale();
    arena.classList.remove("shake");
    busy = !!(state && state.over);
    if (state && !state.over) {
      render();
      toast("戏台稍有停顿，请再点一次手牌。", "red", 2200);
    }
  }

  /* ---------------- 事件绑定 ---------------- */
  function bind() {
    $("btnStart").addEventListener("click", function () { initAudio(); sfx("tap"); startGame(); });
    $("btnTitleRules").addEventListener("click", openRules);
    $("btnHelp").addEventListener("click", openRules);
    $("rulesClose").addEventListener("click", closeRules);
    $("rulesCta").addEventListener("click", closeRules);
    rulesModal.addEventListener("click", function (e) { if (e.target === rulesModal) closeRules(); });
    btnSound.addEventListener("click", toggleSound);
    Object.keys(HEROES).forEach(function (hero) {
      cardEls[hero].addEventListener("click", function () { playCard(hero); });
    });
    btnUlt.addEventListener("click", onUltimate);
    btnAgain.addEventListener("click", function () { initAudio(); sfx("tap"); startGame(); });
    $("btnHome").addEventListener("click", showTitle);
    cutin.addEventListener("click", skipCutin);
    finale.addEventListener("click", skipFinale);
    endingVideo.addEventListener("error", function () { endingVideo.style.display = "none"; });
    window.addEventListener("resize", function () { if (currentScreen === "game") resizeFx(); });
    window.addEventListener("orientationchange", function () {
      setTimeout(function () { if (currentScreen === "game") resizeFx(); }, 220);
    });
    document.addEventListener("keydown", function (e) {
      if (!rulesModal.hidden) {
        if (e.key === "Escape") { e.preventDefault(); closeRules(); }
        return;
      }
      if (activeCutin && (e.key === "Enter" || e.key === " " || e.key === "Escape")) {
        e.preventDefault();
        skipCutin();
        return;
      }
      if (activeFinale && (e.key === "Enter" || e.key === " " || e.key === "Escape")) {
        e.preventDefault();
        skipFinale();
      }
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) {
        pauseBgm();
      } else if (sound.enabled && currentScreen !== "title" && state && (!state.over || screenResult.classList.contains("win"))) {
        playBgm(state.over ? 0.22 : 0.38, false);
      }
    });
  }

  /* ---------------- 启动 ---------------- */
  function init() {
    buildPips();
    initFx();
    bind();
    syncSoundBtn();
    setScreen("title");
  }

  init();
})();
