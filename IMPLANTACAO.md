# IMPLANTAÇÃO — Loja Virtual à Prova de Falhas: PITR, Backup, Export S3 e Recuperação no DynamoDB

Este guia leva você, passo a passo, da conta AWS vazia até o laboratório completo: aplicação web, API, tabela DynamoDB e todos os mecanismos de proteção de dados configurados. Toda a infraestrutura é criada manualmente no **Console AWS (AWS Management Console)** em português. Os nomes de menus, campos e opções aparecem também em inglês, entre parênteses, porque o texto exato pode variar um pouco entre versões do console.

Nenhuma ferramenta de provisionamento automatizado é usada. A linha de comando aparece apenas para empacotar as funções e executar a carga inicial.

> **Aviso.** A API deste laboratório **não tem autenticação**. Qualquer pessoa que souber o URL da API pode criar, alterar e excluir produtos. Use somente em conta de estudo, não divulgue o URL e exclua os recursos ao terminar o laboratório.

**A implantação só está concluída depois das etapas 14, 24 e 25**, que validam a aplicação, os backups e a Exportação_S3.

## Ordem das 25 etapas

| Bloco | Etapas |
|---|---|
| Base | 1 Região e nomenclatura · 2 Buckets S3 · 3 IAM · 4 Tabela DynamoDB |
| Backend | 5 Lambdas · 6 API Gateway · 7 Integração API Gateway/Lambda · 8 Inserção dos dez produtos |
| Frontend e entrega | 9 Frontend no S3 · 10 Fotografias · 11 Certificado ACM · 12 CloudFront e OAC · 13 Domínio no Route 53 · 14 Validação da aplicação |
| Proteção de dados | 15 PITR · 16 Backup_Sob_Demanda · 17 Backup_Vault · 18 Plano_Backup · 19 Retenção de sete dias · 20 Associação da tabela ao plano · 21 Backup inicial pelo AWS_Backup · 22 Bucket de exportações · 23 Exportação_S3 completa |
| Validação | 24 Backups e exportação · 25 Validação final |

## Pré-requisitos

- Conta AWS com permissão administrativa para o laboratório.
- Uma **zona hospedada pública (public hosted zone)** no Route 53 para o domínio que você vai usar. Se o domínio ainda não está no Route 53, crie a zona em **Route 53 > Zonas hospedadas (Hosted zones) > Criar zona hospedada (Create hosted zone)** e aponte os servidores de nomes (NS) no registrador do domínio.
- AWS CLI instalada e configurada (`aws configure`) com credenciais que permitam `dynamodb:PutItem` na tabela. Python 3.12 ou superior com `pip`.
- Este repositório clonado localmente. Os comandos abaixo usam PowerShell e partem da raiz do projeto.

---

## Etapa 1 — Região e nomenclatura

**Objetivo.** Fixar a Região_Principal e os nomes de todos os recursos antes de criar qualquer coisa.

1. No canto superior direito do console, abra o seletor de região e escolha **Leste dos EUA (N. da Virgínia) — `us-east-1`** (US East (N. Virginia)). Use essa região em todo o guia.
2. Anote o **ID da conta** (Account ID): menu do usuário no canto superior direito. Ele aparece abaixo como `ID_CONTA`.
3. Escolha o domínio da aplicação, por exemplo `lab.seudominio.com.br`. Ele aparece abaixo como `DOMINIO`. A origem da aplicação é `https://DOMINIO`.
4. Use a tabela abaixo como nomenclatura em todo o guia e no `TESTES.md`.

| Recurso | Nome |
|---|---|
| Região_Principal | `us-east-1` (todos os recursos, inclusive o certificado ACM do CloudFront) |
| Tabela_Produtos | `lab-dynamodb-produtos` |
| Bucket_Estaticos | `lab-dynamodb-estaticos-ID_CONTA` |
| Bucket_Fotografias | `lab-dynamodb-fotografias-ID_CONTA` |
| Bucket_Exportacoes | `lab-dynamodb-exportacoes-ID_CONTA` |
| Política de logs | `lab-dynamodb-politica-logs` |
| Política e papel da Lambda CRUD | `lab-dynamodb-politica-crud` / `lab-dynamodb-role-crud` |
| Política e papel da Lambda de upload | `lab-dynamodb-politica-upload` / `lab-dynamodb-role-upload` |
| Política e papel do AWS_Backup | `lab-dynamodb-politica-backup` / `lab-dynamodb-role-backup` |
| Funções Lambda | `lab-dynamodb-fn-crud`, `lab-dynamodb-fn-upload` |
| API (HTTP API) | `lab-dynamodb-api` |
| Backup_Sob_Demanda inicial | `lab-dynamodb-produtos-backup-inicial` |
| Backup_Vault | `lab-dynamodb-vault` |
| Plano_Backup / regra | `lab-dynamodb-plano-diario` / `lab-dynamodb-regra-diaria` |

Etiqueta (tag) opcional em todos os recursos: `Projeto = lab-dynamodb-backup-recovery`.

**Resultado esperado.** O seletor de região exibe **N. da Virgínia (us-east-1)**. Você tem anotados `ID_CONTA` e `DOMINIO`, e a zona hospedada pública do domínio aparece em **Route 53 > Zonas hospedadas**.

---

## Etapa 2 — Buckets S3 (estáticos e fotografias)

**Objetivo.** Criar os dois buckets privados que o CloudFront servirá. O bucket de exportações é criado na etapa 22.

Acesse **S3 > Buckets > Criar bucket (Create bucket)** e crie duas vezes, com estes campos:

| Campo | Valor |
|---|---|
| Tipo de bucket (Bucket type) | Uso geral (General purpose) |
| Nome do bucket (Bucket name) | `lab-dynamodb-estaticos-ID_CONTA` e, no segundo, `lab-dynamodb-fotografias-ID_CONTA` |
| Região da AWS (AWS Region) | `us-east-1` |
| Propriedade de objeto (Object Ownership) | ACLs desabilitadas (ACLs disabled), proprietário do bucket aplicado (Bucket owner enforced) |
| Bloquear todo o acesso público (Block all public access) | **Marcado**, com as quatro opções marcadas |
| Versionamento de bucket (Bucket Versioning) | Desabilitar (Disable) |
| Tipo de criptografia (Encryption type) | Chaves gerenciadas pelo Amazon S3, SSE-S3 (Server-side encryption with Amazon S3 managed keys) |
| Chave de bucket (Bucket Key) | Habilitar (Enable) |

### CORS do Bucket_Fotografias

O navegador envia a fotografia direto ao S3 com uma URL pré-assinada (método `PUT`). Sem CORS no bucket, o envio falha.

1. Abra o bucket `lab-dynamodb-fotografias-ID_CONTA` > aba **Permissões (Permissions)** > **Compartilhamento de recursos entre origens (CORS)** > **Editar (Edit)**.
2. Cole o JSON abaixo, trocando `DOMINIO`, e salve.

```json
[
  {
    "AllowedOrigins": ["https://DOMINIO"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": [],
    "MaxAgeSeconds": 3000
  }
]
```

> `DOMINIO` é o endereço exato que aparece na barra do navegador ao abrir a aplicação (por exemplo, `https://dynamodb.seudominio.com`), com `https://` e sem barra no final. Use o mesmo valor aqui, no CORS da API (etapa 6) e no CloudFront (etapa 12). Uma origem diferente, mesmo que seja outro subdomínio do mesmo domínio, faz o navegador bloquear a chamada.

