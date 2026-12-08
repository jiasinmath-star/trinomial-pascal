(() => {
  'use strict';

  const maxLayers = 64;
  const get = (id) => document.getElementById(id);
  const range = get('layer-range');
  const layerNumber = get('layer-number');
  const play = get('play');
  const rowSelect = get('row-select');
  const powerSelect = get('power-select');
  const divisorButtons = [...document.querySelectorAll('[data-divisor]')];
  const numbersButton = get('show-numbers');
  const overviewButton = get('show-overview');
  const viewport = get('chart-viewport');
  const chart = get('chart');
  const state = { layers: maxLayers, divisor: 2, view: 'numbers', n: 0, k: 0, zoom: 1, highlight: false };
  const numberFormat = new Intl.NumberFormat('zh-Hant-TW');
  let timer = null;
  let measuredWidth = 0;

  const rows = [[1n]];
  for (let n = 1; n < maxLayers; n += 1) {
    const row = Array(2 * n + 1).fill(0n);
    rows[n - 1].forEach((value, k) => {
      row[k] += value;
      row[k + 1] += value;
      row[k + 2] += value;
    });
    rows.push(row);
  }

  function setOptions(select, length) {
    if (select.options.length === length) return;
    const options = document.createDocumentFragment();
    for (let i = 0; i < length; i += 1) options.append(new Option(String(i), String(i)));
    select.replaceChildren(options);
  }

  function updateLookup() {
    setOptions(rowSelect, state.layers);
    setOptions(powerSelect, rows[state.n].length);
    rowSelect.value = String(state.n);
    powerSelect.value = String(state.k);
    const value = rows[state.n][state.k];
    const exponent = document.createElement('sup');
    exponent.textContent = String(state.k);
    const detail = state.divisor
      ? '；除以 ' + state.divisor + ' 餘 ' + (value % BigInt(state.divisor))
      : (value % 2n ? '（奇數）' : '（偶數）');
    get('coefficient-result').replaceChildren(
      '第 ' + (state.n + 1) + ' 層（n＝' + state.n + '），x', exponent,
      ' 的係數是 ' + numberFormat.format(value) + detail,
    );
  }

  function makeLayout(availableWidth, withNumbers, exporting = false) {
    const last = state.layers - 1;
    const digits = String(rows[last][last]).length;
    const columns = 2 * last + 1;
    const margin = 43;
    const fitStep = Math.min(54, (availableWidth - margin * 2) / columns);
    const cellX = withNumbers ? Math.max(42, Math.min(digits, 10) * 9 + 14) : (exporting ? 20 : fitStep);
    const cellY = withNumbers ? Math.ceil(digits / 10) * 17 + 11 : Math.max(4, Math.min(32, cellX));
    const top = exporting ? 85 : 11;
    const width = Math.max(availableWidth, Math.ceil(columns * cellX + 2 * margin));
    return { width, height: Math.ceil(top + state.layers * cellY + 12), top, cellX, cellY, withNumbers };
  }

  function renderCells(layout, interactive) {
    const { width, top, cellX, cellY, withNumbers } = layout;
    const divisor = BigInt(state.divisor);
    const last = state.layers - 1;
    const maxLog = Math.log(Number(rows[last][last]));
    const parts = [];
    let marked = 0;

    for (let n = 0; n < state.layers; n += 1) {
      const y = top + n * cellY;
      const offset = width / 2 - (n + 0.5) * cellX;
      if (withNumbers || n === last || (n % 8 === 0 && n < last - 1)) {
        const labelX = withNumbers ? offset - 5 : 6;
        const alignment = withNumbers ? 'end' : 'start';
        parts.push('<text x="' + labelX + '" y="' + (y + cellY / 2) + '" dy=".34em" text-anchor="' + alignment + '" font-size="12" fill="#415c60">n=' + n + '</text>');
      }

      rows[n].forEach((value, k) => {
        const x = offset + k * cellX;
        let fill = '#fff';
        let textFill = '#102d31';
        let opacity = 1;
        if (divisor !== 0n) {
          if (value % divisor !== 0n) {
            fill = '#000';
            textFill = '#fff';
            marked += 1;
          }
        } else {
          fill = '#0b6672';
          opacity = 0.11 + 0.45 * (maxLog ? Math.log(Number(value)) / maxLog : 0);
        }

        const selected = interactive && state.highlight && state.n === n && state.k === k;
        if (interactive) {
          parts.push('<g class="cell' + (selected ? ' is-selected' : '') + '" data-n="' + n + '" data-k="' + k + '" data-value="' + value + '">');
        }
        const cellStyle = withNumbers ? ' stroke="#baccc9" stroke-width=".65"' : ' shape-rendering="crispEdges"';
        parts.push('<rect x="' + x + '" y="' + y + '" width="' + cellX + '" height="' + cellY + '" fill="' + fill + '" fill-opacity="' + opacity.toFixed(3) + '"' + cellStyle + '/>');

        if (withNumbers) {
          const lines = String(value).match(/[0-9]{1,10}/g);
          const textX = x + cellX / 2;
          parts.push('<text text-anchor="middle" font-size="14" fill="' + textFill + '">');
          lines.forEach((line, index) => {
            const textY = y + cellY / 2 + (index - (lines.length - 1) / 2) * 17;
            parts.push('<tspan x="' + textX + '" y="' + textY + '" dy=".34em">' + line + '</tspan>');
          });
          parts.push('</text>');
        }
        if (interactive) parts.push('</g>');
      });
    }
    return { markup: parts.join(''), marked };
  }

  function ruleName() {
    return state.divisor ? '非 ' + state.divisor + ' 的倍數塗黑' : '係數圖';
  }

  function draw(resetScroll = false) {
    const availableWidth = viewport.clientWidth;
    if (availableWidth < 100) return;
    const fraction = resetScroll || viewport.scrollWidth <= availableWidth
      ? 0.5 : (viewport.scrollLeft + availableWidth / 2) / viewport.scrollWidth;
    const previousTop = resetScroll ? 0 : viewport.scrollTop;
    const layout = makeLayout(availableWidth, state.view === 'numbers');
    const { markup, marked } = renderCells(layout, true);
    measuredWidth = availableWidth;
    chart.setAttribute('viewBox', '0 0 ' + layout.width + ' ' + layout.height);
    chart.setAttribute('width', String(Math.ceil(layout.width * state.zoom)));
    chart.setAttribute('height', String(Math.ceil(layout.height * state.zoom)));
    chart.setAttribute('font-family', 'Consolas, ui-monospace, monospace');
    chart.setAttribute('aria-label', state.layers + ' 層三項式係數三角形，' + ruleName());
    chart.innerHTML = markup;
    viewport.scrollLeft = viewport.scrollWidth * fraction - viewport.clientWidth / 2;
    viewport.scrollTop = previousTop;

    get('chart-title').textContent = state.layers + ' 層｜' + ruleName();
    get('legend').textContent = state.divisor
      ? '黑格為除以 ' + state.divisor + ' 有餘數的係數，白格為 ' + state.divisor + ' 的倍數。黑格 ' + numberFormat.format(marked) + '／' + numberFormat.format(state.layers ** 2) + ' 格。'
      : '顏色越深，係數越大。';
    get('zoom-out').disabled = state.zoom === 1;
    get('zoom-in').disabled = state.zoom === 6;
  }

  function setLayers(count) {
    state.layers = Math.max(1, Math.min(maxLayers, Math.round(count)));
    range.value = layerNumber.value = String(state.layers);
    state.n = Math.min(state.n, state.layers - 1);
    state.k = Math.min(state.k, 2 * state.n);
    updateLookup();
    draw();
  }

  function setDivisor(divisor) {
    state.divisor = divisor;
    for (const button of divisorButtons) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.divisor) === divisor));
    }
    updateLookup();
    draw();
  }

  function setView(view) {
    state.view = view;
    state.zoom = 1;
    numbersButton.setAttribute('aria-pressed', String(view === 'numbers'));
    overviewButton.setAttribute('aria-pressed', String(view === 'overview'));
    get('chart-hint').textContent = view === 'numbers'
      ? '長係數會在同一格內分行。可以捲動圖形或用下方選單定位到指定格子。'
      : '在同一個層數切換塗黑規則，觀察整體圖樣。';
    draw(true);
  }

  function selectCell(n, k, locate) {
    state.n = n;
    state.k = k;
    state.highlight = true;
    chart.querySelector('.is-selected')?.classList.remove('is-selected');
    const cell = chart.querySelector('[data-n="' + n + '"][data-k="' + k + '"]');
    cell.classList.add('is-selected');
    if (locate) {
      const bounds = cell.getBoundingClientRect();
      const panel = viewport.getBoundingClientRect();
      viewport.scrollLeft += bounds.left + bounds.width / 2 - panel.left - viewport.clientWidth / 2;
      viewport.scrollTop += bounds.top + bounds.height / 2 - panel.top - viewport.clientHeight / 2;
    }
    updateLookup();
  }

  function setZoom(zoom) {
    state.zoom = Math.max(1, Math.min(6, zoom));
    draw();
  }

  function stopAnimation() {
    if (timer === null) return;
    window.clearInterval(timer);
    timer = null;
    play.setAttribute('aria-pressed', 'false');
    play.textContent = '播放 1～64 層';
  }

  function downloadChart() {
    const layout = makeLayout(640, state.view === 'numbers' || state.divisor === 0, true);
    const { markup } = renderCells(layout, false);
    const title = '三項式係數三角形｜' + state.layers + ' 層' + ruleName();
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + layout.width + ' ' + layout.height + '">'
      + '<title>' + title + '</title><rect width="100%" height="100%" fill="#fff"/>'
      + '<text x="20" y="38" fill="#103439" font-size="23" font-family="Microsoft JhengHei, sans-serif" font-weight="bold">' + title + '</text>'
      + '<text x="20" y="63" fill="#415c60" font-size="15" font-family="Microsoft JhengHei, sans-serif">'
      + '(1 + x + x²)<tspan baseline-shift="super" font-size="10">n</tspan></text>'
      + '<g font-family="Consolas, monospace">' + markup + '</g></svg>';
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = '三項式係數三角形_' + state.layers + '層_' + ruleName().replaceAll(' ', '') + '.svg';
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  for (const button of divisorButtons) {
    button.addEventListener('click', () => setDivisor(Number(button.dataset.divisor)));
  }
  numbersButton.addEventListener('click', () => setView('numbers'));
  overviewButton.addEventListener('click', () => setView('overview'));

  range.addEventListener('input', () => { stopAnimation(); setLayers(Number(range.value)); });
  layerNumber.addEventListener('input', () => {
    const count = layerNumber.valueAsNumber;
    if (Number.isInteger(count) && count >= 1 && count <= maxLayers) {
      stopAnimation();
      setLayers(count);
    }
  });
  layerNumber.addEventListener('change', () => {
    stopAnimation();
    setLayers(Number.isFinite(layerNumber.valueAsNumber) ? layerNumber.valueAsNumber : state.layers);
  });
  play.addEventListener('click', () => {
    if (timer !== null) { stopAnimation(); return; }
    if (state.layers === maxLayers) setLayers(1);
    play.textContent = '暫停播放';
    play.setAttribute('aria-pressed', 'true');
    timer = window.setInterval(() => {
      setLayers(state.layers + 1);
      if (state.layers === maxLayers) stopAnimation();
    }, 160);
  });

  chart.addEventListener('click', (event) => {
    const cell = event.target.closest('.cell');
    if (cell) selectCell(Number(cell.dataset.n), Number(cell.dataset.k), false);
  });
  rowSelect.addEventListener('change', () => {
    const n = Number(rowSelect.value);
    selectCell(n, Math.min(state.k, 2 * n), true);
  });
  powerSelect.addEventListener('change', () => selectCell(state.n, Number(powerSelect.value), true));
  get('zoom-out').addEventListener('click', () => setZoom(state.zoom / 1.5));
  get('zoom-fit').addEventListener('click', () => setZoom(1));
  get('zoom-in').addEventListener('click', () => setZoom(state.zoom * 1.5));
  get('save-chart').addEventListener('click', downloadChart);
  get('show-33').addEventListener('click', () => {
    stopAnimation();
    state.highlight = false;
    setLayers(33);
    setDivisor(2);
    setView('overview');
    get('diagram').scrollIntoView();
    divisorButtons.find((button) => button.dataset.divisor === '2').focus({ preventScroll: true });
  });

  setLayers(maxLayers);
  new ResizeObserver(() => {
    if (viewport.clientWidth !== measuredWidth) draw();
  }).observe(viewport);
})();
