# Requirements Document

## Introduction

Este documento especifica o laboratório prático "AWS DynamoDB — Backup & Recovery". O laboratório consiste em uma aplicação web serverless de gerenciamento de produtos de informática (catálogo com cadastro, consulta, edição e exclusão), usada como base para estudar e testar os mecanismos de proteção e recuperação de dados do Amazon DynamoDB: Point-in-Time Recovery (PITR), On-Demand Backup, AWS Backup, Export to S3 e Import from S3.

O projeto é um único laboratório, com uma única infraestrutura e uma sequência completa de implantação (25 etapas) e testes (5 testes). Toda a infraestrutura é criada manualmente pelo aluno no console da AWS em português (com os nomes dos recursos também em inglês). Não são utilizadas ferramentas de provisionamento automatizado. Toda a aplicação, documentação, comentários e instruções são escritos em português do Brasil.

A entrega ocorre em duas fases: primeiro os arquivos Spec (requirements.md, design.md e tasks.md) são aprovados; depois são desenvolvidos frontend, backend, fotografias, dados iniciais e documentação.

## Glossary

- **Laboratório**: Conjunto do projeto, da infraestrutura AWS e da documentação descritos neste documento.
- **Aplicação_Web**: Single Page Application (SPA) em HTML, CSS e JavaScript puros, servida pelo CloudFront a partir de um bucket S3 privado.
- **API**: API HTTP do Amazon API Gateway (HTTP API) que expõe os endpoints de produtos.
- **Função_Lambda**: Função AWS Lambda em Python com Boto3 que implementa o CRUD de produtos e a geração de URLs pré-assinadas.
- **Autorizador**: Mecanismo de autenticação da API que protege os endpoints de escrita e exclusão.
- **Tabela_Produtos**: Tabela DynamoDB `lab-dynamodb-produtos`, com chave de partição `produto_id` (String).
- **Tabela_Restaurada**: Tabela DynamoDB nova criada por restauração (PITR, On-Demand Backup, AWS Backup) ou por importação do S3.
- **Produto**: Registro da Tabela_Produtos com os campos produto_id, nome, categoria, descricao, fotografia, preco, estoque, data_criacao e data_atualizacao.
- **Carga_Inicial**: Procedimento que grava no DynamoDB os dez produtos do arquivo JSON de dados iniciais.
- **Arquivo_Produtos_Iniciais**: Arquivo JSON contendo os dez produtos pré-cadastrados.
- **Bucket_Estaticos**: Bucket S3 privado com os arquivos da Aplicação_Web.
- **Bucket_Fotografias**: Bucket S3 privado com as fotografias dos produtos.
- **Bucket_Exportacoes**: Bucket S3 privado que recebe as exportações da Tabela_Produtos.
- **CloudFront**: Distribuição Amazon CloudFront com Origin Access Control (OAC) que entrega a Aplicação_Web e as fotografias.
- **PITR**: Point-in-Time Recovery do DynamoDB.
- **Backup_Sob_Demanda**: Backup manual (On-Demand Backup) do DynamoDB.
- **AWS_Backup**: Serviço AWS Backup, com Backup Vault, plano de backup e atribuição de recursos.
- **Backup_Vault**: Cofre do AWS Backup que armazena os pontos de recuperação.
- **Plano_Backup**: Plano de backup automatizado do AWS Backup com retenção de sete dias.
- **Exportação_S3**: Operação Export to S3 do DynamoDB (completa ou incremental).
- **Importação_S3**: Operação Import from S3 do DynamoDB.
- **Guia_Implantação**: Documento IMPLANTACAO.md com a sequência de 25 etapas.
- **Guia_Testes**: Documento TESTES.md com os cinco testes práticos.
- **Aluno**: Pessoa que implanta e testa o Laboratório.
- **Console_AWS**: Console de gerenciamento da AWS no idioma português do Brasil.
- **Região_Principal**: Região AWS escolhida pelo Aluno na etapa 1 para os recursos do Laboratório, exceto o certificado ACM do CloudFront.

## Requirements

### Requirement 1: Metodologia Spec e idioma

**User Story:** Como Aluno, quero que o projeto seja guiado por uma Spec completa em português do Brasil, para que eu entenda e valide o escopo antes do desenvolvimento.

#### Acceptance Criteria

