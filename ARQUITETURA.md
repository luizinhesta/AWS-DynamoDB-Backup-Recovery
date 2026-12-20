# ARQUITETURA — Loja Virtual à Prova de Falhas: PITR, Backup, Export S3 e Recuperação no DynamoDB

Este documento descreve a arquitetura do laboratório "Loja Virtual à Prova de Falhas": os componentes, o fluxo de uma requisição, o modelo de dados, o fluxo de backup e recuperação, as integrações e as permissões. Os passos de criação dos recursos estão no `IMPLANTACAO.md` e os testes de recuperação estão no `TESTES.md`.

A aplicação é um catálogo de produtos de informática. Ela é simples de propósito: serve para gerar e consumir dados de teste. O foco do laboratório é a proteção dos dados da tabela DynamoDB.

A arquitetura é totalmente serverless, sem instâncias EC2. O backend é escrito em Python com Boto3 e o frontend é uma SPA em HTML, CSS e JavaScript puros.

## 1. Diagrama da arquitetura

### 1.1 Visão geral em infográfico
![Infográfico "Como funciona": problema, acesso, arquitetura, dados, backup, segurança, implantação, serviços, validação e benefícios](imagens/infografico-dynamodb-backup-recovery.png)
*Infográfico com o resumo do funcionamento do laboratório, do problema aos benefícios da arquitetura.*

### 1.2 Diagrama com os serviços AWS
![Diagrama da arquitetura com os serviços AWS, a aplicação serverless e os quatro mecanismos de proteção e recuperação](imagens/arquitetura-dynamodb-backup-recovery.png)
*Diagrama com a entrega global, a aplicação serverless e os quatro caminhos de recuperação para uma nova tabela.*

### 1.3 Diagrama em Mermaid

```mermaid
graph TB
    subgraph Cliente
        Browser[Navegador do Aluno]
    end

    subgraph Entrega
        R53[Route 53]
        ACM[ACM us-east-1]
        CF[CloudFront + OAC]
    end

    subgraph Armazenamento_S3
        S3Static[Bucket_Estaticos]
        S3Photos[Bucket_Fotografias]
        S3Export[Bucket_Exportacoes]
    end

    subgraph API
        APIGW[API Gateway HTTP API]
        LambdaCRUD[Função_Lambda CRUD de produtos]
        LambdaUpload[Função_Lambda URL pré-assinada]
    end

    subgraph Dados
        DDB[(Tabela_Produtos<br/>lab-dynamodb-produtos)]
        DDBRestored[(Tabela_Restaurada)]
    end

    subgraph Protecao_de_Dados
        PITR[PITR - 35 dias]
        OnDemand[Backup sob demanda]
        AWSBackup[AWS Backup - Vault + Plano]
    end

    subgraph Observabilidade
        CWLogs[CloudWatch Logs]
    end

    Browser -->|HTTPS| R53 --> CF
    ACM --- CF
    CF -->|OAC| S3Static
    CF -->|OAC| S3Photos

    Browser -->|HTTPS| APIGW
    Browser -->|PUT com URL pré-assinada| S3Photos
    APIGW --> LambdaCRUD
    APIGW --> LambdaUpload
    LambdaCRUD --> DDB
    LambdaUpload -->|gera URL pré-assinada| S3Photos
    LambdaCRUD --> CWLogs
    LambdaUpload --> CWLogs

    DDB -.-> PITR
    DDB -.-> OnDemand
    DDB -.-> AWSBackup
    DDB -.->|Export to S3| S3Export
    PITR -.->|Restore| DDBRestored
    OnDemand -.->|Restore| DDBRestored
    AWSBackup -.->|Restore| DDBRestored
    S3Export -.->|Import from S3| DDBRestored
    LambdaCRUD -.->|TABLE_NAME apontando para a restaurada| DDBRestored
```

Linhas contínuas representam o fluxo da aplicação. Linhas tracejadas representam proteção de dados e recuperação, que são operações feitas pelo Aluno no Console AWS.

## 2. Responsabilidade de cada serviço

