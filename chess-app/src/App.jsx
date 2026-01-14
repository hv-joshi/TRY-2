import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import ChessBoard from './components/ChessBoard.jsx';
import {
  applyMove,
  createInitialGameState,
  deserializeState,
  getLegalMoves,
  getQuantumKnightMoves,
  isKingInCheck,
} from './lib/chess.js';
import './App.css';

const inferDefaultServer = () => {
  if (import.meta.env.VITE_CHESS_SERVER) {
    return import.meta.env.VITE_CHESS_SERVER;
  }
  if (typeof window !== 'undefined') {
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const host = window.location.hostname || 'localhost';
    return `${protocol}://${host}:4000`;
  }
  return 'ws://localhost:4000';
};

const SERVER_URL = inferDefaultServer();

const App = () => {
  const [gameState, setGameState] = useState(createInitialGameState);
  const [selectedSquare, setSelectedSquare] = useState(null);
  const [legalMoves, setLegalMoves] = useState([]);
  const [pendingPromotion, setPendingPromotion] = useState(null);
  const [playerRole, setPlayerRole] = useState(null);
  const [playerColor, setPlayerColor] = useState(null);
  const [roomCode, setRoomCode] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [connectionPhase, setConnectionPhase] = useState('idle');
  const [opponentConnected, setOpponentConnected] = useState(false);
  const socketRef = useRef(null);

  useEffect(() => () => {
    if (socketRef.current) {
      socketRef.current.close();
      socketRef.current = null;
    }
  }, []);

  const resetBoardSelection = useCallback(() => {
    setSelectedSquare(null);
    setLegalMoves([]);
    setPendingPromotion(null);
  }, []);

  useEffect(() => {
    resetBoardSelection();
  }, [gameState.turn, resetBoardSelection]);

  const connectSocket = useCallback(
    (messageFactory) => {
      const existing = socketRef.current;
      const message = messageFactory();

      if (existing && existing.readyState === WebSocket.OPEN) {
        existing.send(JSON.stringify(message));
        return;
      }

      const ws = new WebSocket(SERVER_URL);
      socketRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify(message));
      };

      ws.onclose = () => {
        setConnectionPhase('disconnected');
        setOpponentConnected(false);
      };

      ws.onerror = () => {
        setConnectionPhase('error');
      };

      ws.onmessage = (event) => {
        const payload = JSON.parse(event.data);

        switch (payload.type) {
          case 'room-created':
            setPlayerColor(payload.color);
            setRoomCode(payload.code);
            setGameState(deserializeState(payload.state));
            setConnectionPhase('waiting');
            break;
          case 'room-joined':
            setPlayerColor(payload.color);
            setRoomCode(payload.code);
            setGameState(deserializeState(payload.state));
            setConnectionPhase('ready');
            setOpponentConnected(true);
            break;
          case 'opponent-joined':
            setConnectionPhase('ready');
            setOpponentConnected(true);
            break;
          case 'state-update':
            setGameState(deserializeState(payload.state));
            setOpponentConnected(true);
            break;
          case 'error':
            setConnectionPhase('error');
            break;
          default:
            break;
        }
      };
    },
    [],
  );

  const statusMessage = useMemo(() => {
    if (connectionPhase === 'error') return 'Connection error. Try again.';
    if (connectionPhase === 'disconnected') return 'Connection lost. Refresh or retry.';
    if (connectionPhase === 'connecting') return 'Connecting to server...';
    if (!playerRole) return 'Choose to host or join a game.';
    if (connectionPhase === 'waiting') return `Share room code ${roomCode} with your friend.`;
    if (connectionPhase === 'ready' && !opponentConnected) return 'Waiting for opponent...';
    if (gameState.status === 'checkmate') return `${gameState.winner} wins by checkmate!`;
    if (gameState.status === 'stalemate') return 'Game drawn by stalemate.';
    if (gameState.status === 'check') return 'Check!';
    return opponentConnected ? 'Game in progress.' : 'Set up your match.';
  }, [connectionPhase, gameState.status, gameState.winner, opponentConnected, playerRole, roomCode]);

  const quantumOverlay = useMemo(() => {
    const overlay = {};
    Object.entries(gameState.quantumKnights ?? {}).forEach(([pieceId, entry]) => {
      entry.possibilities.forEach((pos) => {
        overlay[`${pos.row}-${pos.col}`] = {
          pieceId,
          owner: entry.owner,
          isReal: pos.row === entry.actual.row && pos.col === entry.actual.col,
        };
      });
    });
    return overlay;
  }, [gameState.quantumKnights]);

  const startHosting = () => {
    setPlayerRole('host');
    setConnectionPhase('connecting');
    connectSocket(() => ({ type: 'create-room' }));
  };

  const startJoining = (event) => {
    event.preventDefault();
    if (!joinCode.trim()) return;
    setPlayerRole('guest');
    setConnectionPhase('connecting');
    connectSocket(() => ({ type: 'join-room', code: joinCode.trim().toUpperCase() }));
  };

  const sendMove = useCallback(
    (from, to, promotionType) => {
      if (!roomCode) return;
      if (socketRef.current && socketRef.current.readyState === WebSocket.OPEN) {
        socketRef.current.send(
          JSON.stringify({
            type: 'move',
            room: roomCode,
            move: {
              from,
              to,
              promotion: promotionType ?? null,
            },
          }),
        );
      }
    },
    [roomCode],
  );

  const executeMove = useCallback(
    (from, move, promotion = null) => {
      const next = applyMove(gameState, from, { row: move.row, col: move.col }, { ...move, promotion });
      if (next !== gameState) {
        setGameState(next);
        resetBoardSelection();
        setPendingPromotion(null);
        sendMove(from, { row: move.row, col: move.col }, promotion);
      }
    },
    [gameState, resetBoardSelection, sendMove],
  );

  const handlePromotionSelect = (pieceType) => {
    if (!pendingPromotion) return;
    executeMove(pendingPromotion.from, pendingPromotion.move, pieceType);
  };

  const handleSquareClick = (row, col) => {
    if (!playerColor || connectionPhase !== 'ready') return;
    if (!opponentConnected) return;
    if (gameState.status === 'checkmate' || gameState.status === 'stalemate') return;
    if (playerColor !== gameState.turn && !pendingPromotion) return;

    if (pendingPromotion) {
      return;
    }

    const overlay = quantumOverlay[`${row}-${col}`];
    const piece = gameState.board[row][col] ?? (overlay
      ? {
          type: 'knight',
          color: overlay.owner,
          id: overlay.pieceId,
          isQuantumGhost: !overlay.isReal,
        }
      : null);

    if (selectedSquare && selectedSquare.row === row && selectedSquare.col === col) {
      resetBoardSelection();
      return;
    }

    if (selectedSquare) {
      const targetMove = legalMoves.find((move) => move.row === row && move.col === col);
      if (targetMove) {
        if (targetMove.promotion) {
          setPendingPromotion({ from: selectedSquare, move: targetMove, color: playerColor });
        } else {
          executeMove(selectedSquare, targetMove);
        }
        return;
      }
    }

    if (!piece || piece.color !== playerColor) {
      resetBoardSelection();
      return;
    }

    if (playerColor !== gameState.turn) {
      resetBoardSelection();
      return;
    }

    const moves = overlay && piece.type === 'knight'
      ? getQuantumKnightMoves(gameState, row, col)
      : getLegalMoves(gameState, row, col);
    setSelectedSquare({ row, col });
    setLegalMoves(moves);
  };

  const renderControls = () => {
    if (!playerRole) {
      return (
        <div className="setup-panel">
          <button type="button" onClick={startHosting} className="primary">
            Host Game
          </button>
          <form onSubmit={startJoining} className="join-form">
            <label htmlFor="join-code">Join Code</label>
            <div className="join-row">
              <input
                id="join-code"
                value={joinCode}
                onChange={(event) => setJoinCode(event.target.value.toUpperCase())}
                placeholder="Enter code"
                maxLength={6}
                required
              />
              <button type="submit" className="secondary">
                Join Game
              </button>
            </div>
          </form>
        </div>
      );
    }

  return (
      <div className="info-panel">
        <div className="info-row">
          <span>Role:</span>
          <strong>{playerRole}</strong>
        </div>
        <div className="info-row">
          <span>Color:</span>
          <strong>{playerColor ?? 'assigning...'}</strong>
        </div>
        <div className="info-row">
          <span>Room Code:</span>
          <strong>{roomCode || 'pending'}</strong>
        </div>
        <div className="info-row">
          <span>Status:</span>
          <strong>{statusMessage}</strong>
        </div>
      </div>
    );
  };

  const inCheck = playerColor ? isKingInCheck(gameState, playerColor) : false;

  return (
    <div className="app-shell">
      <header>
        <h1>Realtime Chess</h1>
        <p>Host a room, share the code, and play chess live with a friend.</p>
      </header>

      <main>
        <div className="layout">
          <section className="left-column">{renderControls()}</section>

          <section className="board-column">
            <ChessBoard
              board={gameState.board}
              quantumOverlay={quantumOverlay}
              orientation={playerColor === 'black' ? 'black' : 'white'}
              selected={selectedSquare}
              legalMoves={legalMoves}
              turn={gameState.turn}
              onSquareClick={handleSquareClick}
              pendingPromotion={pendingPromotion}
              onPromotionSelect={handlePromotionSelect}
            />
            {inCheck && gameState.status !== 'checkmate' && (
              <div className="alert">You are in check!</div>
            )}
          </section>

          <section className="right-column">
            <div className="status-card">
              <h2>Game Status</h2>
              <p>{statusMessage}</p>
            </div>
          </section>
        </div>
      </main>
      </div>
  );
};

export default App;

