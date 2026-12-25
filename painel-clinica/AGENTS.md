# Diretrizes Técnicas — Painel da Clínica

Autoagendamento: a confirmação em `agendar.html` não exibe bloco de pagamento
via PIX nem botão de copiar chave; preserve o resumo e a ação de WhatsApp.

A página pública de avaliação é exclusiva do site institucional. Preserve o bloqueio HTTP 404 de `/avaliar` e do arquivo legado `/avaliar.html` no roteador estático, sem bloquear `/api/public/testimonials`.

Ao desenvolver ou modificar arquivos dentro de `painel-clinica/`, siga rigorosamente as diretrizes abaixo:

1. **Zero Dependências Externas (Zero-Dependencies):**
   - O backend deve utilizar apenas a biblioteca padrão do Python 3 (`http.server`, `sqlite3`, `hashlib`, etc.). Não adicione pacotes externos via `pip` ou frameworks pesados.
   - O frontend utiliza Vanilla JavaScript com ES Modules nativos (`<script type="module" src="/js/main.js">`) organizados em `js/views/`, `js/state.js`, `js/ui.js` e `js/utils.js`. Não adicione Node.js, `npm`, Vite ou transpiladores.
   - Mantenha `app.js` como módulo de encaminhamento (`import './js/main.js';`) para preservar compatibilidade de URLs legadas.

2. **Transações e Conexões SQLite:**
   - Em `db/connection.py`, funções de migração e criação de tabelas (`init_db`) devem executar `db.commit()` imediatamente após a inicialização.
   - O manipulador de requisições utiliza `db.execute('BEGIN IMMEDIATE')` para garantir atomicidade. Se a conexão estiver com transação implícita aberta por DML anterior, o SQLite falhará.

3. **Compatibilidade com a Suíte de Testes:**
   - O arquivo `server.py` é importado dinamicamente por `test_server.py` via `importlib`. Ele deve reexportar: `ThreadingHTTPServer`, `Handler`, `connect`, `MAX_PHOTOS`, `MAX_PHOTO_BYTES`, `PORT`, `ROOT` e `Invalid`.
   - Sempre resolva caminhos de banco através de `core.config.get_data_dir()` / `get_db_path()`, que respeitam `CLINIC_DATA_DIR` em tempo de execução para bancos temporários de testes.
   - Após qualquer alteração estrutural no backend, valide executando `python3 -m unittest -v test_server.py`.

4. **Manutenção da Documentação de Contexto (Context Engineering):**
   - Ao alterar tabelas, colunas ou migrações em `db/connection.py`, atualize obrigatoriamente `docs/SCHEMA.md`.
   - Ao adicionar ou alterar endpoints em `routes/api_router.py`, atualize obrigatoriamente `docs/API.md`.
   - Ao adicionar novos módulos ou funcionalidades, atualize o `README.md` correspondente.

5. **Limites dos atendimentos:**
   - O intervalo reservado inclui início e término. Mantenha essa regra consistente em `available` e `get_available_slots`: 09:00–10:00 reserva também 10:00; o próximo início na grade pública de 15 minutos é 10:15. Atendimentos cancelados não reservam horários.


6. **Fotos públicas:** `/api/public/procedure-photos/<id>` entrega apenas fotos de procedimentos ativos e não excluídos, sem sessão. Preserve a autenticação da rota administrativa `/api/procedure-photos/<id>`. O catálogo público deve retornar URLs da rota pública.

7. **Fotos de depoimentos:** testimonial_service.py valida até 6 fotos (5 MB cada) com etapa before/after e consentimento explícito. Rotas públicas entregam apenas imagens de depoimentos aprovados com consentimento registrado; privadas exigem sessão. Moderação é conjunta; exclusão remove fotos. Preserve compatibilidade de avaliações sem fotos e a migração photo_consent_at.
8. **Gestão:** horários personalizados suportam `breaks` (lista de até 20 intervalos), com fallback para pausa legada; preserve validação e slots consistentes. Perfil estruturado deve manter `address` público compatível. PIX é validado no servidor por tipo. Atendimento existente mantém cliente fixa; Visualizar é somente leitura; reagendamento só persiste ao salvar. Campos monetários exibem R$ e enviam centavos inteiros. Métricas distinguem receita de serviços concluídos de pagamentos registrados, sem duplicar recebimentos da ficha.

