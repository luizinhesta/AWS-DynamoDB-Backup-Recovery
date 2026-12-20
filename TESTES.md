# TESTES — Loja Virtual à Prova de Falhas: PITR, Backup, Export S3 e Recuperação no DynamoDB

Este guia reúne os cinco testes práticos do laboratório. Eles usam a mesma infraestrutura criada no `IMPLANTACAO.md`: a mesma Tabela_Produtos, a mesma Função_Lambda, o mesmo AWS_Backup e o mesmo Bucket_Exportacoes. Nenhum recurso novo é criado além das tabelas restauradas e das exportações geradas durante os testes.

Todos os passos usam o Console_AWS em português. Os nomes de menus, abas e botões aparecem também em inglês, entre parênteses, porque o texto exato pode variar um pouco entre versões do console.

## Antes de começar

- Execute os testes na ordem 01, 02, 03, 04 e 05. Cada teste parte do estado deixado pelo anterior.
- Use sempre a Região_Principal definida na etapa 1 do `IMPLANTACAO.md`. Tabelas restauradas, backups e exportações ficam nessa região.
- Os nomes de tabelas restauradas abaixo são sugestões. Se a nomenclatura da etapa 1 for diferente, adapte e use os mesmos nomes até o Teste 05.

| Mecanismo | Tabela_Restaurada sugerida |
|---|---|
| PITR (Teste 01) | `lab-dynamodb-produtos-restore-pitr` |
| On-Demand Backup (Teste 02) | `lab-dynamodb-produtos-restore-ondemand` |
| AWS Backup (Teste 03) | `lab-dynamodb-produtos-restore-awsbackup` |
| Import from S3 (Teste 04) | `lab-dynamodb-produtos-import-s3` |

- **Fotografias.** Mantenha as fotografias no Bucket_Fotografias durante todos os testes. As fotografias não fazem parte dos backups do DynamoDB. Uma Tabela_Restaurada guarda apenas a chave da fotografia no campo `fotografia`. Se o objeto sumir do bucket, o produto restaurado aparece sem imagem. Por isso, não exclua objetos do Bucket_Fotografias, mesmo os dos produtos que você excluir pela aplicação.
- **Tabelas_Restauradas.** Mantenha todas as Tabelas_Restauradas até o fim do Teste 05. O laboratório não exclui nenhuma delas automaticamente.
- **Como contar os produtos de uma tabela.** Abra **DynamoDB > Tabelas (Tables)**, selecione a tabela e clique em **Explorar itens da tabela (Explore table items)**. Execute a verificação (**Scan**) e conte os itens retornados. O campo "Contagem de itens" (Item count) da visão geral é atualizado a cada cerca de seis horas e não serve para estes testes.
- **Como comparar duas tabelas.** Em **Explorar itens**, ordene ou anote os valores de `nome`, `categoria`, `preco`, `estoque` e `fotografia` de cada produto. Compare os `produto_id`, os nomes e os valores.
- **Horários.** Anote todos os horários com o fuso horário. O console do DynamoDB mostra o horário local do navegador. Use sempre o mesmo fuso nas anotações.

Crie uma tabela de anotações para o Aluno preencher durante os testes:

| Anotação | Valor |
|---|---|
| Horário H1 (Teste 01, dez produtos confirmados) | |
| Nome do Backup_Sob_Demanda (Teste 02) | |
| Horário do backup do AWS_Backup (Teste 03) | |
| Início e fim da exportação incremental (Teste 04) | |

---

## Teste 01 — PITR (Point-in-Time Recovery)

### Objetivo

Recuperar a Tabela_Produtos para um instante anterior ao cadastro de três produtos e confirmar que a restauração gera uma tabela nova com os dez produtos originais.

### Pré-requisitos

- Implantação concluída e validada (etapas 1 a 25 do `IMPLANTACAO.md`).
- PITR habilitado na Tabela_Produtos `lab-dynamodb-produtos` com período de recuperação de 35 dias (etapa 15).
- Acesso à Aplicação_Web.
- Três fotografias de produtos nos formatos JPEG, PNG ou WebP, com até 5 MB cada.

### Passo a passo

