# Documento de Design

## Overview

O Laboratório "AWS DynamoDB — Backup & Recovery" é uma aplicação web serverless de catálogo de produtos de informática, construída para servir de base prática ao estudo dos quatro mecanismos de proteção de dados do Amazon DynamoDB: **Point-in-Time Recovery (PITR)**, **On-Demand Backup**, **AWS Backup** e **Export/Import to/from S3**.

A aplicação em si (CRUD de produtos) é deliberadamente simples: sua função é gerar e consumir dados de teste, não demonstrar técnicas avançadas de frontend ou backend. A complexidade do laboratório está concentrada na infraestrutura de proteção de dados e no roteiro de testes que compara os quatro mecanismos entre si.

Toda a infraestrutura é criada manualmente pelo Aluno no Console AWS (em português, com nomes de recursos também em inglês), sem ferramentas de IaC. O design a seguir descreve a arquitetura que o Guia_Implantação (IMPLANTACAO.md) traduzirá em etapas de console, e que o Guia_Testes (TESTES.md) exercitará nos cinco testes práticos.

### Decisão de autenticação

A API precisa proteger os endpoints de escrita e exclusão (POST, PUT, DELETE e a geração de URL pré-assinada) sem exigir um serviço de identidade completo, já que o foco didático do laboratório é backup e recuperação, não gerenciamento de usuários.

**Decisão**: um **Lambda Authorizer do tipo REQUEST**, anexado à API Gateway HTTP API, que valida um **token fixo de acesso** (um segredo simples, tipo "senha de administrador") enviado pelo frontend no cabeçalho `Authorization`. O token é configurado como variável de ambiente do Autorizador (`ADMIN_TOKEN`), nunca incluído no código-fonte versionado.

Alternativas consideradas:

| Opção | Vantagens | Desvantagens | Decisão |
|---|---|---|---|
| Amazon Cognito (User Pool) | Solução de identidade completa, suporta múltiplos usuários, padrão de mercado | Adiciona uma etapa de infraestrutura extra não relacionada ao objetivo didático do laboratório (backup/recovery); mais etapas de console sem valor pedagógico aqui | Rejeitada |
| JWT Authorizer nativo da HTTP API apontando para um emissor externo | Nativo da HTTP API, sem Lambda extra | Exige um provedor de identidade (Cognito, Auth0, etc.) como emissor, mesmo problema do Cognito | Rejeitada |
| IAM Authorizer (SigV4) | Nativo, sem Lambda extra | Exige que o frontend assine requisições com credenciais AWS, o que viola o requisito de não expor credenciais AWS no frontend (7.6) | Rejeitada |
| **Lambda Authorizer REQUEST com token fixo** | Simples de implantar manualmente no console, não exige serviço de identidade adicional, mantém o foco do laboratório em backup/recovery, token armazenado fora do código-fonte | Não é multiusuário nem usa padrões de token (JWT); adequado apenas a um laboratório didático de um único Aluno | **Escolhida** |

O Autorizador retorna uma política IAM (`Allow`/`Deny`) para a API Gateway com base na comparação do token recebido com o valor armazenado em sua variável de ambiente. Isso satisfaz o Requisito 7 (autenticação e segurança da API) com a infraestrutura mínima necessária.

## Architecture

### Visão geral dos componentes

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

    subgraph Armazenamento_Estatico
        S3Static[Bucket_Estaticos]
        S3Photos[Bucket_Fotografias]
    end

    subgraph API
        APIGW[API Gateway HTTP API]
        Authorizer[Lambda Authorizer]
        LambdaCRUD[Função_Lambda - CRUD Produtos]
        LambdaUpload[Função_Lambda - URL Pré-assinada]
    end

    subgraph Dados
        DDB[(Tabela_Produtos)]
        DDBRestored[(Tabela_Restaurada)]
    end

    subgraph Protecao_de_Dados
        PITR[PITR 35 dias]
        OnDemand[On-Demand Backup]
        AWSBackup[AWS Backup - Vault + Plano]
        S3Export[Bucket_Exportacoes]
    end

    subgraph Observabilidade
        CWLogs[CloudWatch Logs]
    end

    Browser -->|HTTPS| R53 --> CF
    CF -->|OAC| S3Static
    CF -->|OAC| S3Photos
    ACM --- CF

    Browser -->|HTTPS + Authorization header| APIGW
    APIGW --> Authorizer
    APIGW --> LambdaCRUD
    APIGW --> LambdaUpload
    LambdaCRUD --> DDB
    LambdaUpload -->|URL pré-assinada| S3Photos
    LambdaCRUD --> CWLogs
    LambdaUpload --> CWLogs
    Authorizer --> CWLogs

    DDB -.-> PITR
    DDB -.-> OnDemand
    DDB -.-> AWSBackup
    DDB -.->|Export to S3| S3Export
    PITR -.->|Restore| DDBRestored
    OnDemand -.->|Restore| DDBRestored
    AWSBackup -.->|Restore| DDBRestored
    S3Export -.->|Import from S3| DDBRestored
    LambdaCRUD -.->|TABLE_NAME ajustável| DDBRestored
