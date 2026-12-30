(function (global) {
  'use strict';

  var NS = global.WitchXiangqi = global.WitchXiangqi || {};
  var E = NS.Engine;

  function findEmptyNear(state, candidates) {
    for (var i = 0; i < candidates.length; i++) {
      var c = candidates[i];
      if (E.inBounds(c.x, c.y) && !E.getPieceAt(state, c.x, c.y)) {
        return c;
      }
    }
    return null;
  }

  function pickSafestOuterSquare(state, candidates) {
    var grid = E.buildGrid(state.pieces);
    var best = null;
    var bestScore = -99999;
    for (var i = 0; i < candidates.length; i++) {
      var c = candidates[i];
      if (!E.inBounds(c.x, c.y) || E.getPieceAt(state, c.x, c.y)) continue;
      var attacked = E.isSquareAttackedBy(state.pieces, grid, state.env, c.x, c.y, 'r');
      var rk = E.findRealKing(state.pieces, 'r');
      var sameFileRisk = (rk && rk.x === c.x) ? -25 : 0;
      var distFromRedKing = rk ? Math.abs(rk.x - c.x) + Math.abs(rk.y - c.y) : 5;
      var score = (attacked ? -200 : 100) + sameFileRisk + distFromRedKing;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  function triggerEscapePalace(state) {
    var bk = E.findRealKing(state.pieces, 'b');
    if (!bk) return null;
    var fromX = bk.x;
    var fromY = bk.y;
    var candidates = [
      { x: 1, y: 1 }, { x: 7, y: 1 },
      { x: 1, y: 2 }, { x: 7, y: 2 },
      { x: 0, y: 1 }, { x: 8, y: 1 },
      { x: 2, y: 2 }, { x: 6, y: 2 },
      { x: 0, y: 3 }, { x: 8, y: 3 },
      { x: 1, y: 3 }, { x: 7, y: 3 }
    ];
    var dest = pickSafestOuterSquare(state, candidates);
    if (!dest) return null;
    bk.x = dest.x;
    bk.y = dest.y;
    bk.flags = bk.flags || {};
    bk.flags.escapedPalace = true;
    return {
      type: 'escape',
      stamp: '老将出宫！',
      dialogue: '嘻嘻～谁说「将」不能翻墙出来透透气啦？我的棋子我有解释权，来抓我呀！',
      fxCoords: [{ x: fromX, y: fromY }, { x: dest.x, y: dest.y }],
      highlightPieceId: bk.id,
      keepBlackTurn: false
    };
  }

  function triggerPawnToRook(state) {
    var pawns = state.pieces.filter(function (p) { return p.side === 'b' && p.type === 'P'; });
    if (pawns.length === 0) return null;
    var target = pawns[0];
    for (var i = 0; i < pawns.length; i++) {
      if (pawns[i].x === 2) { target = pawns[i]; break; }
    }
    target.type = 'R';
    target.flags = target.flags || {};
    target.flags.magicRook = true;
    return {
      type: 'promote',
      stamp: '卒变大车！',
      dialogue: '锵锵！河边站岗的小卒其实一直藏着驾照，现在升职成「车」啦！',
      fxCoords: [{ x: target.x, y: target.y }],
      highlightPieceId: target.id,
      unlockSkill: 'wings'
    };
  }

  function triggerFrozenRiverAndStar(state) {
    state.env.frozenRiver = true;
    var bk = E.findRealKing(state.pieces, 'b');
    var starX = bk ? bk.x : 5;
    var candidates = [
      { x: starX, y: 4 },
      { x: starX, y: 3 },
      { x: starX, y: 5 },
      { x: 5, y: 4 },
      { x: 4, y: 4 },
      { x: 3, y: 4 }
    ];
    var pos = findEmptyNear(state, candidates);
    var fx = [];
    var starId = null;
    if (pos) {
      var star = E.makePiece('n', 'STAR', pos.x, pos.y, { starStone: true });
      state.pieces.push(star);
      starId = star.id;
      fx.push(pos);
    }
    return {
      type: 'freeze',
      stamp: '河面结冰！',
      dialogue: '哎呀起霜啦，河面一下子冻得滑溜溜！顺便放颗星石镇镇场子，嘻嘻～',
      fxCoords: fx,
      highlightPieceId: starId
    };
  }

  function triggerShadowClones(state) {
    var bk = E.findRealKing(state.pieces, 'b');
    if (!bk) return null;
    bk.flags = bk.flags || {};
    bk.flags.realBoss = true;

    var palaceTop = [
      { x: 3, y: 0 }, { x: 4, y: 0 }, { x: 5, y: 0 },
      { x: 4, y: 1 }, { x: 3, y: 2 }, { x: 5, y: 2 }
    ];
    var slots = [];
    slots.push({ x: bk.x, y: bk.y });
    for (var i = 0; i < palaceTop.length && slots.length < 3; i++) {
      var s = palaceTop[i];
      if (s.x === bk.x && s.y === bk.y) continue;
      if (!E.getPieceAt(state, s.x, s.y)) {
        slots.push(s);
      }
    }
    if (slots.length < 2) return null;

    var realIdx = Math.floor(Math.random() * slots.length);
    var fx = [];
    for (var j = 0; j < slots.length; j++) {
      fx.push({ x: slots[j].x, y: slots[j].y });
      if (j === realIdx) {
        bk.x = slots[j].x;
        bk.y = slots[j].y;
        bk.flags.realBoss = true;
        bk.flags.isDecoy = false;
      } else {
        var decoy = E.makePiece('b', 'K', slots[j].x, slots[j].y, { isDecoy: true });
        state.pieces.push(decoy);
      }
    }

    return {
      type: 'clones',
      stamp: '真假老将！',
      dialogue: '砰砰砰！镜花水月，虚实难辨～这回猜猜看哪一个才是真的吧！',
      fxCoords: fx,
      highlightPieceId: null
    };
  }

  function triggerFinalChaos(state) {
    var bk = E.findRealKing(state.pieces, 'b');
    var fx = [];
    if (bk) {
      fx.push({ x: bk.x, y: bk.y });
      var dest = findEmptyNear(state, [
        { x: 4, y: 4 }, { x: 3, y: 4 }, { x: 5, y: 4 }, { x: 2, y: 4 }, { x: 6, y: 4 }
      ]);
      if (dest) {
        bk.x = dest.x;
        bk.y = dest.y;
        bk.flags = bk.flags || {};
        bk.flags.escapedPalace = true;
        fx.push(dest);
      }
    }
    var rooks = state.pieces.filter(function (p) { return p.side === 'r' && p.type === 'R'; });
    if (rooks.length > 0) {
      var victim = rooks[rooks.length - 1];
      for (var i = 0; i < rooks.length; i++) {
        if (rooks[i].x === 8) { victim = rooks[i]; break; }
      }
      victim.type = 'P';
      victim.flags = victim.flags || {};
      victim.flags.shrunk = true;
      fx.push({ x: victim.x, y: victim.y });
    }
    return {
      type: 'chaos',
      stamp: '星夜乱斗！',
      dialogue: '嘘～给你的车施了个缩小术，顺便带老将来河边吹吹风！嘻嘻～',
      fxCoords: fx,
      highlightPieceId: bk ? bk.id : null,
      unlockSkill: 'charge'
    };
  }

  var STAGES = [
    {
      id: 'stage-1',
      index: 1,
      badge: '残局 1/5 · 星夜初见',
      title: '星夜初见 · 车马炮破阵',
      subtitle: '红方先行，试试破解这盘经典残局～',
      winTitle: '九宫格保安队长',
      winDialogue: '呜呜呜！明明都翻出来躲好了还是被你抓到，算你厉害！',
      winAfterBegDialogue: '呜呜…这回真没按钮可以扣了，星漪甘拜下风啦！',
      loseDialogue: '嘿嘿，这局我守住啦！要不要再来一盘？',
      openingDialogue: '夜色正好，这盘残局我执黑守阵，你先走别手滑呀～',
      preTwistPokeLines: [
        '别戳我帽子啦！上面的小星星掉下来算你的～',
        '别发呆啦，你先走嘛～',
        '我下棋很规矩的，真的，你先走嘛～'
      ],
      postTwistPokeLines: [
        '别瞪我呀，老将本来就爱散步嘛～',
        '追不上吧？略略略～',
        '好啦好啦，不准笑我的迷你小帽子！'
      ],
      createPieces: function () {
        return [
          E.makePiece('b', 'K', 4, 0),
          E.makePiece('b', 'A', 3, 1),
          E.makePiece('b', 'A', 5, 1),
          E.makePiece('b', 'E', 2, 0),
          E.makePiece('b', 'E', 6, 2),
          E.makePiece('b', 'R', 8, 2),
          E.makePiece('b', 'H', 6, 3),
          E.makePiece('b', 'P', 3, 7),
          E.makePiece('r', 'K', 4, 9),
          E.makePiece('r', 'A', 3, 9),
          E.makePiece('r', 'R', 1, 3),
          E.makePiece('r', 'C', 2, 6),
          E.makePiece('r', 'H', 7, 4),
          E.makePiece('r', 'P', 4, 4)
        ];
      },
      twistTrigger: 'onCheck',
      applyTwist: triggerEscapePalace
    },
    {
      id: 'stage-2',
      index: 2,
      badge: '残局 2/5 · 轻舟过河',
      title: '轻舟过河 · 困马突围',
      subtitle: '红方先行，看看如何打开突破口～',
      winTitle: '空中马术大师',
      winDialogue: '可恶！给马装翅膀这么帅的招数居然被你学去了！',
      winAfterBegDialogue: '好啦好啦不扣按钮了，你赢你赢！下次我一定赢回来！',
      loseDialogue: '嘿嘿，我的黑车挺猛吧！要不要再来一局？',
      openingDialogue: '这局阵型挺有意思吧？红方先走，请落子～',
      preTwistPokeLines: [
        '别戳我啦，先走一步看看嘛～',
        '说不定局势会有意想不到的变化呢。',
        '盯着我的小卒干嘛，它只是个普通站岗兵嘛。'
      ],
      postTwistPokeLines: [
        '哎呀，小卒升职了我也没办法，它太努力啦～',
        '这下该你头疼咯，哼哼！',
        '别光顾着看棋盘，仔细想想怎么应对呀～'
      ],
      skills: {
        wings: {
          label: '✨ 给红马装上翅膀',
          doneLabel: '🪽 红马已展翅',
          stamp: '飞马登场！',
          dialogue: '喂！！谁准你借我的星光魔法给马装翅膀的啊！',
          apply: function (state) {
            var h = state.pieces.filter(function (p) { return p.side === 'r' && p.type === 'H'; });
            if (h.length === 0) return false;
            h[0].flags = h[0].flags || {};
            h[0].flags.winged = true;
            return { x: h[0].x, y: h[0].y, id: h[0].id };
          }
        }
      },
      createPieces: function () {
        return [
          E.makePiece('b', 'K', 4, 0),
          E.makePiece('b', 'A', 3, 0),
          E.makePiece('b', 'A', 5, 2),
          E.makePiece('b', 'E', 2, 0),
          E.makePiece('b', 'E', 6, 0),
          E.makePiece('b', 'R', 8, 1),
          E.makePiece('b', 'H', 2, 2),
          E.makePiece('b', 'P', 4, 3),
          E.makePiece('b', 'P', 6, 3),
          E.makePiece('b', 'P', 5, 4),
          E.makePiece('b', 'P', 2, 4),
          E.makePiece('b', 'P', 4, 7),
          E.makePiece('r', 'K', 4, 9),
          E.makePiece('r', 'A', 5, 9),
          E.makePiece('r', 'R', 0, 4),
          E.makePiece('r', 'H', 5, 3),
          E.makePiece('r', 'C', 7, 7),
          E.makePiece('r', 'P', 3, 4)
        ];
      },
      twistTrigger: 'afterRedMove1',
      applyTwist: triggerPawnToRook
    },
    {
      id: 'stage-3',
      index: 3,
      badge: '残局 3/5 · 霜华渡口',
      title: '霜华渡口 · 重炮攻势',
      subtitle: '隔河相望，如何借力打出致命一击？',
      winTitle: '炮打星星大师',
      starWinDialogue: '呜哇！！我放的那颗星星怎么变成你的炮架了啊！！太犯规了！',
      winDialogue: '哼，今晚河面太滑了才让我失误的，不算不算！',
      winAfterBegDialogue: '行吧行吧，星漪认输！这颗星星送你当纪念品好啦！',
      loseDialogue: '霜华封河，这波防守我自己都想鼓掌了～',
      openingDialogue: '夜深起霜了，河边有点凉，请多指教～',
      preTwistPokeLines: [
        '这一局双炮很凶呢，我得打起十二分精神！',
        '先走一手吧，我看看你怎么安排这门炮。',
        '星夜下下棋，感觉好浪漫呀～'
      ],
      postTwistPokeLines: [
        '哼哼，这颗星石看着亮晶晶的，挺好看吧？',
        '河面好像变凉了哦，走棋小心别脚滑～',
        '我才不会告诉你那颗星星有什么用呢！'
      ],
      createPieces: function () {
        return [
          E.makePiece('b', 'K', 5, 0),
          E.makePiece('b', 'A', 4, 1),
          E.makePiece('b', 'A', 3, 0),
          E.makePiece('b', 'E', 2, 0),
          E.makePiece('b', 'E', 7, 2),
          E.makePiece('b', 'R', 0, 2),
          E.makePiece('b', 'R', 8, 4),
          E.makePiece('b', 'C', 6, 3),
          E.makePiece('b', 'H', 3, 2),
          E.makePiece('b', 'P', 3, 7),
          E.makePiece('r', 'K', 4, 9),
          E.makePiece('r', 'A', 3, 9),
          E.makePiece('r', 'E', 6, 9),
          E.makePiece('r', 'R', 3, 6),
          E.makePiece('r', 'C', 5, 7),
          E.makePiece('r', 'C', 1, 7),
          E.makePiece('r', 'P', 4, 4)
        ];
      },
      twistTrigger: 'afterRedMove1',
      applyTwist: triggerFrozenRiverAndStar
    },
    {
      id: 'stage-4',
      index: 4,
      badge: '残局 4/5 · 镜花水月',
      title: '镜花水月 · 车马炮合围',
      subtitle: '子力精简却暗藏玄机，稳扎稳打即可破阵。',
      winTitle: '火眼金睛破阵王',
      winDialogue: '好呀！你居然真的看出来哪个在偷偷冒汗了！',
      winAfterBegDialogue: '呜…连最得意的障眼法都被你看破了，你太强啦！',
      loseDialogue: '嘿嘿，虚实难辨吧～再来一局猜猜看？',
      openingDialogue: '这盘棋看着简单，其实我藏了一点小巧思哦，请落子吧～',
      preTwistPokeLines: [
        '别急着问秘密呀，走一步你就知道啦～',
        '我的老将很淡定的，绝对不会紧张！',
        '镜花水月…这名字是不是听起来超酷？'
      ],
      postTwistPokeLines: [
        '猜猜看呀，哪个才是真正的我呢？',
        '嘿嘿，眼神够好的话，说不定能看出端倪哦～',
        '别再戳啦，再戳星漪也不会剧透的！'
      ],
      getPokeClue: function (state) {
        var decoys = state.pieces.filter(function (p) { return p.side === 'b' && p.type === 'K' && p.flags && p.flags.isDecoy; });
        if (decoys.length === 0) return null;
        return '嘘…仔细看，里面好像有谁不太淡定？';
      },
      createPieces: function () {
        return [
          E.makePiece('b', 'K', 4, 0),
          E.makePiece('b', 'A', 3, 1),
          E.makePiece('b', 'A', 5, 1),
          E.makePiece('b', 'E', 2, 2),
          E.makePiece('b', 'E', 6, 2),
          E.makePiece('b', 'R', 8, 2),
          E.makePiece('b', 'C', 1, 6),
          E.makePiece('b', 'H', 3, 3),
          E.makePiece('b', 'P', 5, 7),
          E.makePiece('r', 'K', 4, 9),
          E.makePiece('r', 'A', 4, 8),
          E.makePiece('r', 'R', 1, 3),
          E.makePiece('r', 'C', 4, 7),
          E.makePiece('r', 'H', 6, 5),
          E.makePiece('r', 'P', 2, 4)
        ];
      },
      twistTrigger: 'afterRedMove1',
      applyTwist: triggerShadowClones
    },
    {
      id: 'stage-5',
      index: 5,
      badge: '残局 5/5 · 星穹终局',
      title: '星穹终局 · 巅峰对决',
      subtitle: '最后一道星夜残局，堂堂正正分出胜负！',
      winTitle: '星夜破局大师',
      winDialogue: '投降投降！星漪彻底认输啦～封你为「星夜破局大师」，以后常来陪我下棋嘛！',
      winAfterBegDialogue: '呜呜呜…都求过一次饶了还是赢不了，你简直太厉害啦！封你为星夜棋圣！',
      loseDialogue: '差一点点！再试一次，把你家老帅的气势也喊出来～',
      openingDialogue: '终于到最后一局啦！这次我们认认真真下一盘吧～',
      preTwistPokeLines: [
        '最后一盘啦，星漪今天手感超好哦！',
        '双车马炮齐阵，来吧，让我看看你的本事！',
        '认真下的时候可不许眨眼哟～'
      ],
      postTwistPokeLines: [
        '呜…好像不小心把你家老帅惹生气了！',
        '认真看看棋盘上有什么变化吧～',
        '打赢这一局，五关就全部通关啦！'
      ],
      skills: {
        charge: {
          label: '🔥 老帅御驾亲征！',
          doneLabel: '👑 红帅已出宫',
          stamp: '御驾亲征！',
          dialogue: '哇啊啊啊！你家老帅真的翻墙冲出来了！别过来呀救命！！',
          apply: function (state) {
            var rk = E.findRealKing(state.pieces, 'r');
            if (!rk) return false;
            rk.flags = rk.flags || {};
            rk.flags.kingCharged = true;
            return { x: rk.x, y: rk.y, id: rk.id };
          }
        }
      },
      createPieces: function () {
        return [
          E.makePiece('b', 'K', 4, 0),
          E.makePiece('b', 'A', 3, 0),
          E.makePiece('b', 'A', 5, 0),
          E.makePiece('b', 'E', 2, 2),
          E.makePiece('b', 'E', 6, 2),
          E.makePiece('b', 'R', 7, 2),
          E.makePiece('b', 'R', 1, 3),
          E.makePiece('b', 'C', 2, 6),
          E.makePiece('b', 'H', 6, 3),
          E.makePiece('b', 'P', 4, 6),
          E.makePiece('r', 'K', 4, 9),
          E.makePiece('r', 'A', 3, 9),
          E.makePiece('r', 'A', 5, 9),
          E.makePiece('r', 'E', 2, 9),
          E.makePiece('r', 'R', 0, 4),
          E.makePiece('r', 'R', 8, 4),
          E.makePiece('r', 'H', 3, 5),
          E.makePiece('r', 'C', 5, 7),
          E.makePiece('r', 'P', 6, 4)
        ];
      },
      twistTrigger: 'onCheckOrMove1',
      applyTwist: triggerFinalChaos
    },
    {
      id: 'free-play',
      index: 6,
      isFreePlay: true,
      badge: '完整棋局 · 星夜对弈',
      title: '完整棋局 · 自由对弈',
      subtitle: '标准 32 子完整象棋，与星漪畅快对弈。',
      winTitle: '星夜大棋王',
      winDialogue: '完整棋局都能赢星漪，太强啦！要不要再开一盘？',
      winAfterBegDialogue: '呜…明明已经求过一次悔棋了，还是赢不了你～',
      loseDialogue: '嘿嘿，全盘对弈我可是很认真的！再来战过～',
      openingDialogue: '想来盘完整的 32 子棋局吗？好呀，红方先手请～',
      preTwistPokeLines: [
        '完整棋局慢慢下，星漪随时奉陪！',
        '32 个棋子摆得整整齐齐，今晚肯定很有趣～',
        '饿了没？下完这局记得去吃点夜宵哦！'
      ],
      postTwistPokeLines: [
        '咳咳…刚才那招是星夜限定秘技，只用这一次！',
        '后面我就老老实实下啦，继续继续～',
        '能从刚才那波接住，你棋力真不错嘛！'
      ],
      createPieces: function () {
        return E.createStandardPieces();
      },
      twistTrigger: 'onCheckFreePlay',
      applyTwist: function (state) {
        var pool = [triggerEscapePalace, triggerPawnToRook, triggerFrozenRiverAndStar];
        var pick = pool[Math.floor(Math.random() * pool.length)];
        return pick(state);
      }
    }
  ];

  function getStageById(id) {
    for (var i = 0; i < STAGES.length; i++) {
      if (STAGES[i].id === id) return STAGES[i];
    }
    return STAGES[0];
  }

  function pickOne(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function getChatReply(rawText, ctx) {
    var text = (rawText || '').trim();
    var twisted = !!(ctx && ctx.twistTriggered);
    var begged = !!(ctx && ctx.beggedUndoUsed);
    var st = (ctx && ctx.stage) || STAGES[0];

    if (!text) return '嗯？发了个空气呀，想跟星漪聊什么？';

    // Undo / reject button references
    if (/不同意|扣走|扣了|藏哪|按钮|删了|没了/.test(text)) {
      if (begged) return '诶？「不同意」按钮吗？刚才风太大吹跑啦，才不是星漪藏进帽子里的！';
      return '怎么突然提按钮呀？乖乖下棋嘛，本姑娘很大度的～';
    }
    if (/悔棋|反悔|不算/.test(text)) {
      if (begged) return '就让你让我一步嘛！我都只有这一次机会，你还有两次呢，公平吧！';
      return '你可以悔棋 2 次哦，落子前想好～至于星漪嘛…才不会输到要悔棋呢！';
    }

    // Cheating accusations
    if (/耍赖|赖皮|作弊|犯规|违规|不讲武德|离谱|逆天|外挂|bug/i.test(text)) {
      if (twisted) {
        return pickOne([
          '哪有耍赖！这叫「星夜象棋扩展规则」，你没读附录第 99 条吧？略略略～',
          '嘘，小声点！被别人听见了我怎么在抖音上混呀！',
          '棋盘是我家的，规则我稍微润色一下很合理吧？有本事赢我呀！'
        ]);
      }
      return pickOne([
        '冤枉啊！！我现在一步都还没动呢怎么就说我耍赖！',
        '胡说！星漪可是乖乖守规矩的好棋手，你先落子证明看看嘛～'
      ]);
    }

    // Specific twist mentions
    if (/九宫格|翻墙|越狱|跑|出宫/.test(text)) {
      if (twisted) return '九宫格那么挤，老将出来呼吸一下新鲜空气怎么啦！';
      return '九宫格嘛…按理说老将是要待在里面的。应该吧？';
    }
    if (/翅膀|飞马|蹩马腿|大车|魔车|升职/.test(text)) {
      if (twisted) return '人人都有进步空间，小卒升个职、马长对翅膀，很励志对不对！';
      return '车马炮配合得好确实厉害，加油哟～';
    }
    if (/冰|霜|滑|星星|炮架/.test(text)) {
      if (twisted) return '哼哼，自己研究去嘛，我才不剧透呢！';
      return '夜晚起风确实容易凉，咱们专心下棋吧～';
    }
    if (/分身|真的|假的|汗|影子/.test(text)) {
      if (twisted) return '别想套我话！眼睛瞪大自己看咯～';
      return '别东张西望啦，专心盯好棋盘哦！';
    }

    // Asking for hint / difficulty
    if (/提示|怎么走|难|赢不了|帮|教/.test(text)) {
      return '真的想不出来的话，可以点左下角「提示」哦，不过先自己试试更有意思嘛！';
    }

    // Threats / surrender / anger
    if (/掀桌|打你|生气|气死|不玩|退游|还我正常/.test(text)) {
      if (twisted) return '别掀桌嘛！棋子飞了我得一颗颗捡，好啦好啦下次下手轻点～';
      return '哎呀别生气呀，先陪星漪下完这盘，赢了夸你是棋圣！';
    }
    if (/认输|投降|稳赢|赢定|菜/.test(text)) {
      return pickOne([
        '哇口气好大！待会儿可别被星漪惊掉下巴哦～',
        '赢定了吗？那我就拭目以待咯，嘻嘻！'
      ]);
    }

    // Compliments / greetings
    if (/可爱|好看|漂亮|美|萌|喜欢|帽子|Q版|q版|星漪/.test(text)) {
      return pickOne([
        '嘿嘿～算你有眼光！这顶星星帽可是星漪最喜欢的宝贝 ✨',
        '夸我可爱我也不会放水的哦！…好吧，可能会稍微可爱一点～',
        '哼哼，听到你叫星漪，心情一下子变超好了！'
      ]);
    }
    if (/你好|嗨|哈喽|晚上好|在吗|hello|hi/i.test(text)) {
      return '晚上好呀！我是星漪，今晚这盘星夜象棋请多多指教～';
    }

    // Generic witty fallback
    if (twisted) {
      return pickOne([
        '嘻嘻，嘴上说得凶，手里别落错子呀～',
        '刚刚那招吓到你了吧？星漪还有很多惊喜呢！',
        '快落子快落子，我都迫不及待想看你下一招啦！'
      ]);
    }
    if (st && st.preTwistPokeLines && st.preTwistPokeLines.length > 0) {
      return pickOne([
        '嗯嗯，我在听呢！不过你先走一步好不好？',
        '聊得这么开心，小心我趁你不注意偷偷赢你哦～',
        '夜色真不错，你觉得这局谁能赢呀？'
      ]);
    }
    return '嗯嗯，快落子吧，星漪随时接着！';
  }

  NS.Stages = {
    list: STAGES,
    getById: getStageById,
    getChatReply: getChatReply
  };
})(window);