1. Abra a Aplicação_Web pelo domínio configurado na etapa 13. Confirme que o catálogo mostra **10 produtos** e que o dashboard indica 10 na quantidade de produtos.
2. No Console_AWS, abra **DynamoDB > Tabelas (Tables) > `lab-dynamodb-produtos`** e vá à aba **Backups**. Na seção **Recuperação para um ponto no tempo (Point-in-time recovery)**, confirme que o status é **Ativado (On)** e anote a **Última hora restaurável (Latest restorable time)**.
3. Aguarde pelo menos dois minutos. Anote o horário atual como **H1**. Esse é o instante para o qual você vai restaurar. Ele precisa estar entre a "Primeira hora restaurável" (Earliest restorable time) e a "Última hora restaurável".
4. Na Aplicação_Web, cadastre **três novos produtos**, cada um com fotografia (**Novo produto**, preencha nome, categoria, descrição, preço e estoque, envie a imagem e salve). Use nomes fáceis de reconhecer, como "Produto Teste PITR 1", "2" e "3".
5. Atualize a página e confirme que o catálogo mostra **13 produtos** e que as três fotografias aparecem.
6. Volte à aba **Backups** da Tabela_Produtos e clique em **Restaurar para o ponto no tempo (Restore to point in time)**.
7. Na tela de restauração, preencha:
   - **Nome da nova tabela de destino (New table name):** `lab-dynamodb-produtos-restore-pitr`.
   - **Hora de restauração (Restore date and time):** escolha **Selecionar data e hora (Select date and time)** e informe o horário **H1**. Não use "Última hora restaurável", porque ela inclui os três produtos novos.
   - Mantenha as demais opções padrão e confirme a restauração.
8. Abra **DynamoDB > Tabelas** e aguarde o status da nova tabela mudar de **Criando (Creating)** para **Ativa (Active)**. Pode levar alguns minutos.
9. Abra a tabela `lab-dynamodb-produtos-restore-pitr`, clique em **Explorar itens da tabela** e execute a verificação (**Scan**).

**Capturas de tela**

![Cadastro de um dos três produtos de teste](<imagens/imagem (33).png>)
*Cadastro de um dos três produtos de teste*

![Catálogo com 13 produtos depois dos cadastros](<imagens/imagem (35).png>)
*Catálogo com 13 produtos depois dos cadastros*

![Tela Restaurar para um ponto no tempo](<imagens/imagem (36).png>)
*Tela Restaurar para um ponto no tempo*

![Tabela lab-dynamodb-produtos-restore-pitr ativa](<imagens/imagem (41).png>)
*Tabela lab-dynamodb-produtos-restore-pitr ativa*

![Scan da tabela restaurada: 10 itens, o estado anterior aos cadastros](<imagens/imagem (40).png>)
*Scan da tabela restaurada: 10 itens, o estado anterior aos cadastros*

![A tabela restaurada vem com PITR desativado](<imagens/imagem (38).png>)
*A tabela restaurada vem com PITR desativado*

### Resultado esperado

- A restauração cria uma tabela nova. A Tabela_Produtos não é alterada e continua com 13 produtos.
- A tabela `lab-dynamodb-produtos-restore-pitr` contém **10 produtos**, exatamente os da Carga_Inicial. Os três produtos "Produto Teste PITR" não existem nela.
- A tabela restaurada não herda todas as configurações da original. Ela não vem com o PITR ativo nem com alarmes e políticas associadas. Isso é esperado.

### Validação

- [ ] A tabela restaurada tem 10 itens.
- [ ] Nenhum dos três produtos criados no passo 4 aparece na tabela restaurada.
- [ ] Os dez `produto_id`, nomes, preços e estoques da tabela restaurada são iguais aos da Carga_Inicial.
- [ ] A Tabela_Produtos continua com 13 itens.
- [ ] Os três objetos de fotografia continuam no Bucket_Fotografias (não os exclua).

---

## Teste 02 — On-Demand Backup

### Objetivo

Criar um backup manual da Tabela_Produtos com treze produtos, excluir três produtos pela aplicação e restaurar o backup em uma tabela nova com os treze produtos.

### Pré-requisitos

- Teste 01 concluído. A Tabela_Produtos tem **13 produtos** (os dez iniciais e os três do Teste 01).
- As fotografias dos três produtos do Teste 01 continuam no Bucket_Fotografias.
- Acesso à Aplicação_Web.

### Passo a passo

1. Na Aplicação_Web, confirme que o catálogo mostra **13 produtos**.
2. No Console_AWS, abra **DynamoDB > Tabelas > `lab-dynamodb-produtos`** e vá à aba **Backups**. Na seção **Backups sob demanda (On-demand backups)**, clique em **Criar backup (Create backup)**.
3. Informe o nome `backup-ondemand-13-produtos` em **Nome do backup (Backup name)**. Mantenha a opção de backup com as configurações padrão e confirme em **Criar backup**. Anote o nome do backup.
4. Aguarde a conclusão. O status do backup passa de **Criando (Creating)** para **Disponível (Available)**. Atualize a lista até ver **Disponível**. Não prossiga antes disso.
5. Na Aplicação_Web, exclua **três produtos** (por exemplo, os três "Produto Teste PITR"). Confirme a exclusão no diálogo de cada um.
6. Atualize a página e confirme que o catálogo mostra **10 produtos**.
7. Volte à aba **Backups** da Tabela_Produtos, selecione o backup `backup-ondemand-13-produtos` e clique em **Restaurar (Restore)**.
8. Informe o **Nome da nova tabela de destino** `lab-dynamodb-produtos-restore-ondemand` e confirme.
9. Aguarde o status da nova tabela passar a **Ativa (Active)**.
10. Abra a nova tabela, clique em **Explorar itens da tabela** e execute a verificação (**Scan**).

