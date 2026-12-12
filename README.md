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
| Banco de dados | SQLite via módulo embutido `node:sqlite` (sem dependências nativas) |
| Frontend | HTML, CSS e JavaScript puro, servido pelo próprio Express |
| Testes E2E | Playwright (TypeScript) |

Requer **Node.js 22.5 ou superior** (para o `node:sqlite`); desenvolvido e testado com Node 24.

## Como rodar

```bash
# 1. Instalar as dependências
npm install

# 2. Subir a aplicação
npm start
```

Acesse <http://localhost:3000>. O banco SQLite é criado automaticamente em `data/bug-tracker.db`.

Para desenvolvimento com recarregamento automático:

```bash
npm run dev
```

Variáveis de ambiente opcionais: `PORT` (padrão `3000`) e `DATABASE_PATH` (padrão `data/bug-tracker.db`).

## Como executar os testes E2E

```bash
# 1. Instalar o navegador do Playwright (só na primeira vez)
npx playwright install chromium

# 2. Rodar os testes
npm run test:e2e
```

O Playwright sobe a aplicação automaticamente (via `webServer`) em uma porta separada e com um **banco de teste descartável** (`data/test.db`), então os testes não sujam os dados de desenvolvimento. Para rodar com a interface visual do Playwright, use `npm run test:e2e:ui`.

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
│   ├── server.ts        # Ponto de entrada (sobe o servidor)
│   ├── app.ts           # Rotas da API REST (Express)
│   ├── bugs.ts          # Regras de negócio e validações
│   ├── db.ts            # Conexão e schema do SQLite
│   └── types.ts         # Tipos, enums e transições de status
├── public/
│   ├── index.html       # Interface (pt-BR)
│   ├── styles.css
│   └── app.js           # Lógica do frontend
├── tests/
│   ├── bug-flow.spec.ts # E2E: fluxo completo do bug + transição inválida
│   └── filters.spec.ts  # E2E: filtros e busca
├── playwright.config.ts # Configuração do Playwright (webServer + banco de teste)
└── data/                # Bancos SQLite locais (ignorados pelo Git)
```
