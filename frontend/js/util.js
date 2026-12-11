// Utilitários do frontend: formatação de moeda BRL e escape de HTML.
// Módulo ES, utilizável em Node.js (testes) e no navegador via <script type="module">.

/**
 * Formata um valor numérico como moeda brasileira, ex.: 1234.5 -> "R$ 1.234,50".
 * Implementação manual (sem Intl) para saída idêntica em qualquer ambiente.
 * Valores inválidos (null, NaN, não numéricos) resultam em "R$ 0,00".
 * @param {number|string} valor
 * @returns {string}
 */
export function formatarMoeda(valor) {
  const numero = typeof valor === 'string' && valor.trim() !== '' ? Number(valor) : valor;
  if (typeof numero !== 'number' || !Number.isFinite(numero)) {
    return 'R$ 0,00';
  }
  // Trabalha em centavos para evitar erros de ponto flutuante.
  const centavosTotais = Math.round(Math.abs(numero) * 100);
  const inteiro = Math.floor(centavosTotais / 100).toString();
  const centavos = (centavosTotais % 100).toString().padStart(2, '0');
  const comMilhares = inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sinal = numero < 0 && centavosTotais > 0 ? '-' : '';
  return `${sinal}R$ ${comMilhares},${centavos}`;
}

/**
 * Escapa caracteres especiais de HTML para evitar injeção (XSS).
 * null e undefined resultam em string vazia.
 * @param {*} texto
 * @returns {string}
 */
export function escaparHtml(texto) {
  if (texto === null || texto === undefined) {
    return '';
  }
  return String(texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
