# Esquema do Banco de Dados SQLite (`clinica.sqlite3`)

O banco utiliza SQLite 3 com `PRAGMA foreign_keys = ON` e gerenciamento transacional estrito (`BEGIN IMMEDIATE`).
Os valores monetários são gravados como inteiros em centavos (ex: R$ 150,00 = `15000`).

---

## Tabelas

### 1. `owner` (Acesso e Perfil da Profissional)
Conta única da dona do sistema.
- `id`: INTEGER PRIMARY KEY CHECK(id=1)
- `name`: TEXT NOT NULL (Nome da profissional)
- `salt`: TEXT NOT NULL (Salt para hash PBKDF2-HMAC-SHA256)
- `password`: TEXT NOT NULL (Hash da senha)

### 2. `sessions` & `login_attempts` (Segurança)
- `sessions`:
  - `token`: TEXT PRIMARY KEY (Cookie de autenticação)
  - `expires`: INTEGER NOT NULL (Timestamp unix)
- `login_attempts`:
  - `address`: TEXT PRIMARY KEY (IP do cliente)
  - `failures`: INTEGER NOT NULL (Contador de tentativas inválidas)
  - `locked_until`: INTEGER NOT NULL (Timestamp de bloqueio temporário)

### 3. `settings` (Configurações da Clínica)
- `id`: INTEGER PRIMARY KEY CHECK(id=1)
- `value`: TEXT NOT NULL (JSON estruturado contendo as configurações globais da clínica)
  - Horários Globais e Específicos:
    - `days`: list[int 0-6] (Dias gerais de funcionamento, 0=Seg … 6=Dom, conforme `datetime.weekday()`)
    - `start`: 'HH:MM', `end`: 'HH:MM', `break_start`: 'HH:MM', `break_end`: 'HH:MM' (Horários padrão; `end` é o **último horário de início** permitido, inclusive para agendamentos das 18:00)
    - `day_schedules`: dict indexado de `"0"` (segunda) a `"6"` (domingo), com `{custom: bool, start: 'HH:MM', end: 'HH:MM', break_start: 'HH:MM', break_end: 'HH:MM'}` para personalização de horários por dia da semana (onde `end` também é o **último horário de início** permitido)
  - Perfil Público da Clínica:
    - `profile`: `{name: str (ou clinic_name), tagline: str, phone: str (WhatsApp oficial validado com DDD, 10 ou 11 dígitos), instagram: str (Apenas nome de usuário do Instagram, sem @ e sem link), address: str, maps_url: str}`
  - Banner de Comunicado no Autoagendamento:
    - `banner`: `{active: int (0 ou 1) | bool, message: str (ou text), type: 'info' | 'alerta' | 'promocao'}`
  - Dados Financeiros / Recebimento PIX:
    - `pix`: `{key: str, type: 'cpf' | 'cnpj' | 'email' | 'telefone' | 'aleatoria' (também aceita key_type), receiver: str, bank: str, instructions: str}`
  - Modelos de Mensagens do WhatsApp:
    - `wpp_templates`: `{confirm_appt: str, cancel_appt: str, crm_return: str, crm_birthday: str, public_confirmation: str}` (com suporte a variáveis dinâmicas `{cliente}`, `{procedimento}`, `{data}`, `{horario}`, `{valor}`, `{clinica}`, `{chave_pix}`, `{dias_retorno}`)
      - `confirm_appt`: Confirmação e lembrete de horário enviado pela dona na agenda
      - `cancel_appt`: Notificação de cancelamento com convite amigável para reagendamento
      - `crm_return`: Alerta proativo de retorno e manutenção periódica de procedimento
      - `crm_birthday`: Felicitações no mês de aniversário da cliente com convite especial
      - `public_confirmation`: Mensagem gerada para a cliente enviar à clínica no WhatsApp após agendamento online

### 4. `clients` (Clientes)
- `id`: INTEGER PRIMARY KEY
- `name`: TEXT NOT NULL (Nome completo)
- `phone`: TEXT NOT NULL (Telefone normalizado com DDD, 10 ou 11 dígitos)
- `notes`: TEXT NOT NULL DEFAULT '' (Histórico/observações)
- `birth_date`: TEXT NOT NULL DEFAULT '' (Formato `AAAA-MM-DD` ou `MM-DD`)

