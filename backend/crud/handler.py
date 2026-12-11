"""Handler da Função_Lambda CRUD de Produtos (HTTP API, payload format 2.0).

Rotas atendidas (roteamento interno por método + caminho):
- GET    /produtos
- GET    /produtos/{id}
- POST   /produtos
- PUT    /produtos/{id}
- DELETE /produtos/{id}

O nome da tabela vem da variável de ambiente TABLE_NAME, lida a cada invocação,
para que o Aluno possa apontar a função para uma Tabela_Restaurada.

Detalhes de erros inesperados vão somente para o CloudWatch Logs. A resposta
500 traz sempre uma mensagem genérica. Nenhuma credencial é registrada em log.
"""

import base64
import json
import logging
import os

import boto3
from botocore.exceptions import ClientError

try:  # execução no Lambda (módulos na raiz do pacote) ou nos testes
    import modelo
except ImportError:  # pragma: no cover
    from backend.crud import modelo

logger = logging.getLogger()
logger.setLevel(logging.INFO)

CABECALHOS = {"Content-Type": "application/json"}

MSG_ERRO_INTERNO = "Erro interno do servidor. Tente novamente mais tarde."
MSG_NAO_ENCONTRADO = "Produto não encontrado."
MSG_ROTA_INEXISTENTE = "Rota não encontrada."
MSG_METODO_NAO_PERMITIDO = "Método não permitido."
MSG_JSON_INVALIDO = "O corpo da requisição não é um JSON válido."
MSG_CAMPOS_INVALIDOS = "Há campos inválidos na requisição."


def _obter_tabela(nome_tabela):
    """Cria o acesso à tabela DynamoDB (uma vez por invocação)."""
    return boto3.resource("dynamodb").Table(nome_tabela)


def _resposta(status, corpo=None):
    """Monta a resposta HTTP. O status 204 não tem corpo."""
    resposta = {"statusCode": status, "headers": dict(CABECALHOS)}
    resposta["body"] = "" if status == 204 or corpo is None else json.dumps(corpo, ensure_ascii=False)
    return resposta


def _erro(status, mensagem, **extras):
    """Resposta de erro no formato {"erro": "..."}."""
    return _resposta(status, {"erro": mensagem, **extras})


def _codigo_erro_aws(exc):
    """Extrai o código de erro de um ClientError, ou None."""
    if isinstance(exc, ClientError):
        return exc.response.get("Error", {}).get("Code")
    return None


def _extrair_metodo_caminho(evento):
    """Obtém método e caminho do evento da HTTP API v2 (com fallback para v1)."""
    http = (evento.get("requestContext") or {}).get("http") or {}
    metodo = (http.get("method") or evento.get("httpMethod") or "").upper()
    caminho = evento.get("rawPath") or http.get("path") or evento.get("path") or ""
    return metodo, caminho


def _segmentos(caminho):
    """Divide o caminho em segmentos, ignorando barras duplicadas e finais."""
    return [s for s in caminho.split("/") if s]


def _ler_corpo_json(evento):
    """Lê o corpo da requisição como JSON. Levanta ValueError se for inválido."""
    corpo = evento.get("body")
    if corpo is None or corpo == "":
        raise ValueError("corpo vazio")
    if evento.get("isBase64Encoded"):
        corpo = base64.b64decode(corpo).decode("utf-8")
    return json.loads(corpo)


def _listar(tabela):
    """Varre a tabela inteira, seguindo LastEvaluatedKey até a última página."""
    itens = []
    argumentos = {}
    while True:
        pagina = tabela.scan(**argumentos)
        itens.extend(pagina.get("Items", []))
        chave = pagina.get("LastEvaluatedKey")
        if not chave:
            break
        argumentos["ExclusiveStartKey"] = chave
    return _resposta(200, [modelo.item_para_produto(i) for i in itens]), None


def _obter(tabela, produto_id):
    item = tabela.get_item(Key={"produto_id": produto_id}).get("Item")
    if item is None:
        return _erro(404, MSG_NAO_ENCONTRADO), produto_id
    return _resposta(200, modelo.item_para_produto(item)), produto_id


