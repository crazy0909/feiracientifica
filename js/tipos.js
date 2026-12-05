// tipos.js
// Descreve cada TIPO DE SEÇÃO que existe no site e quais campos o painel mostra para editá-lo.
// É usado pelo painel (admin.html) para montar os formulários e pelo site (render.js) para desenhar.
//
// Para criar um tipo novo de seção:
//   1) descreva aqui (nome, campos, itens);
//   2) crie a função de desenho em render.js (objeto DESENHOS) com o mesmo nome.
//
// Tipos de campo (t): texto | areatexto | rich | imagem | link | select | bool | cor

export const FUNDOS = [
  ["padrao", "Padrão (sem cor de fundo)"],
  ["principal", "Verde escuro"],
  ["principal2", "Verde médio"],
];

export const ICONES_OPCOES = [
  ["calendario", "Calendário"],
  ["relogio", "Relógio"],
  ["local", "Local / mapa"],
  ["pessoas", "Pessoas"],
  ["info", "Informação"],
  ["estrela", "Estrela"],
  ["telefone", "Telefone"],
  ["email", "E-mail"],
];

const ESTILOS_BOTAO = [
  ["mciencia", "Amarelo (destaque)"],
  ["secundario", "Contorno branco"],
];

const LADOS = [
  ["esquerda", "À esquerda"],
  ["direita", "À direita"],
];

export const CAMPO_ANCORA = {
  k: "ancora",
  r: "Âncora (opcional)",
  t: "texto",
  ajuda: "Nome curto, sem espaços ou acentos. Permite criar links para esta seção, ex.: index.html#galeria",
};

