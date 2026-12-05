// admin.js
// Painel de administração: cria, edita, reordena e exclui páginas, seções, cards, fotos,
// textos, menu, rodapé e cores. Tudo é gravado no Firebase (Firestore).
//
// Modelo de dados:
//   config/site        → nome, logo, cores, menu extra, rodapé
//   paginas/{id}       → título, endereço (slug), menu, fundo, ordem…
//   secoes/{id}        → pertence a uma página (paginaId); tem tipo, ordem e dados
//   itens/{id}         → pertence a uma seção (secaoId): cards, fotos, blocos, vídeos…

import { auth, db } from "./firebase-init.js";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-auth.js";
import {
  collection,
  doc,
  addDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  where,
  getDocs,
  serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import { TIPOS, ORDEM_TIPOS, FUNDOS, CAMPO_ANCORA, dadosPadrao } from "./tipos.js";
import { h, porOrdem, limparRich, sanitizarRich, srcSegura, urlPagina } from "./render.js";
import { importarConteudoAtual, gravarEmLotes } from "./importar.js";

const $ = (s, r = document) => r.querySelector(s);

const estado = {
  config: {},
  paginas: [],
  paginaId: null,
  secoes: [],
  itens: [],
  cancelar: [],
  ouvintes: new Set(), // quem quer ser avisado quando os itens mudam (janela de edição de seção)
  iniciado: false,
};

const avisar = () => estado.ouvintes.forEach((f) => f());
const paginaAtual = () => estado.paginas.find((p) => p.id === estado.paginaId) || null;
const proximaOrdem = (lista) => Math.max(0, ...lista.map((x) => x.ordem || 0)) + 10;

async function seguro(fn) {
  try {
    return await fn();
  } catch (e) {
    console.error(e);
    alert("Não foi possível concluir a ação.\n\n" + (e && e.message ? e.message : e));
  }
}

// ---------------------------------------------------------------------------
// Botões e janelas
// ---------------------------------------------------------------------------

function btn(rotulo, aoClicar, classe = "", desativado = false, titulo = "") {
  return h("button", { type: "button", class: ("btn " + classe).trim(), onclick: aoClicar, disabled: desativado, title: titulo || null }, rotulo);
}

/**
 * Abre uma janela. acoes: [{ rotulo, classe, acao }]
 * Se "acao" devolver false, a janela continua aberta; se lançar erro, mostra a mensagem.
 */
function dialogo({ titulo, corpo, acoes = [], largo = false, aoFechar }) {
  const d = h("dialog", { class: "dlg" + (largo ? " largo" : "") });
  const erro = h("p", { class: "erro dlg-erro" });
  const botoes = acoes.map((a) => {
    const b = h("button", { type: "button", class: a.classe || "btn" }, a.rotulo);
    b.addEventListener("click", async () => {
      erro.textContent = "";
      if (!a.acao) return d.close();
      b.disabled = true;
      try {
        const r = await a.acao(d);
        if (r !== false) d.close();
      } catch (e) {
        console.error(e);
        erro.textContent = e && e.message ? e.message : "Não foi possível concluir.";
      } finally {
        b.disabled = false;
      }
    });
    return b;
  });

  d.append(
    h("div", { class: "dlg-topo" }, h("h2", {}, titulo), h("button", { type: "button", class: "dlg-x", "aria-label": "Fechar", onclick: () => d.close() }, "×")),
    h("div", { class: "dlg-corpo" }, corpo),
    h("div", { class: "dlg-rodape" }, erro, h("div", { class: "dlg-botoes" }, botoes))
  );
  d.addEventListener("close", () => {
    if (aoFechar) aoFechar();
    d.remove();
  });
  document.body.append(d);
  d.showModal();
  return d;
}

// ---------------------------------------------------------------------------
// Imagens: escolher arquivo, reduzir e guardar dentro do próprio documento
// (o Firestore aceita ~1 MB por documento, então a imagem é redimensionada e comprimida)
// ---------------------------------------------------------------------------

function carregarImagem(arquivo) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Não foi possível abrir este arquivo como imagem."));
    };
    img.src = url;
  });
}

async function comprimirImagem(arquivo, { transparente = false, limite = 750000 } = {}) {
  const img = await carregarImagem(arquivo);
  let maxLado = 1600;
  let qualidade = 0.85;
  for (let tentativa = 0; tentativa < 12; tentativa++) {
    const escala = Math.min(1, maxLado / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * escala));
    canvas.height = Math.max(1, Math.round(img.height * escala));
    const ctx = canvas.getContext("2d");
    if (!transparente) {
      ctx.fillStyle = "#ffffff"; // fundo branco para PNGs com transparência virarem JPEG
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = transparente ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", qualidade);
    if (dataUrl.length <= limite) return dataUrl;
    qualidade = Math.max(0.45, qualidade - 0.07);
    maxLado = Math.round(maxLado * 0.85);
  }
  throw new Error("Não foi possível reduzir a imagem o suficiente. Tente uma imagem menor.");
}

