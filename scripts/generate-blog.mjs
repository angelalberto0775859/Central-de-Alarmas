// Genera blog.html, blog/*.html, las guías del inicio y sitemap.xml a partir de js/blog-data.js.
// Uso: node scripts/generate-blog.mjs   (imágenes nuevas: requiere ffmpeg y cwebp)
import fs from 'node:fs';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';

// Dominio que Google debe indexar. Si algún día cambia, también hay que cambiarlo en las demás páginas y en robots.txt.
const siteUrl = 'https://centraldealarmas.website';
const updated = '2026-12-28';
const assetVersion = '20261228';
const styles = 'logo80-20261228';

const context = { window: {} };
vm.createContext(context);
vm.runInContext(fs.readFileSync('js/blog-data.js', 'utf8'), context);
const posts = context.window.CDABlogPosts;
if (!Array.isArray(posts) || !posts.length) throw new Error('No hay artículos en js/blog-data.js');
const bySlug = new Map(posts.map((post) => [post.slug, post]));

/* ─── Utilidades ─── */
const esc = (value) => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = (value) => value.replace(/\*\*/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
const rich = (value) => esc(value)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
const slugify = (value) => plain(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const json = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const isoDate = (date) => {
    const [day, month, year] = date.toLowerCase().split(' ');
    if (!months.includes(month)) throw new Error(`Fecha inválida: ${date}`);
    return `${year}-${String(months.indexOf(month) + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
};
const longDate = (iso) => {
    const [year, month, day] = iso.split('-');
    return `${Number(day)} de ${months[Number(month) - 1]} de ${year}`;
};
const words = (post) => plain([post.intro, post.takeaway, ...post.sections.flatMap((s) => [s.heading, ...s.body, ...(s.list || [])]), ...post.faq.flatMap((f) => [f.q, f.a])].join(' ')).split(/\s+/).length;
const readTime = (post) => `${Math.max(2, Math.round(words(post) / 200))} min de lectura`;
const modified = (post) => post.updated || updated;

/* ─── Imágenes: 1200 y 640 px en WebP, y JPG para compartir ─── */
const imageDir = 'img/Blog/opt';
fs.mkdirSync(imageDir, { recursive: true });
for (const post of posts) {
    const base = `${imageDir}/${post.slug}`;
    const crop = (w, h, out) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', post.image, '-vf', `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`, '-frames:v', '1', '-q:v', '3', out]);
    for (const [w, h] of [[1200, 675], [640, 360]]) {
        if (fs.existsSync(`${base}-${w}.webp`)) continue;
        crop(w, h, `${base}-tmp.png`);
        execFileSync('cwebp', ['-quiet', '-q', '78', `${base}-tmp.png`, '-o', `${base}-${w}.webp`]);
        fs.unlinkSync(`${base}-tmp.png`);
    }
    if (!fs.existsSync(`${base}-og.jpg`)) crop(1200, 630, `${base}-og.jpg`);
}

/* ─── Piezas compartidas ─── */
const arrow = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M12 5l7 7-7 7"/></svg>';

const picture = (post, root, { eager = false, sizes }) => `<img src="${root}${imageDir}/${post.slug}-640.webp" srcset="${root}${imageDir}/${post.slug}-640.webp 640w, ${root}${imageDir}/${post.slug}-1200.webp 1200w" sizes="${sizes}" width="1200" height="675" alt="${esc(post.alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`;

const card = (post, root, { featured = false, eager = false, heading = 'h3' } = {}) => `
                <article class="post-card${featured ? ' is-featured' : ''}" data-category="${esc(post.category)}">
                    <div class="post-card-media">${picture(post, root, { eager, sizes: featured ? '(min-width: 900px) 640px, 100vw' : '(min-width: 1000px) 370px, (min-width: 640px) 50vw, 100vw' })}</div>
                    <div class="post-card-body">
                        <p class="post-tag">${esc(post.category)}</p>
                        <${heading}><a href="${root}blog/${post.slug}.html">${esc(post.title)}</a></${heading}>
                        <p>${esc(post.excerpt)}</p>
                        <p class="post-card-meta">${readTime(post)}</p>
                    </div>
                </article>`;

const whatsapp = (page) => `https://wa.me/525532534159?text=${encodeURIComponent(`Hola, quiero comunicarme con Central de Alarmas para solicitar información. (Página: ${page})`)}`;

const cta = (root, page, title, text) => `
        <section class="post-cta" aria-labelledby="cta-titulo">
            <div>
                <h2 id="cta-titulo">${title}</h2>
                <p>${text}</p>
            </div>
            <div class="post-cta-actions">
                <a class="post-btn main" href="${esc(whatsapp(page))}" target="_blank" rel="noopener">Escribir por WhatsApp</a>
                <a class="post-btn alt" href="${root}index.html#packages-section">Ver paquetes</a>
            </div>
        </section>`;

const head = ({ root, title, description, url, image, type, schema, extra = '' }) => `<!DOCTYPE html>
<html lang="es-MX">
<head>
    <!-- Google Tag Manager -->
    <script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
    new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
    j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
    'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
    })(window,document,'script','dataLayer','GTM-PTCQ3XJK');</script>
    <!-- End Google Tag Manager -->
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}">
    <meta name="robots" content="index, follow, max-image-preview:large">
    <link rel="canonical" href="${url}">
    <meta name="theme-color" content="#063970">
    <meta property="og:type" content="${type}">
    <meta property="og:site_name" content="Central de Alarmas">
    <meta property="og:locale" content="es_MX">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(description)}">
    <meta property="og:url" content="${url}">
    <meta property="og:image" content="${image}">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta name="twitter:card" content="summary_large_image">
    <script type="application/ld+json">${json(schema)}</script>
    <link rel="icon" type="image/svg+xml" href="/contigo/Img/favicon.svg">
    <link rel="stylesheet" href="${root}css/styles.css?v=${styles}">
    <link rel="stylesheet" href="${root}css/blog.css?v=${assetVersion}">${extra}
</head>`;

const header = (root, light) => `
    <!-- Google Tag Manager (noscript) -->
    <noscript><iframe src="https://www.googletagmanager.com/ns.html?id=GTM-PTCQ3XJK"
    height="0" width="0" style="display:none;visibility:hidden"></iframe></noscript>
    <!-- End Google Tag Manager (noscript) -->
    <header id="main-header"${light ? ' class="scrolled"' : ''}>
        <div class="logo"><a href="${root}index.html#inicio"><img src="${root}img/cda-logo-80-${light ? 'color' : 'blanco'}.svg" alt="Central de Alarmas" width="203" height="46"></a></div>
        <nav id="main-nav">
            <a href="${root}index.html#servicios-preview">Servicios</a>
            <a href="${root}index.html#packages-section">Paquetes</a>
            <a href="${root}index.html#nosotros">Nosotros</a>
            <a href="${root}index.html#certificaciones">Certificaciones</a>
            <a href="${root}index.html#contacto">Contacto</a>
            <a href="${root}blog.html">News</a>
            <a href="${root}empleos.html" data-i18n="nav.jobs">Empleos</a>
            <a href="https://centraldealarmas.trytoku.com/" class="nav-cta">Pagar</a>
        </nav>
        <div class="hamburger" id="hamburger" aria-label="Abrir menú"><span></span><span></span><span></span></div>
    </header>
`;

const footer = (root) => `
    <footer>
        <div class="footer-inner">
            <div class="footer-top">
                <div class="footer-brand">
                    <div class="logo"><a href="${root}index.html#inicio"><img src="${root}img/cda-logo-80-blanco.svg" alt="Central de Alarmas" width="203" height="46" loading="lazy"></a></div>
                    <p style="margin-top:1rem;">Empresa mexicana de seguridad electrónica con 80 años protegiendo lo que más importa.</p>
                </div>
                <div class="footer-col">
                    <h4>Navegación</h4>
                    <a href="${root}index.html#servicios-preview">Servicios</a>
                    <a href="${root}empresa.html">Empresas</a>
                    <a href="${root}index.html#nosotros">Nosotros</a>
                    <a href="${root}index.html#certificaciones">Certificaciones</a>
                    <a href="${root}index.html#contacto">Contacto</a>
                    <a href="${root}blog.html">News</a>
                    <a href="${root}empleos.html" data-i18n="nav.jobs">Empleos</a>
                    <a href="https://centraldealarmas.systems/" style="background: var(--accent); color: white; padding: 0.5rem 1rem; border-radius: var(--radius-sm); margin-top: 0.5rem; font-weight: 600;">Mi cuenta</a>
                </div>
                <div class="footer-col">
                    <h4>Legal</h4>
                    <a href="${root}terminos-y-condiciones.html" target="_blank">Términos y Condiciones</a>
                    <a href="${root}aviso-de-privacidad.html" target="_blank">Política de Privacidad</a>
                    <h4 style="margin-top:1.5rem;">Síguenos</h4>
                    <a target="_blank" rel="noopener" href="https://www.facebook.com/NewCAMSA/">Facebook</a>
                    <a target="_blank" rel="noopener" href="https://www.instagram.com/centraldealarmas.mx/?hl=es">Instagram</a>
                    <a target="_blank" rel="noopener" href="https://www.linkedin.com/company/central-de-alarmas-de-m%C3%A9xico/">LinkedIn</a>
                </div>
            </div>
            <div class="footer-bottom">
                <div class="gsi"><img src="${root}img/GRUPO_LOGO.svg" alt="Grupo Seguridad Integral" loading="lazy"></div>
                <p>© 2026 Central de Alarmas de México, S.A. de C.V. Todos los derechos reservados.</p>
            </div>
        </div>
    </footer>

    <a href="#" id="back-to-top" aria-label="Volver arriba"><div class="icon"></div></a>

    <script src="${root}js/blog.js?v=${assetVersion}" defer></script>
    <script src="${root}js/language-switcher.js" defer></script>
    <script src="${root}js/cookies.js" defer></script>
    <script src="${root}js/main.js?v=seo-${assetVersion}" defer></script>
</body>
</html>
`;

const organization = { '@type': 'Organization', '@id': `${siteUrl}/#organizacion`, name: 'Central de Alarmas', url: `${siteUrl}/`, logo: { '@type': 'ImageObject', url: `${siteUrl}/img/cda-logo-80-color.svg` } };
const breadcrumbs = (items) => ({ '@type': 'BreadcrumbList', itemListElement: items.map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) });

/* ─── Índice del blog ─── */
const sorted = [...posts].sort((a, b) => isoDate(b.date).localeCompare(isoDate(a.date)));
const categories = [...new Set(sorted.map((post) => post.category))];

fs.writeFileSync('blog.html', `${head({
    root: './',
    title: 'Blog de seguridad, alarmas y cámaras | Central de Alarmas',
    description: 'Guías claras sobre alarmas, monitoreo 24/7, cámaras, control de acceso e incendios para proteger tu casa, negocio o empresa en México.',
    url: `${siteUrl}/blog.html`,
    image: `${siteUrl}/${imageDir}/que-es-un-sistema-de-seguridad-og.jpg`,
    type: 'website',
    schema: { '@context': 'https://schema.org', '@graph': [
        organization,
        { '@type': 'Blog', '@id': `${siteUrl}/blog.html#blog`, name: 'Central News', url: `${siteUrl}/blog.html`, inLanguage: 'es-MX', publisher: { '@id': organization['@id'] }, blogPost: sorted.map((post) => ({ '@type': 'BlogPosting', headline: post.title, url: `${siteUrl}/blog/${post.slug}.html`, datePublished: isoDate(post.date) })) },
        breadcrumbs([['Inicio', `${siteUrl}/`], ['Blog', `${siteUrl}/blog.html`]])
    ] },
    extra: `
    <link rel="stylesheet" href="./css/aniversario.css?v=20261228d">
    <script src="./js/aniversario.js?v=20261228" defer></script>`
})}
<body class="blog-page">${header('', false)}
    <main>
        <section class="blog-hero">
            <video autoplay muted loop playsinline preload="none" poster="img/optimized/hero-poster-v2.jpg" class="news-hero-video">
                <source data-src="img/optimized/hero-720-v2.mp4" type="video/mp4">
            </video>
            <div class="news-hero-overlay"></div>
            <div class="blog-hero-inner">
                <h1>Guías de seguridad para casa, negocio y empresa</h1>
                <p>Respuestas claras sobre alarmas, cámaras, monitoreo y prevención, para que decidas con información antes de invertir.</p>
            </div>
        </section>

        <section class="blog-index-section" id="news-list" aria-labelledby="lista-titulo">
            <div class="posts-bar">
                <h2 id="lista-titulo">Todas las guías</h2>
                <div class="posts-filters" role="group" aria-label="Filtrar por tema">
                    <button type="button" class="news-filter active" data-filter="" aria-pressed="true">Todas</button>${categories.map((name) => `
                    <button type="button" class="news-filter" data-filter="${esc(name)}" aria-pressed="false">${esc(name)}</button>`).join('')}
                </div>
            </div>
            <p class="visually-hidden" id="postCount" aria-live="polite"></p>
            <div class="posts-grid" id="blogGrid">${sorted.map((post, i) => card(post, '', { featured: i === 0, eager: i === 0 })).join('')}
            </div>
        </section>
