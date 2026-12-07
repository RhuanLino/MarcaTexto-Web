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
| Cronômetro            | js/views/cronometro.js + js/timer.js | migrada (avisos de fim de fase; lembretes agendados pendentes) |
| Plano e ciclo         | js/views/plano.js           | migrada     |
| Edital verticalizado  | js/views/edital.js          | migrada     |
| Revisões              | js/views/revisoes.js        | migrada     |
| Cronograma            | js/views/cronograma.js      | migrada     |
| Horários da semana    | js/views/horarios.js        | pendente    |
| Histórico             | js/views/historico.js       | migrada     |
| Estatísticas          | js/views/estatisticas.js    | pendente    |
| Simulados             | js/views/simulados.js       | pendente    |
| Redações              | js/views/redacoes.js + js/ai.js | pendente |
| Competição            | js/views/competicao.js      | pendente    |
| Configurações         | js/views/config.js          | pendente    |
| Notificações e offline| js/notify.js, sw.js         | pendente    |

Telas pendentes mostram um aviso (`components/views/EmMigracao.tsx`). Para migrar
uma: crie `components/views/<Tela>.tsx` (client component que chama `useStore()`
e retorna `null` enquanto `Store.loaded` for falso), troque o conteúdo de
`app/<rota>/page.tsx` e marque `ready: true` em `lib/nav.ts`.

O estado do cronômetro usa a mesma chave da versão original (`mt_timer_v1`).
Os avisos de fim de pomodoro e de temporizador já funcionam (som, aviso no app e
notificação do sistema se permitida); os lembretes agendados de `js/notify.js`
e o service worker ainda não.
# MarcaTexto-Web
