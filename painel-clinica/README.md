# Painel da Doutora da Beleza

Painel interno para uma profissional, com agenda, clientes, procedimentos, disponibilidade e resumo financeiro.

A confirmação do agendamento online mostra o resumo da reserva e a ação de
aviso pelo WhatsApp, sem bloco de pagamento via PIX ou botão de copiar chave.

No extrato financeiro de recebimentos, taxa e líquido aparecem abaixo do valor
recebido, com quebra de texto em espaços menores.

## Executar localmente

Requer Python 3. Execute `python server.py` nesta pasta e abra `http://127.0.0.1:8080`.

O primeiro acesso permite criar a conta da dona. Os dados são armazenados em SQLite na pasta `data`, que deve ser incluída nos backups e nunca publicada no Git.

Esta aplicação é preparada para uso local. A publicação requer HTTPS e configuração de hospedagem antes do uso pela internet.

## Primeiros passos

1. Crie seu acesso na primeira tela, com nome e senha de pelo menos 10 caracteres.
2. Abra **Disponibilidade** e ajuste os dias, expediente e pausa. A configuração inicial é segunda a sexta, 09h–18h, com pausa de 12h–13h; é uma sugestão editável, não uma regra confirmada da clínica.
3. Cadastre as clientes (nome e telefone) e os procedimentos (nome, duração e preço). Ao criar ou editar um procedimento, é possível adicionar até 6 fotos JPG, PNG ou WebP de até 5 MB cada, visualizar as prévias e remover fotos antes de salvar. A primeira foto é a capa; remover a capa torna a próxima foto a nova capa.
4. Na **Agenda**, use **Criar agendamento**. O sistema reserva a duração do procedimento, incluindo o horário final, e impede conflitos com atendimentos, pausas e bloqueios. Por exemplo, um atendimento de 09:00 a 10:00 mantém 10:00 reservado; o próximo início na grade pública é 10:15. Os horários reservados aparecem em cinza, riscados e desativados no autoagendamento.
5. Abra um atendimento para editar, concluir, cancelar ou registrar o valor recebido. Pagamentos parciais são aceitos até o valor do atendimento. Para cancelar, o recebido deve estar zerado.
6. Consulte **Resumo** para comparar valores previstos, serviços concluídos, recebidos e saldo a receber.

As alterações no preço, nome e duração dos procedimentos não mudam os atendimentos existentes. Uma mudança no expediente vale para novos atendimentos ou reagendamentos e preserva os históricos. Procedimentos podem ser desativados sem apagar históricos.

As fotos são opcionais e ficam vinculadas ao procedimento na tabela `procedure_photos`, no mesmo banco SQLite, incluídas no backup da pasta `data`. O sistema mantém os arquivos originais e a ordem escolhida. A API de dados retorna `photos` com identificador, nome e URL para reutilização na futura apresentação visual. O catálogo institucional usa URLs públicas somente para procedimentos ativos e não excluídos; as URLs administrativas exigem sessão.

## Estrutura Arquitetural

O projeto segue um padrão em camadas leves com **zero dependências externas**:

### Backend (Python 3)
- `server.py`: Ponto de entrada do servidor HTTP com `ThreadingHTTPServer`.
- `core/`: Configurações de ambiente (`config.py`), exceções de negócio (`exceptions.py`) e validadores (`validators.py`).
- `db/`: Conexão com SQLite, migração automática de esquemas (`connection.py`) e repositórios de dados (`repositories.py`).
- `services/`: Regras de negócio puras (autenticação em `auth_service.py`, agendamento e horários livres em `scheduling_service.py`, fotos e serviços em `procedure_service.py`).
- `routes/`: Despacho e tratamento de requisições da API (`api_router.py`) e entrega segura de arquivos estáticos (`static_router.py`).
- `test_server.py`: Verificações de integração com banco isolado temporário (`python -m unittest -v test_server.py`).