${cta('', 'Blog', '¿Prefieres que lo revisemos contigo?', 'Cuéntanos qué quieres proteger y te orientamos sin compromiso.')}
    </main>
${footer('')}`);

/* ─── Artículos ─── */
for (const post of posts) {
    const url = `${siteUrl}/blog/${post.slug}.html`;
    const related = post.related.map((slug) => {
        if (!bySlug.has(slug)) throw new Error(`${post.slug}: artículo relacionado inexistente "${slug}"`);
        return bySlug.get(slug);
    });
    const toc = [...post.sections.map((s) => s.heading), 'Preguntas frecuentes'];

    fs.writeFileSync(`blog/${post.slug}.html`, `${head({
        root: '../',
        title: `${post.seoTitle}${post.seoTitle.length <= 40 ? ' | Central de Alarmas' : ''}`,
        description: post.excerpt,
        url,
        image: `${siteUrl}/${imageDir}/${post.slug}-og.jpg`,
        type: 'article',
        schema: { '@context': 'https://schema.org', '@graph': [
            { '@type': 'BlogPosting', '@id': `${url}#articulo`, headline: post.title, description: post.excerpt, image: [`${siteUrl}/${imageDir}/${post.slug}-og.jpg`], datePublished: isoDate(post.date), dateModified: modified(post), inLanguage: 'es-MX', articleSection: post.category, wordCount: words(post), author: { '@id': organization['@id'] }, publisher: { '@id': organization['@id'] }, mainEntityOfPage: url },
            organization,
            breadcrumbs([['Inicio', `${siteUrl}/`], ['Blog', `${siteUrl}/blog.html`], [post.title, url]])
        ] },
        extra: `
    <meta property="article:published_time" content="${isoDate(post.date)}">
    <meta property="article:modified_time" content="${modified(post)}">`
    })}
