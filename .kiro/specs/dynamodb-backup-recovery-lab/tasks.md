# Implementation Plan: AWS DynamoDB — Backup & Recovery

## Overview

O design usa linguagens concretas: Python com Boto3 no backend (Função_Lambda CRUD, Função_Lambda de URL pré-assinada, Autorizador e Carga_Inicial) e HTML, CSS e JavaScript puros no frontend. Os testes de propriedade usam Hypothesis (Python) e fast-check (Node.js).

A implementação segue esta ordem: estrutura do projeto, backend, autorizador, dados iniciais e carga, frontend, documentação e validação final.

Restrições deste plano:
- Nenhuma tarefa cria recursos na conta AWS. Todos os testes rodam localmente com mocks (`moto` ou `unittest.mock`).
- Nenhuma tarefa usa CloudFormation, Terraform, CDK ou outra ferramenta de provisionamento. A infraestrutura é apenas descrita nos guias, para criação manual pelo Aluno no Console_AWS.
- Todo texto de interface, comentário e documentação é escrito em português do Brasil.

## Tasks

- [x] 1. Criar a estrutura do projeto e a configuração de testes
  - Criar os diretórios `frontend/`, `backend/crud/`, `backend/upload/`, `backend/autorizador/`, `backend/tests/`, `dados/`, `fotografias/`, `scripts/` e `frontend/tests/`
  - Criar `backend/requirements-dev.txt` com `pytest`, `hypothesis`, `moto` e `boto3`
  - Criar `frontend/package.json` com `fast-check` e o executor de testes de Node.js, sem build step
  - Criar `.gitignore` que exclua segredos, `node_modules/` e caches
  - _Requisitos: 1.1, 1.2, 13.4, 14.5, 14.8_

- [x] 2. Implementar o backend CRUD de produtos
  - [x] 2.1 Implementar o modelo, a validação e a serialização do Produto
    - Criar `backend/crud/modelo.py` com a validação de nome, categoria, preco e estoque, que devolve a lista de campos inválidos
    - Implementar a conversão entre Produto e item do DynamoDB (`Decimal` para preco, `int` para estoque)
    - Implementar a geração de `produto_id` (UUID) e dos timestamps ISO 8601 UTC
    - _Requisitos: 4.1, 4.8, 4.9, 5.8, 14.9_

  - [ ]* 2.2 Escrever teste de propriedade para a ida e volta da serialização
    - **Property 1: Ida e volta da serialização do Produto**
    - **Validates: Requirements 14.9, 14.10**

  - [ ]* 2.3 Escrever teste de propriedade para a validação de campos inválidos
    - **Property 10: Validação de campos inválidos retorna 400 com a lista correta de campos**
    - **Validates: Requirements 5.8**

  - [x] 2.4 Implementar o handler da Função_Lambda CRUD
    - Criar `backend/crud/handler.py` com roteamento por método e caminho (payload da HTTP API v2)
    - Implementar GET /produtos com varredura paginada por `LastEvaluatedKey`, e GET, POST, PUT e DELETE por id
    - Retornar 200, 201, 204, 400 (JSON inválido e campos inválidos), 404 e 500 com mensagens em português
    - Ler `TABLE_NAME` do ambiente e retornar 500 quando ausente
    - Retornar `Content-Type: application/json` em todas as respostas
    - Gravar log estruturado (método, caminho, status, produto_id) sem credenciais
    - Registrar detalhes de erro no CloudWatch Logs e devolver mensagem genérica no 500
    - _Requisitos: 4.8, 4.9, 5.1–5.15, 14.6_

  - [ ]* 2.5 Escrever testes de propriedade para timestamps de criação e atualização
    - **Property 5: Criação de Produto gera identificador único e timestamps consistentes**
    - **Property 6: Atualização de Produto preserva data_criacao**
    - **Validates: Requirements 4.8, 4.9**

  - [ ]* 2.6 Escrever teste de propriedade para a listagem paginada
    - **Property 7: Listagem agrega todas as páginas de varredura**
    - **Validates: Requirements 5.2**

  - [ ]* 2.7 Escrever testes de propriedade para criação e atualização com dados válidos
    - **Property 8: Criação de Produto com dados válidos retorna 201 com o Produto criado**
    - **Property 9: Atualização de Produto com dados válidos retorna 200 com o Produto atualizado**
    - **Validates: Requirements 5.5, 5.6, 5.11**

  - [ ]* 2.8 Escrever teste de propriedade para erros inesperados
    - **Property 11: Erros inesperados nunca expõem detalhes internos**
    - **Validates: Requirements 5.10**

  - [ ]* 2.9 Escrever testes unitários do handler CRUD
    - Cobrir GET por id existente e inexistente (404), DELETE existente (204) e inexistente (404)
    - Cobrir JSON malformado (400), `TABLE_NAME` ausente (500) e uso de outra tabela via `TABLE_NAME`
    - _Requisitos: 5.3, 5.4, 5.7, 5.9, 5.14, 5.15_