**Capturas de tela**

![Criação do backup sob demanda da tabela](<imagens/imagem (42).png>)
*Criação do backup sob demanda da tabela*

![Backup disponível na aba Backups, tipo USER](<imagens/imagem (43).png>)
*Backup disponível na aba Backups, tipo USER*

![Detalhes do backup sob demanda](<imagens/imagem (44).png>)
*Detalhes do backup sob demanda*

![Exclusão de produto para simular a perda de dados](<imagens/imagem (45).png>)
*Exclusão de produto para simular a perda de dados*

![Catálogo depois das exclusões](<imagens/imagem (59).png>)
*Catálogo depois das exclusões*

![Tela Restaurar tabela do backup](<imagens/imagem (46).png>)
*Tela Restaurar tabela do backup*

![Restauração enviada: a nova tabela aparece com status Criando. Confira o nome digitado, que aqui ficou sem o l inicial](<imagens/imagem (47).png>)
*Restauração enviada: a nova tabela aparece com status Criando. Confira o nome digitado, que aqui ficou sem o l inicial*

### Resultado esperado

- O backup fica **Disponível** antes da exclusão. O conteúdo dele é fixo no momento em que foi criado.
- A restauração cria uma tabela nova. A Tabela_Produtos continua com 10 produtos.
- A tabela `lab-dynamodb-produtos-restore-ondemand` contém **13 produtos**, incluindo os três que você excluiu pela aplicação.

### Validação

- [ ] O backup `backup-ondemand-13-produtos` aparece como **Disponível**.
- [ ] A tabela restaurada tem 13 itens, e os três produtos excluídos estão entre eles.
- [ ] A Tabela_Produtos tem 10 itens.
- [ ] Compare as duas tabelas: a diferença entre elas é exatamente os três produtos excluídos.
- [ ] Compare a tabela restaurada do Teste 02 com a do Teste 01: a do Teste 02 tem três itens a mais.
- [ ] As fotografias dos três produtos excluídos continuam no Bucket_Fotografias e aparecem quando a tabela restaurada é usada (Teste 05).

---

## Teste 03 — AWS Backup

### Objetivo

Verificar a configuração do AWS_Backup, executar um backup sob demanda, alterar e excluir produtos e restaurar o ponto de recuperação em uma tabela nova com os dados do momento do backup.

### Pré-requisitos

- Backup_Vault, Plano_Backup e atribuição de recursos criados nas etapas 17 a 21 do `IMPLANTACAO.md`.
- A Tabela_Produtos tem **10 produtos** (estado após o Teste 02).
- O papel IAM do AWS_Backup criado na implantação, com permissões para backup e restauração do DynamoDB.

### Passo a passo

1. Abra **AWS Backup > Cofres de backup (Backup vaults)** e abra o Backup_Vault criado na etapa 17. Confirme que o cofre existe e que há pelo menos o ponto de recuperação (**Recovery point**) do backup inicial da etapa 21.
2. Abra **AWS Backup > Planos de backup (Backup plans)** e abra o Plano_Backup. Confirme a regra de backup (**Backup rule**) com retenção de **7 dias** (**Retention**) e o Backup_Vault como destino.
3. No Plano_Backup, abra a seção **Atribuições de recursos (Resource assignments)** e confirme que a Tabela_Produtos `lab-dynamodb-produtos` está protegida. Em **AWS Backup > Recursos protegidos (Protected resources)**, confirme que a tabela aparece na lista.
4. Em **AWS Backup > Recursos protegidos**, abra a Tabela_Produtos e clique em **Criar backup sob demanda (Create on-demand backup)**. Escolha:
   - **Backup imediato (Create backup now)**.
   - **Período de retenção (Retention period):** 7 dias, igual ao do plano, ou o valor que a turma decidir.
   - **Cofre de backup (Backup vault):** o Backup_Vault do laboratório.
   - **Perfil de serviço (IAM role):** o papel do AWS_Backup da implantação.
