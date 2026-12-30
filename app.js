(function (global) {
  'use strict';

  var NS = global.WitchXiangqi;
  var E = NS.Engine;
  var S = NS.Stages;
  var AudioFX = NS.Audio;

  var STORAGE_KEY = 'xingyi_xiangqi_cleared_v1';
  var MAX_USER_UNDOS = 2;

  // DOM refs
  var phoneShell = document.getElementById('phone-shell');
  var skyCanvas = document.getElementById('sky-canvas');
  var boardCanvas = document.getElementById('board-canvas');
  var boardWrap = document.getElementById('board-wrap');
  var gameCard = document.getElementById('game-card');
  var heroSubtitle = document.getElementById('hero-subtitle');
  var stagePill = document.getElementById('stage-pill');
  var turnDot = document.getElementById('turn-dot');
  var speechBubble = document.getElementById('speech-bubble');
  var witchCard = document.getElementById('witch-card');
  var witchAvatarBtn = document.getElementById('witch-avatar-btn');
  var pokeFxLayer = document.getElementById('poke-fx-layer');
  var contextBar = document.getElementById('context-bar');
  var btnSkill = document.getElementById('btn-skill');
  var stampOverlay = document.getElementById('stamp-overlay');
  var miniToast = document.getElementById('mini-toast');

  // Chat refs
  var btnChatToggle = document.getElementById('btn-chat-toggle');
  var chatPanel = document.getElementById('chat-panel');
  var btnChatClose = document.getElementById('btn-chat-close');
  var chatMessagesEl = document.getElementById('chat-messages');
  var chatChipsEl = document.getElementById('chat-chips');
  var chatForm = document.getElementById('chat-form');
  var chatInput = document.getElementById('chat-input');

  // Action buttons
  var btnMute = document.getElementById('btn-mute');
  var btnHint = document.getElementById('btn-hint');
  var btnUndo = document.getElementById('btn-undo');
  var btnRestart = document.getElementById('btn-restart');
  var btnStages = document.getElementById('btn-stages');
  var btnDyPreview = document.getElementById('btn-dy-preview');
  var dyMockOverlay = document.getElementById('dy-mock-overlay');

  // Stage modal
  var stageModal = document.getElementById('stage-modal');
  var btnCloseStageModal = document.getElementById('btn-close-stage-modal');
  var stageListEl = document.getElementById('stage-list');
  var progressTextEl = document.getElementById('progress-text');

  // Beg undo modal
  var begUndoModal = document.getElementById('beg-undo-modal');
  var begPanel = document.getElementById('beg-panel');
  var begDialogue = document.getElementById('beg-dialogue');
  var btnBegAccept = document.getElementById('btn-beg-accept');
  var btnBegReject = document.getElementById('btn-beg-reject');
  var begHole = document.getElementById('beg-hole');

  // Result modal
  var resultModal = document.getElementById('result-modal');
  var resultBadge = document.getElementById('result-badge');
  var resultTitle = document.getElementById('result-title');
  var resultRank = document.getElementById('result-rank');
  var resultDialogue = document.getElementById('result-dialogue');
  var statMoves = document.getElementById('stat-moves');
  var statCleared = document.getElementById('stat-cleared');
  var btnResultRetry = document.getElementById('btn-result-retry');
  var btnResultNext = document.getElementById('btn-result-next');

  // Game state
  var currentStage = S.list[0];
  var state = null;
  var history = [];
  var selectedId = null;
  var legalMoves = [];
  var lastMove = null;
  var hintMove = null;
  var redMovesCount = 0;
  var userUndosLeft = MAX_USER_UNDOS;
  var twistTriggered = false;
  var beggedUndoUsed = false;
  var begRejectPlucked = false;
  var pendingBegSnapshot = null;
  var unlockedSkillKey = null;
  var skillUsed = false;
  var busy = false;
  var gameOver = false;
  var starWinUsed = false;
  var pokeIndex = 0;
  var aiTimer = null;
  var toastTimer = null;
  var chatLog = [];
  var clearedMap = loadCleared();

  // Board layout metrics (logical CSS pixels)
  var bWidth = 376;
  var bHeight = 416;
  var padX = 24;
  var padY = 24;
  var cell = 40;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);

  // Canvas animation FX state
  var animPiece = null;
  var particles = [];
  var magicRings = [];
  var boardNeedsRedraw = true;

  function loadCleared() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) {
      return {};
    }
  }

  function saveCleared() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(clearedMap));
    } catch (e) {}
  }

  function countClearedStages() {
    var count = 0;
    for (var i = 0; i < S.list.length; i++) {
      var st = S.list[i];
      if (!st.isFreePlay && clearedMap[st.id]) count++;
    }
    return count;
  }

  function snapshot() {
    return {
      state: E.cloneState(state),
      lastMove: lastMove ? Object.assign({}, lastMove) : null,
      redMovesCount: redMovesCount,
      twistTriggered: twistTriggered,
      beggedUndoUsed: beggedUndoUsed,
      unlockedSkillKey: unlockedSkillKey,
      skillUsed: skillUsed,
      dialogue: speechBubble.textContent,
      gameOver: gameOver
    };
  }

  function setDialogue(text) {
    speechBubble.textContent = text;
    speechBubble.classList.remove('pop');
    void speechBubble.offsetWidth;
    speechBubble.classList.add('pop');
  }

  function showStamp(text, isCheck) {
    stampOverlay.textContent = text;
    stampOverlay.className = 'stamp-overlay' + (isCheck ? ' check' : '');
    void stampOverlay.offsetWidth;
    stampOverlay.classList.add('show');
  }

  function showToast(text, duration) {
    miniToast.textContent = text;
    miniToast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      miniToast.classList.remove('show');
    }, duration || 1800);
  }

  function shakeCard() {
    gameCard.classList.remove('shake');
    void gameCard.offsetWidth;
    gameCard.classList.add('shake');
  }

  function burstStarsAtElement(el, count) {
    if (!el) return;
    var shellRect = phoneShell.getBoundingClientRect();
    var srcRect = el.getBoundingClientRect();
    var cx = srcRect.left - shellRect.left + srcRect.width * 0.5;
    var cy = srcRect.top - shellRect.top + srcRect.height * 0.42;
    var glyphs = ['✦', '★', '✧', '♪'];
    var total = count || 6;
    for (var i = 0; i < total; i++) {
      var sp = document.createElement('span');
      sp.className = 'poke-star';
      sp.textContent = glyphs[i % glyphs.length];
      sp.style.left = cx + 'px';
      sp.style.top = cy + 'px';
      sp.style.setProperty('--dx', ((Math.random() - 0.5) * 110) + 'px');
      sp.style.setProperty('--dy', (-38 - Math.random() * 62) + 'px');
      pokeFxLayer.appendChild(sp);
      setTimeout(function (node) {
        if (node && node.parentNode) node.parentNode.removeChild(node);
      }, 980, sp);
    }
  }

  function updateTurnIndicator() {
    turnDot.className = 'status-dot';
    if (gameOver) return;
    if (state.turn === 'r') {
      turnDot.classList.add('player');
    } else {
      turnDot.classList.add('thinking');
    }
  }

  function updateUndoBtn() {
    btnUndo.textContent = '悔棋 (' + userUndosLeft + ')';
    btnUndo.classList.toggle('depleted', userUndosLeft <= 0);
    btnUndo.disabled = (history.length === 0 && userUndosLeft > 0);
  }

  function updateContextBar() {
    var showSkill = !!(unlockedSkillKey && currentStage.skills && currentStage.skills[unlockedSkillKey]);
    btnSkill.classList.toggle('hidden', !showSkill);

    if (showSkill) {
      var sk = currentStage.skills[unlockedSkillKey];
      btnSkill.textContent = skillUsed ? sk.doneLabel : sk.label;
      btnSkill.classList.toggle('used', skillUsed);
      btnSkill.disabled = skillUsed;
    }
    contextBar.classList.toggle('hidden', !showSkill);
    resizeBoard();
  }

  // Chat bubble drawer helpers
  function renderChatMessages() {
    chatMessagesEl.innerHTML = '';
    for (var i = 0; i < chatLog.length; i++) {
      var item = chatLog[i];
      var row = document.createElement('div');
      row.className = 'chat-msg ' + item.who;
      if (item.who === 'witch') {
        var av = document.createElement('img');
        av.className = 'chat-msg-avatar';
        av.src = 'assets/witch-avatar.jpg';
        av.alt = '星漪';
        row.appendChild(av);
      }
      var bubble = document.createElement('div');
      bubble.className = 'chat-msg-bubble';
      bubble.textContent = item.text;
      row.appendChild(bubble);
      chatMessagesEl.appendChild(row);
    }
    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
  }

  function pushChat(who, text) {
    chatLog.push({ who: who, text: text });
    if (chatLog.length > 30) chatLog.shift();
    if (!chatPanel.classList.contains('hidden')) {
      renderChatMessages();
    }
  }

  function renderChatChips() {
    var chips = twistTriggered
      ? ['你这是在耍赖吧！', '九宫格是摆设吗', '还我正常象棋！', '再赖皮我掀桌了']
      : ['这盘稳赢了', '求给点提示', '星漪好可爱', '认真下别放水'];
    chatChipsEl.innerHTML = '';
    for (var i = 0; i < chips.length; i++) {
      (function (label) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'chat-chip';
        b.textContent = label;
        b.addEventListener('click', function () {
          sendChatMessage(label);
        });
        chatChipsEl.appendChild(b);
      })(chips[i]);
    }
  }

  function setChatOpen(open) {
    chatPanel.classList.toggle('hidden', !open);
    btnChatToggle.classList.toggle('active', open);
    btnChatToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      renderChatChips();
      renderChatMessages();
    }
  }

  function sendChatMessage(raw) {
    AudioFX.unlock();
    var text = (raw || '').trim();
    if (!text) return;
    pushChat('user', text);
    AudioFX.playPoke();
    chatInput.value = '';

    setTimeout(function () {
      var reply = S.getChatReply(text, {
        stage: currentStage,
        twistTriggered: twistTriggered,
        beggedUndoUsed: beggedUndoUsed,
        redMovesCount: redMovesCount,
        inCheck: state ? E.isInCheck(state, 'b') : false
      });
      pushChat('witch', reply);
      setDialogue(reply);
    }, 220);
  }

  function loadStage(stageId) {
    if (aiTimer) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
    currentStage = S.getById(stageId);
    state = {
      pieces: currentStage.createPieces(),
      turn: 'r',
      env: { frozenRiver: false }
    };
    history = [];
    selectedId = null;
    legalMoves = [];
    lastMove = null;
    hintMove = null;
    redMovesCount = 0;
    userUndosLeft = MAX_USER_UNDOS;
    twistTriggered = false;
    beggedUndoUsed = false;
    begRejectPlucked = false;
    pendingBegSnapshot = null;
    unlockedSkillKey = null;
    skillUsed = false;
    busy = false;
    gameOver = false;
    starWinUsed = false;
    pokeIndex = 0;
    animPiece = null;
    particles = [];
    magicRings = [];
    chatLog = [{ who: 'witch', text: currentStage.openingDialogue }];

    stagePill.textContent = currentStage.badge;
    heroSubtitle.textContent = currentStage.subtitle;
    setDialogue(currentStage.openingDialogue);
    setChatOpen(false);
    renderChatChips();
    updateUndoBtn();
    resultModal.classList.add('hidden');
    begUndoModal.classList.add('hidden');
    stageModal.classList.add('hidden');
    updateContextBar();
    updateTurnIndicator();
    requestRedraw();
  }

  // Coordinate conversions
  function boardToPx(bx, by) {
    return {
      px: padX + bx * cell,
      py: padY + by * cell
    };
  }

  function pxToBoard(px, py) {
    var bx = Math.round((px - padX) / cell);
    var by = Math.round((py - padY) / cell);
    if (!E.inBounds(bx, by)) return null;
    var pt = boardToPx(bx, by);
    var dist = Math.hypot(px - pt.px, py - pt.py);
    if (dist > cell * 0.56) return null;
    return { x: bx, y: by };
  }

  function spawnMagicBurst(bx, by, color) {
    var pt = boardToPx(bx, by);
    magicRings.push({
      x: pt.px,
      y: pt.py,
      start: performance.now(),
      duration: 620,
      color: color || '#ffe39b'
    });
    for (var i = 0; i < 18; i++) {
      var ang = (Math.PI * 2 * i) / 18 + Math.random() * 0.25;
      var spd = 1.6 + Math.random() * 2.8;
      particles.push({
        x: pt.px,
        y: pt.py,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.6,
        size: 2.2 + Math.random() * 3.2,
        color: i % 2 === 0 ? (color || '#ffe39b') : '#9ec5ff',
        life: 1,
        decay: 0.022 + Math.random() * 0.015,
        star: i % 3 === 0
      });
    }
    requestRedraw();
  }

  function spawnPuff(bx, by) {
    var pt = boardToPx(bx, by);
    for (var i = 0; i < 14; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = 0.8 + Math.random() * 2.1;
      particles.push({
        x: pt.px,
        y: pt.py,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.8,
        size: 5 + Math.random() * 6,
        color: i % 2 === 0 ? '#e9d5ff' : '#cbd5e1',
        life: 1,
        decay: 0.032 + Math.random() * 0.015,
        star: false
      });
    }
    requestRedraw();
  }

  function activateSkill() {
    if (!unlockedSkillKey || skillUsed || gameOver || busy) return;
    var sk = currentStage.skills && currentStage.skills[unlockedSkillKey];
    if (!sk) return;
    AudioFX.unlock();
    var skKey = unlockedSkillKey;
    var info = sk.apply(state);
    if (!info) return;
    skillUsed = true;
    AudioFX.playMagic();
    spawnMagicBurst(info.x, info.y, '#ffd86b');
    showStamp(sk.stamp, false);
    setDialogue(sk.dialogue);
    pushChat('witch', sk.dialogue);
    updateContextBar();
    if (skKey === 'wings') {
      selectedId = info.id;
      legalMoves = E.getLegalMovesForPiece(state, info.id);
    } else if (selectedId) {
      legalMoves = E.getLegalMovesForPiece(state, selectedId);
    }
    hintMove = null;
    requestRedraw();
  }

  function checkAndRunTwist(triggerContext) {
    if (twistTriggered || gameOver) return false;
    var trig = currentStage.twistTrigger;
    var shouldTrigger = false;

    if (trig === 'onCheck') {
      shouldTrigger = triggerContext.blackInCheck;
    } else if (trig === 'afterRedMove1') {
      shouldTrigger = redMovesCount >= 1;
    } else if (trig === 'onCheckOrMove1') {
      shouldTrigger = triggerContext.blackInCheck || redMovesCount >= 1;
    } else if (trig === 'onCheckFreePlay') {
      shouldTrigger = triggerContext.blackInCheck;
    }

    if (!shouldTrigger) return false;

    var res = currentStage.applyTwist(state);
    if (!res) return false;

    twistTriggered = true;
    AudioFX.playMagic();
    shakeCard();
    showStamp(res.stamp, false);
    setDialogue(res.dialogue);
    pushChat('witch', res.dialogue);
    renderChatChips();

    if (res.fxCoords) {
      for (var i = 0; i < res.fxCoords.length; i++) {
        spawnMagicBurst(res.fxCoords[i].x, res.fxCoords[i].y, res.type === 'freeze' ? '#7dd3fc' : '#ffe39b');
      }
    }
    if (res.unlockSkill) {
      unlockedSkillKey = res.unlockSkill;
      updateContextBar();
    }
    requestRedraw();
    return true;
  }

  // Forced undo-begging modal
  function openBegUndoModal() {
    setChatOpen(false);
    pendingBegSnapshot = history.length > 0 ? history[history.length - 1] : null;
    begRejectPlucked = false;
    btnBegAccept.textContent = '同意';
    btnBegReject.classList.remove('hidden', 'plucked');
    begHole.classList.add('hidden');
    begDialogue.textContent = '等等等等！！刚才我走神手滑了不算！能不能让我悔一步呀？就这一次，求求你啦 🥺';
    AudioFX.playPoke();
    begUndoModal.classList.remove('hidden');
  }

  function handleBegReject() {
    if (begRejectPlucked) return;
    begRejectPlucked = true;
    AudioFX.playMagic();
    burstStarsAtElement(btnBegReject, 9);
    begPanel.classList.remove('shake');
    void begPanel.offsetWidth;
    begPanel.classList.add('shake');
    btnBegReject.classList.add('plucked');
    begDialogue.textContent = '咦？「不同意」按钮怎么自己掉啦？真是太巧了～那看来你只能点「同意」咯嘻嘻 ✨';
    btnBegAccept.textContent = '好吧，同意';
    setTimeout(function () {
      btnBegReject.classList.add('hidden');
      begHole.classList.remove('hidden');
    }, 620);
  }

  function handleBegAccept() {
    beggedUndoUsed = true;
    begUndoModal.classList.add('hidden');

    // Revert Red's winning move WITHOUT consuming Red's 2 undo charges
    if (pendingBegSnapshot) {
      history.pop();
      state = E.cloneState(pendingBegSnapshot.state);
      lastMove = pendingBegSnapshot.lastMove;
      redMovesCount = pendingBegSnapshot.redMovesCount;
      twistTriggered = pendingBegSnapshot.twistTriggered;
      unlockedSkillKey = pendingBegSnapshot.unlockedSkillKey;
      skillUsed = pendingBegSnapshot.skillUsed;
      pendingBegSnapshot = null;
    }

    // Let 星漪 immediately make a strictly defensive, non-lethal escape step so the game keeps going fairly!
    state.turn = 'b';
    var legalBlack = E.getLegalMoves(state, 'b');
    var bestEscape = null;
    var bestEscapeScore = -Infinity;
    var byId = {};
    for (var pi = 0; pi < state.pieces.length; pi++) {
      byId[state.pieces[pi].id] = state.pieces[pi];
    }

    for (var li = 0; li < legalBlack.length; li++) {
      var bm = legalBlack[li];
      var bRes = E.applyMoveRaw(state, bm);
      // Never unfairly steal Red's pieces, check Red, or end the game during 星漪's begged undo!
      if (bRes.captured) continue;
      if (E.isInCheck(bRes.state, 'r')) continue;
      if (E.getGameResult(bRes.state).over) continue;
      if (E.getLegalMoves(bRes.state, 'r').length === 0) continue;

      var mover = byId[bm.pieceId];
      var score = E.evaluate(bRes.state, 'b');
      if (mover && mover.type === 'K') score += 90;
      else if (mover && (mover.type === 'A' || mover.type === 'E')) score += 45;
      if (!E.isInCheck(bRes.state, 'b')) score += 120;

      if (score > bestEscapeScore) {
        bestEscapeScore = score;
        bestEscape = { move: bm, result: bRes };
      }
    }

    var fxCoord = null;
    if (bestEscape) {
      state = bestEscape.result.state;
      lastMove = {
        fromX: bestEscape.move.fromX,
        fromY: bestEscape.move.fromY,
        toX: bestEscape.move.toX,
        toY: bestEscape.move.toY
      };
      fxCoord = { x: bestEscape.move.toX, y: bestEscape.move.toY };
    } else {
      // Fallback: slip real Black General to an empty safe square (palace first, then outer edge)
      var bk = E.findRealKing(state.pieces, 'b');
      if (bk) {
        var origX = bk.x;
        var origY = bk.y;
        var palaceSpots = [
          { x: 3, y: 0 }, { x: 4, y: 0 }, { x: 5, y: 0 },
          { x: 3, y: 1 }, { x: 4, y: 1 }, { x: 5, y: 1 },
          { x: 3, y: 2 }, { x: 4, y: 2 }, { x: 5, y: 2 }
        ];
        var outerSpots = [
          { x: 1, y: 1 }, { x: 7, y: 1 }, { x: 0, y: 1 }, { x: 8, y: 1 },
          { x: 2, y: 2 }, { x: 6, y: 2 }, { x: 0, y: 2 }, { x: 8, y: 2 }
        ];
        var allSpots = palaceSpots.concat(outerSpots);
        var chosen = null;
        var chosenScore = -Infinity;
        for (var si = 0; si < allSpots.length; si++) {
          var sp = allSpots[si];
          if (sp.x === origX && sp.y === origY) continue;
          if (E.getPieceAt(state, sp.x, sp.y)) continue;
          var testState = E.cloneState(state);
          var tbk = E.findRealKing(testState.pieces, 'b');
          tbk.x = sp.x;
          tbk.y = sp.y;
          testState.turn = 'r';
          var tGrid = E.buildGrid(testState.pieces);
          if (E.findKingsFacing(testState.pieces, tGrid)) continue;
          if (E.isInCheck(testState, 'r')) continue;
          if (E.getGameResult(testState).over) continue;
          if (E.getLegalMoves(testState, 'r').length === 0) continue;

          var sScore = (E.inPalace('b', sp.x, sp.y) ? 80 : 0) + (E.isInCheck(testState, 'b') ? -150 : 120);
          if (sScore > chosenScore) {
            chosenScore = sScore;
            chosen = sp;
          }
        }
        if (chosen) {
          bk.x = chosen.x;
          bk.y = chosen.y;
          if (!E.inPalace('b', chosen.x, chosen.y)) {
            bk.flags = bk.flags || {};
            bk.flags.escapedPalace = true;
          }
          lastMove = { fromX: origX, fromY: origY, toX: chosen.x, toY: chosen.y };
          fxCoord = chosen;
        }
      }
      state.turn = 'r';
    }

    busy = false;
    gameOver = false;
    selectedId = null;
    legalMoves = [];
    hintMove = null;
    AudioFX.playMagic();
    shakeCard();
    if (fxCoord) spawnMagicBurst(fxCoord.x, fxCoord.y, '#ffe39b');
    showStamp('星漪悔棋成功！', false);
    var line = '嘿嘿谢谢大好人！刚才那步不算，看我重新走～';
    setDialogue(line);
    pushChat('witch', line);
    renderChatChips();
    updateContextBar();
    updateUndoBtn();
    updateTurnIndicator();
    requestRedraw();
  }

  function showResult(winner, reason) {
    gameOver = true;
    updateTurnIndicator();
    var won = winner === 'r';

    if (won && !currentStage.isFreePlay) {
      clearedMap[currentStage.id] = true;
      saveCleared();
    }

    var clearedCount = countClearedStages();
    resultBadge.textContent = won ? '破关' : '落败';
    resultBadge.classList.toggle('lose', !won);
    resultTitle.textContent = won ? (reason === 'capture' ? '斩将成功！' : '绝杀破阵！') : '被星漪赢走啦！';
    resultRank.textContent = won
      ? '获得称号：' + currentStage.winTitle
      : '星漪得意指数：MAX';

    if (won && currentStage.id === 'stage-3' && starWinUsed) {
      resultDialogue.textContent = currentStage.starWinDialogue;
    } else if (won && beggedUndoUsed && currentStage.winAfterBegDialogue) {
      resultDialogue.textContent = currentStage.winAfterBegDialogue;
    } else {
      resultDialogue.textContent = won ? currentStage.winDialogue : currentStage.loseDialogue;
    }

    statMoves.textContent = String(redMovesCount);
    statCleared.textContent = clearedCount + '/5';

    var curIdx = S.list.indexOf(currentStage);
    if (won && curIdx < S.list.length - 1) {
      btnResultNext.textContent = S.list[curIdx + 1].isFreePlay ? '完整棋局 →' : '下一关 →';
      btnResultNext.classList.remove('hidden');
    } else if (curIdx < S.list.length - 1) {
      btnResultNext.textContent = '换一关 →';
      btnResultNext.classList.remove('hidden');
    } else {
      btnResultNext.classList.add('hidden');
    }

    setTimeout(function () {
      if (won) AudioFX.playWin();
      else AudioFX.playLose();
      resultModal.classList.remove('hidden');
    }, 360);
  }

  function scheduleAiTurn() {
    if (aiTimer) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
    if (gameOver || state.turn !== 'b') return;
    busy = true;
    updateTurnIndicator();
    aiTimer = setTimeout(function () {
      aiTimer = null;
      if (gameOver || state.turn !== 'b') {
        busy = false;
        return;
      }
      var move = E.findBestMove(state, 'b', 3, 260);
      if (!move) {
        busy = false;
        var resCheck = E.getGameResult(state);
        if (resCheck.over) {
          if (resCheck.winner === 'r' && !beggedUndoUsed && !currentStage.isFreePlay) openBegUndoModal();
          else showResult(resCheck.winner, resCheck.reason);
        }
        return;
      }
      executeMove(move, false);
    }, 520);
  }

  function executeMove(move, isPlayer) {
    var movingPiece = state.pieces.find(function (p) { return p.id === move.pieceId; });
    if (!movingPiece) return;

    if (isPlayer) {
      history.push(snapshot());
      updateUndoBtn();
    }

    busy = true;
    selectedId = null;
    legalMoves = [];
    hintMove = null;

    var fromX = move.fromX;
    var fromY = move.fromY;
    var toX = move.toX;
    var toY = move.toY;

    var result = E.applyMoveRaw(state, move);
    state = result.state;
    lastMove = { fromX: fromX, fromY: fromY, toX: toX, toY: toY };
    if (isPlayer) {
      redMovesCount++;
      if (result.usedStarScreen) starWinUsed = true;
    }

    animPiece = {
      piece: result.moved,
      fromX: fromX,
      fromY: fromY,
      toX: toX,
      toY: toY,
      start: performance.now(),
      duration: result.iceSlide ? 300 : 210
    };

    if (result.capturedDecoy) {
      AudioFX.playPuff();
      spawnPuff(toX, toY);
    } else if (result.captured) {
      AudioFX.playCapture();
    } else {
      AudioFX.playMove();
    }

    requestRedraw();

    setTimeout(function () {
      animPiece = null;
      requestRedraw();

      if (result.capturedDecoy) {
        showStamp('假分身！', false);
        var puffLine = '噗——！中计啦，那是纸糊的分身！奖励你免费再走一步～';
        setDialogue(puffLine);
        pushChat('witch', puffLine);
        busy = false;
        updateTurnIndicator();
        return;
      }

      if (result.usedStarScreen && !(result.captured && result.captured.type === 'K')) {
        showToast('✨ 借用星星当炮架！', 1900);
      } else if (result.iceSlide) {
        showToast('❄ 冰河加速一路滑到底！', 1800);
      }

      // Immediate capture of real Black General!
      if (result.captured && result.captured.type === 'K' && !(result.captured.flags && result.captured.flags.isDecoy)) {
        busy = false;
        spawnMagicBurst(toX, toY, '#ffe39b');
        if (isPlayer && !beggedUndoUsed && !currentStage.isFreePlay) {
          openBegUndoModal();
        } else {
          showResult(isPlayer ? 'r' : 'b', 'capture');
        }
        return;
      }

      var blackInCheck = E.isInCheck(state, 'b');
      var redInCheck = E.isInCheck(state, 'r');

      // Check if an unexpected stage twist triggers BEFORE checking checkmate!
      if (isPlayer) {
        var didTwist = checkAndRunTwist({ blackInCheck: blackInCheck });
        if (didTwist) {
          var postRes = E.getGameResult(state);
          if (postRes.over) {
            busy = false;
            if (postRes.winner === 'r' && !beggedUndoUsed && !currentStage.isFreePlay) openBegUndoModal();
            else showResult(postRes.winner, postRes.reason);
            return;
          }
          state.turn = 'r';
          busy = false;
          updateTurnIndicator();
          requestRedraw();
          return;
        }
      }

      var endRes = E.getGameResult(state);
      if (endRes.over) {
        busy = false;
        if (endRes.winner === 'r' && !beggedUndoUsed && !currentStage.isFreePlay) {
          openBegUndoModal();
        } else {
          showResult(endRes.winner, endRes.reason);
        }
        return;
      }

      if (blackInCheck) {
        AudioFX.playCheck();
        showStamp('将！', true);
        shakeCard();
        var panic = ['哎呀！差点吓到星漪！', '喂喂，轻点将嘛～', '呜哇！让我想想怎么躲…'];
        setDialogue(panic[Math.floor(Math.random() * panic.length)]);
      } else if (redInCheck) {
        AudioFX.playCheck();
        showStamp('被将军！', true);
        shakeCard();
        setDialogue('嘻嘻～将军啦！快想想怎么救你的老帅吧！');
      } else if (isPlayer && result.captured) {
        var ouch = ['啊！我的棋子！', '手挺狠嘛，居然吃我子！', '哼，让你一个！'];
        setDialogue(ouch[Math.floor(Math.random() * ouch.length)]);
      }

      busy = false;
      updateTurnIndicator();
      if (state.turn === 'b') {
        scheduleAiTurn();
      }
    }, animPiece.duration + 16);
  }

  function onBoardTap(ev) {
    AudioFX.unlock();
    if (busy || gameOver || state.turn !== 'r') return;
    if (!chatPanel.classList.contains('hidden')) setChatOpen(false);
    var rect = boardCanvas.getBoundingClientRect();
    var clientX = ev.touches ? ev.touches[0].clientX : ev.clientX;
    var clientY = ev.touches ? ev.touches[0].clientY : ev.clientY;
    var px = clientX - rect.left;
    var py = clientY - rect.top;
    var sq = pxToBoard(px, py);
    if (!sq) {
      selectedId = null;
      legalMoves = [];
      requestRedraw();
      return;
    }

    if (selectedId) {
      for (var i = 0; i < legalMoves.length; i++) {
        var m = legalMoves[i];
        if (m.toX === sq.x && m.toY === sq.y) {
          executeMove(m, true);
          return;
        }
      }
    }

    var clicked = E.getPieceAt(state, sq.x, sq.y);
    if (clicked && clicked.side === 'r') {
      if (clicked.type === 'K' && unlockedSkillKey === 'charge' && !skillUsed) {
        activateSkill();
      }
      selectedId = clicked.id;
      legalMoves = E.getLegalMovesForPiece(state, clicked.id);
      if (clicked.type === 'H' && legalMoves.length === 0 && !(clicked.flags && clicked.flags.winged)) {
        showToast('这匹红马暂时动不了', 1900);
      }
      AudioFX.playMove();
      requestRedraw();
    } else if (clicked && clicked.type === 'STAR') {
      showToast('✨ 坚硬的星夜陨石，纹丝不动', 2000);
      spawnMagicBurst(sq.x, sq.y, '#9ec5ff');
      AudioFX.playPoke();
    } else {
      selectedId = null;
      legalMoves = [];
      requestRedraw();
    }
  }

  function pokeWitch(sourceEl) {
    AudioFX.unlock();
    AudioFX.playPoke();
    sourceEl.classList.remove('poked');
    void sourceEl.offsetWidth;
    sourceEl.classList.add('poked');
    burstStarsAtElement(sourceEl, 6);

    if (currentStage.getPokeClue && twistTriggered) {
      var clue = currentStage.getPokeClue(state);
      if (clue && Math.random() < 0.35) {
        setDialogue(clue);
        pushChat('witch', clue);
        return;
      }
    }

    var pool = twistTriggered
      ? (currentStage.postTwistPokeLines || currentStage.preTwistPokeLines)
      : (currentStage.preTwistPokeLines || ['别戳我啦，快落子呀！']);
    var line = pool[pokeIndex % pool.length];
    setDialogue(line);
    pokeIndex++;
  }

  function doHint() {
    AudioFX.unlock();
    if (busy || gameOver || state.turn !== 'r') return;
    var mv = E.getHint(state);
    if (!mv) return;
    hintMove = mv;
    selectedId = mv.pieceId;
    legalMoves = E.getLegalMovesForPiece(state, mv.pieceId);
    AudioFX.playPoke();
    setDialogue('好吧，悄悄帮你标一步～');
    showToast('已标出推荐走法', 1500);
    requestRedraw();
  }

  function doUndo() {
    AudioFX.unlock();
    if (userUndosLeft <= 0) {
      AudioFX.playPoke();
      btnUndo.classList.remove('shake-btn');
      void btnUndo.offsetWidth;
      btnUndo.classList.add('shake-btn');
      var noLine = '哼！本局 2 次悔棋已经用完啦，落子无悔懂不懂呀～';
      setDialogue(noLine);
      showToast('本局悔棋次数已用完 (0/2)', 1700);
      return;
    }
    if (aiTimer) {
      clearTimeout(aiTimer);
      aiTimer = null;
    }
    if (history.length === 0) return;
    var prev = history.pop();
    userUndosLeft = Math.max(0, userUndosLeft - 1);
    state = prev.state;
    lastMove = prev.lastMove;
    redMovesCount = prev.redMovesCount;
    twistTriggered = prev.twistTriggered;
    beggedUndoUsed = prev.beggedUndoUsed;
    unlockedSkillKey = prev.unlockedSkillKey;
    skillUsed = prev.skillUsed;
    gameOver = false;
    busy = false;
    selectedId = null;
    legalMoves = [];
    hintMove = null;
    animPiece = null;

    var undoLine = userUndosLeft > 0
      ? '好吧好吧，允许你悔这一步，还剩 ' + userUndosLeft + ' 次机会哦！'
      : '最后一次悔棋用掉咯，接下来不许反悔啦！';
    setDialogue(undoLine);
    renderChatChips();
    updateUndoBtn();
    resultModal.classList.add('hidden');
    updateContextBar();
    updateTurnIndicator();
    AudioFX.playMove();
    requestRedraw();
  }

  function openStageModal() {
    AudioFX.unlock();
    setChatOpen(false);
    var cleared = countClearedStages();
    progressTextEl.textContent = '已破关 ' + cleared + ' / 5 局星夜残局';
    stageListEl.innerHTML = '';
    for (var i = 0; i < S.list.length; i++) {
      (function (st) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'stage-item' + (st.id === currentStage.id ? ' active' : '');
        var isCleared = !!clearedMap[st.id];
        btn.innerHTML =
          '<div class="stage-item-info">' +
          '<div class="stage-item-badge">' + st.badge + '</div>' +
          '<div class="stage-item-title">' + st.title + '</div>' +
          '<div class="stage-item-sub">' + st.subtitle + '</div>' +
          '</div>' +
          '<span class="stage-star' + (isCleared ? ' cleared' : '') + '">' + (st.isFreePlay ? '♟' : (isCleared ? '★' : '☆')) + '</span>';
        btn.addEventListener('click', function () {
          AudioFX.playPoke();
          loadStage(st.id);
        });
        stageListEl.appendChild(btn);
      })(S.list[i]);
    }
    stageModal.classList.remove('hidden');
  }

  // Board rendering
  function resizeBoard() {
    var rect = boardWrap.getBoundingClientRect();
    var availW = Math.max(260, Math.floor(rect.width || 360));
    cell = Math.floor((availW - 46) / 8);
    padX = Math.floor((availW - cell * 8) / 2);
    padY = Math.max(24, Math.floor(cell * 0.68));
    bWidth = availW;
    bHeight = cell * 9 + padY * 2;
    dpr = Math.min(window.devicePixelRatio || 1, 2);

    boardCanvas.width = Math.round(bWidth * dpr);
    boardCanvas.height = Math.round(bHeight * dpr);
    boardCanvas.style.width = bWidth + 'px';
    boardCanvas.style.height = bHeight + 'px';
    requestRedraw();
  }

  function drawCornerMark(ctx, bx, by, leftOk, rightOk) {
    var pt = boardToPx(bx, by);
    var gap = Math.max(3, cell * 0.1);
    var len = Math.max(5, cell * 0.19);
    ctx.strokeStyle = '#5b391a';
    ctx.lineWidth = 1.25;
    function seg(sx, sy) {
      ctx.beginPath();
      ctx.moveTo(pt.px + sx * gap, pt.py + sy * (gap + len));
      ctx.lineTo(pt.px + sx * gap, pt.py + sy * gap);
      ctx.lineTo(pt.px + sx * (gap + len), pt.py + sy * gap);
      ctx.stroke();
    }
    if (leftOk) { seg(-1, -1); seg(-1, 1); }
    if (rightOk) { seg(1, -1); seg(1, 1); }
  }

  function drawWoodBoard(ctx, now) {
    var bg = ctx.createLinearGradient(0, 0, bWidth, bHeight);
    bg.addColorStop(0, '#edd1a1');
    bg.addColorStop(0.5, '#e3be84');
    bg.addColorStop(1, '#d3a568');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, bWidth, bHeight);

    ctx.save();
    ctx.strokeStyle = 'rgba(130, 82, 34, 0.065)';
    ctx.lineWidth = 1;
    for (var y = 6; y < bHeight; y += 9) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(bWidth * 0.3, y + Math.sin(y * 0.12) * 3, bWidth * 0.7, y - Math.cos(y * 0.09) * 3, bWidth, y);
      ctx.stroke();
    }
    ctx.restore();

    ctx.strokeStyle = '#734921';
    ctx.lineWidth = 5;
    ctx.strokeRect(2.5, 2.5, bWidth - 5, bHeight - 5);

    var left = padX;
    var right = padX + 8 * cell;
    var top = padY;
    var bottom = padY + 9 * cell;
    var riverTop = padY + 4 * cell;
    var riverBottom = padY + 5 * cell;

    if (state.env && state.env.frozenRiver) {
      var ice = ctx.createLinearGradient(left, riverTop, right, riverBottom);
      ice.addColorStop(0, 'rgba(125, 211, 252, 0.56)');
      ice.addColorStop(0.5, 'rgba(224, 242, 254, 0.72)');
      ice.addColorStop(1, 'rgba(56, 189, 248, 0.55)');
      ctx.fillStyle = ice;
      ctx.fillRect(left, riverTop, right - left, cell);

      var sweep = ((now * 0.06) % (bWidth + 80)) - 40;
      var sh = ctx.createLinearGradient(sweep - 35, riverTop, sweep + 35, riverBottom);
      sh.addColorStop(0, 'rgba(255,255,255,0)');
      sh.addColorStop(0.5, 'rgba(255,255,255,0.55)');
      sh.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sh;
      ctx.fillRect(left, riverTop, right - left, cell);
    }

    ctx.strokeStyle = '#4e3117';
    ctx.lineWidth = 2;
    ctx.strokeRect(left - 3, top - 3, (right - left) + 6, (bottom - top) + 6);

    ctx.lineWidth = 1.25;
    for (var r = 0; r < 10; r++) {
      var ry = padY + r * cell;
      ctx.beginPath();
      ctx.moveTo(left, ry);
      ctx.lineTo(right, ry);
      ctx.stroke();
    }
    for (var c = 0; c < 9; c++) {
      var cx = padX + c * cell;
      if (c === 0 || c === 8) {
        ctx.beginPath();
        ctx.moveTo(cx, top);
        ctx.lineTo(cx, bottom);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(cx, top);
        ctx.lineTo(cx, riverTop);
        ctx.moveTo(cx, riverBottom);
        ctx.lineTo(cx, bottom);
        ctx.stroke();
      }
    }

    ctx.beginPath();
    ctx.moveTo(padX + 3 * cell, padY);
    ctx.lineTo(padX + 5 * cell, padY + 2 * cell);
    ctx.moveTo(padX + 5 * cell, padY);
    ctx.lineTo(padX + 3 * cell, padY + 2 * cell);
    ctx.moveTo(padX + 3 * cell, padY + 7 * cell);
    ctx.lineTo(padX + 5 * cell, padY + 9 * cell);
    ctx.moveTo(padX + 5 * cell, padY + 7 * cell);
    ctx.lineTo(padX + 3 * cell, padY + 9 * cell);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 226, 150, 0.14)';
    ctx.fillRect(padX + 3 * cell, padY, 2 * cell, 2 * cell);
    ctx.fillRect(padX + 3 * cell, padY + 7 * cell, 2 * cell, 2 * cell);

    var marks = [
      [1, 2], [7, 2], [1, 7], [7, 7],
      [0, 3], [2, 3], [4, 3], [6, 3], [8, 3],
      [0, 6], [2, 6], [4, 6], [6, 6], [8, 6]
    ];
    for (var i = 0; i < marks.length; i++) {
      var mx = marks[i][0];
      var my = marks[i][1];
      drawCornerMark(ctx, mx, my, mx > 0, mx < 8);
    }

    ctx.save();
    ctx.font = '700 ' + Math.round(cell * 0.44) + 'px "KaiTi", "STKaiti", "Songti SC", "Microsoft YaHei", serif';
    ctx.fillStyle = (state.env && state.env.frozenRiver) ? '#0c4a6e' : 'rgba(78, 49, 23, 0.72)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var midY = riverTop + cell * 0.5;
    ctx.fillText(state.env && state.env.frozenRiver ? '冰 封' : '楚 河', padX + 2 * cell, midY);
    ctx.fillText(state.env && state.env.frozenRiver ? '星 河' : '汉 界', padX + 6 * cell, midY);
    ctx.restore();
  }

  function drawPiece(ctx, p, px, py, radius, now) {
    var flags = p.flags || {};

    var ox = 0;
    var oy = 0;
    if (flags.realBoss && !gameOver) {
      var cycle = now % 3200;
      if (cycle > 2400 && cycle < 2850) {
        ox = Math.sin(now * 0.08) * 1.4;
      }
    }

    ctx.save();
    ctx.translate(px + ox, py + oy);

    if (p.type === 'STAR') {
      var pulse = 0.85 + Math.sin(now * 0.006) * 0.15;
      var glow = ctx.createRadialGradient(0, 0, radius * 0.2, 0, 0, radius * 1.25);
      glow.addColorStop(0, 'rgba(186, 230, 253, 0.9)');
      glow.addColorStop(0.55, 'rgba(56, 189, 248, 0.4)');
      glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e0f2fe';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (var s = 0; s < 10; s++) {
        var r = s % 2 === 0 ? radius * 0.96 * pulse : radius * 0.48 * pulse;
        var a = -Math.PI / 2 + (s * Math.PI) / 5 + Math.sin(now * 0.002) * 0.06;
        if (s === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#0c4a6e';
      ctx.font = '800 ' + Math.round(radius * 0.72) + 'px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('星', 0, 1);
      ctx.restore();
      return;
    }

    if (flags.kingCharged) {
      var halo = ctx.createRadialGradient(0, 0, radius * 0.5, 0, 0, radius * 1.4);
      halo.addColorStop(0, 'rgba(255, 215, 74, 0.75)');
      halo.addColorStop(1, 'rgba(255, 190, 40, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (flags.magicRook) {
      var mGlow = ctx.createRadialGradient(0, 0, radius * 0.5, 0, 0, radius * 1.32);
      mGlow.addColorStop(0, 'rgba(167, 139, 250, 0.7)');
      mGlow.addColorStop(1, 'rgba(167, 139, 250, 0)');
      ctx.fillStyle = mGlow;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.32, 0, Math.PI * 2);
      ctx.fill();
    }

    if (flags.winged) {
      var flap = Math.sin(now * 0.01) * 0.18;
      ctx.fillStyle = 'rgba(255, 248, 220, 0.96)';
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 1.4;
      [-1, 1].forEach(function (dir) {
        ctx.save();
        ctx.scale(dir, 1);
        ctx.rotate(flap - 0.15);
        ctx.beginPath();
        ctx.moveTo(radius * 0.65, 2);
        ctx.quadraticCurveTo(radius * 1.55, -radius * 0.9, radius * 1.25, radius * 0.1);
        ctx.quadraticCurveTo(radius * 1.15, radius * 0.45, radius * 0.68, radius * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });
    }

    var isSel = p.id === selectedId;
    var thickness = Math.max(2.6, radius * 0.16);
    var liftY = isSel ? -2.8 : 0;

    // Soft cast shadow on wooden board
    ctx.fillStyle = isSel ? 'rgba(26, 12, 2, 0.42)' : 'rgba(30, 14, 4, 0.36)';
    ctx.beginPath();
    ctx.ellipse(1.5, thickness + (isSel ? 4.2 : 2.2), radius * 1.01, radius * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();

    if (liftY !== 0) {
      ctx.translate(0, liftY);
    }

    // 3D cylindrical bottom thickness edge
    var sideGrad = ctx.createLinearGradient(-radius, 0, radius, 0);
    if (p.side === 'r') {
      sideGrad.addColorStop(0, '#c08e52');
      sideGrad.addColorStop(0.5, '#8c5a29');
      sideGrad.addColorStop(1, '#6b3e17');
    } else {
      sideGrad.addColorStop(0, '#99876d');
      sideGrad.addColorStop(0.5, '#5c4e3b');
      sideGrad.addColorStop(1, '#443828');
    }
    ctx.fillStyle = sideGrad;
    ctx.beginPath();
    ctx.arc(0, thickness, radius, 0, Math.PI * 2);
    ctx.fill();

    // Top wooden face with warm radial highlight
    var topGrad = ctx.createRadialGradient(-radius * 0.28, -radius * 0.36, radius * 0.08, 0, 0, radius * 1.08);
    if (p.side === 'r') {
      topGrad.addColorStop(0, '#fffaf0');
      topGrad.addColorStop(0.55, '#f6e4c1');
      topGrad.addColorStop(1, '#dcba84');
    } else {
      topGrad.addColorStop(0, '#f8f2e4');
      topGrad.addColorStop(0.54, '#e5d8bf');
      topGrad.addColorStop(1, '#c2b092');
    }
    ctx.fillStyle = topGrad;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();

    // Crisp outer rim
    ctx.strokeStyle = p.side === 'r' ? '#b5844c' : '#8a785e';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Carved specular highlight arc along top-left edge
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.91, Math.PI * 1.08, Math.PI * 1.88);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Carved concentric inner rings
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.81, 0, Math.PI * 2);
    ctx.strokeStyle = p.side === 'r' ? 'rgba(184, 20, 20, 0.76)' : 'rgba(21, 30, 43, 0.72)';
    ctx.lineWidth = 1.45;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.75, 0, Math.PI * 2);
    ctx.strokeStyle = p.side === 'r' ? 'rgba(184, 20, 20, 0.25)' : 'rgba(21, 30, 43, 0.22)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    if (isSel) {
      ctx.beginPath();
      ctx.arc(0, 0, radius + 3.2, 0, Math.PI * 2);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }

    // Embossed carved calligraphy character
    ctx.font = '900 ' + Math.round(radius * 1.06) + 'px "KaiTi", "STKaiti", "Songti SC", "Microsoft YaHei", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.fillText(E.getLabel(p), 0, 1.9);
    ctx.fillStyle = p.side === 'r' ? '#b81414' : '#151e2b';
    ctx.fillText(E.getLabel(p), 0, 0.8);

    if (flags.escapedPalace && p.side === 'b') {
      ctx.save();
      ctx.translate(-radius * 0.1, -radius * 0.78);
      ctx.rotate(-0.18);
      ctx.fillStyle = '#1e2f63';
      ctx.strokeStyle = '#ffd86b';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(0, 3, radius * 0.62, radius * 0.16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-radius * 0.34, 2);
      ctx.lineTo(radius * 0.08, -radius * 0.62);
      ctx.lineTo(radius * 0.34, 2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe39b';
      ctx.beginPath();
      ctx.arc(radius * 0.08, -radius * 0.25, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (flags.kingCharged && p.side === 'r') {
      ctx.save();
      ctx.translate(0, -radius * 0.85);
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-radius * 0.42, 4);
      ctx.lineTo(-radius * 0.46, -radius * 0.3);
      ctx.lineTo(-radius * 0.18, -radius * 0.05);
      ctx.lineTo(0, -radius * 0.4);
      ctx.lineTo(radius * 0.18, -radius * 0.05);
      ctx.lineTo(radius * 0.46, -radius * 0.3);
      ctx.lineTo(radius * 0.42, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (flags.realBoss && !gameOver) {
      var sc = now % 3200;
      if (sc > 2100 && sc < 3050) {
        var dropY = -radius * 0.4 + ((sc - 2100) / 950) * 6;
        ctx.save();
        ctx.translate(radius * 0.72, dropY);
        ctx.fillStyle = '#60a5fa';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(0, -5);
        ctx.quadraticCurveTo(4.2, 1.5, 0, 5);
        ctx.quadraticCurveTo(-4.2, 1.5, 0, -5);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    if (flags.magicRook) {
      var ang = now * 0.005;
      ctx.fillStyle = '#ffe39b';
      ctx.beginPath();
      ctx.arc(Math.cos(ang) * radius * 0.92, Math.sin(ang) * radius * 0.92, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function renderBoard(now) {
    var ctx = boardCanvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, bWidth, bHeight);

    drawWoodBoard(ctx, now);

    if (lastMove) {
      var fPt = boardToPx(lastMove.fromX, lastMove.fromY);
      var tPt = boardToPx(lastMove.toX, lastMove.toY);
      ctx.save();
      ctx.strokeStyle = 'rgba(37, 99, 235, 0.55)';
      ctx.setLineDash([4, 3]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(fPt.px, fPt.py);
      ctx.lineTo(tPt.px, tPt.py);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(59, 130, 246, 0.25)';
      ctx.beginPath();
      ctx.arc(fPt.px, fPt.py, cell * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (hintMove && !gameOver) {
      var hf = boardToPx(hintMove.fromX, hintMove.fromY);
      var ht = boardToPx(hintMove.toX, hintMove.toY);
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.92)';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hf.px, hf.py);
      ctx.lineTo(ht.px, ht.py);
      ctx.stroke();
      ctx.fillStyle = 'rgba(245, 158, 11, 0.95)';
      ctx.beginPath();
      ctx.arc(ht.px, ht.py, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    var radius = Math.floor(cell * 0.44);
    for (var i = 0; i < state.pieces.length; i++) {
      var p = state.pieces[i];
      if (animPiece && p.id === animPiece.piece.id) continue;
      var pt = boardToPx(p.x, p.y);
      drawPiece(ctx, p, pt.px, pt.py, radius, now);
    }

    if (legalMoves.length > 0 && !busy && !gameOver) {
      for (var m = 0; m < legalMoves.length; m++) {
        var mv = legalMoves[m];
        var mp = boardToPx(mv.toX, mv.toY);
        var occ = E.getPieceAt(state, mv.toX, mv.toY);
        if (occ) {
          ctx.save();
          ctx.strokeStyle = mv.usedStarScreen ? '#38bdf8' : 'rgba(220, 38, 38, 0.9)';
          ctx.lineWidth = 3;
          var pr = radius + 2 + Math.sin(now * 0.008) * 1.6;
          ctx.beginPath();
          ctx.arc(mp.px, mp.py, pr, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.save();
          ctx.fillStyle = mv.iceSlide ? 'rgba(14, 165, 233, 0.82)' : 'rgba(34, 197, 94, 0.85)';
          ctx.strokeStyle = '#fff';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(mp.px, mp.py, Math.max(5, cell * 0.14), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    }

    if (animPiece) {
      var elapsed = now - animPiece.start;
      var t = Math.min(1, Math.max(0, elapsed / animPiece.duration));
      var ease = 1 - Math.pow(1 - t, 3);
      var aFrom = boardToPx(animPiece.fromX, animPiece.fromY);
      var aTo = boardToPx(animPiece.toX, animPiece.toY);
      var ax = aFrom.px + (aTo.px - aFrom.px) * ease;
      var ay = aFrom.py + (aTo.py - aFrom.py) * ease - Math.sin(t * Math.PI) * 8;
      drawPiece(ctx, animPiece.piece, ax, ay, radius * (1 + Math.sin(t * Math.PI) * 0.07), now);
    }

    for (var ri = magicRings.length - 1; ri >= 0; ri--) {
      var rg = magicRings[ri];
      var rt = (now - rg.start) / rg.duration;
      if (rt >= 1) {
        magicRings.splice(ri, 1);
        continue;
      }
      ctx.save();
      ctx.strokeStyle = rg.color;
      ctx.globalAlpha = 1 - rt;
      ctx.lineWidth = 3 * (1 - rt * 0.6);
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, radius * (0.5 + rt * 1.9), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    for (var pi = particles.length - 1; pi >= 0; pi--) {
      var ptc = particles[pi];
      ptc.x += ptc.vx;
      ptc.y += ptc.vy;
      ptc.vy += 0.06;
      ptc.life -= ptc.decay;
      if (ptc.life <= 0) {
        particles.splice(pi, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = Math.max(0, ptc.life);
      ctx.fillStyle = ptc.color;
      if (ptc.star) {
        ctx.translate(ptc.x, ptc.y);
        ctx.beginPath();
        ctx.moveTo(0, -ptc.size * 1.5);
        ctx.lineTo(ptc.size * 0.45, -ptc.size * 0.45);
        ctx.lineTo(ptc.size * 1.5, 0);
        ctx.lineTo(ptc.size * 0.45, ptc.size * 0.45);
        ctx.lineTo(0, ptc.size * 1.5);
        ctx.lineTo(-ptc.size * 0.45, ptc.size * 0.45);
        ctx.lineTo(-ptc.size * 1.5, 0);
        ctx.lineTo(-ptc.size * 0.45, -ptc.size * 0.45);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(ptc.x, ptc.y, ptc.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Animated starry sky backdrop
  var stars = [];
  var meteors = [];
  var skyW = 430;
  var skyH = 860;

  function initSky() {
    var rect = phoneShell.getBoundingClientRect();
    skyW = Math.max(300, Math.floor(rect.width || 430));
    skyH = Math.max(560, Math.floor(rect.height || 860));
    var sdpr = Math.min(window.devicePixelRatio || 1, 2);
    skyCanvas.width = Math.round(skyW * sdpr);
    skyCanvas.height = Math.round(skyH * sdpr);
    skyCanvas.style.width = skyW + 'px';
    skyCanvas.style.height = skyH + 'px';
    stars = [];
    for (var i = 0; i < 68; i++) {
      stars.push({
        x: Math.random() * skyW,
        y: Math.random() * skyH,
        r: 0.7 + Math.random() * 1.8,
        phase: Math.random() * Math.PI * 2,
        spd: 0.0012 + Math.random() * 0.0024,
        drift: 0.05 + Math.random() * 0.14,
        gold: Math.random() < 0.36
      });
    }
  }

  function renderSky(now) {
    var ctx = skyCanvas.getContext('2d');
    var sdpr = skyCanvas.width / Math.max(1, skyW);
    ctx.setTransform(sdpr, 0, 0, sdpr, 0, 0);
    ctx.clearRect(0, 0, skyW, skyH);

    var neb = ctx.createRadialGradient(skyW * 0.78, skyH * 0.11, 8, skyW * 0.78, skyH * 0.11, skyW * 0.56);
    neb.addColorStop(0, 'rgba(130, 165, 255, 0.25)');
    neb.addColorStop(1, 'rgba(130, 165, 255, 0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, skyW, skyH * 0.45);

    ctx.save();
    ctx.translate(34, 34);
    ctx.fillStyle = 'rgba(255, 232, 168, 0.16)';
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    for (var i = 0; i < stars.length; i++) {
      var st = stars[i];
      st.y += st.drift;
      if (st.y > skyH + 6) {
        st.y = -6;
        st.x = Math.random() * skyW;
      }
      var alpha = 0.28 + (Math.sin(now * st.spd + st.phase) * 0.5 + 0.5) * 0.72;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = st.gold ? '#ffe4a1' : '#dbeafe';
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (meteors.length === 0 && Math.random() < 0.004) {
      meteors.push({
        x: Math.random() * skyW * 0.8 + skyW * 0.1,
        y: Math.random() * skyH * 0.22,
        vx: -4.2,
        vy: 2.3,
        life: 1
      });
    }
    for (var m = meteors.length - 1; m >= 0; m--) {
      var mt = meteors[m];
      mt.x += mt.vx;
      mt.y += mt.vy;
      mt.life -= 0.02;
      if (mt.life <= 0) {
        meteors.splice(m, 1);
        continue;
      }
      var mg = ctx.createLinearGradient(mt.x, mt.y, mt.x - mt.vx * 14, mt.y - mt.vy * 14);
      mg.addColorStop(0, 'rgba(255, 236, 179,' + mt.life + ')');
      mg.addColorStop(1, 'rgba(255, 236, 179, 0)');
      ctx.strokeStyle = mg;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(mt.x, mt.y);
      ctx.lineTo(mt.x - mt.vx * 14, mt.y - mt.vy * 14);
      ctx.stroke();
    }
  }

  function requestRedraw() {
    boardNeedsRedraw = true;
  }

  function loop(now) {
    renderSky(now);
    if (boardNeedsRedraw || animPiece || particles.length > 0 || magicRings.length > 0 ||
        (state && state.env && state.env.frozenRiver) ||
        (state && state.pieces.some(function (p) {
          var f = p.flags || {};
          return p.type === 'STAR' || f.winged || f.realBoss || f.magicRook || f.kingCharged;
        })) ||
        legalMoves.length > 0) {
      renderBoard(now);
      boardNeedsRedraw = false;
    }
    requestAnimationFrame(loop);
  }

  // Event bindings
  boardCanvas.addEventListener('click', onBoardTap);
  witchCard.addEventListener('click', function () { pokeWitch(witchCard); });
  witchAvatarBtn.addEventListener('click', function () { pokeWitch(witchAvatarBtn); });
  speechBubble.addEventListener('click', function () {
    setChatOpen(chatPanel.classList.contains('hidden'));
  });
  btnChatToggle.addEventListener('click', function () {
    AudioFX.unlock();
    AudioFX.playPoke();
    setChatOpen(chatPanel.classList.contains('hidden'));
  });
  btnChatClose.addEventListener('click', function () { setChatOpen(false); });
  chatForm.addEventListener('submit', function (ev) {
    ev.preventDefault();
    sendChatMessage(chatInput.value);
  });

  btnSkill.addEventListener('click', activateSkill);
  btnHint.addEventListener('click', doHint);
  btnUndo.addEventListener('click', doUndo);
  btnRestart.addEventListener('click', function () {
    AudioFX.unlock();
    AudioFX.playPoke();
    loadStage(currentStage.id);
  });
  btnStages.addEventListener('click', openStageModal);
  btnCloseStageModal.addEventListener('click', function () {
    stageModal.classList.add('hidden');
  });
  stageModal.addEventListener('click', function (ev) {
    if (ev.target === stageModal) stageModal.classList.add('hidden');
  });

  btnBegReject.addEventListener('click', handleBegReject);
  btnBegAccept.addEventListener('click', handleBegAccept);
  begHole.addEventListener('click', function () {
    AudioFX.playPoke();
    showToast('别点啦，按钮被星漪藏进帽子里了！', 1800);
  });

  btnResultRetry.addEventListener('click', function () {
    AudioFX.unlock();
    loadStage(currentStage.id);
  });
  btnResultNext.addEventListener('click', function () {
    AudioFX.unlock();
    var idx = S.list.indexOf(currentStage);
    var next = S.list[Math.min(S.list.length - 1, idx + 1)];
    loadStage(next.id);
  });

  btnMute.addEventListener('click', function () {
    var m = AudioFX.toggleMute();
    btnMute.textContent = m ? '🔇' : '🔊';
  });

  btnDyPreview.addEventListener('click', function () {
    var active = !dyMockOverlay.classList.contains('hidden');
    dyMockOverlay.classList.toggle('hidden', active);
    btnDyPreview.classList.toggle('active', !active);
  });

  window.addEventListener('resize', function () {
    initSky();
    resizeBoard();
  });

  // Boot
  initSky();
  loadStage('stage-1');
  resizeBoard();
  requestAnimationFrame(loop);
})(window);