**Resultado esperado.** Em **S3 > Buckets**, os dois buckets aparecem em `us-east-1`, ambos com o rótulo **Bucket e objetos não públicos (Bucket and objects not public)** na coluna de acesso. A aba Permissões do Bucket_Fotografias mostra a configuração de CORS salva.

---

## Etapa 3 — IAM (papéis e políticas de privilégio mínimo)

**Objetivo.** Criar uma política de logs compartilhada, uma política para cada função e o papel de serviço do AWS_Backup. Substitua `REGIAO` por `us-east-1` e `ID_CONTA` pelo ID da sua conta em todos os JSONs.

> Se o editor de políticas marcar uma linha `Resource` com um ícone vermelho, ainda sobrou um marcador (`REGIAO` ou `ID_CONTA`) nesse ARN. Exemplo correto: `arn:aws:logs:us-east-1:123456789012:*`.

Acesse **IAM > Políticas (Policies) > Criar política (Create policy)** > aba **JSON**. Para cada política, cole o JSON, clique em **Avançar (Next)**, informe o nome e salve.

### 3.1 Política de logs — `lab-dynamodb-politica-logs`

Permite gravar logs somente nos grupos das funções do laboratório.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "CriarGrupoDeLogs",
      "Effect": "Allow",
      "Action": "logs:CreateLogGroup",
      "Resource": "arn:aws:logs:REGIAO:ID_CONTA:*"
    },
    {
      "Sid": "GravarLogs",
      "Effect": "Allow",
      "Action": ["logs:CreateLogStream", "logs:PutLogEvents"],
      "Resource": "arn:aws:logs:REGIAO:ID_CONTA:log-group:/aws/lambda/lab-dynamodb-fn-*:*"
    }
  ]
}
```

### 3.2 Política da Lambda CRUD — `lab-dynamodb-politica-crud`

O código usa apenas `Scan`, `GetItem`, `PutItem` e `DeleteItem`, somente na Tabela_Produtos.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AcessoATabelaProdutos",
      "Effect": "Allow",
      "Action": [
        "dynamodb:Scan",
        "dynamodb:GetItem",
        "dynamodb:PutItem",
        "dynamodb:DeleteItem"
      ],
      "Resource": "arn:aws:dynamodb:REGIAO:ID_CONTA:table/lab-dynamodb-produtos"
    }
  ]
}
```

> Nos testes de recuperação (`TESTES.md`, Teste 05), você acrescentará o ARN de cada Tabela_Restaurada ao campo `Resource` desta política antes de alterar `TABLE_NAME`.

### 3.3 Política da Lambda de upload — `lab-dynamodb-politica-upload`

A URL pré-assinada herda as permissões do papel. Basta gravar objetos no prefixo `fotos/`.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "GravarFotografias",
      "Effect": "Allow",
      "Action": "s3:PutObject",
      "Resource": "arn:aws:s3:::lab-dynamodb-fotografias-ID_CONTA/fotos/*"
    }
  ]
}
```

### 3.4 Política do AWS_Backup — `lab-dynamodb-politica-backup`

Permite que o AWS Backup crie, descreva, apague e restaure backups apenas de tabelas com o prefixo `lab-dynamodb-produtos` (a tabela original e as tabelas restauradas dos testes).

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "BackupDasTabelasDoLaboratorio",
      "Effect": "Allow",
      "Action": [
        "dynamodb:DescribeTable",
        "dynamodb:ListTagsOfResource",
        "dynamodb:CreateBackup",
        "dynamodb:StartAwsBackupJob"
      ],
      "Resource": "arn:aws:dynamodb:REGIAO:ID_CONTA:table/lab-dynamodb-produtos*"
    },
    {
      "Sid": "GerenciarBackupsDoLaboratorio",
      "Effect": "Allow",
      "Action": [
        "dynamodb:DescribeBackup",
        "dynamodb:DeleteBackup"
      ],
      "Resource": "arn:aws:dynamodb:REGIAO:ID_CONTA:table/lab-dynamodb-produtos*/backup/*"
    },
    {
      "Sid": "RestaurarEmNovaTabela",
      "Effect": "Allow",
      "Action": [
        "dynamodb:RestoreTableFromAwsBackup",
        "dynamodb:DescribeTable",
        "dynamodb:CreateTable",
        "dynamodb:UpdateTable",
        "dynamodb:TagResource"
      ],
      "Resource": "arn:aws:dynamodb:REGIAO:ID_CONTA:table/lab-dynamodb-produtos*"
    },
    {
      "Sid": "ListarBackupsEOrigemDeTags",
      "Effect": "Allow",
      "Action": [
        "dynamodb:ListBackups",
        "tag:GetResources"
      ],
      "Resource": "*"
    }
  ]
}
```

> `dynamodb:ListBackups` e `tag:GetResources` não aceitam restrição por recurso, por isso usam `"Resource": "*"`. Todas as demais ações ficam restritas às tabelas do laboratório.

### 3.5 Papéis (roles)

Acesse **IAM > Funções (Roles) > Criar função (Create role)**.

**a) Papéis das Lambdas.** Crie dois papéis:

| Campo | Valor |
|---|---|
| Tipo de entidade confiável (Trusted entity type) | Serviço da AWS (AWS service) |
| Caso de uso (Use case) | Lambda |
| Permissões (Permissions) | `lab-dynamodb-role-crud`: `lab-dynamodb-politica-logs` + `lab-dynamodb-politica-crud` |
| | `lab-dynamodb-role-upload`: `lab-dynamodb-politica-logs` + `lab-dynamodb-politica-upload` |
| Nome da função (Role name) | Conforme a coluna anterior |

**b) Papel do AWS_Backup — `lab-dynamodb-role-backup`.**

| Campo | Valor |
|---|---|
| Tipo de entidade confiável | Política de confiança personalizada (Custom trust policy) |
| Política de confiança | JSON abaixo |
| Permissões | `lab-dynamodb-politica-backup` |
| Nome da função | `lab-dynamodb-role-backup` |

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Service": "backup.amazonaws.com" },
      "Action": "sts:AssumeRole"
    }
  ]
}
```

**Resultado esperado.** Em **IAM > Funções**, aparecem os três papéis `lab-dynamodb-role-*` (crud, upload e backup). Ao abrir `lab-dynamodb-role-crud`, a aba Permissões lista exatamente `lab-dynamodb-politica-logs` e `lab-dynamodb-politica-crud`. O papel `lab-dynamodb-role-backup` mostra `backup.amazonaws.com` na aba Relações de confiança (Trust relationships).

**Capturas de tela**

![Políticas lab-dynamodb-politica-* criadas no IAM](<imagens/imagem (95).png>)
*Políticas `lab-dynamodb-politica-*` criadas no IAM*

---

## Etapa 4 — Tabela DynamoDB

**Objetivo.** Criar a Tabela_Produtos. O PITR é habilitado e confirmado na etapa 15.

Acesse **DynamoDB > Tabelas (Tables) > Criar tabela (Create table)**.

| Campo | Valor |
|---|---|
| Nome da tabela (Table name) | `lab-dynamodb-produtos` |
| Chave de partição (Partition key) | `produto_id`, tipo **String** |
| Chave de classificação (Sort key) | Em branco (nenhuma) |
| Configurações da tabela (Table settings) | **Personalizar configurações (Customize settings)** |
| Classe da tabela (Table class) | DynamoDB Standard |
| Modo de capacidade (Capacity mode) | **Sob demanda (On-demand)** |
| Índices secundários (Secondary indexes) | Nenhum |
| Criptografia em repouso (Encryption at rest) | **Pertencente ao Amazon DynamoDB (Owned by Amazon DynamoDB)**. A criptografia em repouso fica sempre ativa |
| Proteção contra exclusão (Deletion protection) | Padrão do console |

Clique em **Criar tabela (Create table)**.

**Resultado esperado.** A tabela `lab-dynamodb-produtos` aparece com status **Ativa (Active)**. Na aba **Configurações adicionais (Additional settings)**, o modo de capacidade é **Sob demanda**, e a aba **Índices (Indexes)** está vazia. A chave de partição exibida é `produto_id (String)`.

---

## Etapa 5 — Funções Lambda

**Objetivo.** Empacotar o código e criar as duas funções.

### 5.1 Empacotar (PowerShell, na raiz do projeto)

Cada `.zip` deve ter os arquivos **na raiz do pacote**, sem pasta intermediária. O runtime já inclui o Boto3.

```powershell
New-Item -ItemType Directory -Force -Path "$env:TEMP\lab-dynamodb" | Out-Null