| Serviço | Responsabilidade no laboratório |
|---|---|
| Route 53 | Resolve o domínio da aplicação para a distribuição do CloudFront. |
| ACM | Emite o certificado HTTPS. O certificado usado pelo CloudFront precisa estar na região `us-east-1`. |
| CloudFront | Entrega a SPA e as fotografias por HTTPS, redireciona HTTP para HTTPS e acessa os buckets por Origin Access Control (OAC). Para rotas inexistentes da SPA, devolve o arquivo principal (`index.html`). |
| S3 `Bucket_Estaticos` | Guarda os arquivos do frontend (`index.html`, `css/`, `js/`). |
| S3 `Bucket_Fotografias` | Guarda as fotografias dos produtos, sob o prefixo `fotos/`. Recebe uploads diretos do navegador por URL pré-assinada. |
| S3 `Bucket_Exportacoes` | Recebe as exportações completas da tabela (Export to S3) e é a origem do Import from S3. |
| API Gateway (HTTP API) | Expõe as rotas REST, e configura o CORS. Não aplica autenticação. |
| Lambda CRUD | Implementa listar, consultar, criar, atualizar e excluir produtos no DynamoDB. |
| Lambda URL pré-assinada | Valida o tipo e o tamanho da fotografia e devolve uma URL de gravação temporária no `Bucket_Fotografias`. |
| DynamoDB | Armazena os produtos na tabela `lab-dynamodb-produtos`. |
| AWS Backup | Executa backups automatizados da tabela, em um Backup_Vault, com retenção de sete dias. |
| IAM | Define os papéis de privilégio mínimo das funções Lambda e as permissões de backup e restauração. |
| CloudWatch Logs | Recebe os logs das duas funções Lambda. |

## 3. Fluxo frontend, backend e banco

### 3.1 Frontend

O código está em `frontend/` e não usa framework nem etapa de build. Os módulos JavaScript são:

| Arquivo | Função |
|---|---|
| `js/config.js` | Define `URL_API` (URL base da HTTP API) e `DOMINIO_FOTOGRAFIAS` (domínio do CloudFront). Não contém credenciais. |
| `js/api.js` | Chamadas `fetch` à API e envio da fotografia ao S3. |
| `js/catalogo.js` | Listagem, busca sem diferenciar maiúsculas de minúsculas e filtro por categoria. |
| `js/dashboard.js` | Quantidade de produtos, total em estoque e valor total do estoque. |
| `js/formulario.js` | Cadastro e edição de produtos, incluindo o upload da fotografia. |
| `js/util.js` | Formatação de moeda (BRL) e escape de HTML. |
| `js/app.js` | Inicialização e ligação dos módulos. |

O frontend nunca usa credenciais AWS.

### 3.2 API

| Método | Rota | Função |
|---|---|---|
| GET | `/produtos` | Lambda CRUD |
| GET | `/produtos/{id}` | Lambda CRUD |
| POST | `/produtos` | Lambda CRUD |
| PUT | `/produtos/{id}` | Lambda CRUD |
| DELETE | `/produtos/{id}` | Lambda CRUD |
| POST | `/fotografias/url-upload` | Lambda URL pré-assinada |

Nenhuma rota exige autenticação. O CORS fica restrito à origem do domínio da aplicação, aos métodos GET, POST, PUT, DELETE e OPTIONS e ao cabeçalho `Content-Type`. O CORS só controla quais sites o navegador deixa chamar a API. Ele não impede chamadas feitas por outras ferramentas, como `curl`.

### 3.3 Lambda CRUD (`backend/crud/`)

- `handler.py` (`lambda_handler`) roteia por método e caminho, usando o evento da HTTP API no formato de payload 2.0.
- `modelo.py` valida os campos, gera `produto_id` e timestamps e converte entre produto e item do DynamoDB.
- `GET /produtos` faz um `Scan` e segue `LastEvaluatedKey` até a última página.
- `POST` grava com `ConditionExpression` `attribute_not_exists(produto_id)`. `PUT` e `DELETE` usam `attribute_exists(produto_id)`, e uma falha da condição vira 404.
- `PUT` preserva `data_criacao` e atualiza `data_atualizacao`.
- Campos inválidos geram 400 com a lista `campos_invalidos`. JSON malformado também gera 400.
- Falhas inesperadas geram 500 com mensagem genérica. O detalhe vai só para o CloudWatch Logs.
- O nome da tabela vem da variável de ambiente `TABLE_NAME`, lida a cada invocação. Sem ela, a função registra o erro e retorna 500.
- O log de cada requisição contém método, caminho, status e `produto_id`, sem cabeçalhos, corpo ou credenciais.

### 3.4 Lambda de URL pré-assinada (`backend/upload/`)

1. O frontend envia `content_type` e, opcionalmente, `tamanho`.
2. A função aceita só `image/jpeg`, `image/png` e `image/webp`, com tamanho de até 5 MB.
3. Ela gera uma chave `fotos/<uuid>.<extensão>` no `Bucket_Fotografias`. O nome original do arquivo não é usado.
4. Ela devolve `{"url": ..., "chave": ...}`. A URL de gravação (`PUT`) vale 300 segundos.
5. O navegador envia o arquivo direto ao S3 com essa URL.
6. A chave é salva no campo `fotografia` do produto. A listagem monta a imagem a partir do `DOMINIO_FOTOGRAFIAS` mais a chave.