- [x] 3. Implementar a Função_Lambda de URL pré-assinada
  - [x] 3.1 Implementar o handler de upload de fotografias
    - Criar `backend/upload/handler.py` para POST /fotografias/url-upload
    - Aceitar somente `image/jpeg`, `image/png` e `image/webp`, e tamanho de até 5 MB, com 400 nos demais casos
    - Gerar chave única (UUID) no Bucket_Fotografias e URL pré-assinada de gravação com `ExpiresIn=300`
    - Retornar a URL e a chave, sem expor credenciais AWS
    - Ler o nome do bucket de variável de ambiente
    - _Requisitos: 6.1, 6.2, 6.3, 6.4, 6.7, 7.6_

  - [ ]* 3.2 Escrever teste de propriedade para o tipo de arquivo
    - **Property 12: Validação de tipo de arquivo da fotografia**
    - **Validates: Requirements 6.3**

  - [ ]* 3.3 Escrever teste de propriedade para o tamanho da fotografia
    - **Property 13: Validação de tamanho da fotografia**
    - **Validates: Requirements 6.4**

- [x] 4. Implementar o Autorizador
  - [x] 4.1 Implementar o Lambda Authorizer do tipo REQUEST
    - Criar `backend/autorizador/handler.py`, que lê o cabeçalho `Authorization` e compara com `ADMIN_TOKEN` do ambiente
    - Retornar a resposta simples `isAuthorized` verdadeira ou falsa
    - Negar o acesso quando `ADMIN_TOKEN` não estiver definido ou o cabeçalho estiver ausente
    - Usar comparação em tempo constante e não registrar o token nos logs
    - _Requisitos: 7.1, 7.2, 7.4, 14.5, 14.6_

  - [ ]* 4.2 Escrever teste de propriedade para o Autorizador
    - **Property 14: Autorização rejeita credenciais inválidas ou ausentes**
    - **Validates: Requirements 7.1, 7.2**

  - [ ]* 4.3 Escrever testes unitários do Autorizador
    - Cobrir token válido, token inválido, cabeçalho ausente e `ADMIN_TOKEN` ausente
    - _Requisitos: 7.2_

- [x] 5. Criar dados iniciais, fotografias e Carga_Inicial
  - [x] 5.1 Criar o Arquivo_Produtos_Iniciais
    - Criar `dados/produtos_iniciais.json` com os dez produtos exigidos, cada um com `produto_id` fixo e único
    - Incluir todos os campos do modelo e a chave da fotografia correspondente
    - _Requisitos: 4.1, 4.2, 4.3_

  - [x] 5.2 Providenciar as fotografias dos dez produtos
    - Adicionar em `fotografias/` uma imagem por produto, com nome igual à chave referenciada no JSON
    - Usar apenas imagens com licença que autorize o uso e registrar fonte e licença de cada uma
    - Se não houver imagem licenciada, gerar imagens ilustrativas próprias (por exemplo, SVG ou PNG criados por script) e registrar essa origem
    - _Requisitos: 4.4_

  - [x] 5.3 Implementar o script de Carga_Inicial
    - Criar `scripts/carga_inicial.py`, que lê o JSON e grava cada produto com `PutItem` e `ConditionExpression attribute_not_exists(produto_id)`
    - Ignorar `ConditionalCheckFailedException`, preservando os registros existentes
    - Receber o nome da tabela por argumento ou variável de ambiente e exibir um resumo (inseridos e ignorados) em português
    - _Requisitos: 4.5, 4.6, 4.7_

  - [ ]* 5.4 Escrever teste de propriedade para a idempotência da Carga_Inicial
    - **Property 15: Idempotência da Carga_Inicial**
    - **Validates: Requirements 4.6, 14.11**

  - [ ]* 5.5 Escrever testes unitários dos dados iniciais
    - Verificar dez produtos, nomes esperados, `produto_id` únicos e arquivos de fotografia existentes
    - Verificar a ida e volta do JSON para o formato do DynamoDB e de volta
    - _Requisitos: 4.2, 4.3, 4.4, 14.10_

