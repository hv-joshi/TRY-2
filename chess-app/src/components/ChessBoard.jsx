import PropTypes from 'prop-types';
import { BOARD_FILES, BOARD_RANKS, squareLabel } from '../lib/chess.js';

const pieceAsset = (piece) => {
  if (!piece) return null;
  const typeMap = {
    pawn: 'p',
    knight: 'n',
    bishop: 'b',
    rook: 'r',
    queen: 'q',
    king: 'k',
  };
  const typeKey = typeMap[piece.type] ?? piece.type?.charAt(0) ?? '';
  const colorKey = piece.color === 'white' ? 'w' : 'b';
  return `/chesspieces/${typeKey}${colorKey}.svg`;
};

const ChessBoard = ({
  board,
  quantumOverlay,
  orientation,
  selected,
  legalMoves,
  turn,
  onSquareClick,
  pendingPromotion,
  onPromotionSelect,
}) => {
  const baseRows = [...board.keys()];
  const baseCols = [...board[0].keys()];
  const rows = orientation === 'white' ? baseRows : [...baseRows].reverse();
  const cols = orientation === 'white' ? baseCols : [...baseCols].reverse();
  const files = orientation === 'white' ? BOARD_FILES : [...BOARD_FILES].reverse();
  const ranks = orientation === 'white' ? BOARD_RANKS : [...BOARD_RANKS].reverse();

  const isLegal = (row, col) => legalMoves.some((move) => move.row === row && move.col === col);

  return (
    <div className="chess-wrapper">
      <div className="board-shell">
        <div className="board-surface">
          <div className="board-grid">
            {rows.map((rowIdx) => (
              <div className="board-row" key={`row-${rowIdx}`}>
              {cols.map((colIdx) => {
                const overlay = quantumOverlay?.[`${rowIdx}-${colIdx}`];
                const piece = board[rowIdx][colIdx] ?? (overlay
                  ? { type: 'knight', color: overlay.owner }
                  : null);
                  const isDark = (rowIdx + colIdx) % 2 === 1;
                  const isSelected = selected?.row === rowIdx && selected?.col === colIdx;
                  const highlight = isLegal(rowIdx, colIdx);
                  const label = squareLabel(rowIdx, colIdx);
                const isQuantum = Boolean(overlay);
                const imageClass = isQuantum ? 'quantum' : '';

                  return (
                    <button
                      key={label}
                      type="button"
                      className={`square ${isDark ? 'dark' : 'light'} ${
                        isSelected ? 'selected' : ''
                      } ${highlight ? 'legal' : ''}`}
                      onClick={() => onSquareClick(rowIdx, colIdx)}
                      aria-label={`square ${label}`}
                    >
                      {piece && (
                      <img
                        src={pieceAsset(piece)}
                        alt={`${piece.color} ${piece.type}`}
                        draggable={false}
                        className={imageClass}
                      />
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {pendingPromotion && (
            <div className="promotion-overlay" role="dialog" aria-modal="true">
              <div className="promotion-panel">
                <h3>Promote pawn</h3>
                <div className="promotion-options">
                  {['queen', 'rook', 'bishop', 'knight'].map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => onPromotionSelect(type)}
                      className="promotion-option"
                    >
                      <img
                        src={pieceAsset({ type, color: pendingPromotion.color })}
                        alt={`${pendingPromotion.color} ${type}`}
                        draggable={false}
                      />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="rank-axis">
          {ranks.map((rank) => (
            <span key={`rank-${rank}`}>{rank}</span>
          ))}
        </div>
        <div className="file-axis">
          {files.map((file) => (
            <span key={`file-${file}`}>{file}</span>
          ))}
        </div>
      </div>

      <div className="board-footer">
        <span>
          Turn: <strong>{turn}</strong>
        </span>
      </div>
    </div>
  );
};

ChessBoard.propTypes = {
  board: PropTypes.arrayOf(PropTypes.array).isRequired,
  quantumOverlay: PropTypes.objectOf(
    PropTypes.shape({
      pieceId: PropTypes.string,
      owner: PropTypes.oneOf(['white', 'black']).isRequired,
      isReal: PropTypes.bool.isRequired,
    }),
  ),
  orientation: PropTypes.oneOf(['white', 'black']).isRequired,
  selected: PropTypes.shape({
    row: PropTypes.number,
    col: PropTypes.number,
  }),
  legalMoves: PropTypes.arrayOf(
    PropTypes.shape({
      row: PropTypes.number.isRequired,
      col: PropTypes.number.isRequired,
    }),
  ),
  turn: PropTypes.string.isRequired,
  onSquareClick: PropTypes.func.isRequired,
  pendingPromotion: PropTypes.shape({
    color: PropTypes.string.isRequired,
  }),
  onPromotionSelect: PropTypes.func.isRequired,
};

ChessBoard.defaultProps = {
  quantumOverlay: {},
  selected: null,
  legalMoves: [],
  pendingPromotion: null,
};

export default ChessBoard;


