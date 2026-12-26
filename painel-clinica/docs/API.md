# Catálogo de Contratos da API HTTP / JSON

O backend expõe rotas HTTP via `routes/api_router.py`. As respostas de sucesso retornam código `200` com JSON.
Erros retornam JSON `{ "error": "mensagem explicativa" }` com códigos HTTP apropriados (`400` para validação, `401` para não autenticado, `404` para inexistente, `429` para excesso de tentativas).

Valores monetários são enviados e recebidos em **centavos** (ex: `15000` = R$ 150,00).
Datas e horas seguem os formatos `YYYY-MM-DD` ou `YYYY-MM-DDTHH:MM`.

---

## 1. Sessão & Autenticação

### `GET /api/session`
Verifica a sessão atual da profissional.
- **Público:** Sim.
- **Resposta:**
  ```json
  { "authenticated": true, "professional_name": "Dra. Ana" }
  ```

### `POST /api/setup`
Cria a conta da profissional no primeiro acesso.
- **Público:** Sim (bloqueado se já existir dona cadastrada).
- **Body:** `{ "name": "Nome", "password": "senha (min 10 chars)" }`
- **Resposta:** `{ "ok": true }` + cookie `session`

### `POST /api/login`
Autentica a profissional.
- **Público:** Sim (com proteção contra força bruta por IP).
- **Body:** `{ "password": "senha" }`
- **Resposta:** `{ "ok": true }` + cookie `session`

### `POST /api/logout`
Encerra a sessão da profissional.
- **Público:** Não (Requer autenticação).
- **Resposta:** `{ "ok": true }` + limpeza do cookie

---

## 2. Endpoints Públicos de Autoagendamento

### `GET /api/public/info`
Dados públicos da clínica, horários de funcionamento, perfil, banner, PIX e modelos de mensagens.
- **Resposta:**
  ```json
  {
    "clinic_name": "Doutora da Beleza",
    "professional_name": "Dra. Ana",
    "phone": "11987654321",
    "formatted_phone": "(11) 98765-4321",
    "settings": {
      "days": [1, 2, 3, 4, 5],
      "start": "09:00",
      "end": "18:00",
      "break_start": "12:00",
      "break_end": "13:00",
      "day_schedules": { "0": { "custom": false, "start": "09:00", "end": "18:00", "break_start": "12:00", "break_end": "13:00" }, ... },
      "profile": { "name": "Doutora da Beleza", "tagline": "...", "phone": "11987654321", "formatted_phone": "(11) 98765-4321", "instagram": "dra.ana", "address": "...", "maps_url": "...", "maps_embed_url": "https://maps.google.com/...", "maps_directions_url": "https://..." },
      "banner": { "active": true, "message": "Atendimento especial neste sábado!", "type": "info" },
      "pix": { "key": "11987654321", "type": "telefone", "receiver": "Dra. Ana", "bank": "Nubank", "instructions": "Envie o comprovante..." },
      "wpp_templates": {
        "completed_appt": "Olá {cliente}! Obrigada pelo atendimento de {procedimento} na {clinica}...",
        "confirm_appt": "Olá {cliente}! ✨ Passando para confirmar seu horário...",
        "cancel_appt": "Olá {cliente}! Vimos que seu atendimento foi cancelado...",
        "crm_return": "Olá {cliente}! ✨ Já faz {dias_retorno} dias...",
        "crm_birthday": "Parabéns {cliente}! 🎉 Desejamos...",
        "public_confirmation": "Olá! Acabei de realizar um agendamento online..."
      }
    }
  }
  ```

### `GET /api/public/procedures`
Lista procedimentos ativos ordenados por prioridade (`is_featured DESC, name ASC`) com suas fotos públicas.
- **Resposta:**
  ```json
  {
    "procedures": [
      {
        "id": 1,
        "name": "Limpeza de Pele Profunda",
        "duration": 60,
        "price": 15000,
        "promo_price": 12000,
        "is_featured": 1,
        "photo_url": "/api/public/procedure-photos/5",
        "photos": [
          { "id": 5, "url": "/api/public/procedure-photos/5" }
        ]
      }
    ]
  }
  ```

