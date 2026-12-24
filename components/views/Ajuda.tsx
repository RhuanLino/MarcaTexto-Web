'use client';

/* Ajuda: documentação de como o app funciona, tela por tela.
   O conteúdo fica em dados (SECTIONS) para a busca olhar todo o texto.
   Use **negrito** dentro dos textos. */

import { useDeferredValue, useEffect, useMemo, useState, useSyncExternalStore, type MouseEvent } from 'react';
import Link from 'next/link';
import { Icon } from '../Icon';

type Block =
  | string
  | { h: string }
  | { list: string[] }
  | { steps: string[] }
  | { tip: string }
  | { table: [string, string][] };

interface Section {
  id: string;
  group: string;
  title: string;
  icon: string;
  summary: string;
  link?: { href: string; label: string };
  blocks: Block[];
}

const SECTIONS: Section[] = [
  /* ---------------- começo ---------------- */
  {
    id: 'comecar', group: 'Começo', title: 'Primeiros passos', icon: 'play',
    summary: 'O caminho do zero até o primeiro bloco de estudo.',
    blocks: [
      'O Marca-Texto organiza a preparação para concursos em torno de um **ciclo de estudos**: uma fila de blocos que alterna as disciplinas, sem dia fixo. Você sempre faz o próximo bloco da fila, e o app cuida de marcar o edital e agendar as revisões.',
      { h: 'Do zero ao primeiro bloco' },
      {
        steps: [
          '**Crie sua conta**: nome, e-mail, senha, ícone e cor. Com ela, os dados aparecem em qualquer aparelho em que você entrar.',
          '**Crie um plano**: nome do concurso, cargo, banca e data da prova (deixe a data em branco se o edital não saiu). Marque "Começar com um edital de exemplo" se quiser ver o app funcionando antes.',
          '**Monte o edital**: em Edital verticalizado, clique em "Colar edital" e cole o conteúdo programático do PDF. O app separa disciplinas e tópicos.',
          '**Dê peso e dificuldade** a cada disciplina e gere o ciclo em Plano e ciclo > Ciclo de estudos > Gerar ciclo.',
          '**Ajuste suas metas** (horas por dia e por semana) na aba Metas do plano. A meta semanal define o tamanho do ciclo.',
          '**Estude**: abra Estudar agora, faça o bloco que aparece e clique em "Concluir bloco".',
          '**Revise**: as revisões aparecem sozinhas no bloco de Revisão/Questões, no Painel e na tela Revisões.',
        ],
      },
      { h: 'Palavras que o app usa' },
      {
        table: [
          ['Conta', 'Uma pessoa, com e-mail e senha. Cada conta tem os próprios planos, sessões, revisões e redações.'],
          ['Plano', 'Um concurso: edital, disciplinas, ciclo e data da prova. Você pode ter vários e trocar quando quiser.'],
          ['Disciplina', 'Matéria do edital, com peso na prova, dificuldade e cor.'],
          ['Tópico', 'Item do conteúdo programático, com as marcas Teoria, Revisão e Questões.'],
          ['Parte', 'Pedaço de um tópico grande, definido no roteiro do tópico. Cabe em um bloco.'],
          ['Bloco', 'Um período de estudo do ciclo (60 min por padrão) de uma disciplina ou de Revisão/Questões.'],
          ['Volta', 'Uma passada completa pela fila do ciclo. Ao terminar, a fila recomeça e conta um ciclo completo.'],
          ['Sessão', 'Um registro de estudo: data, disciplina, tópico, tipo, tempo, questões e páginas.'],
          ['Revisão', 'Data marcada para voltar a um tópico e testar se você ainda lembra.'],
        ],
      },
      { tip: 'Seus dados ficam guardados na sua conta, no servidor. Se a conexão cair, as alterações esperam nesta aba e são enviadas quando ela voltar.' },
    ],
  },
  {
    id: 'navegacao', group: 'Começo', title: 'Menu, topo e celular', icon: 'menu',
    summary: 'Onde fica cada coisa na tela.',
    blocks: [
      { h: 'Menu lateral' },
      {
        list: [
          '**Estudar**: Painel, Estudar agora, Cronômetro, Plano e ciclo, Edital verticalizado e Revisões (com os flashcards). O número ao lado de Revisões mostra quantos tópicos estão pendentes.',
          '**Organizar**: Cronograma, Horários da semana e Histórico.',
          '**Acompanhar**: Estatísticas, Simulados, Redações e Competição.',
          'No rodapé ficam Configurações, esta Ajuda e o **Plano ativo**: clique nele para trocar de plano ou criar outro.',
        ],
      },
      { h: 'Barra do topo' },
      {
        list: [
          '**Chip do cronômetro**: aparece quando há um cronômetro rodando. Clique para voltar a ele. O tempo também aparece no título da aba.',
          '**Lua**: alterna entre tema claro e escuro.',
          '**Sino**: notificações do app. Mostra um aviso quando os lembretes estão desligados.',
          '**Avatar**: edita o seu perfil, abre a competição, a conta e o backup, e sai da conta.',
          '**Salvando... / Sem conexão**: aparece enquanto as alterações vão para o servidor ou quando ele não responde. Clique para tentar de novo.',
        ],
      },
      { h: 'No celular' },
      'A barra de baixo tem atalhos para Painel, Estudar agora, Cronômetro e Edital. "Mais" abre o menu completo. Para usar como aplicativo, abra o menu do navegador e escolha "Adicionar à tela inicial".',
    ],
  },

  /* ---------------- estudar ---------------- */
  {
    id: 'painel', group: 'Estudar', title: 'Painel', icon: 'painel', link: { href: '/painel', label: 'Abrir Painel' },
    summary: 'O resumo do dia, da semana e do plano.',
    blocks: [
      {
        list: [
          '**Destaque do topo**: o próximo bloco do ciclo, com os botões "Estudar agora" e "Registrar estudo". Ao lado, o tempo de hoje e da semana contra as metas e quantos dias faltam para a prova.',
          '**Faixa de números**: questões e acertos da semana, dias seguidos de estudo (com o recorde) e quanto do edital já foi estudado.',
          '**Últimos 14 dias**: minutos estudados por dia, com a linha da meta diária.',
          '**Semana por disciplina**: como o tempo da semana se dividiu.',
          '**Hoje: tópicos e cartões**: quantos tópicos e flashcards esperam por você, com link para cada um, e os cinco primeiros tópicos com o botão Revisar.',
          '**Agenda de hoje**: horários fixos, agendamentos do cronograma e o dia da prova.',
          '**Ciclo de estudos**: a volta atual e os próximos quatro blocos.',
          '**Constância**: um mapa das últimas 22 semanas. Quanto mais escuro, mais você estudou no dia.',
          '**Desafios**: os desafios em andamento, quem está na frente e a sua posição.',
        ],
      },
    ],
  },
  {
    id: 'estudar', group: 'Estudar', title: 'Estudar agora', icon: 'play', link: { href: '/estudar', label: 'Abrir Estudar agora' },
    summary: 'O bloco da vez, o tópico atual e como concluir.',
    blocks: [
      'Esta tela mostra só o que importa agora: o bloco atual da fila do ciclo. No topo aparecem a volta e o bloco em que você está e, com data de prova, quantas voltas ainda cabem até a prova no seu ritmo.',
      { h: 'Bloco de disciplina' },
      {
        list: [
          '**Tópico atual**: o primeiro tópico da disciplina, na ordem do edital, que ainda não tem a Teoria marcada. Para mudar a ordem, arraste os tópicos no edital.',
          '**Parte atual**: se o tópico tem roteiro, aparece "Agora: parte X de Y" e as próximas partes.',
          '**Iniciar timer**: abre o cronômetro em modo temporizador com a duração do bloco, já com disciplina e tópico.',
          '**Concluir bloco**: pergunta o que você terminou (veja abaixo) e avança a fila.',
          'Quando todos os tópicos da disciplina estão estudados, o bloco vira tempo de revisão e questões daquela disciplina.',
        ],
      },
      { h: 'Ao concluir um bloco' },
      {
        list: [
          '**Tópico sem roteiro**: "Terminei o tópico" marca a Teoria, passa para o próximo tópico e agenda a primeira revisão para amanhã. "Ainda não terminei" mantém o tópico para o próximo bloco da disciplina.',
          '**Tópico com roteiro**: você marca quais partes estudou. Cada conclusão agenda uma revisão dessas partes. Quando a última parte é feita, o tópico fica estudado.',
          '**Bloco de Revisão/Questões**: só confirma e avança.',
        ],
      },
      { h: 'Bloco de Revisão/Questões' },
      'Mostra a fila de revisões vencidas, as mais atrasadas primeiro e alternando as disciplinas. Em cada uma, anote quantas questões fez e quantas acertou e clique em "Feita": a data da próxima revisão sai desses acertos (veja Revisões). Sem revisões pendentes, o app sugere questões das disciplinas com menor taxa de acerto.',
      { h: 'Pular bloco' },
      'Pula o bloco atual. Ele fica marcado como pulado no histórico do ciclo e a fila avança. Faltou um dia? Não precisa pular nada: a fila não tem data e espera você.',
      { h: 'Próximos blocos e progresso' },
      'À direita aparecem os próximos seis blocos (os que já são da volta seguinte vêm marcados). Embaixo, o progresso de cada disciplina e o próximo tópico de cada uma.',
    ],
  },
  {
    id: 'ciclo', group: 'Estudar', title: 'Ciclo de estudos', icon: 'plano', link: { href: '/plano', label: 'Abrir Plano e ciclo' },
    summary: 'Como a fila é montada, quantos blocos ter e quantas voltas cabem até a prova.',
    blocks: [
      'O ciclo é uma **fila fixa e circular** de blocos. Em vez de "segunda é Português", você faz sempre o próximo bloco pendente. Se perder um dia, nada atrasa: você retoma de onde parou. A fila intercala as disciplinas e evita colocar a mesma disciplina, ou disciplinas afins, lado a lado.',
      { h: 'Gerar o ciclo' },
      'Em Plano e ciclo > Ciclo de estudos, clique em "Gerar ciclo" (ou "Regenerar"). Na janela:',
      {
        list: [
          '**Duração do bloco**: 60 minutos por padrão.',
          '**Quantidade de blocos**: veja os três modos abaixo.',
          '**Horas de estudo por semana**: o seu ritmo real. Esse valor também vira a sua meta semanal.',
          '**Revisão/Questões (% dos blocos)**: 15% por padrão. Esses blocos ficam espalhados pela fila.',
          '**Modo reta final**: garante pelo menos 30% (ou o que você escolher) de Revisão/Questões. Use nas últimas semanas antes da prova.',
          '**Peso na prova** (1 Baixo, 2 Médio, 3 Alto) e **Dificuldade** (1 Domino, 2 Médio, 3 Estou cru) de cada disciplina. **Pontos** = peso × dificuldade, de 1 a 9.',
          '**Afins**: disciplinas parecidas (por exemplo, Constitucional e Administrativo) que não devem ficar uma depois da outra.',
        ],
      },
      { h: 'Os três modos de quantidade' },
      {
        table: [
          ['Caber na minha semana (recomendado)', 'O total de blocos da volta é igual às suas horas por semana, repartido pela pontuação. Assim cada disciplina volta em poucos dias.'],
          ['Um bloco por ponto', 'Cada ponto vira um bloco: peso 3 × dificuldade 3 dá 9 blocos. Com muitas disciplinas a volta fica longa.'],
          ['Distribuir um total de horas', 'Você informa o total de horas da volta e o app reparte pela pontuação.'],
        ],
      },
      { h: 'As colunas da prévia' },
      {
        list: [
          '**Blocos**: quantos blocos a disciplina recebe por volta.',
          '**Volta a cada**: de quantos em quantos dias a disciplina reaparece no seu ritmo. Em vermelho quando passa de 7 dias, porque a matéria esfria entre um bloco e outro.',
          '**Voltas p/ teoria**: quantas voltas faltam para estudar toda a teoria pendente. Cada parte de roteiro conta como uma unidade.',
          'Embaixo: quanto tempo leva uma volta e, com data de prova, quantas voltas cabem até ela.',
        ],
      },
      { h: 'Quantos blocos e quantas voltas?' },
      'Não existe um número mágico de blocos. O que importa é **de quantos em quantos dias cada disciplina volta**: até uma semana mantém o fio da matéria. Por isso o modo recomendado faz a volta caber na sua semana.',
      'A quantidade de voltas também não é fixa: é o que cabe até a prova. O ideal é fechar a teoria até cerca de **75% das voltas** e deixar o último quarto para revisão e questões. Se uma disciplina não fecha a tempo, o app avisa em vermelho: dê mais blocos a ela, aumente as horas por semana ou corte tópicos de menor custo-benefício (veja Pré-edital).',
      { h: 'Mexer na sequência' },
      {
        list: [
          '**Arrastar**: pelos pontinhos à esquerda de cada bloco.',
          '**Remover**: pela lixeira do bloco.',
          '**Ajustar blocos**: muda quantos blocos cada disciplina tem sem refazer tudo.',
          '**Bloco de X min**: muda a duração de todos os blocos.',
          '**Zerar volta**: desmarca os blocos feitos nesta volta. Ela não conta como ciclo completo; o histórico e os tópicos estudados continuam.',
        ],
      },
      { h: 'Fim de uma volta' },
      'Quando você conclui o último bloco, aparece o resumo da volta: blocos feitos, tópicos avançados, revisões, questões e blocos pulados, por disciplina. O botão **Reavaliar dificuldades** abre a geração do próximo ciclo para você ajustar o que ficou mais fácil ou mais difícil.',
    ],
  },
  {
    id: 'plano', group: 'Estudar', title: 'Plano, disciplinas e metas', icon: 'plano', link: { href: '/plano', label: 'Abrir Plano e ciclo' },
    summary: 'Criar planos, cadastrar disciplinas e definir metas.',
    blocks: [
      { h: 'Planos' },
      'Cada plano é um concurso, com o próprio edital, disciplinas, ciclo, sessões, revisões e simulados. Crie quantos quiser em "Novo plano" e troque pelo seletor da tela ou pelo Plano ativo no rodapé do menu. "Editar plano" muda nome, cargo, banca e data da prova. Excluir um plano apaga tudo o que é dele.',
      { h: 'Aba Disciplinas' },
      {
        list: [
          'Lista as disciplinas com peso, dificuldade, número de tópicos, quanto do edital foi estudado, tempo, questões e taxa de acerto.',
          '"Nova disciplina" pede nome, peso, dificuldade, cor e, se quiser, os tópicos (um por linha).',
          'Arraste pelos pontinhos para mudar a ordem.',
          'Excluir uma disciplina apaga os tópicos, as sessões e as revisões dela.',
        ],
      },
      { h: 'Aba Metas' },
      {
        list: [
          '**Meta diária** (3 h por padrão): usada nas barras do Painel, no cronômetro e no lembrete de meta.',
          '**Meta semanal** (20 h por padrão): define o tamanho do ciclo no modo "Caber na minha semana" e aparece no Painel e nos Horários.',
          '**Dias de estudo**: usados no lembrete diário e no cálculo de horas por dia.',
        ],
      },
      { tip: 'A taxa de acerto aparece em verde a partir de 80%, em amarelo de 60% a 79% e em vermelho abaixo de 60%, em todo o app.' },
    ],
  },
  {
    id: 'preedital', group: 'Estudar', title: 'Pré-edital: o que estudar primeiro', icon: 'stats', link: { href: '/plano', label: 'Abrir Plano e ciclo' },
    summary: 'Ordem de estudo pelo custo-benefício de cada disciplina.',
    blocks: [
      'Na aba Pré-edital do plano, informe quantos itens (questões) cada disciplina vale na prova. Sem edital publicado, use a distribuição da última prova.',
      'O app calcula **tópicos por item**: quanto menos tópicos por questão, mais rende estudar aquela disciplina. A lista fica em ordem do melhor para o pior custo-benefício, com a faixa de prioridade (alta, média ou baixa) comparada com a média do plano e quanto de cada uma você já estudou.',
      'Disciplinas sem itens ou sem tópicos ficam fora da ordem e aparecem listadas embaixo.',
    ],
  },
  {
    id: 'edital', group: 'Estudar', title: 'Edital verticalizado', icon: 'edital', link: { href: '/edital', label: 'Abrir Edital' },
    summary: 'Importar o conteúdo programático e marcar o que estudou.',
    blocks: [
      { h: 'Colar o edital' },
      'Clique em "Colar edital", copie o conteúdo programático do PDF e cole como está. A prévia à direita mostra o que foi reconhecido.',
      {
        list: [
          '**Disciplinas** são reconhecidas por título EM MAIÚSCULAS, por "NOME:" no meio do texto ou por uma linha seguida de "1 ...".',
          '**Tópicos** são reconhecidos pela numeração (1, 2, 2.1, 2.1.1). A numeração define o nível e o recuo.',
          'Se alguma disciplina não for reconhecida, escreva **#** antes do nome dela.',
          'Na prévia, corrija o nome das disciplinas e desmarque as que não quer importar.',
          '"Juntar com disciplinas que já existem" põe os tópicos numa disciplina de mesmo nome em vez de criar outra.',
          '"Usar exemplo" preenche um texto de amostra para você ver o formato.',
        ],
      },
      { h: 'A tabela de cada disciplina' },
      {
        list: [
          '**Teoria, Revisão e Questões**: marque conforme estuda. O progresso do edital conta os tópicos com a Teoria marcada.',
          '**Desempenho**: taxa de acerto e questões feitas no tópico.',
          '**Tempo** e **Último estudo**: somados das sessões ligadas ao tópico.',
          '**Ações**: estudar com cronômetro, registrar estudo, roteiro do tópico (ícone de brilho), editar e excluir.',
          'O chip "X/Y partes" aparece quando o tópico tem roteiro. Clique nele para abrir.',
        ],
      },
      { h: 'Outras ações' },
      {
        list: [
          '**Buscar** e filtrar entre Todos, Pendentes e Estudados.',
          '**Abrir tudo / Recolher tudo** e **imprimir** (abre todas as disciplinas antes).',
          '**Adicionar tópicos**: cole vários de uma vez, um por linha ou no mesmo parágrafo.',
          '**Marcar toda a teoria** de uma disciplina de uma vez (clique de novo para desmarcar).',
          '**Arrastar tópicos** pelos pontinhos muda a ordem, que é a ordem em que o ciclo apresenta os tópicos. Com busca ou filtro ativos não dá para arrastar.',
          '**Editar tópico**: numeração, nível (1 a 4), nome, anotações e as três marcas.',
        ],
      },
    ],
  },
  {
    id: 'roteiro', group: 'Estudar', title: 'Roteiro do tópico (partes)', icon: 'spark',
    summary: 'Dividir tópicos grandes, como "Java", em partes que cabem num bloco.',
    blocks: [
      'Alguns tópicos do edital são enormes. O roteiro divide um tópico em **partes ordenadas**, cada uma do tamanho de um bloco. O Estudar agora passa a mostrar a parte da vez, e o tópico só conta como estudado quando todas as partes estiverem feitas.',
      { h: 'Como criar' },
      'Abra pelo ícone de brilho na linha do tópico no edital, ou por "Detalhar este tópico em partes" no Estudar agora. Há três jeitos de preencher a caixa (uma parte por linha):',
      {
        list: [
          '**Gerar com IA**: usa a chave de API cadastrada em Configurações > Inteligência artificial. Sem chave, o botão leva até lá.',
          '**Copiar pedido para um chat**: copia um pedido pronto. Cole no ChatGPT, Claude ou outro chat e traga a resposta para a caixa.',
          '**Escrever à mão**: digite as partes, uma por linha.',
        ],
      },
      'Depois de salvo, você pode marcar e desmarcar partes feitas na própria janela. Se apagar ou renomear partes já feitas, o app avisa que essas marcas serão perdidas.',
      { h: 'Como as partes andam' },
      {
        list: [
          'No Estudar agora aparece "Agora: <parte> parte X de Y" e as próximas partes.',
          'Ao concluir o bloco, marque as partes que estudou. A primeira pendente já vem marcada. Se não terminou nenhuma, deixe desmarcado.',
          'Cada conclusão agenda uma revisão que lista as partes estudadas ("Revisar: a · b").',
          'Ao registrar uma sessão de teoria num tópico com roteiro, a Teoria só é marcada quando todas as partes estiverem concluídas.',
          'Um tópico já marcado como estudado só volta para a fila se você desmarcar a Teoria no edital.',
        ],
      },
    ],
  },
  {
    id: 'revisoes', group: 'Estudar', title: 'Revisões', icon: 'revisao', link: { href: '/revisoes', label: 'Abrir Revisões' },
    summary: 'Revisão adaptativa do ciclo, revisões das sessões e revisões manuais.',
    blocks: [
      'Revisar é voltar a um assunto antes de esquecê-lo. O app agenda três tipos de revisão.',
      { h: '1. Revisões do ciclo (adaptativas)' },
      'Nascem quando você conclui um tópico ou partes dele no Estudar agora. A primeira fica para **amanhã**. As seguintes são agendadas uma de cada vez, conforme os seus acertos na revisão anterior:',
      {
        table: [
          ['85% ou mais de acerto', 'O intervalo cresce: 1 → 3 → 7 → 16 → 40 → 90 dias.'],
          ['De 60% a 84%', 'O mesmo intervalo se repete.'],
          ['Menos de 60%', 'Volta para 1 dia.'],
          ['Sem questões registradas', 'Segue a sequência normal, como se tivesse ido bem.'],
        ],
      },
      {
        list: [
          'Quando o intervalo passaria de cerca de 6 meses, a sequência termina: o assunto está consolidado.',
          '**Com data de prova**, o intervalo fica em no máximo 20% dos dias que faltam, e nenhuma revisão cai no dia da prova ou depois. Com a prova a 10 dias, por exemplo, as revisões ficam a cada 2 dias.',
          'Se já existe uma revisão pendente do mesmo tópico em data próxima, as partes novas entram nela em vez de criar outra.',
          'Ao concluir uma revisão, um aviso diz quando será a próxima. "Desfazer" apaga a próxima que ela tinha gerado.',
        ],
      },
      { h: '2. Revisões das sessões' },
      'Ao registrar uma sessão de **Teoria, Videoaula, Leitura de PDF, Resumo ou mapa ou Lei seca**, o app agenda revisões fixas, por padrão em **1, 7 e 30 dias**. Os intervalos e a opção de ligar ou desligar ficam em Configurações > Estudo e revisões. No registro da sessão também dá para desmarcar só daquela vez.',
      { h: '3. Revisões manuais' },
      'Em Revisões > "Revisão manual", escolha disciplina, tópico (opcional), data e uma observação.',
      { h: 'A tela Revisões' },
      {
        list: [
          'Números do topo: atrasadas, para hoje, próximos 7 dias e concluídas (com a porcentagem feita no prazo).',
          'No alto, **Tópicos** e **Flashcards** alternam entre as duas revisões. O que está abaixo vale para Tópicos.',
          'Abas: **Atrasadas e de hoje**, **Próximas** e **Concluídas**, agrupadas por dia.',
          '**Revisar**: abre o cronômetro com disciplina, tópico e tipo Revisão. Ao registrar, a revisão é concluída com os acertos da sessão.',
          '**Registrar**: registra a revisão sem cronômetro (30 min sugeridos).',
          '**✓ Feita**: conclui sem registrar tempo.',
          '**Criar flashcard**: abre um cartão novo com a disciplina e o tópico preenchidos.',
          '**+1d**: adia um dia. **Lixeira**: exclui.',
        ],
      },
      { tip: 'A melhor revisão é tentar lembrar antes de olhar: feche o material, escreva o que lembra ou resolva questões, e só depois confira. Registrar os acertos é o que deixa a revisão adaptativa funcionar.' },
      'Excluir uma sessão no Histórico apaga também as revisões pendentes que ela gerou.',
    ],
  },
  {
    id: 'flashcards', group: 'Estudar', title: 'Flashcards', icon: 'cards', link: { href: '/revisoes/flashcards', label: 'Abrir Flashcards' },
    summary: 'Cartões de pergunta e resposta com repetição espaçada, como no Anki.',
    blocks: [
      'Ficam na aba **Flashcards** da tela Revisões. Cada cartão volta na hora em que você estaria perto de esquecer: logo, se você errou; cada vez mais tarde, se você lembrou.',
      { h: 'Estudar' },
      {
        steps: [
          'Toque num baralho. Tente responder de cabeça antes de tocar em **Mostrar resposta**.',
          'Diga como foi: **Errei**, **Difícil**, **Bom** ou **Fácil**. Embaixo de cada botão está quando o cartão volta.',
          'Errou o botão? A seta no topo **desfaz** a última resposta.',
        ],
      },
      'No celular o estudo ocupa a tela inteira. No teclado, espaço mostra a resposta, 1 a 4 respondem e Z desfaz.',
      { h: 'Criar a partir de uma revisão' },
      'Errou uma questão ou achou uma lacuna? O botão **Criar flashcard** já vem com a disciplina e o tópico. Ele fica em cada tópico de Revisões e do Estudar agora, no cronômetro em andamento e no registro de uma revisão ou de questões erradas. Se a disciplina ainda não tem baralho, o app cria um.',
      { h: 'Cartões e revisão de tópico são separados' },
      {
        list: [
          'Passar os cartões **não** marca a revisão do tópico como feita, e concluir a revisão não mexe nos cartões.',
          'Os acertos dos cartões **não** entram na taxa de questões: neles é você quem se avalia, e o número ficaria inflado.',
        ],
      },
      { h: 'Os três números' },
      {
        table: [
          ['Novos', 'Cartões que você ainda não viu, até o limite do dia.'],
          ['Aprendendo', 'Vistos há pouco ou errados: voltam em minutos.'],
          ['Para revisar', 'Aprendidos, com a revisão vencendo hoje.'],
        ],
      },
      { h: 'Tipos de cartão' },
      {
        table: [
          ['Frente e verso', 'Pergunta e resposta. A versão invertida cria também o caminho contrário.'],
          ['Digitar a resposta', 'Você escreve, e o app mostra o que faltou ou sobrou.'],
          ['Lacunas', 'Selecione um trecho do texto e toque em Lacuna. Bom para letra de lei.'],
          ['Oclusão de imagem', 'Cubra partes de um esquema, mapa ou tabela. Cada área vira um cartão.'],
        ],
      },
      { h: 'Organizar' },
      {
        list: [
          'O menu **⋯** do baralho adiciona cartões, importa uma lista, cria sub-baralhos e abre as opções (novos por dia, revisões por dia, etapas e retenção).',
          'A aba **Cartões** busca, edita, suspende e exclui. A aba **Números** mostra respostas, retenção e revisões previstas.',
        ],
      },
      { tip: 'Um fato por cartão. "Prazo do mandado de segurança?" funciona melhor do que "Fale sobre mandado de segurança".' },
      'Os flashcards precisam de internet e ainda não entram no backup em JSON.',
    ],
  },
  {
    id: 'cronometro', group: 'Estudar', title: 'Cronômetro e pomodoro', icon: 'timer', link: { href: '/cronometro', label: 'Abrir Cronômetro' },
    summary: 'Medir o tempo de estudo e registrar a sessão.',
    blocks: [
      { h: 'Três modos' },
      {
        table: [
          ['Pomodoro', 'Ciclos de foco e descanso. Escolha um tempo pronto (25/5/15, 50/10/20 ou 90/20/30) ou defina foco, descanso, descanso longo e de quantos em quantos focos vem o longo. Pode iniciar o descanso e voltar ao foco sozinho. Com ele rodando, use **Ajustar tempos**.'],
          ['Cronômetro', 'Conta para cima, sem limite.'],
          ['Temporizador', 'Conta para baixo a partir da duração que você escolher. É o modo usado pelo "Iniciar timer" do ciclo.'],
        ],
      },
      { h: 'Durante o estudo' },
      {
        list: [
          'Escolha disciplina, tópico e tipo antes ou durante. A sugestão do ciclo já vem preenchida.',
          '**Estudo efetivo** soma só o tempo de foco, sem os descansos.',
          'A **barra de espaço** pausa e continua. O tempo segue contando se você trocar de tela; o chip no topo leva de volta.',
          '**Encerrar e registrar** abre o registro da sessão com o tempo preenchido.',
          '**Descartar cronômetro** joga o tempo fora sem registrar.',
        ],
      },
      { h: 'Sons, notificações e janela flutuante' },
      {
        list: [
          'Na primeira vez que você inicia, o app pergunta o que quer usar. Depois, mude em **Sons e avisos**. A escolha vale para o aparelho.',
          '**Sons**: um para iniciar, um para o fim do foco, um para o fim do descanso e um para o fim do temporizador. Dá para escolher o timbre e o volume.',
          '**Notificações**: do sistema, ao iniciar e ao terminar. O navegador pede a sua permissão. O app precisa estar aberto, mesmo que em segundo plano.',
          '**Janela flutuante** (picture-in-picture): o tempo fica por cima dos outros programas, com pausar, pular e encerrar. Só no Chrome e no Edge para computador.',
        ],
      },
      { h: 'Hoje' },
      'Abaixo do cronômetro ficam o tempo de hoje contra a meta diária, as sessões do dia e o botão "Registro manual".',
    ],
  },
  {
    id: 'sessao', group: 'Estudar', title: 'Registrar estudo (sessão)', icon: 'plus',
    summary: 'Os campos do registro e o que acontece ao salvar.',
    blocks: [
      'Registre pelo botão "Registrar estudo" do Painel, pelo "+" de um tópico no edital, pelo Histórico ou ao encerrar o cronômetro.',
      {
        list: [
          '**Data e hora de início** (a hora alimenta o gráfico de horários nas Estatísticas).',
          '**Disciplina e tópico** (o tópico é opcional: "Disciplina em geral").',
          '**Tipo de estudo**: Teoria, Questões, Revisão, Videoaula, Lei seca, Leitura de PDF, Resumo ou mapa, Simulado.',
          '**Tempo**, **questões certas e erradas**, **páginas** (início e fim) e **anotações**.',
        ],
      },
      { h: 'Ao salvar' },
      {
        list: [
          '"Marcar o tópico no edital": Questões marca a coluna Questões, Revisão marca Revisão e os outros tipos marcam Teoria (num tópico com roteiro, só quando todas as partes estiverem feitas).',
          '"Agendar revisões": aparece para Teoria, Videoaula, Leitura, Resumo e Lei seca.',
          'Se a sessão veio de uma revisão (botão Revisar ou Registrar), essa revisão é concluída com os acertos informados.',
        ],
      },
    ],
  },

  /* ---------------- organizar ---------------- */
  {
    id: 'cronograma', group: 'Organizar', title: 'Cronograma', icon: 'cal', link: { href: '/cronograma', label: 'Abrir Cronograma' },
    summary: 'Calendário com agendamentos, horários, revisões e estudos feitos.',
    blocks: [
      {
        list: [
          'Calendário mensal com setas para mudar de mês e "Hoje" para voltar.',
          'Cada dia mostra o tempo estudado, os agendamentos, os horários fixos, a quantidade de revisões e o dia da prova. Os filtros Estudado, Revisões e Horários fixos escondem ou mostram cada tipo.',
          'Clique num dia para ver tudo dele no painel ao lado. Agendamentos podem ser marcados como concluídos, editados ou iniciados no cronômetro.',
        ],
      },
      { h: 'Agendar' },
      'Título, tipo (Estudo, Revisão, Simulado, Redação, Prova, Outro), data, início e fim, disciplina, tópico e anotações. Dá para pedir um lembrete minutos antes e repetir toda semana até uma data.',
      { h: 'Gerar pelo ciclo' },
      'Preenche os próximos dias a partir dos seus horários da semana: os horários sem disciplina recebem as disciplinas do ciclo, em ordem, a partir do bloco atual. Os horários com disciplina fixa são mantidos. Escolha a data inicial, quantas semanas e se quer apagar o que foi gerado antes. Precisa de horários da semana e de um ciclo montados.',
    ],
  },
  {
    id: 'horarios', group: 'Organizar', title: 'Horários da semana', icon: 'horarios', link: { href: '/horarios', label: 'Abrir Horários' },
    summary: 'A grade fixa de estudo e os lembretes antes de cada bloco.',
    blocks: [
      {
        list: [
          'Clique num espaço vazio da grade para criar um horário começando ali, ou use "Novo horário".',
          'Um horário pode ter disciplina fixa ou ficar sem disciplina: nesse caso ele **segue o ciclo** quando você gera o cronograma.',
          'O topo compara as horas planejadas com a meta semanal. Os gráficos mostram a divisão por disciplina e por dia.',
          'Com as notificações ligadas, você recebe um aviso antes de cada horário.',
          '"Limpar grade" apaga todos os horários.',
        ],
      },
    ],
  },
  {
    id: 'historico', group: 'Organizar', title: 'Histórico', icon: 'historico', link: { href: '/historico', label: 'Abrir Histórico' },
    summary: 'Todas as sessões, com filtros, edição e exportação.',
    blocks: [
      {
        list: [
          'Filtre por período (últimos 30 dias por padrão), disciplina e tipo.',
          'Totais do período: tempo, média por dia estudado, questões com taxa de acerto e páginas lidas.',
          'Edite ou exclua qualquer sessão. Excluir apaga as revisões pendentes que ela gerou.',
          '**Exportar CSV** gera uma planilha que abre no Excel com acentos.',
          'Sessões do cronômetro levam a etiqueta "cronômetro".',
        ],
      },
    ],
  },

  /* ---------------- acompanhar ---------------- */
  {
    id: 'estatisticas', group: 'Acompanhar', title: 'Estatísticas', icon: 'stats', link: { href: '/estatisticas', label: 'Abrir Estatísticas' },
    summary: 'Gráficos de tempo, acertos e hábitos.',
    blocks: [
      'Escolha o período: 7 dias, 30 dias, este mês, 90 dias ou tudo.',
      {
        list: [
          '**Tempo por dia** (ou por semana, em períodos longos).',
          '**Tempo por disciplina** e **Acertos por disciplina**.',
          '**Tipo de estudo**: quanto foi teoria, questões, revisão e outros.',
          '**Evolução dos acertos por semana**.',
          '**Dia da semana** e **Horário de início**: quando você mais estuda. O horário depende da hora de início nas sessões, que o cronômetro preenche sozinho.',
          '**Resumo por disciplina** em tabela.',
        ],
      },
    ],
  },
  {
    id: 'simulados', group: 'Acompanhar', title: 'Simulados', icon: 'simulado', link: { href: '/simulados', label: 'Abrir Simulados' },
    summary: 'Registrar provas simuladas e ver onde perde pontos.',
    blocks: [
      'Registre nome, data, banca, tempo de prova, total de questões, certas e erradas e anotações. Preencha também o **desempenho por disciplina** para o app mostrar onde você está perdendo pontos.',
      'A tela mostra a evolução dos resultados e os acertos por disciplina somando todos os simulados, do pior para o melhor.',
    ],
  },
  {
    id: 'redacoes', group: 'Acompanhar', title: 'Redações', icon: 'redacao', link: { href: '/redacoes', label: 'Abrir Redações' },
    summary: 'Banco de temas, folha de prova, correção por critérios ou com IA.',
    blocks: [
      { h: 'Banco de temas' },
      'Cadastre temas de provas anteriores da sua banca, com título e comando da questão, para treinar quando quiser.',
      { h: 'Escrever' },
      'Em "Nova redação", escolha um tema do banco ou cole o comando, o modelo de correção, o limite de linhas e o tempo de prova. A folha tem linhas numeradas, contador de linhas, palavras e caracteres e cronômetro de escrita.',
      { tip: 'As linhas são estimadas pelos caracteres por linha da folha (Configurações > Estudo e revisões). Letra média à mão fica entre 60 e 80.' },
      { h: 'Modelos de correção' },
      {
        table: [
          ['Por critérios (genérico)', 'Conteúdo e argumentação (4), estrutura e coesão (3), gramática e expressão (3).'],
          ['CEBRASPE', 'Apresentação (2) e três quesitos (6 cada). A nota final desconta 2 × erros de língua (NE) ÷ linhas escritas (TL).'],
          ['ENEM', 'Cinco competências de 200 pontos.'],
        ],
      },
      'Você pode corrigir por critérios (sua correção, de um professor ou de um colega; dá para renomear critérios e notas máximas) ou **corrigir com IA**, que precisa de uma chave em Configurações > Inteligência artificial. O gráfico mostra a evolução das notas em porcentagem da nota máxima.',
    ],
  },
  {
    id: 'competicao', group: 'Acompanhar', title: 'Competição', icon: 'trofeu', link: { href: '/competicao', label: 'Abrir Competição' },
    summary: 'Desafios entre contas, seus números e conquistas.',
    blocks: [
      {
        list: [
          '**Seus números**: tempo, questões, acertos e dias seguidos de hoje, da semana, do mês ou de todo o período.',
          '**Desafios**: nome, medida (horas, questões, acertos, dias ou sessões), meta opcional, início, fim e os e-mails de quem vai competir. Ex.: quem estuda mais horas até sexta.',
          '**Ranking de cada desafio**: calculado pelo servidor com as sessões de estudo de cada participante no período.',
          '**Conquistas**: medalhas por marcas de estudo. Passe o mouse para ver o que cada uma pede.',
        ],
      },
      { h: 'Como convidar alguém' },
      'A pessoa cria a própria conta no Marca-Texto. Depois, ao criar o desafio, informe o e-mail dela. Quem criou o desafio pode excluí-lo; os convidados podem sair dele.',
    ],
  },

  /* ---------------- ajustes ---------------- */
  {
    id: 'config', group: 'Ajustes', title: 'Configurações', icon: 'config', link: { href: '/config', label: 'Abrir Configurações' },
    summary: 'Conta, revisões, pomodoro, notificações, IA e backup.',
    blocks: [
      { h: 'Conta' },
      'Edite nome, ícone e cor, troque a senha, saia da conta ou exclua a conta com todos os dados dela.',
      { h: 'Estudo e revisões' },
      'Liga ou desliga as revisões automáticas das sessões e define os intervalos (ex.: "1, 7, 30"). Também guarda os padrões do pomodoro e os caracteres por linha da folha de redação. As revisões adaptativas do ciclo não usam esses intervalos.',
      { h: 'Notificações' },
      {
        list: [
          'Aviso antes dos horários fixos e dos agendamentos (em minutos), resumo das revisões do dia e lembrete da meta diária, em horários que você escolhe.',
          '"Testar aviso" mostra um exemplo; "Permitir notificações do sistema" pede a permissão do navegador.',
          'Os avisos funcionam com o app aberto, numa aba ou instalado. No celular, instale pela opção "Adicionar à tela inicial" e deixe o app aberto.',
        ],
      },
      { h: 'Inteligência artificial' },
      'Escolha o provedor (Claude, OpenAI ou Google Gemini), o modelo e cole a sua chave de API. "Testar" confere a conexão. A IA é usada para gerar roteiros de tópicos e corrigir redações. A chave fica salva na sua conta; o texto vai direto deste navegador para o provedor, que cobra o uso na sua conta do provedor.',
      { h: 'Backup e dados' },
      {
        list: [
          '**Exportar backup completo**: um arquivo JSON com todos os dados da conta.',
          '**Restaurar backup**: substitui os dados da conta pelos do arquivo. Aceita também os backups da versão antiga, que guardava tudo no navegador; se o arquivo tiver vários perfis, você escolhe qual importar.',
          '**Zerar os dados da minha conta**: apaga planos, sessões, revisões, simulados e redações, mas mantém a conta.',
        ],
      },
    ],
  },

  /* ---------------- método e dúvidas ---------------- */
  {
    id: 'metodo', group: 'Método e dúvidas', title: 'Por que o app funciona assim', icon: 'spark',
    summary: 'O que a pesquisa sobre aprendizagem diz e como o app aplica.',
    blocks: [
      {
        table: [
          ['Espaçar o estudo', 'Voltar a um assunto em intervalos crescentes fixa mais do que estudar tudo de uma vez. Daí o ciclo e as revisões em 1, 3, 7, 16... dias.'],
          ['Testar-se', 'Tentar lembrar ou resolver questões rende mais do que reler. Por isso a revisão pede questões e acertos.'],
          ['Reaprender até acertar', 'Errou muito? A revisão volta para o dia seguinte até o assunto ficar firme.'],
          ['Intercalar', 'Alternar disciplinas ajuda a diferenciar assuntos parecidos. O ciclo e a fila de revisão nunca repetem a mesma disciplina em sequência.'],
          ['Revisar perto da prova', 'Quanto mais perto da prova, mais curtos os intervalos. O app limita cada intervalo a 20% do tempo que falta.'],
          ['Custo-benefício', 'Estudar primeiro o que mais cai com menos conteúdo. É a ordem do Pré-edital.'],
        ],
      },
    ],
  },
  {
    id: 'faq', group: 'Método e dúvidas', title: 'Perguntas frequentes', icon: 'more',
    summary: 'Respostas rápidas para as dúvidas mais comuns.',
    blocks: [
      { h: 'Faltei alguns dias. Atrasei o ciclo?' },
      'Não. A fila não tem datas: abra Estudar agora e faça o próximo bloco. Só as revisões vencidas se acumulam, e a fila começa pelas mais atrasadas.',
      { h: 'Terminei o bloco, mas o tópico não ficou marcado no edital.' },
      'No Estudar agora, escolha "Terminei o tópico" ao concluir. Se o tópico tiver roteiro, ele só fica estudado quando todas as partes forem marcadas.',
      { h: 'Registrei estudo e nenhuma revisão apareceu.' },
      'As revisões automáticas das sessões só valem para Teoria, Videoaula, Leitura, Resumo e Lei seca, e precisam estar ligadas em Configurações > Estudo e revisões. A primeira fica para o dia seguinte, então aparece em Próximas.',
      { h: 'Qual a diferença entre revisão do ciclo e revisão da sessão?' },
      'A do ciclo nasce ao concluir tópicos ou partes no Estudar agora e se ajusta aos seus acertos. A da sessão nasce ao registrar estudo e segue intervalos fixos (1, 7, 30 dias por padrão).',
      { h: 'Meu ciclo ficou longo demais.' },
      'Gere de novo no modo "Caber na minha semana" e informe suas horas reais por semana. A coluna "Volta a cada" mostra se alguma disciplina está demorando mais de 7 dias para voltar.',
      { h: 'Como mudo a ordem dos tópicos?' },
      'Arraste pelos pontinhos no Edital verticalizado, sem busca nem filtro ativos. O ciclo segue essa ordem.',
      { h: 'Meus dados ficam salvos onde?' },
      'Na sua conta, no servidor. Entre com o mesmo e-mail em outro aparelho e os dados estão lá. Quem usava a versão antiga (dados no navegador) pode importar o backup em Configurações > Backup e dados.',
      { h: 'Posso usar no celular?' },
      'Sim. Abra no navegador do celular, entre com a sua conta e escolha "Adicionar à tela inicial". Os dados são os mesmos do computador.',
      { h: 'Duas pessoas podem usar o mesmo aparelho?' },
      'Sim, cada uma com a própria conta: uma sai (pelo avatar) e a outra entra. Os dados não se misturam, e as duas podem competir num desafio.',
    ],
  },
];