### 5. `procedures` & `procedure_photos` (Procedimentos e Fotos)
- `procedures`:
  - `id`: INTEGER PRIMARY KEY
  - `name`: TEXT NOT NULL
  - `description`: TEXT NOT NULL DEFAULT ''
  - `duration`: INTEGER NOT NULL (Duração padrão em minutos)
  - `price`: INTEGER NOT NULL (Valor padrão em centavos)
  - `promo_price`: INTEGER NOT NULL DEFAULT 0 (Valor promocional em centavos; se > 0, substitui o preço padrão no agendamento)
  - `is_featured`: INTEGER NOT NULL DEFAULT 0 (1 = em destaque na listagem pública com selo e prioridade de exibição)
  - `active`: INTEGER NOT NULL DEFAULT 1 (1 = ativo, 0 = inativo)
  - `return_days`: INTEGER NOT NULL DEFAULT 0 (Dias para aviso de retorno no CRM; 0 = sem retorno)
  - `deleted`: INTEGER NOT NULL DEFAULT 0 (1 = exclusão lógica quando possui atendimentos históricos)
  - `category`: TEXT NOT NULL DEFAULT 'estetica' (`'estetica'` | `'cilios'` | `'cabelo'` | `'unhas'`; migração idempotente)
  - `blocks_other_areas`: INTEGER NOT NULL DEFAULT 0 (1 = quando `category = 'estetica'`, bloqueia agendamentos simultâneos de Cabelo e Unhas; forçado a 0 nas demais categorias)
- `procedure_photos`:
  - `id`: INTEGER PRIMARY KEY AUTOINCREMENT
  - `procedure_id`: INTEGER NOT NULL REFERENCES procedures(id)
  - `name`: TEXT NOT NULL
  - `mime`: TEXT NOT NULL ('image/jpeg', 'image/png', 'image/webp')
  - `content`: BLOB NOT NULL (Até 5 MB por foto, máximo 6 fotos por procedimento)
  - `position`: INTEGER NOT NULL (Ordem de exibição; primeira foto é capa)

### 6. `appointments` (Atendimentos / Agenda)
- `id`: INTEGER PRIMARY KEY
- `client_id`: INTEGER NOT NULL REFERENCES clients(id)
- `procedure_id`: INTEGER NOT NULL REFERENCES procedures(id) (Procedimento principal)
- `procedure_name`: TEXT NOT NULL (Nomes registrados no agendamento ou na conclusão)
- `procedure_ids`: TEXT NOT NULL DEFAULT '[]' (Array JSON de IDs; adicionado por migração segura. A API o expõe como array.)
- `start`: TEXT NOT NULL (Formato ISO `YYYY-MM-DDTHH:MM`)
- `end`: TEXT NOT NULL (Formato ISO `YYYY-MM-DDTHH:MM`)
- `duration`: INTEGER NOT NULL (Minutos)
- `price`: INTEGER NOT NULL (Valor cobrado em centavos)
- `status`: TEXT NOT NULL ('agendado' | 'concluido' | 'cancelado')
- `received`: INTEGER NOT NULL DEFAULT 0 (Valor total já pago em centavos)
- `notes`: TEXT NOT NULL DEFAULT ''
*Índice:* `CREATE INDEX IF NOT EXISTS appointment_time ON appointments(start, end)`

### 7. `blocks` (Bloqueios de Horário)
- `id`: INTEGER PRIMARY KEY
- `start`: TEXT NOT NULL (`YYYY-MM-DDTHH:MM`)
- `end`: TEXT NOT NULL (`YYYY-MM-DDTHH:MM`)
- `reason`: TEXT NOT NULL

### 8. `payments` (Lançamentos Financeiros / Meios de Pagamento)
- `id`: INTEGER PRIMARY KEY AUTOINCREMENT
- `appointment_id`: INTEGER REFERENCES appointments(id) (Opcional, caso atrelado a um agendamento)
- `client_id`: INTEGER NOT NULL REFERENCES clients(id)
- `amount`: INTEGER NOT NULL (Centavos)
- `method`: TEXT NOT NULL CHECK(method IN ('pix', 'credito', 'debito', 'dinheiro', 'outro'))
- `installments`: INTEGER NOT NULL DEFAULT 1 (Número de parcelas no crédito)
- `paid_at`: TEXT NOT NULL (`YYYY-MM-DD` ou `YYYY-MM-DDTHH:MM`)
- `notes`: TEXT NOT NULL DEFAULT ''

### 9. `expenses` (Contas a Pagar / Despesas da Clínica)
- `id`: INTEGER PRIMARY KEY AUTOINCREMENT
- `description`: TEXT NOT NULL (Descrição da despesa)
- `category`: TEXT NOT NULL (ex: 'Insumos', 'Aluguel', 'Energia', 'Marketing', etc.)
- `amount`: INTEGER NOT NULL (Centavos)
- `due_date`: TEXT NOT NULL (`YYYY-MM-DD`)
- `paid_at`: TEXT NOT NULL DEFAULT '' (Vazio se pendente, preenchido se liquidado)