# CRUD: handler.py + modelo.py (o handler importa modelo)
Compress-Archive -Force -DestinationPath "$env:TEMP\lab-dynamodb\crud.zip" `
  -Path backend\crud\handler.py, backend\crud\modelo.py

# Upload de fotografias: somente handler.py
Compress-Archive -Force -DestinationPath "$env:TEMP\lab-dynamodb\upload.zip" `
  -Path backend\upload\handler.py
```

Os pacotes ficam em `%TEMP%\lab-dynamodb\` (por exemplo, `C:\Users\<usuário>\AppData\Local\Temp\lab-dynamodb\`), fora do repositório, por isso não aparecem no editor. Para abrir a pasta: `explorer "$env:TEMP\lab-dynamodb"`.

### 5.2 Criar as funções

Acesse **Lambda > Funções (Functions) > Criar função (Create function) > Criar do zero (Author from scratch)**. Crie as duas:

| Campo | CRUD | Upload |
|---|---|---|
| Nome da função (Function name) | `lab-dynamodb-fn-crud` | `lab-dynamodb-fn-upload` |
| Runtime | Python 3.12 | Python 3.12 |
| Arquitetura (Architecture) | x86_64 | x86_64 |
| Função de execução (Execution role) | Usar uma função existente (Use an existing role): `lab-dynamodb-role-crud` | `lab-dynamodb-role-upload` |

Depois de criar cada função:

1. Aba **Código (Code) > Fazer upload de (Upload from) > Arquivo .zip (.zip file)** e envie o pacote correspondente.
2. Em **Configurações de runtime (Runtime settings) > Editar (Edit)**, defina o **Manipulador (Handler)**:

| Função | Pacote | Handler |
|---|---|---|
| `lab-dynamodb-fn-crud` | `crud.zip` | `handler.lambda_handler` |
| `lab-dynamodb-fn-upload` | `upload.zip` | `handler.handler` |

> O arquivo da função CRUD é `handler.py`, e a função de entrada nele se chama `lambda_handler`. Por isso o handler dela é `handler.lambda_handler`. A função de upload usa `handler.handler`.

3. Aba **Configuração (Configuration) > Configuração geral (General configuration) > Editar**:

| Função | Memória (Memory) | Tempo limite (Timeout) |
|---|---|---|
| CRUD | 256 MB | 10 s |
| Upload | 128 MB | 10 s |

4. Aba **Configuração > Variáveis de ambiente (Environment variables) > Editar > Adicionar variável de ambiente (Add environment variable)**:

| Função | Chave (Key) | Valor (Value) |
|---|---|---|
| CRUD | `TABLE_NAME` | `lab-dynamodb-produtos` |
| Upload | `BUCKET_FOTOGRAFIAS` | `lab-dynamodb-fotografias-ID_CONTA` |

**Resultado esperado.** As duas funções aparecem em **Lambda > Funções** com runtime Python 3.12. Em cada uma, a aba Código mostra `handler.py` (e `modelo.py` na CRUD), o Handler está como na tabela acima e as variáveis de ambiente estão salvas. No console de teste (**Testar (Test)**), um evento `{}` na função de upload sem o campo `content_type` retorna `statusCode` 400, o que confirma que `BUCKET_FOTOGRAFIAS` foi lido.

**Capturas de tela**

![As duas funções Lambda, em Python 3.12](<imagens/imagem (87).png>)
*As duas funções Lambda, em Python 3.12*

![Função CRUD com handler.py e modelo.py na raiz do pacote](<imagens/imagem (98).png>)
*Função CRUD com handler.py e modelo.py na raiz do pacote*

---

## Etapa 6 — API Gateway (HTTP API e CORS)

**Objetivo.** Criar a API vazia e configurar o CORS. As rotas entram na etapa 7.

Acesse **API Gateway > Criar API (Create API) > HTTP API > Construir (Build)**.

| Campo | Valor |
|---|---|
| Nome da API (API name) | `lab-dynamodb-api` |
| Integrações (Integrations) | Nenhuma por enquanto |
| Estágios (Stages) | `$default`, com **Implantação automática (Auto-deploy)** habilitada |

### 6.1 CORS

Em **API > CORS > Configurar (Configure)**:

| Campo | Valor |
|---|---|
| Access-Control-Allow-Origin | `https://DOMINIO` (somente esta origem, sem `*`) |
| Access-Control-Allow-Methods | `GET`, `POST`, `PUT`, `DELETE`, `OPTIONS` |
| Access-Control-Allow-Headers | `content-type` |
| Access-Control-Expose-Headers | Em branco |
| Access-Control-Max-Age | `300` |
| Access-Control-Allow-Credentials | Desabilitado |

Salve.

**Resultado esperado.** A API `lab-dynamodb-api` aparece em **API Gateway** com o tipo HTTP e o URL de invocação (Invoke URL) no formato `https://ID_DA_API.execute-api.us-east-1.amazonaws.com`. Anote esse URL. A aba CORS mostra a origem `https://DOMINIO`, os cinco métodos e o cabeçalho `content-type`.

---

## Etapa 7 — Integração API Gateway / Lambda

**Objetivo.** Criar as seis rotas e ligá-las às funções.

Acesse **API > Rotas (Routes) > Criar (Create)** e crie cada rota. Crie **as seis**, inclusive `POST /fotografias/url-upload`. Sem ela, o cadastro com fotografia falha no navegador com a mensagem "Não foi possível conectar ao servidor". Depois, para cada uma, abra a rota e use **Anexar integração (Attach integration) > Criar e anexar uma integração (Create and attach an integration)**:

| Rota (Route) | Integração |
|---|---|
| `GET /produtos` | Lambda `lab-dynamodb-fn-crud` |
| `GET /produtos/{id}` | Lambda `lab-dynamodb-fn-crud` |
| `POST /produtos` | Lambda `lab-dynamodb-fn-crud` |
| `PUT /produtos/{id}` | Lambda `lab-dynamodb-fn-crud` |
| `DELETE /produtos/{id}` | Lambda `lab-dynamodb-fn-crud` |
| `POST /fotografias/url-upload` | Lambda `lab-dynamodb-fn-upload` |

Campos da integração: **Tipo de integração (Integration type)** = Função Lambda (Lambda function); **Versão do formato da carga útil (Payload format version)** = 2.0. Não anexe autorizador a nenhuma rota.