```

### Fluxo de requisição da aplicação

```mermaid
sequenceDiagram
    participant U as Aluno (Navegador)
    participant CF as CloudFront
    participant S3S as Bucket_Estaticos
    participant APIGW as API Gateway
    participant AUTH as Lambda Authorizer
    participant FN as Função_Lambda CRUD
    participant DDB as Tabela_Produtos

    U->>CF: GET / (SPA)
    CF->>S3S: OAC fetch
    S3S-->>CF: HTML/CSS/JS
    CF-->>U: Aplicação_Web

    U->>APIGW: GET /produtos
    APIGW->>FN: invoca (sem Autorizador)
    FN->>DDB: Scan (paginado)
    DDB-->>FN: itens
    FN-->>APIGW: 200 + lista
    APIGW-->>U: JSON

    U->>APIGW: POST /produtos (Authorization: token)
    APIGW->>AUTH: valida token
    AUTH-->>APIGW: Allow/Deny
    alt token válido
        APIGW->>FN: invoca
        FN->>DDB: PutItem
        FN-->>APIGW: 201 + produto
    else token inválido/ausente
        APIGW-->>U: 401
    end
    APIGW-->>U: resposta
```

### Decisões arquiteturais principais

1. **HTTP API em vez de REST API (API Gateway)**: menor custo, latência menor e suficiente para os verbos CRUD exigidos; suporta Lambda Authorizer do tipo REQUEST e CORS nativo (Requisito 7.5).
2. **Leitura pública (GET), escrita protegida (POST/PUT/DELETE)**: simplifica a navegação e a consulta do catálogo (uso típico de laboratório em sala), concentrando a autenticação apenas onde há risco de alteração de dados, conforme Requisito 7.1.
3. **Três buckets S3 distintos** (estáticos, fotografias, exportações): isola o ciclo de vida e as políticas de acesso de cada tipo de conteúdo, e reflete exatamente a separação pedida no Requisito 2.4 e usada nos testes (fotografias não fazem parte dos backups do DynamoDB — Requisito 10.6).
4. **TABLE_NAME como variável de ambiente da Função_Lambda**: permite, durante os testes de recuperação (Requisito 5.14, 12.9), redirecionar a aplicação para uma Tabela_Restaurada sem alterar código, apenas configuração e permissões IAM.
5. **DynamoDB em modo On-Demand**: evita a necessidade de dimensionar capacidade para uma carga de dados pequena e variável (até 100 produtos), conforme Requisito 8.3.

## Components and Interfaces

### 1. Aplicação_Web (frontend)

- SPA em HTML, CSS e JavaScript puro, sem frameworks (Requisito 3.1).
- Módulos lógicos (arquivos JS separados, sem build step):
  - `api.js`: encapsula chamadas `fetch` à API (GET/POST/PUT/DELETE e upload de fotografia), incluindo o cabeçalho `Authorization` quando necessário.
  - `dashboard.js`: calcula e renderiza quantidade de produtos, total em estoque e valor total do estoque (Requisito 3.3, 3.4).
  - `catalogo.js`: renderiza a listagem, aplica busca (case-insensitive) e filtro por categoria (Requisito 3.6–3.9, 3.15).
  - `formulario.js`: cadastro/edição de produtos, upload de fotografia, validação client-side básica e tratamento de mensagens de sucesso/erro (Requisito 3.10–3.14).
  - `auth.js`: tela de acesso, armazenamento do token em memória/sessão e inclusão nas requisições protegidas (Requisito 7.3).
  - `util.js`: formatação de moeda BRL, escaping de HTML (Requisito 3.5, 14.7).
- Hospedada no Bucket_Estaticos, entregue via CloudFront com OAC (Requisito 9.1, 9.2).

### 2. API (API Gateway HTTP API)

Rotas expostas:

| Método | Rota | Autenticação | Função associada |
|---|---|---|---|
| GET | /produtos | Não | Função_Lambda CRUD |
| GET | /produtos/{id} | Não | Função_Lambda CRUD |
| POST | /produtos | Sim (Autorizador) | Função_Lambda CRUD |
| PUT | /produtos/{id} | Sim (Autorizador) | Função_Lambda CRUD |
| DELETE | /produtos/{id} | Sim (Autorizador) | Função_Lambda CRUD |
| POST | /fotografias/url-upload | Sim (Autorizador) | Função_Lambda Upload |

CORS configurado para a origem do domínio do CloudFront, métodos GET/POST/PUT/DELETE/OPTIONS e cabeçalhos `Content-Type`/`Authorization` (Requisito 7.5).

### 3. Lambda Authorizer

- Tipo REQUEST, payload simples (não compatível com IAM), cacheável por um curto período (ex.: 60 segundos) para reduzir invocações repetidas.
- Lógica: lê o cabeçalho `Authorization`, compara com `ADMIN_TOKEN` (variável de ambiente), retorna `isAuthorized: true/false`.
- Implementado em Python, mesma linguagem das demais funções.

### 4. Função_Lambda CRUD de Produtos

- Roteamento interno por `method` + `path` (sem framework web, usando o evento da HTTP API v2 payload format).
- Responsabilidades:
  - `GET /produtos`: varredura completa (paginação via `LastEvaluatedKey`) e agregação de todos os itens (Requisito 5.2).
  - `GET /produtos/{id}`: `GetItem`; 404 se inexistente (Requisito 5.3, 5.4).
  - `POST /produtos`: valida payload, gera `produto_id` (UUID), define `data_criacao`/`data_atualizacao` (ISO 8601 UTC), `PutItem` (Requisito 5.5, 4.8).
  - `PUT /produtos/{id}`: valida payload, confirma existência, atualiza `data_atualizacao`, preserva `data_criacao`, `UpdateItem` (Requisito 5.6, 4.9).
  - `DELETE /produtos/{id}`: confirma existência, `DeleteItem`, retorna 204 (Requisito 5.7).
  - Validação centralizada de campos (nome, categoria, preco, estoque) retornando lista de campos inválidos em 400 (Requisito 5.8).
  - Tratamento de JSON inválido (400) e de exceções inesperadas/falhas do DynamoDB (500 genérico + log detalhado no CloudWatch) (Requisito 5.9, 5.10).
  - Todas as respostas em JSON com `Content-Type: application/json` (Requisito 5.11).
  - Log estruturado por requisição: método, caminho, status, produto_id (Requisito 5.12), sem registrar credenciais (Requisito 14.6).
  - Lê `TABLE_NAME` do ambiente; se ausente, loga erro e retorna 500 (Requisito 5.13, 5.15).

### 5. Função_Lambda de URL Pré-assinada (upload de fotografias)

- Recebe `nome_arquivo` e `content_type` (e opcionalmente `tamanho`) do frontend autenticado.
- Valida `content_type` em `{image/jpeg, image/png, image/webp}` e tamanho informado ≤ 5 MB (Requisito 6.3, 6.4).
- Gera chave única (UUID) no Bucket_Fotografias e uma URL pré-assinada de gravação (`put_object`) com `ExpiresIn=300` (Requisito 6.1, 6.2).
- Retorna a URL e a chave ao frontend, que faz o upload diretamente ao S3 (sem credenciais AWS no frontend — Requisito 6.7, 7.6).

### 6. Carga_Inicial

- Script Python (executado localmente pelo Aluno, usando Boto3 com credenciais locais da AWS CLI) que lê `produtos_iniciais.json` e grava cada produto na Tabela_Produtos usando `PutItem` com `ConditionExpression` de inexistência de `produto_id` (Requisito 4.6, 4.7).
- Produtos já existentes são ignorados silenciosamente (capturando `ConditionalCheckFailedException`), tornando a carga idempotente.

## Data Models

### Produto (Tabela_Produtos)

| Campo | Tipo (aplicação) | Tipo (DynamoDB) | Observações |
|---|---|---|---|
| produto_id | string (UUID) | S | Chave de partição |
| nome | string | S | Obrigatório, não vazio |
| categoria | string | S | Obrigatório, não vazio |
| descricao | string | S | Pode ser vazio |
| fotografia | string (chave S3) | S | Chave do objeto no Bucket_Fotografias |
| preco | number (decimal) | N | ≥ 0 |
| estoque | integer | N | ≥ 0, inteiro |
| data_criacao | string (ISO 8601 UTC) | S | Definida na criação, imutável |
| data_atualizacao | string (ISO 8601 UTC) | S | Atualizada em cada PUT |

Exemplo de item serializado (formato de baixo nível do DynamoDB):

```json
{
  "produto_id": {"S": "a1b2c3d4-..."},
  "nome": {"S": "Notebook Dell"},
  "categoria": {"S": "Notebooks"},
  "descricao": {"S": "Notebook Dell Inspiron 15, 16GB RAM"},
  "fotografia": {"S": "fotos/9f8e7d6c-....jpg"},
  "preco": {"N": "3499.90"},
  "estoque": {"N": "12"},
  "data_criacao": {"S": "2025-01-10T12:00:00Z"},
  "data_atualizacao": {"S": "2025-01-10T12:00:00Z"}
}
```

A camada de serialização (`decimal.Decimal` para `preco`, `int` para `estoque`) usa o conversor de tipos do Boto3 (`TypeSerializer`/`TypeDeserializer` ou `Table` resource), garantindo que a propriedade de ida e volta (Requisito 14.9) seja satisfeita pela própria biblioteca combinada com a validação de domínio da aplicação.

### Arquivo_Produtos_Iniciais (produtos_iniciais.json)

```json
[
  {
    "produto_id": "uuid-fixo-1",
    "nome": "Notebook Dell",
    "categoria": "Notebooks",
    "descricao": "...",
    "fotografia": "fotos/notebook-dell.jpg",
    "preco": 3499.90,
    "estoque": 12,
    "data_criacao": "2025-01-01T00:00:00Z",
    "data_atualizacao": "2025-01-01T00:00:00Z"
  }
]
```

Os dez produtos têm `produto_id` fixo e pré-atribuído no arquivo (não gerado em tempo de carga), de modo que reexecuções da Carga_Inicial sejam determinísticas e comparáveis entre tabelas restauradas (Requisito 4.3).

## Correctness Properties

*Uma propriedade é uma característica ou comportamento que deve se manter verdadeiro em todas as execuções válidas de um sistema — essencialmente, uma afirmação formal sobre o que o sistema deve fazer. As propriedades funcionam como ponte entre especificações legíveis por humanos e garantias de corretude verificáveis por máquina.*

### Property 1: Ida e volta da serialização do Produto

Para todo Produto válido, serializar o Produto para o formato de item do DynamoDB e desserializá-lo de volta deve produzir um Produto equivalente ao original em todos os campos.

**Validates: Requirements 14.9, 14.10**

### Property 2: Cálculo do valor total do estoque

Para toda lista de Produtos com preço e estoque válidos, o valor total do estoque calculado pelo dashboard deve ser igual à soma de `preco * estoque` de todos os Produtos da lista.

**Validates: Requirements 3.4**

### Property 3: Busca textual case-insensitive

Para toda lista de Produtos e todo texto de busca, o resultado da busca deve conter exatamente os Produtos cujo nome ou descrição contenham o texto buscado, independentemente de maiúsculas ou minúsculas, e nenhum outro.

**Validates: Requirements 3.7**

### Property 4: Filtro por categoria

Para toda lista de Produtos e toda categoria selecionada, o resultado do filtro deve conter exatamente os Produtos daquela categoria, e nenhum outro.

**Validates: Requirements 3.8**

### Property 5: Criação de Produto gera identificador único e timestamps consistentes

Para todo conjunto de dados válidos de criação de Produto, a Função_Lambda deve gerar um `produto_id` não vazio e único, e preencher `data_criacao` igual a `data_atualizacao`, ambas em formato ISO 8601 UTC válido.

**Validates: Requirements 4.8**

### Property 6: Atualização de Produto preserva data_criacao

Para todo Produto existente e todo conjunto de dados válidos de atualização, a Função_Lambda deve preservar o valor original de `data_criacao` e atualizar `data_atualizacao` para um valor igual ou posterior ao anterior.

**Validates: Requirements 4.9**

### Property 7: Listagem agrega todas as páginas de varredura

Para toda sequência de páginas de resultado retornadas pelo DynamoDB (simulada por mock), a Função_Lambda deve agregar todos os itens de todas as páginas em uma única lista de resposta, sem perder nem duplicar itens.

**Validates: Requirements 5.2**

### Property 8: Criação de Produto com dados válidos retorna 201 com o Produto criado

Para todo conjunto de dados válidos de Produto, uma requisição POST /produtos deve retornar status 201 com um corpo JSON cujos campos correspondem aos dados enviados, incluindo o cabeçalho Content-Type application/json.

**Validates: Requirements 5.5, 5.11**

### Property 9: Atualização de Produto com dados válidos retorna 200 com o Produto atualizado

Para todo Produto existente e todo conjunto de dados válidos de atualização, uma requisição PUT /produtos/{id} deve retornar status 200 com um corpo JSON refletindo os dados atualizados.

**Validates: Requirements 5.6**

### Property 10: Validação de campos inválidos retorna 400 com a lista correta de campos

Para todo corpo de requisição de criação ou atualização contendo qualquer combinação de nome vazio, categoria vazia, preco negativo ou não numérico, ou estoque negativo ou não inteiro, a Função_Lambda deve retornar status 400 com a lista exata dos campos inválidos presentes, e nenhum outro.

**Validates: Requirements 5.8**

### Property 11: Erros inesperados nunca expõem detalhes internos

Para toda exceção inesperada lançada pelo cliente do DynamoDB (simulada por mock), a Função_Lambda deve retornar status 500 com uma mensagem genérica em português do Brasil, sem incluir no corpo da resposta a mensagem ou o tipo da exceção original.

**Validates: Requirements 5.10**

### Property 12: Validação de tipo de arquivo da fotografia

Para toda string de tipo de conteúdo informada, a geração de URL pré-assinada deve aceitar somente `image/jpeg`, `image/png` ou `image/webp`, retornando status 400 para qualquer outro valor.

**Validates: Requirements 6.3**

### Property 13: Validação de tamanho da fotografia

Para todo tamanho informado de fotografia, a geração de URL pré-assinada deve retornar status 400 se, e somente se, o tamanho exceder 5 MB (5 * 1024 * 1024 bytes).

**Validates: Requirements 6.4**

### Property 14: Autorização rejeita credenciais inválidas ou ausentes

Para todo valor de cabeçalho Authorization inválido ou ausente, uma requisição a um endpoint protegido (POST, PUT, DELETE ou geração de URL pré-assinada) deve ser rejeitada com status 401, e nenhuma escrita deve ocorrer na Tabela_Produtos ou no Bucket_Fotografias.

**Validates: Requirements 7.1, 7.2**

### Property 15: Idempotência da Carga_Inicial

Para toda sequência de N execuções repetidas da Carga_Inicial sobre a mesma tabela (simulada), o conjunto de Produtos resultante após a N-ésima execução deve ser idêntico ao conjunto resultante após a primeira execução.

**Validates: Requirements 4.6, 14.11**

### Reflexão sobre redundância de propriedades

- As propriedades de Requisitos 14.9 e 14.10 (ida e volta de serialização) foram consolidadas na Property 1, pois o round-trip genérico (14.9) cobre também o caso concreto dos dez produtos do arquivo inicial (14.10), que será adicionalmente validado por um teste de exemplo direto com os dados reais.
- A exigência de `Content-Type: application/json` (Requisito 5.11) foi incorporada como verificação transversal na Property 8, em vez de constituir uma propriedade isolada, pois não há lógica própria de variação de input a testar além da resposta de criação.
- Os Requisitos 7.1 (exigência de autenticação) e 7.2 (rejeição de credencial inválida) foram consolidados na Property 14, pois validar a rejeição com qualquer credencial inválida/ausente já demonstra que a autenticação é exigida.
- O Requisito 4.6 (preservação de registros existentes na reexecução da Carga_Inicial) foi consolidado com 14.11 (idempotência) na Property 15, pois são a mesma afirmação sobre o mesmo mecanismo.

## Error Handling

| Camada | Cenário | Tratamento |
|---|---|---|
| Frontend | Falha de rede ou resposta de erro da API | Exibe mensagem de erro em português do Brasil com a descrição da falha (Requisito 3.14), sem quebrar o estado da listagem atual |
| Frontend | Exclusão solicitada | Exibe diálogo de confirmação antes de enviar DELETE (Requisito 3.12) |
| Frontend | Renderização de dados de Produto | Escapa conteúdo textual (nome, categoria, descrição) antes de inserir no DOM, prevenindo XSS (Requisito 14.7) |
| API / Autorizador | Token ausente ou inválido | Retorna 401 antes de invocar a Função_Lambda de destino; nenhuma alteração de dados ocorre (Requisito 7.2) |
| Função_Lambda CRUD | Corpo JSON malformado | 400 com mensagem em português do Brasil (Requisito 5.9) |
| Função_Lambda CRUD | Campos de domínio inválidos | 400 com lista dos campos inválidos (Requisito 5.8) |
| Função_Lambda CRUD | Recurso inexistente (GET/PUT/DELETE por id) | 404 com mensagem em português do Brasil (Requisito 5.4) |
| Função_Lambda CRUD | TABLE_NAME não definida | Loga erro no CloudWatch e retorna 500 (Requisito 5.15) |
| Função_Lambda CRUD | Exceção inesperada / falha do DynamoDB | Loga detalhes no CloudWatch; retorna 500 com mensagem genérica, sem detalhes internos no corpo (Requisito 5.10) |
| Função_Lambda Upload | Tipo de arquivo ou tamanho inválido | 400, sem gerar URL pré-assinada (Requisito 6.3, 6.4) |
| Carga_Inicial | Produto já existente (ConditionalCheckFailedException) | Ignorado silenciosamente, mantendo o registro existente (Requisito 4.6) |

Todos os erros da Função_Lambda seguem o mesmo formato de corpo JSON, por exemplo:

```json
{"erro": "Campos inválidos: preco, estoque"}
```

## Testing Strategy

O laboratório segue uma abordagem dupla de testes, conforme o Requisito 14.8 (testes automatizados executáveis localmente, sem acesso à conta AWS):

- **Testes unitários (exemplo)**: cobrem cenários específicos e condições de borda que não variam significativamente com o input — por exemplo, GET por id existente/inexistente, DELETE de produto existente, corpo JSON malformado, TABLE_NAME ausente, geração de URL pré-assinada com parâmetros válidos, validação dos dez produtos reais do Arquivo_Produtos_Iniciais.
- **Testes de propriedade (property-based testing)**: cobrem as 15 propriedades definidas acima, cada uma validando uma afirmação universal ("para todo...") sobre a lógica da aplicação, com geração aleatória de dados.

**Biblioteca escolhida**: [Hypothesis](https://hypothesis.readthedocs.io/) para Python, por ser a biblioteca de PBT padrão do ecossistema Python, com suporte nativo a `pytest`, estratégias compostas (`st.builds`, `st.text`, `st.decimals`, `st.integers`) adequadas aos tipos de Produto, e shrinking automático de contraexemplos.

**Configuração dos testes de propriedade**:
- Cada teste de propriedade executa no mínimo 100 iterações (`@settings(max_examples=100)`).
- Cada teste é identificado por um comentário no formato: `# Feature: dynamodb-backup-recovery-lab, Property {número}: {texto da propriedade}`.
- Chamadas ao DynamoDB e ao S3 são substituídas por mocks (`moto` ou `unittest.mock`), garantindo execução local sem acesso à conta AWS real e sem custo.
- O frontend (funções puras de `dashboard.js` e `catalogo.js`, como cálculo de total de estoque, busca e filtro) é testado com um executor de testes JavaScript que suporte PBT (por exemplo, [fast-check](https://fast-check.dev/) sobre Node.js), também com mínimo de 100 execuções por propriedade.

**Fora do escopo de testes automatizados** (cobertos apenas pelo Guia_Testes manual, por dependerem de infraestrutura real provisionada no console):
- Configuração da Tabela_Produtos (PITR, modo de capacidade, criptografia) — Requisito 8.
- Comportamento real do PITR, On-Demand Backup, AWS Backup e Export/Import to/from S3 — Requisito 10, 12.
- Configuração de CORS, CloudFront/OAC, Route 53 e ACM — Requisito 7.5, 9.
- Redirecionamento de TABLE_NAME para uma Tabela_Restaurada real com ajuste de permissões IAM — Requisito 5.14, 12.9/12.10.

Esses itens são de natureza declarativa/infraestrutural (sem lógica de código a variar com input) e, conforme a diretriz de PBT, são verificados no Guia_Implantação e no Guia_Testes por meio de passos de validação manual no Console_AWS, não por testes de propriedade.