/* ---------- busca e texto ---------- */
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

function blockText(b: Block): string {
  if (typeof b === 'string') return b;
  if ('h' in b) return b.h;
  if ('tip' in b) return b.tip;
  if ('list' in b) return b.list.join(' ');
  if ('steps' in b) return b.steps.join(' ');
  return b.table.flat().join(' ');
}
const INDEX = SECTIONS.map((s) => norm([s.title, s.summary, ...s.blocks.map(blockText)].join(' ').replace(/\*\*/g, '')));

/* **negrito** */
function Rich({ text }: { text: string }) {
  return <>{text.split(/\*\*(.+?)\*\*/g).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))}</>;
}

/* id dos subtítulos: "<seção>-<título sem acento>" */
const slug = (s: string) => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const headId = (sec: string, h: string) => `${sec}-${slug(h)}`;

function RenderBlock({ b, sec }: { b: Block; sec: string }) {
  if (typeof b === 'string') return <p><Rich text={b} /></p>;
  if ('h' in b) return <h3 id={headId(sec, b.h)}>{b.h}</h3>;
  if ('tip' in b) return <p className="help-tip"><Rich text={b.tip} /></p>;
  if ('list' in b) return <ul>{b.list.map((x, i) => <li key={i}><Rich text={x} /></li>)}</ul>;
  if ('steps' in b) return <ol>{b.steps.map((x, i) => <li key={i}><Rich text={x} /></li>)}</ol>;
  return (
    <div className="table-wrap">
      <table className="table help-table"><tbody>
        {b.table.map(([k, v], i) => <tr key={i}><th scope="row">{k}</th><td><Rich text={v} /></td></tr>)}
      </tbody></table>
    </div>
  );
}