export const TIPOS = {
  hero: {
    nome: "Destaque principal",
    icone: "★",
    descricao: "Faixa grande no topo: etiqueta, título, texto, botões e imagem.",
    campos: [
      { k: "etiqueta", r: "Etiqueta (texto pequeno acima do título)", t: "texto" },
      { k: "titulo", r: "Título", t: "texto", req: true },
      { k: "texto", r: "Texto", t: "areatexto" },
      { k: "imagem", r: "Imagem", t: "imagem" },
      { k: "b1Texto", r: "Botão 1 – texto", t: "texto" },
      { k: "b1Link", r: "Botão 1 – link", t: "link" },
      { k: "b1Estilo", r: "Botão 1 – estilo", t: "select", opcoes: ESTILOS_BOTAO, padrao: "mciencia" },
      { k: "b2Texto", r: "Botão 2 – texto", t: "texto" },
      { k: "b2Link", r: "Botão 2 – link", t: "link" },
      { k: "b2Estilo", r: "Botão 2 – estilo", t: "select", opcoes: ESTILOS_BOTAO, padrao: "secundario" },
    ],
    resumo: (d) => d.titulo || "(sem título)",
  },

  titulo: {
    nome: "Título de página",
    icone: "T",
    descricao: "Faixa com um título grande.",
    campos: [{ k: "texto", r: "Título", t: "texto", req: true }],
    resumo: (d) => d.texto || "(sem título)",
  },

  info: {
    nome: "Faixa de informações",
    icone: "ⓘ",
    descricao: "Linha com ícones: data, horário, local, contato…",
    campos: [],
    itens: {
      nome: "informação",
      nomePlural: "informações",
      campos: [
        { k: "icone", r: "Ícone", t: "select", opcoes: ICONES_OPCOES, padrao: "calendario" },
        { k: "linhas", r: "Texto (uma linha por linha)", t: "areatexto", req: true },
        { k: "rotulo", r: "Legenda pequena (ex.: Data)", t: "texto" },
      ],
      resumo: (d) => (d.rotulo ? d.rotulo + ": " : "") + String(d.linhas || "").split("\n")[0],
    },
    resumo: (d, n) => n + " informação(ões)",
  },

  destaque: {
    nome: "Imagem + texto em destaque",
    icone: "◧",
    descricao: "Bloco com uma imagem de um lado e título + texto do outro.",
    campos: [
      { k: "titulo", r: "Título", t: "texto", req: true },
      { k: "texto", r: "Texto", t: "rich" },
      { k: "imagem", r: "Imagem", t: "imagem" },
      { k: "ladoImagem", r: "Posição da imagem", t: "select", opcoes: LADOS, padrao: "esquerda" },
      { k: "botaoTexto", r: "Botão (opcional) – texto", t: "texto" },
      { k: "botaoLink", r: "Botão – link", t: "link" },
    ],
    resumo: (d) => d.titulo || "(sem título)",
  },

  texto: {
    nome: "Texto com imagem",
    icone: "¶",
    descricao: "Caixa de texto formatado (com listas, negrito, links) e imagem ao lado.",
    campos: [
      { k: "titulo", r: "Título (opcional)", t: "texto" },
      { k: "conteudo", r: "Texto", t: "rich" },
      { k: "imagem", r: "Imagem (opcional)", t: "imagem" },
      { k: "ladoImagem", r: "Posição da imagem", t: "select", opcoes: LADOS, padrao: "direita" },
    ],
    resumo: (d) => d.titulo || textoPuro(d.conteudo) || "(vazio)",
  },

  cards: {
    nome: "Cards (projetos, equipe, notícias…)",
    icone: "▤",
    descricao: "Conjunto de cards com imagem, título, descrição e link. Pode ser carrossel, grade ou lista.",
    campos: [
      { k: "titulo", r: "Título da seção (opcional)", t: "texto" },
      {
        k: "layout",
        r: "Como exibir",
        t: "select",
        padrao: "carrossel",
        opcoes: [
          ["carrossel", "Carrossel (setas)"],
          ["grade", "Grade"],
          ["linhas", "Lista: imagem e texto lado a lado"],
          ["linhas-alt", "Lista alternando o lado da imagem"],
        ],
      },
    ],
    itens: {
      nome: "card",
      nomePlural: "cards",
      campos: [
        { k: "titulo", r: "Título", t: "texto", req: true },
        { k: "descricao", r: "Descrição", t: "areatexto" },
        { k: "imagem", r: "Imagem", t: "imagem" },
        { k: "link", r: "Link (opcional)", t: "link" },
        { k: "textoLink", r: "Texto do botão de link (nas listas)", t: "texto", padrao: "Ver projeto" },
      ],
      resumo: (d) => d.titulo || "(sem título)",
    },
    resumo: (d, n) => (d.titulo ? d.titulo + " · " : "") + n + " card(s)",
  },

  galeria: {
    nome: "Galeria de fotos",
    icone: "▦",
    descricao: "Grade de fotos que abrem ampliadas ao clicar.",
    campos: [{ k: "titulo", r: "Título da seção (opcional)", t: "texto" }],
    itens: {
      nome: "foto",
      nomePlural: "fotos",
      campos: [
        { k: "imagem", r: "Foto", t: "imagem", req: true },
        { k: "legenda", r: "Legenda (opcional)", t: "texto" },
      ],
      resumo: (d) => d.legenda || "(sem legenda)",
    },
    resumo: (d, n) => n + " foto(s)",
  },

  blocos: {
    nome: "Blocos de texto",
    icone: "☰",
    descricao: "Lista de blocos, cada um com título e texto (ex.: etapas, tópicos).",
    campos: [{ k: "titulo", r: "Título geral (opcional)", t: "texto" }],
    itens: {
      nome: "bloco",
      nomePlural: "blocos",
      campos: [
        { k: "titulo", r: "Título do bloco", t: "texto", req: true },
        { k: "texto", r: "Texto", t: "rich" },
      ],
      resumo: (d) => d.titulo || "(sem título)",
    },
    resumo: (d, n) => (d.titulo ? d.titulo.slice(0, 50) + " · " : "") + n + " bloco(s)",
  },

  videos: {
    nome: "Vídeos",
    icone: "▶",
    descricao: "Um ou mais vídeos (arquivo .mp4 ou link do YouTube).",
    campos: [{ k: "titulo", r: "Título da seção (opcional)", t: "texto" }],
    itens: {
      nome: "vídeo",
      nomePlural: "vídeos",
      campos: [
        { k: "titulo", r: "Título do vídeo", t: "texto" },
        {
          k: "url",
          r: "Endereço do vídeo",
          t: "texto",
          req: true,
          ajuda: "Link do YouTube, ou o caminho de um arquivo .mp4 que já esteja no site (ex.: img/video.mp4).",
        },
      ],
      resumo: (d) => d.titulo || d.url || "(sem título)",
    },
    resumo: (d, n) => n + " vídeo(s)",
  },
};

export const ORDEM_TIPOS = ["hero", "titulo", "info", "destaque", "texto", "cards", "galeria", "blocos", "videos"];

export function dadosPadrao(campos) {
  const d = {};
  (campos || []).forEach((c) => {
    if (c.padrao !== undefined) d[c.k] = c.padrao;
  });
  return d;
}

function textoPuro(html) {
  return String(html || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}
