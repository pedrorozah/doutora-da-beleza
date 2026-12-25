# Componentes responsivos do painel

O painel mantém JavaScript nativo e CSS estático, sem build ou dependências novas.
`index.html` carrega `style.css` (tema e telas específicas) e depois
`css/components.css` (contrato comum), aplicado somente em `body.panel-ui`.
O autoagendamento e o site institucional não usam essa folha.

A confirmação pública em `agendar.html` apresenta resumo da reserva e WhatsApp,
sem bloco de pagamento via PIX nem ação de copiar chave.

## Reutilização

Os helpers de `js/ui.js` recebem HTML de templates internos. Escape os dados
dinâmicos com `escape` antes de inseri-los; não passe HTML recebido da API.

| Componente | Uso e comportamento |
| --- | --- |
| `field(label, name, value, type, extra)` | Campo rotulado; preserva máscara monetária e atributos de validação. |
| `formGrid(content)` / `.fields` | Duas colunas, uma quando o espaço interno fica pequeno. `.full` ocupa a linha inteira. |
| `modal(...)` | Janela limitada à largura e altura visíveis, com rolagem interna e título acessível. |
| `confirmChoice(title, message)` | Confirmação acessível de pausa; Sim/Não, fechar ou Escape retornam a decisão sem salvar. |
| `actionGroup(content)` / `.actions` | Ações quebram linha e ampliam sua área em espaços pequenos. |
| `toolbar(content)` / `.toolbar` | Filtros e busca flexíveis; não fixar a largura de seus filhos. |
| `periodFilter(prefix, start, end, label)` | Datas acessíveis com IDs `prefix-start` e `prefix-end`; preserve os prefixos usados pelos eventos. |
| `tableRegion(content, label, cards)` / `.table-wrap` | Região acessível por teclado, com rolagem horizontal própria. `cards=true` preserva as listagens mobile existentes. |
| `.card`, `.grid-two`, `.stats` | Conteúdo pode encolher; grades se adaptam e textos longos quebram linha. |

Filtros de Atendimentos, Resumo e Financeiro compartilham `periodFilter`.
Agenda, Atendimentos e histórico compartilham `tableRegion` pelo helper `table`.
Todos os formulários que usam `modal`, `field`, `.fields` e `.actions` recebem
o contrato comum, inclusive os templates que já existiam.

## Regras para próximas alterações

No extrato de recebimentos, o valor recebido permanece em destaque e os detalhes
de taxa e líquido aparecem em uma linha abaixo, com quebra de texto quando necessário.

- Reutilize os componentes acima e os mesmos espaços (`--component-gap`).
- Mantenha `minmax(0, 1fr)` nas grades e `min-width: 0` nos filhos flex/grid.
- Evite larguras fixas de formulário, estilos inline de layout e novos `!important`.
- Use `.table-wrap` para tabelas; calendários mantêm sua rolagem específica.
- Container queries em `#content` e `#editor-content` ajustam grades ao espaço
  interno (680/480/340 px); media queries oferecem fallback mobile.
- Verifique a tela alterada em 320, 375, 768, 1024 e 1440 px. Abra seus diálogos,
  confira textos longos, valores altos, estados vazios, mensagens de erro e teclado.
  A tabela pode rolar; campos, botões e cartões devem caber em seu contêiner.
- Execute a suíte Python. Ela verifica negócios/API, não substitui inspeção visual.

Nenhuma biblioteca impede futuras regressões por si só: a reutilização e a
verificação visual fazem parte de cada alteração de interface.

## Ações e edição de horários

Cartões mobile alinham `.table-actions` à esquerda, com quebra de linha e
altura consistente. Links públicos ficam no menu e nos ícones do cabeçalho mobile, sem copiar link.
Em Clientes, WhatsApp fica nas ações junto a Visualizar (somente leitura),
Editar, Remover e Histórico, com duas colunas iguais no mobile. O histórico mostra
procedimentos concluídos e todos os atendimentos da cliente; é alimentado
pelos registros de atendimento. A API impede remover clientes com vínculos.