O bucket é lido pelo CloudFront e recebe a gravação do navegador. Por isso o `Bucket_Fotografias` precisa de uma regra de CORS que permita `PUT` a partir do domínio da aplicação. O `IMPLANTACAO.md` descreve essa configuração.

### 3.5 Banco

A Função_Lambda CRUD é o único componente da aplicação que lê e grava na `Tabela_Produtos`. A função de upload não acessa o DynamoDB.

## 4. Modelo de dados

Tabela `lab-dynamodb-produtos`:

- Chave de partição: `produto_id` (String). Sem chave de classificação.
- Capacidade On-Demand.
- Criptografia em repouso habilitada.
- Sem índices secundários.
- PITR habilitado, com janela de 35 dias.

| Campo | Tipo no DynamoDB | Observações |
|---|---|---|
| `produto_id` | S | Chave de partição, um UUID. |
| `nome` | S | Obrigatório. |
| `categoria` | S | Obrigatório. |
| `descricao` | S | Pode ser vazio. |
| `fotografia` | S | Chave do objeto no `Bucket_Fotografias` (por exemplo `fotos/notebook-dell.jpg`). |
| `preco` | N | Maior ou igual a zero. |
| `estoque` | N | Inteiro maior ou igual a zero. |
| `data_criacao` | S | ISO 8601 UTC. Definida na criação e preservada nas atualizações. |
| `data_atualizacao` | S | ISO 8601 UTC. Atualizada em cada `PUT`. |

A tabela guarda apenas a chave da fotografia, não a imagem.

### Carga inicial

O arquivo `dados/produtos_iniciais.json` contém dez produtos com `produto_id` fixo. O script `scripts/carga_inicial.py` grava esses produtos com `PutItem` e condição de inexistência, e ignora os que já existem. Reexecutar o script não altera registros existentes. Os identificadores fixos permitem comparar a tabela original com as tabelas restauradas.

O nome da tabela é informado com `--tabela` ou pela variável de ambiente `TABLE_NAME`. O script usa as credenciais locais da AWS CLI. As fotografias de exemplo são geradas por `scripts/gerar_fotografias.py` e ficam em `fotografias/`.

## 5. Fluxo de backup e recuperação

### 5.1 Mecanismos de proteção

| Mecanismo | O que protege | Como é configurado |
|---|---|---|
| PITR | Permite restaurar a tabela para qualquer segundo dos últimos 35 dias. | Habilitado na própria tabela. |
| Backup sob demanda | Cria um instantâneo da tabela no momento em que o Aluno o solicita. | Criado manualmente no DynamoDB, na implantação. |
| AWS Backup | Cria backups agendados da tabela em um Backup_Vault, com retenção de sete dias. | Plano_Backup com a tabela associada como recurso protegido. |
| Export to S3 | Gera uma cópia completa dos dados da tabela como arquivos no `Bucket_Exportacoes`. | Exportação completa feita na implantação. A exportação exige o PITR habilitado. |

### 5.2 Recuperação

```mermaid
flowchart LR
    DDB[(Tabela_Produtos)]
    PITR[PITR]
    OD[Backup sob demanda]
    AWSB[AWS Backup]
    EXP[Export em S3]
    NEW[(Tabela_Restaurada<br/>nova tabela)]
    APP[Função_Lambda CRUD]

    DDB --> PITR -->|Restore to point in time| NEW
    DDB --> OD -->|Restore backup| NEW
    DDB --> AWSB -->|Restore| NEW
    DDB --> EXP -->|Import from S3| NEW
    NEW -.->|TABLE_NAME + permissões IAM| APP
```

Todos os mecanismos criam uma **nova tabela**. Nenhuma recuperação sobrescreve a `Tabela_Produtos`. O Aluno compara o conteúdo da `Tabela_Restaurada` com o esperado e, se quiser usá-la na aplicação, faz o seguinte:

1. Altera a variável de ambiente `TABLE_NAME` da Função_Lambda CRUD para o nome da tabela restaurada.
2. Ajusta a política IAM da função para permitir acesso à nova tabela.

A aplicação não precisa de mudança de código. As Tabelas_Restauradas não são excluídas automaticamente pelo laboratório.

Uma tabela restaurada ou importada não herda toda a configuração da original. Confira, por exemplo, o PITR e a política IAM, e configure o que for necessário na nova tabela.

