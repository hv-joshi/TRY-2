let pieceIdCounter = 0;

const BOARD_SIZE = 8;

const fileLabels = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

const createPiece = (type, color) => ({
  type,
  color,
  hasMoved: false,
  id: `${color}-${type}-${pieceIdCounter++}`,
});

const emptyBoard = () =>
  Array.from({ length: BOARD_SIZE }, () => Array.from({ length: BOARD_SIZE }, () => null));

const cloneBoard = (board) => board.map((row) => row.map((piece) => (piece ? { ...piece } : null)));

const toggleColor = (color) => (color === 'white' ? 'black' : 'white');

const startingBackRank = ['rook', 'knight', 'bishop', 'queen', 'king', 'bishop', 'knight', 'rook'];

export const createInitialBoard = () => {
  const board = emptyBoard();

  for (let col = 0; col < BOARD_SIZE; col += 1) {
    board[1][col] = createPiece('pawn', 'black');
    board[6][col] = createPiece('pawn', 'white');
  }

  startingBackRank.forEach((type, col) => {
    board[0][col] = createPiece(type, 'black');
    board[7][col] = createPiece(type, 'white');
  });

  return board;
};

export const createInitialGameState = () => ({
  board: createInitialBoard(),
  turn: 'white',
  castlingRights: {
    white: { kingSide: true, queenSide: true },
    black: { kingSide: true, queenSide: true },
  },
  enPassant: null,
  history: [],
  status: 'ongoing',
  winner: null,
  quantumKnights: {},
});

const cloneQuantumKnights = (quantumMap) =>
  Object.fromEntries(
    Object.entries(quantumMap ?? {}).map(([pieceId, entry]) => [
      pieceId,
      {
        ...entry,
        actual: { ...entry.actual },
        possibilities: entry.possibilities.map((pos) => ({ ...pos })),
      },
    ]),
  );

const findQuantumKnightAt = (state, row, col) => {
  const lookup = state.quantumKnights ?? {};
  for (const [pieceId, entry] of Object.entries(lookup)) {
    if (entry.actual.row === row && entry.actual.col === col) {
      return {
        pieceId,
        entry,
        isReal: true,
        index: entry.possibilities.findIndex((pos) => pos.row === row && pos.col === col),
      };
    }

    const idx = entry.possibilities.findIndex((pos) => pos.row === row && pos.col === col);
    if (idx >= 0) {
      return { pieceId, entry, isReal: false, index: idx };
    }
  }
  return null;
};

const getQuantumOccupant = (state, row, col) => {
  const info = findQuantumKnightAt(state, row, col);
  if (!info) return null;
  return {
    pieceId: info.pieceId,
    color: info.entry.owner,
    isReal: info.isReal,
  };
};

const collapseQuantumKnight = (state, pieceId) => {
  if (!state.quantumKnights?.[pieceId]) return state;
  const quantumKnights = cloneQuantumKnights(state.quantumKnights);
  delete quantumKnights[pieceId];
  return {
    ...state,
    quantumKnights,
  };
};

const collapseQuantumKnightTo = (state, pieceId, target) => {
  const entry = state.quantumKnights?.[pieceId];
  if (!entry) return { state, target: null };

  const current = entry.actual;
  const board = cloneBoard(state.board);
  const piece = board[current.row]?.[current.col];
  if (!piece) {
    return { state: collapseQuantumKnight(state, pieceId), target: null };
  }

  board[current.row][current.col] = null;
  board[target.row][target.col] = piece;

  const quantumKnights = cloneQuantumKnights(state.quantumKnights);
  delete quantumKnights[pieceId];

  return {
    state: {
      ...state,
      board,
      quantumKnights,
    },
    target,
  };
};

const collapseQuantumKnightToSpecific = (state, pieceId, targetRow, targetCol) => {
  const entry = state.quantumKnights?.[pieceId];
  if (!entry) return { state, target: null };

  const target = { row: targetRow, col: targetCol };
  const isValidTarget = entry.possibilities.some(
    (pos) => pos.row === targetRow && pos.col === targetCol,
  );

  if (!isValidTarget) {
    return { state, target: null };
  }

  return collapseQuantumKnightTo(state, pieceId, target);
};