### Frontend (JavaScript Nativo via ES Modules)
- `index.html`: Shell da aplicação e inicialização do módulo (`<script type="module" src="/js/main.js">`).
- `js/main.js`: Coordenação de inicialização, renderização de layout e delegação de eventos globais.
- `js/state.js`: Estado global reativo e dicionários de labels/status.
- `js/api.js`: Comunicação com a API e interceptação de autenticação.
- `js/utils.js`: Formatadores de moeda, telefone brasileiro, datas e notificações.
- `js/ui.js`: Componentes compartilhados de campos, grades de formulário, diálogos, filtros de período, barras de ferramentas, grupos de ações e regiões de tabela.
- `js/views/`: Módulos de telas dedicados (`agenda.js`, `appointments.js`, `clients.js`, `procedures.js`, `packages.js`, `finance.js`, `crm.js`, `testimonials.js`, `availability.js`, `summary.js`).
- `agendar.html`: Página pública mobile-first de autoagendamento para as clientes.
- `avaliar.html`: Arquivo legado preservado, sem acesso HTTP. `/avaliar` e `/avaliar.html` retornam 404 no painel; a coleta ocorre exclusivamente no site institucional (porta 4321 no desenvolvimento), usando a API pública do painel.
- `style.css`: Tema e regras específicas das telas.
- `css/components.css`: Contrato responsivo dos componentes, exclusivo do painel.
- `docs/UI.md`: Guia de reutilização e validação visual para alterações futuras.
- `data/clinica.sqlite3`: Base local (armazenada fora do código).

## Verificação

Execute `python -m unittest -v test_server.py` nesta pasta. Os cenários cobrem acesso, sessão, conflito de horários, atendimentos consecutivos, pausa, expediente, cancelamento, bloqueios, pagamentos parciais e preservação dos dados históricos.

Na interface, confira também as três visualizações da agenda, cadastro e edição, mensagens de validação, navegação por teclado e uso em tela pequena. Em celulares, o calendário semanal/mensal permite rolagem lateral; a visão diária apresenta a lista de atendimentos.

Os testes de integração também cobrem persistência e recuperação dos arquivos de fotos, controle de acesso, preservação das fotos na edição, remoção, limites de envio e reversão de alterações inválidas. A verificação visual no navegador deve ser feita separadamente.

## Configuração e publicação

O servidor inicia apenas no computador local (`127.0.0.1:8080`). `HOST` e `PORT` alteram a interface e porta. `CLINIC_DATA_DIR` permite manter a base fora do código. `COOKIE_SECURE=1` ativa cookies exclusivos para HTTPS.

Antes da publicação, configure um servidor de aplicação/proxy com HTTPS, persistência e backup da base, cookies seguros e acesso à pasta de dados restrito. Não publique usando apenas o servidor HTTP de desenvolvimento da biblioteca padrão. O uso simultâneo em aparelhos diferentes requer executar uma instância central do sistema.

O resumo usa a **data do atendimento** como referência: recebido significa o acumulado registrado nos atendimentos daquele período. Um extrato por data de pagamento e recuperação de senha ainda requerem implementação específica.

## Funcionalidades do Sistema

- **Autoagendamento Público & WhatsApp (Módulo 2):**
  - Rota `/agendar`: página pública mobile-first sem login, onde as clientes selecionam um ou múltiplos procedimentos, conferem fotos e duração total, escolhem data e horários livres calculados pelo sistema e informam seus dados.
  - Coleta opcional de **Data de Nascimento** da cliente no agendamento online, vinculando-a diretamente ao cadastro e alimentando a régua de relacionamento no CRM de aniversariantes.
  - Rodapé público com perfil institucional, redes sociais, telefone/WhatsApp formatado, endereço físico e **mapa interativo integrado do Google Maps** com botão de rota ("Como Chegar").
  - Tela de confirmação com resumo do atendimento, instruções e chave PIX com botão "Copiar Chave", além de botão direto para envio de confirmação pré-formatada via WhatsApp.
- **Financeiro & Despesas (Módulo 3):**
  - Registro de transações com meios de pagamento (Pix, Cartão de Crédito com parcelas, Débito, Dinheiro).
  - Lançamento de despesas e custos operacionais da clínica (insumos, aluguel, etc.).
  - Visão de fluxo de caixa real, faturamento por método e Lucro Líquido Real.
- **Pacotes de Tratamento & Sessões (Módulo 4):**
  - Cadastro de modelos de pacotes (ex: 5x Drenagem Linfática, 3x Limpeza de Pele).
  - Venda de pacotes vinculados a clientes com controle de sessões utilizadas e restantes.
  - Abatimento de sessão no agendamento.