// ---------------------------------------------------------------------------
// Campos de formulário
// ---------------------------------------------------------------------------

function campoImagem(valor, { transparente = false } = {}) {
  let atual = valor || "";
  const previa = h("div", { class: "img-previa" });
  const url = h("input", { type: "text" });
  const arquivo = h("input", { type: "file", accept: "image/*", hidden: true });
  const status = h("span", { class: "img-status" });

  const desenharPrevia = () => {
    const s = srcSegura(atual);
    previa.replaceChildren(s ? h("img", { src: s, alt: "" }) : h("span", {}, "Sem imagem"));
  };
  const sincronizarTexto = () => {
    const enviada = atual.startsWith("data:");
    url.value = enviada ? "" : atual;
    url.placeholder = enviada ? "Imagem enviada do computador" : "…ou cole o endereço da imagem (https://… ou img/foto.jpg)";
  };

  url.addEventListener("input", () => {
    atual = url.value.trim();
    desenharPrevia();
  });
  arquivo.addEventListener("change", async () => {
    const f = arquivo.files[0];
    if (!f) return;
    status.textContent = "Processando imagem…";
    try {
      atual = await comprimirImagem(f, { transparente });
      status.textContent = "";
    } catch (e) {
      status.textContent = e.message;
    }
    arquivo.value = "";
    desenharPrevia();
    sincronizarTexto();
  });

  desenharPrevia();
  sincronizarTexto();

  const no = h(
    "div",
    { class: "campo-imagem" },
    previa,
    h(
      "div",
      { class: "img-controles" },
      h("div", { class: "img-botoes" }, btn("Enviar do computador", () => arquivo.click()), btn("Remover", () => { atual = ""; desenharPrevia(); sincronizarTexto(); }, "perigo")),
      url,
      status,
      arquivo
    )
  );
  return { no, ler: () => atual };
}

function editorRico(valor) {
  const area = h("div", { class: "rt-area", contenteditable: "true", role: "textbox", "aria-multiline": "true" });
  area.innerHTML = sanitizarRich(valor || "");

  const cmd = (c, arg) => {
    area.focus();
    document.execCommand(c, false, arg || null);
  };
  const botao = (rotulo, titulo, fn, classe = "") =>
    h("button", { type: "button", class: "rt-btn " + classe, title: titulo, onmousedown: (e) => e.preventDefault(), onclick: fn }, rotulo);

  const barra = h(
    "div",
    { class: "rt-barra" },
    botao("N", "Negrito", () => cmd("bold"), "negrito"),
    botao("I", "Itálico", () => cmd("italic"), "italico"),
    botao("• Lista", "Lista com marcadores", () => cmd("insertUnorderedList")),
    botao("1. Lista", "Lista numerada", () => cmd("insertOrderedList")),
    botao("Subtítulo", "Alternar subtítulo", () => {
      area.focus();
      const atual = String(document.queryCommandValue("formatBlock") || "").toLowerCase();
      document.execCommand("formatBlock", false, /h3/.test(atual) ? "p" : "h3");
    }),
    botao("Link", "Selecione um texto e clique para criar um link", () => {
      const sel = window.getSelection();
      if (!sel.rangeCount || !area.contains(sel.getRangeAt(0).commonAncestorContainer) || sel.isCollapsed) {
        alert("Selecione primeiro o texto que deve virar link.");
        return;
      }
      const faixa = sel.getRangeAt(0);
      const endereco = prompt("Endereço do link (https://…):", "https://");
      sel.removeAllRanges();
      sel.addRange(faixa);
      if (endereco && endereco.trim()) cmd("createLink", endereco.trim());
    }),
    botao("Sem link", "Remover link", () => cmd("unlink")),
    botao("Limpar", "Remover formatação", () => cmd("removeFormat"))
  );

  // Colar sempre como texto simples, para não trazer formatação estranha do Word/sites
  area.addEventListener("paste", (e) => {
    e.preventDefault();
    const texto = (e.clipboardData || window.clipboardData).getData("text/plain");
    document.execCommand("insertText", false, texto);
  });

  return { no: h("div", { class: "rt-editor" }, barra, area), ler: () => limparRich(area.innerHTML) };
}