- [x] 6. Checkpoint - Backend e dados iniciais
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Implementar o frontend
  - [x] 7.1 Implementar utilitários
    - Criar `frontend/js/util.js` com formatação de moeda BRL e escape de HTML
    - Escrever as funções como módulos testáveis em Node.js
    - _Requisitos: 3.5, 14.7_

  - [x] 7.2 Implementar o dashboard
    - Criar `frontend/js/dashboard.js` com funções puras para quantidade de produtos, total de itens em estoque e valor total (soma de preco × estoque)
    - _Requisitos: 3.3, 3.4_

  - [ ]* 7.3 Escrever teste de propriedade para o valor total do estoque
    - **Property 2: Cálculo do valor total do estoque**
    - **Validates: Requirements 3.4**

  - [x] 7.4 Implementar o catálogo, a busca e o filtro
    - Criar `frontend/js/catalogo.js` com busca por nome ou descrição sem distinção de maiúsculas, filtro por categoria e renderização dos cards
    - Exibir a mensagem "nenhum produto encontrado" quando não houver resultados
    - Escapar todo conteúdo dos produtos antes de inserir no DOM
    - _Requisitos: 3.6, 3.7, 3.8, 3.9, 3.15, 14.7_

  - [ ]* 7.5 Escrever teste de propriedade para a busca textual
    - **Property 3: Busca textual case-insensitive**
    - **Validates: Requirements 3.7**

  - [ ]* 7.6 Escrever teste de propriedade para o filtro por categoria
    - **Property 4: Filtro por categoria**
    - **Validates: Requirements 3.8**

  - [x] 7.7 Implementar a camada de API e a autenticação
    - Criar `frontend/js/api.js` com `fetch` para GET, POST, PUT, DELETE e solicitação de URL pré-assinada, mais o upload direto ao S3
    - Criar `frontend/js/auth.js` com a tela de acesso, o token guardado apenas em `sessionStorage` e o cabeçalho `Authorization` nos endpoints protegidos
    - Ler a URL da API e o domínio de fotografias de `frontend/js/config.js`, sem credenciais AWS nem segredos
    - Tratar 401 devolvendo o usuário à tela de acesso
    - _Requisitos: 6.5, 6.7, 7.3, 7.6, 14.5_

  - [x] 7.8 Implementar o formulário de cadastro e edição
    - Criar `frontend/js/formulario.js` com validação no cliente, upload de fotografia e associação da chave ao campo `fotografia`
    - Mostrar mensagens de sucesso e de erro em português e atualizar a listagem e o dashboard após cada operação
    - Pedir confirmação antes de excluir
    - _Requisitos: 3.10, 3.12, 3.13, 3.14, 6.5_

  - [x] 7.9 Montar a SPA e o estilo responsivo
    - Criar `frontend/index.html`, `frontend/css/estilo.css` e `frontend/js/app.js`, ligando todos os módulos
    - Incluir cabeçalho com o nome do projeto, dashboard, pesquisa, filtro, botão de novo produto e layout responsivo de 360 a 1920 pixels
    - Exibir as fotografias pelo domínio do CloudFront
    - _Requisitos: 3.1, 3.2, 3.3, 3.6, 3.9, 3.10, 3.11, 6.6_

  - [ ]* 7.10 Escrever testes unitários do frontend
    - Cobrir formatação BRL, escape de HTML, dashboard com lista vazia e catálogo sem resultados
    - _Requisitos: 3.5, 3.15, 14.7_

- [x] 8. Checkpoint - Frontend completo
  - Ensure all tests pass, ask the user if questions arise.

