import http from 'http';
import process from 'node:process';
import { WebSocket, WebSocketServer } from 'ws';
import {
  applyMove,
  createInitialGameState,
  getLegalMoves,
  serializeState,
} from '../src/lib/chess.js';

const PORT = process.env.PORT ? Number(process.env.PORT) : 4000;

const rooms = new Map();

const generateRoomCode = () => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
};

const ensureRoomCode = () => {
  let code = generateRoomCode();
  while (rooms.has(code)) {
    code = generateRoomCode();
  }
  return code;
};

const createRoom = (hostSocket) => {
  const code = ensureRoomCode();
  const state = createInitialGameState();
  const room = {
    code,
    state,
    players: {
      white: hostSocket,
      black: null,
    },
  };
  rooms.set(code, room);
  hostSocket.roomCode = code;
  hostSocket.playerColor = 'white';

  hostSocket.send(
    JSON.stringify({
      type: 'room-created',
      code,
      color: 'white',
      state: serializeState(state),
    }),
  );
};

const joinRoom = (socket, code) => {
  const room = rooms.get(code);
  if (!room) {
    socket.send(JSON.stringify({ type: 'error', message: 'Room not found' }));
    return;
  }

  if (room.players.black) {
    socket.send(JSON.stringify({ type: 'error', message: 'Room already full' }));
    return;
  }

  room.players.black = socket;
  socket.roomCode = code;
  socket.playerColor = 'black';

  socket.send(
    JSON.stringify({
      type: 'room-joined',
      code,
      color: 'black',
      state: serializeState(room.state),
    }),
  );

  if (room.players.white) {
    room.players.white.send(JSON.stringify({ type: 'opponent-joined' }));
  }
};

const broadcastState = (room) => {
  const payload = JSON.stringify({ type: 'state-update', state: serializeState(room.state) });
  if (room.players.white?.readyState === WebSocket.OPEN) {
    room.players.white.send(payload);
  }
  if (room.players.black?.readyState === WebSocket.OPEN) {
    room.players.black.send(payload);
  }
};

const applyServerMove = (socket, payload) => {
  const { move, room: code } = payload;
  if (!code || !move) return;

  const room = rooms.get(code);
  if (!room) {
    socket.send(JSON.stringify({ type: 'error', message: 'Room missing' }));
    return;
  }

  if (socket.playerColor !== room.state.turn) {
    return;
  }

  const { from, to, promotion } = move;
  if (!from || !to) return;

  const legalMoves = getLegalMoves(room.state, from.row, from.col);
  const requiresPromotion = legalMoves.some(
    (candidate) => candidate.row === to.row && candidate.col === to.col && candidate.promotion,
  );

  const promotionPiece = requiresPromotion ? promotion || 'queen' : null;
  const metadata = promotionPiece ? { promotion: promotionPiece } : {};
  const nextState = applyMove(room.state, from, to, metadata);

  if (nextState === room.state) {
    return;
  }

  room.state = nextState;
  broadcastState(room);
};

const cleanupSocket = (socket) => {
  const code = socket.roomCode;
  if (!code) return;
  const room = rooms.get(code);
  if (!room) return;

  if (room.players.white === socket) room.players.white = null;
  if (room.players.black === socket) room.players.black = null;

  if (!room.players.white && !room.players.black) {
    rooms.delete(code);
  }
};

const server = http.createServer();
const wss = new WebSocketServer({ server });

wss.on('connection', (socket) => {
  socket.on('message', (raw) => {
    let payload;
    try {
      payload = JSON.parse(raw);
    } catch (err) {
      console.error('Invalid payload received', err);
      socket.send(JSON.stringify({ type: 'error', message: 'Invalid payload' }));
      return;
    }

    switch (payload.type) {
      case 'create-room':
        createRoom(socket);
        break;
      case 'join-room':
        if (typeof payload.code === 'string') {
          joinRoom(socket, payload.code.toUpperCase());
        }
        break;
      case 'move':
        applyServerMove(socket, payload);
        break;
      default:
        socket.send(JSON.stringify({ type: 'error', message: 'Unknown message type' }));
    }
  });

  socket.on('close', () => {
    cleanupSocket(socket);
  });
});

server.listen(PORT, () => {
  console.log(`Realtime chess server running on ws://localhost:${PORT}`);
});