const computeKnightSuperposition = (boardBeforeMove, from, to) => {
  const candidates = [];
  knightOffsets.forEach(({ row: rOffset, col: cOffset }) => {
    const r = from.row + rOffset;
    const c = from.col + cOffset;
    if (!isInsideBoard(r, c)) return;
    if (r === to.row && c === to.col) {
      candidates.push({ row: r, col: c });
      return;
    }
    if (!boardBeforeMove[r][c]) {
      candidates.push({ row: r, col: c });
    }
  });

  return candidates;
};

const registerQuantumKnight = (state, piece, from, to, boardBeforeMove) => {
  const candidates = computeKnightSuperposition(boardBeforeMove, from, to);
  if (candidates.length <= 1) {
    // Only the actual square is available, no superposition needed.
    const collapsedState = collapseQuantumKnight(state, piece.id);
    return collapsedState;
  }

  const quantumKnights = cloneQuantumKnights(state.quantumKnights);
  quantumKnights[piece.id] = {
    owner: piece.color,
    actual: { ...to },
    possibilities: candidates,
  };

  return {
    ...state,
    quantumKnights,
  };
};

const knightMoveTargets = (state, fromRow, fromCol) => {
  const moves = [];
  const board = state.board;
  const { turn } = state;

  knightOffsets.forEach(({ row: rOffset, col: cOffset }) => {
    const row = fromRow + rOffset;
    const col = fromCol + cOffset;
    if (!isInsideBoard(row, col)) return;
    const occupant = board[row][col];
    if (!occupant || occupant.color !== turn) {
      moves.push({ row, col });
    }
  });

  return moves;
};

export const getQuantumInfoAt = (state, row, col) => findQuantumKnightAt(state, row, col);

export const getQuantumKnightMoves = (state, row, col) => knightMoveTargets(state, row, col);

const isInsideBoard = (row, col) => row >= 0 && row < BOARD_SIZE && col >= 0 && col < BOARD_SIZE;

const findKingPosition = (board, color) => {
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const piece = board[row][col];
      if (piece?.type === 'king' && piece.color === color) {
        return { row, col };
      }
    }
  }
  return null;
};

const canSlideToSquare = (board, row, col, rowDir, colDir, color) => {
  let r = row + rowDir;
  let c = col + colDir;
  const moves = [];

  while (isInsideBoard(r, c)) {
    const target = board[r][c];
    if (!target) {
      moves.push({ row: r, col: c });
    } else {
      if (target.color !== color) {
        moves.push({ row: r, col: c });
      }
      break;
    }
    r += rowDir;
    c += colDir;
  }

  return moves;
};

const knightOffsets = [
  { row: 2, col: 1 },
  { row: 2, col: -1 },
  { row: -2, col: 1 },
  { row: -2, col: -1 },
  { row: 1, col: 2 },
  { row: 1, col: -2 },
  { row: -1, col: 2 },
  { row: -1, col: -2 },
];

const kingOffsets = [
  { row: 1, col: 0 },
  { row: -1, col: 0 },
  { row: 0, col: 1 },
  { row: 0, col: -1 },
  { row: 1, col: 1 },
  { row: 1, col: -1 },
  { row: -1, col: 1 },
  { row: -1, col: -1 },
];

const directionVectors = {
  rook: [
    { row: 1, col: 0 },
    { row: -1, col: 0 },
    { row: 0, col: 1 },
    { row: 0, col: -1 },
  ],
  bishop: [
    { row: 1, col: 1 },
    { row: 1, col: -1 },
    { row: -1, col: 1 },
    { row: -1, col: -1 },
  ],
};

const recordIfValid = (moves, board, row, col, color) => {
  if (!isInsideBoard(row, col)) return;
  const target = board[row][col];
  if (!target || target.color !== color) {
    moves.push({ row, col });
  }
};

