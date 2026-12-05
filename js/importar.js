// importar.js
// Cria no Firebase as páginas, seções e itens que reproduzem o site como ele era antes do painel novo,
// e copia os projetos (coleção "projetos") e as fotos (coleção "galeria") que já estavam cadastrados.
// As coleções antigas NÃO são alteradas nem apagadas.
//
// Roda uma única vez, pelo botão do painel, quando ainda não existe nenhuma página.

import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

async function lerLegado(db, nome) {
  try {
    const snap = await getDocs(query(collection(db, nome), orderBy("criadoEm", "desc")));
    return snap.docs.map((d) => d.data());
  } catch (e) {
    console.warn("Não foi possível ler a coleção antiga", nome, e);
    return [];
  }
}

function p(texto) {
  return `<p>${texto}</p>`;
}

export async function importarConteudoAtual(db, progresso = () => {}) {
  const existentes = await getDocs(collection(db, "paginas"));
  if (!existentes.empty) throw new Error("O site já tem páginas cadastradas. A importação só roda em um site vazio.");

  progresso("Lendo projetos e fotos já cadastrados…");
  const projetos = await lerLegado(db, "projetos");
  const fotos = await lerLegado(db, "galeria");

  const ops = []; // { ref, dados }
  const novo = (colecao) => doc(collection(db, colecao));
  const agora = serverTimestamp();

  const pagina = (dados) => {
    const ref = novo("paginas");
    ops.push({ ref, dados: { ...dados, criadoEm: agora } });
    return ref.id;
  };
  const secao = (paginaId, ordem, tipo, dados) => {
    const ref = novo("secoes");
    ops.push({ ref, dados: { paginaId, ordem, tipo, visivel: true, dados, criadoEm: agora } });
    return ref.id;
  };
  const item = (paginaId, secaoId, ordem, dados) => {
    const ref = novo("itens");
    ops.push({ ref, dados: { paginaId, secaoId, ordem, dados, criadoEm: agora } });
  };

  const cardsDeProjetos = (paginaId, secaoId) =>
    projetos.forEach((pr, i) =>
      item(paginaId, secaoId, (i + 1) * 10, {
        titulo: pr.titulo || "",
        descricao: pr.descricao || "",
        imagem: pr.imagemUrl || "",
        link: pr.linkUrl || "",
        textoLink: "Ver projeto",
      })
    );

  // ----- Configurações gerais do site -----
  ops.push({
    ref: doc(db, "config", "site"),
    dados: {
      nome: "Feira de Ciências",
      subtitulo: "Mufarrej",
      tituloAba: "Feira de Ciências 2026 | Mufarrej",
      logo: "",
      cores: {},
      menuExtra: [{ rotulo: "Galeria", url: "index.html#galeria" }],
      rodape: [
        "Feira Cientifica - 2026 - Amazônia",
        "EEEFM David Salomão Mufarrej",
        "Mais Ciência",
        "Av. Alm. Tamandaré, 256 - Cidade Velha, Belém - PA, 66023-300",
      ],
      credito: "Desenvolvido por: Miguel Duarte",
    },
  });

  // ----- Página: Início -----
  const inicio = pagina({ titulo: "Início", tituloMenu: "Início", slug: "inicio", ordem: 10, noMenu: true, publicada: true, fundo: "padrao" });

  secao(inicio, 10, "hero", {
    etiqueta: "Feira Cientifica 2026",
    titulo: "Pontencial tecnológico e científico da Amazônia",
    texto:
      "As turmas mostram como ciência e tecnologia podem nascer do território amazônico: da biodiversidade aos rios, da energia aos saberes de quem vive aqui.",
    imagem: "img/banner.jpeg",
    b1Texto: "Mais Ciência",
    b1Link: "index.html?p=mais-ciencia",
    b1Estilo: "mciencia",
    b2Texto: "Ver Galeria",
    b2Link: "index.html#galeria",
    b2Estilo: "secundario",
  });

  const info = secao(inicio, 20, "info", {});
  item(inicio, info, 10, { icone: "calendario", linhas: "07/10/26\n08/10/26", rotulo: "Data" });
  item(inicio, info, 20, { icone: "relogio", linhas: "18h ás 21h\n08h ás 17h30", rotulo: "Hóra" });
  item(inicio, info, 30, {
    icone: "local",
    linhas: "Av. Alm. Tamandaré, 256 - Cidade Velha, Belém - PA, 66023-300",
    rotulo: "Local",
  });

  secao(inicio, 30, "destaque", {
    titulo: "3011 - Potencial terapêutico dos insumos amazônicos",
    texto: p(
      "Os veteranos abordarão temas como a extração do óleo de andiroba, produção de garrafadas e demais insumos amazônicos além da valorização da cultura e saberes ancestrais."
    ),
    imagem: "img/feira.jpg",
    ladoImagem: "esquerda",
  });

  const carrossel = secao(inicio, 40, "cards", { titulo: "", layout: "carrossel", ancora: "projetos" });
  cardsDeProjetos(inicio, carrossel);

  const galeria = secao(inicio, 50, "galeria", { titulo: "", ancora: "galeria" });
  fotos.forEach((f, i) => item(inicio, galeria, (i + 1) * 10, { imagem: f.url || "", legenda: f.legenda || "" }));

  // ----- Página: Projetos -----
  const projetosPg = pagina({ titulo: "Projetos", tituloMenu: "Projetos", slug: "projetos", ordem: 20, noMenu: true, publicada: true, fundo: "principal2" });
  const lista = secao(projetosPg, 10, "cards", { titulo: "", layout: "linhas" });
  cardsDeProjetos(projetosPg, lista);

  // ----- Página: Mais Ciência -----
  const mc = pagina({ titulo: "Mais Ciência", tituloMenu: "Mais Ciência", slug: "mais-ciencia", ordem: 30, noMenu: false, publicada: true, fundo: "principal" });

  secao(mc, 10, "titulo", { texto: "Mais Ciência" });

  secao(mc, 20, "texto", {
    titulo: "",
    conteudo:
      "<ul>" +
      "<li>A escola David Salomão Mufarrej é uma das poucas escolas da área central de Belém que integra o projeto Mais Ciência nas Escolas do Pará.</li>" +
      "<li>O projeto tem como objetivo disseminar o conhecimento científico e a educação digital, combatendo a desinformação e fomentando carreiras tecnológicas na educação básica.</li>" +
      "<li>O Foco são alunos das escolas públicas, com o intuito de fortalecer o letramento digital e a educação científica no ensino fundamental é médio.</li>" +
      "<li>Foram selecionados 11 alunos bolsistas pelo CNPQ, que ao longo de 06 meses irão receber formação como Informática básica, robótica e eletrônica, experimentação científica, em espaço de aprendizado prático, fomentando a criatividade e o pensamento crítico.</li>" +
      "<li>O projeto integrará a Feira Científica da escola, que ocorrerá nos dias 7 e 8 de outubro de 2026.</li>" +
      "</ul>",
    imagem: "img/mcatt.png",
    ladoImagem: "direita",
  });

  const blocos = secao(mc, 30, "blocos", {
    titulo: "Invenções e inventores que moldaram o mundo das máquinas simples a era da inteligência artificial e da robótica",
  });
  [
    [
      "Máquinas Simples e a base da engenharia da Antiguidade",
      "O objetivo é mostrar como a humanidade começou a multiplicar sua própria força física criando dispositivos que ajudam o trabalho no dia a dia. O que apresentar: Sua origem e seus tipos: Alavancas, roldanas (polias), planos inclinados e rodas com eixo, cunha, parafuso. Experimento prático: Uma mini-catapulta ou um sistema de roldanas onde os visitantes conseguem levantar um objeto pesado usando pouca força",
    ],
    [
      "A redescoberta do Cosmos ( século XVI e XVII)",
      "Foca a mudança de perspectivas do geocentrismo para o heliocentrismo (Copérnico) e a lei da gravidade (Newton). E demonstra também maquetes comparativas do modelo geocêntrico e heliocêntrico. Hologram.",
    ],
    [
      "A Força do Calor – A Máquina a Vapor (século XVIII)",
      "Foca a Primeira Revolução Industrial no séc. XVIII e a transformação de energia térmica em trabalho mecânico. Demonstrar: Um modelo simples de motor a vapor funcional (feito com latas de refrigerante e outros materiais recicláveis), onde será explicado como a pressão do vapor de água move um pistão, impulsionando trens e fábricas.",
    ],
    [
      "Moldando o Mundo – O Processo de Vulcanização",
      "Foco: A evolução dos materiais necessários para o avanço industrial (vedação e pneus) e a revolução que a borracha da Amazônia causou no mundo.<br>O que demonstra: Será explicado a descoberta de Charles Goodyear, que adicionou enxofre e calor à borracha natural da Amazônia, para torná-la resistente ao frio e ao calor. Como demonstração prática e segura, fazer uma analogia usando slime ou pneu vulcanizado.",
    ],
    [
      "A Faísca da Inovação: a era da eletricidade (século XIX). – Da Eletricidade à Eletrônica",
      "Foco: A Segunda Revolução Industrial e o domínio da corrente elétrica.<br>O que demonstra: Circuitos elétricos simples (série e paralelo) acendendo lâmpadas, um eletroímã caseiro (prego, fio de cobre e pilha) ou um pequeno gerador manual. Deve ser demonstrado como a eletricidade substituiu o vapor para levar energia de forma rápida.",
    ],
    [
      "O Futuro Autônomo – Da Invenção do Computador a Era da Robótica e da Inteligência artificial",
      "Foco: A união das máquinas simples, dos materiais resistentes e da eletricidade controlada por programação.<br>O que demonstrar: Um braço robótico hidráulico feito de papelão e seringas (que usa os princípios das máquinas simples) ou um robô seguidor de linha feito com Arduino. Deve ser demonstrado que o robô moderno a evolução final de todas as estações anteriores juntas.",
    ],
  ].forEach(([titulo, texto], i) => item(mc, blocos, (i + 1) * 10, { titulo, texto: p(texto) }));

  const videos = secao(mc, 40, "videos", { titulo: "" });
  item(mc, videos, 10, { titulo: "Sapo Equilibistra", url: "img/bf.mp4" });
  item(mc, videos, 20, { titulo: "Bolinha Flutuante", url: "img/speq.mp4" });

  await gravarEmLotes(db, ops, progresso);

  return { projetos: projetos.length, fotos: fotos.length };
}

