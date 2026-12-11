"""Carga_Inicial: grava os produtos de ``dados/produtos_iniciais.json`` no DynamoDB.

A carga é idempotente: cada produto é gravado com ``PutItem`` e a condição
``attribute_not_exists(produto_id)``. Produtos que já existem na tabela são
ignorados e seus registros permanecem intactos.

Uso:
    python scripts/carga_inicial.py --tabela NOME_DA_TABELA
    TABLE_NAME=NOME_DA_TABELA python scripts/carga_inicial.py

As credenciais e a região são obtidas da configuração padrão do Boto3
(variáveis de ambiente, perfil do AWS CLI etc.). Nenhum segredo fica no código.
"""

import argparse
import json
import os
import sys
from decimal import Decimal
from pathlib import Path

import boto3
from botocore.exceptions import ClientError

# Caminho padrão do Arquivo_Produtos_Iniciais, relativo à raiz do projeto.
CAMINHO_PADRAO = Path(__file__).resolve().parent.parent / "dados" / "produtos_iniciais.json"

CONDICAO_NOVO_PRODUTO = "attribute_not_exists(produto_id)"


def carregar_produtos(caminho=CAMINHO_PADRAO):
    """Lê o arquivo JSON e devolve a lista de produtos no formato do DynamoDB.

    Números decimais são lidos diretamente como ``Decimal`` (sem passar por
    ``float``), pois o Boto3 rejeita ``float``. ``estoque`` vira ``int``.
    """
    with open(caminho, encoding="utf-8") as arquivo:
        produtos = json.load(arquivo, parse_float=Decimal)

    if not isinstance(produtos, list):
        raise ValueError("O arquivo de produtos iniciais deve conter uma lista de produtos.")

    return [_para_item(produto) for produto in produtos]


def _para_item(produto):
    """Converte ``preco`` para Decimal e ``estoque`` para int."""
    item = dict(produto)
    item["preco"] = Decimal(str(item["preco"]))
    item["estoque"] = int(item["estoque"])
    return item


def executar_carga(tabela, produtos):
    """Grava os produtos na tabela e devolve ``(inseridos, ignorados)``.

    ``tabela`` é um objeto ``Table`` do resource do Boto3. Se o produto já existir
    (``ConditionalCheckFailedException``), ele é ignorado e o registro existente
    é preservado. Qualquer outro erro é propagado.
    """
    inseridos = 0
    ignorados = 0

    for produto in produtos:
        try:
            tabela.put_item(
                Item=produto,
                ConditionExpression=CONDICAO_NOVO_PRODUTO,
            )
            inseridos += 1
        except ClientError as erro:
            if erro.response.get("Error", {}).get("Code") == "ConditionalCheckFailedException":
                ignorados += 1
            else:
                raise

    return inseridos, ignorados


def formatar_resumo(nome_tabela, inseridos, ignorados):
    """Monta o resumo da carga em português."""
    return (
        f"Carga inicial concluída na tabela '{nome_tabela}'.\n"
        f"Produtos inseridos: {inseridos}\n"
        f"Produtos ignorados (já existiam): {ignorados}"
    )


def _ler_argumentos(argv=None):
    parser = argparse.ArgumentParser(
        description="Carrega os produtos iniciais em uma tabela do DynamoDB."
    )
    parser.add_argument(
        "--tabela",
        default=os.environ.get("TABLE_NAME"),
        help="Nome da tabela do DynamoDB (padrão: variável de ambiente TABLE_NAME).",
    )
    parser.add_argument(
        "--arquivo",
        default=str(CAMINHO_PADRAO),
        help="Caminho do arquivo JSON de produtos (padrão: dados/produtos_iniciais.json).",
    )
    return parser.parse_args(argv)


def main(argv=None):
    argumentos = _ler_argumentos(argv)

    if not argumentos.tabela:
        print(
            "Erro: informe o nome da tabela com --tabela ou pela variável de ambiente TABLE_NAME.",
            file=sys.stderr,
        )
        return 1

    try:
        produtos = carregar_produtos(argumentos.arquivo)
    except (OSError, ValueError, KeyError) as erro:
        print(f"Erro ao ler o arquivo de produtos: {erro}", file=sys.stderr)
        return 1

    tabela = boto3.resource("dynamodb").Table(argumentos.tabela)

    try:
        inseridos, ignorados = executar_carga(tabela, produtos)
    except ClientError as erro:
        print(f"Erro ao gravar na tabela '{argumentos.tabela}': {erro}", file=sys.stderr)
        return 1

    print(formatar_resumo(argumentos.tabela, inseridos, ignorados))
    return 0


if __name__ == "__main__":
    sys.exit(main())