/* a seção aberta vem do endereço (/ajuda#revisoes), então voltar e links funcionam */
const onHash = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};
const readHash = () => decodeURIComponent(window.location.hash.slice(1));
const GROUPS = [...new Set(SECTIONS.map((s) => s.group))];

/* subtítulo em leitura: o último que já passou do topo da tela */
function useActiveHeading(ids: string[]) {
  const [active, setActive] = useState('');
  useEffect(() => {
    const pick = () => {
      if (!ids.length) return setActive('');
      const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      if (atEnd) return setActive(ids[ids.length - 1]);
      let cur = ids[0];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 130) cur = id;
      }
      setActive(cur);
    };
    const raf = requestAnimationFrame(pick);
    window.addEventListener('scroll', pick, { passive: true });
    window.addEventListener('resize', pick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', pick);
      window.removeEventListener('resize', pick);
    };
  }, [ids]);
  return [active, setActive] as const;
}

export function Ajuda() {
  const hash = useSyncExternalStore(onHash, readHash, () => '');
  const idx = Math.max(0, SECTIONS.findIndex((s) => s.id === hash));
  const sec = SECTIONS[idx];
  const prev = SECTIONS[idx - 1];
  const next = SECTIONS[idx + 1];

  const [q, setQ] = useState('');
  const dq = norm(useDeferredValue(q).trim());
  const terms = dq.split(/\s+/).filter(Boolean);
  const shown = SECTIONS.filter((_, i) => terms.every((t) => INDEX[i].includes(t)));

  const heads = useMemo(
    () => sec.blocks.flatMap((b) => (typeof b === 'object' && 'h' in b ? [{ id: headId(sec.id, b.h), label: b.h }] : [])),
    [sec],
  );
  const headIds = useMemo(() => heads.map((h) => h.id), [heads]);
  const [active, setActive] = useActiveHeading(headIds);

  // trocou de seção: volta ao topo
  useEffect(() => { window.scrollTo(0, 0); }, [sec.id]);

  // em tela estreita a lista de resultados fica acima do texto: some ao escolher
  const closeSearch = () => { if (window.matchMedia('(max-width: 1100px)').matches) setQ(''); };
  const open = (id: string) => { window.location.hash = id; closeSearch(); };
  const goHead = (e: MouseEvent, id: string) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setActive(id);
  };

  return (
    <div className="help-layout">
      <aside className={'help-nav no-print' + (dq ? ' searching' : '')} aria-label="Tópicos da ajuda">
        <input
          className="input" type="search" placeholder="Buscar na ajuda" aria-label="Buscar na ajuda"
          value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && shown[0]) open(shown[0].id); }}
        />
        <select className="input help-select" aria-label="Escolher tópico" value={sec.id} onChange={(e) => open(e.target.value)}>
          {GROUPS.map((g) => (
            <optgroup key={g} label={g}>
              {SECTIONS.filter((s) => s.group === g).map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
            </optgroup>
          ))}
        </select>
        <nav>
          {!shown.length && <p className="muted help-none">Nada encontrado. Tente &quot;revisão&quot;, &quot;edital&quot; ou &quot;backup&quot;.</p>}
          {GROUPS.filter((g) => shown.some((s) => s.group === g)).map((g) => (
            <div key={g}>
              <div className="help-group">{g}</div>
              {shown.filter((s) => s.group === g).map((s) => (
                <a key={s.id} href={'#' + s.id} onClick={closeSearch} className={s.id === sec.id ? 'on' : undefined} aria-current={s.id === sec.id ? 'page' : undefined}>
                  <Icon name={s.icon} />{s.title}
                </a>
              ))}
            </div>
          ))}
        </nav>
      </aside>

      <article className="help-doc" key={sec.id}>
        <div className="help-crumb">Ajuda <span aria-hidden="true">›</span> {sec.group}</div>
        <div className="help-title">
          <h2>{sec.title}</h2>
          {sec.link && <Link className="btn sm" href={sec.link.href}>{sec.link.label}</Link>}
        </div>
        <p className="help-lead">{sec.summary}</p>
        {sec.blocks.map((b, i) => <RenderBlock key={i} b={b} sec={sec.id} />)}

        <nav className="help-pager no-print" aria-label="Outros tópicos">
          {prev ? (
            <a href={'#' + prev.id}><small>Anterior</small><span>‹ {prev.title}</span></a>
          ) : <span />}
          {next && <a href={'#' + next.id} className="next"><small>Próximo</small><span>{next.title} ›</span></a>}
        </nav>
      </article>

      {heads.length > 0 && (
        <aside className="help-onpage no-print" aria-label="Nesta página">
          <div className="help-onpage-title">Nesta página</div>
          <ul>
            {heads.map((h) => (
              <li key={h.id}>
                <a href={'#' + h.id} className={h.id === active ? 'on' : undefined} onClick={(e) => goHead(e, h.id)}>{h.label}</a>
              </li>
            ))}
          </ul>
        </aside>
      )}
    </div>
  );
}