### 10. `packages` & `client_packages` (Planos e Pacotes de Sessões)
- `packages` (Modelos de pacotes):
  - `id`: INTEGER PRIMARY KEY AUTOINCREMENT
  - `name`: TEXT NOT NULL
  - `total_sessions`: INTEGER NOT NULL
  - `price`: INTEGER NOT NULL (Centavos)
  - `procedure_id`: INTEGER REFERENCES procedures(id) (Procedimento vinculado)
  - `notes`: TEXT NOT NULL DEFAULT ''
  - `active`: INTEGER NOT NULL DEFAULT 1
- `client_packages` (Pacotes adquiridos por clientes):
  - `id`: INTEGER PRIMARY KEY AUTOINCREMENT
  - `client_id`: INTEGER NOT NULL REFERENCES clients(id)
  - `package_id`: INTEGER NOT NULL REFERENCES packages(id)
  - `total_sessions`: INTEGER NOT NULL
  - `used_sessions`: INTEGER NOT NULL DEFAULT 0
  - `paid`: INTEGER NOT NULL DEFAULT 0 (Valor pago pelo pacote em centavos)
  - `purchased_at`: TEXT NOT NULL (`YYYY-MM-DD`)
  - `notes`: TEXT NOT NULL DEFAULT ''

### 11. `testimonials` (Depoimentos e Avaliações de Pacientes)
- `id`: INTEGER PRIMARY KEY AUTOINCREMENT
- `client_name`: TEXT NOT NULL (Nome da paciente)
- `rating`: INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5) (Estrelas de 1 a 5)
- `procedure_name`: TEXT NOT NULL DEFAULT '' (Nome do procedimento realizado)
- `comment`: TEXT NOT NULL (Texto da avaliação/depoimento)
- `avatar_url`: TEXT NOT NULL DEFAULT '' (URL ou foto da paciente/avatar)
- `approved`: INTEGER NOT NULL DEFAULT 0 (0 = pendente, 1 = aprovado para exibição pública)
- `created_at`: TEXT NOT NULL (`YYYY-MM-DDTHH:MM:SS`)

---

## Regras de Integridade
1. Sempre execute migrações de esquema em `init_db()` dentro de [`painel-clinica/db/connection.py`](file:///mnt/c/Users/thepa/Documents/ChatGPT/doutorabeleza/painel-clinica/db/connection.py).
2. Não altere esquemas sem garantir retrocompatibilidade com bases existentes (utilize `ALTER TABLE ... ADD COLUMN` com cláusulas `try/except`).
3. Mantenha este documento atualizado sempre que uma nova tabela ou coluna for criada.


### 12. Fotos de depoimentos
`testimonials.photo_consent_at`: TEXT NOT NULL DEFAULT vazio; registra data/hora da autorização quando há fotos. Migração idempotente preserva avaliações existentes.
`testimonial_photos`: id INTEGER PRIMARY KEY AUTOINCREMENT; testimonial_id INTEGER NOT NULL REFERENCES testimonials(id) ON DELETE CASCADE; stage TEXT CHECK(before/after); mime TEXT; content BLOB; position INTEGER, todos NOT NULL. Índice por testimonial_id. Até 6 fotos por depoimento; exclusão remove imagens na mesma transação.
# Configurações estruturadas (sem novas tabelas)

O JSON de settings mantém os campos legados e inclui `day_schedules[weekday].breaks` como lista de intervalos start/end e `profile.street/number/neighborhood/city/state/postal_code`. `profile.address` continua disponível aos consumidores. Valores monetários permanecem inteiros em centavos; máscaras `R$` não são persistidas. Não houve migração de colunas nesta atualização.


Conclusão: procedure_ids e procedure_name registram os procedimentos realizados,
sem alterar start/end/duration da reserva. price/received ficam iguais ao total
confirmado; payments recebe apenas o saldo restante, method=outro, paid_at=start.
A transação e o status concluido impedem duplicação por repetição da confirmação.
Registros legados com procedure_ids vazio usam o ID principal e nomes únicos
para compatibilidade; nomes e preço históricos são preservados sem edição.


payments.fee_amount INTEGER NOT NULL DEFAULT 0: custo histórico do cartão em centavos, migração preserva pagamentos antigos com zero. settings.card_fees: debit_bps, credit_bps, installment_bps, fixed_fee, max_installments; defaults zero e máximo24.

### `account_recovery`

Tabela de código de recuperação da conta única. `id` é fixo em 1 e
`token_hash` guarda o SHA-256 do código aleatório. A tabela é criada na
inicialização para bancos existentes. Alterar ou recuperar a senha remove o registro.
As senhas usam scrypt com salt individual.
