(function () {
  'use strict';

  class Hanoi {
    static minDisks = 2;
    static maxDisks = 14;
    #progress = 0;

    constructor(num, progress = 0) {
      if (!Number.isFinite(progress) || progress < 0 || progress > 1) {
        throw new RangeError('進捗が範囲外です。');
      }
      this.#progress = progress;
      this.setDiskCount(num);
    }

    setDiskCount(num) {
      if (!Number.isInteger(num) || num < Hanoi.minDisks || num > Hanoi.maxDisks) {
        throw new RangeError('円盤の枚数が範囲外です。');
      }
      this.num = num;
      this.step = 0;
      this.moves = [];
      this.towers = [Array.from({ length: num }, (_, i) => num - i), [], []];

      const addMoves = (disk, from, to, via) => {
        if (disk === 0) return;
        addMoves(disk - 1, from, via, to);
        this.moves.push({ disk, from, to });
        addMoves(disk - 1, via, to, from);
      };
      addMoves(num, 0, 2, 1);

      // n枚の各盤面を、進捗を2^n等分した区間に対応させる。
      // 1枚減らすと2k手目と2k+1手目がともにk手目になる。完了時は最後の盤面を使う。
      const step = Math.floor(this.#progress * (this.total + 1));
      this.#moveTo(Math.min(step, this.total));
    }

    get progress() {
      return this.#progress;
    }

    get total() {
      return this.moves.length;
    }

    seek(target) {
      if (!Number.isInteger(target) || target < 0 || target > this.total) {
        throw new RangeError('手数が範囲外です。');
      }
      // 枚数を変えるだけでは進捗を丸め直さず、元の枚数に戻したときに同じ手数を復元する。
      this.#progress = target / this.total;
      this.#moveTo(target);
    }

    #moveTo(target) {
      while (this.step < target) {
        const { from, to } = this.moves[this.step];
        this.towers[to].push(this.towers[from].pop());
        this.step++;
      }
      while (this.step > target) {
        this.step--;
        const { from, to } = this.moves[this.step];
        this.towers[from].push(this.towers[to].pop());
      }
    }
  }

  if (typeof window !== 'undefined') {
    window.app = window.app || {};
    window.app.Hanoi = Hanoi;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Hanoi;
  }
})();
