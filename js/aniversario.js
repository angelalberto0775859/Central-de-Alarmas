// Popup del 80 aniversario. Vista previa en cualquier momento: agregar ?aniversario=1 a la URL.
(function () {
    const CLAVE = 'cda_aniversario_80';
    const DIAS_ENTRE_VISTAS = 7;
    const FIN = new Date('2028-01-01T00:00:00-06:00');

    const forzar = new URLSearchParams(location.search).has('aniversario');

    function vistoHacePoco() {
        try {
            return Date.now() - Number(localStorage.getItem(CLAVE)) < DIAS_ENTRE_VISTAS * 864e5;
        } catch (_) {
            return false;
        }
    }

    // Quien llega directo a una sección (#contacto, por ejemplo) no se interrumpe.
    if (!forzar && (Date.now() >= FIN || location.hash || vistoHacePoco())) return;
    if (typeof HTMLDialogElement === 'undefined') return;

    function mostrar() {
        const historia = document.getElementById('nosotros') ? '#nosotros' : 'index.html#nosotros';
        const popup = document.createElement('dialog');
        popup.className = 'aniv';
        popup.setAttribute('aria-labelledby', 'aniv-titulo');
        popup.tabIndex = -1;
        popup.innerHTML = `
            <button type="button" class="aniv-close" data-cerrar aria-label="Cerrar">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
            <img class="aniv-logo" src="img/cda-logo-80-blanco.svg" alt="Central de Alarmas, 80 años" width="822" height="186">
            <div class="aniv-years notranslate" aria-hidden="true"><span>1947</span><span class="aniv-line"></span><span data-anio>2027</span></div>
            <h2 id="aniv-titulo">80 años protegiendo lo que más importa</h2>
            <p>Estamos de aniversario. Gracias a los hogares, negocios y empresas de México que confían su seguridad en nosotros.</p>
            <div class="aniv-actions">
                <a class="aniv-btn main" href="${historia}" data-cerrar>Conoce nuestra historia</a>
                <button type="button" class="aniv-btn alt" data-cerrar>Seguir navegando</button>
            </div>`;

        popup.addEventListener('click', (e) => {
            // El clic sobre el propio <dialog> fuera de su caja es el fondo oscuro.
            const r = popup.getBoundingClientRect();
            const fuera = e.target === popup && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
            if (fuera || e.target.closest('[data-cerrar]')) popup.close();
        });
        popup.addEventListener('close', () => popup.remove());

        document.body.appendChild(popup);
        popup.showModal();
        popup.focus(); // el foco inicia en el popup, no en la X
        try { localStorage.setItem(CLAVE, Date.now()); } catch (_) { /* navegación privada */ }

        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const anio = popup.querySelector('[data-anio]');
        const inicio = performance.now() + 250;
        (function contar(t) {
            const p = Math.min(Math.max((t - inicio) / 1600, 0), 1);
            anio.textContent = Math.round(1947 + 80 * (1 - Math.pow(1 - p, 3)));
            if (p < 1) requestAnimationFrame(contar);
        })(performance.now());
    }

    function programar() { setTimeout(mostrar, 1200); }
    if (document.readyState === 'complete') programar();
    else window.addEventListener('load', programar, { once: true });
})();