`js/views/schedule-editor.js` mantém um rascunho separado dos dados salvos.
Os dias são seletores de edição, começando por segunda-feira. Selecionar dias
não muda a disponibilidade; editar um dia sem atendimento e salvar o ativa.
Horários distintos aparecem vazios com aviso, e campos não alterados são
preservados. As pausas mostram a quais dias pertencem; alterações afetam esses
dias, preservando outras pausas. A lista mostra os vínculos de todos os dias,
independentemente da seleção do expediente. Adicionar pausa exige escolher um
dia no diálogo; o botão + circular preto com símbolo branco adiciona outro dia
explicitamente à pausa. Só dias ainda não vinculados são oferecidos, com
validação do expediente, sobreposição e limite. Fechar não altera vínculos.
Selecionar dias no topo nunca adiciona dias às pausas. Persistência ocorre somente
em Salvar Horários; sair com alterações exige confirmar o descarte. Limite de
20 pausas por dia, dentro do expediente e sem sobreposição. Folgas usam bloqueios.

## Ajustes de uso no celular

O cabeçalho mobile oferece ícones de site e agendamento ao lado do menu; o menu também oferece os links públicos.
Ações de atendimentos usam duas colunas de larguras iguais; uma última ação
isolada ocupa a linha inteira. Navegação inferior: Atendimentos, Clientes,
Agenda, Financeiro e Mais. A tabela de entradas por forma de pagamento usa
colunas compactas e texto com quebra, sem largura mínima para rolagem mobile.

Dias de pausas são botões acessíveis. Ao clicar, um modal pergunta se deseja
remover o dia da pausa e oferece apenas Remover dia; não há Voltar ou Atualizar
dia. O X fecha sem alterações. Remover tira somente essa pausa daquele dia,
pendente de Salvar Horários da Clínica. O + usa SVG branco geometricamente
centralizado no círculo preto, alinhado verticalmente aos chips dos dias.

No desktop, Remover pausa ocupa uma linha abaixo do campo Fim da pausa,
alinhado à direita. Em telas de até 540 px, campos e botão ficam empilhados,
com o botão ocupando a largura disponível.

O formulário de modelo de pacote envia `active` como inteiro, com padrão 1
para novos modelos e preservação do valor existente ao editar.

Nas ações de atendimentos, Editar precede Visualizar e Concluir fica por último,
ocupando a linha inteira no mobile quando isolado. Editar e Editar cadastro da
cliente usam fundo quase preto, igual ao ícone de agendamento. Visualizar mantém controles
desativados com fundo cinza e sem botão Salvar. Em Procedimentos, Editar é escuro
e Excluir vermelho; fotos exibem Capa 1/6 e Imagem 2/6 etc., sem nome do arquivo.
Financeiro oferece Atualizar em cada despesa e recebimento, com dados atuais
preenchidos; o recebimento preserva data/hora e vínculo ao abrir a edição.

Na Agenda, cada dia exibe agendados pendentes primeiro, seguidos de concluídos
e cancelados. Dentro de cada situação, mantenha horário crescente e ID como
desempate. A regra vale para Dia, Semana e Mês em ambas as versões da interface;
ordene listas derivadas, preservando o estado original e o histórico.


