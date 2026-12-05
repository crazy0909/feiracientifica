// site.js
// Carrega o menu, o rodapé e a página pedida (index.html?p=nome-da-pagina) direto do Firebase,
// atualizando em tempo real quando o admin altera algo.

import { db } from "./firebase-init.js";
import { collection, doc, onSnapshot, query, where } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";
import { h, porOrdem, renderSecao, montarCabecalho, montarRodape, aplicarConfig, urlPagina } from "./render.js";

const $cabecalho = document.getElementById("header");
const $conteudo = document.getElementById("conteudo");
const $rodape = document.getElementById("rodape");

const params = new URLSearchParams(location.search);
const slugPedido = (params.get("p") || "inicio").toLowerCase();
const previa = params.has("previa"); // o painel usa isto para ver páginas ainda não publicadas

let config = {};
let paginas = [];
let paginaAtual = null;
let secoes = [];
let itens = [];
let carregouPaginas = false;
let carregouSecoes = false;
let carregouItens = false;
let rolouParaAncora = false;
let cancelarPagina = [];

function mensagem(texto, link) {
  return h("p", { class: "aviso-pagina" }, texto, link ? [" ", h("a", { href: link.href }, link.texto)] : null);
}

function escolherPagina() {
  let p = paginas.find((x) => x.slug === slugPedido);
  if (!p && slugPedido === "inicio") p = paginas.slice().sort(porOrdem)[0];
  if (p && p.publicada === false && !previa) p = null;
  return p || null;
}

function desenharMoldura() {
  montarCabecalho($cabecalho, config, paginas, paginaAtual);
  montarRodape($rodape, config);
}

function desenharConteudo() {
  if (!carregouPaginas) return;

  if (!paginas.length) {
    $conteudo.replaceChildren(mensagem("Este site ainda não tem páginas publicadas."));
    return;
  }
  if (!paginaAtual) {
    $conteudo.replaceChildren(mensagem("Página não encontrada.", { href: "index.html", texto: "Voltar ao início" }));
    return;
  }
  if (!carregouSecoes || !carregouItens) return;

  document.body.dataset.fundo = paginaAtual.fundo || "padrao";
  document.title = paginaAtual.tituloAba || config.tituloAba || paginaAtual.titulo || "";

  const porSecao = {};
  itens.slice().sort(porOrdem).forEach((i) => (porSecao[i.secaoId] = porSecao[i.secaoId] || []).push(i));

  const blocos = secoes
    .filter((s) => s.visivel !== false)
    .sort(porOrdem)
    .map((s) => {
      try {
        return renderSecao(s, porSecao[s.id] || []);
      } catch (e) {
        console.error("Erro ao desenhar a seção", s.id, e);
        return null;
      }
    })
    .filter(Boolean);

  $conteudo.replaceChildren(...blocos);

  if (!rolouParaAncora && location.hash.length > 1) {
    rolouParaAncora = true;
    const alvo = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (alvo) alvo.scrollIntoView();
  }
}

function trocarPagina(nova) {
  if (nova && paginaAtual && nova.id === paginaAtual.id) {
    paginaAtual = nova; // só mudou algum dado da página (título, fundo…)
    desenharConteudo();
    return;
  }
  cancelarPagina.forEach((f) => f());
  cancelarPagina = [];
  paginaAtual = nova;
  secoes = [];
  itens = [];
  carregouSecoes = false;
  carregouItens = false;
  if (!nova) {
    desenharConteudo();
    return;
  }
  const falha = () => $conteudo.replaceChildren(mensagem("Não foi possível carregar esta página agora."));
  cancelarPagina.push(
    onSnapshot(
      query(collection(db, "secoes"), where("paginaId", "==", nova.id)),
      (snap) => {
        secoes = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        carregouSecoes = true;
        desenharConteudo();
      },
      falha
    ),
    onSnapshot(
      query(collection(db, "itens"), where("paginaId", "==", nova.id)),
      (snap) => {
        itens = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        carregouItens = true;
        desenharConteudo();
      },
      falha
    )
  );
}

onSnapshot(
  doc(db, "config", "site"),
  (snap) => {
    config = snap.exists() ? snap.data() : {};
    aplicarConfig(config);
    desenharMoldura();
    if (carregouPaginas) desenharConteudo();
  },
  () => {}
);

onSnapshot(
  collection(db, "paginas"),
  (snap) => {
    paginas = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort(porOrdem);
    carregouPaginas = true;
    trocarPagina(escolherPagina());
    desenharMoldura();
  },
  () => $conteudo.replaceChildren(mensagem("Não foi possível carregar o site agora."))
);