5. Em **AWS Backup > Trabalhos (Jobs) > Trabalhos de backup (Backup jobs)**, acompanhe o trabalho até o status **Concluído (Completed)**. Anote o horário de conclusão.
6. Na Aplicação_Web, anote os dados dos 10 produtos (nome, preço e estoque de cada um). Eles são os dados do momento do backup.
7. Ainda na aplicação, altere dois produtos (por exemplo, mude o preço do Notebook Dell e o estoque do Mouse sem fio) e exclua dois produtos (por exemplo, Webcam Full HD e Pen drive 128 GB). Atualize e confirme que o catálogo mostra **8 produtos** com os valores alterados.
8. Em **AWS Backup > Cofres de backup**, abra o Backup_Vault, selecione o ponto de recuperação criado no passo 4 e clique em **Restaurar (Restore)**.
9. Na tela de restauração, informe o **Nome da tabela (Table name)** `lab-dynamodb-produtos-restore-awsbackup`, mantenha o perfil de serviço da implantação e confirme.
10. Em **AWS Backup > Trabalhos > Trabalhos de restauração (Restore jobs)**, aguarde o status **Concluído (Completed)**.
11. Abra **DynamoDB > Tabelas > `lab-dynamodb-produtos-restore-awsbackup`** e confirme o status **Ativa**. Em **Explorar itens da tabela**, execute a verificação (**Scan**).

**Capturas de tela**

![Pontos de recuperação no cofre lab-dynamodb-vault](<imagens/imagem (50).png>)
*Pontos de recuperação no cofre lab-dynamodb-vault*

![Backup sob demanda pelo AWS Backup: retenção de 7 dias e cofre do laboratório](<imagens/imagem (55).png>)
*Backup sob demanda pelo AWS Backup: retenção de 7 dias e cofre do laboratório*

![Trabalho de backup em execução](<imagens/imagem (57).png>)
*Trabalho de backup em execução*

![Lista de trabalhos de backup](<imagens/imagem (58).png>)
*Lista de trabalhos de backup*

![Produtos alterados e excluídos na aplicação (8 produtos)](<imagens/imagem (61).png>)
*Produtos alterados e excluídos na aplicação (8 produtos)*

![Trabalho de restauração pendente](<imagens/imagem (60).png>)
*Trabalho de restauração pendente*

![Restauração concluída em 4 minutos](<imagens/imagem (63).png>)
*Restauração concluída em 4 minutos*

![Tabela lab-dynamodb-produtos-restore-awsbackup sendo criada](<imagens/imagem (62).png>)
*Tabela lab-dynamodb-produtos-restore-awsbackup sendo criada*

### Resultado esperado

- O Backup_Vault, o Plano_Backup (retenção de 7 dias) e a Tabela_Produtos como recurso protegido estão configurados.
- O backup sob demanda termina com status **Concluído**.
- A tabela `lab-dynamodb-produtos-restore-awsbackup` contém **10 produtos** com os valores anotados no passo 6, inclusive os dois produtos excluídos e os preços e estoques originais dos dois produtos alterados.
- A Tabela_Produtos continua com 8 produtos e os valores alterados.

### Validação

- [ ] Backup_Vault, Plano_Backup e recurso protegido conferidos nos passos 1 a 3.
- [ ] Trabalho de backup **Concluído** e trabalho de restauração **Concluído**.
- [ ] A tabela restaurada tem 10 itens com os valores do passo 6.
- [ ] A diferença entre a Tabela_Produtos (8 itens) e a tabela restaurada corresponde às duas alterações e às duas exclusões feitas.

### Retenção maior que sete dias e retenção de sete anos

O Plano_Backup do laboratório mantém os pontos de recuperação por sete dias. Isso basta para o laboratório, mas não representa a maioria dos ambientes corporativos. A retenção de um backup do AWS Backup é uma configuração da regra do plano ou do backup sob demanda, e você pode aumentá-la sem mudar a tabela.

Empresas costumam manter backups por períodos longos, como **sete anos**, porque normas fiscais, contábeis, contratuais ou de auditoria exigem guardar o histórico por esse prazo. Nesses casos, o desenho típico usa:

- **Regra de retenção longa.** O Plano_Backup recebe uma regra com retenção de cerca de 2.555 dias (sete anos), geralmente separada da regra de curto prazo. Por exemplo, uma regra diária com 35 dias e uma regra mensal com sete anos.
- **Armazenamento frio (Cold storage).** Para tabelas do DynamoDB, o AWS Backup permite mover pontos de recuperação para armazenamento frio, o que reduz o custo da retenção longa. Esse recurso exige a opção de recursos avançados de backup do DynamoDB (**Advanced features for DynamoDB backups**) e impõe um tempo mínimo de permanência no armazenamento frio. Consulte a documentação do AWS Backup para os valores atuais antes de configurar.
- **Proteção contra exclusão.** O **AWS Backup Vault Lock** impede que alguém, inclusive administradores, apague ou encurte a retenção dos pontos de recuperação antes do prazo. Em modo de conformidade (**compliance mode**), o bloqueio não pode ser desfeito depois do período de carência.
- **Cópia em outra conta ou região.** Uma regra de cópia (**Copy**) replica os pontos de recuperação para outro cofre, em outra região ou conta, para resistir a falhas e a acessos indevidos.

