/* Rolê: game rules and simulation. No DOM here, so it can be tested on its own.
   One tick = one second of game time. The same tick runs live and offline,
   so coming back after 3 hours gives the same result as watching for 3 hours. */
(function (root) {
  'use strict';

  var TICK_CAP = 8 * 3600;          // offline cap: 8 hours
  var PIQUE_MAX = 8 * 60;           // pique in minutes of hunting
  var PIQUE_REGEN_SEC = 120;        // 1 minute of pique back every 2 minutes resting
  var KIOSK_CAP_H = 8;              // kiosk stores up to 8 hours of sales
  var BOSS_KILLS = 100;             // kills to fill the arrastão meter
  var VIRAL_CHANCE = 0.02;          // golden "viral" enemy

  var DIFFS = [
    { id: 0, name: 'Tranquilo', mult: 1,   reward: 1,   unlock: 1 },
    { id: 1, name: 'De Boa',    mult: 2.2, reward: 2.4, unlock: 6 },
    { id: 2, name: 'Sinistro',  mult: 4.5, reward: 5.5, unlock: 12 }
  ];

  // Enemy families for Copacabana. hp/atk at difficulty 1, before scaling.
  var ENEMIES = {
    'sagui-ladrao':   { name: 'Sagui Ladrão',      hp: 14, atk: 1.5, xp: 5,  grana: 3,  weight: 4 },
    'pombo-brigao':   { name: 'Pombo Brigão',      hp: 20, atk: 2, xp: 7,  grana: 4,  weight: 3 },
    'barata-voadora': { name: 'Barata Voadora',    hp: 26, atk: 2.5, xp: 9,  grana: 5,  weight: 3 },
    'assaltante':     { name: 'Assaltante de Praia', hp: 40, atk: 4, xp: 14, grana: 9, weight: 2 },
    'chefe-arrastao': { name: 'Chefe do Arrastão', hp: 170, atk: 6, xp: 150, grana: 120, weight: 0, boss: true }
  };

  // Gear: capoeira cords raise attack, abadás raise defense.
  var CORDS = [
    { name: 'Cordão Cru', atk: 0, cost: 0 },
    { name: 'Cordão Amarelo', atk: 0.15, cost: 300 },
    { name: 'Cordão Laranja', atk: 0.35, cost: 2500 },
    { name: 'Cordão Azul', atk: 0.6, cost: 15000 },
    { name: 'Cordão Verde', atk: 0.9, cost: 60000 },
    { name: 'Cordão Roxo', atk: 1.3, cost: 200000 }
  ];
  var ABADAS = [
    { name: 'Regata Furada', def: 0, hp: 0, cost: 0 },
    { name: 'Abadá de Bloco', def: 0.08, hp: 0.1, cost: 400 },
    { name: 'Abadá Reforçado', def: 0.16, hp: 0.2, cost: 3500 },
    { name: 'Abadá de Camarote', def: 0.25, hp: 0.35, cost: 20000 },
    { name: 'Abadá Blindado', def: 0.34, hp: 0.5, cost: 80000 }
  ];
  var MATE_COST = 15;

  // Cosmetics: shown in the shop, not sold in the beta (we count interest).
  var COSTUMES = [
    { id: 'pirata', name: 'Fantasia de Pirata de Bloco' },
    { id: 'baiana', name: 'Fantasia de Baiana Estilosa' },
    { id: 'super-heroi', name: 'Super-Herói de Bloco' },
    { id: 'malandro', name: 'Terno de Malandro' },
    { id: 'abada-ouro', name: 'Abadá Dourado VIP' }
  ];

  var LINES = {
    start: ['Bom dia, Rio! O Plantão Sangue está de olho na orla!', 'Atenção! Movimentação suspeita no calçadão!'],
    kill: ['PÁ! Mais um que vai pro mar!', 'Olha a ginga! Que meia-lua, minha gente!', 'Bota o close nele, Bolinha!', 'É o Plantão Sangue mostrando a verdade!'],
    viral: ['URGENTE! Um inimigo VIRAL apareceu! Todo mundo filmando!', 'Isso vai dar audiência! Bolinha, não para de gravar!'],
    boss: ['PLANTÃO URGENTE! O Chefe do Arrastão está na orla!', 'O chefão chegou! Que coincidência a câmera já estar aqui, né?'],
    bossWin: ['INACREDITÁVEL! O arrastão foi desmontado ao vivo!', 'Copacabana respira! Mas o Plantão volta depois dos comerciais!'],
    faint: ['Desmaiou no calçadão! Alguém traz um Mate Tigrão!', 'Que fase! Nosso herói foi pro chão!'],
    level: ['Subiu de nível! O Rio está vendo!', 'Nível novo! O Plantão já quer exclusiva!'],
    tired: ['Acabou o pique! Hora de descansar na sombra.']
  };

  /* Seeded random number generator (mulberry32). State is one integer. */
  function rand(s) {
    s.rng = (s.rng + 0x6D2B79F5) | 0;
    var t = s.rng;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function newState(now, seed) {
    return {
      v: 1, created: now, lastTick: now,
      rng: (seed == null ? (now % 2147483647) : seed) | 0,
      level: 1, xp: 0, grana: 0, hp: 60,
      cord: 0, abada: 0, mates: 5, autoMate: true,
      diff: 0, hunting: true, pique: PIQUE_MAX, piqueAcc: 0,
      kioskLevel: 1, kioskStock: 0, kioskAcc: 0,
      enemy: null, bossMeter: 0, bossWins: 0, faintLeft: 0,
      kills: 0, bestiary: {}, totalGrana: 0, lastLoot: '',
      log: [], events: []
    };
  }

  function xpToNext(level) { return Math.round(70 * Math.pow(level, 2.3)); }
  function maxHp(s) { return Math.round((60 + (s.level - 1) * 12) * (1 + ABADAS[s.abada].hp)); }
  function heroAtk(s) { return (8 + (s.level - 1) * 1.45) * (1 + CORDS[s.cord].atk); }
  function heroDef(s) { return ABADAS[s.abada].def; } // share of damage blocked
  function kioskRate(s) { return 300 * s.kioskLevel * (1 + 0.15 * (s.kioskLevel - 1)); } // grana per hour
  function kioskUpgradeCost(s) { return Math.round(250 * Math.pow(2.1, s.kioskLevel - 1)); }
  function unlockedDiffs(s) { return DIFFS.filter(function (d) { return s.level >= d.unlock || (d.id === 1 && s.bossWins > 0); }); }

  function event(s, kind, extra) {
    s.events.push({ kind: kind, extra: extra || null });
    if (s.events.length > 40) s.events.shift();
  }

  function pickEnemy(s, forceBoss) {
    var d = DIFFS[s.diff];
    var id;
    if (forceBoss) id = 'chefe-arrastao';
    else {
      var pool = Object.keys(ENEMIES).filter(function (k) { return !ENEMIES[k].boss; });
      var total = pool.reduce(function (a, k) { return a + ENEMIES[k].weight; }, 0);
      var r = rand(s) * total;
      id = pool[pool.length - 1];
      for (var i = 0; i < pool.length; i++) { r -= ENEMIES[pool[i]].weight; if (r < 0) { id = pool[i]; break; } }
    }
    var e = ENEMIES[id];
    var viral = !e.boss && rand(s) < VIRAL_CHANCE;
    var lv = 1 + (s.level - 1) * 0.18;
    var hp = Math.round(e.hp * d.mult * lv * (viral ? 3 : 1));
    var atk = e.atk * d.mult * (1 + (s.level - 1) * 0.16) * (viral ? 2 : 1);
    s.enemy = { id: id, hp: hp, maxHp: hp, atk: atk, viral: viral, boss: !!e.boss };
    if (viral) event(s, 'viral', id);
    if (e.boss) event(s, 'boss', id);
  }

  function gainXp(s, xp) {
    s.xp += xp;
    while (s.xp >= xpToNext(s.level)) {
      s.xp -= xpToNext(s.level);
      s.level += 1;
      s.hp = maxHp(s);
      event(s, 'level', s.level);
    }
  }

  function killEnemy(s) {
    var en = s.enemy, base = ENEMIES[en.id], d = DIFFS[s.diff];
    var mult = d.reward * (en.viral ? 5 : 1);
    var xp = Math.round(base.xp * mult * (1 + (s.level - 1) * 0.05));
    var grana = Math.round(base.grana * mult * (1 + (s.level - 1) * 0.04) * (0.8 + rand(s) * 0.4));
    s.grana += grana; s.totalGrana += grana;
    s.kills += 1;
    s.bestiary[en.id] = (s.bestiary[en.id] || 0) + 1;
    s.lastLoot = base.name + (en.viral ? ' VIRAL' : '') + ' · +' + grana + ' grana';
    if (en.boss) { s.bossWins += 1; s.bossMeter = 0; s.mates += 3; event(s, 'bossWin', en.id); }
    else s.bossMeter = Math.min(BOSS_KILLS, s.bossMeter + 1);
    event(s, 'kill', { id: en.id, viral: en.viral, grana: grana });
    gainXp(s, xp);
    s.enemy = null;
  }

  /* Advance one second of game time. */
  function tick(s) {
    // Kiosk sells all the time, up to its cap.
    var cap = kioskRate(s) * KIOSK_CAP_H;
    if (s.kioskStock < cap) {
      s.kioskAcc += kioskRate(s) / 3600;
      if (s.kioskAcc >= 1) { var add = Math.floor(s.kioskAcc); s.kioskAcc -= add; s.kioskStock = Math.min(cap, s.kioskStock + add); }
    }

    if (!s.hunting || s.pique <= 0) {
      if (s.hunting && s.pique <= 0) { s.hunting = false; event(s, 'tired'); }
      s.piqueAcc += 1;
      if (s.piqueAcc >= PIQUE_REGEN_SEC) { s.piqueAcc = 0; s.pique = Math.min(PIQUE_MAX, s.pique + 1); }
      s.hp = Math.min(maxHp(s), s.hp + maxHp(s) * 0.02);
      s.enemy = null;
      return;
    }

    // Hunting uses 1 minute of pique per 60 seconds.
    s.piqueAcc += 1;
    if (s.piqueAcc >= 60) {
      s.piqueAcc = 0; s.pique -= 1;
      if (s.pique <= 0) { s.pique = 0; s.hunting = false; s.enemy = null; event(s, 'tired'); return; }
    }

    if (s.faintLeft > 0) {
      s.faintLeft -= 1;
      if (s.faintLeft === 0) s.hp = maxHp(s);
      return;
    }

    if (!s.enemy) { // one second to walk to the next one, catching breath on the way
      s.hp = Math.min(maxHp(s), s.hp + maxHp(s) * 0.08);
      pickEnemy(s, s.bossMeter >= BOSS_KILLS); return;
    }

    // Hero hits.
    var crit = rand(s) < 0.1 ? 2 : 1;
    var dmg = heroAtk(s) * (0.85 + rand(s) * 0.3) * crit;
    s.enemy.hp -= dmg;
    s.lastHit = { dmg: Math.round(dmg), crit: crit > 1 };
    if (s.enemy.hp <= 0) { killEnemy(s); return; }

    // Enemy hits back every other second.
    s.enemy.turn = (s.enemy.turn || 0) + 1;
    if (s.enemy.turn % 2) return;
    var taken = Math.max(1, s.enemy.atk * (0.8 + rand(s) * 0.4) * (1 - heroDef(s)));
    s.hp -= taken;

    if (s.autoMate && s.hp < maxHp(s) * 0.4 && s.mates > 0) {
      s.mates -= 1; s.hp = Math.min(maxHp(s), s.hp + maxHp(s) * 0.6); event(s, 'mate');
    }
    if (s.hp <= 0) {
      s.hp = 0; s.faintLeft = 10; s.enemy = null; s.faints = (s.faints || 0) + 1;
      s.bossMeter = Math.max(0, s.bossMeter - 10);
      event(s, 'faint');
    }
  }

  /* Run elapsed real time. Returns a summary of what happened. */
  function catchUp(s, now) {
    var secs = Math.floor((now - s.lastTick) / 1000);
    if (secs <= 0) return null;
    var capped = Math.min(secs, TICK_CAP);
    var before = { level: s.level, grana: s.grana, kills: s.kills, kiosk: s.kioskStock, bossWins: s.bossWins };
    for (var i = 0; i < capped; i++) tick(s);
    s.lastTick += secs * 1000;
    return {
      secs: secs, capped: capped,
      levels: s.level - before.level, grana: s.grana - before.grana,
      kills: s.kills - before.kills, kiosk: s.kioskStock - before.kiosk, bossWins: s.bossWins - before.bossWins
    };
  }

  /* Player actions. Each returns true if it worked. */
  function buyCord(s) { var n = CORDS[s.cord + 1]; if (!n || s.grana < n.cost) return false; s.grana -= n.cost; s.cord += 1; return true; }
  function buyAbada(s) { var n = ABADAS[s.abada + 1]; if (!n || s.grana < n.cost) return false; s.grana -= n.cost; s.abada += 1; return true; }
  function buyMates(s, n) { var c = MATE_COST * n; if (s.grana < c) return false; s.grana -= c; s.mates += n; return true; }
  function collectKiosk(s) { var g = s.kioskStock; if (g <= 0) return 0; s.grana += g; s.totalGrana += g; s.kioskStock = 0; return g; }
  function upgradeKiosk(s) { var c = kioskUpgradeCost(s); if (s.grana < c) return false; s.grana -= c; s.kioskLevel += 1; return true; }
  function setDiff(s, id) { if (!unlockedDiffs(s).some(function (d) { return d.id === id; })) return false; s.diff = id; s.enemy = null; return true; }
  function setHunting(s, on) { if (on && s.pique <= 0) return false; s.hunting = !!on; if (!on) s.enemy = null; return true; }

  function line(kind, r) { var l = LINES[kind] || LINES.kill; return l[Math.floor(r * l.length) % l.length]; }

  function valid(s) {
    var nums = ['level', 'xp', 'grana', 'hp', 'pique', 'mates', 'kioskStock', 'kills', 'bossMeter'];
    for (var i = 0; i < nums.length; i++) { var v = s[nums[i]]; if (typeof v !== 'number' || !isFinite(v) || v < 0) return nums[i]; }
    if (s.hp > maxHp(s) + 0.001) return 'hp>max';
    if (s.pique > PIQUE_MAX) return 'pique>max';
    return null;
  }

  root.RoleLogic = {
    TICK_CAP: TICK_CAP, PIQUE_MAX: PIQUE_MAX, BOSS_KILLS: BOSS_KILLS, KIOSK_CAP_H: KIOSK_CAP_H,
    DIFFS: DIFFS, ENEMIES: ENEMIES, CORDS: CORDS, ABADAS: ABADAS, COSTUMES: COSTUMES, MATE_COST: MATE_COST,
    newState: newState, tick: tick, catchUp: catchUp,
    xpToNext: xpToNext, maxHp: maxHp, heroAtk: heroAtk, heroDef: heroDef,
    kioskRate: kioskRate, kioskUpgradeCost: kioskUpgradeCost, unlockedDiffs: unlockedDiffs,
    buyCord: buyCord, buyAbada: buyAbada, buyMates: buyMates, collectKiosk: collectKiosk,
    upgradeKiosk: upgradeKiosk, setDiff: setDiff, setHunting: setHunting, line: line, valid: valid
  };
})(typeof window !== 'undefined' ? window : globalThis);
