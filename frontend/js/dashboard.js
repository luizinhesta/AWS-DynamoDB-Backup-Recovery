// Dashboard: cálculo (funções puras) e renderização dos indicadores do estoque.
// Requisitos 3.3 e 3.4.

import { formatarMoeda } from './util.js';

/** Converte para número finito; qualquer valor inválido vira 0. */
function paraNumero(valor) {
  const numero = typeof valor === 'string' && valor.trim() !== '' ? Number(valor) : valor;
  return typeof numero === 'number' && Number.isFinite(numero) ? numero : 0;
}

/**
 * Quantidade de produtos da lista.
 * @param {Array} produtos
 * @returns {number}
 */
export function calcularQuantidadeProdutos(produtos) {
  return Array.isArray(produtos) ? produtos.length : 0;
}

/**
 * Total de itens em estoque (soma do campo `estoque` de todos os produtos).
 * @param {Array<{estoque: number}>} produtos
 * @returns {number}
 */
export function calcularTotalItensEstoque(produtos) {
  if (!Array.isArray(produtos)) return 0;
  return produtos.reduce((soma, p) => soma + paraNumero(p && p.estoque), 0);
}

/**
 * Valor total do estoque: soma de preco × estoque de todos os produtos.
 * @param {Array<{preco: number, estoque: number}>} produtos
 * @returns {number}
 */
export function calcularValorTotalEstoque(produtos) {
  if (!Array.isArray(produtos)) return 0;
  return produtos.reduce(
    (soma, p) => soma + paraNumero(p && p.preco) * paraNumero(p && p.estoque),
    0
  );
}

/**
 * Calcula os três indicadores do dashboard.
 * @param {Array} produtos
 * @returns {{quantidadeProdutos: number, totalItensEstoque: number, valorTotalEstoque: number}}
 */
export function calcularIndicadores(produtos) {
  return {
    quantidadeProdutos: calcularQuantidadeProdutos(produtos),
    totalItensEstoque: calcularTotalItensEstoque(produtos),
    valorTotalEstoque: calcularValorTotalEstoque(produtos),
  };
}

/**
 * Renderiza os indicadores no DOM. O valor total usa formatarMoeda (BRL).
 * Os textos são gravados com textContent, sem interpretar HTML.
 * @param {Array} produtos
 * @param {Document|Element} [raiz=document] Raiz onde os elementos são procurados.
 * @param {{quantidade?: string, itens?: string, valor?: string}} [ids] IDs dos elementos de destino.
 * @returns {{quantidadeProdutos: number, totalItensEstoque: number, valorTotalEstoque: number}}
 */
export function renderizarDashboard(
  produtos,
  raiz = typeof document !== 'undefined' ? document : null,
  ids = {}
) {
  const indicadores = calcularIndicadores(produtos);
  if (!raiz) return indicadores;

  const destinos = {
    quantidade: ids.quantidade || 'dashboard-quantidade',
    itens: ids.itens || 'dashboard-itens',
    valor: ids.valor || 'dashboard-valor',
  };
  const escrever = (id, texto) => {
    const elemento =
      typeof raiz.getElementById === 'function'
        ? raiz.getElementById(id)
        : raiz.querySelector(`#${id}`);
    if (elemento) elemento.textContent = texto;
  };

  escrever(destinos.quantidade, String(indicadores.quantidadeProdutos));
  escrever(destinos.itens, String(indicadores.totalItensEstoque));
  escrever(destinos.valor, formatarMoeda(indicadores.valorTotalEstoque));
  return indicadores;
}