O laboratório não aplica essas configurações, porque elas são irreversíveis ou de longa duração. Se quiser praticar a retenção longa, altere apenas a retenção de um backup sob demanda de teste e observe o campo de expiração (**Expiration**) no ponto de recuperação.

---

## Teste 04 — Export/Import S3

### Objetivo

Examinar a Exportação_S3 inicial, importá-la em uma tabela nova, gerar uma nova exportação completa e uma exportação incremental e comparar os resultados. O teste também mostra por que a Exportação_S3 não é um backup nativo do DynamoDB.

### Pré-requisitos

- Exportação_S3 completa inicial criada na etapa 23 do `IMPLANTACAO.md`, no Bucket_Exportacoes.
- PITR ativo na Tabela_Produtos. A exportação completa e a incremental usam o PITR como origem.
- Testes 01 a 03 concluídos. A Tabela_Produtos tem 8 produtos, com alterações e exclusões feitas no Teste 03.
- Pelo menos 15 minutos de intervalo entre o horário do Teste 03 e o fim da janela da exportação incremental (veja o passo 9).

### Passo a passo

1. Abra **DynamoDB > Tabelas > `lab-dynamodb-produtos` > aba Backups** (ou **Exportações para o S3 (Exports to S3)** no menu lateral) e confirme que o **PITR** está **Ativado (On)**.
2. Em **DynamoDB > Exportações para o S3 (Exports to S3)**, localize a exportação completa inicial. Confirme o status **Concluída (Completed)** e anote o **Identificador da exportação (Export ID)**.
3. Abra **S3 > Bucket_Exportacoes** e navegue por `AWSDynamoDB/<Export ID>/`. Identifique:
   - `manifest-summary.json`: resumo da exportação, com horário, quantidade de itens, formato e identificador da tabela.
   - `manifest-files.json`: lista dos arquivos de dados e o número de itens de cada um.
   - Os arquivos `manifest-summary.md5` e `manifest-files.md5`: somas de verificação dos manifestos.
   - A pasta `data/`: arquivos `.json.gz` com os itens exportados em formato DynamoDB JSON.
4. Abra `manifest-summary.json` (baixe o arquivo, ou use **Abrir (Open)** quando o console permitir) e confirme que `itemCount` é **10**.
5. Importe a exportação. Em **DynamoDB > Importações do S3 (Imports from S3)**, clique em **Importar do S3 (Import from S3)** e preencha:
   - **Origem (Source S3 URL):** o caminho `s3://<Bucket_Exportacoes>/AWSDynamoDB/<Export ID>/data/`.
   - **Proprietário do bucket (Bucket owner):** a conta atual.
   - **Compressão (Import file compression):** GZIP.
   - **Formato do arquivo (Import file format):** DynamoDB JSON.
   - **Nome da tabela de destino (Table name):** `lab-dynamodb-produtos-import-s3`.
   - **Chave de partição (Partition key):** `produto_id`, tipo **String**, sem chave de classificação.
   - **Configurações da tabela (Table settings):** **Personalizar (Customize settings)**, capacidade **Sob demanda (On-demand)**.
6. Aguarde o status da importação mudar de **Importando (Importing)** para **Concluída (Completed)** e o da tabela ficar **Ativa**. Em **Explorar itens da tabela**, execute a verificação (**Scan**).
7. Gere uma nova exportação completa. Em **DynamoDB > Exportações para o S3**, clique em **Exportar para o S3 (Export to S3)** e preencha:
   - **Tabela de origem (Source table):** `lab-dynamodb-produtos`.
   - **Destino (Destination S3 bucket):** o Bucket_Exportacoes.
   - **Exportar de um ponto no tempo (Point in time):** exportação completa (**Full export**), com a hora atual.
   - **Formato (Exported file format):** DynamoDB JSON.
   Aguarde o status **Concluída** e anote o novo Export ID.
8. Confirme o `itemCount` no `manifest-summary.json` da nova exportação. O valor esperado é **8**.
9. Gere a exportação incremental. Antes, confirme que passaram pelo menos 15 minutos desde as alterações do Teste 03. Se o Teste 03 foi feito há mais de 24 horas, faça agora uma alteração simples na aplicação (por exemplo, mude o estoque de um produto), anote o horário e aguarde 15 minutos. Em **Exportar para o S3**, escolha:
   - **Tipo de exportação (Export type):** **Exportação incremental (Incremental export)**.
   - **Hora de início (Export period start):** um horário **anterior** às alterações do Teste 03 e dentro dos últimos 35 dias do PITR.
   - **Hora de fim (Export period end):** um horário posterior às alterações e anterior ao momento atual.
   - **Tipo de visualização (Export view type):** **Imagens novas e antigas (New and old images)**, para ver o valor anterior e o novo de cada item.
   - **Formato:** DynamoDB JSON.
   O serviço aceita janelas de **no mínimo 15 minutos e no máximo 24 horas**, com o início dentro da janela do PITR e o fim já passado. O início é incluído e o fim é excluído. Se a janela com as alterações for maior que 24 horas, divida-a em exportações consecutivas.
