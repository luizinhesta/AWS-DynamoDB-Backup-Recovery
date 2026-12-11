// Camada de API: chamadas fetch ao backend e upload direto ao S3.
// Nenhuma credencial AWS é usada. A API do laboratório não exige autenticação.

import { URL_API } from './config.js';

/** Erro de API com o status HTTP e uma mensagem em português. */
export class ErroApi extends Error {
  constructor(mensagem, status = 0, campos = undefined) {
    super(mensagem);
    this.name = 'ErroApi';
    this.status = status;
    this.campos = campos;
  }
}

const MENSAGENS_PADRAO = {
  400: 'Dados inválidos. Verifique as informações e tente novamente.',
  404: 'Produto não encontrado.',
  500: 'Erro interno no servidor. Tente novamente mais tarde.',
};

/** Lê o corpo JSON da resposta; retorna null se vazio ou inválido. */
async function lerJson(resposta) {
  try {
    const texto = await resposta.text();
    return texto ? JSON.parse(texto) : null;
  } catch {
    return null;
  }
}

/**
 * Executa a requisição e trata erros.
 * @param {string} metodo Método HTTP.
 * @param {string} caminho Caminho a partir da URL base da API.
 * @param {{corpo?: object}} [opcoes]
 */
async function requisitar(metodo, caminho, { corpo } = {}) {
  const cabecalhos = {};
  if (corpo !== undefined) cabecalhos['Content-Type'] = 'application/json';

  let resposta;
  try {
    resposta = await fetch(`${URL_API}${caminho}`, {
      method: metodo,
      headers: cabecalhos,
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    });
  } catch {
    throw new ErroApi('Não foi possível conectar ao servidor. Verifique sua conexão.');
  }

  const dados = await lerJson(resposta);
  if (!resposta.ok) {
    const mensagem =
      (dados && (dados.erro || dados.mensagem)) ||
      MENSAGENS_PADRAO[resposta.status] ||
      `Erro inesperado (código ${resposta.status}).`;
    throw new ErroApi(mensagem, resposta.status, dados?.campos);
  }
  return dados;
}

/** GET /produtos */
export function listarProdutos() {
  return requisitar('GET', '/produtos');
}

/** GET /produtos/{id} */
export function obterProduto(id) {
  return requisitar('GET', `/produtos/${encodeURIComponent(id)}`);
}

/** POST /produtos */
export function criarProduto(produto) {
  return requisitar('POST', '/produtos', { corpo: produto });
}

/** PUT /produtos/{id} */
export function atualizarProduto(id, produto) {
  return requisitar('PUT', `/produtos/${encodeURIComponent(id)}`, { corpo: produto });
}

/** DELETE /produtos/{id} */
export function excluirProduto(id) {
  return requisitar('DELETE', `/produtos/${encodeURIComponent(id)}`);
}

/**
 * POST /fotografias/url-upload.
 * @returns {Promise<{url: string, chave: string}>}
 */
export function solicitarUrlUpload({ content_type, nome_arquivo, tamanho }) {
  return requisitar('POST', '/fotografias/url-upload', {
    corpo: { content_type, nome_arquivo, tamanho },
  });
}

/**
 * Envia o arquivo direto ao S3 com a URL pré-assinada (PUT).
 * A assinatura já está na URL.
 */
export async function enviarParaS3(url, arquivo) {
  let resposta;
  try {
    resposta = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': arquivo.type },
      body: arquivo,
    });
  } catch {
    throw new ErroApi('Não foi possível enviar a fotografia. Verifique sua conexão.');
  }
  if (!resposta.ok) {
    throw new ErroApi('Falha ao enviar a fotografia. Tente novamente.', resposta.status);
  }
}

/**
 * Fluxo completo: solicita a URL pré-assinada, envia ao S3 e devolve a chave
 * a ser gravada no campo `fotografia` do produto.
 * @param {File} arquivo
 * @returns {Promise<string>} Chave do objeto no bucket.
 */
export async function enviarFotografia(arquivo) {
  const { url, chave } = await solicitarUrlUpload({
    content_type: arquivo.type,
    nome_arquivo: arquivo.name,
    tamanho: arquivo.size,
  });
  await enviarParaS3(url, arquivo);
  return chave;
}
