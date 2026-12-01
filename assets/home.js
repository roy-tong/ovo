const folios = document.querySelector('[data-folios]');
if (folios) {
  const buttons = Array.from(folios.querySelectorAll('[data-folio]'));
  const panels = Array.from(folios.querySelectorAll('[data-folio-panel]'));
  const show = (id) => {
    buttons.forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.folio === id)));
    panels.forEach((panel) => { panel.hidden = panel.dataset.folioPanel !== id; });
  };
  buttons.forEach((button) => button.addEventListener('click', () => show(button.dataset.folio)));
  buttons.forEach((button, index) => button.addEventListener('keydown', (event) => {
    const step = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1
      : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = buttons[(index + step + buttons.length) % buttons.length];
    next.focus();
    show(next.dataset.folio);
  }));
  const hashFolio = () => {
    const match = panels.find((panel) => panel.id === location.hash.slice(1));
    return match ? match.dataset.folioPanel : null;
  };
  show(hashFolio() || buttons[0].dataset.folio);
  window.addEventListener('hashchange', () => {
    const id = hashFolio();
    if (id) show(id);
  });
}
