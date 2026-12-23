# Site Institucional — Doutora da Beleza

Landing page de alta conversão para apresentação da clínica e captação de pacientes, desenvolvida em **Astro 5** com **Tailwind CSS**.

## Arquitetura & Integração Desacoplada

O site institucional é publicado no domínio principal (ex: `https://doutoradabeleza.com.br`) e integra-se diretamente ao sistema de gestão e autoagendamento em subdomínio (ex: `https://app.doutoradabeleza.com.br`):

- **Autoagendamento Direto**: Os cards abrem os detalhes do procedimento; o botão de agendamento dentro da modal direciona para `/agendar?procs=ID`.
- **Botão Flutuante do WhatsApp**: Floating Action Button (FAB) oficial no canto inferior direito, integrado com o telefone cadastrado da clínica.
- **Catálogo de Procedimentos com Fotos Reais**: Cards no topo da jornada consomem a API (`/api/public/procedures`) com fallback visual refinado e dados de investimento transparentes.
- **Menu e Cabeçalho Integrado**: Acesso direto com CTA de agendamento mobile em destaque e ícones sincronizados dinamicamente via `/api/public/info`.
- **Modal / Bottom Sheet de Procedimentos**: Exibe a lista completa de procedimentos com fotos e busca instantânea para quem deseja selecionar múltiplos procedimentos simultaneamente (`/agendar?procs=1,2,3`).
- **Faixa Contínua de Credenciais**: Efeito *infinite marquee* compacto com credenciais essenciais de biossegurança e qualidade.
- **Depoimentos de Pacientes**: Visualização com grade no desktop e carrossel de rolagem horizontal nativo touch-friendly no mobile, alimentado dinamicamente via `/api/public/testimonials`.
- **Página de Avaliações (`/avaliar`)**: Formulário exclusivo para coleta de depoimentos pós-atendimento que alimenta a moderação no painel da clínica.
- **Acessibilidade**: Controles de galeria por teclado/toque e respeito a movimento reduzido; conformidade WCAG completa exige auditoria específica.

## Variáveis de Ambiente (.env)

O site suporta configuração via arquivo `.env` na raiz do diretório `site-institucional`:

```env
PUBLIC_BOOKING_URL=http://localhost:8080/agendar
PUBLIC_API_URL=http://localhost:8080/api/public
PUBLIC_ADMIN_URL=http://localhost:8080
```

## Como Executar Localmente

Requer Node.js 18+ (testado no Node 22):

```bash
cd site-institucional
npm install
npm run dev
```

Acesse: `http://localhost:4321`

## Compilação Estática (Build para Produção)

Para gerar os arquivos estáticos de produção:

```bash
npm run build
```

Os arquivos prontos para publicação em qualquer servidor ou CDN (Cloudflare Pages, Vercel, Netlify, Nginx) serão gerados na pasta `dist/`.

## Rodapé institucional

O footer organiza marca e mensagem institucional, contato com ícones e localização em três colunas no desktop e blocos empilhados no celular. Telefone, Instagram e endereço são sincronizados com a API pública, preservando fallbacks. Mantém copyright, avaliação e acesso administrativo.

## Galeria dos procedimentos

Os cards do catálogo usam imagem quadrada no mobile e proporção 6:5 no desktop. Tocar ou clicar na foto ou em “Visualizar procedimento” abre uma modal (também para procedimentos sem fotos) com descrição completa, investimento (incluindo promoção) e autoagendamento com `procs=ID`. Cards com várias fotos alternam suavemente a cada 4,5 segundos no mobile, somente enquanto visíveis; respeitam movimento reduzido, sem controles sobre as imagens. A galeria permite setas centralizadas, teclado e deslizar no celular. As fotos preenchem toda a área com recorte central conforme a proporção; o botão de agendar fica na modal. Fotos vêm da API existente, sem alteração no painel.

## Depoimentos com fotos de antes e depois

A página `/avaliar` oferece dois seletores opcionais (antes/depois), até 6 fotos no total de 5 MB cada, remoção e prévia do mesmo card do site. Imagens são redimensionadas a até 1600 px e convertidas para JPG no navegador, removendo metadados do arquivo original. A autorização de publicação é desmarcada por padrão e exigida somente com fotos. O envio só mostra sucesso após resposta positiva da API.

O carrossel mobile e a grade desktop mantêm cards compactos: texto em até 3 linhas e até 3 miniaturas 1:1, intercalando antes/depois quando disponíveis; a terceira indica +N quando há mais imagens. O card abre depoimento completo e todas as fotos por etapa, sem recorte. Texto e imagens aguardam aprovação conjunta no painel, que permite inspecionar todas as fotos. Fotos pendentes ou ocultadas não são acessíveis pela rota pública. Depoimentos antigos e sem fotos continuam compatíveis.

## Mapa de manutenção e contexto

`AGENTS.md` contém o mapa dos componentes e as regras da integração estática/API. Na avaliação, `src/pages/avaliar.astro` cuida do formulário, seleção de procedimento, estrelas, fotos por etapa, autorização, remoção e envio. `public/js/testimonial-card.js` e `public/css/testimonial.css` compartilham o card entre a prévia e `src/components/Testimonials.astro`; altere os dois consumidores ao mudar seu contrato. O painel mantém moderação e armazenamento em `services/testimonial_service.py`; contratos em `../painel-clinica/docs/API.md` e `SCHEMA.md`. `/avaliar` pertence exclusivamente a este site; o painel devolve 404 para a página legada.

Cabeçalho, localização, rodapé e WhatsApp sincronizam informações públicas pelo navegador e mantêm fallbacks. O site continua Astro/Tailwind; os componentes CSS nativos do painel são independentes.

### Animação dos procedimentos
Os cards da página principal usam revelação de seda em tom areia ao entrar na tela, uma vez por procedimento por carregamento da página, seguida da entrada do título e preço. Implementação em `site-institucional/src/components/ProceduresCatalog.astro` (no módulo: `src/components/ProceduresCatalog.astro`), sem dependências. Preservar movimento reduzido, foco imediato por teclado e galeria por toque.

Atualizações idênticas vindas da modal e do fetch local não recriam o catálogo, para não interromper a animação de entrada.

A revelação dura 1,6 s e aguarda a foto ativa carregar (ou o fallback de erro). As capas carregam imediatamente com prioridade alta; fotos secundárias só começam após a capa finalizar. A alternância mobile aguarda a próxima imagem estar pronta.