Atalhos públicos: removidos Abrir agendamento e Copiar link do título das páginas.
Menu lateral/gaveta oferece Site institucional e Agendamento online; no mobile,
os dois ícones acessíveis ficam ao lado do hamburger, com fundo transparente,
sem borda ou sombra, cor do texto da navegação e foco visível por teclado. Site usa `body[data-site-url]`
se configurado; em localhost usa porta 4321; em produção deriva o domínio principal
removendo o prefixo `app.`. Agendamento usa `/agendar`. Links abrem outra aba.
Clientes: WhatsApp só no grupo Visualizar, Editar, Remover e Histórico, em duas
colunas iguais no mobile; a quinta ação ocupa a linha inteira.
Novo Agendamento oferece Cadastrar cliente abaixo da seleção, com botão escuro.
O cadastro preserva os nós/campos do rascunho; fechar retorna sem alterações e
salvar recarrega os dados, seleciona a nova cliente e retoma o agendamento.
É possível abrir o agendamento sem clientes quando há procedimentos ativos.
Novo agendamento não mostra Situação: começa como agendado. Valor recebido foi
retirado do formulário; novos registros enviam zero, edições preservam o valor
existente. Recebimentos são geridos no Financeiro. Rótulos: Procedimentos e
Duração estimada. Nenhuma rota ou esquema de dados foi alterado.


Ações desktop: Despesas agrupa Atualizar/Excluir no menu hambúrguer;
Atendimentos agrupa Cancelar/Editar/Visualizar, mantendo WhatsApp e Concluir
fora; Clientes agrupa Visualizar/Editar/Remover, mantendo Histórico e WhatsApp
fora. Agenda, Atendimentos e Clientes usam o menu também no celular; Despesas
mantém os botões diretos no celular. O menu usa details/summary,
abre como pop-up animado na camada superior, sem alterar a altura da linha.
Posiciona-se junto ao botão, respeita as bordas da tela e fecha por Escape,
clique externo, seleção de ação, rolagem ou redimensionamento. Respeita movimento reduzido.
Procedimentos alinha o cabeçalho Ações à esquerda. Badges de depoimentos exibem
somente Aprovado ou Pendente, preservando a moderação existente.


No desktop, ações de Clientes e Despesas ficam no final da coluna e o menu
hambúrguer é a última opção. Clientes: Histórico, WhatsApp, menu. Atendimentos:
Concluir, WhatsApp, menu. Essas três telas usam ações compactas também no mobile. Resumo Geral
é somente consulta: sua tabela oferece apenas Visualizar (somente leitura) e
WhatsApp, alinhados à direita no desktop, sem editar/cancelar/concluir/reagendar.


Mensagens WhatsApp: `completed_appt` é o modelo editável de pós-atendimento,
com tags e Restaurar Padrão; salvo no formulário existente. Tabelas compartilhadas
usam esse modelo para status concluido, confirmação para agendado e cancelamento
para cancelado. Configurações antigas recebem o padrão sem migração. O link
prepara a mensagem no WhatsApp, e o envio permanece manual.


Agenda: o menu de opções fica também nos eventos das grades Semana/Mês e
nas listas Dia/detalhes mobile. Agenda, Atendimentos e Clientes usam
`desktopActionMenu(..., label, true)` para habilitar o pop-up em todas as larguras.
No celular, Clientes mantém Histórico/WhatsApp/menu à direita. Nos cards de
atendimentos da Agenda e Atendimentos, o menu fica no canto superior direito
ao lado da data; Concluir e WhatsApp dividem igualmente toda a largura do rodapé
no mobile. Quando só uma dessas ações existe, ela ocupa a largura inteira.
No desktop, a ordem Concluir/WhatsApp/menu à direita permanece. Resumo Geral
permanece somente consulta.


Histórico da Cliente mostra procedimentos realizados e todos os atendimentos
sem coluna Ações, botões ou links nos registros, em todas as larguras.
O helper `table(..., readonly, hideActions)` omite o cabeçalho e as células de
ações quando `hideActions=true`. Fechar/Voltar apenas encerra o diálogo.