1. THE Laboratório SHALL conter os arquivos requirements.md, design.md e tasks.md no diretório da Spec.
2. THE Laboratório SHALL redigir em português do Brasil toda a aplicação, documentação, comentários e instruções.
3. WHEN os três arquivos Spec forem gerados, THE Laboratório SHALL apresentá-los para aprovação do Aluno antes de iniciar o desenvolvimento do frontend, do backend, das fotografias, dos dados iniciais e da documentação.
4. THE Laboratório SHALL tratar como um único laboratório, uma única infraestrutura e uma única sequência de implantação e testes.
5. THE Guia_Implantação SHALL descrever a criação manual de toda a infraestrutura pelo Console_AWS.
6. THE Laboratório SHALL excluir o uso de CloudFormation, Terraform, CDK e outras ferramentas de provisionamento automatizado.
7. THE Laboratório SHALL excluir a criação de recursos diretamente na conta AWS durante o desenvolvimento.

### Requirement 2: Arquitetura serverless

**User Story:** Como Aluno, quero uma arquitetura totalmente serverless, para estudar os mecanismos de backup sem gerenciar servidores.

#### Acceptance Criteria

1. THE Laboratório SHALL utilizar os serviços Route 53, ACM, CloudFront, S3, API Gateway HTTP API, Lambda, DynamoDB, AWS Backup, IAM e CloudWatch.
2. THE Laboratório SHALL operar sem instâncias EC2.
3. THE Função_Lambda SHALL ser implementada em Python com a biblioteca Boto3.
4. THE Laboratório SHALL utilizar o S3 para arquivos estáticos, fotografias e exportações, em buckets distintos.
5. THE ARQUITETURA.md SHALL conter diagrama da arquitetura, responsabilidade de cada serviço, fluxo frontend/backend/banco, modelo de dados, fluxo de backup e recuperação, integrações e permissões.

### Requirement 3: Interface da Aplicação_Web

**User Story:** Como usuário do catálogo, quero uma interface moderna e responsiva, para consultar e gerenciar produtos de informática com facilidade.

#### Acceptance Criteria

1. THE Aplicação_Web SHALL ser implementada como SPA em HTML, CSS e JavaScript puros, sem frameworks de interface.
2. THE Aplicação_Web SHALL exibir um cabeçalho com o nome do projeto.
3. THE Aplicação_Web SHALL exibir um dashboard com a quantidade de produtos, o total de itens em estoque e o valor total do estoque.
4. THE Aplicação_Web SHALL calcular o valor total do estoque como a soma de preco multiplicado por estoque de todos os Produtos.
5. THE Aplicação_Web SHALL exibir todos os valores monetários em reais (BRL), no formato brasileiro.
6. THE Aplicação_Web SHALL exibir um campo de pesquisa e um filtro por categoria.
7. WHEN o usuário digitar no campo de pesquisa, THE Aplicação_Web SHALL exibir somente os Produtos cujo nome ou descrição contenham o texto digitado, sem distinção entre maiúsculas e minúsculas.
8. WHEN o usuário selecionar uma categoria no filtro, THE Aplicação_Web SHALL exibir somente os Produtos da categoria selecionada.
9. THE Aplicação_Web SHALL exibir o catálogo de Produtos com a fotografia, o nome, a categoria, o preço e a quantidade em estoque de cada Produto.
10. THE Aplicação_Web SHALL exibir um botão de novo produto e formulários de cadastro e edição.
11. THE Aplicação_Web SHALL adaptar o layout a telas de largura entre 360 pixels e 1920 pixels.
12. WHEN o usuário acionar o botão de excluir, THE Aplicação_Web SHALL solicitar confirmação antes de enviar a exclusão à API.
13. WHEN uma operação de criação, edição ou exclusão for concluída com sucesso, THE Aplicação_Web SHALL exibir mensagem de sucesso e atualizar a listagem e o dashboard.
14. IF uma operação falhar, THEN THE Aplicação_Web SHALL exibir mensagem de erro em português do Brasil com a descrição da falha.
15. WHEN o catálogo não possuir Produtos que atendam à pesquisa ou ao filtro, THE Aplicação_Web SHALL exibir mensagem informando que nenhum produto foi encontrado.

### Requirement 4: Modelo de dados e dados iniciais

**User Story:** Como Aluno, quero dez produtos pré-cadastrados com fotografias, para ter uma massa de dados conhecida nos testes de recuperação.

