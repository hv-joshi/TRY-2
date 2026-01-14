# Realtime Chess

Online chess built with React and Vite. Host a private room, share the generated code with a friend, and play a full game with legal move validation, check detection, and promotion selection.

## Features

- Modern chessboard UI with SVG pieces (bundled in `public/chesspieces`).
- Complete move rules: castling, en passant, promotions, check/checkmate/stalemate detection.
- Host / join flow backed by a lightweight WebSocket server with five-character room codes.
- Promotion picker overlay and legal-move highlights.
- Move history, status messages, and turn indicators per player.

## Getting Started

### Prerequisites

- Node.js 18+

### Installation

```bash
npm install
```

### Start the realtime server

```bash
npm run server
```

The server defaults to port `4000`. Override with `PORT=5000 npm run server` and point the client at the new port via `VITE_CHESS_SERVER`.

### Start the React dev server

```bash
npm run dev
```

Open the printed URL (typically `http://localhost:5173`). Ensure the realtime server is running before hosting or joining a room.

> The client automatically points to `ws://<current-host>:4000` when `VITE_CHESS_SERVER` is not set, so sharing your LAN IP (e.g. `npm run dev -- --host 0.0.0.0`) lets other devices connect without extra configuration. Set `VITE_CHESS_SERVER` only when the WebSocket lives on a different origin.

## Hosting a Game

1. Click **Host Game** to create a room.
2. Share the displayed five-character code with your opponent.
3. You play as white; when the opponent joins the game starts automatically.

## Joining a Game

1. Enter the room code supplied by the host.
2. Click **Join Game** to connect as black.

## Deployment Notes

- Provide an environment variable named `VITE_CHESS_SERVER` that points to the deployed WebSocket endpoint (for example `wss://your-domain.com`).
- Run the Node server wherever WebSockets are supported and expose the same path.

## Linting

```bash
npm run lint
```

## License

This project is delivered as-is for demonstration purposes.
