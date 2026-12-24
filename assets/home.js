const folios = document.querySelector('[data-folios]');
if (folios) {
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const buttons = Array.from(folios.querySelectorAll('[data-folio]'));
  const panels = Array.from(folios.querySelectorAll('[data-folio-panel]'));
  const show = (id, animate) => {
    buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.folio === id)));
    panels.forEach((panel) => {
      const active = panel.dataset.folioPanel === id;
      panel.hidden = !active;
      if (active && animate && !reducedMotion) {
        panel.classList.remove('is-switching');
        void panel.offsetWidth;
        panel.classList.add('is-switching');
      }
    });
  };
  buttons.forEach((button) => button.addEventListener('click', () => show(button.dataset.folio, true)));
  buttons.forEach((button, index) => button.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1
      : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = buttons[(index + step + buttons.length) % buttons.length];
    next.focus();
    show(next.dataset.folio, true);
  }));
  const hashFolio = () => {
    const match = panels.find((panel) => panel.id === location.hash.slice(1));
    return match ? match.dataset.folioPanel : null;
  };
  show(hashFolio() || buttons[0].dataset.folio, false);
  window.addEventListener('hashchange', () => {
    const id = hashFolio();
    if (id) show(id, true);
  });
}