#### Acceptance Criteria

1. THE Tabela_Produtos SHALL armazenar, para cada Produto, os campos produto_id, nome, categoria, descricao, fotografia, preco, estoque, data_criacao e data_atualizacao.
2. THE Arquivo_Produtos_Iniciais SHALL conter dez Produtos: Notebook Dell, Monitor LG 27 polegadas, Teclado mecânico, Mouse sem fio, SSD NVMe 1 TB, Memória RAM 16 GB, Headset USB, Webcam Full HD, Roteador Wi-Fi 6 e Pen drive 128 GB.
3. THE Arquivo_Produtos_Iniciais SHALL atribuir a cada Produto um produto_id único.
4. THE Laboratório SHALL fornecer uma fotografia representativa para cada um dos dez Produtos iniciais, com autorização de uso e licença registrada na documentação.
5. THE Guia_Implantação SHALL descrever o procedimento de Carga_Inicial dos dez Produtos no DynamoDB.
6. WHEN a Carga_Inicial for reexecutada, THE Carga_Inicial SHALL preservar os registros existentes sem sobrescrevê-los.
7. THE Carga_Inicial SHALL gravar cada Produto com condição de inexistência da chave produto_id.
8. WHEN um Produto for criado, THE Função_Lambda SHALL gerar o produto_id único e preencher data_criacao e data_atualizacao com a data e hora atuais em formato ISO 8601 UTC.
9. WHEN um Produto for atualizado, THE Função_Lambda SHALL atualizar data_atualizacao e preservar data_criacao.

### Requirement 5: API de produtos

**User Story:** Como desenvolvedor, quero uma API REST de produtos, para que a aplicação consulte e altere os dados no DynamoDB.

#### Acceptance Criteria

1. THE API SHALL expor os endpoints GET /produtos, GET /produtos/{id}, POST /produtos, PUT /produtos/{id} e DELETE /produtos/{id}.
2. WHEN GET /produtos for recebido, THE Função_Lambda SHALL retornar status 200 com a lista completa de Produtos, incluindo os resultados de todas as páginas de varredura da tabela.
3. WHEN GET /produtos/{id} for recebido para um Produto existente, THE Função_Lambda SHALL retornar status 200 com o Produto.
4. IF GET /produtos/{id}, PUT /produtos/{id} ou DELETE /produtos/{id} for recebido para um produto_id inexistente, THEN THE Função_Lambda SHALL retornar status 404 com mensagem de erro em português do Brasil.
5. WHEN POST /produtos for recebido com dados válidos, THE Função_Lambda SHALL criar o Produto e retornar status 201 com o Produto criado.
6. WHEN PUT /produtos/{id} for recebido com dados válidos para um Produto existente, THE Função_Lambda SHALL atualizar o Produto e retornar status 200 com o Produto atualizado.
7. WHEN DELETE /produtos/{id} for recebido para um Produto existente, THE Função_Lambda SHALL excluir o Produto e retornar status 204.
8. IF o corpo da requisição contiver nome vazio, categoria vazia, preco negativo ou não numérico, ou estoque negativo ou não inteiro, THEN THE Função_Lambda SHALL retornar status 400 com a lista dos campos inválidos.
9. IF o corpo da requisição não for um JSON válido, THEN THE Função_Lambda SHALL retornar status 400 com mensagem de erro em português do Brasil.
10. IF ocorrer erro inesperado ou falha de acesso ao DynamoDB, THEN THE Função_Lambda SHALL registrar o erro no CloudWatch Logs e retornar status 500 com mensagem genérica, sem expor detalhes internos.
11. THE Função_Lambda SHALL retornar respostas em formato JSON com o cabeçalho Content-Type application/json.
12. THE Função_Lambda SHALL registrar no CloudWatch Logs o método, o caminho, o status e o produto_id de cada requisição processada.
13. THE Função_Lambda SHALL obter o nome da tabela DynamoDB da variável de ambiente TABLE_NAME.
14. WHEN o valor de TABLE_NAME for alterado para o nome de uma Tabela_Restaurada, THE Função_Lambda SHALL ler e gravar nessa tabela, desde que o Aluno ajuste as permissões IAM para a Tabela_Restaurada.
15. IF a variável de ambiente TABLE_NAME não estiver definida, THEN THE Função_Lambda SHALL registrar o erro no CloudWatch Logs e retornar status 500.