### `GET /api/public/procedure-photos/<id>`
Retorna os bytes da imagem de um procedimento ativo e não excluído.
- **Público:** Sim, sem sessão; com `Access-Control-Allow-Origin: *` e `Cache-Control: no-store`. Fotos de procedimentos inativos ou excluídos retornam `404`. A rota administrativa `/api/procedure-photos/{id}` continua exigindo autenticação.
- **Resposta:** Conteúdo binário da foto (`Content-Type: image/jpeg` ou correspondente). Se o ID não existir, retorna status `404`.

### `GET /api/public/available-slots?date=YYYY-MM-DD&duration=MINUTOS`
Calcula horários livres e identifica horários que coincidem com atendimentos já reservados na data solicitada, respeitando expediente, pausas e bloqueios.
- **Resposta (trecho):** `{ "date": "2026-10-05", "duration": 60, "slots": ["10:15", "10:30"], "reserved_slots": ["09:00", "09:15", "09:30", "09:45", "10:00"] }`
- `slots` contém os horários livres; `reserved_slots` contém horários que coincidem com atendimentos já reservados. Pausas e bloqueios não são listados.
- Tanto no horário geral padrão quanto nos dias personalizados (`day_schedules`), o `end` configurado é o último horário ofertado para início de atendimento (ex.: com `end=18:00`, a cliente pode agendar às `18:00`, mesmo que o procedimento termine às 19:00; o horário `18:15` não é ofertado).

### `POST /api/public/appointments`
Registra agendamento feito diretamente pela cliente na página pública (cadastra cliente se inédita e vincula aniversário se informado).
- **Body:**
  ```json
  {
    "name": "Nome da Cliente",
    "phone": "11999999999",
    "birth_date": "1995-05-20",
    "procedure_ids": [1, 2],
    "start": "2026-10-10T14:00",
    "notes": "Observação opcional"
  }
  ```
  *(Nota: `birth_date` é opcional no formato `AAAA-MM-DD` ou `MM-DD`)*
- **Resposta:** `{ "ok": true, "appointment_id": 12, "whatsapp_link": "https://wa.me/..." }`

### `GET /api/public/testimonials`
Lista as avaliações e depoimentos de pacientes aprovados para exibição no site institucional (com suporte a CORS para consumo desacoplado).
- **Resposta:**
  ```json
  {
    "testimonials": [
      {
        "id": 1,
        "client_name": "Juliana Costa",
        "rating": 5,
        "procedure_name": "Harmonização Facial",
        "comment": "Atendimento incrível!",
        "avatar_url": "...",
        "created_at": "2026-10-04T16:30:00"
      }
    ]
  }
  ```

### `POST /api/public/testimonials`
Permite à paciente enviar sua avaliação sobre o atendimento/procedimento (`procedure_name` aceita um ou múltiplos procedimentos concatenados por `, `, até 500 caracteres). É salva com status pendente (`approved = 0`) para moderação da clínica.
- **Body:**
  ```json
  {
    "client_name": "Juliana Costa",
    "rating": 5,
    "procedure_name": "Harmonização Facial",
    "comment": "Atendimento incrível, amei os resultados!",
    "avatar_url": "https://..."
  }
  ```
- **Resposta:** `{ "ok": true, "message": "Obrigado por sua avaliação!..." }`


---

## 3. Painel Administrativo (Requer Autenticação)

### `GET /api/data`
Retorna carga completa de dados para renderização do painel em memória única.
- **Resposta:** Objeto com `owner`, `settings`, `clients`, `procedures`, `appointments`, `blocks`, `payments`, `expenses`, `packages`, `client_packages`, `testimonials`.

### `GET /api/procedure-photos/{id}`
Entrega o binário da foto com cabeçalhos MIME e proteção de cache.