def _criar(tabela, evento):
    try:
        dados = _ler_corpo_json(evento)
    except (ValueError, UnicodeDecodeError):
        return _erro(400, MSG_JSON_INVALIDO), None
    invalidos = modelo.validar_produto(dados)
    if invalidos:
        return _erro(400, MSG_CAMPOS_INVALIDOS, campos_invalidos=invalidos), None
    produto = modelo.criar_produto(dados)
    tabela.put_item(
        Item=modelo.produto_para_item(produto),
        ConditionExpression="attribute_not_exists(produto_id)",
    )
    return _resposta(201, produto), produto["produto_id"]


def _atualizar(tabela, produto_id, evento):
    try:
        dados = _ler_corpo_json(evento)
    except (ValueError, UnicodeDecodeError):
        return _erro(400, MSG_JSON_INVALIDO), produto_id
    invalidos = modelo.validar_produto(dados)
    if invalidos:
        return _erro(400, MSG_CAMPOS_INVALIDOS, campos_invalidos=invalidos), produto_id
    item = tabela.get_item(Key={"produto_id": produto_id}).get("Item")
    if item is None:
        return _erro(404, MSG_NAO_ENCONTRADO), produto_id
    produto = modelo.atualizar_produto(modelo.item_para_produto(item), dados)
    try:
        # A condição evita recriar um produto excluído entre a leitura e a gravação.
        tabela.put_item(
            Item=modelo.produto_para_item(produto),
            ConditionExpression="attribute_exists(produto_id)",
        )
    except ClientError as exc:
        if _codigo_erro_aws(exc) == "ConditionalCheckFailedException":
            return _erro(404, MSG_NAO_ENCONTRADO), produto_id
        raise
    return _resposta(200, produto), produto_id


def _excluir(tabela, produto_id):
    try:
        tabela.delete_item(
            Key={"produto_id": produto_id},
            ConditionExpression="attribute_exists(produto_id)",
        )
    except ClientError as exc:
        if _codigo_erro_aws(exc) == "ConditionalCheckFailedException":
            return _erro(404, MSG_NAO_ENCONTRADO), produto_id
        raise
    return _resposta(204), produto_id


def _rotear(evento, metodo, segmentos, tabela):
    """Despacha para a operação correta. Retorna (resposta, produto_id)."""
    if not segmentos or segmentos[0] != "produtos" or len(segmentos) > 2:
        return _erro(404, MSG_ROTA_INEXISTENTE), None

    if len(segmentos) == 1:
        if metodo == "GET":
            return _listar(tabela)
        if metodo == "POST":
            return _criar(tabela, evento)
        return _erro(405, MSG_METODO_NAO_PERMITIDO), None

    produto_id = segmentos[1]
    if metodo == "GET":
        return _obter(tabela, produto_id)
    if metodo == "PUT":
        return _atualizar(tabela, produto_id, evento)
    if metodo == "DELETE":
        return _excluir(tabela, produto_id)
    return _erro(405, MSG_METODO_NAO_PERMITIDO), produto_id


def _registrar(metodo, caminho, status, produto_id):
    """Log estruturado da requisição (sem cabeçalhos, corpo nem credenciais)."""
    logger.info(
        json.dumps(
            {"metodo": metodo, "caminho": caminho, "status": status, "produto_id": produto_id},
            ensure_ascii=False,
        )
    )


def lambda_handler(evento, contexto=None):
    """Ponto de entrada da Função_Lambda."""
    metodo, caminho = "", ""
    produto_id = None
    try:
        metodo, caminho = _extrair_metodo_caminho(evento or {})
        nome_tabela = os.environ.get("TABLE_NAME")
        if not nome_tabela:
            logger.error("Variável de ambiente TABLE_NAME não está definida.")
            resposta = _erro(500, MSG_ERRO_INTERNO)
        else:
            resposta, produto_id = _rotear(
                evento, metodo, _segmentos(caminho), _obter_tabela(nome_tabela)
            )
    except Exception:  # noqa: BLE001 - qualquer falha inesperada vira 500 genérico
        # Detalhes (incluindo o traceback) ficam somente no CloudWatch Logs.
        logger.exception("Erro inesperado ao processar a requisição.")
        resposta = _erro(500, MSG_ERRO_INTERNO)

    _registrar(metodo, caminho, resposta["statusCode"], produto_id)
    return resposta