function slugify(texto) {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Monta um formulário a partir da lista de campos (veja tipos.js).
 * Devolve { no, ler() } — ler() devolve o objeto com os valores (ou lança erro se faltar algo obrigatório).
 */
function construirCampos(campos, valores = {}) {
  const leitores = [];
  const no = h("div", { class: "campos" });

  campos.forEach((c) => {
    const id = "f" + Math.random().toString(36).slice(2, 9);
    const v = valores[c.k];
    let controle;
    let ler;
    let rotuloSimples = true;

    switch (c.t) {
      case "areatexto": {
        const e = h("textarea", { id, rows: 4 });
        e.value = v ?? "";
        controle = e;
        ler = () => e.value.trim();
        break;
      }
      case "rich": {
        const r = editorRico(v);
        controle = r.no;
        ler = r.ler;
        rotuloSimples = false;
        break;
      }
      case "imagem": {
        const r = campoImagem(v, { transparente: !!c.transparente });
        controle = r.no;
        ler = r.ler;
        rotuloSimples = false;
        break;
      }
      case "select": {
        const e = h("select", { id }, c.opcoes.map(([val, rot]) => h("option", { value: val }, rot)));
        e.value = v ?? c.padrao ?? c.opcoes[0][0];
        controle = e;
        ler = () => e.value;
        break;
      }
      case "bool": {
        const e = h("input", { type: "checkbox", id });
        e.checked = v === undefined ? (c.padrao ?? true) : !!v;
        controle = e;
        ler = () => e.checked;
        break;
      }
      case "link": {
        const e = h("input", { type: "text", id, placeholder: "https://… ou escolha uma página ao lado" });
        e.value = v ?? "";
        const sel = h(
          "select",
          { class: "link-pagina", "aria-label": "Escolher uma página do site", onchange: () => { if (sel.value) e.value = sel.value; sel.value = ""; } },
          h("option", { value: "" }, "Escolher página…"),
          estado.paginas.map((p) => h("option", { value: urlPagina(p) }, p.titulo))
        );
        controle = h("div", { class: "link-campo" }, e, sel);
        ler = () => e.value.trim();
        break;
      }
      case "cor": {
        let atual = v || "";
        const e = h("input", { type: "color", id });
        e.value = atual || c.padrao;
        e.addEventListener("input", () => (atual = e.value));
        controle = h("div", { class: "cor-campo" }, e, btn("Voltar ao padrão", () => { atual = ""; e.value = c.padrao; }, "pequeno"));
        ler = () => atual;
        break;
      }
      case "links": {
        const lista = h("div", { class: "links-lista" });
        const adicionar = (l = {}) => {
          const rot = h("input", { type: "text", placeholder: "Nome no menu" });
          const url = h("input", { type: "text", placeholder: "Endereço (ex.: index.html#galeria)" });
          rot.value = l.rotulo || "";
          url.value = l.url || "";
          const linha = h("div", { class: "link-linha" }, rot, url, btn("×", () => linha.remove(), "pequeno perigo", false, "Remover"));
          lista.append(linha);
        };
        (Array.isArray(v) ? v : []).forEach(adicionar);
        controle = h("div", {}, lista, btn("+ Adicionar link", () => adicionar(), "pequeno"));
        ler = () =>
          Array.from(lista.children)
            .map((li) => ({ rotulo: li.children[0].value.trim(), url: li.children[1].value.trim() }))
            .filter((x) => x.rotulo && x.url);
        rotuloSimples = false;
        break;
      }
      default: {
        const e = h("input", { type: "text", id, maxlength: c.max || 300 });
        e.value = v ?? "";
        controle = e;
        ler = () => e.value.trim();
      }
    }

    const rotulo = (rotuloSimples ? h("label", { for: id }) : h("div", { class: "rotulo" }));
    rotulo.append(c.r);
    if (c.req) rotulo.append(h("span", { class: "obrig" }, " *"));

    no.append(
      h(
        "div",
        { class: "campo" + (c.t === "bool" ? " campo-bool" : "") },
        c.t === "bool" ? [controle, rotulo] : [rotulo, controle],
        c.ajuda ? h("small", { class: "ajuda" }, c.ajuda) : null
      )
    );
    leitores.push({ campo: c, ler });
  });

  return {
    no,
    ler() {
      const saida = {};
      leitores.forEach(({ campo, ler }) => {
        const valor = ler();
        const vazio = valor === "" || valor === null || valor === undefined;
        if (campo.req && vazio) throw new Error("Preencha o campo: " + campo.r);
        saida[campo.k] = vazio && campo.t !== "bool" ? "" : valor;
      });
      return saida;
    },
  };
}

// ---------------------------------------------------------------------------
// Operações no banco
// ---------------------------------------------------------------------------

async function moverItem(lista, indice, delta, colecao) {
  const j = indice + delta;
  if (j < 0 || j >= lista.length) return;
  const nova = lista.slice();
  [nova[indice], nova[j]] = [nova[j], nova[indice]];
  const ops = [];
  nova.forEach((x, i) => {
    const ordem = (i + 1) * 10;
    if (x.ordem !== ordem) ops.push({ acao: "update", ref: doc(db, colecao, x.id), dados: { ordem } });
  });
  await gravarEmLotes(db, ops);
}

async function excluirSecao(s) {
  const def = TIPOS[s.tipo];
  if (!confirm(`Excluir esta seção (${def ? def.nome : s.tipo}) e todos os itens dela?\n\nEssa ação não pode ser desfeita.`)) return;
  await seguro(async () => {
    const ops = estado.itens.filter((i) => i.secaoId === s.id).map((i) => ({ acao: "delete", ref: doc(db, "itens", i.id) }));
    ops.push({ acao: "delete", ref: doc(db, "secoes", s.id) });
    await gravarEmLotes(db, ops);
  });
}

async function duplicarSecao(s) {
  await seguro(async () => {
    const ref = doc(collection(db, "secoes"));
    const ops = [
      {
        ref,
        dados: { paginaId: s.paginaId, ordem: proximaOrdem(estado.secoes), tipo: s.tipo, visivel: s.visivel !== false, dados: { ...(s.dados || {}), ancora: "" }, criadoEm: serverTimestamp() },
      },
    ];
    estado.itens
      .filter((i) => i.secaoId === s.id)
      .forEach((i) => ops.push({ ref: doc(collection(db, "itens")), dados: { paginaId: i.paginaId, secaoId: ref.id, ordem: i.ordem, dados: i.dados, criadoEm: serverTimestamp() } }));
    await gravarEmLotes(db, ops);
  });
}

async function excluirItem(it) {
  if (!confirm("Excluir este item? Essa ação não pode ser desfeita.")) return;
  await seguro(() => gravarEmLotes(db, [{ acao: "delete", ref: doc(db, "itens", it.id) }]));
}

async function excluirPagina(pg) {
  if (!confirm(`Excluir a página "${pg.titulo}" com todas as seções, cards e fotos dela?\n\nEssa ação não pode ser desfeita.`)) return;
  await seguro(async () => {
    const [secs, its] = await Promise.all([
      getDocs(query(collection(db, "secoes"), where("paginaId", "==", pg.id))),
      getDocs(query(collection(db, "itens"), where("paginaId", "==", pg.id))),
    ]);
    const ops = [...its.docs, ...secs.docs].map((d) => ({ acao: "delete", ref: d.ref }));
    ops.push({ acao: "delete", ref: doc(db, "paginas", pg.id) });
    await gravarEmLotes(db, ops);
  });
}

// ---------------------------------------------------------------------------
// Janela: página (criar / editar)
// ---------------------------------------------------------------------------

function abrirPagina(pg) {
  const dados = pg
    ? { ...pg }
    : { titulo: "", slug: "", tituloMenu: "", noMenu: true, publicada: true, fundo: "padrao", tituloAba: "" };

  const form = construirCampos(
    [
      { k: "titulo", r: "Título da página", t: "texto", req: true },
      {
        k: "slug",
        r: "Endereço da página",
        t: "texto",
        ajuda: 'Só letras minúsculas, números e hífen. Ex.: "noticias" gera index.html?p=noticias. Deixe vazio para criar a partir do título. A página com endereço "inicio" é a principal.',
      },
      { k: "tituloMenu", r: "Nome no menu (se vazio, usa o título)", t: "texto" },
      { k: "noMenu", r: "Mostrar esta página no menu do site", t: "bool" },
      { k: "publicada", r: "Página publicada (visível para os visitantes)", t: "bool" },
      { k: "fundo", r: "Cor de fundo da página", t: "select", opcoes: FUNDOS },
      { k: "tituloAba", r: "Título da aba do navegador (opcional)", t: "texto" },
    ],
    dados
  );

  dialogo({
    titulo: pg ? "Configurações da página" : "Nova página",
    corpo: form.no,
    acoes: [
      { rotulo: "Cancelar" },
      {
        rotulo: pg ? "Salvar" : "Criar página",
        classe: "btn primario",
        acao: async () => {
          const v = form.ler();
          v.slug = slugify(v.slug || v.titulo);
          if (!v.slug) throw new Error("Não foi possível gerar o endereço da página. Digite um endereço com letras ou números.");
          if (estado.paginas.some((p) => p.slug === v.slug && (!pg || p.id !== pg.id))) throw new Error('Já existe uma página com o endereço "' + v.slug + '". Escolha outro.');
          if (pg && pg.slug !== v.slug && !confirm("Mudar o endereço faz os links antigos para esta página pararem de funcionar. Continuar?")) return false;

          if (pg) {
            await updateDoc(doc(db, "paginas", pg.id), v);
          } else {
            const ref = await addDoc(collection(db, "paginas"), { ...v, ordem: proximaOrdem(estado.paginas), criadoEm: serverTimestamp() });
            setTimeout(() => selecionarPagina(ref.id), 0);
          }
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Janela: configurações gerais (nome, logo, cores, menu, rodapé)
// ---------------------------------------------------------------------------

function abrirConfig() {
  const c = estado.config || {};
  const cores = c.cores || {};
  const valores = {
    nome: c.nome ?? "",
    subtitulo: c.subtitulo ?? "",
    tituloAba: c.tituloAba ?? "",
    logo: c.logo ?? "",
    menuExtra: c.menuExtra || [],
    rodape: Array.isArray(c.rodape) ? c.rodape.join("\n") : c.rodape || "",
    credito: c.credito ?? "",
    cor_destaque: cores.destaque || "",
    cor_principal: cores.principal || "",
    cor_principal2: cores.principal2 || "",
    cor_principal3: cores.principal3 || "",
  };

  const form = construirCampos(
    [
      { k: "nome", r: "Nome do site (topo)", t: "texto", req: true },
      { k: "subtitulo", r: "Subtítulo (abaixo do nome)", t: "texto" },
      { k: "tituloAba", r: "Título padrão da aba do navegador", t: "texto" },
      { k: "logo", r: "Logo (se vazio, usa o ícone de folha)", t: "imagem", transparente: true },
      { k: "menuExtra", r: "Links extras no menu (depois das páginas)", t: "links", ajuda: "Use para links externos ou para uma seção, ex.: Galeria → index.html#galeria" },
      { k: "rodape", r: "Linhas do rodapé (uma por linha)", t: "areatexto" },
      { k: "credito", r: "Crédito no rodapé", t: "texto" },
      { k: "cor_destaque", r: "Cor de destaque (amarelo)", t: "cor", padrao: "#ffae00" },
      { k: "cor_principal", r: "Cor principal (verde escuro do topo e fundos)", t: "cor", padrao: "#0d2e27" },
      { k: "cor_principal2", r: "Cor secundária (verde médio)", t: "cor", padrao: "#124238" },
      { k: "cor_principal3", r: "Cor dos cartões (verde bem escuro)", t: "cor", padrao: "#071a16" },
    ],
    valores
  );

  dialogo({
    titulo: "Menu, rodapé e cores do site",
    corpo: form.no,
    largo: true,
    acoes: [
      { rotulo: "Cancelar" },
      {
        rotulo: "Salvar",
        classe: "btn primario",
        acao: async () => {
          const v = form.ler();
          await setDoc(doc(db, "config", "site"), {
            nome: v.nome,
            subtitulo: v.subtitulo,
            tituloAba: v.tituloAba,
            logo: v.logo,
            menuExtra: v.menuExtra,
            rodape: v.rodape.split("\n").map((l) => l.trim()).filter(Boolean),
            credito: v.credito,
            cores: { destaque: v.cor_destaque, principal: v.cor_principal, principal2: v.cor_principal2, principal3: v.cor_principal3 },
          });
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Janela: escolher o tipo da nova seção
// ---------------------------------------------------------------------------

function escolherTipo() {
  const corpo = h("div", { class: "tipos-grade" });
  const d = dialogo({ titulo: "Que tipo de seção você quer adicionar?", corpo, largo: true, acoes: [{ rotulo: "Cancelar" }] });
  ORDEM_TIPOS.forEach((k) => {
    const t = TIPOS[k];
    corpo.append(
      h(
        "button",
        {
          type: "button",
          class: "tipo-opcao",
          onclick: () => {
            d.close();
            abrirSecao(null, k);
          },
        },
        h("span", { class: "tipo-icone" }, t.icone),
        h("strong", {}, t.nome),
        h("small", {}, t.descricao)
      )
    );
  });
}

// ---------------------------------------------------------------------------
// Janela: seção (criar / editar) + gerenciador de itens
// ---------------------------------------------------------------------------

function abrirSecao(secao, tipoNovo) {
  const tipo = secao ? secao.tipo : tipoNovo;
  const def = TIPOS[tipo];
  if (!def) {
    alert("Este tipo de seção não existe mais: " + tipo);
    return;
  }
  const dados = secao ? { ...(secao.dados || {}) } : dadosPadrao(def.campos);
  const form = construirCampos([...def.campos, CAMPO_ANCORA], dados);

  const corpo = h("div", {}, h("p", { class: "sub" }, def.descricao), form.no);
  let parar = () => {};
  if (secao && def.itens) {
    const g = gerenciadorItens(secao, def);
    corpo.append(g.no);
    parar = g.parar;
  }

  const acoes = secao
    ? [
        { rotulo: "Fechar" },
        {
          rotulo: "Salvar alterações",
          classe: "btn primario",
          acao: async () => {
            await updateDoc(doc(db, "secoes", secao.id), { dados: form.ler() });
          },
        },
      ]
    : [
        { rotulo: "Cancelar" },
        {
          rotulo: def.itens ? "Criar e adicionar itens" : "Criar seção",
          classe: "btn primario",
          acao: async () => {
            const v = form.ler();
            const paginaId = estado.paginaId;
            const ref = await addDoc(collection(db, "secoes"), { paginaId, ordem: proximaOrdem(estado.secoes), tipo, visivel: true, dados: v, criadoEm: serverTimestamp() });
            if (def.itens) setTimeout(() => abrirSecao({ id: ref.id, paginaId, tipo, dados: v, visivel: true }), 0);
          },
        },
      ];

  dialogo({ titulo: (secao ? "Editar: " : "Nova seção: ") + def.nome, corpo, acoes, largo: true, aoFechar: parar });
}

function gerenciadorItens(secao, def) {
  const cfg = def.itens;
  const titulo = h("h3", {});
  const lista = h("div", { class: "itens-lista" });
  const status = h("span", { class: "img-status" });

  const meusItens = () => estado.itens.filter((i) => i.secaoId === secao.id).sort(porOrdem);

  const linha = (it, i, todos) => {
    const d = it.dados || {};
    const src = srcSegura(d.imagem);
    return h(
      "div",
      { class: "item-linha" },
      src ? h("img", { src, alt: "" }) : h("span", { class: "sem-img" }, "—"),
      h("span", { class: "item-resumo" }, cfg.resumo(d)),
      h(
        "span",
        { class: "item-acoes" },
        btn("↑", () => seguro(() => moverItem(todos, i, -1, "itens")), "pequeno", i === 0, "Mover para cima"),
        btn("↓", () => seguro(() => moverItem(todos, i, 1, "itens")), "pequeno", i === todos.length - 1, "Mover para baixo"),
        btn("Editar", () => abrirItem(secao, def, it), "pequeno"),
        btn("Excluir", () => excluirItem(it), "pequeno perigo")
      )
    );
  };

  const desenhar = () => {
    const todos = meusItens();
    titulo.textContent = `Itens desta seção (${todos.length})`;
    lista.replaceChildren(...(todos.length ? todos.map((it, i) => linha(it, i, todos)) : [h("p", { class: "vazio" }, "Nenhum item ainda. Clique em adicionar.")]));
  };

  const barra = h("div", { class: "itens-barra" }, btn("+ Adicionar " + cfg.nome, () => abrirItem(secao, def, null), "primario"));

  // Galeria: enviar várias fotos de uma vez
  if (secao.tipo === "galeria") {
    const arquivos = h("input", { type: "file", accept: "image/*", multiple: true, hidden: true });
    arquivos.addEventListener("change", async () => {
      const fotos = Array.from(arquivos.files);
      arquivos.value = "";
      let enviadas = 0;
      for (const f of fotos) {
        status.textContent = `Enviando foto ${enviadas + 1} de ${fotos.length}…`;
        try {
          const imagem = await comprimirImagem(f);
          await addDoc(collection(db, "itens"), {
            paginaId: secao.paginaId || estado.paginaId,
            secaoId: secao.id,
            ordem: Date.now(), // vai para o fim; depois dá para reordenar
            dados: { imagem, legenda: "" },
            criadoEm: serverTimestamp(),
          });
          enviadas++;
        } catch (e) {
          console.error(e);
          status.textContent = `Não foi possível enviar "${f.name}": ${e.message}`;
          return;
        }
      }
      status.textContent = `${enviadas} foto(s) enviada(s).`;
    });
    barra.append(btn("Enviar várias fotos", () => arquivos.click()), arquivos);
  }
  barra.append(status);

  estado.ouvintes.add(desenhar);
  desenhar();
  return { no: h("div", { class: "itens" }, h("hr"), titulo, barra, lista), parar: () => estado.ouvintes.delete(desenhar) };
}

function abrirItem(secao, def, item) {
  const cfg = def.itens;
  const dados = item ? { ...(item.dados || {}) } : dadosPadrao(cfg.campos);
  const form = construirCampos(cfg.campos, dados);
  dialogo({
    titulo: (item ? "Editar " : "Novo ") + cfg.nome,
    corpo: form.no,
    acoes: [
      { rotulo: "Cancelar" },
      {
        rotulo: "Salvar",
        classe: "btn primario",
        acao: async () => {
          const v = form.ler();
          if (item) {
            await updateDoc(doc(db, "itens", item.id), { dados: v });
          } else {
            const existentes = estado.itens.filter((i) => i.secaoId === secao.id);
            await addDoc(collection(db, "itens"), {
              paginaId: secao.paginaId || estado.paginaId,
              secaoId: secao.id,
              ordem: proximaOrdem(existentes),
              dados: v,
              criadoEm: serverTimestamp(),
            });
          }
        },
      },
    ],
  });
}

// ---------------------------------------------------------------------------
// Tela: lateral (lista de páginas)
// ---------------------------------------------------------------------------

function desenharLateral() {
  const ul = $("#lista-paginas");
  ul.replaceChildren(
    ...estado.paginas.map((p, i) =>
      h(
        "li",
        { class: p.id === estado.paginaId ? "ativa" : "" },
        h(
          "button",
          { type: "button", class: "pg-nome", onclick: () => selecionarPagina(p.id) },
          h("span", {}, p.titulo || "(sem título)"),
          p.publicada === false ? h("small", { class: "selo" }, "oculta") : null,
          p.noMenu === false ? h("small", { class: "selo" }, "fora do menu") : null
        ),
        h(
          "span",
          { class: "pg-mover" },
          btn("↑", () => seguro(() => moverItem(estado.paginas, i, -1, "paginas")), "pequeno", i === 0, "Mover para cima (muda a ordem no menu)"),
          btn("↓", () => seguro(() => moverItem(estado.paginas, i, 1, "paginas")), "pequeno", i === estado.paginas.length - 1, "Mover para baixo (muda a ordem no menu)")
        )
      )
    )
  );
}

// ---------------------------------------------------------------------------
// Tela: editor da página selecionada
// ---------------------------------------------------------------------------

function boasVindas() {
  const msg = h("p", { class: "sub" });
  const botao = btn("Importar o conteúdo atual do site", async () => {
    botao.disabled = true;
    msg.className = "sub";
    try {
      const r = await importarConteudoAtual(db, (t) => (msg.textContent = t));
      msg.textContent = `Pronto! Foram importados ${r.projetos} projeto(s) e ${r.fotos} foto(s) da galeria.`;
    } catch (e) {
      console.error(e);
      msg.className = "erro";
      msg.textContent = "Não foi possível importar: " + (e.message || e);
      botao.disabled = false;
    }
  }, "primario grande");

  return h(
    "div",
    { class: "boas-vindas" },
    h("h2", {}, "Vamos começar"),
    h("p", {}, "O site ainda não tem páginas no novo painel. Você pode importar tudo o que o site tem hoje (página inicial, projetos, Mais Ciência, galeria, menu e rodapé) e depois editar livremente, ou criar uma página do zero."),
    h("div", { class: "linha-botoes" }, botao, btn("Criar página em branco", () => abrirPagina(null), "grande")),
    msg,
    h("p", { class: "sub" }, "Os projetos e fotos que já estão cadastrados no Firebase serão copiados; nada é apagado.")
  );
}

function cartaoSecao(s, i, lista) {
  const def = TIPOS[s.tipo];
  const n = estado.itens.filter((x) => x.secaoId === s.id).length;
  const oculta = s.visivel === false;
  return h(
    "article",
    { class: "cartao-secao" + (oculta ? " oculta" : "") },
    h(
      "div",
      { class: "cs-info" },
      h("span", { class: "cs-icone" }, def ? def.icone : "?"),
      h("div", {}, h("strong", {}, def ? def.nome : "Tipo desconhecido (" + s.tipo + ")"), oculta ? h("small", { class: "selo" }, "oculta no site") : null, h("p", {}, def ? def.resumo(s.dados || {}, n) : ""))
    ),
    h(
      "div",
      { class: "cs-acoes" },
      btn("↑", () => seguro(() => moverItem(lista, i, -1, "secoes")), "pequeno", i === 0, "Mover para cima"),
      btn("↓", () => seguro(() => moverItem(lista, i, 1, "secoes")), "pequeno", i === lista.length - 1, "Mover para baixo"),
      btn("Editar", () => abrirSecao(s), "primario pequeno"),
      btn(oculta ? "Mostrar" : "Ocultar", () => seguro(() => updateDoc(doc(db, "secoes", s.id), { visivel: oculta })), "pequeno"),
      btn("Duplicar", () => duplicarSecao(s), "pequeno"),
      btn("Excluir", () => excluirSecao(s), "pequeno perigo")
    )
  );
}

function desenharEditor() {
  const alvo = $("#editor");
  if (!estado.paginas.length) {
    alvo.replaceChildren(boasVindas());
    return;
  }
  const pg = paginaAtual();
  if (!pg) {
    alvo.replaceChildren();
    return;
  }
  const endereco = urlPagina(pg);
  const secoes = estado.secoes.slice().sort(porOrdem);

  alvo.replaceChildren(
    h(
      "div",
      { class: "editor-topo" },
      h("div", {}, h("h2", {}, pg.titulo), h("p", { class: "sub" }, "Endereço: " + endereco + (pg.publicada === false ? " · página oculta para os visitantes" : ""))),
      h(
        "div",
        { class: "acoes-pagina" },
        btn("Ver página ↗", () => window.open(endereco + (pg.publicada === false ? (endereco.includes("?") ? "&" : "?") + "previa=1" : ""), "_blank")),
        btn("Configurações da página", () => abrirPagina(pg)),
        btn("Excluir página", () => excluirPagina(pg), "perigo")
      )
    ),
    secoes.length ? h("div", { class: "lista-secoes" }, secoes.map((s, i) => cartaoSecao(s, i, secoes))) : h("p", { class: "vazio" }, "Esta página ainda não tem seções."),
    btn("+ Adicionar seção", escolherTipo, "primario grande")
  );
}

// ---------------------------------------------------------------------------
// Dados em tempo real
// ---------------------------------------------------------------------------

function selecionarPagina(id) {
  if (id === estado.paginaId && estado.cancelar.length) return;
  estado.cancelar.forEach((f) => f());
  estado.cancelar = [];
  estado.paginaId = id;
  estado.secoes = [];
  estado.itens = [];
  desenharLateral();
  desenharEditor();
  if (!id) return;

  estado.cancelar.push(
    onSnapshot(
      query(collection(db, "secoes"), where("paginaId", "==", id)),
      (snap) => {
        estado.secoes = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        desenharEditor();
      },
      (e) => console.error(e)
    ),
    onSnapshot(
      query(collection(db, "itens"), where("paginaId", "==", id)),
      (snap) => {
        estado.itens = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        desenharEditor();
        avisar();
      },
      (e) => console.error(e)
    )
  );
}

function iniciarDados() {
  onSnapshot(
    collection(db, "paginas"),
    (snap) => {
      estado.paginas = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(porOrdem);
      if (!estado.paginas.some((p) => p.id === estado.paginaId)) {
        selecionarPagina(estado.paginas.length ? estado.paginas[0].id : null);
      }
      desenharLateral();
      desenharEditor();
    },
    (e) => {
      console.error(e);
      $("#editor").replaceChildren(h("p", { class: "erro" }, "Não foi possível ler os dados. Confira as regras do Firestore e se o seu e-mail está autorizado."));
    }
  );
  onSnapshot(
    doc(db, "config", "site"),
    (snap) => (estado.config = snap.exists() ? snap.data() : {}),
    (e) => console.error(e)
  );
}

// ---------------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------------

$("#form-login").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#erro-login").hidden = true;
  try {
    await signInWithEmailAndPassword(auth, $("#login-email").value.trim(), $("#login-senha").value);
  } catch (err) {
    $("#erro-login").hidden = false;
  }
});

$("#btn-sair").addEventListener("click", () => signOut(auth));
$("#btn-nova-pagina").addEventListener("click", () => abrirPagina(null));
$("#btn-config").addEventListener("click", abrirConfig);

onAuthStateChanged(auth, (usuario) => {
  $("#login-view").hidden = !!usuario;
  $("#app").hidden = !usuario;
  $("#conta-info").hidden = !usuario;
  if (usuario) {
    $("#email-usuario").textContent = usuario.email;
    if (!estado.iniciado) {
      estado.iniciado = true;
      iniciarDados();
    }
  }
});
