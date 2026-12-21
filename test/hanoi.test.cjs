const assert = require('node:assert/strict');
const test = require('node:test');
const Hanoi = require('../src/class-hanoi.js');

function checkTowers(hanoi) {
  const disks = hanoi.towers.flat();
  assert.equal(disks.length, hanoi.num);
  assert.equal(new Set(disks).size, hanoi.num);
  for (const tower of hanoi.towers) {
    for (let i = 1; i < tower.length; i++) {
      assert.ok(
        tower[i - 1] > tower[i],
        '大きい円盤を小さい円盤の上に置かない'
      );
    }
  }
}

for (let num = 2; num <= 14; num++) {
  test(`${num}枚：全手順を合法に往復し、最短手数で完成する`, () => {
    const hanoi = new Hanoi(num);
    const stack = Array.from({ length: num }, (_, i) => num - i);
    assert.equal(hanoi.total, 2 ** num - 1);
    assert.deepEqual(hanoi.towers, [stack, [], []]);
    for (let step = 1; step <= hanoi.total; step++) {
      const before = hanoi.towers.map((tower) => [...tower]);
      hanoi.seek(step);
      checkTowers(hanoi);
      // 1手では一番上の円盤1枚だけが別の棒へ移る。
      const changed = before.map(
        (tower, i) => tower.length - hanoi.towers[i].length
      );
      assert.deepEqual([...changed].sort(), [-1, 0, 1]);
      const from = changed.indexOf(1);
      const to = changed.indexOf(-1);
      assert.equal(before[from].at(-1), hanoi.towers[to].at(-1));
      assert.deepEqual(before[from].slice(0, -1), hanoi.towers[from]);
      assert.deepEqual(before[to], hanoi.towers[to].slice(0, -1));
    }
    assert.deepEqual(hanoi.towers, [[], [], stack]);
    for (let step = hanoi.total - 1; step >= 0; step--) {
      hanoi.seek(step);
      checkTowers(hanoi);
    }
    assert.deepEqual(hanoi.towers, [stack, [], []]);
    assert.equal(hanoi.step, 0);
  });
}

test('任意の位置への移動と方向の切り替えでも状態が一致する', () => {
  const hanoi = new Hanoi(14);
  for (const target of [
    8191, 1, 16383, 12000, 12000, 17, 8192, 0, 16382, 4095,
  ]) {
    hanoi.seek(target);
    checkTowers(hanoi);
    const expected = [[], [], []];
    // 各円盤の移動回数と向きから、再帰手順とは独立に位置を求める。
    for (let disk = hanoi.num; disk >= 1; disk--) {
      const moves = Math.floor((target + 2 ** (disk - 1)) / 2 ** disk);
      let direction = 1;
      if ((hanoi.num + disk) % 2 === 0) direction = -1;
      const position = (((moves * direction) % 3) + 3) % 3;
      expected[position].push(disk);
    }
    assert.equal(hanoi.step, target);
    assert.deepEqual(hanoi.towers, expected);
  }
});

test('最小の円盤を外すと2手分が1手分になり、枚数を戻すと元の盤面を復元する', () => {
  for (let num = 3; num <= 8; num++) {
    const hanoi = new Hanoi(num);
    for (let step = 0; step <= hanoi.total; step++) {
      hanoi.seek(step);
      const before = hanoi.towers.map((tower) => [...tower]);
      hanoi.setDiskCount(num - 1);
      assert.equal(hanoi.step, Math.floor(step / 2));
      assert.deepEqual(
        hanoi.towers,
        before.map((tower) => tower.filter((disk) => disk > 1).map((disk) => disk - 1))
      );
      hanoi.setDiskCount(num);
      assert.equal(hanoi.step, step);
      assert.deepEqual(hanoi.towers, before);
    }
  }
});

test('枚数を何度変えても、手数を指定し直すまでは同じ進捗を使う', () => {
  const hanoi = new Hanoi(14);
  for (const step of [0, 1, 8191, 8192, 16382, 16383]) {
    hanoi.seek(step);
    for (const num of [13, 7, 2, 3, 9, 14]) {
      hanoi.setDiskCount(num);
      assert.equal(hanoi.step, Math.floor(step / 2 ** (14 - num)));
    }
  }
  hanoi.setDiskCount(3);
  hanoi.seek(3);
  hanoi.setDiskCount(4);
  assert.equal(hanoi.step, 6);
  hanoi.seek(7);
  hanoi.setDiskCount(3);
  assert.equal(hanoi.step, 3);
  hanoi.setDiskCount(4);
  assert.equal(hanoi.step, 7);
  hanoi.setDiskCount(3);
  hanoi.seek(4);
  hanoi.setDiskCount(4);
  assert.equal(hanoi.step, 9);
});

test('不正な枚数や手数は状態を壊さずに拒否する', () => {
  for (const num of [0, 1, 15, 2.5, NaN, Infinity, '3']) {
    assert.throws(() => new Hanoi(num), RangeError);
  }
  const hanoi = new Hanoi(3);
  hanoi.seek(4);
  const before = structuredClone(hanoi.towers);
  assert.throws(() => hanoi.setDiskCount(1), RangeError);
  assert.equal(hanoi.num, 3);
  assert.equal(hanoi.step, 4);
  assert.deepEqual(hanoi.towers, before);
  for (const target of [-1, 8, 0.5, NaN, Infinity, '2']) {
    assert.throws(() => hanoi.seek(target), RangeError);
    assert.equal(hanoi.step, 4);
    assert.deepEqual(hanoi.towers, before);
  }
});

test('枚数を減らした状態から復元しても、元の枚数に戻せば減らす前の手数になる', () => {
  for (const step of [0, 1, 12344, 12345, 16383]) {
    const hanoi = new Hanoi(14);
    hanoi.seek(step);
    hanoi.setDiskCount(13);
    const restored = new Hanoi(hanoi.num, hanoi.progress);
    assert.equal(restored.step, hanoi.step);
    assert.deepEqual(restored.towers, hanoi.towers);
    restored.setDiskCount(14);
    assert.equal(restored.step, step);
  }
});

test('不正な進捗では盤面を復元しない', () => {
  for (const progress of [-1, 1.1, NaN, Infinity, '0.5', null]) {
    assert.throws(() => new Hanoi(3, progress), RangeError);
  }
});
