# Diretrizes Técnicas & Guia de Contexto — Site Institucional

Ao desenvolver, depurar ou alterar arquivos dentro de `site-institucional/`, siga rigorosamente as diretrizes abaixo:

---

## 1. Stack Técnica e Filosofia

* **Framework:** [Astro 5](https://astro.build) configurado com saída estática (`output: 'static'` em `astro.config.mjs`).
* **Estilização:** [Tailwind CSS](https://tailwindcss.com) com paleta customizada em `tailwind.config.mjs` (tons de `gold`, `sand`, `ink`, `blush` e fontes serifadas para estética premium).
* **Scripts Client-Side:** Vanilla JavaScript moderno direto nas tags `<script>` dos componentes `.astro`. Não instale frameworks de UI pesados (React, Vue, etc.) a menos que expressamente solicitado.
* **Arquitetura Desacoplada:** O site institucional roda independente do sistema de gestão (`painel-clinica/`), consumindo endpoints públicos via fetch HTTP.

---

## 2. Mapa Rápido — Onde Alterar Cada Elemento

Para localizar e editar elementos da landing page ou das páginas do site, consulte esta tabela de correspondência:

| Elemento / Seção visual | Arquivo responsável | O que contém / Observações |
| :--- | :--- | :--- |
| **Cabeçalho & Menu** | `src/components/Header.astro` | Logo, navegação de âncoras, telefone, link do Instagram e CTA mobile |
| **Hero Section (Topo)** | `src/components/Hero.astro` | Chamada principal, imagem de destaque, botão de agendamento e selos rápidos |
| **Faixa de Credenciais (Ticker)** | `src/components/TickerCredentials.astro` | Marquee infinito compacto com selos de biossegurança e qualidade |
| **Catálogo de Procedimentos** | `src/components/ProceduresCatalog.astro` | Cards dos procedimentos com foto, valor, duração e botão “Visualizar procedimento”; agendamento na modal (`?procs=ID`) |
| **Modal / Bottom Sheet de Procedimentos** | `src/components/ProceduresModal.astro` | Lista completa com busca instantânea e seleção múltipla (`?procs=1,2,3`) |
| **Sobre a Clínica & Diferenciais** | `src/components/About.astro` | Filosofia da clínica, pilares de atendimento e infraestrutura |
| **Passo a Passo de Agendamento** | `src/components/BookingSteps.astro` | Guia em 3 etapas de como funciona a reserva online |
| **Depoimentos de Pacientes** | `src/components/Testimonials.astro` | Grade no desktop e carrossel de rolagem horizontal nativo no mobile |
| **Localização, Horários & Mapa** | `src/components/LocationMap.astro` | Endereço, mapa interativo (Google Maps iframe), horários de funcionamento e estacionamento |
| **Perguntas Frequentes (FAQ)** | `src/components/FAQ.astro` | Accordion nativo com perguntas e respostas sobre protocolos e contraindicações |
| **Rodapé (Footer)** | `src/components/Footer.astro` | Links institucionais, redes sociais, copyright e link de acesso ao painel admin |
| **Botão Flutuante do WhatsApp** | `src/components/WhatsAppButton.astro` | Botão fixo no canto inferior direito integrado com o telefone da clínica |
| **Página de Avaliações** | `src/pages/avaliar.astro` | Rota `/avaliar` para coleta de feedbacks pós-atendimento |
| **Layout Global & Metatags** | `src/layouts/Layout.astro` | `<head>`, SEO, Open Graph, importação de fontes Google (Playfair / Plus Jakarta) |
| **Cores, Tema & Tipografia** | `tailwind.config.mjs` | Cores `gold`, `sand`, `ink`, `blush` e fontes `font-serif` / `font-sans` |
| **Formatação de Moeda & Datas** | `src/utils/formatters.js` | Funções utilitárias como `formatBRL(centavos)` |

---

## 3. Padrão Arquitetural: Estático (SSG) vs. Hidratação Dinâmica (API)

> [!IMPORTANT]
> **Atenção ao Duplo Estado:** O site é compilado de forma estática, mas se conecta à API pública do `painel-clinica/` no navegador.

### O que vem da API do Painel:
* `GET /api/public/info`: Nome da clínica, telefone/WhatsApp, Instagram, endereço e bio.
* `GET /api/public/procedures`: Lista de procedimentos, descrições, durações, preços e URLs de fotos.
* `GET /api/public/testimonials`: Depoimentos aprovados com estrelas, nome, texto e fotos autorizadas (`photos` com etapa e URL pública).
* `POST /api/public/testimonials`: Envio de nova avaliação pela página `/avaliar`.

### Como o código lida com isso:
1. **Fallback Resiliente no Build:** No momento do build estático (`npm run build`), se a API do backend estiver offline, o site utiliza dados de contingência definidos no frontmatter de `index.astro` ou esqueletos visuais nos componentes. **Nunca remova esses fallbacks**, pois o build precisa ser bem-sucedido mesmo sem o backend ativo.
2. **Hidratação Dinâmica no Cliente:** Componentes como `ProceduresCatalog.astro`, `ProceduresModal.astro` e `Testimonials.astro` possuem scripts client-side (`<script>`) que executam `fetch` assíncrono para renderizar os dados atualizados no DOM.
   * *Aviso para IAs:* Para alterar a estrutura de exibição dos procedimentos ou depoimentos dinâmicos, altere o template literal dentro do bloco `<script>` do respectivo componente, e não apenas o HTML inicial de loading.
3. **Barramento de Eventos Globais:** `ProceduresModal.astro` busca a lista de procedimentos da API e dispara um evento customizado:
   ```javascript
   window.dispatchEvent(new CustomEvent('procedures-loaded', { detail: { procedures, apiOrigin } }));
   ```
   `ProceduresCatalog.astro` escuta esse evento (`window.addEventListener('procedures-loaded', ...)`) para renderizar os cards imediatamente sem fazer uma segunda requisição HTTP. Preserve essa integração ao editar esses arquivos.

---

## 4. Variáveis de Ambiente (.env)

Configuradas em `site-institucional/.env` (ou `.env.example`) e centralizadas em `src/config/urls.js`:

| Variável | Padrão de Produção (Vercel) | Descrição |
| :--- | :--- | :--- |
| `PUBLIC_BOOKING_URL` | `https://doutora-da-beleza-painel.vercel.app/agendar` | URL de destino do fluxo de autoagendamento |
| `PUBLIC_API_URL` | `https://doutora-da-beleza-painel.vercel.app/api/public` | URL base dos endpoints públicos do painel |
| `PUBLIC_ADMIN_URL` | `https://doutora-da-beleza-painel.vercel.app/painel` | URL da área administrativa (acesso interno da equipe) |

---

## 5. Validação e Execução

### Ambiente Node:
O projeto requer Node 18+ (testado no Node 22). Se o comando `npm` não estiver disponível no `PATH` padrão da sessão do shell, carregue o NVM:
```bash
export PATH="$HOME/.nvm/versions/node/v22.23.3/bin:$PATH"
```

### Validação Obrigatória:
Após qualquer modificação em arquivos do `site-institucional/`, você deve validar se o build estático continua passando sem erros de sintaxe ou importação:

```bash
cd site-institucional
export PATH="$HOME/.nvm/versions/node/v22.23.3/bin:$PATH"
npm run build
```

O comando deve terminar com saída `Complete!` e gerar as páginas na pasta `dist/`.

### Rodapé responsivo
Footer.astro organiza marca, contato com ícones e localização; index.astro fornece o endereço do perfil. Preserve a sincronização de telefone, Instagram e endereço via API e os fallbacks estáticos.

### Galeria dos procedimentos
ProceduresCatalog.astro mantém a galeria de fotos e detalhes, alimentada por `photos`/`photo_url` da API. Preserve o evento `procedures-loaded`, o agendamento com `procs=ID`, a navegação por teclado/toque e a suspensão da alternância mobile por visibilidade, galeria aberta e movimento reduzido, sem controles nas fotos. Não confundir com ProceduresModal.astro, destinado à seleção múltipla.

As fotos da galeria preenchem a área com `object-fit: cover`; setas usam SVG centralizado. O CTA dos cards abre detalhes mesmo sem fotos; agendamento permanece dentro da modal.

### Depoimentos com antes e depois
`avaliar.astro` oferece seleção separada before/after, até 6 fotos, autorização opcional sem fotos/obrigatória com fotos e prévia real. `public/js/testimonial-card.js` e `public/css/testimonial.css` são compartilhados entre prévia e vitrine: até 3 miniaturas 1:1 e texto limitado; modal mostra todas as fotos inteiras por etapa. Preserve carrossel mobile, moderação no painel e tratamento real de falhas no envio. Não envie fotos sem consentimento.

### Manutenção da avaliação e contratos compartilhados
A rota `/avaliar` é exclusiva deste site; não reative `painel-clinica/avaliar.html`. A prévia e a vitrine usam os mesmos `public/js/testimonial-card.js` e `public/css/testimonial.css`: valide ambos ao modificar o card ou sua modal. Preserve seleção múltipla de procedimentos (com indicador `✓` dourado e nomes concatenados por `, ` em `procedure_name`)/estrelas, remoção de fotos, autorização desmarcada inicialmente, limite de tamanho antes da conversão e envio pendente até resposta positiva. Endpoints e armazenamento estão documentados em `../painel-clinica/docs/API.md` e `SCHEMA.md`.

Cabeçalho, mapa, rodapé e WhatsApp mantêm sincronização do perfil público e fallbacks. As regras responsivas novas do painel estão em `../painel-clinica/docs/UI.md`; não importar essa folha no site Astro.

### Identidade Editorial & Motion (`Doutoras da Beleza`)
- **Paleta e contraste:** página com fundo branco puro (`#FFFFFF`), navegação/ticker/rodapé/Serviços/Depoimentos em preto (`obsidian`) com detalhes em dourado (`gold`) e branco (`chalk`), sem tons de rosa, bege, areia ou nude. Destaques do Hero, O Estúdio/Pilares, Como Agendar, Localização e FAQ usam composições editoriais abertas no fundo branco com linhas finas douradas.
- **Marca e linguagem:** utilize sempre o plural **Doutoras da Beleza** e o posicionamento **Estúdio de Beleza** (3 profissionais: Estética Facial + Cílios, Cabelo e Unhas). Não utilize o termo `"consulta"` (use `"atendimento individualizado"`). Preserve os destaques `"Linha homologada"`, `"Anvisa"`, `"Excelência em cada etapa do seu atendimento"` e `"Avaliação personalizada"`.
- **Catálogo por categorias e combos:** `ProceduresModal.astro` despacha `procedures-loaded` com `{ procedures, packages, apiOrigin }`, consumido por `ProceduresCatalog.astro` com abas para `Procedimentos Estéticos`, `Cílios`, `Cabelo`, `Unhas` e `Combos / Pacotes`.
- **Coreografia de Motion (`GSAP + ScrollTrigger`):** centralizada em `src/scripts/editorial-motion.js` com `ignoreMobileResize: true`, fio dourado de progresso de leitura (`#scroll-gold-progress`), divisores SVG orgânicos (`src/components/SectionRibbon.astro`), revelações bidirecionais (`toggleActions: "play none none reverse"`), parallax suave em fotos e timeline de `BookingSteps.astro` com `pin` cirúrgico no desktop e `scrub` livre no mobile. Respeita `prefers-reduced-motion` e preserva a revelação de seda de 1,6 s nos cards de procedimentos.

### Animação dos procedimentos
Os cards da página principal usam revelação de seda em tom obsidiana e dourado ao entrar na tela, uma vez por procedimento por carregamento da página, seguida da entrada do título e preço. Implementação em `site-institucional/src/components/ProceduresCatalog.astro`, sem dependências. Preservar movimento reduzido, foco imediato por teclado e galeria por toque.

Atualizações idênticas vindas da modal e do fetch local não recriam o catálogo, para não interromper a animação de entrada.

A revelação dura 1,6 s e aguarda a foto ativa carregar (ou o fallback de erro). As capas carregam imediatamente com prioridade alta; fotos secundárias só começam após a capa finalizar. A alternância mobile aguarda a próxima imagem estar pronta.