<body class="blog-page article-page">${header('../', true)}
    <main>
        <article class="post">
            <div class="post-head">
                <nav class="post-crumbs" aria-label="Ruta de navegación"><a href="../index.html">Inicio</a><span aria-hidden="true">/</span><a href="../blog.html">Blog</a><span aria-hidden="true">/</span><span>${esc(post.category)}</span></nav>
                <h1>${esc(post.title)}</h1>
                <p class="post-intro">${rich(post.intro)}</p>
                <p class="post-meta">Por Central de Alarmas. Actualizado el <time datetime="${modified(post)}">${longDate(modified(post))}</time>. ${readTime(post)}.</p>
            </div>
            <div class="post-media">${picture(post, '../', { eager: true, sizes: '(min-width: 1160px) 1112px, 100vw' })}</div>
            <div class="post-layout">
                <nav class="post-toc" aria-labelledby="toc-titulo">
                    <h2 id="toc-titulo">En esta guía</h2>
                    <ol>${toc.map((title) => `
                        <li><a href="#${slugify(title)}">${esc(plain(title).replace(/^\d+\.\s*/, ''))}</a></li>`).join('')}
                    </ol>
                </nav>
                <div class="post-body">${post.sections.map((s) => `
                    <section>
                        <h2 id="${slugify(s.heading)}">${esc(s.heading)}</h2>${s.body.map((p) => `
                        <p>${rich(p)}</p>`).join('')}${s.list ? `
                        <ul>${s.list.map((item) => `
                            <li>${rich(item)}</li>`).join('')}
                        </ul>` : ''}
                    </section>`).join('')}
                    <aside class="post-key"><p><strong>En resumen:</strong> ${rich(post.takeaway)}</p></aside>
                    <section>
                        <h2 id="preguntas-frecuentes">Preguntas frecuentes</h2>${post.faq.map((f) => `
                        <h3>${esc(f.q)}</h3>
                        <p>${rich(f.a)}</p>`).join('')}
                    </section>
                </div>
            </div>
        </article>
