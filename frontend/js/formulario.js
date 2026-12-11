// Formulário de cadastro e edição de produtos.
// Contém validação no cliente (funções puras), upload de fotografia,
// mensagens em português e confirmação de exclusão
// (Requisitos 3.10, 3.12, 3.13, 3.14 e 6.5).

import { criarProduto, atualizarProduto, excluirProduto, enviarFotografia } from './api.js';

/** Tipos de imagem aceitos e tamanho máximo (iguais aos do backend). */
export const TIPOS_FOTOGRAFIA = ['image/jpeg', 'image/png', 'image/webp'];
export const TAMANHO_MAXIMO_FOTOGRAFIA = 5 * 1024 * 1024;

/** Mensagens de erro por campo. */
export const MENSAGENS_CAMPO = {
  nome: 'Informe o nome do produto.',
  categoria: 'Informe a categoria do produto.',
  preco: 'Informe um preço numérico maior ou igual a zero.',
  estoque: 'Informe um estoque inteiro maior ou igual a zero.',
};

/** Converte texto ou número em número finito; retorna null se inválido. */
function paraNumeroFinito(valor) {
  if (typeof valor === 'number') return Number.isFinite(valor) ? valor : null;
  if (typeof valor !== 'string') return null;
  const texto = valor.trim().replace(',', '.');
  if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(texto)) return null;
  const numero = Number(texto);
  return Number.isFinite(numero) ? numero : null;
}

/** Texto não vazio (após remover espaços nas pontas). */
function textoPreenchido(valor) {
  return typeof valor === 'string' && valor.trim() !== '';
}

/**
 * Valida os dados do produto (função pura).
 * @param {{nome?: any, categoria?: any, preco?: any, estoque?: any}} dados
 * @returns {{valido: boolean, campos: string[], erros: Record<string,string>}}
 */
export function validarProduto(dados) {
  const d = dados && typeof dados === 'object' ? dados : {};
  const campos = [];

  if (!textoPreenchido(d.nome)) campos.push('nome');
  if (!textoPreenchido(d.categoria)) campos.push('categoria');

  const preco = paraNumeroFinito(d.preco);
  if (preco === null || preco < 0) campos.push('preco');

  const estoque = paraNumeroFinito(d.estoque);
  if (estoque === null || !Number.isInteger(estoque) || estoque < 0) campos.push('estoque');

  const erros = {};
  for (const campo of campos) erros[campo] = MENSAGENS_CAMPO[campo];
  return { valido: campos.length === 0, campos, erros };
}

/**
 * Valida a fotografia escolhida (função pura).
 * @param {{type?: string, size?: number}|null|undefined} arquivo
 * @returns {string|null} Mensagem de erro ou null se válida.
 */
export function validarFotografia(arquivo) {
  if (!arquivo) return null;
  if (!TIPOS_FOTOGRAFIA.includes(arquivo.type)) {
    return 'Tipo de arquivo não permitido. Use JPEG, PNG ou WebP.';
  }
  if (typeof arquivo.size !== 'number' || arquivo.size > TAMANHO_MAXIMO_FOTOGRAFIA) {
    return 'A fotografia excede o tamanho máximo de 5 MB.';
  }
  return null;
}

/**
 * Monta o corpo do produto a enviar à API a partir dos valores do formulário
 * (função pura). Assume dados já validados.
 * @param {object} valores
 * @param {string} [fotografia] Chave da fotografia a associar.
 */
export function montarProduto(valores, fotografia) {
  const produto = {
    nome: String(valores.nome ?? '').trim(),
    descricao: String(valores.descricao ?? '').trim(),
    categoria: String(valores.categoria ?? '').trim(),
    preco: paraNumeroFinito(valores.preco),
    estoque: paraNumeroFinito(valores.estoque),
  };
  if (fotografia) produto.fotografia = fotografia;
  return produto;
}

