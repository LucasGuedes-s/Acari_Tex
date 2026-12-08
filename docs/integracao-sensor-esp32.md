# Integração do sensor de vibração (ESP32) com o Linha Tex

Documento de contrato para o firmware. Base: `https://linhatex.com.br` (sempre HTTPS).

A placa não informa operadora, OP nem etapa. Ela só informa a **estação** e a **sessão**.
O Linha Tex resolve operadora, OP, etapa e tempos a partir da sessão aberta.

---

## 1. Cadastro da estação

Feito no Linha Tex (JWT da interface), uma vez por máquina.

| Método | Rota | Descrição |
| --- | --- | --- |
| POST | `/cyclecount/stations` | Cria a estação e devolve a `api_key` **uma única vez**. |
| GET | `/cyclecount/stations` | Lista as estações (sem chave). |
| PATCH | `/cyclecount/stations/:station_id` | Altera nome/status e, opcionalmente, gira a chave. |

Corpo do `POST`:

```json
{ "station_id": "tia-maq-01", "name": "Máquina 01 - Overlock", "active": true }
```

Resposta `201`:

```json
{
  "station": {
    "station_id": "tia-maq-01",
    "name": "Máquina 01 - Overlock",
    "estabelecimento_cnpj": "00.000.000/0000-00",
    "status": "active",
    "api_key_hint": "stk_a1b2c3d4",
    "last_seen_at": null,
    "created_at": "2026-12-08T12:00:00.000Z",
    "updated_at": "2026-12-08T12:00:00.000Z"
  },
  "api_key": "stk_<48 caracteres hex>"
}
```

- `api_key` não é armazenada em texto puro no banco: só o hash SHA-256.
- Desativar: `PATCH` com `{"active": false}`. A placa recebe `403 STATION_INACTIVE`.
- Trocar a chave: `PATCH` com `{"rotate_key": true}`. A chave antiga deixa de valer na hora.

---

## 2. Consulta da sessão da estação

`GET /cyclecount/stations/:station_id/session`
Header: `x-api-key: <api_key da estação>`

Chamar ao ligar e a cada 30 segundos.

Sessão aberta → `200`:

```json
{
  "session_id": "sess-1732712345-ab12",
  "station_id": "tia-maq-01",
  "operation": "unir-ombro",
  "operator_id": "maria@exemplo.com",
  "op_id": "OP-4521",
  "tempo_padrao_s": 60,
  "tempo_referencia_s": 54,
  "estabelecimento_cnpj": "00.000.000/0000-00"
}
```

Sem sessão aberta → `204`, sem corpo.

- `tempo_padrao_s`: `Etapa.tempo_padrao` (minutos) convertido para segundos.
- `tempo_referencia_s`: tempo por peça da operadora naquela etapa, em segundos
  (`TempoReferencia.tempo_por_peca`; se vazio, `tempo_minutos / quantidade`).
- `0` significa "desconhecido". A placa usa o menor valor **válido** (> 0).
- `op_id` é `OP-<número>` porque a OP do Linha Tex usa chave numérica interna.

---

## 3. Envio de peça contada

`POST /cyclecount/webhook`
Header: `x-api-key: <api_key da estação>`

```json
{
  "type": "cycle",
  "event_id": "8f14e45d-ceea-467f-a8f5-1c2b3d4e5f60",
  "station_id": "tia-maq-01",
  "session_id": "sess-1732712345-ab12",
  "operation": "unir-ombro",
  "cycle_id": 17,
  "state": "CONFIRMED",
  "cycle_completed": true,
  "started_at": "2026-12-01T17:02:10Z",
  "ended_at": "2026-12-01T17:02:26Z",
  "confidence": 0.9,
  "duration_s": 15.8,
  "sewing_time_s": 15.8,
  "source": "sensor-vibracao",
  "ensaio": false,
  "estabelecimento_cnpj": "00.000.000/0000-00"
}
```

Não envie `operator_id` nem `op_id`. Se enviar, são ignorados: a sessão manda.

`201` quando a peça entra na produção:

```json
{ "message": "Ciclo processado e produção registrada.", "event_id": "...", "production_id": 1234 }
```

`200` quando o evento é válido mas não gera produção (estado intermediário, `ensaio`, `summary`).

`ensaio` é aceito e guardado no payload bruto, mas não altera a contagem nesta
versão. A produção só é criada com `state = "CONFIRMED"` e `cycle_completed = true`.

---

## 4. Desconto de retrabalho

Mesmo webhook, `type: "adjustment"`.

```json
{
  "type": "adjustment",
  "event_id": "c9f0f895-fb98-4b9f-8c3e-2a1b0c9d8e7f",
  "station_id": "tia-maq-01",
  "session_id": "sess-1732712345-ab12",
  "delta": -1,
  "reason": "retrabalho",
  "ref_cycle_id": 17,
  "at": "2026-12-01T17:05:00Z",
  "source": "sensor-vibracao",
  "estabelecimento_cnpj": "00.000.000/0000-00"
}
```

`201`:

```json
{
  "message": "Ajuste registrado.",
  "event_id": "c9f0f895-...",
  "delta": -1,
  "ref_cycle_id": 17,
  "production_id": 1240
}
```

- Só `delta: -1` é aceito nesta versão.
- `ref_cycle_id` é o `cycle_id` da sessão indicada.
- O ciclo original **não** é alterado nem apagado. O desconto é uma linha nova
  de produção (`tipoRegistro = "cyclecount_adjustment"`, quantidade `-1`), então
  o total do dia cai 1.

