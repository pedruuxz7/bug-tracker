# 🐞 Bug Tracker

Sistema de registro e acompanhamento de bugs, criado como projeto de portfólio de QA. Permite cadastrar bugs, acompanhar o ciclo de vida deles (aberto → em correção → retestar → fechado), consultar o histórico completo de alterações e encontrar bugs rapidamente com filtros e busca. O fluxo principal é coberto por testes End-to-End com **Playwright**.

## Funcionalidades

- **Cadastro de bugs** com título, descrição, severidade (baixa, média, alta, crítica), prioridade (baixa, média, alta), ambiente (desenvolvimento, homologação, produção), responsável e evidências (links/notas).
- **Ciclo de vida com status**: `aberto → em correção → retestar → fechado`, incluindo o retorno de `retestar` para `em correção` quando o bug é reprovado no reteste. Transições inválidas são rejeitadas pela API.
- **Histórico de alterações**: criação, edições (com os campos que mudaram, de/para) e mudanças de status ficam registrados com data e hora.
- **Filtros e busca** na listagem: por status, severidade, prioridade, ambiente, responsável e busca textual em título/descrição.
- **Edição de bugs** já cadastrados.
- **Testes E2E com Playwright** cobrindo o fluxo completo de abrir, corrigir, retestar e fechar um bug, o retorno por reprovação no reteste, a validação de transição inválida na API e os filtros/busca.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Backend | Node.js + TypeScript + Express (API REST) |
| Banco de dados | PostgreSQL, acessado com o driver `pg` (pool de conexões e queries parametrizadas) |
| Frontend | HTML, CSS e JavaScript puro, servido pelo próprio Express |
| Testes E2E | Playwright (TypeScript) |

## Pré-requisitos

- **Node.js 20 ou superior** (desenvolvido e testado com Node 24).
- **PostgreSQL** acessível — o jeito mais simples é o Docker (com Docker Compose), usando o `docker-compose.yml` do projeto. Se preferir, também funciona com um PostgreSQL instalado na máquina.

## Como rodar

```bash
# 1. Instalar as dependências
npm install

# 2. Subir o PostgreSQL local (Docker)
docker compose up -d
#    ou: npm run db:up

# 3. Subir a aplicação
npm start
```

Acesse <http://localhost:3000>. As tabelas são criadas automaticamente na inicialização da aplicação (`CREATE TABLE IF NOT EXISTS`), então não há passo manual de migração.

Para desenvolvimento com recarregamento automático:

```bash
npm run dev
```

Para parar o banco: `docker compose down` (ou `npm run db:down`). Os dados ficam salvos em um volume do Docker entre uma subida e outra.

### Configuração (variáveis de ambiente)

A conexão com o banco vem da variável `DATABASE_URL`. O padrão é:

```
postgres://bug_tracker:bug_tracker@localhost:5432/bug_tracker
```

que combina com o `docker-compose.yml` — ou seja, rodando local com Docker, não precisa configurar nada.

Se o seu PostgreSQL for diferente (outro host, usuário, senha ou banco), defina a variável antes de subir a aplicação ou crie um arquivo `.env` na raiz do projeto (há um `.env.example` de referência; o `.env` é carregado automaticamente pelos scripts `npm start` e `npm run dev`):

```bash
DATABASE_URL=postgres://usuario:senha@localhost:5432/bug_tracker npm start
```

Variáveis reconhecidas: `DATABASE_URL`, `TEST_DATABASE_URL` (só para os testes) e `PORT` (padrão `3000`).

> Sem Docker, crie o usuário e os bancos manualmente no seu PostgreSQL, por exemplo:
>
> ```sql
> CREATE ROLE bug_tracker LOGIN PASSWORD 'bug_tracker';
> CREATE DATABASE bug_tracker OWNER bug_tracker;
> CREATE DATABASE bug_tracker_test OWNER bug_tracker;
> ```

## Como executar os testes E2E

Os testes rodam contra um **banco PostgreSQL de teste separado** (`bug_tracker_test`), então não sujam os dados de desenvolvimento. Esse banco é criado pelo `docker-compose.yml` junto com o de desenvolvimento; se ele não existir, o script de preparação dos testes cria automaticamente (desde que o usuário tenha permissão para criar bancos) e limpa as tabelas antes de cada execução.

```bash
# 1. Garantir que o PostgreSQL está no ar
docker compose up -d

# 2. Instalar o navegador do Playwright (só na primeira vez)
npx playwright install chromium

# 3. Rodar os testes
npm run test:e2e
```

O Playwright sobe a aplicação automaticamente (via `webServer`) em uma porta separada (3100), apontando para o banco de teste. Para usar outro banco de teste, defina `TEST_DATABASE_URL` (o nome do banco precisa terminar em `_test`). Para rodar com a interface visual do Playwright, use `npm run test:e2e:ui`.

## API

| Método | Rota | Descrição |
| --- | --- | --- |
| `GET` | `/api/bugs` | Lista bugs. Filtros via query: `status`, `severity`, `priority`, `environment`, `assignee`, `q` (busca textual) |
| `POST` | `/api/bugs` | Cria um bug (status inicial `aberto`) |
| `GET` | `/api/bugs/:id` | Detalhe do bug, incluindo o histórico de alterações |
| `PATCH` | `/api/bugs/:id` | Edita os campos do bug |
| `PATCH` | `/api/bugs/:id/status` | Muda o status, validando a transição |
| `GET` | `/api/assignees` | Lista os responsáveis já cadastrados (para o filtro) |
| `GET` | `/api/health` | Health check |

Exemplo de criação:

```bash
curl -X POST http://localhost:3000/api/bugs \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Botão de login não responde",
    "description": "Ao clicar em Entrar, nada acontece.",
    "severity": "alta",
    "priority": "alta",
    "environment": "producao",
    "assignee": "Maria Silva",
    "evidence": "Print: https://exemplo.com/prints/login.png"
  }'
```

## Estrutura do projeto

```
bug-tracker/
├── src/
│   ├── server.ts            # Ponto de entrada (conecta no banco e sobe o servidor)
│   ├── app.ts               # Rotas da API REST (Express)
│   ├── bugs.ts              # Regras de negócio, validações e queries
│   ├── db.ts                # Pool de conexões e criação das tabelas (PostgreSQL)
│   └── types.ts             # Tipos, enums e transições de status
├── public/
│   ├── index.html           # Interface (pt-BR)
│   ├── styles.css
│   └── app.js               # Lógica do frontend
├── tests/
│   ├── bug-flow.spec.ts     # E2E: fluxo completo do bug + transição inválida
│   └── filters.spec.ts      # E2E: filtros e busca
├── scripts/
│   └── prepare-test-db.ts   # Cria/limpa o banco de teste antes dos E2E
├── docker/
│   └── init-test-db.sql     # Cria o banco bug_tracker_test no Docker
├── docker-compose.yml       # PostgreSQL local para desenvolvimento
├── .env.example             # Exemplo de configuração (DATABASE_URL etc.)
└── playwright.config.ts     # Configuração do Playwright (webServer + banco de teste)
```