/**
 * Grava uma lista de operações em lotes seguros.
 * Cada operação: { acao: "set" (padrão) | "update" | "delete", ref, dados }
 * Um lote do Firestore aceita no máximo 500 operações e ~10 MB. As fotos ficam guardadas dentro
 * dos documentos (base64), então os lotes são divididos por quantidade E por tamanho.
 */
export async function gravarEmLotes(db, ops, progresso = () => {}) {
  const LIMITE_OPS = 400;
  const LIMITE_BYTES = 6 * 1024 * 1024;
  const lotes = [];
  let atual = [];
  let peso = 0;
  ops.forEach((o) => {
    const t = o.dados ? JSON.stringify(o.dados).length : 0;
    if (atual.length && (atual.length >= LIMITE_OPS || peso + t > LIMITE_BYTES)) {
      lotes.push(atual);
      atual = [];
      peso = 0;
    }
    atual.push(o);
    peso += t;
  });
  if (atual.length) lotes.push(atual);

  for (let i = 0; i < lotes.length; i++) {
    progresso(`Gravando… parte ${i + 1} de ${lotes.length}`);
    const lote = writeBatch(db);
    lotes[i].forEach((o) => {
      if (o.acao === "delete") lote.delete(o.ref);
      else if (o.acao === "update") lote.update(o.ref, o.dados);
      else lote.set(o.ref, o.dados);
    });
    await lote.commit();
  }
}