### `POST /api/clients`
Cadastra ou atualiza uma cliente.
- **Body:**
  - `id`: Opcional (0 para novo, >0 para editar)
  - `name`: string (1–100 chars)
  - `phone`: string com DDD
  - `notes`: string opcional
  - `birth_date`: string opcional (`AAAA-MM-DD` ou `MM-DD`)

### `POST /api/clients/delete`
Remove um cadastro sem vínculos. Requer sessão autenticada.
- **Body:** `{ "id": 123 }` (inteiro positivo).
- **Resposta:** `{ "ok": true }`.
- Retorna `400` para cliente inexistente ou vinculada a qualquer atendimento
  (inclusive cancelado), pagamento ou pacote. Nenhum histórico é excluído.

### `POST /api/procedures`
Cadastra ou atualiza um procedimento.
- **Body:**
  - `id`: Opcional
  - `name`: string
  - `description`: string
  - `duration`: int minutos (1–720)
  - `price`: int centavos
  - `promo_price`: int centavos (>= 0, valor promocional; 0 = sem promoção)
  - `is_featured`: int (0 ou 1, destaque no catálogo de autoagendamento)
  - `active`: 0 ou 1
  - `return_days`: int (dias para retorno preventivo no CRM)
  - `photos`: array opcional de fotos em base64

### `POST /api/procedures/delete`
Remove procedimento (ou desativa logicamente se houver histórico).
- **Body:** `{ "id": 12 }`

### `POST /api/appointments`
Cria ou edita agendamento no painel.
- **Body:**
  - `id`: Opcional
  - `client_id`: int
  - `procedure_ids`: list[int] (ou `procedure_id`: int)
  - `start`: `YYYY-MM-DDTHH:MM`
  - `status`: `"agendado"` | `"concluido"` | `"cancelado"`
  - `price`: int centavos
  - `received`: int centavos
  - `notes`: string opcional
  - `client_package_id`: int opcional (abate sessão caso concluído)

### `POST /api/appointments/complete`
Conclui um atendimento agendado em transação atômica, com sessão autenticada.
- **Body:** `{ "id": 12 }` preserva os procedimentos e preço históricos; `procedure_ids: [1, 2]` opcional define a seleção final, sem duplicatas.
- Seleção alterada soma preços promocionais (quando definidos) ou preços atuais; seleção igual preserva o preço histórico. Não aceita lista vazia, IDs inexistentes ou novos procedimentos inativos/excluídos.
- Total não pode ficar abaixo do valor já recebido ou acima de 100000000 centavos.
- Atualiza status, procedimentos, price e received=price, preservando start/end/duration/cliente/notas.
- Registra em payments apenas price - received anterior, como outro, 1 parcela, paid_at igual ao início do atendimento. Zero saldo não gera lançamento.
- Repetir para um atendimento concluído retorna sucesso sem alterações ou pagamentos extras. Cancelados/IDs ausentes retornam 400; sem sessão retorna 401.
- **Resposta:** `{ "ok": true }`. O cliente recarrega `/api/data` para atualizar as telas.

### `POST /api/payments`
Registra ou atualiza pagamento (Pix, Cartão, Dinheiro).
- **Body:**
  - `client_id`: int
  - `id`: int opcional; 0/ausente cria, ID existente atualiza sem duplicar
  - `amount`: int centavos
  - `method`: `"pix"` | `"credito"` | `"debito"` | `"dinheiro"` | `"outro"`
  - `installments`: int (1–24 se crédito)
  - `paid_at`: `YYYY-MM-DD` ou `YYYY-MM-DDTHH:MM`
  - `appointment_id`: int opcional
  - `notes`: string opcional

Ao atualizar, subtrai o valor anterior do atendimento original e soma o novo
ao vínculo escolhido, preservando outros recebimentos. Remover o vínculo torna
o pagamento avulso. Valida cliente existente, atendimento da mesma cliente,
data válida e limite do valor do atendimento. Falhas revertem toda a transação;
IDs inexistentes são rejeitados. Não permite saldo recebido negativo.

