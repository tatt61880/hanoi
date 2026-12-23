(function () {
  'use strict';

  const logo = document.getElementById('tower-icon');
  const stage = document.getElementById('author-hanoi');
  const svg = stage.querySelector('svg');
  if (!stage.showModal) return;
  for (const button of [logo, document.querySelector('.profile-icon')]) {
    button.disabled = false;
    button.addEventListener('click', play);
  }

  // 台の中央を原点とし、右がX、上がY、手前がZ。台も3体も同じカメラで透視投影する。
  const eyeHeight = 312;
  const distance = 1530;
  const centers = [-354, 0, 354];
  const colors = ['', '#04bd04', '#03bcbc', '#487ebb'];
  const sides = ['', '#00ac0a', '#02acad', '#4074ad'];
  const inks = ['', '#004800', '#26358b', '#030371'];
  const transition = 0.31;
  // 原画の青い頭の幅と足元に合わせたSVG上の画像サイズ、塔の中心までの距離、上端の位置。
  const portrait = { size: 392, offsetX: 210, y: 184, fade: 0.14 };
  const settle = 0.105;

  function project(x, y, z, cameraX = 0, depth = distance) {
    const k = depth / (depth - z);
    return (560 + cameraX + (x - cameraX) * k).toFixed(2) + ',' + (536 - eyeHeight + (eyeHeight - y) * k).toFixed(2);
  }

  // AtCoderの実力差400での勝率比にちなみ、1段上がるごとに体積を1/6にする。
  const ratio = Math.cbrt(1 / 6);
  function unit(disk) {
    return 100 * ratio ** (3 - disk);
  }

  function ease(t) {
    const u = Math.max(0, Math.min(1, t));
    return u * u * (3 - 2 * u);
  }

  function mix(a, b, u) {
    return a + (b - a) * u;
  }

  // 本編の盤面とは独立して各手の足元を求める。各段の高さは2単位。
  const gravity = 8000;
  function choreography() {
    const puzzle = new window.app.Hanoi(3);
    function positions() {
      const result = {};
      puzzle.towers.forEach((stack, i) => {
        let y = 0;
        for (const disk of stack) {
          result[disk] = { x: centers[i], y };
          y += 2 * unit(disk);
        }
      });
      return result;
    }

    let start = 0.12;
    let after = positions();
    return puzzle.moves.map(({ disk }, i) => {
      const before = after;
      puzzle.seek(i + 1);
      after = positions();
      const takeoff = start + (disk === 3 ? 0.16 : 0.09);
      const apex = Math.max(before[disk].y, after[disk].y) + (disk === 3 ? 284 : 100);
      const peak = takeoff + Math.sqrt((2 * (apex - before[disk].y)) / gravity);
      const landing = peak + Math.sqrt((2 * (apex - after[disk].y)) / gravity);
      const move = { disk, before, to: after[disk], start, takeoff, apex, peak, landing };
      start = landing + settle;
      return move;
    });
  }
  const moves = choreography();
  const end = moves[moves.length - 1].landing;
  const finish = end + 0.68;
  const authorDuration = transition * 2 + finish;

  function add(parent, tag, attr = {}) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attr)) node.setAttribute(key, value);
    parent.append(node);
    return node;
  }

  function polygon(...vertices) {
    return 'M' + vertices.join(' ') + 'Z';
  }

  function board(group) {
    function label(x, y, value, size) {
      const node = add(group, 'text', {
        x,
        y,
        'font-size': size,
        'font-family': 'system-ui, sans-serif',
        'font-weight': 700,
        'text-anchor': 'middle',
        fill: '#425479',
      });
      node.textContent = value;
      return node;
    }
    for (const [i, x] of centers.entries()) {
      const left = x - 155;
      const right = x + 155;
      const a = project(left, 0, 119);
      const b = project(right, 0, 119);
      // 中央のカメラから見える側面は、台Aの右側と台Cの左側。
      if (x !== 0) {
        const edge = x < 0 ? right : left;
        const side = polygon(project(edge, 0, 119), project(edge, 0, -119), project(edge, -16, -119), project(edge, -16, 119));
        add(group, 'path', { d: side, fill: '#876708' });
      }
      add(group, 'path', { d: polygon(a, b, project(right, -16, 119), project(left, -16, 119)), fill: '#a98500' });
      add(group, 'path', { d: polygon(a, b, project(right, 0, -119), project(left, 0, -119)), fill: '#e9c343' });
      label(560 + x, 625, 'ABC'[i], 42);
    }
    return moves.map(({ disk }, i) => {
      const x = 560 + 76 * (i - 3);
      const dot = add(group, 'circle', { cx: x, cy: 690, r: 30 });
      const number = label(x, 702, i + 1, 35);
      return (count, land) => {
        dot.setAttribute('r', 30 + (i === count - 1 ? 5 * land : 0));
        dot.setAttribute('fill', i < count ? colors[disk] : '#e8eff8');
        number.setAttribute('fill', i < count ? (disk === 3 ? '#fff' : '#072444') : '#5f7393');
      };
    });
  }

  // 原画の3体は、横棒3×1×1と柱1×1×1からなる同じ立体。面は一度作り、頂点だけを更新する。
  function character(group, disk) {
    const s = unit(disk);
    const ink = inks[disk];
    const body = add(group, 'g', { stroke: ink, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    function path(fill, weight = 1) {
      const el = add(body, 'path', { fill, 'stroke-width': s * 0.032 * weight });
      return (d) => el.setAttribute('d', d);
    }
    // ジャンプを見上げるときは、奥の腕も頭の下面より手前に来る。
    const bottom = path(sides[disk]);
    const farArm = path('#8a8940', 0.4);
    const stem = path(sides[disk]);
    const nearArm = path('#ffff8a', 0.4);
    const head = path(sides[disk]);
    const top = path(colors[disk]);
    const face = path(colors[disk]);
    const plates = path('#bbbb5d', 0.4);
    const eyes = path(ink, 0);
    const mouth = path('none', 1.45);
    return (at, closeUp, gaze, up, lift = 0, roll = 0, squash = 0) => {
      // AからCにかけて少しずつこちらへ向き直り、Cではカメラから見て約45度にする。
      const turn = ease((at.x - centers[0]) / (centers[2] - centers[0]));
      // 原画との切り替え中は、積み重なった3体の正面から45度の向きで映す。
      const cameraX = at.x * closeUp;
      const depth = mix(distance, 1060, closeUp);
      const yaw = mix(0.817 - (Math.PI / 12) * turn, Math.PI / 4, closeUp) + 0.12 * gaze * lift;
      const c = Math.cos(yaw);
      const sn = Math.sin(yaw);
      const cr = Math.cos(roll);
      const sr = Math.sin(roll);
      const height = s * (1 - 0.085 * squash);
      function p(x, y, z = 0.5) {
        const r = s * (x * c + z * sn);
        return project(at.x + r * cr + y * height * sr, at.y + y * height * cr - r * sr, s * (z * c - x * sn), cameraX, depth);
      }
      // カメラの高さをモデル座標に戻す。見下ろすときだけ上面、見上げるときだけ底面を出す。
      const level = ((eyeHeight - at.y) * cr + (cameraX - at.x) * sr) / height;
      const horizontal = (a, b, y) => polygon(p(a, y, -0.5), p(b, y, -0.5), p(b, y), p(a, y));
      const side = (x, y) => polygon(p(x, y, -0.5), p(x, y), p(x, y + 1), p(x, y + 1, -0.5));
      const wings = level < 1 ? horizontal(-1.5, -0.5, 1) + horizontal(0.5, 1.5, 1) : '';
      const underside = wings + (level < 0 ? horizontal(-0.5, 0.5, 0) : '');
      // 原画の腕の傾きから、跳ぶ前の構えに移る。
      const shoulder = mix(0.68, 0.5, closeUp);
      const rest = mix(0.97, 0.92, closeUp);
      const hand = rest + 0.44 * lift;
      const reach = 1 - Math.sqrt(1 + (rest - shoulder) ** 2 - (hand - shoulder) ** 2);
      farArm(polygon(p(shoulder, 1), p(shoulder, 1, 0.18), p(hand, reach, 0.18), p(hand, reach)));
      bottom(underside);
      stem(side(-0.5, 0));
      nearArm(polygon(p(-shoulder, 1), p(-shoulder, 1, 0.18), p(-hand, reach, 0.18), p(-hand, reach)));
      head(side(-1.5, 1));
      top(level > 2 ? horizontal(-1.5, 1.5, 2) : '');
      face(polygon(p(-1.5, 2), p(1.5, 2), p(1.5, 1), p(0.5, 1), p(0.5, 0), p(-0.5, 0), p(-0.5, 1), p(-1.5, 1)));
      // 原画に合わせ、左右の足は胴体の前面（Z=0.5）から離れた板を1枚ずつ描く。
      const foot = (x) => polygon(p(x, 0, 0.72), p(x + 0.4, 0, 0.72), p(x + 0.4, 0.5, 0.72), p(x, 0.5, 0.72));
      plates(foot(-0.5) + foot(0.1) + polygon(p(-1.5, 1.4), p(-1.5, 1.4, 0.18), p(-1.5, 1.79, 0.18), p(-1.5, 1.79)));
      const y = 1.56 + 0.075 * up;
      const bar = (x) => polygon(p(x - 0.095, y - 0.19), p(x + 0.095, y - 0.19), p(x + 0.095, y + 0.19), p(x - 0.095, y + 0.19));
      eyes(bar(-0.79 + 0.075 * gaze) + bar(0.79 + 0.075 * gaze));
      mouth('M' + p(-0.24, 1.24) + 'Q' + p(0, 1.01) + ' ' + p(0.24, 1.24));
    };
  }

  function makeScene(group) {
    const floor = add(group, 'g');
    const steps = board(floor);
    const shadows = centers.map((x) => add(floor, 'ellipse', { cx: 560 + x, cy: 538, fill: '#603f08', opacity: 0.22 }));
    const actors = [3, 2, 1].map((id) => [id, character(group, id)]);
    const stars = add(group, 'g', { fill: '#ffb11b' });
    for (const [x, y] of [
      [764, 198],
      [1016, 118],
      [1065, 285],
      [825, 87],
    ]) {
      add(stars, 'path', { d: 'M0 -28Q3 -3 28 0Q3 3 0 28Q-3 3 -28 0Q-3 -3 0 -28Z', transform: 'translate(' + x + ' ' + y + ')' });
    }
    return (t, closeUp) => {
      floor.setAttribute('opacity', ease(Math.min(t, finish - t) / moves[0].start));
      const count = moves.filter((m) => t >= m.landing).length;
      const { disk, before, to, start, takeoff, apex, peak, landing } =
        moves.find((m) => t < m.landing + settle) || moves[moves.length - 1];
      const from = before[disk];
      const u = Math.min(1, Math.max(0, (t - takeoff) / (landing - takeoff)));
      const lift = Math.sin(Math.PI * u);
      const dir = Math.sign(to.x - from.x);
      const x = mix(from.x, to.x, u);
      const y = apex - 0.5 * gravity * (mix(takeoff, landing, u) - peak) ** 2;
      const load = Math.sin(Math.PI * ease((t - start) / (takeoff - start)));
      const land = Math.sin(Math.PI * ease((t - landing) / settle));
      for (const update of steps) update(count, land);
      // 各台に一番近い足元に合わせて影を縮める。
      const pos = { ...before, [disk]: { x, y } };
      shadows.forEach((shadow, i) => {
        const radius = Math.max(
          ...actors.map(([id]) => unit(id) * ease(1 - pos[id].y / 144) * ease(1 - Math.abs(pos[id].x - centers[i]) / 150)),
        );
        shadow.setAttribute('rx', radius * 1.1);
        shadow.setAttribute('ry', radius * 0.16);
      });
      for (const [id, render] of actors) {
        const at = pos[id];
        if (id === disk) render(at, closeUp, dir * lift, 0, lift, dir * 0.12 * Math.sin(2 * Math.PI * u), load + land);
        else render(at, closeUp, Math.max(-1, Math.min(1, (x - at.x) / 140)) * lift, ease((y - at.y) / 180) * lift);
      }
      const cheer = ease((t - end - 0.05) / 0.58);
      stars.setAttribute('opacity', Math.sin(Math.PI * cheer));
      stars.setAttribute('transform', `translate(0 ${20 - 40 * cheer})`);
    };
  }

  // 元のアイコンの10枚のうち、上の3枚だけを動かす。本編の手順のBとCを交換して隣をゴールにする。
  function logoScene(group) {
    const palette = ['#e60012', '#f39800', '#fff100', '#8fc31f', '#009944', '#009e96', '#00a0e9', '#0068b7', '#1d2088', '#920783'];
    const unit = 27;
    const row = (level) => 530 - unit * (level + 1);
    const peg = [206, 914, 560];
    const base = add(group, 'g');
    const extras = add(group, 'g');
    const gold = '#a98700';
    for (const [i, x] of peg.entries()) {
      const parent = i ? extras : base;
      add(parent, 'rect', { x: x - unit * 6, y: 530, width: unit * 12, height: unit, fill: gold });
      add(parent, 'rect', { x: x - unit / 2, y: row(10), width: unit, height: unit * 11, fill: gold });
      const label = add(extras, 'text', {
        x,
        y: 622,
        fill: '#425479',
        'text-anchor': 'middle',
        'font-family': 'system-ui, sans-serif',
        'font-weight': 700,
        'font-size': 42,
      });
      label.textContent = 'ACB'[i];
    }
    const disks = palette.map((fill, i) => {
      const width = (i + 2) * unit;
      return add(group, 'rect', { x: -width / 2, width, height: unit, fill });
    });
    const puzzle = new window.app.Hanoi(3);
    const dots = puzzle.moves.map(({ disk }, i) => {
      const x = 560 + 76 * (i - 3);
      const dot = add(extras, 'circle', { cx: x, cy: 688, r: 28 });
      const label = add(extras, 'text', {
        x,
        y: 699,
        'text-anchor': 'middle',
        'font-family': 'system-ui, sans-serif',
        'font-weight': 700,
        'font-size': 34,
      });
      label.textContent = i + 1;
      return (count) => {
        dot.setAttribute('fill', i < count ? palette[disk - 1] : '#e8eff8');
        label.setAttribute('fill', i < count && disk === 1 ? '#fff' : '#273958');
      };
    });
    const offset = [7, 0, 0];
    return (t) => {
      const progress = Math.max(0, (t - 0.54) / 0.69);
      const step = Math.min(puzzle.total, Math.floor(progress));
      const u = progress - step;
      puzzle.seek(step);
      const move = puzzle.moves[step];
      // 完成後は上の3枚をまとめて戻し、原画と同じ形で縮小する。
      const back = ease((t - 5.95) / 0.59);
      extras.setAttribute('opacity', ease(t / 0.32) * (1 - ease((t - 6.29) / 0.27)));
      dots.forEach((update) => update(step + (u >= 0.94 ? 1 : 0)));
      const positions = [];
      puzzle.towers.forEach((stack, i) => {
        stack.forEach((disk, j) => {
          const level = j + offset[i];
          let x = peg[i];
          let y = row(level);
          if (move?.disk === disk) {
            // 垂直に持ち上げて棒を完全に抜いてから、水平移動と降下を行う。
            const toY = row(offset[move.to] + puzzle.towers[move.to].length);
            const travel = ease((u - 0.29) / 0.36);
            x = mix(x, peg[move.to], travel);
            y = mix(mix(y, 151, ease(u / 0.29)), toY, ease((u - 0.65) / 0.29)) - 18 * Math.sin(Math.PI * travel);
          } else if (back > 0) {
            const travel = ease((back - 0.32) / 0.36);
            x = mix(x, peg[0], travel);
            y = mix(mix(y, row(12 + j), ease(back / 0.32)), row(10 - disk), ease((back - 0.68) / 0.32));
          }
          positions[disk - 1] = [x, y];
        });
      });
      disks.forEach((disk, i) => {
        const [x, y] = positions[i] || [peg[0], row(9 - i)];
        disk.setAttribute('transform', 'translate(' + x + ' ' + y + ')');
      });
    };
  }

  function play(event) {
    if (stage.open) return;
    const isLogo = event.currentTarget === logo;
    const icon = event.currentTarget.querySelector('img');
    const duration = isLogo ? 6.92 : authorDuration;
    const source = isLogo ? { size: 324, y: 233, offsetX: 162, fade: 0.14 } : portrait;
    stage.setAttribute('aria-label', isLogo ? '上の3枚を隣の棒に移すハノイの塔' : 'Tattのハノイの塔');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const reduced = motion.matches;
    const rect = icon.getBoundingClientRect();
    const initial = rect.width / source.size;
    const width = window.innerWidth;
    const height = window.innerHeight;
    const zoom = Math.min(0.7, (width - 8) / 1120, (height - 8) / 740);
    if (zoom <= 0) return;

    const controller = new AbortController();
    const { signal } = controller;
    motion.addEventListener('change', stop, { signal });
    stage.classList.toggle('from-pointer', event.detail > 0);
    stage.showModal();
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const group = add(svg, 'g');
    const scene = add(group, 'g');
    const draw = isLogo ? logoScene(scene) : makeScene(scene);
    const image = add(group, 'image', { href: icon.src, width: source.size, height: source.size, y: source.y });
    icon.style.visibility = 'hidden';
    stage.addEventListener('click', stop, { signal });
    stage.addEventListener('cancel', stop, { signal });
    stage.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Tab') stop();
      },
      { signal },
    );
    // キーボードでのフォーカス移動に伴う、再生前の遅延したscrollイベントは無視する。
    const startScrollX = window.scrollX;
    const startScrollY = window.scrollY;
    window.addEventListener(
      'scroll',
      () => {
        if (window.scrollX !== startScrollX || window.scrollY !== startScrollY) stop();
      },
      { signal },
    );
    for (const type of ['pagehide', 'resize', 'orientationchange']) window.addEventListener(type, stop, { signal });
    document.addEventListener('visibilitychange', stop, { signal });
    const start = performance.now();
    let frame;
    tick(start);

    function tick(now) {
      const elapsed = Math.max(0, (now - start) / 1000);
      if (elapsed >= duration) {
        stop();
        return;
      }
      // 原画と立体を同じ視点で重ね、その後にカメラを台の中央へ引く。
      const edge = reduced ? transition : Math.min(elapsed, duration - elapsed);
      const amount = ease(edge / transition);
      const reveal = ease(edge / source.fade);
      const closeUp = 1 - ease((edge - source.fade) / (transition - source.fade));
      // 左の塔からスタートし、右に完成した3体をまとめて作者欄に戻す。
      const imageX = 560 + (isLogo || elapsed < duration / 2 ? centers[0] : centers[2]) - source.offsetX;
      const scale = mix(initial, zoom, amount);
      const left = mix(rect.left - imageX * initial, (width - 1120 * zoom) / 2, amount);
      const top = mix(rect.top - source.y * initial, (height - 740 * zoom) / 2, amount);
      stage.style.backgroundColor = `rgb(255 255 255 / ${reveal})`;
      group.setAttribute('transform', `translate(${left} ${top}) scale(${scale})`);
      scene.setAttribute('opacity', ease((2 * edge) / source.fade));
      image.setAttribute('x', imageX);
      image.setAttribute('opacity', 1 - reveal);
      draw(reduced ? (isLogo ? 5.62 : end + 0.33) : elapsed - transition, closeUp);
      if (reduced) frame = setTimeout(stop, 1300);
      else frame = requestAnimationFrame(tick);
    }

    function stop() {
      if (reduced) clearTimeout(frame);
      else cancelAnimationFrame(frame);
      controller.abort();
      stage.close();
      svg.replaceChildren();
      icon.style.removeProperty('visibility');
    }
  }
})();
