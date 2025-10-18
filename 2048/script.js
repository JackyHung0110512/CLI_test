/* 2048 - Vanilla JS Implementation */
(function() {
  'use strict';

  // Constants
  const SIZE = 4;
  const PROB_4 = 0.10; // 10% chance to spawn a 4
  const MOVE_DURATION = 120; // ms - keep in sync with CSS

  // Directions
  const DIRS = {
    left:  { x: -1, y: 0 },
    right: { x:  1, y: 0 },
    up:    { x:  0, y: -1 },
    down:  { x:  0, y: 1 },
  };

  const KEY_DIR = {
    ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
    a: 'left', A: 'left', d: 'right', D: 'right', w: 'up', W: 'up', s: 'down', S: 'down',
  };

  class Tile {
    constructor(id, x, y, value) {
      this.id = id;
      this.x = x; this.y = y; // column (x), row (y)
      this.value = value;
      // Transient flags used during a move
      this.prevX = x; this.prevY = y;
      this.mergedThisMove = false; // If ACTED AS TARGET in this move
      this.wasMergedFrom = false; // If THIS tile merged into another (will be removed)
      this.justMerged = false; // mark target tile for merge animation
      this.moved = false; // moved position in this move
    }
  }

  class Game2048 {
    constructor(size = SIZE) {
      this.size = size;
      this.reset();
    }

    reset() {
      this.grid = Array.from({ length: this.size }, () => Array(this.size).fill(null));
      this.tiles = []; // list of tile objects
      this.nextId = 1;
      this.score = 0;
      this.won = false;
      this.over = false;
    }

    getTile(x, y) { return this.grid[y][x]; }
    setTile(x, y, tile) { this.grid[y][x] = tile; if (tile) { tile.x = x; tile.y = y; } }

    randomEmptyCell() {
      const empties = [];
      for (let y = 0; y < this.size; y++) {
        for (let x = 0; x < this.size; x++) {
          if (!this.grid[y][x]) empties.push({ x, y });
        }
      }
      if (!empties.length) return null;
      return empties[Math.floor(Math.random() * empties.length)];
    }

    addRandomTile() {
      const cell = this.randomEmptyCell();
      if (!cell) return null;
      const value = Math.random() < PROB_4 ? 4 : 2;
      const tile = new Tile(this.nextId++, cell.x, cell.y, value);
      this.tiles.push(tile);
      this.setTile(cell.x, cell.y, tile);
      return tile;
    }

    setupStartTiles() {
      this.addRandomTile();
      this.addRandomTile();
    }

    withinBounds(x, y) {
      return x >= 0 && x < this.size && y >= 0 && y < this.size;
    }

    buildTraversals(vector) {
      const positions = { x: [], y: [] };
      for (let i = 0; i < this.size; i++) {
        positions.x.push(i);
        positions.y.push(i);
      }
      // Always traverse from the farthest cell in the chosen direction
      if (vector.x === 1) positions.x.reverse();
      if (vector.y === 1) positions.y.reverse();
      return positions;
    }

    prepareTiles() {
      this.tiles.forEach(t => {
        t.prevX = t.x; t.prevY = t.y;
        t.mergedThisMove = false;
        t.wasMergedFrom = false;
        t.justMerged = false;
        t.moved = false;
      });
    }

    findFarthestPosition(x, y, vector) {
      let previous;
      do {
        previous = { x, y };
        x += vector.x;
        y += vector.y;
      } while (this.withinBounds(x, y) && !this.getTile(x, y));
      return { farthest: previous, next: { x, y } };
    }

    movesAvailable() {
      // Any empty cells
      for (let y = 0; y < this.size; y++) {
        for (let x = 0; x < this.size; x++) {
          if (!this.grid[y][x]) return true;
        }
      }
      // Or merges available
      for (let y = 0; y < this.size; y++) {
        for (let x = 0; x < this.size; x++) {
          const tile = this.grid[y][x];
          if (!tile) continue;
          for (const v of Object.values(DIRS)) {
            const nx = x + v.x, ny = y + v.y;
            if (!this.withinBounds(nx, ny)) continue;
            const other = this.getTile(nx, ny);
            if (other && other.value === tile.value) return true;
          }
        }
      }
      return false;
    }

    anyReached2048() {
      return this.tiles.some(t => t.value >= 2048);
    }

    move(direction) {
      if (this.over) return { moved: false };
      const vector = DIRS[direction];
      if (!vector) return { moved: false };

      this.prepareTiles();

      const traversals = this.buildTraversals(vector);
      let moved = false;
      let scoreGained = 0;

      // Traverse in the right order and move tiles
      traversals.x.forEach(x => {
        traversals.y.forEach(y => {
          const tile = this.getTile(x, y);
          if (!tile) return;

          const positions = this.findFarthestPosition(tile.x, tile.y, vector);
          const next = positions.next;

          if (this.withinBounds(next.x, next.y)) {
            const nextTile = this.getTile(next.x, next.y);
            if (nextTile && nextTile.value === tile.value && !nextTile.mergedThisMove) {
              // Merge into nextTile
              // Move current tile to 'next' position
              if (tile.x !== next.x || tile.y !== next.y) {
                tile.moved = true;
              }
              tile.x = next.x; tile.y = next.y;
              tile.wasMergedFrom = true; // will be removed later

              // Perform merge on nextTile
              nextTile.value *= 2;
              nextTile.mergedThisMove = true;
              nextTile.justMerged = true;

              // Update score
              scoreGained += nextTile.value;

              // Remove tile from grid
              this.setTile(x, y, null);
              // Keep only nextTile at merged position
              moved = true;
            } else {
              // Move to farthest empty position
              const { x: toX, y: toY } = positions.farthest;
              if (tile.x !== toX || tile.y !== toY) {
                this.setTile(x, y, null);
                this.setTile(toX, toY, tile);
                tile.moved = true;
                moved = true;
              }
            }
          } else {
            // Can't merge, move to farthest
            const { x: toX, y: toY } = positions.farthest;
            if (tile.x !== toX || tile.y !== toY) {
              this.setTile(x, y, null);
              this.setTile(toX, toY, tile);
              tile.moved = true;
              moved = true;
            }
          }
        });
      });

      if (moved) {
        this.score += scoreGained;
        if (!this.won && this.anyReached2048()) {
          this.won = true;
        }
      }

      return { moved, scoreGained };
    }

    cleanupMergedTiles() {
      // Remove tiles that merged into others
      const remaining = [];
      for (const t of this.tiles) {
        if (!t.wasMergedFrom) remaining.push(t);
        else {
          // Ensure grid does not still reference it
          if (this.getTile(t.x, t.y) === t) this.setTile(t.x, t.y, null);
        }
      }
      this.tiles = remaining;
    }
  }

  // DOM Renderer
  class Renderer {
    constructor(root) {
      this.root = root;
      this.gridEl = document.getElementById('grid');
      this.tilesEl = document.getElementById('tiles');
      this.scoreEl = document.getElementById('score-value');
      this.bestEl = document.getElementById('best-value');
      this.overlay = document.getElementById('overlay');
      this.overlayMessage = document.getElementById('overlay-message');
      this.ariaStatus = document.getElementById('aria-status');

      // cache gap value
      this.gap = parseFloat(getComputedStyle(this.gridEl).paddingLeft) || 12;
    }

    cellSize() {
      // Use first background cell as reference
      const cell = this.gridEl.querySelector('.grid-cell');
      return cell ? cell.getBoundingClientRect().width : 0;
    }

    gapSize() {
      // gap between background cells
      const row = this.gridEl.querySelector('.grid-row');
      const styles = row ? getComputedStyle(row) : null;
      const gap = styles ? parseFloat(styles.gap) : 12;
      return gap;
    }

    computeOffset(x, y) {
      const size = this.cellSize();
      const gap = this.gapSize();
      const left = x * (size + gap);
      const top = y * (size + gap);
      return { left, top };
    }

    createTileEl(tile) {
      const el = document.createElement('div');
      el.className = `tile tile--v${tile.value} tile--new`;
      el.setAttribute('data-id', tile.id);
      el.setAttribute('aria-label', String(tile.value));
      const inner = document.createElement('div');
      inner.className = 'tile-inner';
      inner.textContent = String(tile.value);
      el.appendChild(inner);

      const { left, top } = this.computeOffset(tile.x, tile.y);
      el.style.transform = `translate(${left}px, ${top}px)`;
      this.tilesEl.appendChild(el);
      // remove spawn class after animation so future merges can play
      setTimeout(() => el.classList.remove('tile--new'), 150);
      return el;
    }

    getTileEl(tile) {
      return this.tilesEl.querySelector(`.tile[data-id="${tile.id}"]`);
    }

    updateTileAppearance(tile) {
      const el = this.getTileEl(tile);
      if (!el) return;
      const inner = el.querySelector('.tile-inner');
      // Update classes to reflect value
      el.className = el.className.replace(/tile--v\d+/g, '').trim();
      el.classList.add(`tile--v${tile.value}`);
      inner.textContent = String(tile.value);
      el.setAttribute('aria-label', String(tile.value));
    }

    moveTileTo(tile) {
      const el = this.getTileEl(tile);
      if (!el) return;
      const { left, top } = this.computeOffset(tile.x, tile.y);
      el.style.transform = `translate(${left}px, ${top}px)`;
    }

    markTileMerged(tile) {
      const el = this.getTileEl(tile);
      if (!el) return;
      el.classList.add('tile--merge');
      // remove merge class after animation to allow repeat merges
      setTimeout(() => el.classList.remove('tile--merge'), 160);
    }

    removeTileEl(tile) {
      const el = this.getTileEl(tile);
      if (!el) return;
      el.remove();
    }

    updateScore(score, best) {
      this.scoreEl.textContent = String(score);
      this.bestEl.textContent = String(best);
      this.ariaStatus.textContent = `Score ${score}. Best ${best}.`;
    }

    showOverlay(message, { showContinue } = { showContinue: false }) {
      this.overlayMessage.textContent = message;
      this.overlay.classList.add('show');
      this.overlay.setAttribute('aria-hidden', 'false');
      document.getElementById('continue-btn').style.display = showContinue ? 'inline-block' : 'none';
    }

    hideOverlay() {
      this.overlay.classList.remove('show');
      this.overlay.setAttribute('aria-hidden', 'true');
    }

    repositionAll(tiles) {
      tiles.forEach(t => this.moveTileTo(t));
    }
  }

  class Storage {
    static BEST_KEY = '2048-bestScore';
    static getBest() {
      const v = localStorage.getItem(Storage.BEST_KEY);
      return v ? parseInt(v, 10) : 0;
    }
    static setBest(v) {
      localStorage.setItem(Storage.BEST_KEY, String(v));
    }
  }

  class Controller {
    constructor(game, renderer) {
      this.game = game;
      this.renderer = renderer;
      this.inputLocked = false;
      this.best = Storage.getBest();

      this.bindEvents();
      this.init();
    }

    init() {
      this.game.reset();
      this.clearTilesLayer();
      this.game.setupStartTiles();
      for (const t of this.game.tiles) this.renderer.createTileEl(t);
      this.renderer.updateScore(this.game.score, this.best);
      // Prefer focusing the game for keyboard controls
      const gameEl = document.getElementById('game');
      gameEl.focus();
      // Adjust positions on resize
      window.addEventListener('resize', () => this.renderer.repositionAll(this.game.tiles));
    }

    clearTilesLayer() {
      this.renderer.tilesEl.innerHTML = '';
    }

    bindEvents() {
      // Keyboard
      const gameEl = document.getElementById('game');
      gameEl.addEventListener('keydown', (e) => this.onKey(e));
      // Prevent page scroll for arrow keys while focused on game
      gameEl.addEventListener('keydown', (e) => {
        if (KEY_DIR[e.key]) e.preventDefault();
        if (e.key === 'r' || e.key === 'R') e.preventDefault();
      });

      // Also listen on document to be forgiving
      document.addEventListener('keydown', (e) => {
        // Only handle if the game is focused or click inside game
        const active = document.activeElement;
        if (active && (active === gameEl || gameEl.contains(active))) {
          this.onKey(e);
          if (KEY_DIR[e.key]) e.preventDefault();
        }
      }, { passive: false });

      // Buttons
      document.getElementById('restart-btn').addEventListener('click', () => this.restart());
      document.getElementById('overlay-restart-btn').addEventListener('click', () => this.restart());
      document.getElementById('continue-btn').addEventListener('click', () => this.continueAfterWin());

      // Touch
      this.bindTouch(gameEl);
    }

    onKey(e) {
      if (this.inputLocked) return;
      if (e.key === 'r' || e.key === 'R') { this.restart(); return; }
      const dir = KEY_DIR[e.key];
      if (!dir) return;
      this.handleMove(dir);
    }

    bindTouch(el) {
      let startX = 0, startY = 0, tracking = false;
      const threshold = 24; // px

      el.addEventListener('touchstart', (e) => {
        if (this.inputLocked) return;
        const t = e.changedTouches[0];
        startX = t.clientX; startY = t.clientY; tracking = true;
      }, { passive: true });

      el.addEventListener('touchend', (e) => {
        if (!tracking || this.inputLocked) return;
        tracking = false;
        const t = e.changedTouches[0];
        const dx = t.clientX - startX;
        const dy = t.clientY - startY;
        const adx = Math.abs(dx), ady = Math.abs(dy);
        if (Math.max(adx, ady) < threshold) return;
        let dir;
        if (adx > ady) dir = dx > 0 ? 'right' : 'left';
        else dir = dy > 0 ? 'down' : 'up';
        this.handleMove(dir);
      }, { passive: true });

      // Prevent scrolling when swiping over the game
      el.addEventListener('touchmove', (e) => {
        if (this.inputLocked) return;
        e.preventDefault();
      }, { passive: false });
    }

    handleMove(dir) {
      if (this.game.over) return;
      const { moved } = this.game.move(dir);
      if (!moved) return; // ignore invalid moves

      this.lockInput();

      // Animate movement
      const movingTiles = this.game.tiles.filter(t => t.moved || t.wasMergedFrom || t.justMerged);
      movingTiles.forEach(t => this.renderer.moveTileTo(t));

      // After move animation completes
      setTimeout(() => {
        // Update score and best
        if (this.game.score > this.best) {
          this.best = this.game.score;
          Storage.setBest(this.best);
        }
        this.renderer.updateScore(this.game.score, this.best);

        // Handle merges: update appearance for tiles that received merges
        this.game.tiles.forEach(t => {
          if (t.justMerged) {
            this.renderer.updateTileAppearance(t);
            this.renderer.markTileMerged(t);
          }
        });

        // Remove tiles that have merged into others
        const toRemove = this.game.tiles.filter(t => t.wasMergedFrom);
        toRemove.forEach(t => this.renderer.removeTileEl(t));
        this.game.cleanupMergedTiles();

        // Spawn a new tile
        const newTile = this.game.addRandomTile();
        if (newTile) this.renderer.createTileEl(newTile);

        // Check win/lose states
        if (this.game.won) {
          this.renderer.showOverlay('You win!', { showContinue: true });
        } else if (!this.game.movesAvailable()) {
          this.game.over = true;
          this.renderer.showOverlay('Game over!', { showContinue: false });
        }

        this.unlockInput();
      }, MOVE_DURATION + 10);
    }

    lockInput() { this.inputLocked = true; }
    unlockInput() { this.inputLocked = false; }

    restart() {
      this.renderer.hideOverlay();
      this.inputLocked = false;
      this.game.reset();
      this.clearTilesLayer();
      this.game.setupStartTiles();
      for (const t of this.game.tiles) this.renderer.createTileEl(t);
      this.renderer.updateScore(this.game.score, this.best);
      document.getElementById('game').focus();
    }

    continueAfterWin() {
      this.game.won = false; // allow continued play
      this.renderer.hideOverlay();
      document.getElementById('game').focus();
    }
  }

  // Bootstrap
  window.addEventListener('DOMContentLoaded', () => {
    const renderer = new Renderer(document.getElementById('game'));
    const game = new Game2048();
    new Controller(game, renderer);
  });
})();
