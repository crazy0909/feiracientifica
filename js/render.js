// render.js
// Transforma os dados guardados no Firebase em HTML. Usado pelo site (site.js) e pelo painel (admin.js).
// Não importa nada do Firebase de propósito: assim pode ser testado isoladamente.

// ---------------------------------------------------------------------------
// Utilitários
// ---------------------------------------------------------------------------

/** Cria um elemento: h("div", {class:"x", onclick: fn}, filhos...) */
export function h(tag, props, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") e.className = v;
    else if (k === "html") e.innerHTML = v; // só use com texto já passado por sanitizarRich()
    else if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? "" : v);
  }
  filhos.flat(Infinity).forEach((f) => {
    if (f === null || f === undefined || f === false) return;
    e.append(f.nodeType ? f : document.createTextNode(String(f)));
  });
  return e;
}

export function porOrdem(a, b) {
  const d = (a.ordem ?? 0) - (b.ordem ?? 0);
  if (d !== 0) return d;
  const ta = a.criadoEm && a.criadoEm.seconds ? a.criadoEm.seconds : 0;
  const tb = b.criadoEm && b.criadoEm.seconds ? b.criadoEm.seconds : 0;
  return ta - tb;
}

/** Aceita http(s), mailto, tel, âncoras e endereços relativos. Bloqueia javascript: e afins. */
export function urlSegura(u) {
  u = String(u || "").trim();
  if (!u) return "";
  if (/^(https?:|mailto:|tel:|#|\/|\.\/|\.\.\/)/i.test(u)) return u;
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return "";
  return u;
}

export function srcSegura(u) {
  u = String(u || "").trim();
  if (/^data:image\//i.test(u)) return u;
  const s = urlSegura(u);
  return /^(mailto:|tel:|#)/i.test(s) ? "" : s;
}

function ehExterno(u) {
  try {
    return /^https?:\/\//i.test(u) && new URL(u).origin !== location.origin;
  } catch (e) {
    return false;
  }
}

function atributosLink(href) {
  const s = urlSegura(href);
  const a = { href: s };
  if (ehExterno(s)) {
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  }
  return a;
}

export function urlPagina(p) {
  return p.slug === "inicio" ? "index.html" : "index.html?p=" + encodeURIComponent(p.slug);
}

function limparAncora(a) {
  return String(a || "").replace(/[^a-zA-Z0-9_-]/g, "");
}

// ---------------------------------------------------------------------------
// Texto formatado (rich text): só algumas tags são permitidas
// ---------------------------------------------------------------------------

const PERMITIDAS = new Set(["P", "BR", "STRONG", "B", "EM", "I", "U", "UL", "OL", "LI", "A", "H2", "H3", "H4", "BLOCKQUOTE"]);
const DESCARTAR = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "LINK", "META", "TEMPLATE", "NOSCRIPT", "SVG", "MATH", "FORM"]);

export function sanitizarRich(html) {
  const doc = new DOMParser().parseFromString("<body>" + String(html || "") + "</body>", "text/html");
  const saida = document.createElement("div");

  (function copiar(origem, destino, raiz) {
    origem.childNodes.forEach((n) => {
      if (n.nodeType === 3) {
        destino.append(document.createTextNode(n.textContent));
        return;
      }
      if (n.nodeType !== 1) return;
      let tag = n.tagName;
      if (DESCARTAR.has(tag)) return;
      // <div> no nível principal (o que o editor gera ao apertar Enter) vira parágrafo
      if (tag === "DIV" && (raiz || destino.tagName === "BLOCKQUOTE")) tag = "P";
      if (!PERMITIDAS.has(tag)) {
        copiar(n, destino, raiz);
        return;
      }
      const novo = document.createElement(tag.toLowerCase());
      if (tag === "A") {
        const href = urlSegura(n.getAttribute("href"));
        if (!href) {
          copiar(n, destino, false);
          return;
        }
        Object.entries(atributosLink(href)).forEach(([k, v]) => novo.setAttribute(k, v));
      }
      copiar(n, novo, false);
      destino.append(novo);
    });
  })(doc.body, saida, true);

  return saida.innerHTML;
}

/** Sanitiza e organiza em parágrafos. Use ao SALVAR o que o editor produziu. */
export function limparRich(html) {
  const tmp = document.createElement("div");
  tmp.innerHTML = sanitizarRich(html);
  const out = document.createElement("div");
  const blocos = new Set(["P", "UL", "OL", "H2", "H3", "H4", "BLOCKQUOTE"]);
  let atual = null;
  Array.from(tmp.childNodes).forEach((n) => {
    if (n.nodeType === 1 && blocos.has(n.tagName)) {
      atual = null;
      out.append(n);
    } else {
      if (!atual) {
        atual = document.createElement("p");
        out.append(atual);
      }
      atual.append(n);
    }
  });
  out.querySelectorAll("p").forEach((p) => {
    if (!p.textContent.trim()) p.remove();
  });
  return out.innerHTML.trim();
}

function rich(html) {
  return h("div", { class: "rt", html: sanitizarRich(html) });
}

// ---------------------------------------------------------------------------
// Ícones
// ---------------------------------------------------------------------------

const S = 'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const ICONES = {
  calendario: `<path d="M3 9H21M7 3V5M17 3V5M6 13H8M6 17H8M11 13H13M11 17H13M16 13H18M16 17H18M6.2 21H17.8C18.9201 21 19.4802 21 19.908 20.782C20.2843 20.5903 20.5903 20.2843 20.782 19.908C21 19.4802 21 18.9201 21 17.8V8.2C21 7.07989 21 6.51984 20.782 6.09202C20.5903 5.71569 20.2843 5.40973 19.908 5.21799C19.4802 5 18.9201 5 17.8 5H6.2C5.0799 5 4.51984 5 4.09202 5.21799C3.71569 5.40973 3.40973 5.71569 3.21799 6.09202C3 6.51984 3 7.07989 3 8.2V17.8C3 18.9201 3 19.4802 3.21799 19.908C3.40973 20.2843 3.71569 20.5903 4.09202 20.782C4.51984 21 5.07989 21 6.2 21Z" ${S}/>`,
  relogio: `<path d="M21 12C21 16.9706 16.9706 21 12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12Z" ${S}/><path d="M12 7L12 11.5L12 11.5196C12 11.8197 12.15 12.1 12.3998 12.2665V12.2665L15 14" ${S}/>`,
  local: `<path fill="currentColor" fill-rule="evenodd" clip-rule="evenodd" d="M12.0036 14.0035C14.4889 14.0035 16.5036 11.9887 16.5036 9.50347C16.5036 7.01819 14.4889 5.00347 12.0036 5.00347C9.51831 5.00347 7.50359 7.01819 7.50359 9.50347C7.50359 11.9887 9.51831 14.0035 12.0036 14.0035ZM12.0036 12.0071C10.6209 12.0071 9.5 10.8862 9.5 9.50347C9.5 8.12077 10.6209 6.99988 12.0036 6.99988C13.3863 6.99988 14.5072 8.12077 14.5072 9.50347C14.5072 10.8862 13.3863 12.0071 12.0036 12.0071Z"/><path fill="currentColor" fill-rule="evenodd" clip-rule="evenodd" d="M21.272 11.5818C22.5649 5.78816 18.0052 0.00354004 12 0.00354004C5.99649 0.00354004 1.43639 5.7961 2.72816 11.5825C3.72523 16.2821 7.7572 20.8465 10.1636 23.2269C11.1942 24.2463 12.8058 24.2463 13.8364 23.2269C16.2429 20.8464 20.2752 16.2816 21.272 11.5818ZM12 2.00354C16.7124 2.00354 20.3368 6.58981 19.32 11.1462C18.8316 13.3355 17.7359 15.3015 16.4501 17.119C15.1064 19.0184 13.5829 20.6644 12.4299 21.805C12.1786 22.0536 11.8214 22.0536 11.5701 21.805C10.4171 20.6645 8.89379 19.0186 7.55009 17.1193C6.26419 15.3017 5.16886 13.3361 4.68011 11.1467C3.66438 6.59682 7.29012 2.00354 12 2.00354Z"/>`,
  pessoas: `<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" ${S}/><circle cx="9" cy="7" r="4" ${S}/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" ${S}/>`,
  info: `<circle cx="12" cy="12" r="9" ${S}/><path d="M12 16v-4M12 8h.01" ${S}/>`,
  estrela: `<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" ${S}/>`,
  telefone: `<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" ${S}/>`,
  email: `<rect x="2" y="4" width="20" height="16" rx="2" ${S}/><path d="m22 7-10 6L2 7" ${S}/>`,
};

function svg(interno, viewBox, extra) {
  const t = document.createElement("template");
  t.innerHTML = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" ${extra || ""}>${interno}</svg>`;
  return t.content.firstChild;
}

function icone(nome) {
  return svg(ICONES[nome] || ICONES.info, "0 0 24 24", 'fill="none"');
}

const LOGO_PADRAO = `<path d="M310.039,455.366c-3.9,0-7.798-0.08-11.692-0.242c-45.707-1.895-89.202-14.36-129.273-37.049 c-31.671-17.932-58.945-41.001-81.41-68.745c-32.397,16.057-61.362,39.042-85.001,68.057C51.769,477.66,123.799,512,202.005,512 c63.386,0,122.711-22.562,169.066-63.202C351.012,453.135,330.506,455.366,310.039,455.366z"/><path d="M295.566,390.201c-38.839-24.169-70.547-56.444-94.24-95.932c-18.726-31.209-31.094-64.721-36.975-99.931 c-36.103-1.989-72.63,3.743-107.499,17.344c13.036,76.642,58.799,142.013,126.855,180.545 c55.153,31.227,117.884,40.823,178.24,28.304C338.631,413.257,316.236,403.062,295.566,390.201z"/><path d="M325.138,332.333c-21.892-40.168-33.581-83.877-34.745-129.912c-0.919-36.384,4.829-71.641,17.062-105.179 c-30.438-19.518-65.048-32.528-102.093-37.87c-26.417,73.121-18.801,152.552,21.439,219.613 c32.608,54.345,82.47,93.604,141.16,112.446C351.253,373.613,336.787,353.707,325.138,332.333z"/><path d="M509.253,196.891C507.279,118.708,471.13,47.569,409.636,0c-59.012,50.614-91.522,123.488-89.546,201.671 c1.8,71.276,32.014,136.689,83.932,183.734V240.646c0-8.203,6.651-14.853,14.853-14.853c8.202,0,14.853,6.65,14.853,14.853v144.95 C483.823,335.891,511.065,268.633,509.253,196.891z"/>`;

function logoPadrao() {
  return svg(LOGO_PADRAO, "0 0 512 512", 'class="logo" fill="#ffae00" stroke="#ffae00"');
}

// ---------------------------------------------------------------------------
// Desenho de cada tipo de seção
// ---------------------------------------------------------------------------

function imagem(src, alt, classe) {
  const s = srcSegura(src);
  return s ? h("img", { class: classe, src: s, alt: alt || "", loading: "lazy" }) : null;
}

function botao(texto, link, estilo) {
  if (!texto) return null;
  const e = ["mciencia", "secundario"].includes(estilo) ? estilo : "mciencia";
  return h("a", { class: "btn btn-" + e, ...atributosLink(link || "#") }, texto);
}

function tituloSecao(texto) {
  return texto ? h("h2", { class: "sec-titulo" }, texto) : null;
}

function embedVideo(url) {
  const u = String(url || "").trim();
  const yt = u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/))([A-Za-z0-9_-]{11})/);
  if (yt) {
    return h("iframe", {
      src: "https://www.youtube-nocookie.com/embed/" + yt[1],
      title: "Vídeo",
      loading: "lazy",
      allow: "accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen",
      allowfullscreen: true,
    });
  }
  const src = srcSegura(u);
  if (!src) return null;
  return h("video", { controls: true, preload: "metadata" }, h("source", { src }));
}

