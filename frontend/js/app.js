// Ponto de entrada da SPA: liga API, catálogo, dashboard e formulário.

import { DOMINIO_FOTOGRAFIAS } from './config.js';
import { listarProdutos } from './api.js';
import {
  buscarProdutos,
  filtrarPorCategoria,
  renderizarCatalogo,
} from './catalogo.js';
import { renderizarDashboard } from './dashboard.js';
import { exibirFormulario, excluirComConfirmacao } from './formulario.js';

const estado = {
  produtos: [],
  termo: '',
  categoria: '',
};

const el = {};

/** Exibe uma mensagem na área de mensagens (textContent, sem HTML). */
function mostrarMensagem(tipo, texto) {
  const classes = { sucesso: 'mensagem-sucesso', erro: 'mensagem-erro', status: 'mensagem-status' };
  const p = document.createElement('p');
  p.className = classes[tipo] || classes.status;
  p.textContent = texto;
  el.mensagens.replaceChildren(p);
}

function limparMensagens() {
  el.mensagens.replaceChildren();
}

/** Lista de categorias distintas, em ordem alfabética. */
function categoriasDisponiveis(produtos) {
  const conjunto = new Set();
  for (const p of produtos) {
    if (p && typeof p.categoria === 'string' && p.categoria.trim() !== '') {
      conjunto.add(p.categoria);
    }
  }
  return [...conjunto].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

/** Recria as opções do filtro mantendo a seleção quando ainda existir. */
function atualizarFiltroCategorias() {
  const categorias = categoriasDisponiveis(estado.produtos);
  if (estado.categoria && !categorias.includes(estado.categoria)) estado.categoria = '';

  const opcaoTodas = document.createElement('option');
  opcaoTodas.value = '';
  opcaoTodas.textContent = 'Todas as categorias';
  const opcoes = [opcaoTodas];
  for (const categoria of categorias) {
    const opcao = document.createElement('option');
    opcao.value = categoria;
    opcao.textContent = categoria;
    opcoes.push(opcao);
  }
  el.filtro.replaceChildren(...opcoes);
  el.filtro.value = estado.categoria;
}

/** Aplica busca e filtro e redesenha o catálogo. O dashboard mostra todos os produtos. */
function renderizarLista() {
  const filtrados = filtrarPorCategoria(
    buscarProdutos(estado.produtos, estado.termo),
    estado.categoria,
  );
  renderizarCatalogo(el.catalogo, filtrados, { dominioCloudFront: DOMINIO_FOTOGRAFIAS });
}

/** Carrega os produtos da API e atualiza catálogo, filtro e dashboard. */
async function carregarProdutos() {
  mostrarMensagem('status', 'Carregando produtos...');
  try {
    const dados = await listarProdutos();
    estado.produtos = Array.isArray(dados) ? dados : [];
  } catch (erro) {
    mostrarMensagem('erro', erro?.message || 'Não foi possível carregar os produtos.');
    return;
  }
  limparMensagens();
  atualizarFiltroCategorias();
  renderizarDashboard(estado.produtos, document);
  renderizarLista();
}

function fecharFormulario() {
  el.formulario.replaceChildren();
  el.formulario.hidden = true;
}

/** Abre o formulário de cadastro (produto ausente) ou edição. */
function abrirFormulario(produto) {
  limparMensagens();
  el.formulario.hidden = false;
  exibirFormulario(el.formulario, {
    produto,
    aoConcluir: async () => {
      await carregarProdutos();
    },
    aoCancelar: fecharFormulario,
    aoMensagem: (tipo, texto) => {
      if (tipo === 'sucesso') {
        fecharFormulario();
        mostrarMensagem('sucesso', texto);
      }
    },
  });
  el.formulario.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
}

async function excluirProdutoPorId(produto) {
  const resultado = await excluirComConfirmacao(produto, {
    aoConcluir: carregarProdutos,
  });
  if (resultado.cancelado) return;
  mostrarMensagem(resultado.ok ? 'sucesso' : 'erro', resultado.mensagem);
}

/** Trata cliques nos botões data-acao do catálogo. */
function aoClicarCatalogo(evento) {
  const alvo = evento.target instanceof Element ? evento.target.closest('[data-acao]') : null;
  if (!alvo || !el.catalogo.contains(alvo)) return;

  const acao = alvo.getAttribute('data-acao');
  const id = alvo.getAttribute('data-id');
  const produto = estado.produtos.find((p) => p.produto_id === id);
  if (!produto) {
    mostrarMensagem('erro', 'Produto não encontrado. Atualize a página e tente novamente.');
    return;
  }

  if (acao === 'editar') {
    abrirFormulario(produto);
  } else if (acao === 'excluir') {
    excluirProdutoPorId(produto);
  }
}

function iniciar() {
  el.mensagens = document.getElementById('area-mensagens');
  el.formulario = document.getElementById('area-formulario');
  el.catalogo = document.getElementById('area-catalogo');
  el.pesquisa = document.getElementById('campo-pesquisa');
  el.filtro = document.getElementById('filtro-categoria');
  el.botaoNovo = document.getElementById('botao-novo-produto');

  el.pesquisa.addEventListener('input', () => {
    estado.termo = el.pesquisa.value;
    renderizarLista();
  });
  el.filtro.addEventListener('change', () => {
    estado.categoria = el.filtro.value;
    renderizarLista();
  });
  el.botaoNovo.addEventListener('click', () => {
    abrirFormulario(undefined);
  });
  el.catalogo.addEventListener('click', aoClicarCatalogo);

  carregarProdutos();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', iniciar);
} else {
  iniciar();
}