Conclusão de atendimento: Concluir abre a lista agendada e a pergunta
“O cliente fez mais algum procedimento além do agendado?” com Sim/Não.
Sim permite marcar/desmarcar procedimentos e recalcula o total; Não preserva
a lista e o preço histórico. Confirmar conclusão é a única persistência:
`POST /api/appointments/complete` grava os procedimentos finais, recebido igual
ao total e um pagamento na forma escolhida apenas para o saldo restante, na data do atendimento.
A transação é atômica e repetir uma conclusão não duplica pagamentos.
O intervalo reservado é preservado para evitar conflitos por procedimentos extras.
Totais menores que o já recebido exigem ajuste no Financeiro; lista vazia é inválida.
`appointments.procedure_ids` armazena IDs em JSON; a API retorna array. Legados
mantêm nomes/duração/preço e recuperam IDs secundários somente por nome único.
A edição geral preserva todos os IDs e procedimentos secundários bloqueiam exclusão.

Valor Previsto em Agenda/Resumo soma apenas agendados; concluir retira o valor
da previsão e atualiza Total Recebido, receitas realizadas e saldo pendente.


Pagamento & PIX inclui box separada Taxas de cartão, salva por card_fees em settings.
Débito e crédito usam percentuais em pontos-base (100 = 1%), adicional linear
por parcela extra, custo fixo em centavos e máximo de 1–24 parcelas. PIX não tem taxa.
A confirmação de conclusão escolhe forma/parcelas, exibe saldo, custo e líquido;
a taxa incide apenas no saldo restante. payments.fee_amount guarda o custo histórico.
Financeiro/Resumo somam essas taxas aos custos, sem criar despesas duplicadas.
Editar valor/forma/parcelas de pagamento recalcula; mudar data/notas preserva a taxa.
Configurações novas não alteram pagamentos antigos; defaults zero e máximo 24.

A seção Segurança usa cartões e formulários responsivos compartilhados.
O código de recuperação é exibido após confirmação da senha e deve ser guardado
fora do painel. O login oferece formulário de recuperação com confirmação de senha.

## Estúdio Doutoras da Beleza — Modo Escuro Opcional, Agenda Visual e Fluxos Assistidos

- **Modo escuro opcional no painel:** o painel administrativo inicia no tema claro e oferece alternância persistida em `localStorage` (`panel-color-scheme`) com sincronização via `<meta name="color-scheme">` e evento `storage`, estilizada em `body.panel-ui.panel-dark` dentro de `css/components.css`.
- **Agenda mensal padrão:** a visão inicial é `Mês`, com destaque visual para feriados nacionais brasileiros, dias sem expediente (`Fechado`), hoje e dia selecionado. Clicar em um dia mantém o calendário visível e exibe os atendimentos ordenados abaixo (desktop e mobile). O filtro `periodFilter('agenda', ...)` permite filtrar por intervalo de datas com ação de limpar. Um banner compacto destaca agendamentos online pendentes.
- **Ações de atendimento e clientes:** tabelas de agendamentos e clientes incluem botão direto `Ligar` (`tel:`) ao lado do WhatsApp (preservando `hideActions=true` no histórico e `readonly` no Resumo Geral). Cancelamento exige confirmação no modal com botões explícitos `Voltar` e `Confirmar cancelamento`. Cancelados oferecem `Voltar agendamento` (`appointments/reactivate`). Em conflito de horário ao criar agendamento manual, o modal exibe os conflitos e o botão `Reagendar atendimento existente` (`appointments/reschedule-and-create`).
- **Procedimentos e Clientes:** o formulário de procedimento exibe seletor de área (`estetica`, `cilios`, `cabelo`, `unhas`) e a flag booleana `blocks_other_areas` **somente** quando `category === 'estetica'`. A lista de clientes oferece ordenação por frequência de atendimentos por telefone (`#client-sort-select`).
- **Autoagendamento público (`agendar.html`):** usa tema escuro único em Preto, Dourado e Branco (sem rosa/bege), abas por categoria + combos, horários reservados clicáveis (ocultam o botão de confirmação e exibem aviso + botão de WhatsApp preenchido), modo `Reagendar meu horário` por telefone, validação estrutural gratuita de telefone e prévia visual opcional de sinal de 50% (Pix/Débito/Crédito 1x–2x, sem boleto e sem coleta de cartão). A tela de confirmação continua sem bloco PIX ou botão de copiar chave.