### `POST /api/expenses` e `POST /api/expenses/delete`
Gerencia despesas operacionais da clínica.
IDs de edição inexistentes são rejeitados. A interface oferece Atualizar em
cada despesa e recebimento; salvar atualiza o registro, fechar descarta a edição.
- **Body criação/edição:** `{ "id": 0, "description": "...", "category": "...", "amount": 10000, "due_date": "YYYY-MM-DD", "paid_at": "YYYY-MM-DD" }`
- **Body exclusão:** `{ "id": 5 }`

### `POST /api/packages`
Cadastra/edita modelos de pacotes de sessões.
- **Body:** `{ "id": 0, "name": "5x Drenagem", "total_sessions": 5, "price": 45000, "procedure_id": 1, "active": 1 }`

### `POST /api/client-packages`
Vende/vincula pacote a uma cliente específica.
- **Body:** `{ "client_id": 1, "package_id": 2, "paid": 45000, "purchased_at": "YYYY-MM-DD", "notes": "" }`

### `POST /api/settings`
Atualiza disponibilidade, perfil público, banner, dados PIX e modelos de mensagens do WhatsApp.
- **Body:**
  ```json
  {
    "days": [1, 2, 3, 4, 5],
    "start": "09:00",
    "end": "18:00",
    "break_start": "12:00",
    "break_end": "13:00",
    "day_schedules": {
      "6": { "custom": true, "start": "08:00", "end": "13:00", "break_start": "", "break_end": "" }
    },
    "profile": {
      "name": "Doutora da Beleza",
      "tagline": "Realçando sua beleza natural",
      "phone": "11987654321",
      "instagram": "doutoras_da_beleza",
      "address": "Av. Paulista, 1000 - Sala 42",
      "maps_url": "https://maps.google.com/..."
    },
    "banner": {
      "active": true,
      "type": "promocao",
      "message": "Neste mês das mães, ganhe 15% de desconto no combo facial!"
    },
    "pix": {
      "key": "11987654321",
      "type": "telefone",
      "receiver": "Dra. Ana Estética Ltda",
      "bank": "Banco Inter",
      "instructions": "Envie o comprovante pelo WhatsApp para confirmar sua reserva com antecedência."
    },
    "wpp_templates": {
        "completed_appt": "Olá {cliente}! Obrigada pelo atendimento de {procedimento} na {clinica}...",
      "confirm_appt": "Olá {cliente}! ✨ Passando para confirmar seu horário...",
      "cancel_appt": "Olá {cliente}! Vimos que seu atendimento foi cancelado...",
      "crm_return": "Olá {cliente}! ✨ Já faz {dias_retorno} dias desde o seu procedimento...",
      "crm_birthday": "Parabéns {cliente}! 🎉 Desejamos um maravilhoso aniversário...",
      "public_confirmation": "Olá! Acabei de realizar um agendamento online..."
    }
  }
  ```
- **Validações estritas de `profile`:**
  - `phone`: Telefone/WhatsApp obrigatório validado com DDD (10 ou 11 dígitos numéricos válidos no Brasil).
  - `instagram`: Aceita apenas o nome de usuário (URLs completas e `@` são sanitizados automaticamente; rejeita espaços ou caracteres inválidos fora de `[a-zA-Z0-9._]`, máximo 30 caracteres).
  - `maps_url`: Deve iniciar obrigatoriamente por `http://` ou `https://`.

### `POST /api/blocks` e `POST /api/blocks/remove`
Bloqueia períodos na agenda (férias, consultas, feriados).
- **Body criação:** `{ "start": "YYYY-MM-DDTHH:MM", "end": "YYYY-MM-DDTHH:MM", "reason": "Motivo" }`
- **Body remoção:** `{ "id": 3 }`