10. Aguarde o status **Concluída**. Em `AWSDynamoDB/<Export ID incremental>/`, abra o `manifest-summary.json` e confirme o período exportado e a quantidade de itens.
11. Compare as exportações completa inicial, completa nova e incremental, conforme a validação.

**Capturas de tela**

![Pasta da exportação no Bucket_Exportacoes](<imagens/imagem (67).png>)
*Pasta da exportação no Bucket_Exportacoes*

![Arquivos de dados da exportação (.json.gz)](<imagens/imagem (68).png>)
*Arquivos de dados da exportação (.json.gz)*

![Objeto manifest-summary.json](<imagens/imagem (66).png>)
*Objeto manifest-summary.json*

![Importação: compressão GZIP e formato JSON do DynamoDB](<imagens/imagem (71).png>)
*Importação: compressão GZIP e formato JSON do DynamoDB*

![Nome da nova tabela e chave de partição produto_id (String)](<imagens/imagem (70).png>)
*Nome da nova tabela e chave de partição produto_id (String)*

![Tabela importada lab-dynamodb-produtos-import-s3 ativa](<imagens/imagem (75).png>)
*Tabela importada lab-dynamodb-produtos-import-s3 ativa*

![Scan da tabela importada](<imagens/imagem (76).png>)
*Scan da tabela importada*

![Nova exportação completa para o Bucket_Exportacoes](<imagens/imagem (78).png>)
*Nova exportação completa para o Bucket_Exportacoes*

![Configurações adicionais da exportação](<imagens/imagem (79).png>)
*Configurações adicionais da exportação*

![Nova exportação em andamento](<imagens/imagem (80).png>)
*Nova exportação em andamento*

![Nova exportação concluída com 8 itens](<imagens/imagem (81).png>)
*Nova exportação concluída com 8 itens*

![Período da exportação incremental](<imagens/imagem (82).png>)
*Período da exportação incremental*

![Exportação incremental configurada](<imagens/imagem (83).png>)
*Exportação incremental configurada*

![Exportação incremental concluída](<imagens/imagem (85).png>)
*Exportação incremental concluída*

### Resultado esperado

- A estrutura no S3 tem manifestos (`manifest-summary.json`, `manifest-files.json` e os `.md5`) e a pasta `data/` com arquivos compactados.
- A Importação_S3 cria a tabela `lab-dynamodb-produtos-import-s3` com **10 produtos**, os da exportação completa inicial.
- A nova exportação completa tem **8 itens**, o estado atual da Tabela_Produtos.
- A exportação incremental contém apenas os itens que mudaram na janela: os itens alterados e os excluídos. Itens inalterados não aparecem.

### Validação

- [ ] `manifest-summary.json` da exportação inicial indica 10 itens.
- [ ] A tabela importada tem 10 itens e os mesmos valores da Carga_Inicial.
- [ ] A exportação completa nova indica 8 itens.
- [ ] A exportação incremental tem registros para os produtos alterados e excluídos do Teste 03. Em uma exclusão aparece só a imagem antiga (`OldImage`). Em uma alteração aparecem a imagem antiga e a nova (`NewImage`). Cada registro traz as chaves (`Keys`) e a hora da modificação.
- [ ] A exportação completa mostra o estado inteiro da tabela. A incremental mostra só as mudanças do período. Anote essa diferença.
- [ ] Os arquivos exportados continuam no Bucket_Exportacoes.

### A Exportação_S3 não é um backup nativo do DynamoDB

A Exportação_S3 copia os itens da tabela para arquivos no S3. Ela é útil para análise, auditoria e para carregar dados em outra tabela, mas **não equivale a um backup nativo do DynamoDB**:

- **Restauração de volta.** Um backup do DynamoDB (sob demanda ou do AWS Backup) e o PITR restauram a tabela por um recurso próprio do serviço. A exportação só volta ao DynamoDB pela Importação_S3, que lê os arquivos e cria uma tabela nova, sempre com os parâmetros de chave e capacidade que você informa.
- **Configurações da tabela.** A exportação guarda os itens. Ela não guarda índices secundários, configurações de capacidade, criptografia, tags, políticas, TTL nem outras propriedades da tabela. Um backup nativo preserva as configurações de chave, índices e criptografia.
- **Tipo de dados.** Os arquivos são texto (DynamoDB JSON). Itens com tipos de dados específicos exigem cuidado na leitura e na importação.
- **Exportação incremental.** Ela registra as mudanças de um período (imagens novas e antigas). Não é uma cópia completa da tabela e não pode ser importada diretamente como se fosse uma exportação completa.
- **Importação.** Ela sempre cria uma tabela nova. Não é possível importar para uma tabela existente.
- **Retenção e governança.** Os arquivos ficam no S3 e seguem as regras do bucket. Não há catálogo, ciclo de vida nem cofre de proteção como no AWS Backup, a menos que você os configure no S3.
- **Fotografias.** A exportação também não inclui os objetos do Bucket_Fotografias, só as chaves.