### Requirement 6: Envio seguro de fotografias

**User Story:** Como usuário, quero enviar fotografias ao cadastrar produtos, para que o catálogo exiba imagens dos novos itens.

#### Acceptance Criteria

1. WHEN o usuário autenticado solicitar o envio de uma fotografia, THE Função_Lambda SHALL gerar uma URL pré-assinada de gravação no Bucket_Fotografias com validade de 300 segundos.
2. THE Função_Lambda SHALL gerar a chave do objeto da fotografia no Bucket_Fotografias com identificador único.
3. IF o tipo de arquivo informado não for image/jpeg, image/png ou image/webp, THEN THE Função_Lambda SHALL retornar status 400.
4. IF o tamanho informado da fotografia exceder 5 MB, THEN THE Função_Lambda SHALL retornar status 400.
5. WHEN a fotografia for enviada com sucesso, THE Aplicação_Web SHALL associar a chave da fotografia ao campo fotografia do Produto no cadastro ou na edição.
6. THE Aplicação_Web SHALL exibir as fotografias por meio do CloudFront, sem acesso público direto ao Bucket_Fotografias.
7. THE Aplicação_Web SHALL enviar a fotografia ao S3 sem expor credenciais AWS no código do frontend.

### Requirement 7: Autenticação e segurança da API

**User Story:** Como Aluno, quero que operações de escrita e exclusão sejam protegidas, para que somente usuários autorizados alterem os dados.

#### Acceptance Criteria

1. THE API SHALL exigir autenticação nos endpoints POST /produtos, PUT /produtos/{id}, DELETE /produtos/{id} e na geração de URL pré-assinada.
2. IF uma requisição sem credencial válida for recebida em um endpoint protegido, THEN THE API SHALL retornar status 401 e preservar os dados inalterados.
3. THE Aplicação_Web SHALL exibir tela de acesso e enviar a credencial do usuário à API nos endpoints protegidos.
4. THE Laboratório SHALL armazenar a credencial de acesso fora do código-fonte, em variável de ambiente ou serviço de armazenamento de segredos, com procedimento de configuração descrito no Guia_Implantação.
5. THE API SHALL restringir o CORS à origem do domínio da aplicação, aos métodos GET, POST, PUT, DELETE e OPTIONS e aos cabeçalhos Content-Type e Authorization.
6. THE Aplicação_Web SHALL excluir credenciais AWS do código de frontend.
7. THE Função_Lambda SHALL utilizar um papel IAM de privilégio mínimo, com permissões restritas às ações necessárias na Tabela_Produtos, no Bucket_Fotografias e no CloudWatch Logs.

### Requirement 8: Configuração da Tabela_Produtos

**User Story:** Como Aluno, quero a tabela DynamoDB configurada conforme o laboratório, para que os mecanismos de proteção funcionem nos testes.

#### Acceptance Criteria

1. THE Tabela_Produtos SHALL ter o nome `lab-dynamodb-produtos`.
2. THE Tabela_Produtos SHALL ter a chave de partição `produto_id` do tipo String e nenhuma chave de classificação.
3. THE Tabela_Produtos SHALL utilizar o modo de capacidade On-Demand.
4. THE Tabela_Produtos SHALL ter criptografia em repouso habilitada.
5. THE Tabela_Produtos SHALL operar sem índices secundários.
6. THE Tabela_Produtos SHALL ter o PITR habilitado com período de recuperação de 35 dias.

### Requirement 9: Infraestrutura de entrega e rede

**User Story:** Como Aluno, quero a aplicação publicada com HTTPS em domínio próprio, para acessá-la de forma segura.

#### Acceptance Criteria

1. THE Bucket_Estaticos, THE Bucket_Fotografias e THE Bucket_Exportacoes SHALL bloquear todo acesso público.
2. THE CloudFront SHALL acessar o Bucket_Estaticos e o Bucket_Fotografias por meio de Origin Access Control (OAC).
3. THE CloudFront SHALL redirecionar requisições HTTP para HTTPS.
4. THE CloudFront SHALL utilizar certificado do ACM emitido na região us-east-1.
5. THE Route 53 SHALL resolver o domínio da aplicação para a distribuição do CloudFront.
6. WHEN o usuário acessar uma rota inexistente da SPA, THE CloudFront SHALL retornar o arquivo principal da Aplicação_Web.

