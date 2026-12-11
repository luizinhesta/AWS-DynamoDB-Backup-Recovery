"""Função_Lambda de URL pré-assinada para upload de fotografias.

Rota: POST /fotografias/url-upload (sem autenticação).

Corpo esperado (JSON):
    {"nome_arquivo": "foto.jpg", "content_type": "image/jpeg", "tamanho": 12345}

`tamanho` (em bytes) é opcional; quando informado, deve ser <= 5 MB.
O frontend envia o arquivo diretamente ao S3 usando a URL devolvida,
portanto nenhuma credencial AWS é exposta (Requisitos 6.7 e 7.6).
"""

import base64
import json
import logging
import os
import uuid

import boto3
from botocore.config import Config

logger = logging.getLogger()
logger.setLevel(logging.INFO)

# Tipos de conteúdo aceitos e a extensão usada na chave do objeto (Requisito 6.3)
TIPOS_PERMITIDOS = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}

# Tamanho máximo permitido: 5 MB (Requisito 6.4)
TAMANHO_MAXIMO_BYTES = 5 * 1024 * 1024

# Validade da URL pré-assinada, em segundos (Requisito 6.2)
EXPIRACAO_SEGUNDOS = 300

# Nome da variável de ambiente com o nome do Bucket_Fotografias
VARIAVEL_BUCKET = "BUCKET_FOTOGRAFIAS"

PREFIXO_CHAVE = "fotos/"

_cliente_s3 = None


def _obter_cliente_s3():
    """Cria o cliente S3 uma única vez (reaproveitado entre invocações)."""
    global _cliente_s3
    if _cliente_s3 is None:
        # Assinatura v4 é exigida por buckets com criptografia e em regiões novas
        _cliente_s3 = boto3.client("s3", config=Config(signature_version="s3v4"))
    return _cliente_s3


def _resposta(status, corpo):
    """Monta a resposta da HTTP API sempre em JSON (UTF-8)."""
    return {
        "statusCode": status,
        "headers": {"Content-Type": "application/json"},
        "body": json.dumps(corpo, ensure_ascii=False),
    }


def _ler_corpo(evento):
    """Converte o corpo do evento em dict. Lança ValueError se for inválido."""
    bruto = evento.get("body")
    if bruto is None or bruto == "":
        raise ValueError("corpo ausente")
    if evento.get("isBase64Encoded"):
        bruto = base64.b64decode(bruto).decode("utf-8")
    dados = json.loads(bruto)
    if not isinstance(dados, dict):
        raise ValueError("corpo deve ser um objeto JSON")
    return dados


def _tamanho_valido(tamanho):
    """Retorna True se o tamanho é inteiro, positivo e <= 5 MB."""
    # bool é subclasse de int, mas não é um tamanho válido
    if isinstance(tamanho, bool) or not isinstance(tamanho, int):
        return False
    return 0 < tamanho <= TAMANHO_MAXIMO_BYTES


def handler(evento, contexto=None):
    """Valida o pedido e devolve a URL pré-assinada de gravação e a chave."""
    bucket = os.environ.get(VARIAVEL_BUCKET)
    if not bucket:
        # Detalhe apenas no log; a resposta não expõe informações internas
        logger.error("Variável de ambiente %s não definida", VARIAVEL_BUCKET)
        return _resposta(500, {"erro": "Erro interno do servidor."})

    try:
        dados = _ler_corpo(evento or {})
    except (ValueError, UnicodeDecodeError):
        return _resposta(400, {"erro": "Corpo da requisição inválido."})

    content_type = dados.get("content_type")
    if not isinstance(content_type, str) or content_type not in TIPOS_PERMITIDOS:
        return _resposta(
            400,
            {"erro": "Tipo de arquivo não permitido. Use image/jpeg, image/png ou image/webp."},
        )

    tamanho = dados.get("tamanho")
    if tamanho is not None:
        if not _tamanho_valido(tamanho):
            return _resposta(
                400,
                {"erro": "Tamanho do arquivo inválido ou acima do limite de 5 MB."},
            )

    # Chave única: o nome original do arquivo não é usado, evitando colisões e
    # caracteres inesperados na chave do objeto
    chave = f"{PREFIXO_CHAVE}{uuid.uuid4()}.{TIPOS_PERMITIDOS[content_type]}"

    parametros = {"Bucket": bucket, "Key": chave, "ContentType": content_type}
    if tamanho is not None:
        # Faz o S3 rejeitar uploads com tamanho diferente do declarado
        parametros["ContentLength"] = tamanho

    try:
        url = _obter_cliente_s3().generate_presigned_url(
            "put_object",
            Params=parametros,
            ExpiresIn=EXPIRACAO_SEGUNDOS,
            HttpMethod="PUT",
        )
    except Exception:  # noqa: BLE001 - qualquer falha vira 500 genérico
        logger.exception("Falha ao gerar a URL pré-assinada")
        return _resposta(500, {"erro": "Erro interno do servidor."})

    # Log sem a URL (ela contém a assinatura) e sem credenciais
    logger.info("POST /fotografias/url-upload 200 chave=%s", chave)
    return _resposta(200, {"url": url, "chave": chave})
