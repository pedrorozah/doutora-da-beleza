# Painel Web — Doutora da Beleza (Next.js + Tailwind + Supabase)

Nova interface responsiva (mobile-first) e backend serverless do painel clínico e autoagendamento, pronta para deploy na **Vercel + Supabase**.

## Estrutura
- `../supabase/migrations/001_initial_schema.sql`: tabelas PostgreSQL, trigger de perfis (`owner` / `staff`), RLS e bucket `clinic-media`.
- `src/app/login`: login administrativo e recuperação de senha via Supabase Auth. O evento PASSWORD_RECOVERY apresenta o formulário de nova senha e confirmação; após salvar, a sessão é encerrada. O endereço `/login` do ambiente precisa estar permitido nas URLs de redirecionamento de Auth, e o link PKCE deve ser aberto no mesmo navegador que solicitou a recuperação. Cadastro público em `/cliente/login` cria apenas clientes; os membros existentes mantêm seus papéis.
- `src/app/painel`: Agenda diária, bloqueios e ações rápidas (WhatsApp, concluir, cancelar).
- `src/app/painel/procedimentos`: cadastro de procedimentos e upload de fotos no Supabase Storage.
- `src/app/painel/configuracoes`: perfil da clínica, horários, PIX, banner e gestão de permissões da equipe.
- `src/app/agendar`: autoagendamento público mobile-first (`/agendar`, com suporte a `?procs=1,2`).
- `src/app/api/public/*`: endpoints públicos com CORS compatíveis com o `site-institucional/`.
- `src/app/api/health`: verificador de variáveis de ambiente e conexão com o Supabase.

## Variáveis de Ambiente (Vercel)
Veja `.env.example`:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY` (somente servidor — nunca commitar)

## Validação
```bash
cd painel-web
npm run typecheck
npm run build
```

## Agendamento autenticado, categorias e avaliações (migração 003)

A branch de homologação inclui `../supabase/migrations/003_customer_booking_reviews_categories.sql`. **Não aplique no banco de produção isoladamente da atualização do painel.** Use primeiro um projeto Supabase de teste (incluindo Auth/Storage e migrações 001 e 002) e depois coordene o rollout do banco e dos dois sites.

- Cadastro público via Supabase Auth (e-mail e senha, com confirmação de e-mail habilitada). Novas contas são sempre `customer`, sem acesso à agenda administrativa nem às tabelas privadas. Perfis `owner` e `staff` existentes são preservados. A dona deve autorizar novos membros explicitamente; jamais conceder papel de equipe pelo cadastro público.
- `GET /api/public/appointments` devolve os dados da conta e o único atendimento agendado vinculado. `POST` exige sessão validada e usa RPC transacional: `replace_id` só substitui uma reserva se coincidir com a atual; conflitos não liberam o horário anterior. A agenda é serializada no banco e o índice parcial impede duas reservas ativas pela mesma identidade. Reservas passadas ou com pagamento registrado devem ser tratadas pela clínica. Contas múltiplas ainda podem exigir CAPTCHA/rate limit adicional; não se presume que telefone digitado comprove identidade.
- `GET /api/public/available-slots` exige cliente autenticada e desconta seu horário atual, para permitir substituição. O servidor verifica novamente a disponibilidade, a data futura, procedimentos, expedientes e pausas.
- `/painel/procedimentos/categorias`: criar, listar, editar e excluir categorias. Exclusão de categoria vinculada fica bloqueada. `save_categorized_procedure` valida a categoria e as duas fotos, gravando procedimento e etapas juntos. Fotos legadas ficam preservadas sem inventar associação Antes/Depois; registros legados podem ser editados com categoria e duas fotos identificadas. Não são apagados.
- Ao concluir atendimento, um token UUID exclusivo é persistido. No painel, copie o link ou prepare a mensagem de WhatsApp; `NEXT_PUBLIC_SITE_URL` define o site correto. A entrega da mensagem permanece manual.
- O site mantém `/avaliar`. O login na origem estática recebe access token de curta duração em memória via `POST /api/public/customer-auth`; a rota de agendamento usa sessão Supabase na própria origem. `GET /api/public/reviews` retorna apenas pendências da conta ou do link individual de atendimento manual antigo; `POST /api/public/reviews` valida o acesso e grava uma única avaliação por atendimento concluído. Telefone informado nunca concede acesso a registros antigos. Tokens de atendimento legado, que não possuem conta vinculada, servem apenas para avaliar aquele atendimento.
- Fotos opcionais de avaliação ficam em bucket privado `clinic-review-media` e exigem consentimento. A página comprime JPEGs para até 480 KiB cada (até seis) para respeitar limite de requisição Vercel. Após aprovação só são distribuídos URLs assinados de curta duração. Moderação em `/painel/avaliacoes`, acessível à dona ou equipe com permissão de depoimentos.
- Configure o ambiente Preview do Astro com `PUBLIC_API_URL` e `PUBLIC_BOOKING_URL` apontando para o painel de homologação. Configure `NEXT_PUBLIC_SITE_URL` do painel com a origem de homologação do site. Não execute cadastro/reservas/testes em dados reais.
- A migração não associa clientes manuais/legados por telefone, nem altera papéis de equipe existentes. Revise contas de equipe criadas no passado (a versão anterior atribuía `staff` no cadastro público).
- Gateway de pagamento não implementado; valores e meios existentes permanecem.

### Checklist de homologação isolada
1. Aplicar migração 003; confirmar que novas contas são `customer` e que confirmação de e-mail está habilitada nas configurações de Auth.
2. Registrar uma conta de teste; confirmar e-mail; entrar via `/agendar?procs=ID` e reservar. Tentar nova reserva (inclusive dois envios simultâneos); sem substituição deve negar. Confirmar substituição, testar conflito e confirmar que o primeiro horário foi liberado apenas após sucesso.
3. Concluir o atendimento no painel; copiar o link; abrir como a cliente, verificar os campos de procedimento/data; tentar com outra conta; enviar avaliação; tentar repetição. Testar também link de atendimento manual sem vínculo prévio, outra conta sem link e avaliação inexistente.
4. Criar categoria; cadastrar procedimento com uma foto (deve impedir), depois com Antes e Depois; alterar categoria; tentar excluir categoria vinculada; aprovar/ocultar avaliação com fotos.
5. Conferir site, mapa a partir do endereço cadastrado, filtros/card Antes/Depois e ausência de links administrativos/deixar avaliação. Conferir larguras 320/375/768/1024/1440 px.

### Proteção do ambiente Preview
O painel de preview fica bloqueado por padrão para impedir gravações no banco de produção. Após definir um projeto Supabase isolado e aplicar 001–003, habilite `HOMOLOGATION_ISOLATED_DB=true` **apenas** no ambiente Preview correspondente e configure as três variáveis do Supabase. No Astro, defina `PUBLIC_HOMOLOGATION_ENABLED=true` e as URLs do painel de teste. Sem configuração de homologação, o site de preview não envia agendamentos nem avaliações para produção.

### Testes SQL isolados (sem credenciais)
A suíte `supabase/tests/customer_workflows.mjs` simula Auth e Storage em PostgreSQL via PGlite. Execute a partir da raiz do repositório:

```bash
TEST_DIR=$(mktemp -d)
npm install --prefix "$TEST_DIR" @electric-sql/pglite
cp supabase/tests/customer_workflows.mjs "$TEST_DIR/"
MIGRATIONS_DIR="$PWD/supabase/migrations" node "$TEST_DIR/customer_workflows.mjs"
```
