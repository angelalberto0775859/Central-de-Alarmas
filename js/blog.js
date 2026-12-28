// Filtro por tema del índice del blog. Las tarjetas ya vienen en el HTML (scripts/generate-blog.mjs).
(function () {
    const grid = document.getElementById('blogGrid');
    if (!grid) return;

    const cards = [...grid.querySelectorAll('.post-card')];
    const buttons = [...document.querySelectorAll('[data-filter]')];
    const count = document.getElementById('postCount');

    buttons.forEach((button) => {
        button.addEventListener('click', () => {
            const topic = button.dataset.filter;
            buttons.forEach((item) => {
                item.classList.toggle('active', item === button);
                item.setAttribute('aria-pressed', String(item === button));
            });
            cards.forEach((card) => { card.hidden = Boolean(topic) && card.dataset.category !== topic; });
            grid.classList.toggle('is-filtered', Boolean(topic));
            count.textContent = `${cards.filter((card) => !card.hidden).length} guías`;
        });
    });
})();