9. **Componentes responsivos:** leia `docs/UI.md` antes de editar interfaces. Reutilize `js/ui.js` e `css/components.css`, carregado depois do tema e restrito a `.panel-ui`. Preserve IDs dos filtros, classes das listagens mobile e eventos. Não acrescente correções inline de layout ou `!important`; valide a tela e diálogos em 320/375/768/1024/1440 px, incluindo textos longos e estados vazios/erro. A suíte Python não valida responsividade.

10. **Clientes e horários:** preserve Visualizar somente leitura e Histórico
alimentado pelos atendimentos. `clients/delete` só remove cadastros sem vínculos
com atendimentos, pagamentos ou pacotes. No editor de horários, dias selecionam
edição do expediente, não funcionamento nem vínculos de pausas; segunda é o padrão.
Adicionar pausa exige escolha explícita de um dia; o + circular preto com símbolo
branco vincula outro dia à pausa, validando expediente, sobreposição e limite.
Liste os vínculos de todos os dias independentemente da seleção do expediente.
Fechar o diálogo não adiciona dias. Salvar Horários é a única
persistência; navegação confirma descarte. Preserve rascunhos por dia, pausas
não afetadas e disponibilidade existente; editar e salvar dia indisponível o ativa.


Responsividade e edição de pausas: links públicos ficam no menu e nos ícones do cabeçalho mobile; ações dos atendimentos têm colunas iguais. WhatsApp de clientes fica no grupo de ações em todas as telas.
Navegação mobile: Atendimentos, Clientes, Agenda, Financeiro, Mais. O resumo de
formas de pagamento deve caber sem rolagem horizontal. Clicar em um dia da
pausa abre apenas a confirmação de Remover dia, sem Voltar ou Atualizar dia;
o X fecha sem alterações. Remover fica pendente de Salvar Horários. O + usa
SVG centralizado no círculo e alinhamento vertical com os dias. Modelos de pacotes enviam `active`
inteiro, padrão 1 ao criar e valor preservado ao editar.

No editor de horários, preserve Remover pausa abaixo de Fim da pausa e
alinhado à direita no desktop; até 540 px, empilhe os campos e amplie o botão.

O extrato exibe taxa e líquido abaixo do valor recebido, com quebra responsiva
definida em `css/components.css` para `.col-payment-amount > small`.
Financeiro: edição de pagamentos usa ID na rota existente e ajusta os totais
por diferença, incluindo troca/remoção do vínculo, com transação atômica.
Preserve valores recebidos de outras origens e valide cliente/vínculo/limites.
Atualizar despesas e recebimentos não cria duplicatas. Visualizar atendimento
usa campos desativados cinza; Concluir é a última ação no mobile e Editar usa btn-dark.
Fotos de procedimentos exibem posição/limite de 6, sem nome de arquivo na legenda.

Agenda: em cada dia, ordene primeiro agendados pendentes, depois concluídos
e cancelados, mantendo horário crescente dentro de cada situação. A regra
vale para Dia, Semana e Mês, no desktop e mobile, sem reordenar o estado original.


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

Segurança: preserve a geração autenticada de código de recuperação de uso único,
a confirmação da senha atual, o limite de tentativas por IP e a invalidação
de sessões e do código ao alterar ou recuperar a senha. Nunca publique o código
em endpoints de informações públicas.

Estúdio Doutoras da Beleza (3 profissionais / 4 categorias): `procedures.category` aceita `estetica`, `cilios`, `cabelo` e `unhas`. Estética Facial atende `estetica` e `cilios`; Cabeleireira atende `cabelo`; Unhas atende `unhas`. Agendamentos de áreas distintas podem coexistir no mesmo horário, exceto quando houver procedimento de `estetica` com `blocks_other_areas = 1` (exibido apenas para `estetica` na UI e forçado a `0` nas demais categorias no backend). Preserve os endpoints `/api/public/appointments/lookup`, `/api/public/appointments/reschedule`, `/api/appointments/reactivate` e `/api/appointments/reschedule-and-create`, o modo escuro opcional do painel (`body.panel-ui.panel-dark`), o calendário mensal padrão com feriados/dias fechados e o tema escuro único (Preto/Dourado/Branco) de `agendar.html` com horários reservados clicáveis levando ao WhatsApp.