const pseudoLegalMoves = (state, fromRow, fromCol) => {
  const { board, castlingRights, enPassant } = state;
  const piece = board[fromRow][fromCol];
  if (!piece) return [];
  const moves = [];

  switch (piece.type) {
    case 'pawn': {
      const dir = piece.color === 'white' ? -1 : 1;
      const startRow = piece.color === 'white' ? 6 : 1;
      const promotionRow = piece.color === 'white' ? 0 : 7;

      const nextRow = fromRow + dir;
      if (
        isInsideBoard(nextRow, fromCol) &&
        !board[nextRow][fromCol] &&
        !getQuantumOccupant(state, nextRow, fromCol)
      ) {
        moves.push({ row: nextRow, col: fromCol, promotion: nextRow === promotionRow });
        if (fromRow === startRow) {
          const twoRow = fromRow + dir * 2;
          if (
            isInsideBoard(twoRow, fromCol) &&
            !board[twoRow][fromCol] &&
            !getQuantumOccupant(state, twoRow, fromCol) &&
            !getQuantumOccupant(state, nextRow, fromCol)
          ) {
            moves.push({ row: twoRow, col: fromCol, doubleStep: true });
          }
        }
      }

      [fromCol - 1, fromCol + 1].forEach((targetCol) => {
        if (!isInsideBoard(nextRow, targetCol)) return;
        const targetPiece = board[nextRow][targetCol];
        const targetQuantum = getQuantumOccupant(state, nextRow, targetCol);
        if (
          (targetPiece && targetPiece.color !== piece.color) ||
          (targetQuantum && targetQuantum.color !== piece.color)
        ) {
          moves.push({ row: nextRow, col: targetCol, capture: true, promotion: nextRow === promotionRow });
        }
      });

      if (enPassant) {
        const { row: epRow, col: epCol } = enPassant;
        if (epRow === nextRow && Math.abs(epCol - fromCol) === 1) {
          moves.push({ row: epRow, col: epCol, enPassant: true, capture: true });
        }
      }
      break;
    }
    case 'knight': {
      knightOffsets.forEach(({ row, col }) => {
        recordIfValid(moves, board, fromRow + row, fromCol + col, piece.color);
      });
      break;
    }
    case 'bishop':
    case 'rook':
    case 'queen': {
      const vectors = [];
      if (piece.type === 'bishop' || piece.type === 'queen') vectors.push(...directionVectors.bishop);
      if (piece.type === 'rook' || piece.type === 'queen') vectors.push(...directionVectors.rook);
      vectors.forEach(({ row, col }) => {
        moves.push(...canSlideToSquare(board, fromRow, fromCol, row, col, piece.color));
      });
      break;
    }
    case 'king': {
      kingOffsets.forEach(({ row, col }) => {
        recordIfValid(moves, board, fromRow + row, fromCol + col, piece.color);
      });

      const rights = castlingRights[piece.color];
      if (rights) {
        const rank = piece.color === 'white' ? 7 : 0;

        const canCastleKingSide = rights.kingSide && !piece.hasMoved;
        const canCastleQueenSide = rights.queenSide && !piece.hasMoved;

        if (canCastleKingSide) {
          if (!board[rank][5] && !board[rank][6]) {
            const rook = board[rank][7];
            if (rook?.type === 'rook' && !rook.hasMoved) {
              moves.push({ row: rank, col: 6, castling: 'kingSide' });
            }
          }
        }

        if (canCastleQueenSide) {
          if (!board[rank][1] && !board[rank][2] && !board[rank][3]) {
            const rook = board[rank][0];
            if (rook?.type === 'rook' && !rook.hasMoved) {
              moves.push({ row: rank, col: 2, castling: 'queenSide' });
            }
          }
        }
      }
      break;
    }
    default:
      break;
  }

  return moves;
};

export const isSquareUnderAttack = (state, square, attackerColor) => {
  const { board } = state;
  const { row: targetRow, col: targetCol } = square;

  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const piece = board[row][col];
      if (!piece || piece.color !== attackerColor) continue;

      if (piece.type === 'pawn') {
        const dir = attackerColor === 'white' ? -1 : 1;
        if (targetRow === row + dir && Math.abs(targetCol - col) === 1) {
          return true;
        }
        continue;
      }

      if (piece.type === 'knight') {
        if (knightOffsets.some(({ row: r, col: c }) => row + r === targetRow && col + c === targetCol)) {
          return true;
        }
        continue;
      }

      if (piece.type === 'king') {
        if (kingOffsets.some(({ row: r, col: c }) => row + r === targetRow && col + c === targetCol)) {
          return true;
        }
        continue;
      }

      const vectors = [];
      if (piece.type === 'bishop' || piece.type === 'queen') vectors.push(...directionVectors.bishop);
      if (piece.type === 'rook' || piece.type === 'queen') vectors.push(...directionVectors.rook);

      for (const { row: rDir, col: cDir } of vectors) {
        let r = row + rDir;
        let c = col + cDir;
        while (isInsideBoard(r, c)) {
          const cell = board[r][c];
          if (r === targetRow && c === targetCol) return true;
          if (cell) break;
          r += rDir;
          c += cDir;
        }
      }
    }
  }

  return false;
};