> Use sempre **Criar e anexar uma integração** e escolha a função na lista. Assim o console adiciona à função a permissão para o API Gateway invocá-la. Sem essa permissão, a rota retorna `500 {"message":"Internal Server Error"}`, mesmo com a função funcionando no teste do console. Confira em **Lambda > função > Configuração > Permissões > Política baseada em recursos**: deve existir uma instrução com o principal `apigateway.amazonaws.com`.

> Não crie rotas `OPTIONS`. A API responde ao preflight pelo CORS configurado na etapa 6.

Teste ainda sem o frontend (substitua `URL_DA_API` pelo URL de invocação):

```powershell
curl.exe -i URL_DA_API/produtos
curl.exe -i -X POST URL_DA_API/produtos -H "Content-Type: application/json" -d "{}"
curl.exe -i -X POST URL_DA_API/fotografias/url-upload -H "Content-Type: application/json" -d '{\"content_type\":\"image/jpeg\",\"tamanho\":1000}'
```

**Resultado esperado.** Em **Rotas**, as seis rotas aparecem com a integração Lambda. Nos testes:

- `GET /produtos` retorna **200** com uma lista (vazia, `[]`, antes da carga inicial).
- `POST /produtos` com corpo `{}` retorna **400** com a lista de campos inválidos, o que prova que a função foi executada e validou a entrada. Nenhum dado é gravado.
- `POST /fotografias/url-upload` retorna **200** com os campos `url` e `chave`. Um **404** indica que a rota não foi criada. Um **500** com `{"message":"Internal Server Error"}` indica falta de permissão de invocação (veja a nota acima).

**Capturas de tela**

![As seis rotas da API, sem autorizador anexado](<imagens/imagem (91).png>)
*As seis rotas da API, sem autorizador anexado*

![Integração da rota POST /produtos com a função CRUD (formato 2.0)](<imagens/imagem (90).png>)
*Integração da rota POST /produtos com a função CRUD (formato 2.0)*

![Teste com curl: GET retorna 200 com lista vazia e POST com corpo vazio retorna 400](<imagens/imagem (4).png>)
*Teste com curl: GET retorna 200 com lista vazia e POST com corpo vazio retorna 400*

---

## Etapa 8 — Inserção dos dez produtos (Carga_Inicial)

**Objetivo.** Gravar os dez produtos de `dados/produtos_iniciais.json` na Tabela_Produtos.

Há duas formas. Escolha uma.

### 8.1 Pela API (sem credenciais AWS na sua máquina)

Use esta forma se você não tem a AWS CLI configurada. Ela envia os produtos pela rota `POST /produtos`, criada na etapa 7. Na raiz do projeto, em PowerShell (substitua `URL_DA_API`):

```powershell
$api = "URL_DA_API"
$produtos = Get-Content dados\produtos_iniciais.json -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($p in $produtos) {
  $corpo = @{
    nome = $p.nome; categoria = $p.categoria; descricao = $p.descricao
    fotografia = $p.fotografia; preco = $p.preco; estoque = $p.estoque
  } | ConvertTo-Json
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($corpo)
  $r = Invoke-RestMethod -Method Post -Uri "$api/produtos" -ContentType "application/json; charset=utf-8" -Body $bytes
  "{0} -> {1}" -f $r.nome, $r.produto_id
}
```

O corpo é enviado em bytes UTF-8 para preservar os acentos. A Lambda gera novos `produto_id` e datas. Execute **uma única vez**: cada execução cria dez produtos novos.

> No Windows PowerShell 5.1, os acentos podem aparecer trocados na saída do terminal (por exemplo, `mecÃ¢nico`). É só a exibição. No navegador e no DynamoDB os dados aparecem corretos.

### 8.2 Pelo script (com a AWS CLI configurada)

Na raiz do projeto, em PowerShell:

```powershell
pip install boto3
$env:AWS_DEFAULT_REGION = "us-east-1"
python scripts/carga_inicial.py --tabela lab-dynamodb-produtos
```

O script usa as credenciais da AWS CLI e grava cada produto com `PutItem` e a condição `attribute_not_exists(produto_id)`. Ele é idempotente. Se você executá-lo de novo, os produtos existentes são mantidos e contados como ignorados. O nome da tabela também pode vir da variável de ambiente `TABLE_NAME`.

O erro `UnrecognizedClientException: The security token included in the request is invalid` indica credenciais AWS ausentes ou expiradas na máquina. Renove-as (`aws configure` ou `aws sso login`) e confirme com `aws sts get-caller-identity`, ou use a forma 8.1.

**Resultado esperado.** Na forma 8.1, aparecem dez linhas `Nome -> produto_id`. Na forma 8.2, o script imprime:

```
Carga inicial concluída na tabela 'lab-dynamodb-produtos'.
Produtos inseridos: 10
Produtos ignorados (já existiam): 0
```

Em **DynamoDB > Tabelas > `lab-dynamodb-produtos` > Explorar itens da tabela (Explore table items)**, o **Scan** retorna 10 itens. Na forma 8.2, uma segunda execução do script mostra `inseridos: 0` e `ignorados: 10`. `curl.exe URL_DA_API/produtos` retorna os dez produtos.

**Capturas de tela**

![Carga pela API (forma 8.1): dez produtos criados. Os acentos trocados são só da exibição do PowerShell 5.1](<imagens/imagem (6).png>)
*Carga pela API (forma 8.1): dez produtos criados. Os acentos trocados são só da exibição do PowerShell 5.1*

---

## Etapa 9 — Publicação do frontend no S3

**Objetivo.** Ajustar o `config.js` e publicar a aplicação no Bucket_Estaticos.

1. Abra `frontend/js/config.js` e substitua os valores de exemplo:

```javascript
// URL base da HTTP API (API Gateway), sem barra no final.
export const URL_API = 'https://ID_DA_API.execute-api.us-east-1.amazonaws.com';

// Domínio que serve as fotografias (o mesmo da aplicação), sem barra no final.
export const DOMINIO_FOTOGRAFIAS = 'https://DOMINIO';
```

   `URL_API` é o URL de invocação anotado na etapa 6. `DOMINIO_FOTOGRAFIAS` usa o mesmo domínio da aplicação, porque as fotografias saem da mesma distribuição CloudFront (etapa 12). Esse arquivo não deve conter credenciais AWS.

2. Acesse **S3 > `lab-dynamodb-estaticos-ID_CONTA` > Carregar (Upload) > Adicionar arquivos (Add files) / Adicionar pasta (Add folder)**. Envie **somente**:
   - `frontend/index.html`
   - a pasta `frontend/css`
   - a pasta `frontend/js`

   Não envie `frontend/tests`, `package.json`, `package-lock.json` nem `node_modules`.

3. Clique em **Carregar (Upload)**.

**Resultado esperado.** A raiz do bucket lista `index.html`, `css/` e `js/`. Em `js/`, estão `api.js`, `app.js`, `catalogo.js`, `config.js`, `dashboard.js`, `formulario.js` e `util.js`. Ao abrir `js/config.js` no console (**Abrir (Open)**), os valores são os do seu ambiente, e não os de exemplo.

---

## Etapa 10 — Publicação das fotografias

**Objetivo.** Enviar as dez fotografias ao Bucket_Fotografias, com as chaves exatamente iguais às do campo `fotografia` dos produtos.

1. Em **S3 > `lab-dynamodb-fotografias-ID_CONTA`**, clique em **Criar pasta (Create folder)**, nome `fotos`, e crie.
2. Entre em `fotos/` e use **Carregar > Adicionar arquivos**. Envie os dez arquivos `.jpg` de `fotografias/`:

