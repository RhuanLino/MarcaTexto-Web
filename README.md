# Marca-Texto (Next.js)

Migração do Marca-Texto (controle de estudos para concursos) da versão em
HTML/CSS/JS puro (pasta acima, `../index.html`) para Next.js com App Router,
React e TypeScript.

## Como rodar

O app precisa da API (Spring Boot + MariaDB, projeto `greefy-api` em `../api`):

```bash
cd ../api
docker compose up -d --build api  # só a API e o banco; API em http://localhost:8080
```

Depois, aqui:

```bash
npm install
npm run dev
```

Abra http://localhost:3000, crie uma conta e o primeiro plano.

O endereço da API vem de `NEXT_PUBLIC_API_URL` (padrão `http://localhost:8080`).
Para mudar, crie um `.env.local` com `NEXT_PUBLIC_API_URL=https://...`. Como é
uma variável `NEXT_PUBLIC_`, ela entra no código na build: mude e rode a build de
novo. A API só aceita chamadas das origens em `CORS_ALLOWED_ORIGINS` (padrão
`http://localhost:3000`).

### No Docker

`docker compose up -d --build` em `../api`, sem o `api` no final, sobe também este
app em http://localhost:3000 (pare o `npm run dev` antes: os dois usam a porta 3000).

Na imagem, o navegador chama `/api` no próprio endereço do site, e o Next repassa
para o serviço `greefy-api` (`rewrites` em `next.config.ts`, ligados pela variável
`API_PROXY_URL` do `Dockerfile`). Por isso a mesma imagem serve em qualquer IP ou
domínio. O endereço do site precisa estar em `CORS_ALLOWED_ORIGINS` da API.

Cada push na `main` publica `greefy-web` (amd64 e arm64) no Docker Hub; o repositório
precisa dos secrets `DOCKER_USERNAME` e `DOCKER_PASSWORD`. O deploy no Raspberry
está no README da `greefy-api`.

### Testes

Regras do ciclo e sincronização com uma API falsa em memória:

```bash
npm test
```

## Dados e sincronização

Os dados ficam no servidor, separados por conta (login por e-mail e senha, token
JWT). No navegador ficam só o token (`mt_token`), o estado do cronômetro
(`mt_timer_v1`) e os lembretes já disparados hoje (`mt_fired_<conta>`).

O `Store` continua síncrono: ao entrar, ele baixa tudo de `GET /api/me/data`
e as telas leem da memória. Cada alteração é aplicada na hora e enviada em segundo
plano por `lib/sync.ts`. Esse motor compara os dados com a última versão
confirmada pelo servidor e manda só o que mudou, uma requisição por vez e na ordem
das dependências (plano antes das disciplinas, disciplinas antes do ciclo e das
sessões; exclusões por último).

- Itens novos nascem com id temporário (`tmp_...`). Quando o servidor devolve o
  UUID, ele substitui o temporário em todos os lugares, e `Sync.resolve` traduz ids
  antigos que ainda estejam numa URL ou num estado de tela.
- Sem conexão ou com erro 5xx, o topo mostra "Sem conexão" e o envio é repetido
  sozinho (3 s, 10 s, 30 s, 60 s, e ao voltar a rede). Fechar a aba com algo
  pendente pede confirmação.
- Se o servidor recusar uma alteração (4xx), aparece um aviso e os dados são
  recarregados do servidor. Um 401 encerra a sessão.

Backups JSON da versão antiga (de um ou vários perfis) podem ser importados em
Configurações > Backup e dados, ou já na criação do primeiro plano. A importação
substitui os dados da conta (`POST /api/me/data/import`).

## Estrutura

