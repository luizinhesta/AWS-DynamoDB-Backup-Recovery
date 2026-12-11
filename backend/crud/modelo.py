"""Modelo do Produto: validação, serialização e geração de identificadores e timestamps.

Este módulo não acessa a AWS. Ele contém apenas a lógica pura usada pela
Função_Lambda CRUD e pela Carga_Inicial.

Formatos:
- Produto (aplicação/JSON): ``preco`` como ``float`` e ``estoque`` como ``int``.
- Item (DynamoDB, via resource ``Table``): ``preco`` como ``Decimal`` e
  ``estoque`` como ``int``, pois o Boto3 rejeita ``float``.
"""

import math
import uuid
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation

# Campos persistidos de um Produto, na ordem do modelo de dados.
CAMPOS_PRODUTO = (
    "produto_id",
    "nome",
    "categoria",
    "descricao",
    "fotografia",
    "preco",
    "estoque",
    "data_criacao",
    "data_atualizacao",
)


def gerar_produto_id():
    """Gera um identificador único (UUID v4) para um novo Produto."""
    return str(uuid.uuid4())


def gerar_timestamp():
    """Retorna o instante atual em ISO 8601 UTC, por exemplo 2025-01-10T12:00:00Z."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def _texto_valido(valor):
    """Texto obrigatório: deve ser string com algum caractere além de espaços."""
    return isinstance(valor, str) and valor.strip() != ""


def _como_decimal(valor):
    """Converte um número JSON (int, float ou Decimal) em Decimal finito.

    Retorna None se o valor não for numérico. Booleanos e strings são recusados.
    """
    if isinstance(valor, bool) or not isinstance(valor, (int, float, Decimal)):
        return None
    try:
        numero = Decimal(str(valor)) if isinstance(valor, float) else Decimal(valor)
    except (InvalidOperation, ValueError):
        return None
    return numero if numero.is_finite() else None


def _preco_valido(valor):
    numero = _como_decimal(valor)
    return numero is not None and numero >= 0


def _estoque_valido(valor):
    numero = _como_decimal(valor)
    return numero is not None and numero >= 0 and numero == numero.to_integral_value()


def validar_produto(dados):
    """Valida os campos nome, categoria, preco e estoque.

    Retorna a lista de nomes dos campos inválidos (vazia se tudo estiver válido),
    sempre na ordem: nome, categoria, preco, estoque. Campos ausentes são inválidos.
    Se ``dados`` não for um dicionário, todos os quatro campos são inválidos.
    """
    if not isinstance(dados, dict):
        dados = {}

    invalidos = []
    if not _texto_valido(dados.get("nome")):
        invalidos.append("nome")
    if not _texto_valido(dados.get("categoria")):
        invalidos.append("categoria")
    if not _preco_valido(dados.get("preco")):
        invalidos.append("preco")
    if not _estoque_valido(dados.get("estoque")):
        invalidos.append("estoque")
    return invalidos


def _texto_opcional(valor):
    """descricao e fotografia são opcionais: valores que não são texto viram ''."""
    return valor if isinstance(valor, str) else ""


def produto_para_item(produto):
    """Converte um Produto no item gravado no DynamoDB.

    ``preco`` vira ``Decimal`` (a partir de ``str``, para não carregar o erro de
    ponto flutuante) e ``estoque`` vira ``int``. Os dados devem ter sido validados.
    """
    return {
        "produto_id": produto["produto_id"],
        "nome": produto["nome"],
        "categoria": produto["categoria"],
        "descricao": _texto_opcional(produto.get("descricao")),
        "fotografia": _texto_opcional(produto.get("fotografia")),
        "preco": _como_decimal(produto["preco"]),
        "estoque": int(_como_decimal(produto["estoque"])),
        "data_criacao": produto["data_criacao"],
        "data_atualizacao": produto["data_atualizacao"],
    }


def item_para_produto(item):
    """Converte um item do DynamoDB em Produto serializável em JSON.

    ``Decimal`` de ``preco`` vira ``float`` e ``Decimal`` de ``estoque`` vira ``int``.
    """
    return {
        "produto_id": item["produto_id"],
        "nome": item["nome"],
        "categoria": item["categoria"],
        "descricao": item.get("descricao", ""),
        "fotografia": item.get("fotografia", ""),
        "preco": float(item["preco"]),
        "estoque": int(item["estoque"]),
        "data_criacao": item["data_criacao"],
        "data_atualizacao": item["data_atualizacao"],
    }


def criar_produto(dados, produto_id=None, agora=None):
    """Monta um novo Produto a partir de dados já validados.

    Gera ``produto_id`` (UUID) e define ``data_criacao`` igual a ``data_atualizacao``.
    """
    momento = agora or gerar_timestamp()
    return item_para_produto(
        produto_para_item(
            {
                **dados,
                "produto_id": produto_id or gerar_produto_id(),
                "data_criacao": momento,
                "data_atualizacao": momento,
            }
        )
    )


def atualizar_produto(existente, dados, agora=None):
    """Aplica dados validados a um Produto existente.

    Preserva ``produto_id`` e ``data_criacao`` e renova ``data_atualizacao``.
    """
    return item_para_produto(
        produto_para_item(
            {
                **dados,
                "produto_id": existente["produto_id"],
                "data_criacao": existente["data_criacao"],
                "data_atualizacao": agora or gerar_timestamp(),
            }
        )
    )
