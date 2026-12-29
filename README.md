# Doutora da Beleza — Gestão Clínica & Autoagendamento

Sistema de gestão de clínicas e profissionais de estética. O painel utilizado na Vercel é o Next.js + Supabase; a implementação Python/SQLite é mantida como legado.

## Estrutura do Repositório

- **[`site-institucional/`](file:///mnt/c/Users/thepa/Documents/ChatGPT/doutorabeleza/site-institucional/)**: Site institucional e vitrine pública de alta conversão (Astro 5 + Tailwind CSS, marquee infinito de credenciais, catálogo de procedimentos com modal/bottom sheet e avaliação de pacientes).
- **[`painel-web/`](painel-web/)**: Painel atual e API pública (Next.js, Tailwind, Supabase Auth, PostgreSQL e Storage); diretório raiz do projeto de painel na Vercel.
- **[`supabase/`](supabase/)**: Migrações SQL versionadas do painel atual, incluindo políticas de RLS e grants.
- **[`painel-clinica/`](painel-clinica/)**: Implementação legada preservada (Python 3, SQLite e Vanilla JS).
- **[`materials/`](file:///mnt/c/Users/thepa/Documents/ChatGPT/doutorabeleza/materials/)**: Identidade visual, logotipos e referências de design.
- **[`AGENTS.md`](file:///mnt/c/Users/thepa/Documents/ChatGPT/doutorabeleza/AGENTS.md)**: Regras globais de conduta e engenharia de contexto para agentes de IA.

## Documentação Técnica Rápida

- **[site-institucional/README.md](file:///mnt/c/Users/thepa/Documents/ChatGPT/doutorabeleza/site-institucional/README.md)**: Guia do site institucional em Astro, arquitetura e build.
- **[painel-clinica/README.md](file:///mnt/c/Users/thepa/Documents/ChatGPT/doutorabeleza/painel-clinica/README.md)**: Guia completo do painel, arquitetura e execução.
- **[painel-clinica/docs/SCHEMA.md](file:///mnt/c/Users/thepa/Documents/ChatGPT/doutorabeleza/painel-clinica/docs/SCHEMA.md)**: Mapeamento do banco de dados SQLite (`clinica.sqlite3`).
- **[painel-clinica/docs/API.md](file:///mnt/c/Users/thepa/Documents/ChatGPT/doutorabeleza/painel-clinica/docs/API.md)**: Catálogo de rotas e contratos da API HTTP/JSON.

## Painel atual (Next.js + Supabase)

Consulte [`painel-web/README.md`](painel-web/README.md) para os módulos efetivamente migrados, variáveis de ambiente e comandos de execução e validação. A migração ainda está em andamento: a documentação de funcionalidades do painel Python abaixo descreve o legado, não comprova paridade funcional com Next.js.

```bash
cd painel-web
npm ci
npm run typecheck
npm run build
```

A incorporação das migrações SQL na branch não executa automaticamente alterações no banco de dados; aplique-as conforme o ambiente Supabase e o histórico de migrações.

## Módulos do sistema legado

1. **Gestão Clínica & Agenda**: Visão mensal, semanal e diária com controle de conflitos, bloqueios, pausas e recebimentos.
2. **Autoagendamento Público & WhatsApp**: Rota `/agendar` mobile-first, multi-procedimentos, horários em tempo real, coleta opcional de aniversário e integração direta com WhatsApp.
3. **Financeiro & Despesas**: Fluxo de caixa com métodos de pagamento (Pix, Cartão de Crédito/Débito, Dinheiro), despesas operacionais e Lucro Líquido Real.
4. **Pacotes de Sessões**: Modelos de pacotes, venda a clientes e controle de sessões consumidas/restantes com abatimento automático.
5. **CRM & Relacionamento**: Régua de retorno preventivo por procedimento e alertas de aniversariantes do mês com mensagens personalizadas.
6. **Configurações & Destaques**: Horários customizados por dia da semana, perfil da clínica com mapas e redes, banner de avisos, dados PIX e editor de mensagens do WhatsApp.
7. **Depoimentos & Moderação**: Coleta pública de avaliações exclusivamente via `/avaliar` do site institucional (porta 4321 no desenvolvimento) e tela exclusiva de moderação no dashboard da clínica para aprovar, ocultar ou excluir relatos exibidos no site institucional. No painel (porta 8080), `/avaliar` e `/avaliar.html` retornam 404; o HTML antigo permanece no repositório sem acesso público. A API pública de depoimentos continua disponível.

## Como Executar

### Painel legado & API (Sem Dependências Externas)
O painel **não exige `npm` nem `pip`**. Requer apenas Python 3 instalado:

```bash
cd painel-clinica
python3 server.py
```
Acesse no navegador: `http://127.0.0.1:8080` (Painel) ou `http://127.0.0.1:8080/agendar` (Autoagendamento).

O intervalo reservado inclui o início e o término do atendimento. Um procedimento de 60 minutos às 09:00 mantém os horários até 10:00 inclusive reservados, exibidos em cinza e riscados no autoagendamento; o próximo início na grade pública é 10:15.

### Site Institucional (Astro 5)
Requer Node.js 18+ (Node 22 recomendado):

```bash
cd site-institucional
npm install # se for primeira execução
npm run dev # servidor de desenvolvimento em http://localhost:4321
```

## Como Testar & Validar

### 1. Testes do Painel da Clínica
A suíte de testes de integração roda com banco de dados temporário isolado:

```bash
cd painel-clinica
python3 -m unittest -v test_server.py
```

### 2. Validação do Build do Site Institucional
Para verificar integridade estática e compilação do Astro:

```bash
cd site-institucional
export PATH="$HOME/.nvm/versions/node/v22.23.3/bin:$PATH"
npm run build
```


## Rodapé institucional

O footer organiza marca e mensagem institucional, contato com ícones e localização em três colunas no desktop e blocos empilhados no celular. Telefone, Instagram e endereço são sincronizados com a API pública, preservando fallbacks. Mantém o copyright; nesta atualização, o envio de avaliações é exclusivo do link individual e o acesso administrativo não é exibido.

## Galeria dos procedimentos

Os cards do catálogo usam imagem quadrada no mobile e proporção 6:5 no desktop. Tocar ou clicar na foto ou em “Visualizar procedimento” abre uma modal (também para procedimentos sem fotos) com descrição completa, investimento (incluindo promoção) e autoagendamento com `procs=ID`. Cards com várias fotos alternam suavemente a cada 4,5 segundos no mobile, somente enquanto visíveis; respeitam movimento reduzido, sem controles sobre as imagens. A galeria permite setas centralizadas, teclado e deslizar no celular. As fotos preenchem toda a área com recorte central conforme a proporção; o botão de agendar fica na modal. Fotos vêm da API existente, sem alteração no painel.

As fotos do catálogo público usam `/api/public/procedure-photos/<id>` e ficam disponíveis sem login somente enquanto o procedimento estiver ativo e não excluído. A rota administrativa permanece protegida.

## Depoimentos com fotos de antes e depois

A página `/avaliar` oferece dois seletores opcionais (antes/depois), até 6 fotos no total de 5 MB cada, remoção e prévia do mesmo card do site. Imagens são redimensionadas a até 1600 px e convertidas para JPG no navegador, removendo metadados do arquivo original. A autorização de publicação é desmarcada por padrão e exigida somente com fotos. O envio só mostra sucesso após resposta positiva da API.

O carrossel mobile e a grade desktop mantêm cards compactos: texto em até 3 linhas e até 3 miniaturas 1:1, intercalando antes/depois quando disponíveis; a terceira indica +N quando há mais imagens. O card abre depoimento completo e todas as fotos por etapa, sem recorte. Texto e imagens aguardam aprovação conjunta no painel, que permite inspecionar todas as fotos. Fotos pendentes ou ocultadas não são acessíveis pela rota pública. Depoimentos antigos e sem fotos continuam compatíveis.
## Atualização de gestão do painel

O painel possui configurações em seção própria, resumo com gráficos e métricas por período, link de autoagendamento com ação de copiar, valores com máscara de reais, múltiplas pausas por dia, endereço estruturado compatível com as páginas públicas e validação de PIX por tipo. Atendimentos separam visualização e edição, mantêm cliente fixa, oferecem conclusão e reagendamento confirmado apenas ao salvar. Detalhes em `painel-clinica/README.md` e `painel-clinica/docs/API.md`.

## Componentes e contexto de interface

O painel usa componentes responsivos nativos em `painel-clinica/js/ui.js` e `painel-clinica/css/components.css`. O contrato de formulários, filtros, ações, grades e tabelas e a verificação por tamanho estão em `painel-clinica/docs/UI.md`. O site institucional mantém Astro/Tailwind e avaliação exclusiva em `/avaliar`; a prévia e a vitrine reutilizam `site-institucional/public/js/testimonial-card.js` e `public/css/testimonial.css`. Os READMEs e AGENTS de cada módulo documentam os consumidores e a integração com a API.

### Animação dos procedimentos
Os cards da página principal usam revelação de seda em tom obsidiana e dourado ao entrar na tela, uma vez por procedimento por carregamento da página, seguida da entrada do título e preço. Implementação em `site-institucional/src/components/ProceduresCatalog.astro` (no módulo: `src/components/ProceduresCatalog.astro`), sem dependências. Preservar movimento reduzido, foco imediato por teclado e galeria por toque.

Atualizações idênticas vindas da modal e do fetch local não recriam o catálogo, para não interromper a animação de entrada.

A revelação dura 1,6 s e aguarda a foto ativa carregar (ou o fallback de erro). As capas carregam imediatamente com prioridade alta; fotos secundárias só começam após a capa finalizar. A alternância mobile aguarda a próxima imagem estar pronta.

Em Configurações → Segurança, a alteração exige a senha atual e encerra
as sessões. Gere e guarde um código de recuperação fora do painel para usar
“Esqueci minha senha” no login. O código é de uso único.

## Redesign Estúdio Doutoras da Beleza (Editorial Dark Luxury)
- **Identidade e tema:** site institucional e autoagendamento público (`/agendar`) em tema escuro único (Preto, Dourado e Branco, sem rosa/bege), com exceção técnica do QR Code do Instagram sobre fundo branco puro (`site-institucional/public/js/qrcode-svg.js`). O painel administrativo mantém tema claro por padrão com alternância opcional para modo escuro.
- **Agenda para 3 profissionais / 4 categorias:** procedimentos categorizados em `estetica`, `cilios`, `cabelo` e `unhas`, permitindo atendimentos simultâneos entre áreas distintas e bloqueio global opcional (`blocks_other_areas`) exclusivo de procedimentos de estética.
- **Fluxos de atendimento:** reagendamento online por telefone (`/agendar`), horários reservados clicáveis direcionando ao WhatsApp, calendário mensal padrão com feriados e dias fechados, filtro por intervalo de datas, botão direto de ligação (`tel:`), reativação de cancelados, reagendamento assistido em conflito manual e ranking de frequência de clientes por telefone. Especificação consolidada em `SPEC.md`.


## Atualização planejada na branch de homologação

As tarefas de autenticação de clientes, substituição de agendamento, avaliações vinculadas, categorias e fotos antes/depois dependem da migração `supabase/migrations/003_customer_booking_reviews_categories.sql`. A documentação e o roteiro de testes estão em `painel-web/README.md`. O gateway de pagamento está fora do escopo. A migração deve ser validada em Supabase de homologação antes de sua aplicação no projeto de produção.