/**
 * Salva o produto (criação ou edição), enviando a fotografia se houver.
 * Dependências injetáveis para facilitar testes.
 * @returns {Promise<{ok: boolean, mensagem: string, campos?: string[]}>}
 */
export async function salvarProduto(
  { valores, arquivo, produtoExistente },
  { aoConcluir, api = { criarProduto, atualizarProduto, enviarFotografia } } = {},
) {
  const resultado = validarProduto(valores);
  if (!resultado.valido) {
    return {
      ok: false,
      campos: resultado.campos,
      mensagem: 'Corrija os campos inválidos: ' + resultado.campos.join(', ') + '.',
    };
  }
  const erroFoto = validarFotografia(arquivo);
  if (erroFoto) return { ok: false, mensagem: erroFoto };

  try {
    // Mantém a fotografia atual, a menos que uma nova seja enviada (Req. 6.5)
    let chave = produtoExistente?.fotografia;
    if (arquivo) chave = await api.enviarFotografia(arquivo);
    const corpo = montarProduto(valores, chave);

    if (produtoExistente) {
      await api.atualizarProduto(produtoExistente.produto_id, corpo);
    } else {
      await api.criarProduto(corpo);
    }
  } catch (erro) {
    return { ok: false, mensagem: mensagemDeErro(erro, 'Não foi possível salvar o produto.') };
  }

  const mensagem = produtoExistente
    ? 'Produto atualizado com sucesso.'
    : 'Produto cadastrado com sucesso.';
  await executarCallback(aoConcluir);
  return { ok: true, mensagem };
}

/**
 * Exclui o produto após confirmação do usuário (Req. 3.12).
 * @returns {Promise<{ok: boolean, cancelado?: boolean, mensagem: string}>}
 */
export async function excluirComConfirmacao(
  produto,
  {
    aoConcluir,
    confirmar = (texto) => globalThis.window.confirm(texto),
    api = { excluirProduto },
  } = {},
) {
  const nome = produto?.nome ?? 'este produto';
  if (!confirmar(`Deseja realmente excluir "${nome}"? Esta ação não pode ser desfeita.`)) {
    return { ok: false, cancelado: true, mensagem: 'Exclusão cancelada.' };
  }
  try {
    await api.excluirProduto(produto.produto_id);
  } catch (erro) {
    return { ok: false, mensagem: mensagemDeErro(erro, 'Não foi possível excluir o produto.') };
  }
  await executarCallback(aoConcluir);
  return { ok: true, mensagem: 'Produto excluído com sucesso.' };
}

/** Extrai uma mensagem em português de um erro. */
function mensagemDeErro(erro, padrao) {
  const detalhe = erro && typeof erro.message === 'string' ? erro.message.trim() : '';
  return detalhe ? `${padrao} ${detalhe}` : padrao;
}

/** Chama o callback de atualização (listagem e dashboard) sem propagar falhas. */
async function executarCallback(aoConcluir) {
  if (typeof aoConcluir !== 'function') return;
  try {
    await aoConcluir();
  } catch {
    // A operação já foi concluída; falha ao recarregar não a desfaz.
  }
}

/**
 * Exibe o formulário de cadastro (produto ausente) ou edição.
 * Todo texto dinâmico é inserido com textContent/value (Req. 14.7).
 * @param {HTMLElement} container
 * @param {{produto?: object, aoConcluir?: () => (void|Promise<void>),
 *          aoCancelar?: () => void, aoMensagem?: (tipo: string, texto: string) => void}} opcoes
 */
