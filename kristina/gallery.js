const gallery = [...document.querySelectorAll('.work')];
const viewer = document.querySelector('.viewer');
const photo = viewer.querySelector('img');
const caption = viewer.querySelector('figcaption');
let current = 0;
let trigger;

function showPhoto(index) {
  current = (index + gallery.length) % gallery.length;
  const item = gallery[current];
  photo.src = item.href;
  photo.alt = item.querySelector('img').alt;
  caption.textContent = item.querySelector('span').textContent;
}

gallery.forEach((item, index) => {
  item.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || !viewer.showModal) return;
    event.preventDefault();
    trigger = item;
    showPhoto(index);
    viewer.showModal();
  });
});

viewer.querySelector('.viewer-close').addEventListener('click', () => viewer.close());
viewer.querySelectorAll('[data-move]').forEach(button => {
  button.addEventListener('click', () => showPhoto(current + Number(button.dataset.move)));
});
viewer.addEventListener('click', event => {
  if (event.target === viewer) viewer.close();
});
viewer.addEventListener('keydown', event => {
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    showPhoto(current + (event.key === 'ArrowLeft' ? -1 : 1));
  }
});
viewer.addEventListener('close', () => trigger?.focus());
