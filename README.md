# Marca-Texto (Next.js)

Migração do Marca-Texto (controle de estudos para concursos) da versão em
HTML/CSS/JS puro (pasta acima, `../index.html`) para Next.js com App Router,
React e TypeScript.

## Como rodar

```bash
npm install
npm run dev
```

Abra http://localhost:3000.

Testes (regras do ciclo de estudos):

```bash
npm test
```

## Compatibilidade com os dados antigos

Os dados continuam no `localStorage`, com as mesmas chaves (`mt_root_v1` e
`mt_data_<perfil>`) e o mesmo formato. Backups JSON exportados pela versão
original podem ser importados aqui. Como o `localStorage` é separado por
endereço, os dados só aparecem se o app rodar no mesmo domínio da versão antiga
(ou importando um backup).

## Estrutura

```
app/                      uma rota por tela (/painel, /edital, /cronograma...)
  layout.tsx              fontes, metadados e a casca <AppShell>
  manifest.ts             manifesto do app instalável
  globals.css             estilos da versão original (sem mudanças além das fontes)
lib/
  types.ts                tipos dos dados salvos
  utils.ts                datas, formatação e coleções
  store.ts                camada de dados (porta direta do js/store.js)
  useStore.ts             hook que re-renderiza quando o Store salva
  toast.ts                avisos rápidos
  nav.ts                  menu e lista de telas
components/
  AppShell.tsx            carrega os dados, tema, onboarding, menu, topo, popovers
  Onboarding.tsx          primeiro perfil, primeiro plano, escolha de perfil
  Dialogs.tsx             modais globais: plano, registrar estudo, perfil, PIN, confirmar
  charts.tsx              barras, rosca, mapa de constância e tooltip
  ui.tsx                  Modal, Popover, Toaster, Avatar, etc.
  Icon.tsx                ícones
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
Cada aviso dispara uma vez por dia; os já enviados ficam em `mt_fired_<perfil>`.
Como na versão original, só funcionam com o app aberto em alguma aba.

Modo offline: `public/sw.js` é registrado só na build de produção
(`npm run build && npm start`), para não atrapalhar o recarregamento do dev.
Na instalação ele guarda todas as telas; depois, arquivos de `/_next/static/`
vêm do cache e o resto vem da rede, com o cache como reserva. Uma redação
aberta online fica disponível offline; uma nunca aberta cai no painel.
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