### `GET /api/testimonials`
Lista todos os depoimentos cadastrados (pendentes e aprovados) para moderação da clínica.
- **Resposta:** `{ "testimonials": [ { "id": 1, "client_name": "...", "rating": 5, "procedure_name": "...", "comment": "...", "avatar_url": "...", "approved": 0, "created_at": "..." } ] }`

### `POST /api/testimonials/moderate`
Aprova ou reprova um depoimento para exibição no site institucional.
- **Body:** `{ "id": 1, "approved": 1 }` (ou `0` para ocultar)
- **Resposta:** `{ "ok": true }`
- **Validação:** `id` numérico existente e `approved` (0 ou 1).

### `POST /api/testimonials/delete`
Exclui permanentemente um depoimento indesejado ou cadastrado incorretamente.
- **Body:** `{ "id": 1 }`
- **Resposta:** `{ "ok": true }`
- **Validação:** `id` numérico obrigatório; retorna erro 400 (`Depoimento não encontrado.`) caso o ID não exista.


### Fotos de antes/depois nos depoimentos
`POST /api/public/testimonials` aceita opcionalmente `photos: [{stage: "before" | "after", data: "data:image/jpeg;base64,..."}]` e `photo_consent: true`. Até 6 fotos no total, 5 MB por imagem; JPG/PNG/WebP com assinatura validada. Ausência de fotos mantém contrato anterior. Fotos sem consentimento, etapa inválida, excesso, formato/conteúdo inválido retornam 400 sem criar depoimento parcial. Texto e fotos começam pendentes.
`GET /api/public/testimonials` inclui `photos: [{id, stage, url}]` somente de depoimentos aprovados. `GET /api/testimonials` e `/api/data` incluem fotos com URLs privadas e `photo_consent_at` para revisão.
`GET /api/public/testimonial-photos/<id>`: bytes com MIME original; 404 para pendentes, ocultados, sem autorização ou inexistentes. `GET /api/testimonial-photos/<id>` exige sessão (401 sem ela). Moderação aprova/oculta texto e fotos juntos; exclusão remove as fotos.
# Atualizações de configurações e atendimentos

`POST /api/settings`: `day_schedules[weekday].breaks` aceita lista de `{start: "HH:MM", end: "HH:MM"}` (até 20), dentro do expediente e sem sobreposição; lista vazia remove pausas. Se ausente, os campos legados `break_start`/`break_end` continuam aceitos. Os slots públicos e a criação de atendimentos respeitam todas as pausas.

`profile` aceita `street`, `number`, `neighborhood`, `city`, `state` (UF) e `postal_code` (CEP). Retorna esses campos e `address` composto nas APIs administrativa e pública. Endereço legado permanece enquanto não houver preenchimento estruturado. PIX rejeita tipo desconhecido e chave inválida: telefone brasileiro numérico, CPF/CNPJ com dígitos verificadores, e-mail ou UUID v4. Chave vazia remove o valor.

`POST /api/appointments`: atendimento existente rejeita troca de `client_id`; alterações cadastrais usam a API de clientes. Campos monetários continuam centavos inteiros. Concluir/reagendar usam a rota existente; a interface de visualização não envia alterações e reagendamento só é enviado ao salvar.

`settings.wpp_templates.completed_appt` configura a mensagem de pós-atendimento para concluídos (até 1000 caracteres), preservada em atualizações parciais. Sem valor personalizado, o painel usa o modelo padrão.


`GET /api/data`: cada atendimento inclui `procedure_ids` como array de IDs.
`POST /api/appointments` persiste os IDs, rejeita duplicatas e preserva nomes/duração
históricos quando a seleção é igual. Procedimentos secundários com vínculo a
atendimento não cancelado também impedem exclusão.


