// Thumbnail grid + <dialog> lightbox. Links still work without JS.
(() => {
  const links = [...document.querySelectorAll('.gallery a:not(.gallery-more)')];
  const box = document.querySelector('.lightbox');
  if (!links.length || !box || !box.showModal) return;

  const img = box.querySelector('img');
  const caption = box.querySelector('.lightbox-caption');
  const count = box.querySelector('.lightbox-count');
  let i = 0;

  const show = (n) => {
    i = (n + links.length) % links.length;
    const a = links[i];
    img.src = a.href;
    img.alt = a.querySelector('img').alt;
    caption.textContent = a.dataset.caption || '';
    count.textContent = `${i + 1} / ${links.length}`;
  };

  links.forEach((a, n) => a.addEventListener('click', (e) => {
    e.preventDefault();
    show(n);
    box.showModal();
  }));

  box.addEventListener('click', (e) => {
    if (e.target.dataset.step) show(i + Number(e.target.dataset.step));
    else if (e.target === box || 'close' in e.target.dataset) box.close();
  });

  box.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') show(i - 1);
    if (e.key === 'ArrowRight') show(i + 1);
  });

  let x0 = null;
  box.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  box.addEventListener('touchend', (e) => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0;
    if (Math.abs(dx) > 40) show(i + (dx < 0 ? 1 : -1));
    x0 = null;
  });
})();