- **CRM & Retornos Periódicos (Módulo 5):**
  - Alerta de retorno para clientes com procedimentos de manutenção periódica (ex: limpeza de pele a cada 30 dias) sem agendamento futuro marcado, com botão para convite no WhatsApp.
  - Lista de aniversariantes do mês com botão para parabenizar e oferecer agendamento especial via WhatsApp.
  - Perfil e vocabulário adaptados à rotina de técnica em estética.
- **Configurações da Clínica & Destaques nos Procedimentos (Módulo 6):**
  - Central de Configurações acessada diretamente pelo menu com dropdown expansível:
    - **Horários por Dia da Semana:** Personalização de início, fim e pausas independentes para cada dia. O horário de término define o último horário de início de atendimento permitido.
    - **Perfil Público & Redes:** Nome da clínica, slogan/especialidade, WhatsApp comercial (validado com DDD), Instagram (sanitizado apenas para username) e endereço com link do Google Maps no rodapé público.
    - **Banner de Comunicados:** Alertas ou promoções exibidos no topo do autoagendamento com pré-visualização em tempo real.
    - **Dados de Pagamento & PIX:** Configuração de chave PIX, titular, banco e instruções; exibição de bloco de pagamento com botão "Copiar Chave" na tela de confirmação de agendamento.
    - **Modelos de Mensagens do WhatsApp:** Customização de 5 templates integrados (`confirm_appt`, `cancel_appt`, `crm_return`, `crm_birthday`, `public_confirmation`) com variáveis dinâmicas (`{cliente}`, `{procedimento}`, `{data}`, `{horario}`, `{valor}`, `{clinica}`, `{chave_pix}`, `{dias_retorno}`), botão de restauração do padrão e inserção rápida por chips.
  - Procedimentos com selo de Destaque (`⭐ Destaque`) e Preço Promocional (`promo_price`) com cálculo automático de descontos e priorização na listagem de agendamento.

### Fotos no site institucional
A listagem pública fornece `/api/public/procedure-photos/<id>`, acessível sem sessão apenas para procedimentos ativos e não excluídos. A rota administrativa de fotos continua protegida. Reinicie o servidor após atualizar as rotas.

## Depoimentos com fotos de antes e depois

A página `/avaliar` oferece dois seletores opcionais (antes/depois), até 6 fotos no total de 5 MB cada, remoção e prévia do mesmo card do site. Imagens são redimensionadas a até 1600 px e convertidas para JPG no navegador, removendo metadados do arquivo original. A autorização de publicação é desmarcada por padrão e exigida somente com fotos. O envio só mostra sucesso após resposta positiva da API.

O carrossel mobile e a grade desktop mantêm cards compactos: texto em até 3 linhas e até 3 miniaturas 1:1, intercalando antes/depois quando disponíveis; a terceira indica +N quando há mais imagens. O card abre depoimento completo e todas as fotos por etapa, sem recorte. Texto e imagens aguardam aprovação conjunta no painel, que permite inspecionar todas as fotos. Fotos pendentes ou ocultadas não são acessíveis pela rota pública. Depoimentos antigos e sem fotos continuam compatíveis.
# Melhorias de gestão do painel

O menu exibe Resumo Geral e Financeiro primeiro em Gestão & Negócio; Configurações da Clínica possui seção própria com acesso direto a todas as opções. O menu oferece links públicos; no mobile, ícones de site e autoagendamento ficam ao lado do hamburger. Formulários e legendas se reorganizam no mobile; a ação de editar a cliente fica fora do rótulo do campo, com distância de 12 px e largura disponível no mobile.

Campos monetários usam máscara `R$` no navegador e enviam centavos inteiros à API. A categoria das despesas ocupa seu próprio campo. Visualizar atendimento é somente leitura; Editar mantém a cliente fixa e permite abrir seu cadastro. Concluir é uma ação específica. Reagendar prepara `[Reagendamento]` nas observações e situação agendado, persistindo apenas ao salvar.