### Requirement 10: Backups e proteção

**User Story:** Como Aluno, quero todos os mecanismos de proteção configurados durante a implantação, para executar os testes de recuperação logo após.

#### Acceptance Criteria

1. THE Guia_Implantação SHALL configurar, durante a implantação, o PITR, o Backup_Sob_Demanda inicial, o Backup_Vault, o Plano_Backup, o backup inicial pelo AWS_Backup e a Exportação_S3 completa inicial.
2. THE Plano_Backup SHALL executar backups automatizados da Tabela_Produtos com retenção de sete dias.
3. THE Plano_Backup SHALL incluir a Tabela_Produtos como recurso protegido.
4. THE Guia_Implantação SHALL criar a Exportação_S3 completa da Tabela_Produtos no Bucket_Exportacoes.
5. THE Guia_Implantação SHALL considerar a implantação concluída somente após a validação da Aplicação_Web, dos backups e da Exportação_S3 inicial.
6. THE ARQUITETURA.md SHALL explicar que as fotografias do Bucket_Fotografias não fazem parte dos backups do DynamoDB.
7. THE Guia_Testes SHALL orientar o Aluno a manter as fotografias disponíveis durante todos os testes.
8. THE Laboratório SHALL excluir a exclusão automática de Tabelas_Restauradas.

### Requirement 11: Guia_Implantação

**User Story:** Como Aluno, quero um passo a passo detalhado do console, para implantar o laboratório sem ferramentas automatizadas.

#### Acceptance Criteria

1. THE Guia_Implantação SHALL conter as 25 etapas na ordem: 1 região e nomenclatura; 2 buckets S3; 3 IAM; 4 tabela DynamoDB; 5 Lambdas; 6 API Gateway; 7 integração API Gateway/Lambda; 8 inserção dos dez produtos; 9 publicação do frontend no S3; 10 publicação das fotografias; 11 certificado ACM em us-east-1; 12 CloudFront e OAC; 13 domínio no Route 53; 14 validação da aplicação; 15 confirmação do PITR de 35 dias; 16 Backup_Sob_Demanda inicial; 17 Backup_Vault; 18 Plano_Backup automatizado; 19 retenção de sete dias; 20 associação da tabela ao plano; 21 backup inicial pelo AWS_Backup; 22 bucket S3 de exportações; 23 Exportação_S3 completa; 24 validação dos backups e da exportação; 25 validação final.
2. THE Guia_Implantação SHALL apresentar, em cada etapa, os campos, menus, opções e configurações do Console_AWS, com os nomes dos recursos e opções também em inglês.
3. THE Guia_Implantação SHALL definir a nomenclatura dos recursos e a Região_Principal na etapa 1.
4. THE Guia_Implantação SHALL incluir em cada etapa um resultado esperado verificável.
5. THE Guia_Implantação SHALL descrever as políticas IAM de privilégio mínimo da Função_Lambda e do AWS_Backup.
6. THE Guia_Implantação SHALL descrever a configuração de TABLE_NAME e a configuração de CORS.

### Requirement 12: Guia_Testes

**User Story:** Como Aluno, quero testes práticos de alteração, exclusão e recuperação, para comparar os mecanismos de backup.

#### Acceptance Criteria

