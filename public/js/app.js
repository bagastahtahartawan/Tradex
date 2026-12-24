(() => {
  const slides = [...document.querySelectorAll('.slide[data-slide]')];
  if (!slides.length) return;
  const dots = [...document.querySelectorAll('.carousel-head .dots span')];
  const buttons = [...document.querySelectorAll('.carousel-head button')];
  let i = 0, timer = null;
  const show = n => {
    i = (n + slides.length) % slides.length;
    slides.forEach((s, j) => s.classList.toggle('hidden', j !== i));
    dots.forEach((d, j) => d.classList.toggle('on', j === i));
  };
  const play = () => { clearInterval(timer); timer = setInterval(() => show(i + 1), 4000); };
  const [pause, prev, next] = buttons;
  if (pause) pause.onclick = () => {
    if (timer) { clearInterval(timer); timer = null; pause.textContent = '▶'; }
    else { play(); pause.textContent = '⏸'; }
  };
  const move = n => { show(n); if (timer) play(); };
  if (prev) prev.onclick = () => move(i - 1);
  if (next) next.onclick = () => move(i + 1);
  dots.forEach((d, j) => { d.style.cursor = 'pointer'; d.onclick = () => move(j); });
  play();
})();
