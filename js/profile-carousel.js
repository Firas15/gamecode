document.querySelectorAll('.profile-carousel').forEach(section => {
  const track = section.querySelector('.profile-carousel-track');
  const controls = section.querySelector('.profile-carousel-controls');
  const prev = section.querySelector('.profile-carousel-prev');
  const next = section.querySelector('.profile-carousel-next');
  const range = section.querySelector('.profile-carousel-range');
  const cards = Array.from(track.children);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function visibleCount() {
    return Number(getComputedStyle(track).getPropertyValue('--profile-visible-cards')) || 1;
  }

  function cardStep() {
    return cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : track.clientWidth;
  }

  function updateControls() {
    const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
    controls.hidden = maxScroll <= 1;
    track.tabIndex = controls.hidden ? -1 : 0;
    prev.disabled = track.scrollLeft <= 1;
    next.disabled = track.scrollLeft >= maxScroll - 1;

    const first = Math.max(0, Math.round(track.scrollLeft / (cardStep() || 1)));
    const last = Math.min(cards.length, first + visibleCount());
    const text = `${first + 1}–${last} / ${cards.length}`;
    if (range.textContent !== text) range.textContent = text;
  }

  function move(direction) {
    track.scrollBy({
      left: direction * visibleCount() * cardStep(),
      behavior: reducedMotion.matches ? 'auto' : 'smooth',
    });
  }

  prev.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  track.addEventListener('scroll', updateControls, { passive: true });
  new ResizeObserver(updateControls).observe(track);

  const active = cards.findIndex(card => card.classList.contains('gc-shop-card--on'));
  if (active >= visibleCount()) {
    track.scrollLeft = Math.floor(active / visibleCount()) * visibleCount() * cardStep();
  }
  updateControls();
});