- [x] 9. Escrever a documentação
  - [x] 9.1 Escrever o README.md
    - Incluir apresentação, objetivo, tecnologias, estrutura de diretórios, organização da documentação e visão geral
    - Incluir a tabela de fontes e licenças das fotografias
    - Não incluir documentação de custos nem de limpeza de recursos
    - _Requisitos: 4.4, 13.1, 13.2, 13.3_

  - [x] 9.2 Escrever o ARQUITETURA.md
    - Incluir diagrama da arquitetura, responsabilidade de cada serviço, fluxo frontend/backend/banco, modelo de dados, fluxo de backup e recuperação, integrações e permissões
    - Explicar que as fotografias do Bucket_Fotografias não fazem parte dos backups do DynamoDB
    - Documentar a decisão do Autorizador com token fixo
    - _Requisitos: 2.1, 2.4, 2.5, 10.6_

  - [x] 9.3 Escrever o IMPLANTACAO.md
    - Descrever as 25 etapas na ordem exigida, todas pelo Console_AWS em português, com os nomes também em inglês
    - Incluir em cada etapa os campos, menus e opções, e um resultado esperado verificável
    - Definir região e nomenclatura na etapa 1
    - Incluir as políticas IAM de privilégio mínimo da Função_Lambda e do AWS_Backup, `TABLE_NAME`, CORS e a configuração de `ADMIN_TOKEN` fora do código
    - Descrever como empacotar as funções e executar a Carga_Inicial
    - Considerar a implantação concluída só após validar aplicação, backups e Exportação_S3
    - _Requisitos: 1.5, 7.4, 7.5, 7.7, 8.1–8.6, 9.1–9.6, 10.1–10.5, 11.1–11.6_

  - [x] 9.4 Escrever o TESTES.md
    - Incluir os Testes 01 a 05, cada um com objetivo, pré-requisitos, passo a passo, resultado esperado e validação
    - Incluir as explicações exigidas sobre retenção de sete anos e sobre a Exportação_S3 não ser backup nativo
    - Orientar o ajuste das permissões IAM antes de alterar `TABLE_NAME`, a manutenção das fotografias e a manutenção das Tabelas_Restauradas
    - _Requisitos: 10.7, 10.8, 12.1–12.11_

- [x] 10. Validação final
  - [x] 10.1 Validar a conformidade do projeto
    - Rodar `pytest` no backend e os testes do frontend em Node.js
    - Conferir que existem apenas README.md, ARQUITETURA.md, IMPLANTACAO.md e TESTES.md além dos arquivos Spec
    - Conferir que o IMPLANTACAO.md contém as 25 etapas na ordem e que o TESTES.md contém os cinco testes
    - Conferir que não há arquivos de IaC nem uso de mocks que criem recursos reais
    - _Requisitos: 1.6, 1.7, 11.1, 12.3–12.9, 13.1, 14.8_

  - [x] 10.2 Verificar a ausência de segredos no código versionado
    - Procurar tokens, chaves AWS e valores de `ADMIN_TOKEN` no código, nos arquivos de configuração e na documentação
    - _Requisitos: 7.4, 7.6, 14.5_

- [x] 11. Checkpoint final - Ensure all tests pass
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tarefas marcadas com `*` são opcionais e podem ser puladas em um MVP mais rápido.
- Cada tarefa referencia requisitos específicos para rastreabilidade.
- Os testes de propriedade usam Hypothesis (backend) e fast-check (frontend), com no mínimo 100 iterações, e cada um traz o comentário `# Feature: dynamodb-backup-recovery-lab, Property N: ...`.
- Os testes rodam localmente com mocks, sem acesso à conta AWS.
- Configuração de infraestrutura (PITR, CloudFront, CORS, AWS Backup etc.) é verificada pelos guias IMPLANTACAO.md e TESTES.md, não por testes automatizados.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2.1", "3.1", "4.1", "5.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "3.2", "3.3", "4.2", "4.3", "5.2", "5.3"] },
    { "id": 3, "tasks": ["2.5", "2.6", "2.7", "2.8", "2.9", "5.4", "5.5"] },
    { "id": 4, "tasks": ["6"] },
    { "id": 5, "tasks": ["7.1"] },
    { "id": 6, "tasks": ["7.2", "7.4", "7.7"] },
    { "id": 7, "tasks": ["7.3", "7.5", "7.6", "7.8"] },
    { "id": 8, "tasks": ["7.9"] },
    { "id": 9, "tasks": ["7.10"] },
    { "id": 10, "tasks": ["8"] },
    { "id": 11, "tasks": ["9.1", "9.2", "9.3", "9.4"] },
    { "id": 12, "tasks": ["10.1", "10.2"] },
    { "id": 13, "tasks": ["11"] }
  ]
}
```