| Chave no S3 (e campo `fotografia`) |
|---|
| `fotos/notebook-dell.jpg` |
| `fotos/monitor-lg-27.jpg` |
| `fotos/teclado-mecanico.jpg` |
| `fotos/mouse-sem-fio.jpg` |
| `fotos/ssd-nvme-1tb.jpg` |
| `fotos/memoria-ram-16gb.jpg` |
| `fotos/headset-usb.jpg` |
| `fotos/webcam-full-hd.jpg` |
| `fotos/roteador-wifi-6.jpg` |
| `fotos/pen-drive-128gb.jpg` |

Não envie `LICENCAS.md` nem `.gitkeep`. As novas fotografias cadastradas pela aplicação também usam o prefixo `fotos/` (`fotos/<uuid>.<extensão>`).

**Resultado esperado.** A pasta `fotos/` do Bucket_Fotografias contém dez objetos `.jpg`, com os nomes da tabela acima e tamanho maior que zero. A exibição das imagens no navegador é validada nas etapas 12 e 14.

---

## Etapa 11 — Certificado ACM em us-east-1

**Objetivo.** Emitir o certificado HTTPS do domínio. O CloudFront só aceita certificados da região **us-east-1**.

1. Confirme que o seletor de região continua em **Leste dos EUA (N. da Virgínia) — `us-east-1`** (US East (N. Virginia)). É a mesma região do restante do laboratório, então não é preciso trocar.
2. Acesse **Certificate Manager > Solicitar (Request) > Solicitar um certificado público (Request a public certificate)**.

| Campo | Valor |
|---|---|
| Nome de domínio totalmente qualificado (Fully qualified domain name) | `DOMINIO` |
| Método de validação (Validation method) | **Validação de DNS (DNS validation)** |
| Algoritmo de chave (Key algorithm) | RSA 2048 |

3. Clique em **Solicitar**. Abra o certificado e clique em **Criar registros no Route 53 (Create records in Route 53)** > **Criar registros**.
4. Aguarde a validação (normalmente poucos minutos).

**Resultado esperado.** Em **Certificate Manager (us-east-1)**, o certificado de `DOMINIO` mostra o status **Emitido (Issued)**. Na zona hospedada, existe um registro CNAME de validação do ACM.

---

## Etapa 12 — CloudFront e OAC

**Objetivo.** Publicar a aplicação e as fotografias por HTTPS, sem acesso público direto aos buckets.

Acesse **CloudFront > Distribuições (Distributions) > Criar distribuição (Create distribution)**.

### 12.1 Origem e comportamento padrão (aplicação)

| Campo | Valor |
|---|---|
| Domínio de origem (Origin domain) | O bucket `lab-dynamodb-estaticos-ID_CONTA` (endpoint S3, não o de site estático) |
| Acesso à origem (Origin access) | **Configurações de controle de acesso à origem, recomendado (Origin access control settings)** |
| Controle de acesso à origem (Origin access control) | **Criar novo OAC (Create new OAC)**: nome `lab-dynamodb-oac`, assinatura **Assinar solicitações, recomendado (Sign requests)**, tipo S3 |
| Política de protocolo do visualizador (Viewer protocol policy) | **Redirecionar HTTP para HTTPS (Redirect HTTP to HTTPS)** |
| Métodos HTTP permitidos (Allowed HTTP methods) | GET, HEAD |
| Política de cache (Cache policy) | CachingOptimized |
| Web Application Firewall (WAF) | Não habilitar |
| Nomes de domínio alternativos (Alternate domain name, CNAME) | `DOMINIO` |
| Certificado SSL personalizado (Custom SSL certificate) | O certificado da etapa 11 |
| Objeto raiz padrão (Default root object) | `index.html` |

Clique em **Criar distribuição**.

### 12.2 Política do Bucket_Estaticos