---

## 5. Códigos HTTP

| Código | `error` | Quando |
| --- | --- | --- |
| 200 | – | Evento aceito sem produção |
| 201 | – | Peça (ou ajuste) registrado |
| 204 | – | Estação sem sessão aberta |
| 400 | `MISSING_*` | Campo obrigatório ausente |
| 400 | `CNPJ_MISMATCH` | CNPJ do evento ≠ CNPJ da estação |
| 400 | `SESSION_NOT_ACTIVE` | Sessão encerrada (fora da janela de tolerância) |
| 400 | `STATION_ESTABLISHMENT_MISMATCH` | Estação de outro estabelecimento |
| 400 | `UNSUPPORTED_DELTA` | `delta` diferente de -1 |
| 400 | `NO_PRODUCTION` | Ciclo de referência sem produção |
| 400 | `INVALID_TIMESTAMP` | `started_at`/`ended_at`/`at` inválido |
| 401 | `INVALID_AUTH` | Chave ausente ou inválida |
| 403 | `STATION_INACTIVE` | Estação desativada |
| 403 | `STATION_KEY_MISMATCH` | Chave de outra estação |
| 404 | `STATION_NOT_FOUND` | Estação não cadastrada |
| 404 | `SESSION_NOT_FOUND` | `session_id` não existe |
| 404 | `REF_CYCLE_NOT_FOUND` | `ref_cycle_id` não existe na sessão |
| 409 | `STATION_SESSION_MISMATCH` | `session_id` de outra estação |
| 409 | `EVENT_ALREADY_PROCESSED` | `event_id` repetido |
| 409 | `PRODUCTION_SLOT_BUSY` | Rajada acima do limite de horários |
| 500 | `INTERNAL_ERROR` | Falha inesperada |

---

## 6. Regras que o firmware deve seguir

1. `event_id` é gerado na placa (UUID) e **nunca** reutilizado. É a chave de idempotência.
2. `cycle_id` reinicia em 1 em cada sessão. Nunca use `cycle_id` sozinho como identificador.
3. Todos os horários são UTC (ISO 8601 com `Z`).
4. Filas offline: reenvie na ordem. Repetir um `event_id` devolve `409` e não duplica produção.
   `409` é sucesso para a placa: remova o item da fila.
5. Eventos atrasados: um evento de sessão encerrada há menos de 24 h ainda é aceito
   (`CYCLECOUNT_EVENT_GRACE_MS`). A produção usa a data/hora real do `ended_at`.
6. Se a sessão mudar, eventos pendentes da sessão antiga devem ser enviados com o
   `session_id` **antigo**. O Linha Tex preserva esses eventos.
7. Consulte a sessão a cada 30 s e antes de enviar um lote grande.
8. Trate `204` como "sem sessão": não envie peças.

---

## 7. Exemplos

Consulta da sessão:

```bash
curl -s -i https://linhatex.com.br/cyclecount/stations/tia-maq-01/session \
  -H "x-api-key: stk_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
```

Peça contada:

```bash
curl -s -X POST https://linhatex.com.br/cyclecount/webhook \
  -H "Content-Type: application/json" \
  -H "x-api-key: stk_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" \
  -d '{
    "type": "cycle",
    "event_id": "8f14e45d-ceea-467f-a8f5-1c2b3d4e5f60",
    "station_id": "tia-maq-01",
    "session_id": "sess-1732712345-ab12",
    "operation": "unir-ombro",
    "cycle_id": 17,
    "state": "CONFIRMED",
    "cycle_completed": true,
    "started_at": "2026-12-01T17:02:10Z",
    "ended_at": "2026-12-01T17:02:26Z",
    "confidence": 0.9,
    "duration_s": 15.8,
    "sewing_time_s": 15.8,
    "source": "sensor-vibracao",
    "ensaio": false,
    "estabelecimento_cnpj": "00.000.000/0000-00"
  }'
```

Desconto de retrabalho:

```bash
curl -s -X POST https://linhatex.com.br/cyclecount/webhook \
  -H "Content-Type: application/json" \
  -H "x-api-key: stk_xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx" \
  -d '{
    "type": "adjustment",
    "event_id": "c9f0f895-fb98-4b9f-8c3e-2a1b0c9d8e7f",
    "station_id": "tia-maq-01",
    "session_id": "sess-1732712345-ab12",
    "delta": -1,
    "reason": "retrabalho",
    "ref_cycle_id": 17,
    "at": "2026-12-01T17:05:00Z",
    "source": "sensor-vibracao",
    "estabelecimento_cnpj": "00.000.000/0000-00"
  }'
```

---

## 8. Compatibilidade e limites conhecidos

- As câmeras continuam usando a chave global (`CYCLECOUNT_API_KEY`) e o formato
  antigo de eventos. Nada mudou para elas, inclusive o canal de eventos.
- A chave global continua válida no webhook; ela **não** é aceita na consulta de
  sessão da estação (a rota exige a chave da própria placa).
- Uma estação aceita somente uma sessão aberta. Abrir outra encerra a anterior
  (índice unique `CycleCountSession.activeStationKey` garante isso em corrida).
- `cycle_id` é gravado por sessão; a idempotência real é sempre o `event_id`.
- Não há comunicação do Linha Tex para a placa além da resposta HTTP e da consulta
  de sessão.