Horários personalizados aceitam até 20 pausas, validadas sem sobreposição e respeitadas pelo autoagendamento. O perfil possui rua, número, bairro, cidade, UF e CEP; a API compõe `address` para preservar os consumidores públicos e mantém endereços antigos enquanto os novos campos estiverem vazios. PIX valida telefone, CPF/CNPJ com dígitos verificadores, e-mail e UUID v4; a chave vazia permite remover a configuração.

Resumo Geral mantém o filtro de período e adiciona gráficos de pizza de recebimentos registrados, receitas de atendimentos concluídos e despesas por vencimento, distribuição de pagamentos, procedimentos não cancelados mais agendados e contagem por status. Legendas mostram valores e percentuais; recebimentos são verdes, receitas douradas e gastos/cancelamentos vermelhos. A pizza financeira compara bases que podem corresponder aos mesmos serviços e não representa lucro. Métricas adicionais: saldo de caixa, ticket médio concluído, taxa de cancelamento e clientes atendidas. Valores recebidos na ficha não criam lançamentos financeiros e não são somados novamente aos pagamentos.


## Contrato responsivo

Financeiro permite atualizar despesas e recebimentos existentes. Alterar um
recebimento recalcula os totais dos atendimentos vinculados, preserva outros
valores recebidos e rejeita inconsistências sem salvar alterações parciais.
Atendimentos destacam Concluir como última ação; Editar usa fundo quase preto.
Visualizar exibe campos cinza desativados. Fotos de procedimentos usam legendas
numeradas (Capa 1/6, Imagem 2/6), sem exibir nomes de arquivo.

No editor de horários, Remover pausa fica abaixo de Fim da pausa, à direita
no desktop; no celular, ocupa a largura disponível abaixo dos campos.

Formulários, filtros, ações, cartões e tabelas usam os componentes de `js/ui.js` e `css/components.css`. Grades se adaptam ao espaço interno, tabelas mantêm rolagem própria e diálogos respeitam a área visível. Consulte `docs/UI.md` antes de alterar interfaces. Não adicionar Tailwind ou ferramentas de build ao painel.

Clientes possuem Visualizar, Editar, Remover, Histórico e WhatsApp no grupo de ações. O histórico acompanha os procedimentos concluídos e os
demais atendimentos. A remoção exige confirmação e só permite cadastros sem
atendimentos, pagamentos ou pacotes, preservando os registros existentes.

Horários usam um editor compartilhado (`js/views/schedule-editor.js`): dias
selecionam somente a edição de início e fim, sem caixas de atende/folga ou
formulários separados por dia. Pausas têm vínculos explícitos: Adicionar pausa
pede um dia; o + circular preto de cada pausa permite vincular outros dias,
sem sobreposição e dentro do expediente. Selecionar dias não altera pausas.
Só Salvar Horários persiste; a navegação
pede confirmação para descartar alterações. Dias de atendimento existentes
são preservados; editar e salvar um dia indisponível o ativa. Folgas usam bloqueios.
Os contratos completos de interação estão em `docs/UI.md`; a remoção em `docs/API.md`.


Responsividade e edição de pausas: links públicos ficam no menu e nos ícones do cabeçalho mobile; ações dos atendimentos têm colunas iguais. WhatsApp de clientes fica no grupo de ações em todas as telas.
Navegação mobile: Atendimentos, Clientes, Agenda, Financeiro, Mais. O resumo de
formas de pagamento deve caber sem rolagem horizontal. Clicar em um dia da
pausa abre apenas a confirmação de Remover dia, sem Voltar ou Atualizar dia;
o X fecha sem alterações. Remover fica pendente de Salvar Horários. O + usa
SVG centralizado no círculo e alinhamento vertical com os dias. Modelos de pacotes enviam `active`
inteiro, padrão 1 ao criar e valor preservado ao editar.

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

### Recuperação e alteração de senha

Em Configurações → Segurança, a pessoa autenticada pode alterar a senha
informando a atual ou gerar um código de recuperação após confirmar a senha.
O código é exibido uma vez, deve ser guardado fora do painel e substitui o anterior.
Na tela de login, “Esqueci minha senha” aceita o código e uma nova senha.
Alterar ou recuperar a senha invalida todas as sessões e o código anterior.
Sem código e sem acesso à conta, a recuperação exige acesso administrativo local ao banco.