Após criar, o console oferece **Copiar política (Copy policy)**. Vá em **S3 > `lab-dynamodb-estaticos-ID_CONTA` > Permissões > Política do bucket (Bucket policy) > Editar** e cole a política abaixo (troque `ID_CONTA` e `ID_DA_DISTRIBUICAO`).

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "PermitirLeituraSomenteDoCloudFront",
      "Effect": "Allow",
      "Principal": { "Service": "cloudfront.amazonaws.com" },
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::lab-dynamodb-estaticos-ID_CONTA/*",
      "Condition": {
        "StringEquals": {
          "AWS:SourceArn": "arn:aws:cloudfront::ID_CONTA:distribution/ID_DA_DISTRIBUICAO"
        }
      }
    }
  ]
}
```

### 12.3 Origem e comportamento das fotografias

Na distribuição, aba **Origens (Origins) > Criar origem (Create origin)**:

| Campo | Valor |
|---|---|
| Domínio de origem | `lab-dynamodb-fotografias-ID_CONTA` |
| Acesso à origem | Origin access control settings, reutilizando `lab-dynamodb-oac` |

Aba **Comportamentos (Behaviors) > Criar comportamento (Create behavior)**:

| Campo | Valor |
|---|---|
| Padrão de caminho (Path pattern) | `fotos/*` |
| Origem (Origin) | A origem do Bucket_Fotografias |
| Política de protocolo do visualizador | Redirecionar HTTP para HTTPS |
| Métodos HTTP permitidos | GET, HEAD |
| Política de cache | CachingOptimized |

Aplique a política abaixo em **S3 > `lab-dynamodb-fotografias-ID_CONTA` > Permissões > Política do bucket** (a mesma estrutura, com o bucket de fotografias):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "PermitirLeituraSomenteDoCloudFront",
      "Effect": "Allow",
      "Principal": { "Service": "cloudfront.amazonaws.com" },
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::lab-dynamodb-fotografias-ID_CONTA/*",
      "Condition": {
        "StringEquals": {
          "AWS:SourceArn": "arn:aws:cloudfront::ID_CONTA:distribution/ID_DA_DISTRIBUICAO"
        }
      }
    }
  ]
}
```

### 12.4 Rotas inexistentes da SPA

Aba **Páginas de erro (Error pages) > Criar resposta de erro personalizada (Create custom error response)**. Crie duas:

| Código de erro HTTP (HTTP error code) | Caminho da página de resposta (Response page path) | Código de resposta HTTP (HTTP response code) | TTL mínimo (Error caching minimum TTL) |
|---|---|---|---|
| 403: Proibido (Forbidden) | `/index.html` | 200: OK | 10 |
| 404: Não encontrado (Not found) | `/index.html` | 200: OK | 10 |

Os dois códigos são necessários porque o S3 privado devolve 403 para chaves inexistentes.

**Resultado esperado.** Em **CloudFront > Distribuições**, a distribuição mostra status **Implantado (Deployed)**, com `DOMINIO` como nome de domínio alternativo e o certificado do ACM. As duas origens usam OAC. Os comportamentos são `fotos/*` e o padrão (`Default (*)`), ambos com redirecionamento HTTP para HTTPS. Acessar `https://ID_DA_DISTRIBUICAO.cloudfront.net/` carrega a página, e `https://ID_DA_DISTRIBUICAO.cloudfront.net/fotos/notebook-dell.jpg` exibe a imagem. O URL direto do objeto no S3 retorna **Acesso negado (Access Denied)**.

**Capturas de tela**

![Distribuição do CloudFront com o domínio alternativo e o certificado do ACM](<imagens/imagem (1).png>)
*Distribuição do CloudFront com o domínio alternativo e o certificado do ACM*

---

## Etapa 13 — Domínio no Route 53

**Objetivo.** Apontar `DOMINIO` para a distribuição.

Acesse **Route 53 > Zonas hospedadas > sua zona > Criar registro (Create record)**. Crie dois registros:

| Campo | Registro A | Registro AAAA |
|---|---|---|
| Nome do registro (Record name) | O subdomínio de `DOMINIO` (por exemplo `lab`) | O mesmo |
| Tipo de registro (Record type) | A | AAAA |
| Alias | Habilitado | Habilitado |
| Rotear tráfego para (Route traffic to) | Alias para distribuição do CloudFront (Alias to CloudFront distribution) | O mesmo |
| Distribuição | A da etapa 12 | A mesma |
| Política de roteamento (Routing policy) | Roteamento simples (Simple routing) | Roteamento simples |
| Avaliar integridade do alvo (Evaluate target health) | Não | Não |

**Resultado esperado.** A zona mostra os registros A e AAAA de `DOMINIO` com alias para `*.cloudfront.net`. O comando `nslookup DOMINIO` retorna endereços do CloudFront (pode levar alguns minutos). Abrir `https://DOMINIO` carrega a aplicação com cadeado HTTPS, e `http://DOMINIO` redireciona para HTTPS.

**Capturas de tela**

![Registro A (alias) do domínio apontando para o CloudFront](<imagens/imagem (93).png>)
*Registro A (alias) do domínio apontando para o CloudFront*

---

## Etapa 14 — Validação da aplicação

**Objetivo.** Confirmar que a aplicação funciona de ponta a ponta. Ao final, a tabela deve continuar com exatamente dez produtos.

1. Abra `https://DOMINIO`. A aplicação abre direto no catálogo, sem tela de acesso.
2. Verifique a listagem e o dashboard.
3. Teste a pesquisa e o filtro por categoria. Digite `notebook` (em minúsculas) e confirme que o Notebook Dell aparece.
4. Clique em **Novo produto**, preencha nome, categoria, descrição, preço e estoque, **envie uma fotografia** JPEG, PNG ou WebP de até 5 MB e salve.
5. Confirme que o novo produto aparece com a imagem. Edite o preço e salve.
6. Exclua o produto de teste, confirmando o diálogo de exclusão. Se desejar, exclua também o objeto `fotos/<uuid>.<extensão>` criado por ele em **S3 > Bucket_Fotografias**. Isso é opcional neste ponto.
7. Abra `https://DOMINIO/qualquer-rota` e confirme que a aplicação carrega.

**Resultado esperado.**

- O catálogo mostra **10 produtos**, cada um com fotografia, nome, categoria, preço em reais e estoque. O dashboard mostra quantidade 10.
- A criação com fotografia, a edição e a exclusão exibem mensagem de sucesso e atualizam a listagem e o dashboard. Em **DynamoDB > Explorar itens**, o produto de teste existe após a criação (com `fotografia` iniciando em `fotos/`) e desaparece após a exclusão.
- Ao final, o Scan da tabela retorna **10 itens**.
- Em **CloudWatch > Grupos de logs (Log groups)** existem `/aws/lambda/lab-dynamodb-fn-crud`, `/aws/lambda/lab-dynamodb-fn-upload`.

**Capturas de tela**

![Cadastro de produto com fotografia concluído](<imagens/imagem (20).png>)
*Cadastro de produto com fotografia concluído*

![Produto de teste gravado na tabela (Scan com 11 itens)](<imagens/imagem (27).png>)
*Produto de teste gravado na tabela (Scan com 11 itens)*

![Confirmação da exclusão do produto de teste](<imagens/imagem (29).png>)
*Confirmação da exclusão do produto de teste*

![Depois da exclusão, o catálogo volta a 10 produtos](<imagens/imagem (30).png>)
*Depois da exclusão, o catálogo volta a 10 produtos*

---

## Etapa 15 — Confirmação do PITR de 35 dias

**Objetivo.** Habilitar o Point-in-Time Recovery e confirmar a janela de 35 dias.

1. Acesse **DynamoDB > Tabelas > `lab-dynamodb-produtos` > aba Backups**.
2. Na seção **Recuperação para um ponto no tempo (Point-in-time recovery, PITR)**, clique em **Editar (Edit)**.
3. Marque **Ativar a recuperação para um ponto no tempo (Turn on point-in-time recovery)**.
4. Em **Período de recuperação (Recovery period)**, selecione **35 dias (35 days)**, que é o máximo.
5. Clique em **Salvar alterações (Save changes)**.

**Resultado esperado.** A seção PITR mostra **Ativado (On)**, **Período de recuperação: 35 dias** e preenche os campos **Data e hora mais antigas para restauração (Earliest restore date)** e **Data e hora mais recentes para restauração (Latest restore date)**. A janela de 35 dias passa a valer a partir do momento em que você ativou o PITR. Anote o horário da ativação.

**Capturas de tela**

![PITR ativado com período de recuperação de 35 dias](<imagens/imagem (28).png>)
*PITR ativado com período de recuperação de 35 dias*

---

## Etapa 16 — Backup_Sob_Demanda inicial

**Objetivo.** Criar o backup manual inicial (On-Demand Backup) do DynamoDB.

Em **DynamoDB > Tabelas > `lab-dynamodb-produtos` > aba Backups > Backups sob demanda (On-demand backups) > Criar backup (Create backup)**:

| Campo | Valor |
|---|---|
| Tipo de backup (Backup type) | Configurações personalizadas (Customize settings) |
| Backup com o DynamoDB (Backup with DynamoDB) | Selecionado (não use o AWS Backup nesta etapa) |
| Nome do backup (Backup name) | `lab-dynamodb-produtos-backup-inicial` |

Clique em **Criar backup**.

**Resultado esperado.** Na lista de backups sob demanda, o item `lab-dynamodb-produtos-backup-inicial` passa de **Criando (Creating)** para **Disponível (Available)**, com o tamanho e a data de criação preenchidos. A conclusão leva de alguns segundos a poucos minutos.

---

## Etapa 17 — Backup_Vault

**Objetivo.** Criar o cofre do AWS Backup.

1. Acesse **AWS Backup > Cofres (Vaults) > Criar cofre de backup (Create backup vault)**.
2. Se o console pedir, abra **Configurações (Settings) > Aceitação de serviços (Service opt-in)** e confirme que o **DynamoDB** está habilitado. Habilite **Habilitar (Enable)**, se necessário.

| Campo | Valor |
|---|---|
| Nome do cofre de backup (Backup vault name) | `lab-dynamodb-vault` |
| Chave de criptografia (Encryption key) | `(default) aws/backup` |
| Política de acesso ao cofre (Backup vault access policy) | Nenhuma |
| Tags | `Projeto = lab-dynamodb-backup-recovery` (opcional) |

**Resultado esperado.** Em **AWS Backup > Cofres**, `lab-dynamodb-vault` aparece com **0 pontos de recuperação (recovery points)** e criptografia `aws/backup`. Em **Configurações > Aceitação de serviços**, o DynamoDB está habilitado.

**Capturas de tela**

![Cofre lab-dynamodb-vault na lista de cofres do AWS Backup](<imagens/imagem (49).png>)
*Cofre lab-dynamodb-vault na lista de cofres do AWS Backup*

---

## Etapa 18 — Plano_Backup automatizado

**Objetivo.** Criar o plano de backup diário.

Acesse **AWS Backup > Planos de backup (Backup plans) > Criar plano de backup (Create backup plan) > Criar um novo plano (Build a new plan)**.

| Campo | Valor |
|---|---|
| Nome do plano de backup (Backup plan name) | `lab-dynamodb-plano-diario` |
| Nome da regra de backup (Backup rule name) | `lab-dynamodb-regra-diaria` |
| Cofre de backup (Backup vault) | `lab-dynamodb-vault` |
| Frequência de backup (Backup frequency) | **Diariamente (Daily)** |
| Iniciar em (Start at) | 05:00 UTC (02:00 em Brasília) |
| Iniciar em até (Start within) | 1 hora |
| Concluir em até (Complete within) | 3 horas |
| Habilitar restauração pontual contínua (Enable continuous backups for point-in-time recovery) | **Desmarcado**. O backup contínuo do AWS Backup não se aplica ao DynamoDB, e o PITR da tabela já foi configurado na etapa 15. Marcado, ele também limita a retenção a 35 dias |
| Transição para armazenamento a frio (Transition to cold storage) | Nunca (Never) |
| Período total de retenção (Total retention period) | `7` dias. Se informar agora, a etapa 19 vira apenas conferência |
| Demais seções (backup local, índices, verificação, cópia para outro destino, proteção contra malware) | Em branco ou desligadas |

Clique em **Criar plano**.

> O plano roda às 05:00 UTC. Os testes não dependem dele, porque a etapa 21 gera um ponto de recuperação imediato.

**Resultado esperado.** Em **Planos de backup**, `lab-dynamodb-plano-diario` aparece com a regra `lab-dynamodb-regra-diaria` (frequência diária, cofre `lab-dynamodb-vault`). Ele ainda não tem recursos atribuídos.

**Capturas de tela**

![Plano lab-dynamodb-plano-diario criado](<imagens/imagem (54).png>)
*Plano lab-dynamodb-plano-diario criado*

![Detalhes do plano: regra, cofre e atribuição de recursos](<imagens/imagem (51).png>)
*Detalhes do plano: regra, cofre e atribuição de recursos*

---

## Etapa 19 — Retenção de sete dias

**Objetivo.** Fixar a retenção dos pontos de recuperação em sete dias.

1. Em **AWS Backup > Planos de backup > `lab-dynamodb-plano-diario`**, abra a regra `lab-dynamodb-regra-diaria` e clique em **Editar (Edit)**.
2. Em **Retenção (Retention period)**, selecione **Dias (Days)** e informe `7`.
3. Salve a regra.

**Resultado esperado.** Na regra, a coluna **Retenção** exibe **7 dias (7 days)** e a transição para armazenamento a frio permanece **Nunca**. O plano passa a mostrar uma nova versão.

**Capturas de tela**

![Regra com retenção de 1 semana (7 dias). Nesta captura a frequência está Por hora; o guia recomenda Diariamente](<imagens/imagem (52).png>)
*Regra com retenção de 1 semana (7 dias). Nesta captura a frequência está Por hora; o guia recomenda Diariamente*

---

## Etapa 20 — Associação da tabela ao plano

**Objetivo.** Incluir a Tabela_Produtos como recurso protegido.

No plano `lab-dynamodb-plano-diario`, seção **Atribuições de recursos (Resource assignments) > Atribuir recursos (Assign resources)**:

| Campo | Valor |
|---|---|
| Nome da atribuição de recursos (Resource assignment name) | `lab-dynamodb-atribuicao-produtos` |
| Função do IAM (IAM role) | **Usar outro perfil (Choose an IAM role)**: `lab-dynamodb-role-backup`. Não escolha os papéis das Lambdas |
| Definir seleção de recursos (Define resource selection) | **Incluir tipos de recursos específicos (Include specific resource types)** |
| Tipos de recursos (Resource types) | **DynamoDB** |
| Nomes de tabelas (Table names) | `lab-dynamodb-produtos` |
| Refinar a seleção usando tags (Refine selection using tags) | Em branco |

Clique em **Atribuir recursos**.

> O erro `IAM Role cannot be assumed by AWS Backup` significa que o papel escolhido não confia em `backup.amazonaws.com`, como os papéis das Lambdas. Selecione `lab-dynamodb-role-backup` (etapa 3) ou marque **Use default role**.

**Resultado esperado.** A atribuição `lab-dynamodb-atribuicao-produtos` aparece no plano. Em **AWS Backup > Recursos protegidos (Protected resources)**, a tabela `lab-dynamodb-produtos` é listada após o primeiro backup (etapa 21).

**Capturas de tela**

![Tabela lab-dynamodb-produtos em Recursos protegidos](<imagens/imagem (53).png>)
*Tabela lab-dynamodb-produtos em Recursos protegidos*

---

## Etapa 21 — Backup inicial pelo AWS_Backup

**Objetivo.** Gerar o primeiro ponto de recuperação sem esperar a janela diária.

Acesse **AWS Backup > Painel (Dashboard) > Criar backup sob demanda (Create on-demand backup)**:

| Campo | Valor |
|---|---|
| Tipo de recurso (Resource type) | DynamoDB |
| Nome da tabela (Table name) | `lab-dynamodb-produtos` |
| Janela de backup (Backup window) | **Criar backup agora (Create backup now)** |
| Período de retenção (Retention period) | 7 dias (7 days) |
| Cofre de backup (Backup vault) | `lab-dynamodb-vault` |
| Função do IAM (IAM role) | `lab-dynamodb-role-backup` |

Clique em **Criar backup sob demanda**. Acompanhe em **AWS Backup > Trabalhos (Jobs) > Trabalhos de backup (Backup jobs)**.

**Resultado esperado.** O trabalho de backup passa de **Em execução (Running)** para **Concluído (Completed)**. Em **Cofres > `lab-dynamodb-vault`**, aparece 1 ponto de recuperação do tipo DynamoDB, com data de expiração sete dias à frente. Em **Recursos protegidos**, a tabela `lab-dynamodb-produtos` é listada.

---

## Etapa 22 — Bucket S3 de exportações

**Objetivo.** Criar o Bucket_Exportacoes.

Acesse **S3 > Criar bucket**:

| Campo | Valor |
|---|---|
| Tipo de bucket | Uso geral |
| Nome do bucket | `lab-dynamodb-exportacoes-ID_CONTA` |
| Região da AWS | `us-east-1` (a mesma da tabela) |
| Propriedade de objeto | ACLs desabilitadas (Bucket owner enforced) |
| Bloquear todo o acesso público | **Marcado**, com as quatro opções |
| Versionamento | Desabilitar |
| Tipo de criptografia | SSE-S3 |

**Resultado esperado.** O bucket `lab-dynamodb-exportacoes-ID_CONTA` aparece em `us-east-1`, vazio, com o rótulo **Bucket e objetos não públicos**. Os três buckets do laboratório bloqueiam acesso público.

**Capturas de tela**

![Os três buckets do laboratório em us-east-1](<imagens/imagem (94).png>)
*Os três buckets do laboratório em us-east-1*

---

## Etapa 23 — Exportação_S3 completa

**Objetivo.** Exportar a Tabela_Produtos completa para o Bucket_Exportacoes. A exportação exige que o PITR esteja ativo (etapa 15).

Em **DynamoDB > Tabelas > `lab-dynamodb-produtos` > aba Exportações e streams (Exports and streams) > Exportar para o S3 (Export to S3)**:

| Campo | Valor |
|---|---|
| Tabela de origem (Source table) | `lab-dynamodb-produtos` |
| Destino (Destination S3 bucket) | `s3://lab-dynamodb-exportacoes-ID_CONTA/` (use **Procurar no S3 (Browse S3)**) |
| Proprietário do bucket do S3 (S3 bucket owner) | Esta conta (This account) |
| Ponto no tempo (Point in time) | **Exportação completa (Full export)** |
| Horário de exportação (Export time) | **Hora atual (Current time)** |
| Formato do arquivo exportado (Exported file format) | **JSON do DynamoDB (DynamoDB JSON)** |
| Chave de criptografia (Encryption key) | Chave gerenciada pelo Amazon S3, SSE-S3 |

Clique em **Exportar (Export)**. Acompanhe em **DynamoDB > Exportações para o S3 (Exports to S3)**.

**Resultado esperado.** A exportação passa de **Em andamento (In progress)** para **Concluída (Completed)** (alguns minutos), com o tipo **Exportação completa (Full export)**, formato DynamoDB JSON e o destino do Bucket_Exportacoes.

**Capturas de tela**

![Exportação completa da tabela concluída](<imagens/imagem (64).png>)
*Exportação completa da tabela concluída*

---

## Etapa 24 — Validação dos backups e da exportação

**Objetivo.** Confirmar que cada mecanismo gerou um ponto de recuperação utilizável.

Verifique, uma por uma:

1. **PITR.** **DynamoDB > `lab-dynamodb-produtos` > Backups**: PITR **Ativado**, período de 35 dias, datas de restauração preenchidas.
2. **Backup_Sob_Demanda.** Mesma aba, **Backups sob demanda**: `lab-dynamodb-produtos-backup-inicial` com status **Disponível**.
3. **AWS_Backup.**
   - **AWS Backup > Trabalhos > Trabalhos de backup**: o trabalho da etapa 21 está **Concluído**.
   - **Cofres > `lab-dynamodb-vault`**: 1 ponto de recuperação com status **Concluído**.
   - **Planos de backup**: `lab-dynamodb-plano-diario` com a regra de retenção de 7 dias e a atribuição da tabela.
4. **Exportação_S3.** Abra **S3 > `lab-dynamodb-exportacoes-ID_CONTA`**. Entre na pasta `AWSDynamoDB/` e na pasta com o identificador da exportação. Confira:
   - `manifest-summary.json`: baixe e abra. O campo `itemCount` é `10` e o `exportFormat` é `DYNAMODB_JSON`.
   - `manifest-files.json` e `manifest-files.md5`.
   - A pasta `data/` com um ou mais arquivos `.json.gz` de tamanho maior que zero.

**Resultado esperado.** Os quatro itens acima estão confirmados: PITR ativado com 35 dias, backup sob demanda **Disponível**, ponto de recuperação do AWS_Backup **Concluído** com retenção de sete dias e Exportação_S3 **Concluída** com `itemCount` igual a 10 e arquivos em `data/`.

**Capturas de tela**

![Detalhes da exportação: tipo, itens exportados e caminho do manifesto](<imagens/imagem (65).png>)
*Detalhes da exportação: tipo, itens exportados e caminho do manifesto*

---

## Etapa 25 — Validação final

**Objetivo.** Conferir a implantação completa e liberar o `TESTES.md`.

Marque cada item:

| # | Verificação | Onde |
|---|---|---|
| 1 | A aplicação abre em `https://DOMINIO`, redireciona HTTP para HTTPS e exibe 10 produtos com fotografias | Navegador |
| 2 | Criar (com fotografia), editar e excluir um produto funcionam pelo navegador | Navegador |
| 3 | A tabela `lab-dynamodb-produtos` tem exatamente 10 itens (Scan), modo sob demanda e sem índices | DynamoDB > Explorar itens |
| 4 | Os três buckets bloqueiam todo acesso público, e o acesso externo passa só pelo CloudFront | S3 |
| 5 | `TABLE_NAME` e `BUCKET_FOTOGRAFIAS` estão configurados nas funções corretas, e nenhuma credencial está em arquivo do repositório | Lambda e repositório |
| 6 | O CORS da API aceita só `https://DOMINIO` | API Gateway > CORS |
| 7 | PITR com 35 dias, backup sob demanda disponível, ponto de recuperação do AWS_Backup concluído (retenção de 7 dias) e Exportação_S3 concluída | Etapa 24 |
| 8 | O papel `lab-dynamodb-role-crud` só tem as ações `Scan`, `GetItem`, `PutItem` e `DeleteItem` na tabela, além dos logs | IAM |

Se o produto de teste da etapa 14 foi excluído, a tabela continua com 10 produtos, que é o estado inicial exigido pelo Teste 01.

**Resultado esperado.** Todos os oito itens estão confirmados. **A implantação está concluída** somente neste ponto, depois de validar a aplicação (etapa 14), os backups e a Exportação_S3 (etapa 24). Siga para o `TESTES.md`.

---

## Referência rápida de configuração

| Item | Valor |
|---|---|
| `TABLE_NAME` (Lambda CRUD) | `lab-dynamodb-produtos` |
| `BUCKET_FOTOGRAFIAS` (Lambda de upload) | `lab-dynamodb-fotografias-ID_CONTA` |
| Handlers | CRUD: `handler.lambda_handler` · Upload: `handler.handler` |
| CORS da API | Origem `https://DOMINIO`; métodos `GET, POST, PUT, DELETE, OPTIONS`; cabeçalho `Content-Type` |
| CORS do Bucket_Fotografias | Origem `https://DOMINIO`; método `PUT`; cabeçalho `Content-Type` |
| `frontend/js/config.js` | `URL_API` = URL de invocação da API; `DOMINIO_FOTOGRAFIAS` = `https://DOMINIO` |
| Chaves das fotografias | `fotos/<nome>.jpg` (iniciais) e `fotos/<uuid>.<extensão>` (novas) |

---

## Solução de problemas

| Sintoma | Causa provável | Correção |
|---|---|---|
| Ícone vermelho na linha `Resource` do editor de políticas IAM | Sobrou `REGIAO` ou `ID_CONTA` no ARN | Troque por `us-east-1` e pelo ID da conta (etapa 3) |
| `UnrecognizedClientException: The security token included in the request is invalid` ao rodar o script | Credenciais AWS ausentes ou expiradas na máquina | Renove as credenciais ou use a carga pela API (etapa 8.1) |
| No navegador: "Não foi possível conectar ao servidor" ao salvar | Rota inexistente (404 sem CORS) ou origem do CORS diferente do endereço do site | Crie as seis rotas (etapa 7) e confira `DOMINIO` no CORS da API e do bucket |
| Rota retorna `500 {"message":"Internal Server Error"}`, mas a função funciona no teste do console | O API Gateway não tem permissão para invocar a função | Recrie a integração com **Criar e anexar uma integração** (etapa 7) |
| No navegador: "Falha ao enviar a fotografia" | CORS do Bucket_Fotografias ausente ou com outra origem | Configure o CORS do bucket (etapa 2) |
| `IAM Role cannot be assumed by AWS Backup` | Papel escolhido não confia em `backup.amazonaws.com` | Use `lab-dynamodb-role-backup` ou **Use default role** (etapa 20) |
| Acentos trocados na saída do PowerShell (`mecÃ¢nico`) | Exibição do Windows PowerShell 5.1 | Nenhuma: os dados estão corretos |