POST settings aceita card_fees com debit_bps/credit_bps/installment_bps inteiros0–10000 (100=1%), fixed_fee centavos0–100000000 e max_installments1–24. Taxa máxima combinada <=100%. POST appointments/complete aceita method (pix/debito/credito/dinheiro/outro; legado outro) e installments (default1). POST payments calcula taxa também. Só crédito parcela, respeitando limite configurado. fee_amount retornado em GET data é snapshot; líquido = amount - fee_amount. Custo arredondado ao centavo mais próximo: amount × (base + adicional × (parcelas−1)) /10000 + fixed_fee, nunca maior que amount. PIX/dinheiro/outro zero. Configuração privada omitida no catálogo público. Taxa incide apenas no saldo restante da conclusão; repetição não duplica. Alterações de data/notas preservam custo histórico.

### Senha e recuperação

- `POST /api/password/recovery-code` exige sessão e body `{"password":"senha atual"}`.
  Retorna `{"code":"..."}` somente na geração. Substitui o código anterior.
- `POST /api/password/recover` é público e recebe `{"code":"...","password":"nova senha"}`.
  O código é de uso único. Cinco códigos inválidos bloqueiam novas tentativas por IP por 15 minutos.
- `POST /api/password/change` exige sessão e recebe `{"current_password":"...","password":"..."}`.
- Recuperação e alteração invalidam todas as sessões e removem o código. A senha deve ter 10 a 256 caracteres.

---

### Categorias, 3 Profissionais, Bloqueio de Estética e Reagendamento (`Doutoras da Beleza`)

- **Categorias e áreas de agenda:** `POST /api/procedures` aceita `category` (`"estetica"` | `"cilios"` | `"cabelo"` | `"unhas"`, padrão `"estetica"`) e `blocks_other_areas` (`0` ou `1`, persistido como `1` somente quando `category === "estetica"`). As áreas simultâneas são `estetica_facial` (`estetica` + `cilios`), `cabelo` (`cabelo`) e `unhas` (`unhas`). Profissionais de áreas distintas podem atender no mesmo horário, exceto quando o atendimento novo ou o existente possui um procedimento de `estetica` com `blocks_other_areas = 1`.
- **`GET /api/public/procedures`:** retorna `category` e `blocks_other_areas` em cada procedimento, além de `packages` com modelos de pacotes/combos ativos (`id`, `name`, `total_sessions`, `price`, `procedure_id`, `procedure_name`, `notes`).
- **`GET /api/public/available-slots`:** aceita opcionalmente `procedure_ids` (ou `procs`, lista separada por vírgula) e `exclude_appointment_id` para calcular `slots` e `reserved_slots` conforme a área e a flag `blocks_other_areas`.
- **`POST /api/public/appointments/lookup`:** público; recebe `{ "phone": "..." }` (validado com DDD) e retorna `{ "appointments": [...] }` somente com agendamentos futuros ativos (`status = 'agendado'`) pertencentes à cliente daquele telefone (sem expor dados de outras clientes).
- **`POST /api/public/appointments/reschedule`:** público; recebe `{ "appointment_id": int, "phone": "...", "start": "YYYY-MM-DDTHH:MM" }`, valida posse pelo telefone e disponibilidade do novo horário (ignorando o próprio atendimento) e move o agendamento mantendo duração e procedimentos.
- **Conflito assistido em `POST /api/appointments`:** em caso de sobreposição de agenda, mantém HTTP `400` com `{ "error": "...", "code": "appointment_conflict", "conflicts": [{ "id", "client_id", "client_name", "procedure_name", "start", "end" }] }`.
- **`POST /api/appointments/reactivate`:** autenticado; recebe `{ "id": int }` e reativa um agendamento cancelado (`status = 'agendado'`) somente se o horário original ainda estiver livre; retorna `400` em caso de conflito.
- **`POST /api/appointments/reschedule-and-create`:** autenticado; recebe `{ "existing_appointment_id": int, "existing_new_start": "YYYY-MM-DDTHH:MM", "new_appointment": { ... } }` e, na mesma transação `BEGIN IMMEDIATE`, move o atendimento existente para `existing_new_start` e cria o novo atendimento no horário liberado.