const SETA_ANT = '<path d="M15 18l-6-6 6-6"/>';
const SETA_PROX = '<path d="M9 18l6-6-6-6"/>';

function seta(direcao, track) {
  const passo = () => {
    const c = track.querySelector(".proj-card");
    if (!c) return track.clientWidth;
    const est = getComputedStyle(track);
    const gap = parseFloat(est.columnGap || est.gap || "0") || 0;
    return c.getBoundingClientRect().width + gap;
  };
  return h(
    "button",
    {
      type: "button",
      class: "projetos-seta projetos-seta--" + (direcao < 0 ? "anterior" : "proxima"),
      "aria-label": direcao < 0 ? "Anteriores" : "Próximos",
      onclick: () => track.scrollBy({ left: direcao * passo(), behavior: "smooth" }),
    },
    svg(direcao < 0 ? SETA_ANT : SETA_PROX, "0 0 24 24", 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"')
  );
}

function cardEmCarrossel(i) {
  const interno = [
    imagem(i.imagem, "", "proj-card__imagem"),
    h("div", { class: "proj-card__corpo" }, h("h3", { class: "proj-card__titulo" }, i.titulo || ""), i.descricao ? h("p", { class: "proj-card__descricao quebra" }, i.descricao) : null),
  ];
  return i.link ? h("a", { class: "proj-card", ...atributosLink(i.link) }, interno) : h("div", { class: "proj-card" }, interno);
}

function linhaDeProjeto(i) {
  return h(
    "div",
    { class: "projeto-linha" },
    imagem(i.imagem, i.titulo, "") ? h("div", { class: "projeto-imagem" }, imagem(i.imagem, i.titulo, "")) : null,
    h(
      "div",
      { class: "projeto-texto" },
      h("h2", {}, i.titulo || ""),
      i.descricao ? h("p", {}, i.descricao) : null,
      i.link ? h("a", { class: "projeto-link", ...atributosLink(i.link) }, i.textoLink || "Ver projeto") : null
    )
  );
}

export const DESENHOS = {
  titulo: (d) => h("section", { class: "secao-titulo" }, h("h1", { class: "titulo" }, d.texto || "")),

  hero: (d) => {
    const botoes = [botao(d.b1Texto, d.b1Link, d.b1Estilo), botao(d.b2Texto, d.b2Link, d.b2Estilo)].filter(Boolean);
    const img = imagem(d.imagem, d.titulo, "");
    return h(
      "section",
      { class: "hero" },
      h(
        "div",
        { class: "interno" },
        h(
          "div",
          { class: "hero-texto" },
          d.etiqueta ? h("span", {}, d.etiqueta) : null,
          d.titulo ? h("h1", {}, d.titulo) : null,
          d.texto ? h("p", { class: "quebra" }, d.texto) : null,
          botoes.length ? h("div", { class: "interacao" }, botoes) : null
        ),
        img ? h("div", { class: "hero-art" }, img) : null
      )
    );
  },

  info: (d, itens) =>
    h(
      "section",
      { class: "crono" },
      h(
        "div",
        { class: "interno" },
        h(
          "div",
          { class: "i-crono" },
          itens.map((i) =>
            h(
              "div",
              { class: "crono-content" },
              icone(i.icone),
              h(
                "span",
                {},
                h(
                  "p",
                  {},
                  String(i.linhas || "")
                    .split("\n")
                    .filter((l) => l.trim())
                    .map((l) => h("b", {}, l.trim())),
                  i.rotulo ? h("small", {}, i.rotulo) : null
                )
              )
            )
          )
        )
      )
    ),

  destaque: (d) => {
    const img = imagem(d.imagem, d.titulo, "");
    const temBotao = d.botaoTexto && d.botaoLink;
    return h(
      "section",
      { class: "hero-3011" },
      h(
        "div",
        { class: "interno" },
        h(
          "div",
          { class: "container-3011" + (d.ladoImagem === "direita" ? " inverso" : "") },
          img ? h("div", { class: "art-3011" }, img) : null,
          h(
            "div",
            { class: "text-3011" },
            d.titulo ? h("h1", {}, d.titulo) : null,
            rich(d.texto),
            temBotao ? h("a", { class: "btn btn-3011", ...atributosLink(d.botaoLink) }, d.botaoTexto) : null
          )
        )
      )
    );
  },

  texto: (d) => {
    const img = imagem(d.imagem, d.titulo, "");
    return h(
      "section",
      { class: "hero-mc" + (d.ladoImagem === "esquerda" ? " inverso" : "") },
      h("div", { class: "interno" }, h("div", { class: "mc-texto" + (img ? "" : " largo") }, d.titulo ? h("h2", {}, d.titulo) : null, rich(d.conteudo)), img ? h("div", { class: "mc-art" }, img) : null)
    );
  },

  cards: (d, itens) => {
    const layout = d.layout || "carrossel";
    const vazio = h("p", { class: "proj-vazio" }, "Novidades em breve.");

    if (layout === "linhas" || layout === "linhas-alt") {
      return h("section", { class: "projetos-lista" + (layout === "linhas-alt" ? " alternado" : "") }, tituloSecao(d.titulo), itens.length ? itens.map(linhaDeProjeto) : vazio);
    }
    if (layout === "grade") {
      return h("section", { class: "projetos" }, tituloSecao(d.titulo), h("div", { class: "cards-grade" }, itens.length ? itens.map(cardEmCarrossel) : vazio));
    }
    const track = h("div", { class: "projetos-track" }, itens.length ? itens.map(cardEmCarrossel) : vazio);
    return h("section", { class: "projetos" }, tituloSecao(d.titulo), h("div", { class: "projetos-carrossel" }, seta(-1, track), track, seta(1, track)));
  },

  galeria: (d, itens) => {
    const img = h("img", { alt: "" });
    const legenda = h("p");
    const caixa = h("dialog", { class: "galeria-lightbox", onclick: () => caixa.close() }, img, legenda);
    const abrir = (f) => {
      img.src = srcSegura(f.imagem);
      img.alt = f.legenda || "";
      legenda.textContent = f.legenda || "";
      caixa.showModal();
    };
    return h(
      "section",
      { class: "galeria" },
      tituloSecao(d.titulo),
      h(
        "div",
        { class: "galeria-grid" },
        itens.length
          ? itens.map((f) => h("button", { type: "button", class: "galeria-item", onclick: () => abrir(f) }, imagem(f.imagem, f.legenda, "")))
          : h("p", { class: "galeria-vazia" }, "Novas fotos em breve.")
      ),
      caixa
    );
  },

  blocos: (d, itens) =>
    h(
      "section",
      { class: "projeto-mc" },
      h("div", { class: "interno pjmc" }, d.titulo ? h("h1", {}, d.titulo) : null, itens.map((i) => h("div", { class: "pj" }, i.titulo ? h("h1", {}, i.titulo) : null, rich(i.texto))))
    ),

  videos: (d, itens) =>
    h(
      "section",
      { class: "vdbox" },
      d.titulo ? h("h2", { class: "sec-titulo" }, d.titulo) : null,
      h(
        "div",
        { class: "interno" },
        itens.map((i) => {
          const v = embedVideo(i.url);
          return v ? h("div", { class: "vd" }, i.titulo ? h("p", {}, i.titulo) : null, v) : null;
        })
      )
    ),
};

/** Desenha uma seção. Devolve null se o tipo for desconhecido. */
export function renderSecao(secao, itens) {
  const fn = DESENHOS[secao.tipo];
  if (!fn) return null;
  const no = fn(secao.dados || {}, (itens || []).map((i) => i.dados || {}), secao);
  const ancora = limparAncora((secao.dados || {}).ancora);
  if (no && ancora) no.id = ancora;
  return no;
}

// ---------------------------------------------------------------------------
// Cabeçalho, rodapé e aparência do site
// ---------------------------------------------------------------------------

export function montarCabecalho(header, config, paginas, atual) {
  const logo = srcSegura(config.logo) ? h("img", { class: "logo-img", src: srcSegura(config.logo), alt: "" }) : logoPadrao();

  const links = paginas
    .filter((p) => p.noMenu !== false && p.publicada !== false)
    .sort(porOrdem)
    .map((p) => ({ rotulo: p.tituloMenu || p.titulo, href: urlPagina(p), ativo: !!atual && p.id === atual.id }))
    .concat((config.menuExtra || []).filter((l) => l && l.rotulo && l.url).map((l) => ({ rotulo: l.rotulo, href: l.url, ativo: false })));

  header.replaceChildren(
    h(
      "div",
      { class: "interno" },
      h("a", { class: "marca", href: "index.html" }, logo, h("span", {}, config.nome || "", config.subtitulo ? h("small", {}, config.subtitulo) : null)),
      h("nav", { class: "navigation" }, links.map((l) => h("a", { class: l.ativo ? "active" : "", ...atributosLink(l.href) }, l.rotulo)))
    )
  );
}

export function montarRodape(footer, config) {
  const linhas = Array.isArray(config.rodape) ? config.rodape : String(config.rodape || "").split("\n");
  footer.replaceChildren(
    h("div", { class: "interno" }, h("ul", {}, linhas.filter((l) => String(l).trim()).map((l) => h("li", {}, l)))),
    config.credito ? h("p", {}, h("small", {}, config.credito)) : null
  );
}

const COR_OK = /^#[0-9a-f]{6}$/i;

/** Aplica as cores escolhidas no painel (se houver). */
export function aplicarConfig(config) {
  const cores = config.cores || {};
  const raiz = document.documentElement.style;
  const mapa = { principal: "--principal", principal2: "--principal-2", principal3: "--principal-3", destaque: "--destaque" };
  Object.entries(mapa).forEach(([k, v]) => {
    if (COR_OK.test(cores[k] || "")) raiz.setProperty(v, cores[k]);
    else raiz.removeProperty(v);
  });
  if (COR_OK.test(cores.destaque || "")) {
    raiz.setProperty("--destaque-hover", `color-mix(in srgb, ${cores.destaque} 55%, white)`);
    raiz.setProperty("--bg-destaque", `color-mix(in srgb, ${cores.destaque} 78%, black)`);
  } else {
    raiz.removeProperty("--destaque-hover");
    raiz.removeProperty("--bg-destaque");
  }
}
