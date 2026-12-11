# AWS DynamoDB — Backup & Recovery

**Um laboratório prático para aprender a proteger e recuperar dados no Amazon DynamoDB, usando uma loja virtual de informática como cenário.**

![Catálogo de produtos da aplicação do laboratório](<imagens/imagem (26).png>)
*A aplicação do laboratório: um catálogo de produtos com dashboard, pesquisa, cadastro e exclusão.*

## Por que este laboratório existe

Apagar um item por engano, rodar um script com erro ou receber uma atualização que corrompe dados são situações comuns em qualquer sistema. No DynamoDB, a pergunta que importa nessas horas é simples: **até que momento eu consigo voltar, e quanto tempo isso leva?**

Este laboratório responde a essa pergunta na prática. Você monta uma aplicação real, provoca perdas de dados de propósito e recupera as informações com cada um dos mecanismos que a AWS oferece.

## O que você vai aprender

| Mecanismo | Para que serve | O que você pratica |
|---|---|---|
| **Point-in-Time Recovery (PITR)** | Voltar a tabela para qualquer segundo dos últimos 35 dias | Restaurar a tabela para um instante anterior a um cadastro |
| **On-Demand Backup** | Guardar uma cópia manual antes de uma mudança arriscada | Criar um backup, excluir produtos e restaurar a cópia |
| **AWS Backup** | Automatizar backups com cofre, plano e retenção | Criar cofre e plano com retenção de 7 dias e restaurar um ponto de recuperação |
| **Export to S3 / Import from S3** | Levar os dados para o S3 (análise, auditoria, migração) | Exportar a tabela inteira e só as mudanças, e importar em uma nova tabela |

Ao final, você compara os quatro mecanismos e sabe qual usar em cada situação.

![PITR ativado com 35 dias e backups disponíveis na tabela](<imagens/imagem (28).png>)
*PITR ativado com janela de 35 dias e os backups da tabela listados no console do DynamoDB.*

## Como o laboratório funciona

O cenário é um catálogo de produtos de informática. A aplicação mostra um dashboard com a quantidade de produtos, os itens em estoque e o valor total, e permite cadastrar, editar e excluir produtos com fotografia. Ela é só a fonte de dados dos testes. O foco é o que acontece com a tabela do DynamoDB.

O caminho tem três partes:

1. **Implantação.** Você cria os recursos no Console da AWS, carrega dez produtos e liga os mecanismos de proteção (PITR, backup sob demanda, AWS Backup e exportação para o S3).
2. **Testes.** Você altera e apaga dados pela aplicação e recupera tudo em novas tabelas, um mecanismo por vez.
3. **Validação final.** Você aponta a aplicação para uma tabela restaurada e confirma, pelo navegador, que os dados voltaram.

![Tabelas restauradas por cada mecanismo ao lado da tabela original](<imagens/imagem (75).png>)
*Ao final dos testes, cada mecanismo gerou a sua própria tabela restaurada ao lado da tabela original.*

## Arquitetura em poucas palavras

- **Frontend:** HTML, CSS e JavaScript puros, publicados no Amazon S3 e entregues pelo Amazon CloudFront com domínio próprio (Route 53) e certificado HTTPS (AWS Certificate Manager).
- **API:** Amazon API Gateway (HTTP API) chamando duas funções AWS Lambda em Python: uma para o CRUD de produtos e outra para gerar a URL de envio de fotografias.
- **Dados:** uma tabela do Amazon DynamoDB (`lab-dynamodb-produtos`) em modo sob demanda.
- **Proteção:** PITR, backup sob demanda, AWS Backup e exportação para o S3.
- **Região:** tudo em `us-east-1` (Norte da Virgínia).

Todos os recursos são criados à mão no console, em português, sem CloudFormation, Terraform ou CDK. Assim você vê cada configuração e entende o que ela faz.

O desenho completo, com diagrama, fluxos e permissões, está em [ARQUITETURA.md](ARQUITETURA.md).

## Antes de começar

- Uma conta AWS para estudo, com permissão de administrador.
- Um domínio com zona hospedada pública no Route 53.
- PowerShell e Python 3 na sua máquina, para empacotar as funções e carregar os produtos.
- Algumas horas livres. As restaurações criam tabelas novas e levam de alguns minutos a cerca de 20 minutos cada.

> **Atenção.** A API do laboratório não tem autenticação, para manter o foco em backup e recuperação. Qualquer pessoa com o URL da API pode alterar os dados. Use apenas em conta de estudo, não divulgue o URL e exclua os recursos ao terminar.

## Por onde seguir

| Passo | Documento | O que você encontra |
|---|---|---|
| 1 | [ARQUITETURA.md](ARQUITETURA.md) | Diagrama, papel de cada serviço, modelo de dados e permissões |
| 2 | [IMPLANTACAO.md](IMPLANTACAO.md) | As 25 etapas no console, com resultado esperado e capturas de tela |
| 3 | [TESTES.md](TESTES.md) | Os cinco testes de recuperação, com capturas de cada passo |

## Pontos de atenção

- As fotografias ficam em um bucket do S3 e **não** entram nos backups do DynamoDB. Mantenha o bucket durante os testes.
- Tabelas restauradas vêm com PITR desativado e não são apagadas sozinhas. Exclua as que não for usar, para não gerar custo.
- Antes de apontar a aplicação para uma tabela restaurada, dê à função Lambda permissão nessa tabela, sem remover a permissão da tabela original.

## Estrutura do projeto

```
.
├── README.md              # Este artigo
├── ARQUITETURA.md         # Arquitetura, fluxos, modelo de dados e permissões
├── IMPLANTACAO.md         # Guia de implantação em 25 etapas
├── TESTES.md              # Cinco testes práticos de recuperação
├── imagens/               # Capturas de tela usadas na documentação
├── backend/
│   ├── crud/              # Função Lambda do CRUD (handler.py e modelo.py)
│   ├── upload/            # Função Lambda da URL pré-assinada de fotografias
│   └── tests/             # Testes automatizados do backend
├── frontend/              # Aplicação web (index.html, css/, js/) e seus testes
├── dados/
│   └── produtos_iniciais.json   # Os dez produtos iniciais
├── fotografias/           # Imagens dos produtos iniciais e LICENCAS.md
└── scripts/
    ├── carga_inicial.py         # Carga dos dez produtos direto no DynamoDB
    └── gerar_fotografias.py     # Gera as imagens da pasta fotografias/
```

## Testes automatizados

Os testes do código rodam na sua máquina, sem acessar a conta AWS:

```powershell
# Backend
pip install -r backend/requirements-dev.txt
pytest backend/tests

# Frontend
cd frontend
npm install
npm test
```

## Fontes e licenças das fotografias

As dez imagens da pasta `fotografias/` são ilustrações geradas pelo próprio projeto com o script `scripts/gerar_fotografias.py` (Python com Pillow). Não são fotografias reais nem derivam de material de terceiros, e o uso é livre no laboratório. O detalhamento de cada arquivo está em [fotografias/LICENCAS.md](fotografias/LICENCAS.md).