export function exibirFormulario(container, opcoes = {}) {
  const { produto, aoConcluir, aoCancelar, aoMensagem } = opcoes;
  const doc = container.ownerDocument;
  container.replaceChildren();

  const form = doc.createElement('form');
  form.className = 'formulario-produto';
  form.noValidate = true;

  const titulo = doc.createElement('h2');
  titulo.textContent = produto ? 'Editar produto' : 'Novo produto';
  form.append(titulo);

  const entradas = {};
  const avisos = {};
  const definicoes = [
    ['nome', 'Nome', 'text'],
    ['descricao', 'Descrição', 'textarea'],
    ['categoria', 'Categoria', 'text'],
    ['preco', 'Preço (R$)', 'text'],
    ['estoque', 'Estoque', 'text'],
  ];
  for (const [campo, texto, tipo] of definicoes) {
    const rotulo = doc.createElement('label');
    rotulo.htmlFor = `campo-${campo}`;
    rotulo.textContent = texto;
    const entrada = doc.createElement(tipo === 'textarea' ? 'textarea' : 'input');
    if (tipo !== 'textarea') entrada.type = tipo;
    entrada.id = `campo-${campo}`;
    entrada.name = campo;
    if (campo === 'preco') entrada.inputMode = 'decimal';
    if (campo === 'estoque') entrada.inputMode = 'numeric';
    entrada.value = produto && produto[campo] != null ? String(produto[campo]) : '';
    const aviso = doc.createElement('p');
    aviso.className = 'mensagem-erro';
    aviso.setAttribute('role', 'alert');
    entradas[campo] = entrada;
    avisos[campo] = aviso;
    form.append(rotulo, entrada, aviso);
  }

  const rotuloFoto = doc.createElement('label');
  rotuloFoto.htmlFor = 'campo-fotografia';
  rotuloFoto.textContent = 'Fotografia (JPEG, PNG ou WebP, até 5 MB)';
  const entradaFoto = doc.createElement('input');
  entradaFoto.type = 'file';
  entradaFoto.id = 'campo-fotografia';
  entradaFoto.accept = TIPOS_FOTOGRAFIA.join(',');
  const avisoFoto = doc.createElement('p');
  avisoFoto.className = 'mensagem-erro';
  avisoFoto.setAttribute('role', 'alert');
  form.append(rotuloFoto, entradaFoto, avisoFoto);

  const status = doc.createElement('p');
  status.className = 'mensagem-status';
  status.setAttribute('role', 'status');

  const botaoSalvar = doc.createElement('button');
  botaoSalvar.type = 'submit';
  botaoSalvar.textContent = 'Salvar';
  const botaoCancelar = doc.createElement('button');
  botaoCancelar.type = 'button';
  botaoCancelar.textContent = 'Cancelar';
  botaoCancelar.addEventListener('click', () => {
    if (typeof aoCancelar === 'function') aoCancelar();
  });
  form.append(status, botaoSalvar, botaoCancelar);

  function exibirMensagem(tipo, texto) {
    status.className = tipo === 'sucesso' ? 'mensagem-sucesso' : 'mensagem-erro';
    status.textContent = texto;
    if (typeof aoMensagem === 'function') aoMensagem(tipo, texto);
  }

  form.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    for (const campo of Object.keys(avisos)) avisos[campo].textContent = '';
    avisoFoto.textContent = '';
    status.textContent = '';

    const valores = {};
    for (const campo of Object.keys(entradas)) valores[campo] = entradas[campo].value;
    const arquivo = entradaFoto.files && entradaFoto.files[0];

    const validacao = validarProduto(valores);
    for (const campo of validacao.campos) avisos[campo].textContent = validacao.erros[campo];
    const erroFoto = validarFotografia(arquivo);
    if (erroFoto) avisoFoto.textContent = erroFoto;
    if (!validacao.valido || erroFoto) {
      exibirMensagem('erro', 'Corrija os campos destacados e tente novamente.');
      return;
    }

    botaoSalvar.disabled = true;
    const resultado = await salvarProduto(
      { valores, arquivo, produtoExistente: produto },
      { aoConcluir },
    );
    botaoSalvar.disabled = false;
    exibirMensagem(resultado.ok ? 'sucesso' : 'erro', resultado.mensagem);
  });

  container.append(form);
  entradas.nome.focus();
  return form;
}
