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
| **Catálogo de Procedimentos** | `src/components/ProceduresCatalog.astro` | Cards quadrados com giro, carrossel mobile, modal branca de detalhes e galeria ampliada; agendamento pela seleção (`?procs=ID`) |
| **Modal / Bottom Sheet de Procedimentos** | `src/components/ProceduresModal.astro` | Catálogo claro, filtros, busca, seleção múltipla e resumo de duração/valor (`?procs=1,2,3`) |
| **Sobre a Clínica & Diferenciais** | `src/components/About.astro` | Filosofia da clínica, pilares de atendimento e infraestrutura |
| **Passo a Passo de Agendamento** | `src/components/BookingSteps.astro` | Guia em 3 etapas de como funciona a reserva online |
| **Depoimentos de Pacientes** | `src/components/Testimonials.astro` | Cards editoriais com ciclo de fotos, grade desktop, carrossel mobile e modal clara |
| **Localização, Horários & Mapa** | `src/components/LocationMap.astro` | Endereço, mapa interativo (Google Maps iframe), horários de funcionamento e estacionamento |
| **Perguntas Frequentes (FAQ)** | `src/components/FAQ.astro` | Accordion nativo com perguntas e respostas sobre protocolos e contraindicações |
| **Rodapé (Footer)** | `src/components/Footer.astro` | Links institucionais, redes sociais, copyright e sem link de acesso administrativo |
| **Botão Flutuante do WhatsApp** | `src/components/WhatsAppButton.astro` | Botão fixo no canto inferior direito integrado com o telefone da clínica |
| **Página de Avaliações** | `src/pages/avaliar.astro` | Rota `/avaliar` para coleta de feedbacks pós-atendimento |
| **Layout Global & Metatags** | `src/layouts/Layout.astro` | `<head>`, SEO, Open Graph, importação de fontes Google (Playfair / Plus Jakarta) |
| **Cores, Tema & Tipografia** | `tailwind.config.mjs` | Cores `gold`, `sand`, `ink`, `blush` e fontes `font-serif` / `font-sans` |
| **Formatação de Moeda & Datas** | `src/utils/formatters.js` | Funções utilitárias como `formatBRL(centavos)` |

---

## 3. Padrão Arquitetural: Estático (SSG) vs. Hidratação Dinâmica (API)

> [!IMPORTANT]
> **Atenção ao Duplo Estado:** O site é compilado de forma estática, mas se conecta à API pública do `painel-web/` no navegador.

### O que vem da API do Painel:
* `GET /api/public/info`: Nome da clínica, telefone/WhatsApp, Instagram, endereço e bio.
* `GET /api/public/procedures`: Lista de procedimentos, descrições, durações, preços e URLs de fotos.
* `GET /api/public/testimonials`: Depoimentos aprovados com estrelas, nome, texto e fotos autorizadas (`photos` com etapa e URL pública).
* `POST /api/public/customer-auth`, `GET/POST /api/public/reviews`: Autenticação e avaliações vinculadas ao atendimento, na página `/avaliar`.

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

### Migração do protótipo Magic Patterns (29/12/2026)
- **Home:** mantém os componentes Astro, identidade editorial, motion GSAP e dados reais do painel. O hero usa título sobre a foto; o ticker e os destaques ficam ocultos no celular; navegação abre o catálogo de serviços sem sair da Home.
- **Procedimentos:** cards quadrados com giro (hover, toque ou foco), deck mobile, paginação e navegação por gesto. A modal branca mostra fotos, descrição, duração e preço; a galeria escura ampliada mantém as setas, contador e CTA. A API atual informa `stage`; use apenas fotos explicitamente marcadas como antes/depois. Fotos legadas sem etapa permanecem neutras na galeria. Preserve fotos reais e placeholders neutros, sem associar IDs a dados do protótipo.
- **Catálogo:** diálogo nativo com busca, filtros, quantidade, duração, valor, seleção real e envio de `procs=ID,ID` para o agendamento existente. `ProceduresModal.astro` permanece responsável pelo evento `procedures-loaded` com `{ procedures, packages, apiOrigin, error? }`. Pacotes são mostrados quando a API os fornece; contratação do pacote é diretamente com o estúdio, pois agendamento público aceita somente IDs de procedimentos.
- **Depoimentos:** `public/js/testimonial-card.js` e `public/css/testimonial.css` implementam cards editoriais com fotos autorizadas, padrão neutro na ausência de foto, estrelas e texto; `Testimonials.astro` usa apenas dados aprovados da API. Não publicar depoimentos inventados como fallback.
- **Avaliação:** `/avaliar` é a rota exclusiva do site. Formulário claro após autenticação, com procedimento(s) e data somente leitura, estrelas grandes, comentário e grid opcional até seis fotos. O POST envia o ID do atendimento pendente, token individual (quando presente), nota, comentário e fotos; o servidor determina procedimento e autoria. Cada foto precisa de etapa before/after e consentimento explícito; validação de tipo/tamanho antes da conversão; sucesso somente após resposta positiva. A prévia antiga e o dropdown de procedimentos foram substituídos. Não reativar `painel-clinica/avaliar.html`.
- **Menu mobile e compact:** reutiliza `Header.astro`, com navegação para âncoras da Home e redes sincronizadas; revisão e Home compartilham a estrutura sem perder estado do formulário.
- **Identidade:** paleta branco, obsidiana e dourado, com marfim para títulos e cards de combos conforme protótipo. Use as fontes existentes. O painel administrativo continua independente.

- As categorias da vitrine e modal são fornecidas pela API atual; preserve categorias legadas sem correspondência sob Todos. O mapa usa iframe Google Maps de endereço real cadastrado, sem fallback de endereço inventado; o botão Abrir no Maps permanece visível logo abaixo, sem navegação se não houver destino válido. Ticker não pausa por hover. Remover links públicos para avaliação e painel, e o link de agendamento do rodapé; manter depoimentos aprovados.