Use a Exportação_S3 como complemento: para análises, auditorias, arquivamento de dados e migração entre tabelas. Use PITR, On-Demand Backup e AWS Backup como mecanismos de proteção e recuperação.

---

## Teste 05 — Validação final

### Objetivo

Comparar todas as tabelas geradas, validar os dados de cada mecanismo, apontar temporariamente a Função_Lambda para uma Tabela_Restaurada, validar pela interface e comparar os quatro mecanismos de proteção.

### Pré-requisitos

- Testes 01 a 04 concluídos.
- As quatro Tabelas_Restauradas mantidas e com status **Ativa**:
  - `lab-dynamodb-produtos-restore-pitr`
  - `lab-dynamodb-produtos-restore-ondemand`
  - `lab-dynamodb-produtos-restore-awsbackup`
  - `lab-dynamodb-produtos-import-s3`
- Permissão no IAM para editar o papel da Função_Lambda CRUD e permissão no Lambda para editar variáveis de ambiente.
- Fotografias ainda presentes no Bucket_Fotografias.

### Passo a passo

1. **Compare todas as tabelas.** Para cada tabela, incluindo a Tabela_Produtos, abra **Explorar itens da tabela**, execute o **Scan** e preencha a tabela abaixo.

   | Tabela | Itens esperados | Origem dos dados |
   |---|---|---|
   | `lab-dynamodb-produtos` | 8 | Estado atual, após o Teste 03 |
   | `lab-dynamodb-produtos-restore-pitr` | 10 | Horário H1 do Teste 01 |
   | `lab-dynamodb-produtos-restore-ondemand` | 13 | Backup do Teste 02 |
   | `lab-dynamodb-produtos-restore-awsbackup` | 10 | Ponto de recuperação do Teste 03 |
   | `lab-dynamodb-produtos-import-s3` | 10 | Exportação completa inicial do Teste 04 |

2. **Valide os dados por mecanismo.**
   - PITR: sem os três "Produto Teste PITR".
   - On-Demand Backup: com os três "Produto Teste PITR" que foram excluídos depois.
   - AWS Backup: com os preços e estoques originais dos produtos alterados e com os produtos excluídos no Teste 03.
   - Import from S3: com os dez produtos da Carga_Inicial.
3. **Ajuste as permissões IAM antes de apontar a função.** A Função_Lambda só tem permissão na Tabela_Produtos (privilégio mínimo). Se `TABLE_NAME` apontar para outra tabela sem ajuste, a API devolve erro 500 por acesso negado. Para a tabela escolhida (sugestão: `lab-dynamodb-produtos-restore-ondemand`, que tem 13 produtos e é fácil de reconhecer):
   1. Abra **IAM > Perfis (Roles)** e selecione o papel da Função_Lambda CRUD.
   2. Abra a política de permissões (**Permissions policies**) da tabela e clique em **Editar (Edit)**.
   3. Na ação de DynamoDB, mantenha as mesmas ações do papel atual (`dynamodb:GetItem`, `dynamodb:PutItem`, `dynamodb:UpdateItem`, `dynamodb:DeleteItem` e `dynamodb:Scan`) e adicione, em **Recursos (Resources)**, o ARN da Tabela_Restaurada, no formato `arn:aws:dynamodb:<região>:<id-da-conta>:table/lab-dynamodb-produtos-restore-ondemand`. Não use `*` para todas as tabelas.
   4. Salve a política (**Salvar alterações / Save changes**) e aguarde alguns segundos para a alteração se propagar.
   Repita este ajuste para cada Tabela_Restaurada que você pretende usar na Função_Lambda, sempre **antes** de alterar `TABLE_NAME` para ela.
