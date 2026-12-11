// Catálogo: busca, filtro por categoria e renderização dos cards de produtos.
// Módulo ES. As funções puras (buscarProdutos, filtrarPorCategoria, gerarHtmlCard,
// gerarHtmlCatalogo) não dependem do DOM e rodam em Node.js; somente
// renderizarCatalogo toca o DOM.

import { escaparHtml, formatarMoeda } from './util.js';

/** Mensagem exibida quando não há produtos a mostrar. */
export const MENSAGEM_SEM_RESULTADOS = 'Nenhum produto encontrado';

/**
 * Busca produtos cujo nome ou descrição contenham o termo, sem distinção de maiúsculas.
 * Termo vazio (ou só espaços) devolve todos os produtos.
 * @param {Array<object>} produtos
 * @param {string} termo
 * @returns {Array<object>}
 */
export function buscarProdutos(produtos, termo) {
  const lista = Array.isArray(produtos) ? produtos : [];
  const consulta = String(termo ?? '').trim().toLowerCase();
  if (consulta === '') {
    return lista.slice();
  }
  return lista.filter((p) => {
    const nome = String(p?.nome ?? '').toLowerCase();
    const descricao = String(p?.descricao ?? '').toLowerCase();
    return nome.includes(consulta) || descricao.includes(consulta);
  });
}

/**
 * Filtra produtos pela categoria exata. Categoria vazia/nula ("todas") devolve todos.
 * @param {Array<object>} produtos
 * @param {string} categoria
 * @returns {Array<object>}
 */
export function filtrarPorCategoria(produtos, categoria) {
  const lista = Array.isArray(produtos) ? produtos : [];
  if (categoria === null || categoria === undefined || categoria === '') {
    return lista.slice();
  }
  return lista.filter((p) => p?.categoria === categoria);
}

/**
 * Monta a URL da fotografia a partir do domínio do CloudFront e da chave S3.
 * Retorna string vazia quando não há domínio ou chave.
 * @param {string} dominioCloudFront ex.: "https://d123.cloudfront.net" ou "d123.cloudfront.net"
 * @param {string} chave ex.: "fotos/abc.jpg"
 * @returns {string}
 */
export function montarUrlFotografia(dominioCloudFront, chave) {
  if (!dominioCloudFront || !chave) {
    return '';
  }
  const base = /^https?:\/\//i.test(dominioCloudFront)
    ? dominioCloudFront
    : `https://${dominioCloudFront}`;
  return `${base.replace(/\/+$/, '')}/${String(chave).replace(/^\/+/, '')}`;
}

/**
 * Gera o HTML de um card de produto. Todo conteúdo dinâmico é escapado.
 * @param {object} produto
 * @param {string} dominioCloudFront
 * @returns {string}
 */
export function gerarHtmlCard(produto, dominioCloudFront) {
  const id = escaparHtml(produto.produto_id);
  const nome = escaparHtml(produto.nome);
  const url = montarUrlFotografia(dominioCloudFront, produto.fotografia);
  const imagem = url
    ? `<img class="card-foto" src="${escaparHtml(url)}" alt="${nome}" loading="lazy">`
    : '<div class="card-foto card-foto-vazia" aria-hidden="true"></div>';
  return (
    `<article class="card-produto" data-id="${id}">` +
    imagem +
    `<h3 class="card-nome">${nome}</h3>` +
    `<p class="card-categoria">${escaparHtml(produto.categoria)}</p>` +
    `<p class="card-preco">${escaparHtml(formatarMoeda(produto.preco))}</p>` +
    `<p class="card-estoque">Estoque: ${escaparHtml(produto.estoque)}</p>` +
    '<div class="card-acoes">' +
    `<button type="button" class="btn-editar" data-acao="editar" data-id="${id}">Editar</button>` +
    `<button type="button" class="btn-excluir" data-acao="excluir" data-id="${id}">Excluir</button>` +
    '</div>' +
    '</article>'
  );
}

/**
 * Gera o HTML do catálogo inteiro; sem produtos, devolve a mensagem de "nenhum produto".
 * @param {Array<object>} produtos
 * @param {string} dominioCloudFront
 * @returns {string}
 */
export function gerarHtmlCatalogo(produtos, dominioCloudFront) {
  if (!Array.isArray(produtos) || produtos.length === 0) {
    return `<p class="sem-resultados">${escaparHtml(MENSAGEM_SEM_RESULTADOS)}</p>`;
  }
  return produtos.map((p) => gerarHtmlCard(p, dominioCloudFront)).join('');
}

/**
 * Renderiza o catálogo no elemento informado (único ponto que usa o DOM).
 * @param {HTMLElement} container
 * @param {Array<object>} produtos
 * @param {{dominioCloudFront?: string}} config
 */
export function renderizarCatalogo(container, produtos, config = {}) {
  container.innerHTML = gerarHtmlCatalogo(produtos, config.dominioCloudFront);
}
