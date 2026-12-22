(function () {
  'use strict';

  const app = window.app;
  Object.freeze(app);

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const speedMax = 64;
  const moveDuration = 640;
  const holdDelay = 350;
  const repeatInterval = 140;
  const svgWidth = 480;
  const ringHeight = 10;
  const floorHeight = 10;
  const barWidth = 10;
  const ringWidthStep = 5;
  const xPos = [90, 240, 390];
  const towerNames = ['A', 'B', 'C'];
  const colors = [
    '#E60012',
    '#F39800',
    '#FFF100',
    '#8FC31F',
    '#009944',
    '#009E96',
    '#00A0E9',
    '#0068B7',
    '#1D2088',
    '#920783',
    '#E4007F',
    '#E5004F',
  ];

  const elems = new app.Elems({
    pageTitle: 'page-title',
    author: 'author-hanoi',
    main: 'main',
    svg: 'svg-board',
    diskCount: 'disk-count',
    stepInfo: 'step-info',
    stepRange: 'step-range',
    moveInfo: 'move-info',
    speedInfo: 'speed-info',
    buttonReload: 'button-reload',
    buttonScaleDown: 'button-scale-down',
    buttonScaleUp: 'button-scale-up',
    buttonToggle: 'button-toggle',
    buttonSpeedDown: 'button-speeddown',
    buttonSpeedUp: 'button-speedup',
    buttonPrev: 'button-prev',
    buttonNext: 'button-next',
  });

  const saved = readPosition();
  const hanoi = saved ? new app.Hanoi(saved.num, saved.progress) : new app.Hanoi(12);
  let speed = 0;
  let pausedSpeed = saved?.pausedSpeed ?? 0;
  let frameId = null;
  let lastTime = null;
  let elapsed = 0;
  let hold = null;
  let pressedButton = null;
  let floorY;
  const elemRings = [];
  const shortcuts = new Map();

  window.addEventListener('DOMContentLoaded', init, { once: true });

  function init() {
    elems.init();
    setupHeader();
    elems.main.addEventListener('touchend', preventDisabledButtonZoom, {
      capture: true,
      passive: false,
    });
    bindButton(elems.buttonReload, ['r', 'R'], () => seek(0), false);
    bindButton(elems.buttonToggle, [' '], toggle, false);
    bindButton(elems.buttonScaleDown, ['ArrowDown', '-'], () => changeDisks(-1));
    bindButton(elems.buttonScaleUp, ['ArrowUp', '+'], () => changeDisks(1));
    bindButton(elems.buttonSpeedDown, ['ArrowLeft'], rewind);
    bindButton(elems.buttonSpeedUp, ['ArrowRight'], fastForward);
    bindButton(elems.buttonPrev, [','], () => stepBy(-1));
    bindButton(elems.buttonNext, ['.'], () => stepBy(1));
    document.addEventListener('pointerdown', releaseInput, true);
    // タッチのpointerdownをキャンセルすると、Safariでタップ時のclickが発生しない。
    elems.main.addEventListener('mousedown', (event) => {
      if (event.button === 0 && event.target.closest('button')) event.preventDefault();
    });
    window.addEventListener('blur', releaseInput);
    window.addEventListener('orientationchange', releaseInput);
    screen.orientation?.addEventListener('change', releaseInput);
    elems.stepRange.addEventListener('pointerdown', (event) => {
      if (event.button === 0 && event.isPrimary) pause();
    });
    elems.stepRange.addEventListener('input', () => seek(Number(elems.stepRange.value)));
    document.addEventListener('keydown', keydown);
    document.addEventListener('keyup', releaseKey);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) leavePage();
    });
    window.addEventListener('pagehide', leavePage);
    // 履歴移動時にブラウザがスライダーだけを復元する場合がある。
    window.addEventListener('pageshow', () => {
      window.requestAnimationFrame(() => {
        elems.stepRange.value = hanoi.step;
      });
    });
    drawBoard();
    render();
  }

  function setupHeader() {
    const header = elems.pageTitle.closest('header');
    // 文字の拡大でヘッダーが折り返しても、フォーカス先を隠さない。
    new ResizeObserver(() => {
      document.documentElement.style.setProperty('--header-height', `${header.offsetHeight}px`);
    }).observe(header);

    function updateTitleLink() {
      elems.pageTitle.toggleAttribute('href', window.scrollY > 0);
    }
    updateTitleLink();
    window.addEventListener('scroll', updateTitleLink);
    window.addEventListener('pageshow', updateTitleLink);
    elems.pageTitle.addEventListener('click', (event) => {
      if (!elems.pageTitle.hasAttribute('href') || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      window.scrollTo({ top: 0 });
    });
  }

  function readPosition() {
    try {
      if (performance.getEntriesByType('navigation')[0]?.type !== 'back_forward') return;
      const saved = history.state?.hanoi;
      if (!saved) return;
      const { num, progress, pausedSpeed } = saved;
      if (!Number.isInteger(num) || num < app.Hanoi.minDisks || num > app.Hanoi.maxDisks) return;
      if (!Number.isFinite(progress) || progress < 0 || progress > 1) return;
      if (
        pausedSpeed !== 0 &&
        (!Number.isInteger(pausedSpeed) || Math.abs(pausedSpeed) > speedMax || !Number.isInteger(Math.log2(Math.abs(pausedSpeed))))
      )
        return;
      return saved;
    } catch {
      // 閲覧履歴を利用できない環境では初期状態を使う。
    }
  }

  function leavePage() {
    releaseInput();
    pause();
    // 手数を丸めずに保存し、円盤の枚数を元に戻したときの位置も保つ。
    try {
      const position = { num: hanoi.num, progress: hanoi.progress, pausedSpeed };
      history.replaceState({ ...history.state, hanoi: position }, '');
    } catch {
      // 履歴への書き込みが制限されていても一時停止は行う。
    }
  }

  function releaseInput() {
    stopHold();
    releaseKey();
  }

  function releaseKey() {
    pressedButton?.classList.remove('pressed');
    pressedButton = null;
  }

  function stopHold() {
    if (hold === null) return;
    hold.button.classList.remove('pressed');
    clearTimeout(hold.timer);
    hold = null;
  }

  function bindButton(button, keys, action, repeatable = true) {
    for (const key of keys) shortcuts.set(key, { button, action, repeatable });
    let allowClick = false;

    button.addEventListener('click', (event) => {
      // 回転やキャンセルの後に届いたクリックでは操作しない。キー操作などは受け付ける。
      if (event.detail !== 0 && !allowClick) return;
      allowClick = false;
      action();
    });
    button.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || button.disabled) return;
      // スライダー操作後もボタンを押せば矢印キーを使えるようにする。
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      allowClick = false;
      button.setPointerCapture(event.pointerId);
      button.classList.add('pressed');
      hold = { button, pointerId: event.pointerId, repeated: false, timer: repeatable ? setTimeout(repeat, holdDelay) : null };
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, (event) => {
        if (hold?.button !== button || hold.pointerId !== event.pointerId) return;
        allowClick =
          event.type === 'pointerup' && !hold.repeated && button.contains(document.elementFromPoint(event.clientX, event.clientY));
        stopHold();
      });
    }

    function repeat() {
      if (!button.disabled) {
        hold.repeated = true;
        action();
      }
      if (button.disabled) {
        stopHold();
      } else {
        hold.timer = setTimeout(repeat, repeatInterval);
      }
    }
  }

  function preventDisabledButtonZoom(event) {
    if (
      event.touches.length === 0 &&
      event.changedTouches.length === 1 &&
      event.target instanceof Element &&
      event.target.closest('button:disabled')
    ) {
      // Keep taps on disabled buttons from becoming native zoom gestures.
      event.preventDefault();
    }
  }

  function changeDisks(delta) {
    const num = hanoi.num + delta;
    if (num < app.Hanoi.minDisks || num > app.Hanoi.maxDisks) return;
    hanoi.setDiskCount(num);
    if (atLimit(speed)) pause();
    drawBoard();
    render();
  }

  function cancelFrame() {
    if (frameId !== null) window.cancelAnimationFrame(frameId);
    frameId = null;
    lastTime = null;
    elapsed = 0;
  }

  function atLimit(direction) {
    return (direction < 0 && hanoi.step === 0) || (direction > 0 && hanoi.step === hanoi.total);
  }

  function resumeSpeed() {
    // 枚数を減らして先頭・末尾に達しても、枚数を戻せば元の方向と速度で再開できる。
    return atLimit(pausedSpeed) ? 0 : pausedSpeed;
  }

  function setSpeed(nextSpeed) {
    cancelFrame();
    if (nextSpeed !== 0) pausedSpeed = 0;
    speed = atLimit(nextSpeed) ? 0 : nextSpeed;
    updateControls();
    if (speed !== 0) frameId = window.requestAnimationFrame(animate);
  }

  function pause() {
    if (speed === 0) return;
    pausedSpeed = speed;
    setSpeed(0);
  }

  function toggle() {
    if (speed !== 0) {
      pause();
      return;
    }
    const resume = resumeSpeed();
    if (hanoi.step === hanoi.total && resume === 0) seek(0);
    setSpeed(resume || 1);
  }

  function rewind() {
    let nextSpeed = -1;
    if (speed < 0) nextSpeed = Math.max(-speedMax, speed * 2);
    setSpeed(nextSpeed);
  }

  function fastForward() {
    let nextSpeed = 1;
    if (speed > 0) nextSpeed = Math.min(speedMax, speed * 2);
    setSpeed(nextSpeed);
  }

  function seek(target) {
    cancelFrame();
    speed = pausedSpeed = 0;
    hanoi.seek(Math.max(0, Math.min(hanoi.total, target)));
    render();
  }

  function stepBy(delta) {
    seek(hanoi.step + delta);
  }

  function animate(time) {
    frameId = null;
    // 隠し芸を見ている間は、速度と手の途中までの経過時間を保つ。
    if (elems.author.open) {
      lastTime = null;
      frameId = window.requestAnimationFrame(animate);
      return;
    }
    if (lastTime !== null) elapsed += (time - lastTime) * Math.abs(speed);
    lastTime = time;
    const moves = Math.floor(elapsed / moveDuration);
    if (moves > 0) {
      elapsed %= moveDuration;
      const target = hanoi.step + Math.sign(speed) * moves;
      hanoi.seek(Math.max(0, Math.min(hanoi.total, target)));
      if (hanoi.step === 0 || hanoi.step === hanoi.total) speed = 0;
      render();
    }
    if (speed !== 0) frameId = window.requestAnimationFrame(animate);
  }

  function keydown(event) {
    // JIS・US配列などで「+」を入力するためのShiftは許可する。
    if (event.altKey || event.ctrlKey || event.metaKey || (event.shiftKey && event.key !== '+') || event.isComposing) {
      return;
    }
    if (elems.author.open) {
      if (event.key.startsWith('Arrow')) event.preventDefault();
      return;
    }
    if (event.target === elems.stepRange && event.key.startsWith('Arrow')) return;
    if (
      event.target !== elems.stepRange &&
      event.target instanceof Element &&
      (event.target.closest('input, textarea, select, a, [contenteditable]:not([contenteditable="false"])') ||
        (event.key === ' ' && event.target.closest('button')))
    ) {
      return;
    }

    const shortcut = shortcuts.get(event.key);
    if (!shortcut) return;
    event.preventDefault();
    const { button, action, repeatable } = shortcut;
    if (button.disabled || (event.repeat && (!repeatable || pressedButton !== button))) return;
    if (button !== pressedButton) {
      releaseKey();
      pressedButton = button;
      button.classList.add('pressed');
    }
    action();
  }

  function updateControls() {
    const atStart = hanoi.step === 0;
    const atEnd = hanoi.step === hanoi.total;
    elems.buttonScaleDown.disabled = hanoi.num === app.Hanoi.minDisks;
    elems.buttonScaleUp.disabled = hanoi.num === app.Hanoi.maxDisks;
    elems.buttonPrev.disabled = atStart;
    elems.buttonNext.disabled = atEnd;
    elems.buttonSpeedDown.disabled = atStart || speed === -speedMax;
    elems.buttonSpeedUp.disabled = atEnd || speed === speedMax;
    const resume = resumeSpeed();
    const reverse = (speed || resume) < 0;
    const move = hanoi.moves[reverse ? hanoi.step - 1 : hanoi.step];
    if (move) {
      const from = reverse ? move.to : move.from;
      const to = reverse ? move.from : move.to;
      elems.moveInfo.textContent = `次の手：円盤${move.disk}を ${towerNames[from]} → ${towerNames[to]}`;
    } else {
      elems.moveInfo.textContent = 'すべての円盤を右の棒へ移動しました。';
    }
    let buttonText = '再生';
    let status = '停止中';
    if (resume !== 0) {
      buttonText = '再開';
      status = `一時停止中（${resume < 0 ? '早戻し' : '早送り'}${Math.abs(resume)}倍速）`;
    } else if (atEnd) {
      buttonText = 'もう一度';
      status = '完了';
    }
    if (speed !== 0) {
      buttonText = '一時停止';
      status = `再生中 ${speed}倍速`;
      if (speed < 0) status = `早戻し ${Math.abs(speed)}倍速`;
    }
    elems.buttonToggle.textContent = buttonText;
    if (elems.speedInfo.textContent !== status) {
      elems.speedInfo.textContent = status;
    }
  }

  function render() {
    for (let tower = 0; tower < hanoi.towers.length; tower++) {
      hanoi.towers[tower].forEach((disk, index) => {
        elemRings[disk].setAttribute('x', xPos[tower] - disk * ringWidthStep - barWidth / 2);
        elemRings[disk].setAttribute('y', floorY - ringHeight * (index + 1));
      });
    }
    const progress = `${hanoi.step.toLocaleString('ja-JP')} / ${hanoi.total.toLocaleString('ja-JP')}`;
    elems.stepInfo.textContent = progress;
    elems.stepRange.value = hanoi.step;
    elems.stepRange.setAttribute('aria-valuetext', `${progress} 手`);
    const positions = hanoi.towers
      .map((tower, i) => {
        if (tower.length === 0) return `${towerNames[i]}：なし`;
        return `${towerNames[i]}：下から円盤${tower.join('、')}`;
      })
      .join('。');
    elems.svg.setAttribute('aria-label', `${hanoi.num}枚のハノイの塔、${hanoi.step}手目。${positions}`);
    updateControls();
  }

  function svgElement(tag, attributes) {
    const element = document.createElementNS(SVG_NS, tag);
    for (const [name, value] of Object.entries(attributes)) {
      element.setAttribute(name, value);
    }
    return element;
  }

  function drawBoard() {
    elems.diskCount.textContent = hanoi.num;
    elems.stepRange.max = hanoi.total;
    elems.svg.replaceChildren();
    elemRings.length = 0;
    floorY = 20 + ringHeight * (hanoi.num + 1);
    const height = floorY + floorHeight + 30;
    elems.svg.setAttribute('viewBox', `0 0 ${svgWidth} ${height}`);
    elems.svg.setAttribute('height', height);
    elems.svg.appendChild(
      svgElement('rect', {
        x: 0,
        y: floorY,
        width: svgWidth,
        height: floorHeight,
        fill: '#aa8800',
      }),
    );
    for (let i = 0; i < 3; i++) {
      elems.svg.appendChild(
        svgElement('rect', {
          x: xPos[i] - barWidth / 2,
          y: 20,
          width: barWidth,
          height: floorY - 20,
          fill: '#aa8800',
        }),
      );
      const label = svgElement('text', {
        x: xPos[i],
        y: height - 8,
        'text-anchor': 'middle',
      });
      label.textContent = towerNames[i];
      elems.svg.appendChild(label);
    }
    for (let disk = hanoi.num; disk >= 1; disk--) {
      // 最小の円盤を増減しても、同じ棒に残る円盤の色は変えない。
      const rank = hanoi.num - disk;
      const ring = svgElement('rect', {
        width: barWidth + 2 * disk * ringWidthStep,
        height: ringHeight,
        fill: colors[colors.length - 1 - (rank % colors.length)],
        'data-disk': disk,
      });
      const title = svgElement('title', {});
      title.textContent = `円盤${disk}`;
      ring.appendChild(title);
      elemRings[disk] = ring;
      elems.svg.appendChild(ring);
    }
  }
})();
