// "Not sure how many gallons?" on the hot tub calculator. Two methods that hold up: timing a
// bucket (exact for any shape) and measuring a straight sided tub. A molded shell is never
// worked out from its outside size: seats take most of the box, and too many gallons means
// too much chemical.
(() => {
  const GAL_PER_CUBIC_INCH = 1 / 231;
  const methods = {
    fill: ({ bucket, seconds, minutes }) => (bucket / seconds) * 60 * minutes,
    round: ({ across, depth }) => Math.PI * (across / 2) ** 2 * depth * GAL_PER_CUBIC_INCH,
    rect: ({ length, width, depth }) => length * width * depth * GAL_PER_CUBIC_INCH,
    // Regular octagon measured flat side to flat side: area = 2(√2 − 1) × across².
    octagon: ({ across, depth }) => 2 * (Math.SQRT2 - 1) * across ** 2 * depth * GAL_PER_CUBIC_INCH,
  };
  /** Gallons, or null while a number is missing or not above zero. */
  function gallons(method, values) {
    if (!methods[method] || Object.values(values).some((v) => !(v > 0))) return null;
    const g = methods[method](values);
    return Number.isFinite(g) ? Math.round(g / 5) * 5 : null;
  }
  if (typeof module !== 'undefined') module.exports = { gallons };
  if (typeof document === 'undefined') return;

  const box = document.getElementById('htg');
  const target = document.getElementById('htc-gallons');
  if (!box || !target) return;
  const pick = document.getElementById('htg-method');
  const out = document.getElementById('htg-out');
  const use = document.getElementById('htg-use');
  let result = null;

  function update() {
    const method = pick.value;
    const values = {};
    box.querySelectorAll('[data-for]').forEach((field) => {
      const on = field.dataset.for.split(' ').includes(method);
      field.hidden = !on;
      if (on) values[field.dataset.key] = parseFloat(field.querySelector('input').value);
    });
    result = gallons(method, values);
    const min = Number(target.min);
    const max = Number(target.max);
    const fits = result !== null && result >= min && result <= max;
    out.textContent = result === null
      ? 'Fill in the numbers to see your gallons.'
      : fits
        ? `About ${result.toLocaleString('en-US')} gallons`
        : `That comes to ${result.toLocaleString('en-US')} gallons, outside the ${min} to ${max.toLocaleString('en-US')} this calculator doses. Check the numbers.`;
    use.hidden = !fits;
    if (fits) use.textContent = `Use ${result.toLocaleString('en-US')} gallons`;
  }
  box.addEventListener('input', update);
  // Enter in this box means "use it", never "send the whole form".
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
    e.preventDefault();
    if (!use.hidden) use.click();
  });
  use.addEventListener('click', () => {
    target.value = result;
    target.dispatchEvent(new Event('input', { bubbles: true }));
    box.open = false;
    target.focus();
  });
  const openFromLink = () => {
    if (location.hash !== '#gallons') return;
    box.open = true;
    box.scrollIntoView({ block: 'start' });
  };
  window.addEventListener('hashchange', openFromLink);
  document.querySelectorAll('a[href="#gallons"]').forEach((a) => a.addEventListener('click', () => { box.open = true; }));
  openFromLink();
  update();
})();