### 5.3 Fotografias não fazem parte dos backups do DynamoDB

Os backups do DynamoDB (PITR, backup sob demanda, AWS Backup e Export to S3) protegem somente os itens da tabela `lab-dynamodb-produtos`. As imagens ficam no `Bucket_Fotografias`, e a tabela guarda só a chave de cada imagem (campo `fotografia`).

Consequências:

- Restaurar a tabela recupera a chave da fotografia, mas não a imagem. Se o objeto for apagado do bucket, nenhuma restauração do DynamoDB o recupera.
- Se a fotografia continuar no bucket, um produto restaurado volta a exibir a imagem normalmente.
- Por isso o `TESTES.md` orienta o Aluno a manter as fotografias no bucket durante todos os testes.

## 6. Integrações

| Origem | Destino | Como se integram |
|---|---|---|
| Navegador | CloudFront | HTTPS no domínio da aplicação, resolvido pelo Route 53. |
| CloudFront | `Bucket_Estaticos` e `Bucket_Fotografias` | Origin Access Control (OAC). Os buckets bloqueiam todo acesso público. |
| Navegador | API Gateway | HTTPS com CORS restrito à origem da aplicação. |
| API Gateway | Lambdas CRUD e de upload | Integração Lambda proxy, evento no formato de payload 2.0. |
| Lambda CRUD | DynamoDB | Boto3 (`Scan`, `GetItem`, `PutItem`, `DeleteItem`), tabela indicada por `TABLE_NAME`. |
| Lambda de upload | `Bucket_Fotografias` | Boto3 gera a URL pré-assinada com `s3v4`. Nenhuma chamada ao S3 é feita pela função. |
| Navegador | `Bucket_Fotografias` | `PUT` direto com a URL pré-assinada. |
| DynamoDB | `Bucket_Exportacoes` | Export to S3 (arquivos da tabela). |
| `Bucket_Exportacoes` | Nova tabela | Import from S3. |
| DynamoDB | AWS Backup | Recurso protegido pelo Plano_Backup. |
| Lambdas | CloudWatch Logs | Logs de cada invocação. |

### Variáveis de ambiente

| Função | Variável | Uso |
|---|---|---|
| Lambda CRUD | `TABLE_NAME` | Nome da tabela. Muda para apontar a uma Tabela_Restaurada. |
| Lambda de upload | `BUCKET_FOTOGRAFIAS` | Nome do `Bucket_Fotografias`. |

## 7. Permissões

Cada função Lambda tem um papel IAM próprio de privilégio mínimo.

| Papel | Permissões necessárias |
|---|---|
| Lambda CRUD | `dynamodb:Scan`, `dynamodb:GetItem`, `dynamodb:PutItem` e `dynamodb:DeleteItem` na `Tabela_Produtos` (e na Tabela_Restaurada, quando a aplicação for apontada para ela). Escrita de logs no CloudWatch. |
| Lambda de upload | `s3:PutObject` no prefixo `fotos/` do `Bucket_Fotografias` (a URL pré-assinada herda as permissões do papel). Escrita de logs no CloudWatch. |
| CloudFront (OAC) | Política dos buckets `Bucket_Estaticos` e `Bucket_Fotografias` que permite `s3:GetObject` ao serviço CloudFront, restrita à distribuição. |
| AWS Backup | Papel de serviço do AWS Backup com a política gerenciada de backup do DynamoDB. A restauração usa a política gerenciada de restauração. |

Pontos de segurança:

- Os três buckets bloqueiam todo acesso público. A leitura externa passa só pelo CloudFront.
- O frontend não contém credenciais AWS. O upload usa uma URL pré-assinada de 300 segundos.
- A API não tem autenticação (veja a seção 8).

## 8. Decisão: API sem autenticação

**Contexto.** O laboratório trata de backup e recuperação do DynamoDB, e não de gerenciamento de usuários. Um mecanismo de autenticação acrescenta recursos e etapas de console sem relação com o objetivo.

**Decisão.** A HTTP API não usa autorizador. As rotas de escrita (`POST`, `PUT`, `DELETE` e `POST /fotografias/url-upload`) ficam abertas, para que o Aluno cadastre e exclua produtos pelo navegador durante os testes.

**Limitações aceitas.** Qualquer pessoa com o URL da API pode alterar e excluir produtos e gerar URLs de upload de fotografia. Isso é aceitável apenas em um laboratório didático, em conta de estudo e por tempo limitado. Para reduzir a exposição, não divulgue o URL da API e exclua os recursos ao terminar. Não use este desenho em produção.