```
app/                      uma rota por tela (/painel, /edital, /cronograma...)
  layout.tsx              fontes, metadados e a casca <AppShell>
  manifest.ts             manifesto do app instalável
  globals.css             estilos da versão original (sem mudanças além das fontes)
lib/
  types.ts                tipos dos dados salvos
  utils.ts                datas, formatação e coleções
  api.ts                  cliente HTTP da API e token de login
  sync.ts                 envio das alterações para a API em segundo plano
  store.ts                dados em memória e regras (porta do js/store.js)
  challenges.ts           desafios e ranking da competição
  flashcards.ts           cliente dos flashcards (a API escolhe o cartão e o intervalo)
  flashText.ts            lacunas, Markdown, resposta digitada e importação
  useStore.ts             hook que re-renderiza quando o Store salva
  toast.ts                avisos rápidos
  nav.ts                  menu e lista de telas
components/
  AppShell.tsx            carrega os dados, tema, onboarding, menu, topo, popovers
  Onboarding.tsx          entrar/criar conta, sem conexão, primeiro plano
  BackupImport.tsx        importar backup JSON (com escolha de perfil)
  Dialogs.tsx             modais globais: plano, registrar estudo, perfil, confirmar
  charts.tsx              barras, rosca, mapa de constância e tooltip
  ui.tsx                  Modal, Popover, Toaster, Avatar, etc.
  Icon.tsx                ícones
  ReviewTabs.tsx          abas Tópicos e Flashcards da tela Revisões
  flash/                  conteúdo e editor dos flashcards
  views/                  uma tela por arquivo
```

## Status da migração

| Tela                  | Original                    | Status      |
| --------------------- | --------------------------- | ----------- |
| Onboarding            | js/views/onboarding.js      | migrada     |
| Painel                | js/views/painel.js          | migrada     |
| Cronômetro            | js/views/cronometro.js + js/timer.js | migrada     |
| Plano e ciclo         | js/views/plano.js           | migrada     |
| Estudar agora         | (nova)                      | ciclo de estudos por blocos |
| Edital verticalizado  | js/views/edital.js          | migrada     |
| Revisões              | js/views/revisoes.js        | migrada     |
| Cronograma            | js/views/cronograma.js      | migrada     |
| Horários da semana    | js/views/horarios.js        | migrada     |
| Histórico             | js/views/historico.js       | migrada     |
| Estatísticas          | js/views/estatisticas.js    | migrada     |
| Simulados             | js/views/simulados.js       | migrada     |
| Redações              | js/views/redacoes.js + js/ai.js | migrada (lista em /redacoes, editor em /redacoes/[id]) |
| Competição            | js/views/competicao.js      | migrada     |
| Configurações         | js/views/config.js          | migrada     |
| Notificações e offline| js/notify.js, sw.js         | migrada     |

Telas pendentes mostram um aviso (`components/views/EmMigracao.tsx`). Para migrar
uma: crie `components/views/<Tela>.tsx` (client component que chama `useStore()`
e retorna `null` enquanto `Store.loaded` for falso), troque o conteúdo de
`app/<rota>/page.tsx` e marque `ready: true` em `lib/nav.ts`.

O estado do cronômetro usa a mesma chave da versão original (`mt_timer_v1`).
Os avisos de fim de pomodoro e de temporizador funcionam (som, aviso no app e
notificação do sistema se permitida).

Lembretes agendados (`lib/notify.ts`, iniciados no `AppShell`): a cada 20 s, e
quando a aba volta a ficar visível, o app confere os horários da semana, os
agendamentos de hoje com aviso, o resumo diário de revisões e a meta do dia.
Cada aviso dispara uma vez por dia; os já enviados ficam em `mt_fired_<conta>`.
Como na versão original, só funcionam com o app aberto em alguma aba.

Modo offline: `public/sw.js` é registrado só na build de produção
(`npm run build && npm start`), para não atrapalhar o recarregamento do dev.
Na instalação ele guarda todas as telas; depois, arquivos de `/_next/static/`
vêm do cache e o resto vem da rede, com o cache como reserva. Uma redação
aberta online fica disponível offline; uma nunca aberta cai no painel. Os
dados em si vêm da API: sem servidor, o app mostra a tela de "sem conexão".
# MarcaTexto-Web

## Ciclo de estudos

O ciclo é uma fila fixa e circular de blocos (`Plan.cycle.items`), sem vínculo
com datas: o próximo bloco é sempre o primeiro pendente. As regras puras ficam em
`lib/cycle.ts` (pontuação = peso × dificuldade, distribuição por horas, ordenação
intercalada sem repetição nem afins lado a lado, revisões espalhadas, ponteiro de
tópicos) e a execução no `Store` (`completeCycleBlock`, `skipCycleBlock`,
`completeCycleReview`, `cycleSummary`, `generateCycle`). O ponteiro de cada
disciplina é o primeiro tópico com `teoria = false`; ao terminar um tópico no ciclo
são agendadas revisões no próximo bloco de revisão, em 7 e em 30 dias.
Ciclos antigos (por minutos) continuam abrindo: cada etapa vira um bloco pendente.