const applyMoveInternal = (state, from, to, metadata = {}) => {
  const board = cloneBoard(state.board);
  const piece = board[from.row][from.col];
  if (!piece) return null;

  const targetPiece = board[to.row][to.col];
  const moveRecord = {
    from,
    to,
    piece: { type: piece.type, color: piece.color },
    captured: targetPiece ? { type: targetPiece.type, color: targetPiece.color } : null,
    notation: '',
  };

  board[from.row][from.col] = null;

  if (metadata.enPassant) {
    const captureRow = piece.color === 'white' ? to.row + 1 : to.row - 1;
    board[captureRow][to.col] = null;
    moveRecord.captured = { type: 'pawn', color: toggleColor(piece.color) };
  }

  if (metadata.castling) {
    const rank = piece.color === 'white' ? 7 : 0;
    if (metadata.castling === 'kingSide') {
      const rook = board[rank][7];
      board[rank][7] = null;
      board[rank][5] = rook ? { ...rook, hasMoved: true } : null;
    } else if (metadata.castling === 'queenSide') {
      const rook = board[rank][0];
      board[rank][0] = null;
      board[rank][3] = rook ? { ...rook, hasMoved: true } : null;
    }
  }

  let movedPiece = { ...piece, hasMoved: true };
  if (metadata.promotion) {
    movedPiece = createPiece(metadata.promotion, piece.color);
    movedPiece.hasMoved = true;
    moveRecord.promotion = metadata.promotion;
  }

  board[to.row][to.col] = movedPiece;

  const castlingRights = {
    white: { ...state.castlingRights.white },
    black: { ...state.castlingRights.black },
  };

  if (piece.type === 'king') {
    castlingRights[piece.color] = { kingSide: false, queenSide: false };
  }
  if (piece.type === 'rook') {
    const origin = piece.color === 'white' ? 7 : 0;
    if (from.row === origin && from.col === 0) {
      castlingRights[piece.color].queenSide = false;
    } else if (from.row === origin && from.col === 7) {
      castlingRights[piece.color].kingSide = false;
    }
  }

  if (targetPiece?.type === 'rook') {
    const origin = targetPiece.color === 'white' ? 7 : 0;
    if (to.row === origin && to.col === 0) {
      castlingRights[targetPiece.color].queenSide = false;
    } else if (to.row === origin && to.col === 7) {
      castlingRights[targetPiece.color].kingSide = false;
    }
  }

  const enPassant = metadata.doubleStep
    ? {
        row: (from.row + to.row) / 2,
        col: from.col,
      }
    : null;

  const nextState = {
    ...state,
    board,
    turn: toggleColor(state.turn),
    castlingRights,
    enPassant,
    history: [...state.history, moveRecord],
  };

  return nextState;
};

export const isKingInCheck = (state, color) => {
  const kingPosition = findKingPosition(state.board, color);
  if (!kingPosition) return false;
  return isSquareUnderAttack(state, kingPosition, toggleColor(color));
};

export const getLegalMoves = (state, fromRow, fromCol) => {
  const piece = state.board[fromRow][fromCol];
  if (!piece || piece.color !== state.turn) return [];

  const pseudoMoves = pseudoLegalMoves(state, fromRow, fromCol);
  const legal = [];

  pseudoMoves.forEach((move) => {
    if (move.castling) {
      if (isKingInCheck(state, piece.color)) {
        return;
      }
      const stepCol = move.castling === 'kingSide' ? fromCol + 1 : fromCol - 1;
      if (
        isSquareUnderAttack(state, { row: fromRow, col: fromCol }, toggleColor(piece.color)) ||
        isSquareUnderAttack(state, { row: fromRow, col: stepCol }, toggleColor(piece.color))
      ) {
        return;
      }
    }

    const nextState = applyMoveInternal(state, { row: fromRow, col: fromCol }, move, move);
    if (!nextState) return;
    if (!isKingInCheck(nextState, piece.color)) {
      legal.push(move);
    }
  });

  return legal;
};

const anyLegalMoves = (state, color) => {
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      const piece = state.board[row][col];
      if (!piece || piece.color !== color) continue;
      const moves = getLegalMoves(state, row, col);
      if (moves.length > 0) {
        return true;
      }
    }
  }
  return false;
};

