import { Component, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';

type Color = 'w' | 'b';
type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
interface Piece { type: PieceType; color: Color; }
type Board = (Piece | null)[][];

interface Position { l: number; t: number; x: number; y: number; }
interface Timeline { 
  id: number; 
  boards: Board[]; 
  startT: number; 
  active: boolean; 
  parentTlId?: number; 
  branchT?: number; 
}

const INITIAL_BOARD: Board = [
  [{type:'r',color:'b'},{type:'n',color:'b'},{type:'b',color:'b'},{type:'q',color:'b'},{type:'k',color:'b'},{type:'b',color:'b'},{type:'n',color:'b'},{type:'r',color:'b'}],
  [{type:'p',color:'b'},{type:'p',color:'b'},{type:'p',color:'b'},{type:'p',color:'b'},{type:'p',color:'b'},{type:'p',color:'b'},{type:'p',color:'b'},{type:'p',color:'b'}],
  Array(8).fill(null), Array(8).fill(null), Array(8).fill(null), Array(8).fill(null),
  [{type:'p',color:'w'},{type:'p',color:'w'},{type:'p',color:'w'},{type:'p',color:'w'},{type:'p',color:'w'},{type:'p',color:'w'},{type:'p',color:'w'},{type:'p',color:'w'}],
  [{type:'r',color:'w'},{type:'n',color:'w'},{type:'b',color:'w'},{type:'q',color:'w'},{type:'k',color:'w'},{type:'b',color:'w'},{type:'n',color:'w'},{type:'r',color:'w'}]
];

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="min-h-screen bg-gray-900 text-white p-4 font-sans flex flex-col">
      <div class="flex justify-between items-center mb-4">
        <div class="flex items-center gap-4">
          <h1 class="text-3xl font-bold text-purple-400">5D Chess</h1>
          <div class="h-8 w-px bg-gray-700 mx-2"></div>
          <div class="text-xl flex items-center gap-3">
            <span>Turn: <span [class.text-white]="turn() === 'w'" [class.text-gray-400]="turn() === 'b'">{{ turn() === 'w' ? 'White' : 'Black' }}</span></span>
            @if (gameResult()) {
              <span class="px-2 py-0.5 bg-red-600 text-white text-xs font-black rounded animate-bounce shadow-[0_0_10px_rgba(220,38,38,0.5)]">
                {{ gameResult() }}
              </span>
            }
          </div>
        </div>
        
        <div class="flex gap-4 items-center">
          <div class="flex items-center gap-2 bg-gray-800 p-1 rounded-full border border-gray-700">
            <span class="text-xs px-2 text-gray-400">Anim</span>
            <button (click)="toggleAnimations()" 
                    class="w-6 h-6 rounded-full transition-all flex items-center justify-center"
                    [ngClass]="animationsEnabled() ? 'bg-purple-600' : 'bg-gray-600'">
              <div class="w-2 h-2 bg-white rounded-full"></div>
            </button>
          </div>
          <button (click)="endTurn()" 
                  [disabled]="isCurrentPlayerInCheck()"
                  class="px-4 py-2 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed rounded font-bold text-xs transition-colors">
            Pass Turn
          </button>
          <button (click)="newGame()" class="px-4 py-2 bg-purple-600 hover:bg-purple-500 rounded font-bold transition-colors">New Game</button>
        </div>
      </div>
      
      <div class="flex-1 overflow-auto relative border border-gray-700 rounded-lg p-4 bg-gray-800">
        <!-- SVG Layer for Arrows -->
        <svg class="absolute top-0 left-0 w-full h-full pointer-events-none z-0" style="min-width: 100%; min-height: 100%">
          <defs>
            <marker id="arrowhead-purple" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orientation="auto">
              <polygon points="0 0, 10 3.5, 0 7" fill="#a855f7" />
            </marker>
            <marker id="arrowhead-white" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orientation="auto">
              <polygon points="0 0, 10 3.5, 0 7" fill="#ffffff" />
            </marker>
            <marker id="arrowhead-black" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orientation="auto">
              <polygon points="0 0, 10 3.5, 0 7" fill="#000000" />
            </marker>
          </defs>

          @for (tl of timelines(); track tl.id; let tlIdx = $index) {
            @let color = getTimelineArrowColor(tl);
            @let marker = 'url(#arrowhead-' + (tl.active ? 'purple' : (color === '#ffffff' ? 'white' : 'black')) + ')';
            
            <!-- Horizontal Arrows between boards -->
            @for (board of tl.boards; track $index; let bIdx = $index) {
              @if (bIdx < tl.boards.length - 1) {
                <line [attr.x1]="64 + (tl.startT + bIdx) * 272 + 256" 
                      [attr.y1]="tlIdx * 320 + 144" 
                      [attr.x2]="64 + (tl.startT + bIdx + 1) * 272 - 8" 
                      [attr.y2]="tlIdx * 320 + 144" 
                      [attr.stroke]="color" 
                      stroke-width="8" 
                      [attr.marker-end]="marker" />
              }
            }

            <!-- Branching Arrows -->
            @if (tl.parentTlId !== undefined && tl.branchT !== undefined) {
              @let parentIdx = getTimelineIndexById(tl.parentTlId);
              @if (parentIdx !== -1) {
                <path [attr.d]="getBranchPath(tl.branchT, parentIdx, tlIdx)" 
                      [attr.stroke]="color" 
                      stroke-width="4" 
                      fill="none" 
                      [attr.marker-end]="marker" />
              }
            }
          }
        </svg>

        <!-- Present Bar -->
        <div class="absolute top-0 bottom-0 w-2 bg-gray-900 border-x border-purple-500/30 z-10 shadow-[0_0_15px_rgba(0,0,0,0.8)] transition-all duration-500"
             [style.left.px]="getPresentBarX()">
          <div class="h-full w-full bg-gradient-to-b from-purple-900/20 via-transparent to-purple-900/20"></div>
          <div class="absolute -top-2 -left-8 bg-gray-900 border border-purple-500/50 text-purple-400 text-[10px] px-2 py-0.5 rounded font-bold uppercase tracking-wider shadow-lg">Present</div>
        </div>

        <div class="flex flex-col gap-8 w-max relative z-10">
          @for (tl of timelines(); track tl.id) {
            <div class="flex gap-4 items-center h-64 my-4">
              <div class="w-12 text-center font-bold flex flex-col items-center" [ngClass]="tl.active ? 'text-purple-400' : 'text-gray-500'">
                <span class="text-xs opacity-50">L</span>
                <span>{{tl.id}}</span>
              </div>
              
              <!-- Empty space for startT -->
              @for (_ of [].constructor(tl.startT); track $index) {
                <div class="w-64 h-64 flex-shrink-0 mr-4"></div>
              }
              
              @for (board of tl.boards; track $index; let boardIndex = $index) {
                <div class="relative flex-shrink-0 w-64 h-64">
                  @if (board) {
                    <div class="w-full h-full border-4 transition-all duration-300" 
                         [ngClass]="{
                           'border-white/80': (tl.startT + boardIndex) % 2 === 0, 
                           'border-black/80': (tl.startT + boardIndex) % 2 !== 0,
                           'shadow-[0_0_20px_rgba(168,85,247,0.6)] scale-105 z-20': isBoardActive(tl.id, tl.startT + boardIndex),
                           'opacity-40 grayscale-[0.5]': !isBoardActive(tl.id, tl.startT + boardIndex) && !isSelectedBoard(tl.id, tl.startT + boardIndex) && !isBoardInFuture(tl.id, tl.startT + boardIndex),
                           'border-purple-500/50': isSelectedBoard(tl.id, tl.startT + boardIndex)
                         }">
                      
                      <div class="absolute -top-6 left-0 text-[10px] text-gray-500 font-mono flex items-center gap-1">
                        <span class="opacity-50">T</span>
                        <span>{{tl.startT + boardIndex}}</span>
                        @if (isBoardActive(tl.id, tl.startT + boardIndex)) {
                          <span class="w-1.5 h-1.5 bg-purple-400 rounded-full animate-pulse ml-1"></span>
                        }
                      </div>
                      
                      <div class="grid grid-cols-8 grid-rows-8 w-full h-full">
                        @for (row of board; track $index; let y = $index) {
                          @for (piece of row; track $index; let x = $index) {
                            <div 
                                 class="w-full h-full flex items-center justify-center text-2xl cursor-pointer select-none transition-all duration-200"
                                 role="button"
                                 tabindex="0"
                                 [ngClass]="{
                                   'bg-[#ebecd0]': (x + y) % 2 === 0 && !isSquareSelected(tl.id, tl.startT + boardIndex, x, y) && !isSquareHighlighted(tl.id, tl.startT + boardIndex, x, y) && !isKingInCheck(tl.id, tl.startT + boardIndex, x, y),
                                   'bg-[#779556]': (x + y) % 2 !== 0 && !isSquareSelected(tl.id, tl.startT + boardIndex, x, y) && !isSquareHighlighted(tl.id, tl.startT + boardIndex, x, y) && !isKingInCheck(tl.id, tl.startT + boardIndex, x, y),
                                   'bg-yellow-400/80': isSquareSelected(tl.id, tl.startT + boardIndex, x, y),
                                   'bg-purple-500/60': isSquareHighlighted(tl.id, tl.startT + boardIndex, x, y) && !piece,
                                   'bg-red-500/80': isSquareHighlighted(tl.id, tl.startT + boardIndex, x, y) && piece,
                                   'bg-red-600/80 animate-pulse': isKingInCheck(tl.id, tl.startT + boardIndex, x, y)
                                 }"
                                 (click)="onSquareClick(tl.id, tl.startT + boardIndex, x, y)"
                                 (keydown.enter)="onSquareClick(tl.id, tl.startT + boardIndex, x, y)">
                              @if (piece) {
                                <span class="transform transition-transform" 
                                      [class.scale-125]="isSquareSelected(tl.id, tl.startT + boardIndex, x, y)"
                                      [ngClass]="piece.color === 'w' ? 'text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.5)]' : 'text-black drop-shadow-[0_2px_2px_rgba(255,255,255,0.3)]'" 
                                      [innerHTML]="getPieceSymbol(piece)"></span>
                              }
                            </div>
                          }
                        }
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          }
        </div>
      </div>
      
      <div class="mt-4 grid grid-cols-3 gap-4">
        <div class="bg-gray-800 p-3 rounded border border-gray-700 text-xs flex flex-col gap-2">
          <div>
            <h3 class="font-bold text-purple-400 mb-1 uppercase tracking-tighter">Status</h3>
            <p>Active boards: <span class="text-white font-mono">{{ activeBoardsCount() }}</span></p>
            <p class="text-[10px] text-gray-500 mt-1 italic">Play all boards at the Present Bar to end your turn.</p>
          </div>
          <div class="border-t border-gray-700 pt-2">
            <h3 class="font-bold text-gray-500 mb-1 uppercase tracking-tighter text-[9px]">History</h3>
            <div class="max-h-20 overflow-y-auto font-mono text-[9px] text-gray-400">
              @for (entry of history(); track $index) {
                <div class="border-b border-gray-700/50 py-0.5">{{ entry }}</div>
              }
            </div>
          </div>
        </div>
        <div class="bg-gray-800 p-3 rounded border border-gray-700 text-[10px] leading-relaxed col-span-2">
          <h3 class="font-bold text-purple-400 mb-1 uppercase tracking-tighter">Quick Rules</h3>
          <div class="grid grid-cols-2 gap-x-4">
            <p>• 1 Time Unit = 2 Boards (W+B)</p>
            <p>• Rook: 1 dimension at a time</p>
            <p>• Bishop: 2 dimensions, equal distance</p>
            <p>• Queen: Any number of dimensions</p>
            <p>• Knight: 2 units in one, 1 in another</p>
            <p>• Pawn: Moves Y/Parallel, Captures 2D</p>
          </div>
        </div>
      </div>
    </div>
  `
})
export class App {
  timelines = signal<Timeline[]>([]);
  turn = signal<Color>('w');
  animationsEnabled = signal<boolean>(true);
  
  selectedPos = signal<Position | null>(null);
  legalMoves = signal<Position[]>([]);
  
  playedBoards = signal<Set<string>>(new Set());
  history = signal<string[]>([]);

  minLastT = computed(() => {
    const activeTls = this.timelines().filter(tl => tl.active);
    if (activeTls.length === 0) return 0;
    return Math.min(...activeTls.map(tl => tl.startT + tl.boards.length - 1));
  });

  activeBoards = computed(() => {
    const tls = this.timelines();
    const turn = this.turn();
    const minT = this.minLastT();
    
    return tls.filter(tl => {
      if (!tl.active) return false;
      const t = tl.startT + tl.boards.length - 1;
      if (t !== minT) return false;
      const isPlayerTurn = (t % 2 === 0 && turn === 'w') || (t % 2 !== 0 && turn === 'b');
      return isPlayerTurn;
    });
  });

  constructor() {
    this.newGame();
  }

  toggleAnimations() {
    this.animationsEnabled.update(v => !v);
  }

  getTimelineArrowColor(tl: Timeline): string {
    if (tl.active) return '#a855f7'; // Purple
    const lastT = tl.startT + tl.boards.length - 1;
    return lastT % 2 === 0 ? '#ffffff' : '#000000'; // White or Black
  }

  getTimelineIndexById(id: number): number {
    return this.timelines().findIndex(t => t.id === id);
  }

  getBranchPath(branchT: number, parentIdx: number, childIdx: number): string {
    const x1 = 64 + branchT * 272 + 128;
    const y1 = parentIdx * 320 + 144;
    const x2 = 64 + (branchT + 1) * 272;
    const y2 = childIdx * 320 + 144;
    
    // Curved path from parent board to child timeline start
    const cp1x = x1;
    const cp1y = y1 + (childIdx > parentIdx ? 64 : -64);
    const cp2x = x2 - 64;
    const cp2y = y2;
    
    return `M ${x1} ${y1} C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${x2} ${y2}`;
  }

  getPresentBarX(): number {
    const minT = this.minLastT();
    // 64px (label + gap) + (minT * 272px (board + gap)) + 128px (half board)
    return 64 + (minT * 272) + 128;
  }

  isBoardInFuture(l: number, t: number): boolean {
    return t > this.minLastT();
  }

  newGame() {
    this.timelines.set([{
      id: 0,
      boards: [this.cloneBoard(INITIAL_BOARD)],
      startT: 0,
      active: true
    }]);
    this.turn.set('w');
    this.selectedPos.set(null);
    this.legalMoves.set([]);
    this.history.set([]);
  }

  cloneBoard(board: Board): Board {
    return board.map(row => row.map(p => p ? { ...p } : null));
  }

  getBoard(l: number, t: number, tls: Timeline[] = this.timelines()): Board | null {
    const tl = tls.find(t => t.id === l);
    if (!tl) return null;
    const idx = t - tl.startT;
    if (idx < 0 || idx >= tl.boards.length) return null;
    return tl.boards[idx];
  }

  isCheck(color: Color, tls: Timeline[] = this.timelines()): boolean {
    const opponentColor = color === 'w' ? 'b' : 'w';
    
    // 1. Find all kings of 'color' on the LATEST boards of each timeline
    const kings: Position[] = [];
    for (const tl of tls) {
      if (tl.boards.length === 0) continue;
      const bIdx = tl.boards.length - 1;
      const t = tl.startT + bIdx;
      const board = tl.boards[bIdx];
      board.forEach((row, y) => {
        row.forEach((piece, x) => {
          if (piece && piece.type === 'k' && piece.color === color) {
            kings.push({ l: tl.id, t, x, y });
          }
        });
      });
    }

    if (kings.length === 0) return false;

    // 2. Check if any opponent piece on a board where it's THEIR turn can reach any king
    for (const tl of tls) {
      if (tl.boards.length === 0) continue;
      const bIdx = tl.boards.length - 1;
      const t = tl.startT + bIdx;
      
      // Is it the opponent's turn on this board?
      const isOpponentTurn = (t % 2 === 0 && opponentColor === 'w') || (t % 2 !== 0 && opponentColor === 'b');
      if (!isOpponentTurn) continue;

      const board = tl.boards[bIdx];
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const piece = board[y][x];
          if (piece && piece.color === opponentColor) {
            const moves = this.calculatePseudoLegalMoves({ l: tl.id, t, x, y }, piece, tls);
            if (moves.some(m => kings.some(k => k.l === m.l && k.t === m.t && k.x === m.x && k.y === m.y))) {
              return true;
            }
          }
        }
      }
    }
    return false;
  }

  isCurrentPlayerInCheck = computed(() => {
    return this.isCheck(this.turn());
  });

  gameResult = computed(() => {
    const inCheck = this.isCurrentPlayerInCheck();
    const activeBoards = this.activeBoards();
    if (activeBoards.length === 0) return inCheck ? 'CHECK!' : null;

    let hasLegalMove = false;
    for (const tl of activeBoards) {
      const t = tl.startT + tl.boards.length - 1;
      const board = tl.boards[tl.boards.length - 1];
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const piece = board[y][x];
          if (piece && piece.color === this.turn()) {
            const moves = this.calculateLegalMoves({ l: tl.id, t, x, y }, piece);
            if (moves.length > 0) {
              hasLegalMove = true;
              break;
            }
          }
        }
        if (hasLegalMove) break;
      }
      if (hasLegalMove) break;
    }

    if (!hasLegalMove) {
      return inCheck ? 'CHECKMATE!' : 'STALEMATE!';
    }
    return inCheck ? 'CHECK!' : null;
  });

  kingsInCheck = computed(() => {
    const tls = this.timelines();
    const checkedKings = new Set<string>();
    
    const findKings = (color: Color) => {
      const kings: Position[] = [];
      for (const tl of tls) {
        if (tl.boards.length === 0) continue;
        const bIdx = tl.boards.length - 1;
        const t = tl.startT + bIdx;
        const board = tl.boards[bIdx];
        board.forEach((row, y) => {
          row.forEach((piece, x) => {
            if (piece && piece.type === 'k' && piece.color === color) {
              kings.push({ l: tl.id, t, x, y });
            }
          });
        });
      }
      return kings;
    };

    const checkKings = (color: Color) => {
      const kings = findKings(color);
      if (kings.length === 0) return;
      const opponentColor = color === 'w' ? 'b' : 'w';
      
      for (const tl of tls) {
        if (tl.boards.length === 0) continue;
        const bIdx = tl.boards.length - 1;
        const t = tl.startT + bIdx;
        const isOpponentTurn = (t % 2 === 0 && opponentColor === 'w') || (t % 2 !== 0 && opponentColor === 'b');
        if (!isOpponentTurn) continue;

        const board = tl.boards[bIdx];
        for (let y = 0; y < 8; y++) {
          for (let x = 0; x < 8; x++) {
            const piece = board[y][x];
            if (piece && piece.color === opponentColor) {
              const moves = this.calculatePseudoLegalMoves({ l: tl.id, t, x, y }, piece, tls);
              for (const m of moves) {
                for (const k of kings) {
                  if (m.l === k.l && m.t === k.t && m.x === k.x && m.y === k.y) {
                    checkedKings.add(`${k.l},${k.t},${k.x},${k.y}`);
                  }
                }
              }
            }
          }
        }
      }
    };

    checkKings('w');
    checkKings('b');
    return checkedKings;
  });

  isKingInCheck(l: number, t: number, x: number, y: number): boolean {
    return this.kingsInCheck().has(`${l},${t},${x},${y}`);
  }

  isBoardActive(l: number, t: number): boolean {
    const tl = this.timelines().find(tl => tl.id === l);
    if (!tl || !tl.active) return false;
    
    const t_latest = tl.startT + tl.boards.length - 1;
    if (t !== t_latest) return false;

    const minT = this.minLastT();
    if (t !== minT) return false;

    const isPlayerTurn = (t % 2 === 0 && this.turn() === 'w') || (t % 2 !== 0 && this.turn() === 'b');
    return isPlayerTurn;
  }

  activeBoardsCount(): number {
    return this.activeBoards().length;
  }

  movesMadeThisTurn(): number {
    // Since we removed playedBoards, we can't easily track moves made *this* turn
    // without more state. But we can show how many boards are left to play.
    return 0; // Placeholder or remove from UI
  }

  isSelectedBoard(l: number, t: number): boolean {
    const sel = this.selectedPos();
    return sel !== null && sel.l === l && sel.t === t;
  }

  isSquareSelected(l: number, t: number, x: number, y: number): boolean {
    const sel = this.selectedPos();
    return sel !== null && sel.l === l && sel.t === t && sel.x === x && sel.y === y;
  }

  isSquareHighlighted(l: number, t: number, x: number, y: number): boolean {
    return this.legalMoves().some(m => m.l === l && m.t === t && m.x === x && m.y === y);
  }

  getPieceSymbol(piece: Piece): string {
    const symbols: Record<string, Record<string, string>> = {
      'w': { 'k': '♔', 'q': '♕', 'r': '♖', 'b': '♗', 'n': '♘', 'p': '♙' },
      'b': { 'k': '♚', 'q': '♛', 'r': '♜', 'b': '♝', 'n': '♞', 'p': '♟' }
    };
    return symbols[piece.color][piece.type] || '';
  }

  onSquareClick(l: number, t: number, x: number, y: number) {
    const board = this.getBoard(l, t);
    if (!board) return;

    const piece = board[y][x];
    const sel = this.selectedPos();

    if (sel && this.isSquareHighlighted(l, t, x, y)) {
      this.makeMove(sel, { l, t, x, y });
      return;
    }

    if (piece && piece.color === this.turn() && this.isBoardActive(l, t)) {
      this.selectedPos.set({ l, t, x, y });
      this.legalMoves.set(this.calculateLegalMoves({ l, t, x, y }, piece));
    } else {
      this.selectedPos.set(null);
      this.legalMoves.set([]);
    }
  }

  calculateLegalMoves(pos: Position, piece: Piece): Position[] {
    const pseudoMoves = this.calculatePseudoLegalMoves(pos, piece);
    return pseudoMoves.filter(to => {
      const simulatedTls = this.simulateMove(pos, to);
      return !this.isCheck(piece.color, simulatedTls);
    });
  }

  simulateMove(from: Position, to: Position): Timeline[] {
    const timelines = this.timelines().map(tl => ({
      ...tl,
      boards: tl.boards.map(b => this.cloneBoard(b))
    }));

    const fromTlIndex = timelines.findIndex(tl => tl.id === from.l);
    const fromTl = timelines[fromTlIndex];
    const fromBoard = fromTl.boards[from.t - fromTl.startT];
    const piece = fromBoard[from.y][from.x]!;

    const targetTl = timelines.find(tl => tl.id === to.l);
    if (!targetTl) return timelines;
    const targetBoard = targetTl.boards[to.t - targetTl.startT];
    if (!targetBoard) return timelines;

    const newBoard = this.cloneBoard(targetBoard);
    newBoard[to.y][to.x] = piece;

    if (from.l === to.l && from.t === to.t) {
      newBoard[from.y][from.x] = null;
      fromTl.boards.push(newBoard);
    } else {
      const newTlId = Math.max(...timelines.map(t => t.id)) + 1;
      const presentBoard = this.cloneBoard(fromBoard);
      presentBoard[from.y][from.x] = null;
      fromTl.boards.push(presentBoard);
      
      const newTl: Timeline = {
        id: newTlId,
        boards: [newBoard],
        startT: to.t + 1,
        active: true,
        parentTlId: from.l,
        branchT: to.t
      };
      timelines.push(newTl);
    }

    return timelines;
  }

  calculatePseudoLegalMoves(pos: Position, piece: Piece, tls: Timeline[] = this.timelines()): Position[] {
    const moves: Position[] = [];
    const { l, t, x, y } = pos;

    const getPieceAt = (nl: number, nt: number, nx: number, ny: number): Piece | null | undefined => {
      const board = this.getBoard(nl, nt, tls);
      if (!board) return undefined;
      if (nx < 0 || nx > 7 || ny < 0 || ny > 7) return undefined;
      return board[ny][nx];
    };

    const addMove = (nl: number, nt: number, nx: number, ny: number): boolean => {
      const target = getPieceAt(nl, nt, nx, ny);
      if (target === undefined) return false;
      if (target && target.color === piece.color) return false;
      moves.push({ l: nl, t: nt, x: nx, y: ny });
      return !target;
    };

    const slide = (directions: number[][]) => {
      for (const [dl, dt, dx, dy] of directions) {
        let nl = l + dl, nt = t + dt, nx = x + dx, ny = y + dy;
        while (addMove(nl, nt, nx, ny)) {
          nl += dl; nt += dt; nx += dx; ny += dy;
        }
      }
    };

    const step = (directions: number[][]) => {
      for (const [dl, dt, dx, dy] of directions) {
        addMove(l + dl, t + dt, x + dx, y + dy);
      }
    };

    const getDirections = (numDims: number, stepSize = 1) => {
      const dirs: number[][] = [];
      const dims = [0, 1, 2, 3]; // l, t, x, y
      
      const combine = (start: number, current: number[]) => {
        if (current.length === numDims) {
          const generateSigns = (idx: number, signs: number[]) => {
            if (idx === numDims) {
              const fullDir = [0, 0, 0, 0];
              for (let i = 0; i < numDims; i++) {
                // Scale Time axis by 2 (1 unit = 2 boards)
                const scale = current[i] === 1 ? 2 : 1;
                fullDir[current[i]] = signs[i] * stepSize * scale;
              }
              dirs.push(fullDir);
              return;
            }
            generateSigns(idx + 1, [...signs, 1]);
            generateSigns(idx + 1, [...signs, -1]);
          };
          generateSigns(0, []);
          return;
        }
        for (let i = start; i < dims.length; i++) {
          combine(i + 1, [...current, i]);
        }
      };
      combine(0, []);
      return dirs;
    };

    if (piece.type === 'r') {
      slide(getDirections(1));
    } else if (piece.type === 'b') {
      slide(getDirections(2));
    } else if (piece.type === 'q') {
      slide(getDirections(1));
      slide(getDirections(2));
      slide(getDirections(3));
      slide(getDirections(4));
    } else if (piece.type === 'k') {
      step(getDirections(1));
      step(getDirections(2));
      step(getDirections(3));
      step(getDirections(4));
    } else if (piece.type === 'n') {
      const knightDirs: number[][] = [];
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          if (i === j) continue;
          for (const s1 of [1, -1]) {
            for (const s2 of [1, -1]) {
              const dir = [0, 0, 0, 0];
              const scaleI = i === 1 ? 2 : 1;
              const scaleJ = j === 1 ? 2 : 1;
              dir[i] = s1 * 2 * scaleI;
              dir[j] = s2 * 1 * scaleJ;
              knightDirs.push(dir);
            }
          }
        }
      }
      step(knightDirs);
    } else if (piece.type === 'p') {
      const forwardY = piece.color === 'w' ? -1 : 1;
      const startY = piece.color === 'w' ? 6 : 1;
      
      if (getPieceAt(l, t, x, y + forwardY) === null) {
        addMove(l, t, x, y + forwardY);
        if (y === startY && getPieceAt(l, t, x, y + forwardY * 2) === null) {
          addMove(l, t, x, y + forwardY * 2);
        }
      }
      
      const forwardL = piece.color === 'w' ? -1 : 1;
      if (getPieceAt(l + forwardL, t, x, y) === null) {
        addMove(l + forwardL, t, x, y);
      }

      // Captures: spacelike (X,Y) and timelike (T,L) diagonals
      // Note: For timelike capture, 1 unit in T = 2 boards
      const captureDirs = [
        [0, 0, 1, forwardY], [0, 0, -1, forwardY], // Standard
        [forwardL, -2, 0, 0], [forwardL, 2, 0, 0]  // Timelike (1 unit L, 1 unit T = 2 boards)
      ];
      for (const [dl, dt, dx, dy] of captureDirs) {
        const target = getPieceAt(l + dl, t + dt, x + dx, y + dy);
        if (target && target.color !== piece.color) {
          addMove(l + dl, t + dt, x + dx, y + dy);
        }
      }
    }

    return moves;
  }

  updateTimelineActivity() {
    const tls = this.timelines();
    // Sort timelines by ID to ensure consistent ranking
    const sortedTls = [...tls].sort((a, b) => a.id - b.id);
    
    const whiteTls = sortedTls.filter(tl => (tl.startT + tl.boards.length - 1) % 2 === 0);
    const blackTls = sortedTls.filter(tl => (tl.startT + tl.boards.length - 1) % 2 !== 0);

    const whiteCount = whiteTls.length;
    const blackCount = blackTls.length;

    const newTls = tls.map(tl => {
      const lastT = tl.startT + tl.boards.length - 1;
      const isWhite = lastT % 2 === 0;
      let active = true;
      
      // A player can only have at most (opponent_timelines + 1) active timelines where it's their turn
      if (isWhite && whiteCount > blackCount + 1) {
        const rank = whiteTls.findIndex(t => t.id === tl.id);
        if (rank >= blackCount + 1) active = false;
      } else if (!isWhite && blackCount > whiteCount + 1) {
        const rank = blackTls.findIndex(t => t.id === tl.id);
        if (rank >= whiteCount + 1) active = false;
      }
      
      return { ...tl, active };
    });

    this.timelines.set(newTls);
  }

  makeMove(from: Position, to: Position) {
    const timelines = [...this.timelines()];
    const fromTlIndex = timelines.findIndex(tl => tl.id === from.l);
    const fromTl = timelines[fromTlIndex];
    const fromBoard = fromTl.boards[from.t - fromTl.startT];
    const piece = fromBoard[from.y][from.x]!;

    const targetBoard = this.getBoard(to.l, to.t);
    if (!targetBoard) return;

    const newBoard = this.cloneBoard(targetBoard);
    newBoard[to.y][to.x] = piece;
    
    const moveDesc = `${piece.color.toUpperCase()}${piece.type} (L${from.l} T${from.t}) -> (L${to.l} T${to.t})`;
    this.history.update(h => [moveDesc, ...h].slice(0, 10));

    if (from.l === to.l && from.t === to.t) {
      newBoard[from.y][from.x] = null;
      const updatedTl = { ...fromTl, boards: [...fromTl.boards, newBoard] };
      timelines[fromTlIndex] = updatedTl;
    } else {
      // Temporal move creates a branch
      const newTlId = Math.max(...timelines.map(t => t.id)) + 1;
      
      const presentBoard = this.cloneBoard(fromBoard);
      presentBoard[from.y][from.x] = null;
      const updatedFromTl = { ...fromTl, boards: [...fromTl.boards, presentBoard] };
      timelines[fromTlIndex] = updatedFromTl;
      
      const newTl: Timeline = {
        id: newTlId,
        boards: [newBoard],
        startT: to.t + 1,
        active: true,
        parentTlId: from.l,
        branchT: to.t
      };
      timelines.push(newTl);
    }

    this.timelines.set(timelines);
    this.updateTimelineActivity();
    this.selectedPos.set(null);
    this.legalMoves.set([]);

    // Turn automatically ends if no more active boards at the present
    if (this.activeBoards().length === 0) {
      this.endTurn();
    }
  }

  endTurn() {
    this.turn.set(this.turn() === 'w' ? 'b' : 'w');
  }
}
