document.addEventListener('DOMContentLoaded', function () {
  const search = document.getElementById('librarySearch');
  const clear = document.getElementById('libraryClear');
  const count = document.getElementById('libraryCount');
  const items = document.querySelectorAll('.tts-library__item');
  const sections = document.querySelectorAll('.tts-library section');
  if (!search || !clear || !count) return;
  function normalize(value) {
    return value.toLowerCase()
      .replace(/plus/g, '+')
      .replace(/[^a-z0-9+]/g, '');
  }
  function filterLibrary() {
    const query = normalize(search.value);
    let visible = 0;
    items.forEach(function (item) {
      const content = normalize(
        item.textContent + ' ' + item.dataset.products
      );
      const matches = content.includes(query);
      item.classList.toggle('d-none', !matches);
      if (matches) visible++;
    });
    sections.forEach(function (section) {
      const matches = section.querySelectorAll(
        '.tts-library__item:not(.d-none)'
      );
      section.classList.toggle('d-none', matches.length === 0);
    });
    count.textContent = visible === 0
      ? 'No matching resources found.'
      : 'Showing ' + visible + ' of ' + items.length + ' resources';
  }
  search.addEventListener('input', filterLibrary);
  clear.addEventListener('click', function () {
    search.value = '';
    filterLibrary();
    search.focus();
  });
  filterLibrary();
});
