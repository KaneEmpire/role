/* Rolê: screen, controls, saving and counting. Rules live in logic.js. */
(function () {
  'use strict';
  var L = window.RoleLogic;
  var SITE = window.ROLE_SITE || {};
  var KEY = 'role-save-v1';
  var host = location.hostname;
  var isLocal = host === 'localhost' || host === '127.0.0.1' || host === '' || location.protocol === 'file:';
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- counting (same free service as Fofoca do Dia; no cookie, no personal data) ---------- */
  var COUNT_URL = 'https://abacus.jasoncameron.dev/hit/';
  var events = [];
  if (isLocal) window.__roleEvents = events;
  function hit(key) {
    var ns = (SITE.counter || {}).abacus;
    if (isLocal) { events.push(key); return; }
    if (!ns || !/^[a-z0-9-]+$/.test(ns) || !/^[a-z0-9-]+$/.test(key)) return;
    try { fetch(COUNT_URL + ns + '/' + key, { keepalive: true, cache: 'no-store' }).catch(function () {}); } catch (e) {}
  }
  function brDate(t) { return new Date(t - 3 * 3600 * 1000).toISOString().slice(0, 10); } // Brasília, UTC-3
  function daysBetween(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); }

  /* ---------- save / load ---------- */
  var meta = { first: null, lastPlay: null, ret1: false, ret7: false };
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var d = JSON.parse(raw);
      if (d && d.meta) meta = d.meta;
      return d && d.state && d.state.v === 1 ? d.state : null;
    } catch (e) { return null; }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ state: S, meta: meta })); } catch (e) {}
  }
  function notePlay() {
    var today = brDate(Date.now());
    if (meta.lastPlay === today) return;
    if (!meta.first) { meta.first = today; hit('new-' + today); }
    else {
      var gap = daysBetween(meta.first, today);
      if (!meta.ret1 && gap >= 1 && gap <= 6) { meta.ret1 = true; hit('ret1-' + today); }
      if (!meta.ret7 && gap >= 7 && gap <= 13) { meta.ret7 = true; hit('ret7-' + today); }
    }
    meta.lastPlay = today;
    hit('play-' + today);
    save();
  }

  /* ---------- art: final PNGs if present, drawn placeholders if not ---------- */
  var IMG = {};
  ['capoeirista', 'sagui-ladrao', 'pombo-brigao', 'barata-voadora', 'assaltante', 'chefe-arrastao', 'fundo-copacabana', 'quiosque'].forEach(function (id) {
    var im = new Image();
    im.onload = function () { IMG[id] = im; };
    im.src = (SITE.artDir || 'art/game/') + id + '.png';
  });

  /* ---------- state ---------- */
  var S = load();
  var fresh = !S;
  if (!S) S = L.newState(Date.now());
  var summary = L.catchUp(S, Date.now());
  S.events = [];
  save();

  /* ---------- drawing ---------- */
  var cv = $('stage'), cx = cv.getContext('2d');
  var W = cv.width, H = cv.height, GROUND = 430;
  var fx = [];        // floating hit words
  var anim = { kick: 0, hurt: 0, ko: 0 };
  var t0 = performance.now();

  function outline(w) { cx.lineWidth = w || 5; cx.strokeStyle = '#2C2C2A'; cx.lineJoin = 'round'; cx.lineCap = 'round'; }
  function blob(x, y, r, fill) { cx.beginPath(); cx.arc(x, y, r, 0, Math.PI * 2); cx.fillStyle = fill; cx.fill(); outline(); cx.stroke(); }
  function rect(x, y, w, h, fill, r) {
    cx.beginPath();
    if (cx.roundRect) cx.roundRect(x, y, w, h, r || 8); else cx.rect(x, y, w, h);
    cx.fillStyle = fill; cx.fill(); outline(); cx.stroke();
  }

  function drawBackground(t) {
    if (IMG['fundo-copacabana']) { cx.drawImage(IMG['fundo-copacabana'], 0, 0, W, H); return; }
    cx.fillStyle = '#85B7EB'; cx.fillRect(0, 0, W, H);
    blob(620, 80, 38, '#FAC775');
    // clouds drift
    var cl = (t / 60) % (W + 200);
    [[120, 70], [400, 110], [650, 50]].forEach(function (c) {
      var x = ((c[0] + cl) % (W + 200)) - 100;
      cx.fillStyle = '#fff'; cx.beginPath(); cx.ellipse(x, c[1], 50, 18, 0, 0, Math.PI * 2); cx.fill();
    });
    // hills, with the sugarloaf-shaped peak and a tiny generic statue silhouette far away
    cx.beginPath(); cx.moveTo(0, 300); cx.lineTo(60, 230); cx.lineTo(110, 250); cx.lineTo(160, 190); cx.lineTo(230, 300); cx.closePath();
    cx.fillStyle = '#639922'; cx.fill(); outline(4); cx.stroke();
    cx.strokeStyle = '#2C2C2A'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(160, 190); cx.lineTo(160, 178); cx.moveTo(154, 183); cx.lineTo(166, 183); cx.stroke();
    cx.beginPath(); cx.moveTo(470, 300); cx.bezierCurveTo(480, 170, 530, 150, 548, 175); cx.bezierCurveTo(565, 200, 575, 260, 590, 300); cx.closePath();
    cx.fillStyle = '#3B6D11'; cx.fill(); outline(4); cx.stroke();
    cx.beginPath(); cx.moveTo(390, 300); cx.quadraticCurveTo(410, 240, 430, 300); cx.closePath(); cx.fillStyle = '#27500A'; cx.fill(); outline(4); cx.stroke();
    // buildings
    for (var b = 0; b < 9; b++) { var bx = 230 + b * 26, bh = 40 + (b * 37) % 50; rect(bx, 300 - bh, 24, bh, b % 2 ? '#F1EFE8' : '#D3D1C7', 2); }
    // sea with moving waves
    cx.fillStyle = '#1D9E75'; cx.fillRect(0, 300, W, 70); outline(4); cx.beginPath(); cx.moveTo(0, 300); cx.lineTo(W, 300); cx.stroke();
    cx.strokeStyle = '#E1F5EE'; cx.lineWidth = 3; cx.beginPath();
    var off = (t / 25) % 60;
    for (var x = -60; x < W + 60; x += 60) { cx.moveTo(x + off, 330); cx.quadraticCurveTo(x + off + 15, 322, x + off + 30, 330); cx.quadraticCurveTo(x + off + 45, 338, x + off + 60, 330); }
    cx.stroke();
    // sand
    cx.fillStyle = '#FAEEDA'; cx.fillRect(0, 370, W, H - 370); outline(4); cx.beginPath(); cx.moveTo(0, 370); cx.lineTo(W, 370); cx.stroke();
    // wave promenade, stylised
    cx.fillStyle = '#fff'; cx.fillRect(0, 490, W, 70);
    cx.strokeStyle = '#2C2C2A'; cx.lineWidth = 7; cx.beginPath();
    for (var px = 0; px < W; px += 80) { cx.moveTo(px, 525); cx.quadraticCurveTo(px + 20, 505, px + 40, 525); cx.quadraticCurveTo(px + 60, 545, px + 80, 525); }
    cx.stroke();
    outline(4); cx.beginPath(); cx.moveTo(0, 490); cx.lineTo(W, 490); cx.stroke();
  }

  function drawHero(t) {
    var x = 190, bob = Math.sin(t / 180) * 6, kick = anim.kick, ko = S.faintLeft > 0;
    if (IMG.capoeirista) {
      cx.save(); if (ko) { cx.translate(x, GROUND); cx.rotate(-Math.PI / 2); cx.translate(-x, -GROUND); }
      var ih = 230, iw = ih * IMG.capoeirista.width / IMG.capoeirista.height; cx.drawImage(IMG.capoeirista, x - iw / 2 + kick * 12, GROUND - ih + bob, iw, ih); cx.restore(); return;
    }
    cx.save();
    if (ko) { cx.translate(x, GROUND); cx.rotate(-Math.PI / 2); cx.translate(-x, -GROUND); }
    var y = GROUND + bob;
    // legs (one kicks)
    outline(9);
    cx.beginPath(); cx.moveTo(x - 6, y - 70); cx.lineTo(x - 30, y); cx.stroke();
    var kx = x + 20 + kick * 70, ky = y - 10 - kick * 70;
    cx.beginPath(); cx.moveTo(x + 6, y - 70); cx.lineTo(kx, ky); cx.stroke();
    // pants
    rect(x - 22, y - 95, 44, 32, '#FFFFFF', 8);
    rect(x - 24, y - 100, 48, 9, ['#D3D1C7', '#FAC775', '#EF9F27', '#378ADD', '#639922', '#7F77DD'][S.cord], 3);
    // torso
    rect(x - 20, y - 150, 40, 52, ['#E24B4A', '#F0997B', '#5DCAA5', '#85B7EB', '#444441'][S.abada], 10);
    // arms
    outline(8); cx.beginPath(); cx.moveTo(x - 16, y - 140); cx.lineTo(x - 44, y - 112 - kick * 20); cx.moveTo(x + 16, y - 140); cx.lineTo(x + 40, y - 160 + kick * 30); cx.stroke();
    // head
    blob(x, y - 175, 24, '#BA7517');
    cx.fillStyle = '#2C2C2A'; cx.beginPath(); cx.arc(x + 8, y - 178, 3.5, 0, Math.PI * 2); cx.fill();
    cx.lineWidth = 3; cx.beginPath(); cx.arc(x + 6, y - 168, 8, 0.2, 1.4); cx.stroke();
    cx.restore();
  }

  var ENEMY_LOOK = {
    'sagui-ladrao': { body: '#888780', head: '#B4B2A9', size: 0.6 },
    'pombo-brigao': { body: '#B4B2A9', head: '#888780', size: 0.7 },
    'barata-voadora': { body: '#854F0B', head: '#633806', size: 0.75, fly: true },
    'assaltante': { body: '#5F5E5A', head: '#F0997B', size: 1 },
    'chefe-arrastao': { body: '#D4537E', head: '#D85A30', size: 1.45 }
  };

  function drawEnemy(t) {
    var e = S.enemy; if (!e) return;
    var look = ENEMY_LOOK[e.id], s = look.size, x = 520 + anim.hurt * 18, y = GROUND;
    if (look.fly) y -= 90 + Math.sin(t / 120) * 14;
    if (IMG[e.id]) {
      var h = (e.id === 'assaltante' || e.id === 'chefe-arrastao') ? 230 * s : 150 * s, w = h * IMG[e.id].width / IMG[e.id].height;
      cx.save(); if (e.viral) { cx.shadowColor = '#FAC775'; cx.shadowBlur = 30; }
      cx.drawImage(IMG[e.id], x - w / 2, y - h, w, h); cx.restore();
    } else if (e.id === 'assaltante' || e.id === 'chefe-arrastao') {
      outline(9 * s); cx.beginPath(); cx.moveTo(x - 10 * s, y - 70 * s); cx.lineTo(x - 18 * s, y); cx.moveTo(x + 10 * s, y - 70 * s); cx.lineTo(x + 18 * s, y); cx.stroke();
      rect(x - 26 * s, y - 100 * s, 52 * s, 34 * s, e.id === 'chefe-arrastao' ? '#FAC775' : '#378ADD', 8);
      rect(x - 24 * s, y - 155 * s, 48 * s, 58 * s, e.viral ? '#FAC775' : look.body, 10);
      if (e.id === 'chefe-arrastao') { cx.strokeStyle = '#EF9F27'; cx.lineWidth = 5; cx.beginPath(); cx.arc(x, y - 150 * s, 16 * s, 0.2, Math.PI - 0.2); cx.stroke(); }
      blob(x, y - 180 * s, 24 * s, look.head);
      rect(x - 22 * s, y - 202 * s, 44 * s, 10 * s, '#2C2C2A', 3);
      if (e.id === 'chefe-arrastao') rect(x - 18 * s, y - 186 * s, 36 * s, 9 * s, '#2C2C2A', 4);
    } else {
      blob(x, y - 50 * s, 50 * s, e.viral ? '#FAC775' : look.body);
      blob(x - 40 * s, y - 95 * s, 28 * s, e.viral ? '#EF9F27' : look.head);
      cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(x - 48 * s, y - 100 * s, 7 * s, 0, Math.PI * 2); cx.fill();
      cx.fillStyle = '#2C2C2A'; cx.beginPath(); cx.arc(x - 50 * s, y - 100 * s, 3.5 * s, 0, Math.PI * 2); cx.fill();
      outline(4); cx.beginPath(); cx.moveTo(x - 60 * s, y - 112 * s); cx.lineTo(x - 40 * s, y - 106 * s); cx.stroke();
      if (look.fly) { cx.fillStyle = 'rgba(255,255,255,.7)'; cx.beginPath(); cx.ellipse(x + 10 * s, y - 100 * s, 45 * s, 18 * s, -0.5 + Math.sin(t / 40) * 0.3, 0, Math.PI * 2); cx.fill(); outline(3); cx.stroke(); }
    }
    // enemy health bar and name
    var bw = 150, bx = 520 - bw / 2, by = 120;
    rect(bx, by, bw, 14, '#F1EFE8', 6);
    cx.fillStyle = e.viral ? '#EF9F27' : '#E24B4A'; cx.fillRect(bx + 2, by + 2, Math.max(0, (bw - 4) * e.hp / e.maxHp), 10);
    cx.fillStyle = '#2C2C2A'; cx.font = 'bold 20px system-ui'; cx.textAlign = 'center';
    cx.fillText((e.viral ? 'VIRAL · ' : '') + L.ENEMIES[e.id].name, 520, by - 8);
  }

  function drawFx(dt) {
    for (var i = fx.length - 1; i >= 0; i--) {
      var f = fx[i]; f.life -= dt; f.y -= dt * 0.05;
      if (f.life <= 0) { fx.splice(i, 1); continue; }
      cx.save(); cx.translate(f.x, f.y); cx.rotate(f.rot);
      cx.font = '900 ' + f.size + 'px system-ui'; cx.textAlign = 'center';
      cx.lineWidth = 8; cx.strokeStyle = '#2C2C2A'; cx.strokeText(f.text, 0, 0);
      cx.fillStyle = f.color; cx.fillText(f.text, 0, 0); cx.restore();
    }
  }
  function pop(text, color, size, x, y) { fx.push({ text: text, color: color || '#FAC775', size: size || 42, x: x || 430, y: y || 230, rot: (Math.random() - 0.5) * 0.5, life: 900 }); }

  function drawStatus() {
    if (S.hunting && S.pique > 0) return;
    cx.fillStyle = 'rgba(255,255,255,.85)'; rect(W / 2 - 200, 180, 400, 70, 'rgba(255,255,255,.92)', 14);
    cx.fillStyle = '#2C2C2A'; cx.font = 'bold 24px system-ui'; cx.textAlign = 'center';
    cx.fillText(S.pique <= 0 ? 'Sem pique: descansando na sombra' : 'Rolê pausado', W / 2, 223);
  }

  var lastFrame = performance.now();
  function frame(now) {
    var dt = now - lastFrame; lastFrame = now;
    anim.kick = Math.max(0, anim.kick - dt / 250);
    anim.hurt = Math.max(0, anim.hurt - dt / 300);
    var t = now - t0;
    cx.clearRect(0, 0, W, H);
    drawBackground(t);
    drawEnemy(t);
    drawHero(t);
    drawFx(dt);
    drawStatus();
    requestAnimationFrame(frame);
  }

  /* ---------- live loop ---------- */
  var WORDS = ['PÁ!', 'TUM!', 'VAPT!', 'POW!', 'TOMA!', 'CRÁS!'];
  function handleEvents() {
    var evs = S.events.splice(0);
    evs.forEach(function (ev) {
      if (ev.kind === 'kill') { if (Math.random() < 0.25) tv('kill'); }
      else if (ev.kind === 'viral') { tv('viral'); pop('VIRAL!', '#FAC775', 54, 520, 90); }
      else if (ev.kind === 'boss') { tv('boss'); pop('ARRASTÃO!', '#E24B4A', 50, 360, 160); }
      else if (ev.kind === 'bossWin') { tv('bossWin'); pop('VITÓRIA!', '#97C459', 60, 360, 200); hit('boss-win'); }
      else if (ev.kind === 'faint') { tv('faint'); }
      else if (ev.kind === 'level') { tv('level'); pop('NÍVEL ' + ev.extra + '!', '#AFA9EC', 48, 190, 160); }
      else if (ev.kind === 'tired') { tv('tired'); }
      else if (ev.kind === 'mate') { pop('GLUB!', '#5DCAA5', 34, 190, 210); }
    });
  }
  function tv(kind) { $('tvLine').textContent = '"' + L.line(kind, Math.random()) + '"'; }

  var lastSave = 0;
  function liveTick() {
    var before = S.enemy ? S.enemy.hp : null, beforeHp = S.hp;
    var r = L.catchUp(S, Date.now());
    if (!r) return;
    if (r.secs > 60) showSummary(r, true);
    if (S.hunting && S.lastHit && before !== null) {
      anim.kick = 1; anim.hurt = 1;
      pop(S.lastHit.crit ? 'CRÍTICO!' : WORDS[Math.floor(Math.random() * WORDS.length)], S.lastHit.crit ? '#F09595' : '#FAC775', S.lastHit.crit ? 50 : 40);
    }
    S.lastHit = null;
    handleEvents();
    renderHud();
    if (current === 'quiosque' || current === 'loja' || current === 'mochila') renderPanel();
    if (Date.now() - lastSave > 5000) { save(); lastSave = Date.now(); }
  }

  /* ---------- HUD ---------- */
  function fmt(n) { return Math.floor(n).toLocaleString('pt-BR'); }
  function hm(min) { var h = Math.floor(min / 60), m = Math.floor(min % 60); return h + 'h' + (m < 10 ? '0' : '') + m; }
  function renderHud() {
    $('grana').textContent = fmt(S.grana);
    $('lvlTxt').textContent = 'Nível ' + S.level + ' · Capoeirista';
    $('areaTxt').textContent = 'Copacabana · ' + L.DIFFS[S.diff].name;
    $('xpBar').style.width = Math.min(100, 100 * S.xp / L.xpToNext(S.level)) + '%';
    $('hpTxt').textContent = fmt(S.hp) + '/' + fmt(L.maxHp(S));
    $('hpBar').style.width = (100 * S.hp / L.maxHp(S)) + '%';
    $('piqueTxt').textContent = hm(S.pique);
    $('piqueBar').style.width = (100 * S.pique / L.PIQUE_MAX) + '%';
    $('bossTxt').textContent = S.enemy && S.enemy.boss ? 'O CHEFE DO ARRASTÃO ESTÁ AQUI!' : 'Arrastão chegando: ' + Math.round(100 * S.bossMeter / L.BOSS_KILLS) + '%';
    $('bossBar').style.width = (100 * S.bossMeter / L.BOSS_KILLS) + '%';
    $('mateTxt').textContent = 'Mate Tigrão: ' + S.mates;
    $('loot').textContent = 'Loot: ' + (S.lastLoot || 'nada ainda.');
    $('btnRole').textContent = S.hunting ? 'Pausar o rolê' : (S.pique > 0 ? 'Voltar pro rolê' : 'Sem pique');
  }

  /* ---------- panels ---------- */
  var current = 'role';
  function btn(label, act, cls) { return '<button class="btn ' + (cls || '') + '" data-act="' + act + '">' + label + '</button>'; }
  function item(title, sub, button) { return '<div class="item"><div><b>' + title + '</b><small>' + sub + '</small></div>' + (button || '') + '</div>'; }

  function renderPanel() {
    var h = '';
    if (current === 'role') {
      h += '<h3>Onde é o rolê?</h3><p>Escolha o nível da treta. Mais difícil, mais grana e mais XP.</p><div class="diffs">';
      L.DIFFS.forEach(function (d) {
        var ok = L.unlockedDiffs(S).some(function (u) { return u.id === d.id; });
        h += btn(d.name + (ok ? '' : ' (nível ' + d.unlock + ')'), 'diff-' + d.id, S.diff === d.id ? 'on' : (ok ? '' : 'off'));
      });
      h += '</div>';
      h += '<label class="check"><input type="checkbox" id="autoMate" ' + (S.autoMate ? 'checked' : '') + '> Tomar Mate Tigrão sozinho quando a vida ficar baixa</label>';
      h += '<p>Seu capoeirista briga sozinho, até com o jogo fechado, enquanto tiver pique (até 8h). Volte depois para pegar a grana e melhorar o equipamento.</p>';
      h += '<p>Em breve: Lapa, Central do Brasil, Floresta da Tijuca, mais classes e o segredo do Plantão Sangue.</p>';
    } else if (current === 'mochila') {
      h += '<h3>Mochila</h3>';
      h += item(L.CORDS[S.cord].name, 'Ataque ' + fmt(L.heroAtk(S)));
      h += item(L.ABADAS[S.abada].name, 'Bloqueia ' + Math.round(100 * L.heroDef(S)) + '% do dano · Vida ' + fmt(L.maxHp(S)));
      h += item('Mate Tigrão × ' + S.mates, 'Recupera 60% da vida');
      h += item('Havaiamos surradas', 'Chinelo inicial. Só estilo.');
    } else if (current === 'quiosque') {
      var cap = L.kioskRate(S) * L.KIOSK_CAP_H;
      h += '<h3>Quiosque do Seu Tião</h3><p>Vende Mate Tigrão e Biscoito Mundo enquanto você está fora. Guarda até 8h de vendas.</p>';
      h += item('No caixa: ' + fmt(S.kioskStock) + ' grana', 'Nível ' + S.kioskLevel + ' · ' + fmt(L.kioskRate(S)) + '/hora · cheio em ' + fmt(cap), btn('Recolher', 'collect', S.kioskStock > 0 ? '' : 'off'));
      h += item('Melhorar quiosque', 'Custa ' + fmt(L.kioskUpgradeCost(S)) + ' grana', btn('Melhorar', 'kiosk-up', S.grana >= L.kioskUpgradeCost(S) ? '' : 'off'));
    } else if (current === 'loja') {
      h += '<h3>Loja</h3><p>Equipamento se compra com grana do jogo.</p>';
      var nc = L.CORDS[S.cord + 1], na = L.ABADAS[S.abada + 1];
      h += nc ? item(nc.name, '+' + Math.round(100 * (nc.atk - L.CORDS[S.cord].atk)) + '% ataque · ' + fmt(nc.cost) + ' grana', btn('Comprar', 'cord', S.grana >= nc.cost ? '' : 'off')) : item('Cordão máximo', 'Você chegou no topo da roda.');
      h += na ? item(na.name, 'bloqueia ' + Math.round(100 * na.def) + '% do dano, +' + Math.round(100 * na.hp) + '% vida · ' + fmt(na.cost) + ' grana', btn('Comprar', 'abada', S.grana >= na.cost ? '' : 'off')) : item('Abadá máximo', 'Blindado de verdade.');
      h += item('5 Mate Tigrão', fmt(L.MATE_COST * 5) + ' grana', btn('Comprar', 'mates', S.grana >= L.MATE_COST * 5 ? '' : 'off'));
      h += '<h3>Fantasias de Carnaval (em breve)</h3><p>Ainda não estão à venda no beta. Toque em "Quero" nas que você compraria: isso ajuda a decidir o que fazer primeiro.</p>';
      L.COSTUMES.forEach(function (c) { h += item(c.name, 'Só visual, sem vantagem na briga', btn(wanted[c.id] ? 'Anotado!' : 'Quero', 'want-' + c.id, wanted[c.id] ? 'on' : '')); });
    } else if (current === 'turma') {
      h += '<h3>Sua ficha</h3>';
      h += item('Inimigos derrotados: ' + fmt(S.kills), 'Arrastões desmontados: ' + S.bossWins + ' · Grana total: ' + fmt(S.totalGrana));
      h += '<h3>Bestiário de Copacabana</h3>';
      Object.keys(L.ENEMIES).forEach(function (id) { h += item(L.ENEMIES[id].name, (S.bestiary[id] || 0) + ' derrotados'); });
      if (SITE.feedbackUrl) h += btn('Dar feedback sobre o beta', 'feedback');
      h += '<p>Em breve: amigos, ranking e guildas por time de futebol (Urubus FC, Almirantes, Tricolor Pó-de-Arroz e Estrela Solitária).</p>';
      h += btn('Apagar meu progresso', 'reset', 'off');
    }
    $('panel').innerHTML = h;
    var am = $('autoMate'); if (am) am.onchange = function () { S.autoMate = am.checked; save(); };
  }

  var wanted = {};
  try { wanted = JSON.parse(localStorage.getItem('role-wanted') || '{}') || {}; } catch (e) { wanted = {}; }

  $('panel').addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var a = b.getAttribute('data-act'), ok = true;
    if (a.indexOf('diff-') === 0) ok = L.setDiff(S, Number(a.slice(5)));
    else if (a === 'collect') { var g = L.collectKiosk(S); if (g) pop('+' + fmt(g), '#97C459', 44, 360, 200); ok = g > 0; }
    else if (a === 'kiosk-up') ok = L.upgradeKiosk(S);
    else if (a === 'cord') ok = L.buyCord(S);
    else if (a === 'abada') ok = L.buyAbada(S);
    else if (a === 'mates') ok = L.buyMates(S, 5);
    else if (a.indexOf('want-') === 0) {
      var id = a.slice(5);
      if (!wanted[id]) { wanted[id] = true; hit('want-' + id); try { localStorage.setItem('role-wanted', JSON.stringify(wanted)); } catch (er) {} }
    } else if (a === 'feedback') { hit('feedback'); window.open(SITE.feedbackUrl, '_blank', 'noopener'); }
    else if (a === 'reset') {
      if (confirm('Apagar todo o progresso deste aparelho? Não dá para desfazer.')) { S = L.newState(Date.now()); save(); }
    }
    if (!ok) { b.animate([{ transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 200 }); }
    save(); renderHud(); renderPanel();
  });

  $('tabs').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    current = b.getAttribute('data-t');
    Array.prototype.forEach.call($('tabs').children, function (x) { x.classList.toggle('on', x === b); });
    renderPanel();
  });

  $('btnRole').onclick = function () { L.setHunting(S, !S.hunting); save(); renderHud(); };

  /* ---------- welcome / offline summary ---------- */
  function showModal(title, body) { $('mTitle').textContent = title; $('mBody').innerHTML = body; $('modal').hidden = false; }
  $('mOk').onclick = function () { $('modal').hidden = true; notePlay(); };
  function dur(secs) { var h = Math.floor(secs / 3600), m = Math.floor((secs % 3600) / 60); return (h ? h + 'h ' : '') + m + 'min'; }
  function showSummary(r, live) {
    if (!r || r.secs < 120) return;
    showModal(live ? 'Você voltou!' : 'Enquanto você estava fora (' + dur(r.secs) + ')',
      '<ul><li>' + fmt(r.kills) + ' inimigos derrotados</li><li>+' + fmt(r.grana) + ' grana</li>' +
      (r.levels ? '<li>+' + r.levels + ' nível(is)</li>' : '') +
      (r.bossWins ? '<li>' + r.bossWins + ' arrastão(ões) desmontado(s)</li>' : '') +
      '<li>Quiosque: +' + fmt(r.kiosk) + ' grana no caixa</li>' +
      (r.secs > L.TICK_CAP ? '<li>(o rolê conta até 8h fora)</li>' : '') + '</ul>');
  }

  document.addEventListener('visibilitychange', function () { if (document.hidden) save(); else liveTick(); });
  window.addEventListener('pagehide', save);

  /* ---------- start ---------- */
  if (location.search.indexOf('selftest') >= 0) { runSelftest(); }
  else if (fresh) {
    showModal('Bem-vindo ao Rolê!', '<p>Copacabana está um caos: saguis ladrões, pombos brigões, baratas voadoras e o arrastão.</p><ul><li>Seu capoeirista briga sozinho.</li><li>Feche o jogo: o rolê continua por até 8h.</li><li>Volte para pegar a grana, recolher o quiosque e comprar equipamento.</li></ul><p><small>Beta grátis. Seu progresso fica salvo neste aparelho.</small></p>');
  } else if (summary && summary.secs >= 120) { showSummary(summary, false); }
  else notePlay();

  renderHud(); renderPanel();
  setInterval(liveTick, 1000);
  requestAnimationFrame(frame);

  /* ---------- self-test: open with ?selftest ---------- */
  function runSelftest() {
    var out = [], pass = true;
    function check(name, cond, info) { out.push((cond ? 'PASS ' : 'FAIL ') + name + (info ? ' · ' + info : '')); if (!cond) pass = false; }
    function strip(s) { var c = JSON.parse(JSON.stringify(s)); delete c.events; delete c.lastTick; delete c.lastHit; return JSON.stringify(c); }
    var T0 = 1796000000000;

    // 1. Offline equals live: 3h in one jump vs. 3h in random small steps.
    var a = L.newState(T0, 42), b = L.newState(T0, 42), now = T0;
    L.catchUp(a, T0 + 3 * 3600 * 1000);
    var r = 7;
    while (now < T0 + 3 * 3600 * 1000) { r = (r * 48271) % 2147483647; now = Math.min(T0 + 3 * 3600 * 1000, now + 1000 * (1 + r % 400)); L.catchUp(b, now); }
    check('offline == live (3h)', strip(a) === strip(b), 'lvl ' + a.level + ' kills ' + a.kills);

    // 2. Pace: level 2 within 2 minutes, boss within 15 minutes.
    var p = L.newState(T0, 7), lvl2 = null, boss = null;
    for (var s = 1; s <= 3600; s++) { L.tick(p); if (!lvl2 && p.level >= 2) lvl2 = s; if (!boss && p.enemy && p.enemy.boss) boss = s; }
    check('level 2 in < 120 s', lvl2 && lvl2 < 120, lvl2 + ' s');
    check('first boss in < 30 min', boss && boss < 1800, boss + ' s');

    // 3. Cap and pique: 20h away counts 8h; pique empties then refills when resting.
    var c = L.newState(T0, 9), rc = L.catchUp(c, T0 + 20 * 3600 * 1000);
    check('offline cap 8h', rc.capped === L.TICK_CAP, rc.capped + ' ticks');
    check('pique ran out', c.hunting === false, 'pique ' + c.pique);
    check('state valid after 20h', L.valid(c) === null, L.valid(c));

    // 4. 30 days, 3 check-ins a day, greedy shopping, every difficulty unlocked when possible.
    var d = L.newState(T0, 11), bad = null, tnow = T0, marks = [];
    for (var day = 0; day < 30; day++) {
      [8, 13, 21].forEach(function (hr) {
        tnow = T0 + day * 86400000 + hr * 3600000;
        L.catchUp(d, tnow); d.events = [];
        L.collectKiosk(d);
        while (L.buyCord(d) || L.buyAbada(d)) {}
        if (d.grana > L.kioskUpgradeCost(d) * 2) L.upgradeKiosk(d);
        if (d.mates < 5) L.buyMates(d, 5);
        var best = L.unlockedDiffs(d).slice(-1)[0].id; L.setDiff(d, best);
        L.setHunting(d, true);
        if (!bad) bad = L.valid(d);
      });
      if (day === 0 || day === 6 || day === 13) marks.push('day ' + (day + 1) + ': lvl ' + d.level + ', diff ' + d.diff + ', cord ' + d.cord + ', abada ' + d.abada + ', bosses ' + d.bossWins + ', faints ' + (d.faints || 0) + ', grana ' + Math.round(d.grana));
    }
    check('30 days valid', bad === null, bad);
    marks.forEach(function (m) { out.push('INFO ' + m); });
    out.push('INFO 30 days: level ' + d.level + ', cord ' + d.cord + ', abada ' + d.abada + ', kiosk ' + d.kioskLevel + ', bosses ' + d.bossWins + ', diff ' + d.diff + ', grana ' + Math.round(d.grana));

    window.__roleSelftest = { pass: pass, lines: out };
    showModal(pass ? 'Self-test: PASS' : 'Self-test: FAIL', '<pre style="white-space:pre-wrap;font-size:12px">' + out.join('\n') + '</pre>');
  }
})();