1. THE Guia_Testes SHALL ser um único documento TESTES.md que utiliza a mesma infraestrutura da implantação.
2. THE Guia_Testes SHALL apresentar, em cada teste, objetivo, pré-requisitos, passo a passo, resultado esperado e validação.
3. THE Guia_Testes SHALL conter o Teste 01 (PITR): acessar a aplicação, confirmar dez produtos, registrar o horário recuperável, cadastrar três produtos com fotografias, confirmar treze produtos, restaurar para horário anterior em nova tabela, confirmar dez produtos e comparar as tabelas.
4. THE Guia_Testes SHALL conter o Teste 02 (On-Demand Backup): com treze produtos, criar backup manual, aguardar sua conclusão, excluir três produtos pela aplicação, restaurar em nova tabela, confirmar treze produtos e comparar as tabelas.
5. THE Guia_Testes SHALL conter o Teste 03 (AWS Backup): verificar o Backup_Vault, o Plano_Backup e os recursos protegidos, executar backup sob demanda, aguardar sua conclusão, registrar os produtos, alterar e excluir produtos pela aplicação, restaurar em nova tabela e confirmar os dados do momento do backup.
6. THE Guia_Testes SHALL explicar, no Teste 03, o uso de retenções maiores que sete dias, incluindo o cenário corporativo de retenção de sete anos.
7. THE Guia_Testes SHALL conter o Teste 04 (Export/Import S3): confirmar o PITR, localizar a Exportação_S3 inicial, analisar a estrutura e os manifestos, realizar a Importação_S3 da exportação completa em nova tabela, confirmar dez produtos, executar nova exportação completa, executar exportação incremental respeitando os intervalos de tempo aceitos pelo serviço e comparar as exportações completa e incremental.
8. THE Guia_Testes SHALL explicar, no Teste 04, que a Exportação_S3 não equivale a um backup nativo do DynamoDB.
9. THE Guia_Testes SHALL conter o Teste 05 (validação final): comparar todas as tabelas, validar os dados por mecanismo, alterar temporariamente TABLE_NAME da Função_Lambda para uma Tabela_Restaurada, validar pela interface, retornar TABLE_NAME à Tabela_Produtos e comparar funcionalidades, características, retenção e casos de uso dos quatro mecanismos.
10. THE Guia_Testes SHALL orientar o ajuste das permissões IAM da Função_Lambda para cada Tabela_Restaurada antes de apontar TABLE_NAME para ela.
11. THE Guia_Testes SHALL orientar que as Tabelas_Restauradas sejam mantidas e não excluídas automaticamente.

### Requirement 13: Documentação obrigatória

**User Story:** Como Aluno, quero um conjunto enxuto de documentos, para consultar objetivo, arquitetura, implantação e testes sem redundância.

#### Acceptance Criteria

1. THE Laboratório SHALL conter, além dos três arquivos Spec, somente os documentos README.md, ARQUITETURA.md, IMPLANTACAO.md e TESTES.md.
2. THE README.md SHALL conter apresentação, objetivo, tecnologias, estrutura de diretórios, organização da documentação e visão geral do Laboratório.
3. THE Laboratório SHALL excluir documentação de custos e de limpeza de recursos.
4. THE Laboratório SHALL fornecer um único projeto funcional com código do frontend, código da Função_Lambda, Arquivo_Produtos_Iniciais, fotografias e script ou procedimento de Carga_Inicial.

### Requirement 14: Requisitos não funcionais

**User Story:** Como arquiteto, quero qualidade, segurança e usabilidade definidas, para que o laboratório seja confiável e didático.

#### Acceptance Criteria

1. THE Função_Lambda SHALL responder às requisições GET /produtos em até 3 segundos para uma tabela com até 100 Produtos.
2. THE Aplicação_Web SHALL exibir o catálogo em até 3 segundos após o carregamento da página, para uma tabela com até 100 Produtos.
3. THE Laboratório SHALL utilizar HTTPS em todo o tráfego entre o navegador e a Aplicação_Web, a API e o S3.
4. THE Laboratório SHALL aplicar o princípio do privilégio mínimo a todos os papéis e políticas IAM.
5. THE Laboratório SHALL excluir credenciais AWS e segredos do código-fonte versionado.
6. THE Função_Lambda SHALL escrever logs estruturados no CloudWatch Logs sem registrar credenciais de acesso.
7. THE Aplicação_Web SHALL escapar o conteúdo dos campos dos Produtos antes de exibi-los, evitando a injeção de HTML.
8. THE Função_Lambda SHALL possuir testes automatizados para validação de dados, rotas e tratamento de erros, executáveis localmente sem acesso à conta AWS.
9. FOR ALL Produtos válidos, serializar o Produto para o formato do DynamoDB e desserializá-lo SHALL produzir um Produto equivalente ao original (propriedade de ida e volta).
10. FOR ALL Produtos do Arquivo_Produtos_Iniciais, ler o arquivo JSON, gravar no formato do DynamoDB e ler novamente SHALL produzir Produtos equivalentes aos do arquivo (propriedade de ida e volta).
11. FOR ALL execuções repetidas da Carga_Inicial sobre a mesma tabela, o conjunto de Produtos resultante SHALL ser idêntico ao da primeira execução (idempotência).
