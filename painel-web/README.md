# Painel Web — Doutora da Beleza (Next.js + Tailwind + Supabase)

Nova interface responsiva (mobile-first) e backend serverless do painel clínico e autoagendamento, pronta para deploy na **Vercel + Supabase**.

## Estrutura
- `../supabase/migrations/001_initial_schema.sql`: tabelas PostgreSQL, trigger de perfis (`owner` / `staff`), RLS e bucket `clinic-media`.
- `src/app/login`: login e cadastro via Supabase Auth (o primeiro usuário cadastrado recebe papel `owner` automaticamente; os demais entram como `staff` com permissões granulares).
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