4. **Altere `TABLE_NAME` temporariamente.** Em **Lambda > Funções (Functions) > Função_Lambda CRUD > Configuração (Configuration) > Variáveis de ambiente (Environment variables) > Editar (Edit)**, anote o valor atual (`lab-dynamodb-produtos`), altere `TABLE_NAME` para `lab-dynamodb-produtos-restore-ondemand` e salve. Aguarde cerca de um minuto para as próximas invocações usarem o novo valor.
5. **Valide pela interface.** Abra a Aplicação_Web (use uma janela anônima ou recarregue a página com Ctrl+F5). Confirme que o catálogo mostra **13 produtos**, que o dashboard reflete essa tabela e que as fotografias dos três produtos extras aparecem.
6. Para não misturar dados entre tabelas, faça somente leitura nesta etapa: pesquise, filtre e navegue. Se você cadastrar, editar ou excluir produtos agora, essas mudanças ficam na Tabela_Restaurada e alteram o resultado da comparação do passo 1.
7. **Retorne `TABLE_NAME` à Tabela_Produtos.** Edite novamente a variável de ambiente, volte o valor para `lab-dynamodb-produtos` e salve. Aguarde cerca de um minuto, recarregue a Aplicação_Web e confirme que o catálogo mostra os **8 produtos** da Tabela_Produtos.
8. **Compare os quatro mecanismos.** Use a tabela abaixo e responda, com base nos testes, qual mecanismo você usaria em cada situação.

   | Característica | PITR | On-Demand Backup | AWS Backup | Export/Import S3 |
   |---|---|---|---|---|
   | Como funciona | Restauração contínua para qualquer segundo da janela | Cópia manual da tabela em um instante | Backups agendados ou sob demanda, gerenciados em cofres | Cópia dos itens em arquivos no S3 |
   | Granularidade | Segundo a segundo | Um instante por backup | Um instante por ponto de recuperação | Instante da exportação completa. Incremental por período |
   | Retenção | 1 a 35 dias (laboratório: 35) | Até a exclusão do backup | Definida pelo plano (laboratório: 7 dias) e ampliável, como sete anos | No S3 até a exclusão ou regra do bucket |
   | Automação | Contínua, depois de ativada | Manual | Agendada por plano | Manual ou por automação externa |
   | Restauração | Nova tabela, para um horário escolhido | Nova tabela, a partir do backup | Nova tabela, a partir do ponto de recuperação | Importação cria nova tabela |
   | Preserva configurações da tabela | Parcialmente | Sim, para chave, índices e criptografia | Sim, para chave, índices e criptografia | Não, você informa chave e capacidade |
   | Governança e conformidade | Limitada | Limitada | Cofres, retenção longa, Vault Lock e cópias entre regiões e contas | Depende do S3 |
   | Caso de uso típico | Corrigir erro humano recente, como exclusão ou alteração indevida | Ponto de segurança antes de uma mudança ou implantação | Política de backup corporativa, auditoria e retenção longa | Análise de dados, arquivamento, migração e auditoria |

**Capturas de tela**

![Política da função CRUD com o ARN da tabela restaurada. Adicione o ARN sem remover o da Tabela_Produtos](<imagens/imagem (86).png>)
*Política da função CRUD com o ARN da tabela restaurada. Adicione o ARN sem remover o da Tabela_Produtos*

![Variável TABLE_NAME apontando para a tabela restaurada](<imagens/imagem (88).png>)
*Variável TABLE_NAME apontando para a tabela restaurada*

![Aplicação lendo a tabela restaurada](<imagens/imagem (89).png>)
*Aplicação lendo a tabela restaurada*

### Resultado esperado

- Os itens de cada tabela batem com a coluna "Itens esperados" do passo 1.
- Com `TABLE_NAME` apontando para `lab-dynamodb-produtos-restore-ondemand`, a aplicação lista 13 produtos com as fotografias.
- Sem o ajuste das permissões IAM, a aplicação mostra erro ao carregar os produtos. Com o ajuste, ela funciona.
- Depois do retorno de `TABLE_NAME`, a aplicação volta a listar os 8 produtos da Tabela_Produtos.

### Validação

- [ ] As cinco tabelas têm a quantidade de itens esperada e os dados correspondem ao mecanismo.
- [ ] A política do papel da Função_Lambda inclui o ARN da Tabela_Restaurada usada, e nenhum caractere curinga para todas as tabelas.
- [ ] A interface mostrou os dados da Tabela_Restaurada com fotografias.
- [ ] `TABLE_NAME` voltou para `lab-dynamodb-produtos` e a aplicação mostra os 8 produtos.
- [ ] Você preencheu a comparação dos quatro mecanismos em termos de funcionalidades, características, retenção e casos de uso.
- [ ] Todas as Tabelas_Restauradas e todas as fotografias continuam disponíveis. O laboratório não exclui nenhuma delas.

### Manutenção das tabelas e das fotografias

- Mantenha as Tabelas_Restauradas (`restore-pitr`, `restore-ondemand`, `restore-awsbackup` e `import-s3`) como evidência dos testes. Nenhuma etapa deste laboratório as exclui, e o laboratório não tem rotina automática de exclusão.
- Mantenha as fotografias no Bucket_Fotografias, inclusive as dos produtos excluídos pela aplicação. Os backups do DynamoDB não as guardam, e as tabelas restauradas só funcionam por completo com elas no bucket.
- Cada nova Tabela_Restaurada que você apontar na `TABLE_NAME` precisa de ajuste prévio nas permissões IAM da Função_Lambda, como no passo 3.