${cta('../', `Blog: ${post.title}`, '¿Quieres revisar tu caso con un asesor?', 'Te ayudamos a definir qué necesitas según tu inmueble, tus horarios y tu presupuesto.')}
        <section class="post-related" aria-labelledby="relacionados">
            <h2 id="relacionados">Sigue leyendo</h2>
            <div class="posts-grid">${related.map((item) => card(item, '../')).join('')}
            </div>
            <a class="post-all" href="../blog.html">Ver todas las guías ${arrow}</a>
        </section>
    </main>
${footer('../')}`);
}

/* ─── Guías destacadas en el inicio (entre los marcadores de index.html) ─── */
const home = fs.readFileSync('index.html', 'utf8');
const [open, close] = ['<!-- guias:inicio -->', '<!-- guias:fin -->'];
if (!home.includes(open) || !home.includes(close)) throw new Error('Faltan los marcadores de guías en index.html');
const picks = ['alarma-casa-monitoreo-24-7', 'camaras-seguridad-negocio', 'como-funciona-centro-monitoreo'].map((slug) => bySlug.get(slug));
fs.writeFileSync('index.html', `${home.slice(0, home.indexOf(open) + open.length)}
        <section id="guias" aria-labelledby="guias-titulo">
            <div class="posts-bar">
                <h2 id="guias-titulo">Guías para proteger tu casa y negocio</h2>
                <a class="post-all" href="blog.html">Ver todas las guías ${arrow}</a>
            </div>
            <div class="posts-grid">${picks.map((post) => card(post, '')).join('')}
            </div>
        </section>
        ${home.slice(home.indexOf(close))}`);

/* ─── Sitemap ─── */
const today = new Date().toISOString().slice(0, 10);
const lastChange = (file) => {
    try {
        if (execFileSync('git', ['status', '--porcelain', '--', file], { encoding: 'utf8' }).trim()) return today;
        return execFileSync('git', ['log', '-1', '--format=%cs', '--', file], { encoding: 'utf8' }).trim() || today;
    } catch { return today; }
};
const pages = [['', 'index.html'], ...['empresa.html', 'blog.html', 'empleos.html', 'vacantes/monitorista.html', 'vacantes/tecnico-instalador.html', 'vacantes/ejecutivo-cobranza.html'].map((f) => [f, f]), ['cv/', 'cv/index.html'], ['contigo/', 'contigo/index.html']]
    .map(([path, file]) => [path, lastChange(file)])
    .concat(posts.map((post) => [`blog/${post.slug}.html`, modified(post)]));
fs.writeFileSync('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages.map(([path, date]) => `  <url>
    <loc>${siteUrl}/${path}</loc>
    <lastmod>${date}</lastmod>
  </url>`).join('\n')}
</urlset>
`);
console.log(`${posts.length} artículos, ${pages.length} URL en el sitemap`);
