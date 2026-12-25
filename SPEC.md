# SPEC — Doutoras da Beleza (Site Institucional & Painel de Agendamento)

> **Origem:** Especificação completa consolidada a partir do documento [`SPEC.md` no Google Docs](https://docs.google.com/document/d/1NVOthlZvV0ZgSyAER6e5ajzOsi3PDUsHXL8uRcuSdoQ/edit) + decisões aprovadas em 25/12/2026.
>
> **Status:** `APROVADO PARA IMPLEMENTAÇÃO` (Google Meu Negócio `[ALT-06]` / `[NEW-05]` e integração real de gateway `[NEW-03]` permanecem pendentes de configuração externa, com UI/arquitetura preparadas conforme aprovado).

---

## 1. Resumo do Escopo & Decisões Aprovadas

- **Objetivo geral:** Atualizar o site público (`site-institucional/`) e o painel administrativo/autoagendamento (`painel-clinica/`) para o estúdio de beleza completo **"Doutoras da Beleza"**, atendido por **3 profissionais**:
  1. **Estética Facial (dona)** — atende **Procedimentos Estéticos** e **Cílios**.
  2. **Cabeleireira** — atende **Cabelo**.
  3. **Unhas** — atende **Unhas**.
- **Decisões fechadas pelo cliente:**
  - **Marca:** Atualizar todos os textos para **"Doutoras da Beleza"** (plural).
  - **Identidade visual (Opção A — Editorial Dark Luxury):**
    - Site institucional (`site-institucional/`) e página pública de autoagendamento (`/agendar`): **tema único escuro** em **Preto (`#0A0A0A` / `#141414`), Dourado (`#D4AF37` / `#F0CF75`) e Branco (`#FFFFFF` / `#D4D4D4`)**, **sem rosa e sem bege**. Exceção técnica: QR Codes sempre sobre **fundo branco (`#FFFFFF`)**.
    - Painel administrativo (`painel-clinica/`): **tema claro padrão** com **dark mode opcional** (seguindo preferência do sistema / alternador persistente via `<meta name="color-scheme">` + `localStorage`).
  - **Regra de incompatibilidade (`[NEW-01]`):**
    - Profissionais de áreas distintas (**Estética/Cílios**, **Cabelo**, **Unhas**) podem atender no mesmo horário em paralelo.
    - **Flag simples (`blocks_other_areas`)** exibida **somente** no cadastro/edição de procedimentos de **Estética** (dona).
    - O bloqueio de agendamentos de outras áreas ocorre **somente quando um procedimento de estética marcado com a flag de bloqueio estiver agendado** naquele intervalo (e reciprocamente, um procedimento de estética com essa flag exige todas as áreas livres naquele intervalo).
  - **Validação de telefone (`[NEW-02]`):** Apenas **validação estrutural sem custo** (DDD + 10/11 dígitos), sem envio de SMS pago + contabilidade/ranking de frequência de clientes no painel.
  - **Gateway de pagamento (`[NEW-03]`):** Deixar a **UI preparada** (etapa opcional de sinal 50% com Crédito 1x/2x, Débito e Pix; sem boleto; sem persistir dados sensíveis de cartão), com indicação clara de que o checkout online será ativado assim que o gateway for definido.
  - **Google Meu Negócio (`[ALT-06]` / `[NEW-05]`):** Deixar a integração ao vivo com o Google Meu Negócio **pendente** para configuração posterior; manter a seção de avaliações, chamada de feedback e suporte à avaliação/moderação existente sem quebrar nada.
- **O que MANTER INTACTO:**
  - Dados de endereço e telefone já cadastrados no banco/perfil.
  - Menções técnicas/sanitárias: **"Linha homologada"** e **"Anvisa"**.
  - Títulos **"Excelência em cada etapa do seu atendimento"** e **"Avaliação personalizada"** (cards compactos e visuais).
  - Configurações de expediente/horários e pausas no painel.
  - Botão de **WhatsApp** funcionando no painel.
- **Fora de escopo / Descartados:**
  - Posicionamento de "clínica de estética" / "clínica médica" e o termo "consulta" (substituir por **"atendimento individualizado"**).
  - Cores **rosa** e **bege** no site público e `/agendar`.
  - Cadastro com **CPF**, **CNPJ**, nome da mãe ou do pai.
  - **Boleto bancário**.
  - Troca automatizada de horários entre clientes distintas (negociação via WhatsApp + ação manual "Reagendar atendimento existente" no painel).

---

## 2. Alterações em Componentes / Telas Existentes

- **`[ALT-01]` Identidade Visual e Paleta Escura (Site Global + `/agendar`):** Tema único preto, dourado e branco; remoção do switch claro/escuro do site institucional e de todos os tons `sand`/`nude`/bege/rosa; QR Codes em fundo branco. Painel administrativo ganha dark mode opcional.
- **`[ALT-02]` Posicionamento, Hero Section, Categorias e Copywriting:** Reposicionar toda a copy para **Estúdio de Beleza — Doutoras da Beleza**; substituir "consulta" por "atendimento individualizado"; manter "Linha homologada" e "Anvisa"; dividir os serviços claramente nas 4 categorias (**Cabelo**, **Unhas**, **Cílios**, **Procedimentos Estéticos**); espaços prontos para fotos reais da equipe/estúdio.
- **`[ALT-03]` Cards Informativos da Home:** Reduzir drasticamente a altura vertical e o texto das seções *"Excelência em cada etapa do seu atendimento"* (mantendo *"Avaliação personalizada"*) e *"Rigor e transparência"* para chips/mini-cards visuais enxutos.
- **`[ALT-04]` Botão "Agendar" e Integração Site Público <-> Painel:** Garantir URL/redirecionamento funcional para `/agendar`, expor procedimentos com categoria + pacotes/combos ativos via API pública e exibi-los dinamicamente no site e no autoagendamento.
- **`[ALT-05]` Horário Ocupado no Autoagendamento:** Ao selecionar um horário ocupado/bloqueado, não exibir "Confirmar Agendamento" e exibir alerta visual de horário reservado + **botão direto de WhatsApp** com mensagem pré-preenchida para tentativa de encaixe.
- **`[ALT-06]` Avaliações Google Meu Negócio:** *(Pendente de configuração da conta/API do Google Meu Negócio em etapa futura)* — manter vitrine de avaliações no novo tema escuro + chamada de feedback.
- **`[ALT-07]` Endereço, Mapa, Instagram e QR Code:** Manter endereço, telefone e mapa; adicionar **QR Code do Instagram** em container com **fundo branco**, legenda **"Doutoras da Beleza"** e botões clicáveis diretos para **Instagram** e **WhatsApp**.
- **`[ALT-08]` Visualização da Agenda no Painel:** Calendário visual mensal em quadradinhos no painel (exclusivo da proprietária), clique no dia exibindo lista ordenada por horário, **filtro por intervalo de datas** (início → fim) direto na Agenda, e destaque visual para **feriados nacionais** e **dias fechados**.
- **`[ALT-09]` Cancelamento com Modal de Confirmação:** Garantir que toda ação de cancelar passe pela modal de confirmação com botões explícitos ("Confirmar cancelamento" / "Voltar") sem cancelar acidentalmente.

---

## 3. Novas Funcionalidades

- **`[NEW-01]` Categorias, 3 Profissionais e Flag de Bloqueio na Estética:**
  - `procedures.category`: `'estetica' | 'cilios' | 'cabelo' | 'unhas'` (padrão `'estetica'` para retrocompatibilidade).
  - Mapeamento operacional de agendas (3 profissionais): `estetica` e `cilios` → profissional `estetica_facial`; `cabelo` → `cabelo`; `unhas` → `unhas`.
  - `procedures.blocks_other_areas`: `0 | 1` (exibido **apenas** quando `category === 'estetica'`). Quando `1`, impede atendimentos simultâneos de outras áreas no mesmo intervalo (e exige outras áreas livres para ser agendado).
- **`[NEW-02]` Validação de Telefone, Reconhecimento e Contabilidade de Frequência:**
  - Validação estrutural (DDD + 10/11 dígitos, sem SMS) com feedback pós-interação acessível (`:user-invalid` + texto de erro).
  - No painel (`Clientes`), exibir contabilidade/ranking de frequência por cliente/telefone (total de agendamentos, concluídos, cancelados, última visita e ordenação por frequência).
- **`[NEW-03]` Pagamento Antecipado via Gateway (UI Preparada):**
  - Etapa opcional no `/agendar` exibindo cálculo automático do sinal de 50% e opções **Pix**, **Cartão de Débito** e **Cartão de Crédito (1x / 2x)** (sem boleto, sem captura/armazenamento de dados de cartão), com aviso de ativação assim que o gateway for conectado.
- **`[NEW-04]` Ações Avançadas no Painel:**
  - **Voltar agendamento cancelado (`POST /api/appointments/reactivate`):** Reativa atendimento cancelado validando disponibilidade no mesmo horário/profissional (e bloqueio de estética); rejeita com erro claro se o horário já estiver ocupado.
  - **Reagendar agendamento existente (sobreposição assistida):** Ao tentar salvar um atendimento manual com conflito de horário, o backend retorna o(s) atendimento(s) conflitante(s) (`conflict_appointments`) e o painel exibe aviso com o botão **"Reagendar atendimento existente"**, permitindo mover o atendimento existente para nova data/horário livre e criar o novo em uma única operação atômica (`POST /api/appointments/reschedule-and-create`).
  - **Botão Ligar (`tel:`):** Exibir ação direta para ligar ao telefone da cliente ao lado do WhatsApp no painel.
- **`[NEW-05]` QR Code/NFC Pós-Atendimento + Cupom 5% + Conclusão Automática:** *(Pendente da definição/configuração do Google Meu Negócio — Etapa 5 futura).*
- **`RN-08` Autoatendimento de Reagendamento pela Própria Cliente:** Em `/agendar`, aba/opção *"Reagendar meu horário"* onde a cliente informa seu telefone cadastrado para consultar apenas seus próprios agendamentos futuros ativos (`POST /api/public/appointments/lookup`) e escolher nova data/horário livre (`POST /api/public/appointments/reschedule`), sem nunca expor dados de outras clientes (`RN-13`).
- **`RN-03` Notificação de Novo Agendamento Online no Painel:** Destaque visual no painel para novos agendamentos online recentes (`[Agendamento Online]`) + fluxo de confirmação via WhatsApp.

---

## 4. Inspirações Visuais do Mobbin (5 Referências Analisadas)

1. **[Fresha](https://mobbin.com/sites/sections/2c510be9-3ea2-47ac-8fb3-18088cc142c4?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)** ([hero de agendamento](https://mobbin.com/sites/sections/f365cff8-e8ea-4525-af1d-d87ee93f0bb3?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)) — Topo escuro de alto contraste + calendário administrativo multi-profissional claro e objetivo.
2. **[Face Formula](https://mobbin.com/sites/sections/b266b4bd-2c02-4ac4-afb3-9b9efea2c39d?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)** ([editorial](https://mobbin.com/sites/sections/51f6a65c-158f-4467-a3fc-e1f5f721f602?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)) — Composição editorial split-screen com fotografia protagonista e blocos textuais minimalistas.
3. **[Glossier](https://mobbin.com/sites/sections/b610441e-020c-45cb-8873-1cb6ddf82a71?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)** ([vitrine por categoria](https://mobbin.com/sites/sections/a53f80e9-e6b1-407d-b7b9-ecf565f96e30?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)) — Navegação direta por categorias visuais e seção "Sobre" enxuta *(estrutura apenas; paleta rosa descartada)*.
4. **[ClassPass](https://mobbin.com/sites/sections/94987f20-8911-4699-b4d2-98d03869e7f4?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)** — Mosaico fotográfico multi-serviços e rodapé preto de alta legibilidade.
5. **[Function](https://mobbin.com/sites/sections/1fe49a89-26fa-49bd-8afe-2a2a97ccd92a?utm_source=antigravity&utm_medium=ai-assistant&utm_source_platform=mcp)** — Hero escuro imersivo com retrato real, tipografia serifada, CTA pill destacado e 3 métricas compactas na base *(estrutura dark editorial)*.

---

## 5. Itens Mantidos Pendentes para Etapa Futura

1. **Google Meu Negócio (`[ALT-06]` / `[NEW-05]`):** Configuração da conta/Place ID/API do Google Meu Negócio, validação de avaliação postada e regra operacional do cupom de 5% + conclusão automática.
2. **Gateway de Pagamento (`[NEW-03]`):** Definição do provedor (Mercado Pago, Asaas, PagBank, Stripe etc.), credenciais de API, webhooks, política de reembolso e tempo de expiração do Pix.
3. **Fotos reais profissionais (`[ALT-02]`):** Substituição dos arquivos em `site-institucional/public/images/` quando a proprietária enviar o ensaio fotográfico do estúdio e das 3 profissionais.