export const applyMove = (state, from, to, metadata = {}) => {
  let workingState = state;
  let fromCoord = { ...from };

  let piece = workingState.board[fromCoord.row]?.[fromCoord.col] ?? null;
  const quantumFrom = findQuantumKnightAt(workingState, fromCoord.row, fromCoord.col);

  if (!piece && quantumFrom) {
    const collapseResult = collapseQuantumKnightToSpecific(
      workingState,
      quantumFrom.pieceId,
      fromCoord.row,
      fromCoord.col,
    );
    workingState = collapseResult.state;
    if (collapseResult.target) {
      fromCoord = { ...collapseResult.target };
      piece = workingState.board[fromCoord.row]?.[fromCoord.col] ?? null;
    } else {
      piece = null;
    }
  }

  if (!piece) {
    return workingState;
  }

  // Remove superposition info if the moving piece is already quantum (we'll recalc after move if needed)
  if (piece.type === 'knight') {
    workingState = collapseQuantumKnight(workingState, piece.id);
  }

  const legalMoves = getLegalMoves(workingState, fromCoord.row, fromCoord.col);
  const targetMove = legalMoves.find((move) => move.row === to.row && move.col === to.col);
  if (!targetMove) {
    return workingState;
  }

  const destinationQuantum = findQuantumKnightAt(workingState, to.row, to.col);
  if (!workingState.board[to.row][to.col] && destinationQuantum && !destinationQuantum.isReal) {
    workingState = collapseQuantumKnight(workingState, destinationQuantum.pieceId);
  }

  const boardBeforeMove = cloneBoard(workingState.board);

  const nextState = applyMoveInternal(workingState, fromCoord, to, { ...targetMove, ...metadata });
  if (!nextState) return workingState;

  let finalState = nextState;

  // If we captured a knight that was quantum, clear its entry.
  const capturedBeforeMove = boardBeforeMove[to.row][to.col];
  if (capturedBeforeMove?.type === 'knight' && capturedBeforeMove?.id) {
    finalState = collapseQuantumKnight(finalState, capturedBeforeMove.id);
  }

  if (piece.type === 'knight') {
    const movedPiece = finalState.board[to.row][to.col];
    finalState = registerQuantumKnight(finalState, movedPiece, fromCoord, to, boardBeforeMove);
  }

  const opponent = finalState.turn;
  const kingInCheck = isKingInCheck(finalState, opponent);
  const hasMoves = anyLegalMoves(finalState, opponent);

  if (!hasMoves) {
    if (kingInCheck) {
      finalState.status = 'checkmate';
      finalState.winner = toggleColor(opponent);
    } else {
      finalState.status = 'stalemate';
      finalState.winner = null;
    }
  } else if (kingInCheck) {
    finalState.status = 'check';
    finalState.winner = null;
  } else {
    finalState.status = 'ongoing';
    finalState.winner = null;
  }

  return finalState;
};

export const serializeState = (state) => JSON.stringify(state);
export const deserializeState = (serialized) => {
  if (!serialized) return createInitialGameState();
  const parsed = typeof serialized === 'string' ? JSON.parse(serialized) : serialized;
  const board = parsed.board.map((row) =>
    row.map((piece) => (piece ? { ...piece } : null)),
  );
  const quantumKnights = parsed.quantumKnights
    ? Object.fromEntries(
        Object.entries(parsed.quantumKnights).map(([pieceId, entry]) => [
          pieceId,
          {
            owner: entry.owner,
            actual: { ...entry.actual },
            possibilities: entry.possibilities.map((pos) => ({ ...pos })),
          },
        ]),
      )
    : {};
  return {
    ...createInitialGameState(),
    ...parsed,
    board,
    quantumKnights,
  };
};

export const squareLabel = (row, col) => `${fileLabels[col]}${BOARD_SIZE - row}`;

export const getBoardOrientation = (color) => {
  if (color === 'black') {
    return {
      rows: [...Array(BOARD_SIZE).keys()],
      cols: [...Array(BOARD_SIZE).keys()],
      displayRows: [...Array(BOARD_SIZE).keys()],
    };
  }
  return {
    rows: [...Array(BOARD_SIZE).keys()].reverse(),
    cols: [...Array(BOARD_SIZE).keys()],
    displayRows: [...Array(BOARD_SIZE).keys()].reverse(),
  };
};

export const forEachSquare = (callback) => {
  for (let row = 0; row < BOARD_SIZE; row += 1) {
    for (let col = 0; col < BOARD_SIZE; col += 1) {
      callback(row, col);
    }
  }
};

export const BOARD_FILES = fileLabels;
export const BOARD_RANKS = Array.from({ length: BOARD_SIZE }, (_, idx) => BOARD_SIZE - idx);


