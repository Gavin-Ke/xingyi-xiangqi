(function (global) {
  'use strict';

  var NS = global.WitchXiangqi = global.WitchXiangqi || {};

  var COLS = 9;
  var ROWS = 10;

  var PIECE_LABELS = {
    r: { K: '帅', A: '仕', E: '相', H: '马', R: '车', C: '炮', P: '兵' },
    b: { K: '将', A: '士', E: '象', H: '马', R: '车', C: '炮', P: '卒' },
    n: { STAR: '星' }
  };

  var PIECE_VALUES = {
    K: 100000,
    R: 920,
    C: 480,
    H: 440,
    E: 210,
    A: 210,
    P: 110,
    STAR: 0
  };

  var nextId = 1;

  function makePiece(side, type, x, y, flags) {
    var f = {};
    if (flags) {
      for (var k in flags) {
        if (Object.prototype.hasOwnProperty.call(flags, k)) f[k] = flags[k];
      }
    }
    return {
      id: 'p' + (nextId++),
      side: side,
      type: type,
      x: x,
      y: y,
      flags: f
    };
  }

  function clonePiece(p) {
    var f = {};
    if (p.flags) {
      for (var k in p.flags) {
        if (Object.prototype.hasOwnProperty.call(p.flags, k)) f[k] = p.flags[k];
      }
    }
    return {
      id: p.id,
      side: p.side,
      type: p.type,
      x: p.x,
      y: p.y,
      flags: f
    };
  }

  function cloneState(state) {
    var env = {};
    if (state.env) {
      for (var k in state.env) {
        if (Object.prototype.hasOwnProperty.call(state.env, k)) env[k] = state.env[k];
      }
    }
    return {
      pieces: state.pieces.map(clonePiece),
      turn: state.turn,
      env: env
    };
  }

  function inBounds(x, y) {
    return x >= 0 && x < COLS && y >= 0 && y < ROWS;
  }

  function inPalace(side, x, y) {
    if (x < 3 || x > 5) return false;
    return side === 'b' ? (y >= 0 && y <= 2) : (y >= 7 && y <= 9);
  }

  function hasCrossedRiver(side, y) {
    return side === 'r' ? y <= 4 : y >= 5;
  }

  function buildGrid(pieces) {
    var grid = new Array(COLS * ROWS);
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      if (inBounds(p.x, p.y)) {
        grid[p.y * COLS + p.x] = p;
      }
    }
    return grid;
  }

  function getPieceAt(state, x, y) {
    for (var i = 0; i < state.pieces.length; i++) {
      var p = state.pieces[i];
      if (p.x === x && p.y === y) return p;
    }
    return null;
  }

  function getLabel(p) {
    if (p.type === 'STAR') return '星';
    if (p.side === 'b' && p.type === 'R' && p.flags && p.flags.magicRook) return '车';
    return (PIECE_LABELS[p.side] && PIECE_LABELS[p.side][p.type]) || p.type;
  }

  function enemySide(side) {
    return side === 'r' ? 'b' : 'r';
  }

  function findRealKing(pieces, side) {
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      if (p.side === side && p.type === 'K' && !(p.flags && p.flags.isDecoy)) {
        return p;
      }
    }
    return null;
  }

  function findKingsFacing(pieces, grid) {
    var rk = findRealKing(pieces, 'r');
    var bk = findRealKing(pieces, 'b');
    if (!rk || !bk || rk.x !== bk.x) return false;
    var minY = Math.min(rk.y, bk.y);
    var maxY = Math.max(rk.y, bk.y);
    for (var y = minY + 1; y < maxY; y++) {
      if (grid[y * COLS + rk.x]) return false;
    }
    return true;
  }

  function canCaptureTarget(mover, target) {
    if (!target) return true;
    if (target.side === 'n' || target.type === 'STAR') return false;
    return target.side !== mover.side;
  }

  function genPseudoMovesForPiece(p, pieces, grid, env) {
    var moves = [];
    if (p.side === 'n' || p.type === 'STAR') return moves;

    var x = p.x;
    var y = p.y;
    var side = p.side;
    var flags = p.flags || {};
    var i, nx, ny, target, dx, dy;

    function pushIfOk(tx, ty, extra) {
      if (!inBounds(tx, ty)) return;
      var t = grid[ty * COLS + tx];
      if (!canCaptureTarget(p, t)) return;
      var m = { fromX: x, fromY: y, toX: tx, toY: ty, pieceId: p.id };
      if (t) m.captureId = t.id;
      if (extra) {
        for (var k in extra) m[k] = extra[k];
      }
      moves.push(m);
    }

    switch (p.type) {
      case 'K': {
        var ortho = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        var freeMove = !!(flags.escapedPalace || flags.kingCharged);
        for (i = 0; i < ortho.length; i++) {
          nx = x + ortho[i][0];
          ny = y + ortho[i][1];
          if (!inBounds(nx, ny)) continue;
          if (!freeMove && !inPalace(side, nx, ny)) continue;
          pushIfOk(nx, ny);
        }
        // Flying General direct capture of opposing real king
        var oppKing = findRealKing(pieces, enemySide(side));
        if (oppKing && oppKing.x === x && !(flags.isDecoy)) {
          var clear = true;
          var lo = Math.min(y, oppKing.y);
          var hi = Math.max(y, oppKing.y);
          for (ny = lo + 1; ny < hi; ny++) {
            if (grid[ny * COLS + x]) {
              clear = false;
              break;
            }
          }
          if (clear) {
            pushIfOk(oppKing.x, oppKing.y, { flyingGeneral: true });
          }
        }
        break;
      }

      case 'A': {
        var diag = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
        for (i = 0; i < diag.length; i++) {
          nx = x + diag[i][0];
          ny = y + diag[i][1];
          if (inPalace(side, nx, ny)) {
            pushIfOk(nx, ny);
          }
        }
        break;
      }

      case 'E': {
        var edirs = [[2, 2], [2, -2], [-2, 2], [-2, -2]];
        for (i = 0; i < edirs.length; i++) {
          dx = edirs[i][0];
          dy = edirs[i][1];
          nx = x + dx;
          ny = y + dy;
          if (!inBounds(nx, ny)) continue;
          if (hasCrossedRiver(side, ny)) continue;
          var eyeX = x + dx / 2;
          var eyeY = y + dy / 2;
          if (grid[eyeY * COLS + eyeX]) continue;
          pushIfOk(nx, ny);
        }
        break;
      }

      case 'H': {
        var hmoves = [
          { dx: 1, dy: 2, lx: 0, ly: 1 },
          { dx: -1, dy: 2, lx: 0, ly: 1 },
          { dx: 1, dy: -2, lx: 0, ly: -1 },
          { dx: -1, dy: -2, lx: 0, ly: -1 },
          { dx: 2, dy: 1, lx: 1, ly: 0 },
          { dx: 2, dy: -1, lx: 1, ly: 0 },
          { dx: -2, dy: 1, lx: -1, ly: 0 },
          { dx: -2, dy: -1, lx: -1, ly: 0 }
        ];
        var winged = !!flags.winged;
        for (i = 0; i < hmoves.length; i++) {
          var hm = hmoves[i];
          nx = x + hm.dx;
          ny = y + hm.dy;
          if (!inBounds(nx, ny)) continue;
          if (!winged && grid[(y + hm.ly) * COLS + (x + hm.lx)]) continue;
          pushIfOk(nx, ny);
        }
        break;
      }

      case 'R': {
        var rdirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        var frozen = !!(env && env.frozenRiver);
        for (i = 0; i < rdirs.length; i++) {
          dx = rdirs[i][0];
          dy = rdirs[i][1];
          nx = x + dx;
          ny = y + dy;
          var crossedOnThisRay = false;
          var firstCrossY = null;
          while (inBounds(nx, ny)) {
            if (frozen && dy !== 0 && !crossedOnThisRay) {
              if ((y <= 4 && ny >= 5) || (y >= 5 && ny <= 4)) {
                crossedOnThisRay = true;
                firstCrossY = ny;
              }
            }
            target = grid[ny * COLS + nx];
            if (target) {
              if (canCaptureTarget(p, target)) {
                pushIfOk(nx, ny, crossedOnThisRay ? { iceSlide: true } : null);
              }
              break;
            } else {
              if (frozen && crossedOnThisRay) {
                // On frozen river, vertical rook slides past empty squares until next blocker or edge
                var nextY = ny + dy;
                if (!inBounds(nx, nextY)) {
                  pushIfOk(nx, ny, { iceSlide: true });
                  break;
                }
                var nextT = grid[nextY * COLS + nx];
                if (nextT && nextT.side === p.side || (nextT && nextT.side === 'n')) {
                  pushIfOk(nx, ny, { iceSlide: true });
                  break;
                }
                // keep sliding!
              } else {
                pushIfOk(nx, ny);
              }
            }
            nx += dx;
            ny += dy;
          }
        }
        break;
      }

      case 'C': {
        var cdirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (i = 0; i < cdirs.length; i++) {
          dx = cdirs[i][0];
          dy = cdirs[i][1];
          nx = x + dx;
          ny = y + dy;
          var jumped = false;
          var screenPiece = null;
          while (inBounds(nx, ny)) {
            target = grid[ny * COLS + nx];
            if (!jumped) {
              if (!target) {
                pushIfOk(nx, ny);
              } else {
                // ANY piece including neutral STAR counts as cannon screen!
                jumped = true;
                screenPiece = target;
              }
            } else {
              if (target) {
                if (canCaptureTarget(p, target)) {
                  pushIfOk(nx, ny, {
                    screenId: screenPiece.id,
                    usedStarScreen: screenPiece.type === 'STAR'
                  });
                }
                break;
              }
            }
            nx += dx;
            ny += dy;
          }
        }
        break;
      }

      case 'P': {
        var forward = side === 'r' ? -1 : 1;
        pushIfOk(x, y + forward);
        if (hasCrossedRiver(side, y)) {
          pushIfOk(x - 1, y);
          pushIfOk(x + 1, y);
        }
        break;
      }
    }

    return moves;
  }

  function applyMoveRaw(state, move) {
    var pieces = [];
    var moved = null;
    var captured = null;
    for (var i = 0; i < state.pieces.length; i++) {
      var orig = state.pieces[i];
      if (orig.id === move.pieceId) {
        moved = clonePiece(orig);
        moved.x = move.toX;
        moved.y = move.toY;
        pieces.push(moved);
      } else if (orig.x === move.toX && orig.y === move.toY && orig.id !== move.pieceId) {
        captured = clonePiece(orig);
      } else {
        pieces.push(clonePiece(orig));
      }
    }
    var capturedDecoy = !!(captured && captured.type === 'K' && captured.flags && captured.flags.isDecoy);
    var nextTurn = capturedDecoy ? state.turn : enemySide(state.turn);
    return {
      state: {
        pieces: pieces,
        turn: nextTurn,
        env: cloneState({ pieces: [], turn: state.turn, env: state.env }).env
      },
      moved: moved,
      captured: captured,
      capturedDecoy: capturedDecoy,
      usedStarScreen: !!move.usedStarScreen,
      iceSlide: !!move.iceSlide,
      flyingGeneral: !!move.flyingGeneral
    };
  }

  function isSquareAttackedBy(pieces, grid, env, tx, ty, bySide) {
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      if (p.side !== bySide) continue;
      if (p.type === 'K' && p.flags && p.flags.isDecoy) continue;
      var ms = genPseudoMovesForPiece(p, pieces, grid, env);
      for (var j = 0; j < ms.length; j++) {
        if (ms[j].toX === tx && ms[j].toY === ty) {
          return true;
        }
      }
    }
    return false;
  }

  function isInCheck(state, side) {
    var king = findRealKing(state.pieces, side);
    if (!king) return false;
    var grid = buildGrid(state.pieces);
    return isSquareAttackedBy(state.pieces, grid, state.env, king.x, king.y, enemySide(side));
  }

  function getLegalMovesForPiece(state, pieceId) {
    var p = null;
    for (var i = 0; i < state.pieces.length; i++) {
      if (state.pieces[i].id === pieceId) {
        p = state.pieces[i];
        break;
      }
    }
    if (!p || p.side === 'n' || p.type === 'STAR') return [];
    var grid = buildGrid(state.pieces);
    var pseudo = genPseudoMovesForPiece(p, state.pieces, grid, state.env);
    var legal = [];
    for (var j = 0; j < pseudo.length; j++) {
      var m = pseudo[j];
      var res = applyMoveRaw(state, m);
      // Immediate capture of enemy real king is always legal!
      if (res.captured && res.captured.type === 'K' && !(res.captured.flags && res.captured.flags.isDecoy)) {
        legal.push(m);
        continue;
      }
      var nGrid = buildGrid(res.state.pieces);
      if (findKingsFacing(res.state.pieces, nGrid)) continue;
      var myKing = findRealKing(res.state.pieces, p.side);
      if (myKing && isSquareAttackedBy(res.state.pieces, nGrid, res.state.env, myKing.x, myKing.y, enemySide(p.side))) {
        continue;
      }
      legal.push(m);
    }
    return legal;
  }

  function getLegalMoves(state, side) {
    var targetSide = side || state.turn;
    var all = [];
    var grid = buildGrid(state.pieces);
    for (var i = 0; i < state.pieces.length; i++) {
      var p = state.pieces[i];
      if (p.side !== targetSide) continue;
      var pseudo = genPseudoMovesForPiece(p, state.pieces, grid, state.env);
      for (var j = 0; j < pseudo.length; j++) {
        var m = pseudo[j];
        var res = applyMoveRaw(state, m);
        if (res.captured && res.captured.type === 'K' && !(res.captured.flags && res.captured.flags.isDecoy)) {
          all.push(m);
          continue;
        }
        var nGrid = buildGrid(res.state.pieces);
        if (findKingsFacing(res.state.pieces, nGrid)) continue;
        var myKing = findRealKing(res.state.pieces, targetSide);
        if (myKing && isSquareAttackedBy(res.state.pieces, nGrid, res.state.env, myKing.x, myKing.y, enemySide(targetSide))) {
          continue;
        }
        all.push(m);
      }
    }
    return all;
  }

  function evaluate(state, side) {
    var score = 0;
    var grid = buildGrid(state.pieces);
    for (var i = 0; i < state.pieces.length; i++) {
      var p = state.pieces[i];
      if (p.side === 'n' || p.type === 'STAR') continue;
      if (p.flags && p.flags.isDecoy) continue;

      var val = PIECE_VALUES[p.type] || 0;
      var bonus = 0;
      var centerDist = Math.abs(p.x - 4);
      if (p.type === 'P') {
        if (hasCrossedRiver(p.side, p.y)) {
          bonus += 75 + (4 - centerDist) * 14;
          var advance = p.side === 'r' ? (4 - p.y) : (p.y - 5);
          bonus += Math.max(0, advance) * 18;
        }
      } else if (p.type === 'H') {
        bonus += (4 - centerDist) * 10;
        if (p.flags && p.flags.winged) bonus += 160;
      } else if (p.type === 'C') {
        bonus += (4 - centerDist) * 8;
      } else if (p.type === 'R') {
        bonus += (4 - centerDist) * 6;
        if (p.flags && p.flags.magicRook) bonus += 90;
      } else if (p.type === 'K') {
        if (p.flags && (p.flags.escapedPalace || p.flags.kingCharged)) {
          // Slightly prefer safer edges for runaway Black king, advance for charged Red king
          if (p.side === 'b') bonus += centerDist * 8;
          else bonus += (9 - p.y) * 12;
        }
      }

      var total = val + bonus;
      score += (p.side === side) ? total : -total;
    }

    // Small mobility & check awareness
    var myKing = findRealKing(state.pieces, side);
    var opKing = findRealKing(state.pieces, enemySide(side));
    if (opKing && isSquareAttackedBy(state.pieces, grid, state.env, opKing.x, opKing.y, side)) {
      score += 45;
    }
    if (myKing && isSquareAttackedBy(state.pieces, grid, state.env, myKing.x, myKing.y, enemySide(side))) {
      score -= 45;
    }

    return score;
  }

  function orderMoves(moves, state) {
    var byId = {};
    for (var i = 0; i < state.pieces.length; i++) {
      byId[state.pieces[i].id] = state.pieces[i];
    }
    return moves.slice().sort(function (a, b) {
      var sa = 0;
      var sb = 0;
      if (a.captureId && byId[a.captureId]) {
        var ca = byId[a.captureId];
        sa = (ca.flags && ca.flags.isDecoy) ? 260 : (PIECE_VALUES[ca.type] || 0) * 10;
        if (byId[a.pieceId]) sa -= PIECE_VALUES[byId[a.pieceId].type] || 0;
      }
      if (b.captureId && byId[b.captureId]) {
        var cb = byId[b.captureId];
        sb = (cb.flags && cb.flags.isDecoy) ? 260 : (PIECE_VALUES[cb.type] || 0) * 10;
        if (byId[b.pieceId]) sb -= PIECE_VALUES[byId[b.pieceId].type] || 0;
      }
      if (a.usedStarScreen) sa += 120;
      if (b.usedStarScreen) sb += 120;
      if (a.flyingGeneral) sa += 50000;
      if (b.flyingGeneral) sb += 50000;
      return sb - sa;
    });
  }

  function negamax(state, depth, alpha, beta, side, deadline) {
    var opp = enemySide(side);
    var myKing = findRealKing(state.pieces, side);
    if (!myKing) return -90000 - depth * 100;
    var opKing = findRealKing(state.pieces, opp);
    if (!opKing) return 90000 + depth * 100;

    if (depth === 0 || Date.now() > deadline) {
      return evaluate(state, side);
    }

    var moves = getLegalMoves(state, side);
    if (moves.length === 0) {
      return isInCheck(state, side) ? (-85000 - depth * 100) : 0;
    }

    moves = orderMoves(moves, state);
    var best = -Infinity;

    for (var i = 0; i < moves.length; i++) {
      var res = applyMoveRaw(state, moves[i]);
      var score;
      if (res.capturedDecoy) {
        // Same side gets bonus move
        score = 220 + negamax(res.state, depth - 1, alpha, beta, side, deadline);
      } else {
        score = -negamax(res.state, depth - 1, -beta, -alpha, opp, deadline);
      }
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }
    return best;
  }

  function findBestMove(state, side, depth, timeBudgetMs) {
    var s = side || state.turn;
    var d = depth || 2;
    var budget = timeBudgetMs || 180;
    var deadline = Date.now() + budget;

    var moves = getLegalMoves(state, s);
    if (moves.length === 0) return null;
    moves = orderMoves(moves, state);

    var bestMove = moves[0];
    var bestScore = -Infinity;

    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      var res = applyMoveRaw(state, m);
      if (res.captured && res.captured.type === 'K' && !(res.captured.flags && res.captured.flags.isDecoy)) {
        return m;
      }
      var score;
      if (res.capturedDecoy) {
        score = 240 + negamax(res.state, Math.max(0, d - 1), -Infinity, Infinity, s, deadline);
      } else {
        score = -negamax(res.state, Math.max(0, d - 1), -Infinity, Infinity, enemySide(s), deadline);
      }
      // tiny jitter only on near-ties so AI feels lively
      if (score > bestScore + 1 || (Math.abs(score - bestScore) <= 1 && Math.random() < 0.25)) {
        bestScore = score;
        bestMove = m;
      }
      if (Date.now() > deadline && i >= 2) break;
    }

    return bestMove;
  }

  function getHint(state) {
    return findBestMove(state, 'r', 3, 220);
  }

  function getGameResult(state) {
    var rk = findRealKing(state.pieces, 'r');
    var bk = findRealKing(state.pieces, 'b');
    if (!bk) return { over: true, winner: 'r', reason: 'capture' };
    if (!rk) return { over: true, winner: 'b', reason: 'capture' };
    var moves = getLegalMoves(state, state.turn);
    if (moves.length === 0) {
      if (isInCheck(state, state.turn)) {
        return { over: true, winner: enemySide(state.turn), reason: 'checkmate' };
      }
      return { over: true, winner: enemySide(state.turn), reason: 'stalemate' };
    }
    return { over: false, winner: null, reason: null };
  }

  function createStandardPieces() {
    var list = [
      // Black top
      makePiece('b', 'R', 0, 0), makePiece('b', 'H', 1, 0), makePiece('b', 'E', 2, 0),
      makePiece('b', 'A', 3, 0), makePiece('b', 'K', 4, 0), makePiece('b', 'A', 5, 0),
      makePiece('b', 'E', 6, 0), makePiece('b', 'H', 7, 0), makePiece('b', 'R', 8, 0),
      makePiece('b', 'C', 1, 2), makePiece('b', 'C', 7, 2),
      makePiece('b', 'P', 0, 3), makePiece('b', 'P', 2, 3), makePiece('b', 'P', 4, 3),
      makePiece('b', 'P', 6, 3), makePiece('b', 'P', 8, 3),
      // Red bottom
      makePiece('r', 'R', 0, 9), makePiece('r', 'H', 1, 9), makePiece('r', 'E', 2, 9),
      makePiece('r', 'A', 3, 9), makePiece('r', 'K', 4, 9), makePiece('r', 'A', 5, 9),
      makePiece('r', 'E', 6, 9), makePiece('r', 'H', 7, 9), makePiece('r', 'R', 8, 9),
      makePiece('r', 'C', 1, 7), makePiece('r', 'C', 7, 7),
      makePiece('r', 'P', 0, 6), makePiece('r', 'P', 2, 6), makePiece('r', 'P', 4, 6),
      makePiece('r', 'P', 6, 6), makePiece('r', 'P', 8, 6)
    ];
    return list;
  }

  NS.Engine = {
    COLS: COLS,
    ROWS: ROWS,
    PIECE_LABELS: PIECE_LABELS,
    makePiece: makePiece,
    clonePiece: clonePiece,
    cloneState: cloneState,
    inBounds: inBounds,
    inPalace: inPalace,
    hasCrossedRiver: hasCrossedRiver,
    buildGrid: buildGrid,
    getPieceAt: getPieceAt,
    getLabel: getLabel,
    enemySide: enemySide,
    findRealKing: findRealKing,
    findKingsFacing: findKingsFacing,
    isSquareAttackedBy: isSquareAttackedBy,
    isInCheck: isInCheck,
    getLegalMovesForPiece: getLegalMovesForPiece,
    getLegalMoves: getLegalMoves,
    applyMoveRaw: applyMoveRaw,
    evaluate: evaluate,
    findBestMove: findBestMove,
    getHint: getHint,
    getGameResult: getGameResult,
    createStandardPieces: createStandardPieces
  };
})(window);
