export const PIPS = {
  0: [],
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function renderPipsHtml(val) {
  const cells = Array.from({ length: 9 }, (_, i) =>
    (PIPS[val] || []).includes(i) ? `<span class="pip${val === 6 ? ' red' : ''}"></span>` : '<span></span>'
  ).join('');
  return `<div class="pip-grid">${cells}</div>`;
}
