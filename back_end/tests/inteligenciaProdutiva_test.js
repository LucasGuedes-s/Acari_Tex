// TESTE: Inteligência Produtiva (realocação inteligente)
// Execute com: node tests/inteligenciaProdutiva_test.js
//
// Cobre os cenários exigidos:
//  1. Realocação para o dia inteiro
//  2. Realocação até o fim do expediente
//  3. Realocação por tempo personalizado
//  4. Seleção manual de uma etapa
//  5. Identificação automática da etapa prioritária
//  6. Ausência de profissionais elegíveis
//  7. Profissional sem histórico suficiente
//  8. Horário de intervalo
//  9. Final do expediente
// 10. Duas fábricas diferentes
// 11. Realocação que piora a eficiência da origem
// 12. Realocação que não melhora a eficiência geral
//
// Não usa banco: o Prisma é substituído por um stub (o módulo importa
// PrismaClient no topo, como os demais services) e a análise roda sobre
// contextos montados em memória.

const prismaPath = require.resolve('@prisma/client')
require.cache[prismaPath] = {
  id: prismaPath,
  filename: prismaPath,
  loaded: true,
  children: [],
  paths: [],
  exports: {
    PrismaClient: function PrismaClientStub() {
      return {}
    },
  },
}

const service = require('../Services/inteligenciaProdutivaService')

let falhas = 0

for (const [eficienciaExata, faixa, prioridade] of [
  [60, 'baixa_eficiencia', true],
  [60.1, 'eficiencia_proxima', false],
  [75, 'eficiencia_proxima', false],
  [75.1, 'eficiencia_adequada', false],
  [90.8, 'eficiencia_adequada', false],
]) {
  const resultado = service.classificarEtapa({
    etapa: { producao: 10, registros: 1, eficienciaExata },
    demanda: { pendente: 20 },
  })
  igual(`Produção do dia a ${eficienciaExata}%`, resultado.classificacao, faixa)
  igual(`Prioridade a ${eficienciaExata}%`, resultado.podeSerPrioridade, prioridade)
}

function verificar(nome, condicao, detalhe = '') {
  if (!condicao) falhas++
  console.log(`${condicao ? '✔' : '✖'} ${nome}${condicao ? '' : ` | ${detalhe}`}`)
}

function igual(nome, obtido, esperado) {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado)
  verificar(
    nome,
    ok,
    `esperado: ${JSON.stringify(esperado)} | obtido: ${JSON.stringify(obtido)}`,
  )
}

// ══════════════════════════════════════════════════════════════════════════════
// FIXTURES
// ══════════════════════════════════════════════════════════════════════════════

const ETAPAS = {
  10: { id_da_funcao: 10, descricao: 'Costura', tempo_padrao: 0.5 },
  20: { id_da_funcao: 20, descricao: 'Fechar Lateral', tempo_padrao: 0.5 },
  30: { id_da_funcao: 30, descricao: 'Revisão', tempo_padrao: 0.5 },
}

const NOMES = {
  'joao@x.com': 'João',
  'ana@x.com': 'Ana',
  'maria@x.com': 'Maria',
  'carla@x.com': 'Carla',
}

const DIAS = [
  '2026-11-15',
  '2026-11-16',
  '2026-11-17',
  '2026-11-18',
  '2026-11-19',
  '2026-11-20',
  '2026-11-21',
]

let seq = 0

function producao({ email, etapa, quantidade, tempo, dia, hora, op = 100 }) {
  seq += 1
  const data = new Date(`${dia}T00:00:00.000Z`)
  return {
    id_da_producao: seq,
    id_funcionario: email,
    id_da_op: op,
    id_da_funcao: etapa,
    quantidade_pecas: quantidade,
    tempo_produzido: tempo,
    data_inicio: data,
    dataReferencia: data,
    hora_registro: hora,
    horaNumero: Number(hora.slice(0, 2)),
    tipoRegistro: 'principal',
    producao_funcionario: { email, nome: NOMES[email] || email, foto: null },
    producao_etapa: { ...ETAPAS[etapa] },
  }
}

/** Histórico de 7 dias com o MESMO padrão do dia-base (dados estáveis). */
function historicoCompleto(dias = DIAS, cnpj = '11111111000111') {
  const producoes = []

  for (const dia of dias) {
    // João: Revisão (30) cedo — 20 peças em 10 min → 100%
    producoes.push(producao({ email: 'joao@x.com', etapa: 30, quantidade: 20, tempo: 10, dia, hora: '07:00' }))
    producoes.push(producao({ email: 'joao@x.com', etapa: 30, quantidade: 20, tempo: 10, dia, hora: '07:15' }))
    producoes.push(producao({ email: 'joao@x.com', etapa: 30, quantidade: 20, tempo: 10, dia, hora: '07:30' }))

    // João: Fechar Lateral (20) mais tarde — 20 peças em 20 min → 50%
    producoes.push(producao({ email: 'joao@x.com', etapa: 20, quantidade: 20, tempo: 20, dia, hora: '09:00' }))
    producoes.push(producao({ email: 'joao@x.com', etapa: 20, quantidade: 20, tempo: 20, dia, hora: '10:00' }))
    producoes.push(producao({ email: 'joao@x.com', etapa: 20, quantidade: 20, tempo: 20, dia, hora: '11:00' }))

    // Ana: Fechar Lateral (20) — 10 peças em 20 min → 25%
    producoes.push(producao({ email: 'ana@x.com', etapa: 20, quantidade: 10, tempo: 20, dia, hora: '09:00' }))
    producoes.push(producao({ email: 'ana@x.com', etapa: 20, quantidade: 10, tempo: 20, dia, hora: '10:00' }))
    producoes.push(producao({ email: 'ana@x.com', etapa: 20, quantidade: 10, tempo: 20, dia, hora: '11:00' }))

    // Maria: Revisão (30) — 40 peças em 60 min → 33,3%
    producoes.push(producao({ email: 'maria@x.com', etapa: 30, quantidade: 40, tempo: 60, dia, hora: '07:00' }))

    // Carla: Costura (10) — 40 peças em 20 min → 100%
    producoes.push(producao({ email: 'carla@x.com', etapa: 10, quantidade: 40, tempo: 20, dia, hora: '08:00' }))
    producoes.push(producao({ email: 'carla@x.com', etapa: 10, quantidade: 40, tempo: 20, dia, hora: '09:00' }))
    producoes.push(producao({ email: 'carla@x.com', etapa: 10, quantidade: 40, tempo: 20, dia, hora: '10:00' }))
  }

  return montarContexto({ producoes, cnpj })
}

function montarContexto({ producoes, cnpj = '11111111000111', nome = 'Fábrica Teste', jornada = 600 }) {
  return {
    cnpj,
    estabelecimento: {
      cnpj,
      nome,
      tempo_de_producao: jornada,
      peca_final: null,
    },
    etapas: Object.values(ETAPAS),
    producoesHistorico: producoes,
    referencias: [],
    profissionaisCadastrados: [
      { email: 'joao@x.com', nome: 'João', foto: null, funcoes: 'Costura', status: 'ativo' },
      { email: 'ana@x.com', nome: 'Ana', foto: null, funcoes: 'Fechamento', status: 'ativo' },
      { email: 'maria@x.com', nome: 'Maria', foto: null, funcoes: 'Revisão', status: 'ativo' },
      { email: 'carla@x.com', nome: 'Carla', foto: null, funcoes: 'Costura', status: 'ativo' },
    ],
    opsAtivas: [
      {
        id_da_op: 100,
        descricao: 'Camiseta',
        quantidade_pecas: 1000,
        status: 'em_progresso',
        etapas: [
          { id_da_funcao: 10, quantidade_meta: 1000, status: 'pendente' },
          { id_da_funcao: 20, quantidade_meta: 1000, status: 'pendente' },
          { id_da_funcao: 30, quantidade_meta: 1000, status: 'pendente' },
        ],
      },
    ],
    diasHistorico: 7,
  }
}

// 14:30 em São Paulo (UTC-3)
const AGORA_14H30 = new Date('2026-11-21T17:30:00.000Z')
// 20:30 em São Paulo
const AGORA_20H30 = new Date('2026-11-21T23:30:00.000Z')

// ══════════════════════════════════════════════════════════════════════════════
// CENÁRIOS
// ══════════════════════════════════════════════════════════════════════════════

function testarPrevisaoPecas() {
  const etapas = [
    { idEtapa: 1, descricao: 'Corte', tempoPadrao: 1 },
    { idEtapa: 2, descricao: 'Revisão', tempoPadrao: 1 },
  ]
  const op = {
    id_da_op: 1, tempo_padrao: 1,
    etapas: [1, 2].map(id_da_funcao => ({ id_da_funcao, quantidade_meta: 500 })),
  }
  const registro = (dia, etapa, quantidade) => ({
    data_inicio: new Date(dia), id_da_op: 1, id_da_funcao: etapa, quantidade_pecas: quantidade,
  })
  const hoje = '2026-12-20'
  {
    const dia = '2026-12-24'
    const dados = {
      dia, hoje: dia, finais: new Map([[1, new Set([2])]]),
      historico: [
        registro('2026-11-19', 2, 5000), registro('2026-11-26', 2, 1000),
        registro('2026-12-03', 2, 1400), registro('2026-12-10', 2, 1600),
        registro('2026-12-17', 2, 500), registro('2026-12-17', 2, -500),
        registro('2026-12-17', 1, 300), registro('2026-12-23', 2, 900),
        registro(dia, 2, 250),
      ],
      realizadas: [registro(dia, 2, 250)],
    }
    const referencia = service.referenciaCapacidade(dados)
    igual('Quintas completas incluem a quinta zerada por estorno', referencia.media, 1000)
    igual('Realizado hoje fica fora da média', referencia.concluidas, 250)
    igual('Sem histórico de conclusões usa o roteiro', service.referenciaCapacidade({ ...dados, historico: [] }), null)
    const opcoes = {
      referencia: { ...referencia, equipeHabitual: 2 }, jornada: 480, periodo: 360,
      janela: { dentroDoExpediente: true, inicioTurno: 480, expedienteConhecido: true },
      agoraMinutos: 600, equipe: [{ minutos: 360 }, { minutos: 360 }],
    }
    const projetar = ajustes => service.projetarCapacidade({ ...opcoes, ...ajustes })
    igual('Projeção das seis horas restantes', projetar().futuras, 750)
    igual('Não estima novamente produção registrada', projetar().estimadas, 0)
    igual('Sem registros estima o tempo transcorrido', projetar({
      semRegistros: true, referencia: { ...referencia, concluidas: 0 },
    }).estimadas, 250)
    igual('Ausência reduz capacidade futura', projetar({ equipe: [{ minutos: 360 }] }).futuras, 375)
    igual('Período de duas horas', projetar({ periodo: 120 }).futuras, 250)
    const parada = { etapa: 'Coletiva', data_ocorrencia: new Date(dia + 'T10:00:00-03:00'), tempo_perda: 120 }
    igual('Paradas sobrepostas descontadas uma vez', projetar({ paradas: [parada, parada] }).futuras, 500)
  }
  function prever({ ativas = [op], realizadas = [], ...outros } = {}) {
    return service.prepararPrevisaoPecas({
      hoje, ativas, ordens: ativas, etapas, jornada: 480, periodo: 300, realizadas,
      demanda: service.calcularDemandaPorEtapa({ opsAtivas: ativas, producoesBase: realizadas }),
      historico: [],
      equipe: [{ id: 1, minutos: 300, ritmo: 1 }, { id: 2, minutos: 100, ritmo: 1 }],
      ...outros,
    })
  }

  {
    const p = prever()
    igual('Roteiro completo prevalece sobre tempo menor da OP', p.tempoMedio, 2)
    igual('Gargalo antes da transferência', p.antes, 100)
    igual('Reforço equilibra as etapas', p.estimar({ origem: 1, destino: 2, perda: 100, ganho: 100 }), 200)
    igual('Saída excessiva cria gargalo na origem', p.estimar({ origem: 1, destino: 2, perda: 250, ganho: 250 }), 50)
    igual('Sem histórico não inventa média', p.resumo.mediaDiaria, null)
  }

  {
    const p = prever({ ativas: [op, { ...op, id_da_op: 2, tempo_padrao: 4 }] })
    igual('Pondera tempos distintos das OPs', p.tempoMedio, 3)
    igual('Compartilha minutos entre OPs sem duplicar a equipe', p.antes, 100)
  }

  {
    const historico = [
      registro('2026-12-18', 1, 4000), registro('2026-12-18', 2, 120),
      registro('2026-12-19', 2, 200), registro(hoje, 2, 190),
    ]
    const p = prever({ historico, periodo: 240 })
    igual('Média considera apenas peças finalizadas em dias anteriores', p.resumo.mediaDiaria, 160)
    igual('Pico diário de peças prontas', p.resumo.picoDiario, 200)
    igual('Ajusta a média às horas disponíveis', p.antes, 80)
    const realizadas = [registro(hoje, 1, 190), registro(hoje, 2, 190)]
    igual('Pico limita a previsão', prever({ historico, realizadas }).antes, 200)
    igual('Pico não reduz o realizado', prever({ historico, realizadas: [registro(hoje, 2, 220)] }).antes, 220)
  }

  {
    const realizadas = [registro(hoje, 1, 500), registro(hoje, 2, 490)]
    igual('Limita entregas à meta', prever({ realizadas }).antes, 500)
    igual('Sem etapa final não estima entregas', prever({ ativas: [{ ...op, etapas: [op.etapas[0]] }] }).antes, null)
  }
}

function main() {
  testarPrevisaoPecas()
  {
    const registro = producao({
      email: 'joao@x.com', etapa: 10, quantidade: 120, tempo: 100, dia: DIAS[6], hora: '08:00',
    })
    const op = { id_da_op: 100, etapas: Object.values(ETAPAS) }
    const calcular = (ordens, producoesBase = [registro]) => service.calcularEstadoAtual({
      ordens, producoesBase, etapas: Object.values(ETAPAS), diaBase: DIAS[6],
    })
    const estado = calcular([op])
    igual('Capacidade inclui etapas ainda sem produção (60 / 1,5)', estado.capacidadeTotal, 40)
    igual('Tempo total da OP tem preferência', calcular([{ ...op, tempo_padrao: 2 }]).capacidadeTotal, 30)
    igual('Roteiro incompleto não gera capacidade fictícia',
      calcular([{ ...op, etapas: [...op.etapas, { id_da_funcao: 99 }] }]).capacidadeTotal, null)
    igual('Produtos diferentes usam seus próprios tempos',
      calcular([op, { id_da_op: 101, tempo_padrao: 3 }],
        [registro, { ...registro, id_da_op: 101 }]).capacidadeTotal, 60)
    const simular = (ritmoDestino, ajustes = {}) => service.simularRealocacao({
      estado,
      candidato: {
        funcionarioEmail: registro.id_funcionario,
        etapaOrigemId: 10, etapaDestinoId: 20, ritmoOrigem: 0.6, ritmoDestino, registrosDestino: 1,
      },
      duracaoMinutos: 150,
      ...ajustes,
    })
    igual('Capacidade inclui 40 peças realizadas e 60 projetadas', simular(0.6).antes.capacidade, 100)
    igual('Mesmo ritmo mantém a mesma capacidade nos dois cenários', simular(0.6).depois.capacidade, 100)
    igual('Ganho de 30 minutos produtivos equivale a 20 peças', simular(0.8).deltaCapacidade, 20)
    const previsaoPecas = {
      capacidade: { media: 1000, concluidas: 400, estimadas: 0, futuras: 600 },
      estimar: () => 100, antes: 100,
    }
    const hibrida = simular(0.8, { previsaoPecas })
    igual('Base histórica soma realizadas e futuras', hibrida.antes.capacidade, 1000)
    igual('Eficiência de 60% para 72% projeta 20% a mais', hibrida.depois.capacidade, 1200)
    igual('A nova base não muda a classificação', hibrida.score, simular(0.8).score)
    igual('Fluxo em queda bloqueia o ganho', simular(0.8, {
      previsaoPecas: { ...previsaoPecas, estimar: () => 80 },
    }).deltaCapacidade, 0)
    igual('Interrupção de origem pendente bloqueia o ganho', simular(0.8, {
      previsaoPecas, demandaOrigem: { pendente: 20 },
    }).deltaCapacidade, 0)
  }
  console.log('\n=== 1–5: JANELAS, ETAPA MANUAL E PRIORIDADE AUTOMÁTICA ===')

  const contexto = historicoCompleto()
  contexto.agora = AGORA_14H30
  {
    const dias = Array.from({ length: 21 }, (_, i) => '2026-11-' + String(i + 1).padStart(2, '0'))
    const ctx = historicoCompleto(dias)
    // Os 21 dias de treinamento já superam a meta padrão de 1.000 peças.
    ctx.opsAtivas[0].etapas.find(e => e.id_da_funcao === 20).quantidade_meta = 3000
    ctx.agora = AGORA_14H30
    for (const dia of dias.slice(0, -1)) {
      ctx.producoesHistorico.push(producao({
        email: 'maria@x.com', etapa: 20, quantidade: 40, tempo: 20, dia, hora: '10:00', op: 99,
      }))
    }
    for (const p of ctx.producoesHistorico) {
      if (p.data_inicio.getUTCDate() % 2 === 0) p.quantidade_pecas /= 2
    }
    const params = { etapaDestinoId: 20, modoTempo: 'personalizado', minutos: 60 }
    const base = service.analisarContexto(ctx, params)
    const perfis = service.calcularPerfisHistoricos({ producoes: ctx.producoesHistorico })
    ctx.modeloRitmo = require('../Services/modeloRitmo').treinar(perfis, '2026-11-21')
    const ml = service.analisarContexto(ctx, params)
    igual('ML: aplica modelo aprovado', ml.recomendacao?.metodoPrevisao, 'ridge')
    const previsao = ml.recomendacao
    const pessoa = ml.profissionaisElegiveis.find(p => p.funcionarioEmail === previsao.funcionarioEmail)
    for (const lado of ['Origem', 'Destino']) {
      const campo = 'eficienciaIndividualPrevista' + lado
      igual('ML: previsão individual usa ritmo da simulação na ' + lado,
        previsao[campo], Math.round(pessoa['ritmo' + lado] * 100 * 10) / 10)
      igual('ML: histórico preservado em ' + lado, previsao['eficiencia' + lado], pessoa['eficiencia' + lado])
      igual('Sem modelo: usa a média histórica em ' + lado, base.recomendacao[campo], base.recomendacao['eficiencia' + lado])
    }
    verificar('ML: justificativa informa a previsão individual', previsao.justificativa.includes(
      `${previsao.eficienciaIndividualPrevistaDestino}% no destino e ${previsao.eficienciaIndividualPrevistaOrigem}% na origem`))
    igual('ML: mantém eficiência medida', ml.resumo.eficienciaGeralAtual, base.resumo.eficienciaGeralAtual)
    verificar('ML: previsão altera peças adicionais', ml.recomendacao?.pecasAdicionaisDestino > base.recomendacao?.pecasAdicionaisDestino)
    ctx.modeloRitmo.ativo = false
    igual('ML: retorno ao cálculo original', service.analisarContexto(ctx, params).recomendacao, base.recomendacao)
  }
  // Maria já trabalhou em Fechar Lateral em outra OP, antes do dia-base.
  contexto.producoesHistorico.push(producao({
    email: 'maria@x.com', etapa: 20, quantidade: 40, tempo: 20, dia: DIAS[0], hora: '10:00', op: 99,
  }))

  {
    const [op] = contexto.opsAtivas
    const ctx = {
      ...contexto,
      opsAtivas: [
        { ...op, etapas: [op.etapas[0]] },
        { ...op, id_da_op: 101, status: 'nao_iniciado' },
        { ...op, id_da_op: 102, status: 'coleta' },
        { ...op, id_da_op: 103, status: 'finalizado' },
      ],
    }
    const r = service.analisarContexto(ctx)
    igual('Somente etapas de OP em andamento, mesmo com histórico', r.etapasPrioritarias.map(e => e.idEtapa).join(','), '10')
    const manual = service.analisarContexto(ctx, { etapaDestinoId: 20 })
    igual('Seleção manual não inclui etapa fora das OPs em andamento', manual.etapaPrioritaria, null)
    const vazio = service.analisarContexto({ ...ctx, opsAtivas: [] })
    igual('Sem OP em andamento a lista fica vazia', vazio.etapasPrioritarias.length, 0)
  }

  {
    const dia = '2026-11-22'
    const turno = { dias: [0], inicio: '07:00', fim: '17:00', emails: [] }
    const ctx = { ...contexto, agora: new Date(dia + 'T17:30:00Z'), turnos: [turno] }
    const params = { etapaDestinoId: 20, modoTempo: 'personalizado', minutos: 60 }
    const simular = extras => service.analisarContexto({ ...ctx, ...extras }, params)
    const semHoje = simular()
    igual('Recomenda pelo histórico sem produção no dia', semHoje.recomendacao?.funcionarioEmail, 'maria@x.com')
    igual('Última origem conhecida', semHoje.recomendacao?.etapaOrigemId, 30)
    igual('Não inventa presenças', semHoje.base.profissionaisPresentes, 0)
    igual('Não inventa minutos trabalhados', semHoje.resumo.tempoTrabalhadoTotal, 0)
    igual('Equipe prevista separada', semHoje.resumo.profissionaisAnalisados, 4)
    const antes = simular({ agora: new Date(dia + 'T08:00:00Z') })
    igual('Antes do turno considera a escala', antes.janela.inicioTurnoLabel, '07:00')
    igual('Antes do turno usa o histórico', antes.recomendacao?.funcionarioEmail, 'maria@x.com')
    const maria = 'maria@x.com'
    const alocacao = { funcionarioEmail: maria, id_da_op: 100, etapaId: 20, data: dia }
    const ocupada = { alocacoesDia: [alocacao] }
    igual('Alocação na mesma OP e etapa impede sugestão sem apontamento', simular(ocupada).recomendacao, null)
    const fila = service.analisarContexto({ ...ctx, ...ocupada }, { ...params, incluirFila: true })
    verificar('Fila não sugere o destino ocupado', ![fila.recomendacao, ...fila.outrasOportunidades]
      .some(r => r?.funcionarioEmail === maria && r.etapaDestinoId === 20))
    for (const outra of [{ id_da_op: 101 }, { etapaId: 30 }, { data: '2026-11-21' }]) {
      igual('Alocação distinta não bloqueia ' + JSON.stringify(outra),
        simular({ alocacoesDia: [{ ...alocacao, ...outra }] }).recomendacao?.funcionarioEmail, maria)
    }
    igual('Sessão aberta na OP de destino impede sugestão',
      simular({ sessoesAtivas: [{ operatorId: maria, opId: 100, operationId: 20 }] }).recomendacao, null)
    const falta = { data: dia, funcionarioId: maria, tipo: 'dia_inteiro' }
    igual('Falta impede sugestão', simular({ faltas: [falta] }).recomendacao, null)
    igual('Escala impede sugestão', simular({ turnos: [{ ...turno, emails: ['ana@x.com'] }] }).recomendacao, null)
    igual('Reserva impede sugestão', simular({ reservas: [{ funcionarioEmail: maria }] }).recomendacao, null)
    const parcial = simular({ faltas: [{ ...falta, tipo: 'parcial', horarioInicial: '14:50', horarioFinal: '16:00' }] })
    igual('Limita até o início da falta', parcial.profissionaisElegiveis[0]?.duracaoMinutos, 20)
    const atual = producao({ email: maria, etapa: 30, quantidade: 40, tempo: 60, dia, hora: '09:00' })
    const simultanea = producao({ email: maria, etapa: 20, quantidade: 10, tempo: 10, dia, hora: '09:00' })
    const dupla = simular({ producoesHistorico: [...ctx.producoesHistorico, simultanea, atual] })
    const semPecas = { ...simultanea, quantidade_pecas: 0 }
    igual('Apontamento sem peças na etapa de destino também bloqueia',
      simular({ producoesHistorico: [...ctx.producoesHistorico, semPecas] }).recomendacao, null)
    const anterior = { ...semPecas, hora_registro: '08:00', horaNumero: 8 }
    igual('Etapa anterior não bloqueia após mudança de horário',
      simular({ producoesHistorico: [...ctx.producoesHistorico, anterior, atual] }).recomendacao?.funcionarioEmail, maria)
    verificar('Preserva todas as etapas do horário mais recente', dupla.profissionaisDescartados.some(
      p => p.funcionarioEmail === maria && p.motivo === 'já está na etapa de destino'))
    const misto = simular({ producoesHistorico: [...ctx.producoesHistorico, atual] })
    igual('Mantém a origem do registro atual', misto.recomendacao?.etapaOrigemId, 30)
    igual('Mantém o restante da equipe na análise', misto.resumo.profissionaisAnalisados, 4)
    igual('Presença real no turno', misto.base.profissionaisPresentes, 1)
  }

  // 32h24 de trabalho no sábado. Os ritmos históricos de 50% diferem
  // dos 25% realizados, para detectar mistura nos dois cenários.
  {
    const equipe = [['maria@x.com', 30], ['ana@x.com', 20], ['joao@x.com', 10]]
    const registros = (dia, quantidade) => equipe.map(([email, etapa]) =>
      producao({ email, etapa, dia, quantidade, tempo: 648, hora: '17:48' }))
    const ctx = montarContexto({ jornada: 960, producoes: [
      producao({ email: 'maria@x.com', etapa: 20, dia: '2026-12-17', quantidade: 120, tempo: 60, hora: '08:00', op: 99 }),
      ...registros('2026-12-18', 972), ...registros('2026-12-19', 324),
    ] })
    ctx.opsAtivas[0].etapas = [{ id_da_funcao: 20, quantidade_meta: 5000 }]
    const turno = { dias: [0, 1, 6], inicio: '07:00', fim: '23:00' }
    const analisar = (hora, turnos = [turno]) => service.analisarContexto({
      ...ctx, agora: new Date(hora + ':00-03:00'), turnos,
    }, { etapaDestinoId: 20 })
    const atual = analisar('2026-12-19T18:00')
    igual('Expediente aberto: soma 32h24 realizadas', atual.base.minutosRealizadosNaSimulacao, 1944)
    igual('Expediente aberto: projeta 5h por pessoa', atual.recomendacao?.minutosProjetadosEquipe, 900)
    igual('Expediente aberto: eficiência sem transferência', atual.recomendacao?.antes.eficienciaGeral, 32.9)
    igual('Expediente aberto: eficiência com transferência', atual.recomendacao?.depois.eficienciaGeral, 38.2)
    const fechado = analisar('2026-12-19T23:00')
    igual('Encerramento: mantém 32h24 no cartão realizado', fechado.resumo.tempoTrabalhadoTotal, 1944)
    igual('Encerramento: mantém eficiência realizada separada', fechado.resumo.eficienciaGeralAtual, 25)
    for (const [nome, r, dia] of [
      ['Fechamento', fechado, '2026-12-20'],
      ['Antes da abertura', analisar('2026-12-20T06:59'), '2026-12-20'],
      ['Domingo sem expediente', analisar('2026-12-20T12:00', [{ ...turno, dias: [1, 6] }]), '2026-12-21'],
    ]) {
      igual(nome + ': próximo expediente', r.janela.diaConsiderado, dia)
      igual(nome + ': exclui minutos anteriores', r.base.minutosRealizadosNaSimulacao, 0)
      igual(nome + ': 16h previstas por pessoa', r.recomendacao?.minutosProjetadosEquipe, 2880)
      igual(nome + ': sem realocação', r.recomendacao?.antes.eficienciaGeral, 50)
      igual(nome + ': com realocação', r.recomendacao?.depois.eficienciaGeral, 66.7)
      igual(nome + ': preserva saldo acumulado da OP', r.etapaPrioritaria?.metaPendente, 3704)
    }
    const segundo = analisar('2026-12-19T19:00', [
      { ...turno, fim: '18:00' }, { ...turno, inicio: '19:00' },
    ])
    igual('Segundo turno: reinicia minutos no mesmo dia', segundo.base.minutosRealizadosNaSimulacao, 0)
    igual('Segundo turno: não confirma presença pelo turno anterior', segundo.base.profissionaisPresentes, 0)
    igual('Segundo turno: usa só as quatro horas seguintes', segundo.recomendacao?.minutosProjetadosEquipe, 720)
  }

  // ── 1. Dia inteiro ──
  {
    const r = service.analisarContexto(contexto, { modoTempo: 'dia_inteiro' })
    igual('1: base do dia é hoje', r.base.baseCalculo, 'hoje')
    verificar('1: janela calculada', r.janela.duracaoDisponivelMin > 0, JSON.stringify(r.janela))
    verificar(
      '1: dia inteiro usa a jornada do estabelecimento como solicitação',
      r.janela.duracaoSolicitadaMin === 600,
      `obtido ${r.janela.duracaoSolicitadaMin}`,
    )
    verificar(
      '1: duração efetiva nunca ultrapassa o fim do expediente',
      r.janela.duracaoDisponivelMin <= r.janela.restanteTurnoMin,
      `disponível=${r.janela.duracaoDisponivelMin} restante=${r.janela.restanteTurnoMin}`,
    )
    verificar(
      '1: recomendação existe no dia inteiro',
      !!r.recomendacao,
      r.mensagem || 'sem recomendação',
    )
  }

  // ── 2. Até o fim do expediente ──
  {
    const r = service.analisarContexto(contexto, { modoTempo: 'restante' })
    // turno 07:00 → 17:00 (600 min); agora 14:30 → 150 min restantes
    igual('2: restante do expediente = 150 min', r.janela.restanteTurnoMin, 150)
    igual('2: duração solicitada = restante', r.janela.duracaoSolicitadaMin, 150)
    igual('2: turno termina às 17:00', r.janela.fimTurnoLabel, '17:00')
    verificar('2: duração recomendada ≤ restante', (r.recomendacao?.duracaoMinutos || 0) <= 150)
  }

  // ── 3. Tempo personalizado ──
  {
    const r = service.analisarContexto(contexto, { modoTempo: 'personalizado', minutos: 60 })
    igual('3: duração recomendada = 60 min', r.recomendacao?.duracaoMinutos, 60)
    igual('3: modo registrado', r.parametros.modoTempo, 'personalizado')
    const simular = (minutos, intervaloMinutos = 0) => service.analisarContexto(contexto, {
      modoTempo: 'personalizado', minutos, intervaloMinutos, duracaoFixa: true,
    })
    for (const minutos of [30, 60, 120, 180]) {
      const fixa = simular(minutos)
      igual('Atalho respeita ' + minutos + ' minutos', fixa.recomendacao?.duracaoMinutos, minutos)
      igual('Indicador acompanha o atalho', fixa.resumo.duracaoRecomendadaMin, minutos)
    }
    for (const [minutos, pausa] of [[30, 10], [60, 15], [120, 30]]) {
      const liquido = minutos - pausa
      const fixa = simular(minutos, pausa)
      const referencia = simular(liquido)
      igual('Mantém o atalho selecionado', fixa.parametros.minutos, minutos)
      igual('Realocação usa minutos produtivos', fixa.recomendacao?.duracaoMinutos, liquido)
      igual('Indicador desconta a pausa uma vez', fixa.resumo.duracaoRecomendadaMin, liquido)
      igual('Demanda desconta a pausa', fixa.demandaDestino?.periodoMinutos, liquido)
      igual('Produção da equipe equivale ao período líquido', fixa.demandaDestino?.pecasEquipe, referencia.demandaDestino?.pecasEquipe)
      igual('Eficiência equivale ao período líquido', fixa.resumo.eficienciaGeralEstimada, referencia.resumo.eficienciaGeralEstimada)
    }
    for (const pausa of [30, 45]) {
      const semTempo = simular(30, pausa)
      verificar('Sem recomendação quando a pausa ocupa todo o período', !semTempo.recomendacao && semTempo.janela.duracaoDisponivelMin === 0)
    }
    const fimTurno = { ...contexto, agora: new Date('2026-11-21T16:29:00-03:00') }
    for (const minutos of [60, 120]) {
      const longa = service.analisarContexto(fimTurno, { modoTempo: 'personalizado', minutos, duracaoFixa: true })
      igual('Preserva os 31 minutos reais', longa.janela.duracaoDisponivelMin, 31)
      igual('Projeta o período completo', longa.recomendacao?.duracaoMinutos, minutos)
      igual('Usa o período na demanda', longa.demandaDestino?.periodoMinutos, minutos)
      verificar('Explica o limite de confirmação', longa.recomendacao?.avisoSimulacao.includes('31min'))
      verificar('Exibe comparação e projeção', longa.comparativo.length > 1 && longa.resumo.eficienciaGeralEstimada != null)
    }
    verificar('Automático preserva o expediente', service.analisarContexto(fimTurno).recomendacao?.duracaoMinutos <= 31)
  }

  // ── 4. Etapa manual ──
  {
    const r = service.analisarContexto(contexto, {
      modoTempo: 'restante',
      etapaDestinoId: 20,
    })
    igual('4: etapa prioritária = etapa selecionada', r.etapaPrioritaria?.idEtapa, 20)
    verificar(
      '4: ninguém é realocado para a própria etapa',
      (r.profissionaisElegiveis || []).every(p => p.etapaOrigemId !== 20),
    )
  }

  // ── 5. Etapa prioritária automática ──
  {
    const r = service.analisarContexto(contexto, { modoTempo: 'restante' })

    const porEficiencia = [...r.etapasPrioritarias].sort(
      (a, b) => a.eficienciaAtual - b.eficienciaAtual,
    )[0]

    igual(
      '5: prioridade automática = etapa de menor eficiência',
      r.etapaPrioritaria?.idEtapa,
      porEficiencia.idEtapa,
    )

    verificar(
      '5: prioridade NÃO é a etapa de maior volume (Costura tem 120 peças/dia)',
      r.etapaPrioritaria?.descricao !== 'Costura',
      `obtido ${r.etapaPrioritaria?.descricao}`,
    )

    igual(
      '5: prioridade aplicada ao destino',
      r.recomendacao?.etapaDestinoId,
      r.etapaPrioritaria?.idEtapa,
    )
    igual('5: experiência de Maria em outra OP permite recomendação automática',
      r.recomendacao?.funcionarioEmail, 'maria@x.com')
  }

  {
    const params = { modoTempo: 'restante', incluirFila: true }
    const r = service.analisarContexto(contexto, params)
    const fila = [r.recomendacao, ...r.outrasOportunidades]
    igual('Fila: ordena por benefício entre destinos', fila.map(s => s.etapaDestinoId).join(','), '30,20')
    for (const etapa of r.etapasPrioritarias.filter(e => e.podeSerPrioridade)) {
      igual('Fila: situação do destino ' + etapa.idEtapa, etapa.situacaoRealocacao,
        { status: 'disponivel', quantidade: fila.filter(s => s.etapaDestinoId === etapa.idEtapa).length })
    }
    const alternativa = fila[1]
    verificar('Fila: justificativa e comparativo próprios', alternativa.justificativa.includes(alternativa.funcionario)
      && alternativa.comparativo[0].diferencaPp === alternativa.deltaGeralPp)
    verificar('Fila: equipe do destino alternativo', r.destinosFila[20].profissionaisElegiveis
      .some(p => p.funcionarioEmail === alternativa.funcionarioEmail))
    const manual = service.analisarContexto(contexto, { ...params, etapaDestinoId: 20 })
    igual('Fila: respeita destino manual', manual.recomendacao.etapaDestinoId, 20)
    igual('Fila: sem outras etapas no modo manual', manual.outrasOportunidades.length, 0)
    igual('Fila: a tabela preserva o outro gargalo no modo manual',
      manual.etapasPrioritarias.find(e => e.idEtapa === 30).situacaoRealocacao.quantidade, 1)
    const adequada = service.analisarContexto(contexto, { ...params, etapaDestinoId: 10 })
    igual('Fila: não recomenda destino com eficiência adequada', adequada.recomendacao, null)
    const reservas = [{ funcionarioEmail: fila[0].funcionarioEmail }]
    const nova = service.analisarContexto({ ...contexto, reservas }, params)
    verificar('Fila: exclui pessoa reservada', [nova.recomendacao, ...nova.outrasOportunidades]
      .every(s => s.funcionarioEmail !== reservas[0].funcionarioEmail))
    const repetida = { ...alternativa, duracaoMinutos: 5, score: alternativa.score - 1 }
    const unica = service.gerarRecomendacao({ simulacoes: [repetida, alternativa] })
    igual('Fila: não repete o trajeto com outra duração', unica.outrasOportunidades.length, 0)
    igual('Fila: mantém a duração de melhor resultado', unica.recomendacao.duracaoMinutos, alternativa.duracaoMinutos)
  }

  // Uma decisão em andamento não muda a seleção na simulação.
  {
    const funcionariosRealocados = new Set(['maria@x.com', 'joao@x.com'])
    for (const [etapaDestinoId, email] of [[null, 'maria@x.com'], [30, 'joao@x.com']]) {
      const r = service.analisarContexto({ ...contexto, funcionariosRealocados }, { etapaDestinoId })
      igual('5b: profissional em realocação pode ser recomendado', r.recomendacao?.funcionarioEmail, email)
      verificar('5b: mantém o profissional entre os elegíveis',
        r.profissionaisElegiveis.some(p => p.funcionarioEmail === email))
    }
  }

  // Maria termina o dia em Revisão. João passou por lá, mas já mudou de etapa.
  {
    const [op] = contexto.opsAtivas
    const destino = { ...op, etapas: op.etapas.filter(e => e.id_da_funcao !== 30) }
    const origem = id => ({
      id_da_op: id, status: 'em_progresso', etapas: [{ id_da_funcao: 30, quantidade_meta: 400 }],
    })
    const saldo = (id, quantidade) => ({ id_da_op: id, id_da_funcao: 30, quantidade_pecas: quantidade })
    function recomendar(status, ordens, acumulados) {
      const ctx = {
        ...contexto,
        opsAtivas: [destino, ...ordens],
        producaoAcumulada: acumulados,
        producoesHistorico: contexto.producoesHistorico.map(p => p.id_funcionario === 'maria@x.com' && p.id_da_funcao === 30
          ? { ...p, id_da_op: 101, producao_peca: { status } }
          : p),
      }
      return service.analisarContexto(ctx, { etapaDestinoId: 20 }).recomendacao
    }

    const finalizada = recomendar('finalizado', [], [])
    igual('5c: OP finalizada sem saldo não gera risco', finalizada?.riscoGargalo, false)
    verificar('5c: explica possível disponibilidade', /OP 101 foi finalizada/.test(finalizada?.disponibilidadeOrigem))
    verificar('5c: justificativa não contradiz aviso', !/gargalo/i.test(finalizada?.justificativa))

    const unica = recomendar('em_progresso', [origem(101)], [saldo(101, 350)])
    verificar('5c: alerta para única pessoa na etapa', /única pessoa/.test(unica?.alertaOrigem))
    verificar('5c: saldo acumulado da etapa', /50 peças pendentes/.test(unica?.alertaOrigem))

    const outras = recomendar('finalizado', [origem(102), origem(103)], [saldo(102, 410), saldo(103, 390)])
    verificar('5c: outra OP exige cobertura mesmo após encerramento da última', /finalizada.*10 peças pendentes/.test(outras?.alertaOrigem))
    igual('5c: mantém risco na justificativa', outras?.riscoGargalo, true)

    const concluida = recomendar('em_progresso', [origem(101)], [saldo(101, 400)])
    igual('5c: meta atingida sem alerta de gargalo', concluida?.alertaOrigem, null)
    verificar('5c: informa meta atingida', /meta.*atingida/.test(concluida?.disponibilidadeOrigem))

    const estorno = recomendar('em_progresso', [origem(101)], [saldo(101, 400), saldo(101, -1)])
    verificar('5c: estorno reabre saldo', /1 peça pendente/.test(estorno?.alertaOrigem))
  }

  console.log('\n=== 6–9: RESTRIÇÕES E HORÁRIOS ===')

  // ── 6. Ausência de profissionais elegíveis ──
  {
    const producoes = []
    for (const dia of DIAS) {
      producoes.push(producao({ email: 'maria@x.com', etapa: 30, quantidade: 40, tempo: 60, dia, hora: '07:00' }))
    }
    const ctx = montarContexto({ producoes })
    ctx.agora = AGORA_14H30

    // Força a etapa de destino = 30 (a única com produção) → todos já estão nela.
    const r = service.analisarContexto(ctx, { modoTempo: 'restante', etapaDestinoId: 30 })
    igual('6: nenhum elegível', r.profissionaisElegiveis.length, 0)
    verificar('6: explicação local omite o dia-base e mostra a equipe no destino',
      r.explicacaoLocal.equipe.includes('1 já trabalha nela') && !r.explicacaoLocal.equipe.includes('dia-base'))
    producoes.push(producao({ email: 'ana@x.com', etapa: 20, quantidade: 10, tempo: 20, dia: DIAS.at(-1), hora: '08:00' }))
    const segunda = service.analisarContexto(ctx, { etapaDestinoId: 30 })
    verificar('6: explica a falta de experiência e a alocação com concordância no singular',
      segunda.explicacaoLocal.equipe.includes('1 dos 2 profissionais analisados não tem histórico nessa etapa e o outro já trabalha nela'))
    verificar(
      '6: explica o motivo em vez de inventar recomendação',
      !r.recomendacao && /Nenhum profissional elegível/i.test(r.mensagem),
      r.mensagem,
    )
  }

  // ── 7. Profissional sem histórico no destino ──
  {
    const r = service.analisarContexto(contexto, {
      modoTempo: 'restante',
      etapaDestinoId: 30,
    })
    const ana = r.profissionaisDescartados.find(p => p.funcionarioEmail === 'ana@x.com')
    verificar('7: Ana descartada por falta de experiência em Revisão', /etapa de destino/.test(ana?.motivo))
    igual('7: apenas João é elegível', r.profissionaisElegiveis.length, 1)
    igual('7: seleção manual recomenda João', r.recomendacao?.funcionarioEmail, 'joao@x.com')
    igual('7: ninguém sem histórico aparece nas alternativas', r.outrasOportunidades.length, 0)
    const joao = r.profissionaisElegiveis.find(p => p.funcionarioEmail === 'joao@x.com')
    igual('7: João tem histórico no destino', joao?.semHistoricoDestino, false)
    verificar('7: confiança do João não é baixa', joao?.confianca !== 'baixa')
  }

  {
    const ctx = historicoCompleto()
    ctx.agora = AGORA_14H30
    ctx.producoesHistorico.push(producao({
      email: 'maria@x.com', etapa: 20, quantidade: 0, tempo: 60, dia: DIAS[0], hora: '10:00',
    }))
    for (const etapaDestinoId of [null, 20]) {
      const r = service.analisarContexto(ctx, { etapaDestinoId })
      igual('7b: destino é Fechar Lateral', r.etapaPrioritaria?.idEtapa, 20)
      igual('7b: apontamento zerado não comprova experiência', r.profissionaisElegiveis.length, 0)
      igual('7b: sem experiência não há recomendação', r.recomendacao, null)
      igual('7b: sem experiência não há alternativas', r.outrasOportunidades.length, 0)
    }
  }

  {
    const ctx = historicoCompleto()
    ctx.agora = AGORA_14H30
    const antigo = producao({
      email: 'maria@x.com', etapa: 20, quantidade: 60, tempo: 60,
      dia: '2026-09-22', hora: '10:00', op: 99,
    })
    ctx.producoesAnteriores = [antigo]
    for (const etapaDestinoId of [null, 20]) {
      const r = service.analisarContexto(ctx, { etapaDestinoId })
      igual('7c: experiência de 60 dias permite recomendar Maria', r.recomendacao?.funcionarioEmail, 'maria@x.com')
      igual('7c: usa o histórico individual', r.profissionaisElegiveis[0]?.registrosDestino, 1)
      igual('7c: mantém eficiência atual', r.resumo.eficienciaGeralAtual,
        service.analisarContexto(contexto, { etapaDestinoId }).resumo.eficienciaGeralAtual)
    }
    const recente = service.analisarContexto({ ...contexto, producoesAnteriores: [antigo] }, { etapaDestinoId: 20 })
    igual('7c: histórico recente tem preferência', recente.profissionaisElegiveis[0]?.registrosDestino, 1)
    ctx.producoesAnteriores = [{ ...antigo, quantidade_pecas: 0 }]
    igual('7c: produção antiga zerada não habilita', service.analisarContexto(ctx, { etapaDestinoId: 20 }).recomendacao, null)
  }

  // ── 8. Horário de intervalo ──
  {
    const semIntervalo = service.analisarContexto(contexto, { modoTempo: 'restante' })
    const comIntervalo = service.analisarContexto(contexto, {
      modoTempo: 'restante',
      intervaloMinutos: 30,
    })
    igual(
      '8: intervalo reduz a janela disponível',
      comIntervalo.janela.duracaoDisponivelMin,
      semIntervalo.janela.duracaoDisponivelMin - 30,
    )
  }

  // ── 9. Fora do expediente (fábrica fechada) → PREVISÃO ──
  {
    const ctx = { ...contexto, agora: AGORA_20H30 }
    const r = service.analisarContexto(ctx, { modoTempo: 'restante' })

    igual('9: fora do expediente sinalizado', r.janela.foraDoExpediente, true)
    igual('9: dentroDoExpediente = false', r.janela.dentroDoExpediente, false)
    verificar(
      '9: aviso de previsão visível',
      /Fora do horário de expediente/i.test(r.janela.previsao?.aviso || ''),
      r.janela.previsao?.aviso,
    )
    igual('9: previsão aponta o próximo expediente', r.janela.diaConsiderado, '2026-11-22')
    igual('9: próximo expediente abre 07:00', r.janela.inicioTurnoLabel, '07:00')
    igual('9: até o fim do expediente = turno inteiro do próximo dia', r.janela.duracaoDisponivelMin, 600)
    igual('9: equipe cobre o saldo no próximo turno', r.demandaDestino.pecasEquipe, 900)
    igual('9: sem reforço desnecessário', r.recomendacao, null)
    verificar('9: explica a cobertura ao gestor', /900 peças.*370 peças/.test(r.mensagem), r.mensagem)
    const comSaldo = service.analisarContexto({ ...ctx, producaoAcumulada: [] }, { modoTempo: 'restante' })
    verificar('9: recomenda fora do expediente se falta capacidade', !!comSaldo.recomendacao, comSaldo.mensagem)
    igual('9: hierarquia marca previsão', r.previsao.foraDoExpediente, true)
    igual('9: não há produção realizada na previsão', r.resumo.hierarquiaAnalise.producaoRealizada, false)
  }

  // ── 9b. Análise DURANTE o expediente ──
  {
    const r = service.analisarContexto(contexto, { modoTempo: 'restante' })
    igual('9b: dentroDoExpediente = true', r.janela.dentroDoExpediente, true)
    igual('9b: foraDoExpediente = false', r.janela.foraDoExpediente, false)
    igual('9b: sem aviso de previsão', r.janela.previsao.aviso, null)
    igual('9b: dia considerado é hoje', r.janela.diaConsiderado, '2026-11-21')
    igual('9b: expediente conhecido pelo histórico', r.expediente.conhecido, true)
  }

  // ── 9c. Período personalizado que ultrapassa o expediente ──
  {
    const dentro = service.analisarContexto(contexto, {
      modoTempo: 'personalizado',
      minutos: 600,
    })
    igual('9c: personalizado é limitado ao restante do turno', dentro.janela.duracaoDisponivelMin, 150)
    igual('9c: limite sinalizado', dentro.janela.limitadaPeloExpediente, true)

    const fora = service.analisarContexto(
      { ...contexto, agora: AGORA_20H30 },
      { modoTempo: 'personalizado', minutos: 900, intervaloMinutos: 60 },
    )
    igual('9c: fora do expediente respeita jornada do próximo turno', fora.janela.duracaoDisponivelMin, 540)
    igual('9c: intervalo descontado do turno previsto', fora.janela.intervaloMinutos, 60)
    verificar(
      '9c: aviso cita o intervalo',
      /intervalo/i.test(fora.janela.previsao?.aviso || ''),
      fora.janela.previsao?.aviso,
    )
  }

  // ── 9d. Fim de semana sem expediente cadastrado no histórico ──
  {
    seq = 30000
    const semDomingo = DIAS.filter(dia => dia !== '2026-11-15')
    const ctx = historicoCompleto(semDomingo)
    ctx.agora = AGORA_20H30

    const r = service.analisarContexto(ctx, { modoTempo: 'restante' })
    igual('9d: domingo sem histórico é pulado', r.janela.diaConsiderado, '2026-11-23')
    igual('9d: previsão avança 2 dias (segunda)', r.janela.diasAdiante, 2)
    verificar(
      '9d: não presume produção no domingo',
      r.janela.diaConsiderado !== '2026-11-22',
      `obtido ${r.janela.diaConsiderado}`,
    )
  }

  console.log('\n=== 9e–9g: CLASSIFICAÇÃO DAS ETAPAS (evidência, não volume) ===')

  // ── 9e. Etapa com produção e baixa eficiência comprovada ──
  {
    const r = service.analisarContexto(contexto, { modoTempo: 'restante' })
    const etapa20 = r.etapasPrioritarias.find(e => e.idEtapa === 20)

    igual('9e: etapa 20 classificada como baixa eficiência', etapa20?.classificacao, 'baixa_eficiencia')
    igual('9e: etapa 20 pode ser prioridade', etapa20?.podeSerPrioridade, true)
    igual('9e: etapa 20 é a prioridade', r.etapaPrioritaria?.idEtapa, 20)
    igual('9e: status da prioridade = definida', r.prioridadeStatus.status, 'definida')
    verificar('9e: recomendação gerada', !!r.recomendacao, r.mensagem)
  }

  // ── 9f. Etapa com produção e eficiência adequada ──
  {
    const r = service.analisarContexto(contexto, { modoTempo: 'restante' })
    const etapa10 = r.etapasPrioritarias.find(e => e.idEtapa === 10)

    igual('9f: etapa 10 classificada como adequada', etapa10?.classificacao, 'eficiencia_adequada')
    igual('9f: etapa 10 não pode ser prioridade', etapa10?.podeSerPrioridade, false)
    verificar('9f: lacuna da etapa 10 < 3 p.p.', etapa10?.lacunaEficienciaPp < 3, `${etapa10?.lacunaEficienciaPp}`)
  }

  // ── 9g. OP com várias etapas SEM produção ──
  {
    seq = 40000
    const producoes = []
    for (const dia of DIAS) {
      // Só a Costura (10) aponta, a 100%. As etapas 20 e 30 da MESMA OP não
      // têm nenhum apontamento — e não podem virar prioridade por isso.
      producoes.push(producao({ email: 'carla@x.com', etapa: 10, quantidade: 40, tempo: 20, dia, hora: '08:00' }))
      producoes.push(producao({ email: 'carla@x.com', etapa: 10, quantidade: 40, tempo: 20, dia, hora: '09:00' }))
      producoes.push(producao({ email: 'carla@x.com', etapa: 10, quantidade: 40, tempo: 20, dia, hora: '10:00' }))
    }

    const ctx = montarContexto({ producoes })
    ctx.agora = AGORA_14H30

    const r = service.analisarContexto(ctx, { modoTempo: 'restante' })
    const semProducao = r.etapasPrioritarias.filter(e => e.classificacao === 'sem_producao')

    igual('9g: nenhuma etapa prioritária escolhida por ausência', r.etapaPrioritaria, null)
    verificar('9g: etapas sem produção listadas', semProducao.length >= 2, `${semProducao.length}`)
    verificar(
      '9g: etapas sem produção têm demanda pendente',
      semProducao.every(e => e.metaPendente > 0),
      JSON.stringify(semProducao.map(e => [e.idEtapa, e.metaPendente])),
    )
    verificar(
      '9g: ausência de produção não é prioridade',
      semProducao.every(e => e.podeSerPrioridade === false),
    )
    verificar(
      '9g: nenhuma etapa sem produção é recomendada',
      !r.recomendacao && r.profissionaisElegiveis.length === 0,
      r.mensagem,
    )
    igual(
      '9g: mensagem de ausência de necessidade relevante',
      r.prioridadeStatus.status,
      'sem_necessidade_relevante',
    )
    verificar(
      '9g: explica a ausência de prioridade',
      /Nenhuma etapa apresenta necessidade relevante/i.test(r.mensagem),
      r.mensagem,
    )
  }

  // ── 9h. Nenhuma etapa com dados suficientes para definir prioridade ──
  {
    const prioridades = service.identificarEtapaPrioritaria({
      estado: {
        todasEtapas: [
          {
            idEtapa: 1,
            descricao: 'Sem apontamento',
            producao: 0,
            eficiencia: 0,
            eficienciaExata: 0,
            registros: 0,
            profissionais: 0,
            ritmo: 0,
            tempoPadrao: 0.5,
            tempoTrabalhado: 0,
          },
        ],
      },
      demanda: new Map([[1, { meta: 200, pendente: 200, produzido: 0, ops: [] }]]),
      restanteTurnoMin: 300,
      perfis: { porEtapa: new Map() },
    })

    igual('9h: prioridade nula sem dados', prioridades.prioridade, null)
    igual('9h: status sem dados suficientes', prioridades.status, 'sem_dados_suficientes')
    verificar(
      '9h: mensagem orienta o gestor',
      /Não foi possível identificar uma etapa prioritária/i.test(prioridades.mensagem),
      prioridades.mensagem,
    )
    igual('9h: etapa sem produção não pode ser prioridade', prioridades.etapas[0].podeSerPrioridade, false)
  }

  // ── 9i. Etapa sem produção hoje, mas com demanda pendente e histórico ──
  {
    seq = 50000
    const producoes = []
    for (const dia of DIAS) {
      producoes.push(producao({ email: 'carla@x.com', etapa: 10, quantidade: 40, tempo: 20, dia, hora: '08:00' }))
      producoes.push(producao({ email: 'carla@x.com', etapa: 10, quantidade: 40, tempo: 20, dia, hora: '09:00' }))
      // Ana na etapa 20: baixa eficiência comprovada no dia-base.
      producoes.push(producao({ email: 'ana@x.com', etapa: 20, quantidade: 10, tempo: 20, dia, hora: '10:00' }))

      // Histórico confiável da etapa 30, mas NADA no dia-base (20 e 21).
      if (dia <= '2026-11-19') {
        producoes.push(producao({ email: 'maria@x.com', etapa: 30, quantidade: 40, tempo: 60, dia, hora: '11:00' }))
        producoes.push(producao({ email: 'maria@x.com', etapa: 30, quantidade: 40, tempo: 60, dia, hora: '12:00' }))
      }
    }

    const ctx = montarContexto({ producoes })
    ctx.agora = AGORA_14H30

    const r = service.analisarContexto(ctx, { modoTempo: 'restante' })
    const etapa30 = r.etapasPrioritarias.find(e => e.idEtapa === 30)

    igual('9i: sem produção hoje', etapa30.temProducaoNoDia, false)
    igual('9i: produção acumulada', etapa30.producao, 400)
    igual('9i: saldo acumulado', etapa30.metaPendente, 600)
    igual('9i: eficiência acumulada', etapa30.eficienciaAtual, 33.3)
    igual('9i: baixa eficiência com saldo permite prioridade', etapa30.podeSerPrioridade, true)
  }

  // Uma OP nova com meta superada não apaga o gargalo de outra OP.
  {
    const antiga = producao({ email: 'ana@x.com', etapa: 20, quantidade: 10, tempo: 20, dia: '2026-09-01', hora: '08:00' })
    const nova = producao({ email: 'carla@x.com', etapa: 10, quantidade: 12, tempo: 60, dia: '2026-11-21', hora: '09:00', op: 101 })
    const ctx = montarContexto({ producoes: [nova, { ...antiga, id_da_op: 102, quantidade_pecas: 300, data_inicio: nova.data_inicio }] })
    ctx.agora = AGORA_14H30
    ctx.producoesAtivasAnteriores = [antiga]
    ctx.opsAtivas[0].etapas = [{ id_da_funcao: 20, quantidade_meta: 100 }]
    ctx.opsAtivas.push({ id_da_op: 101, status: 'em_progresso', etapas: [{ id_da_funcao: 10, quantidade_meta: 10 }] })
    const r = service.analisarContexto(ctx)
    igual('9j: prioridade anterior à janela histórica', r.etapaPrioritaria?.idEtapa, 20)
    igual('9j: exclui OP encerrada da mesma etapa', r.etapaPrioritaria?.metaPendente, 90)
    igual('9j: OP nova sem saldo', r.etapasPrioritarias.find(e => e.idEtapa === 10).metaPendente, 0)
    const semHoje = service.analisarContexto({ ...ctx, producoesHistorico: [] }, { incluirFila: true })
    igual('9j: gargalo acumulado sem equipe elegível', semHoje.etapaPrioritaria.situacaoRealocacao,
      { status: 'sem_elegiveis', quantidade: 0 })
    igual('9j: mantém alerta sem apontamentos hoje', semHoje.etapaPrioritaria?.idEtapa, 20)
    igual('9j: não presume presença anterior', semHoje.resumo.profissionaisAnalisados, 0)
    igual('9j: sem realocação sem presença', semHoje.recomendacao, null)
  }

  // O mesmo apontamento pode ter versões distintas nas duas fontes.
  {
    const dados = { email: 'ana@x.com', etapa: 20, tempo: 20, dia: '2026-11-21', hora: '08:00' }
    const original = producao({ ...dados, quantidade: 90 })
    const revisao = producao({ ...dados, quantidade: 50 })
    const vigente = producao({ ...dados, quantidade: 20 })
    const outraHora = producao({ ...dados, hora: '09:00', quantidade: 10 })
    const outroTipo = { ...producao({ ...dados, quantidade: 6 }), tipoRegistro: 'extra' }
    const estorno = producao({ ...dados, quantidade: -2 })
    const ctx = montarContexto({ producoes: [vigente, revisao, estorno] })
    ctx.agora = AGORA_14H30
    ctx.producoesAtivasAnteriores = [original, outraHora, outroTipo]
    const r = service.analisarContexto(ctx)
    const etapa = r.etapasPrioritarias.find(e => e.idEtapa === 20)
    igual('9k: somente a versão mais recente no dia', r.base.producaoTotal, 20)
    igual('9k: preserva outro horário, tipo e estorno', etapa.producao, 34)
    igual('9k: desconta o saldo líquido uma vez', etapa.metaPendente, 966)
    igual('9k: não duplica minutos', etapa.tempoTrabalhado, 60)
    igual('9k: eficiência sem versões antigas', etapa.eficienciaAtual, 30)
    igual('9k: mantém o gargalo', r.etapaPrioritaria?.idEtapa, 20)
  }

  {
    const ctx = montarContexto({ producoes: [
      producao({ email: 'ana@x.com', etapa: 20, tempo: 20, dia: '2026-11-20', hora: '08:00', quantidade: 10 }),
    ] })
    ctx.agora = AGORA_14H30
    ctx.opsAtivas[0].etapas = [
      { id_da_funcao: 10, quantidade_meta: 0 },
      { id_da_funcao: 20, quantidade_meta: 10 },
      { id_da_funcao: 30, quantidade_meta: 100 },
    ]
    const r = service.analisarContexto(ctx)
    igual('9l: oculta etapa sem produção e sem saldo', r.etapasPrioritarias.some(e => e.idEtapa === 10), false)
    igual('9l: mantém etapa com meta atingida', r.etapasPrioritarias.find(e => e.idEtapa === 20)?.producao, 10)
    igual('9l: mantém etapa pendente sem produção', r.etapasPrioritarias.find(e => e.idEtapa === 30)?.metaPendente, 100)
    const manual = service.analisarContexto(ctx, { etapaDestinoId: 10 })
    igual('9l: seleção manual não recupera etapa oculta', manual.etapaPrioritaria, null)
  }

  {
    // Em 150 min a origem cai de 50% para 40%. Acima disso, a penalidade
    // cresce mais rápido que o ganho geral, mesmo com demanda ilimitada.
    const opcoes = {
      estado: {
        tempoTotal: 0, ponderadaTotal: 0,
        todasEtapas: [1, 2].map(idEtapa => ({
          idEtapa, tempoPadrao: 1, tempoTrabalhado: 0, producaoPonderada: 0,
        })),
      },
      equipe: [{ email: 'ana', id: 1, ritmo: 0.2, minutos: 300 }],
      candidato: {
        funcionarioEmail: 'maria', etapaOrigemId: 1, etapaDestinoId: 2,
        ritmoOrigem: 0.8, ritmoDestino: 1, registrosDestino: 1,
      },
      demandaDestino: { periodoMinutos: 300, pendente: 800, necessidadeAdicional: 800 },
      duracaoMinutos: 300,
    }
    const completa = service.simularRealocacao(opcoes)
    igual('Sem histórico mantém destino sem referência', completa.referenciaHistoricaDestino, null)
    const perfis = { porEtapa: new Map([[2, { tempoTrabalhado: 120, eficiencia: 78.5 }]]) }
    const historica = service.simularRealocacao({ ...opcoes, perfis, equipe: [] })
    igual('Destino sem equipe usa média da etapa', historica.referenciaHistoricaDestino,
      { eficiencia: 78.5, diferencaPp: 21.5 })
    igual('Comparativo identifica média do destino', service.compararCenarios(historica)[2].atual, '78.5%')
    igual('Histórico não vira produção atual', historica.antes.eficienciaDestino, null)
    igual('Interrupção mantém origem sem eficiência', historica.depois.eficienciaOrigem, null)
    igual('Interrupção mantém aviso', historica.origemSemEquipe, true)
    const atual = service.simularRealocacao({
      ...opcoes, perfis, equipe: [{ email: 'ana', id: 2, ritmo: 0.6, minutos: 300 }],
    })
    igual('Eficiência disponível tem prioridade', atual.antes.eficienciaDestino, 60)
    igual('Com eficiência disponível dispensa média', atual.referenciaHistoricaDestino, null)
    const fixa = service.simularRealocacao({ ...opcoes, duracaoFixa: true, duracaoMinutos: 180 })
    igual('Duração fixa não escolhe o ótimo intermediário', fixa?.duracaoMinutos, 180)
    verificar('Duração fixa sem benefício líquido gera apenas simulação',
      service.simularRealocacao({ ...opcoes, duracaoFixa: true })?.avisoSimulacao.includes('não compensa'))
    const melhor = service.simularRealocacao({ ...opcoes, otimizarDuracao: true })
    igual('Duração: preserva o cenário de referência', melhor.antes, completa.antes)
    igual('Duração: horizonte de cinco horas para dois profissionais', melhor.minutosProjetadosEquipe, 600)
    igual('Duração: vence a opção intermediária', melhor.duracaoMinutos, 150)
    igual('Duração: retorno por 150 min', melhor.minutosRetornoOrigem, 150)
    igual('Duração: origem inclui retorno', melhor.depois.eficienciaOrigem, 40)
    igual('Duração: ganho sobre todo o período', melhor.deltaGeralPp, 5)
    verificar('Duração: ganho bruto maior pode ter pontuação menor', completa.deltaGeralPp > melhor.deltaGeralPp && completa.score < melhor.score)
    igual('Duração: início, horas inteiras e ótimo sem repetição',
      melhor.duracoesComparadas.map(d => d.duracaoMinutos).join(','), '30,60,120,150,180,240,300')
    const curta = service.simularRealocacao({ ...opcoes, otimizarDuracao: true, duracaoMinutos: 17 })
    igual('Duração: respeita disponibilidade inferior a meia hora', curta.duracaoMinutos, 17)
    igual('Duração: mantém os demais por cinco horas', curta.minutosProjetadosEquipe, 317)
  }

  {
    function analisarSaldo(saldo, etapaDestinoId, quantidade = 60) {
      const ctx = montarContexto({ producoes: [
        producao({ email: 'maria@x.com', etapa: 20, quantidade, tempo: 60, dia: DIAS[0], hora: '07:00', op: 99 }),
        producao({ email: 'maria@x.com', etapa: 30, quantidade: 40, tempo: 60, dia: DIAS[6], hora: '07:00' }),
        producao({ email: 'ana@x.com', etapa: 20, quantidade: 35, tempo: 60, dia: DIAS[6], hora: '07:00' }),
      ] })
      ctx.agora = AGORA_20H30
      ctx.opsAtivas[0].etapas = [{ id_da_funcao: 20, quantidade_meta: 35 + saldo }]
      return service.analisarContexto(ctx, { etapaDestinoId, modoTempo: 'restante', incluirFila: true })
    }
    for (const id of [null, 20]) {
      const r = analisarSaldo(500, id)
      igual('Saldo: situação sem ganho', analisarSaldo(500, id, 10).etapaPrioritaria.situacaoRealocacao,
        { status: 'sem_ganho', quantidade: 0 })
      igual('Saldo: previsão de 350 peças em 10 horas', r.demandaDestino?.pecasEquipe, 350)
      igual('Saldo: transfere por 2h30', r.recomendacao?.duracaoMinutos, 150)
      const opcoes = r.recomendacao.duracoesComparadas
      igual('Saldo: inclui o reforço mínimo para cobrir a demanda', opcoes.find(d => d.cobreSaldo)?.duracaoMinutos, 150)
      igual('Saldo: avalia também a conclusão conjunta de 500 peças', opcoes.at(-1).duracaoMinutos, 316)
      igual('Saldo: não duplica o ganho ao terminar antecipadamente', opcoes.at(-1).pecasAdicionaisDestino, 150)
      igual('Saldo: não repete a pessoa entre alternativas', r.outrasOportunidades.length, 0)
      igual('Saldo: atribui apenas as 150 peças restantes', r.recomendacao?.pecasAdicionaisDestino, 150)
      igual('Saldo: desconta apenas 150 minutos da origem', r.recomendacao?.pecasPerdidasOrigem, 100)
      igual('Saldo: preserva o período completo nos dois cenários', r.recomendacao?.minutosProjetadosEquipe, 1200)
      igual('Saldo: mantém os 120 minutos já realizados no indicador de hoje', r.resumo.tempoTrabalhadoTotal, 120)
      igual('Saldo: próximo turno considera apenas os 1200 minutos previstos', r.recomendacao?.deltaGeralPp, 2.1)
      for (const saldo of [0, 1, 350]) {
        const sem = analisarSaldo(saldo, id)
        if (saldo > 0) igual('Saldo: demanda coberta pela equipe', sem.etapaPrioritaria.situacaoRealocacao,
          { status: 'demanda_coberta', quantidade: 0 })
        igual('Saldo coberto: bloqueia transferência', sem.recomendacao, null)
        igual('Saldo coberto: bloqueia alternativas', sem.outrasOportunidades.length, 0)
      }
    }
    verificar('Manual: explica saldo zerado', /não tem peças pendentes/.test(analisarSaldo(0, 20).mensagem))
    const parcial = analisarSaldo(355, 20, 120).recomendacao
    igual('Saldo: arredonda o tempo necessário para cima', parcial?.duracaoMinutos, 3)
    igual('Saldo: último minuto não cria uma sexta peça', parcial?.pecasAdicionaisDestino, 5)
    igual('Saldo: ganho limitado a cinco peças', parcial?.deltaGeralPp, 0.1)
  }

  console.log('\n=== 10: DUAS FÁBRICAS ===')

  {
    seq = 10000
    const fabricaA = historicoCompleto(DIAS, '11111111000111')
    fabricaA.agora = AGORA_14H30

    seq = 20000
    const producoesB = []
    for (const dia of DIAS) {
      // Fábrica B: jornada e profissionais diferentes, eficiência 50%.
      producoesB.push(producao({ email: 'paulo@x.com', etapa: 10, quantidade: 20, tempo: 20, dia, hora: '08:00' }))
      producoesB.push(producao({ email: 'paulo@x.com', etapa: 10, quantidade: 20, tempo: 20, dia, hora: '09:00' }))
      producoesB.push(producao({ email: 'rita@x.com', etapa: 10, quantidade: 20, tempo: 20, dia, hora: '08:00' }))
      producoesB.push(producao({ email: 'rita@x.com', etapa: 10, quantidade: 20, tempo: 20, dia, hora: '09:00' }))
    }
    const fabricaB = montarContexto({
      producoes: producoesB,
      cnpj: '22222222000122',
      nome: 'Fábrica B',
      jornada: 480,
    })
    fabricaB.agora = AGORA_14H30
    fabricaB.profissionaisCadastrados = [
      { email: 'paulo@x.com', nome: 'Paulo', foto: null, funcoes: 'Costura', status: 'ativo' },
      { email: 'rita@x.com', nome: 'Rita', foto: null, funcoes: 'Costura', status: 'ativo' },
    ]

    const a = service.analisarContexto(fabricaA, { modoTempo: 'restante' })
    const b = service.analisarContexto(fabricaB, { modoTempo: 'restante' })

    igual('10: CNPJ A', a.estabelecimento.cnpj, '11111111000111')
    igual('10: CNPJ B', b.estabelecimento.cnpj, '22222222000122')
    verificar(
      '10: profissionais não vazam entre estabelecimentos',
      a.profissionaisElegiveis.every(p => p.funcionarioEmail.endsWith('@x.com')) &&
        b.profissionaisElegiveis.every(p => ['paulo@x.com', 'rita@x.com'].includes(p.funcionarioEmail)),
    )
    verificar(
      '10: jornadas diferentes respeitadas',
      a.estabelecimento.jornadaMinutos === 600 && b.estabelecimento.jornadaMinutos === 480,
    )
  }

  console.log('\n=== 11–12: IMPACTO NA ORIGEM E AUSÊNCIA DE GANHO ===')

  // ── 11. A saída da única pessoa interrompe somente a produção futura ──
  {
    const estado = {
      eficienciaGeralExata: 50,
      eficienciaGeral: 50,
      ponderadaTotal: 100,
      tempoTotal: 200,
      capacidadeTotal: 100,
      todasEtapas: [
        {
          idEtapa: 1,
          descricao: 'Origem Crítica',
          eficienciaExata: 100,
          eficiencia: 100,
          producaoPonderada: 60,
          tempoTrabalhado: 60,
          profissionais: 1,
          samMedio: 1,
          capacidade: 60,
          ritmo: 1,
        },
        {
          idEtapa: 2,
          descricao: 'Destino Lento',
          eficienciaExata: 20,
          eficiencia: 20,
          producaoPonderada: 40,
          tempoTrabalhado: 200,
          profissionais: 2,
          samMedio: 1,
          capacidade: 40,
          ritmo: 0.2,
        },
      ],
    }

    const sim = service.simularRealocacao({
      estado,
      perfis: { porFuncionario: new Map(), porEtapa: new Map() },
      candidato: {
        funcionarioEmail: 'joao@x.com',
        funcionario: 'João',
        etapaOrigemId: 1,
        etapaOrigem: 'Origem Crítica',
        etapaDestinoId: 2,
        etapaDestino: 'Destino Lento',
        confianca: 'alta',
        eficienciaOrigem: 100,
        eficienciaDestino: 20,
        ritmoOrigem: 1,
        ritmoDestino: 0.2,
        registrosDestino: 1,
        semHistoricoDestino: false,
      },
      duracaoMinutos: 60,
    })

    igual('11: mantém a eficiência já realizada', sim.depois.eficienciaOrigem, 100)
    igual('11: mesmo ritmo na origem mantém a média', sim.deltaOrigemPp, 0)
    igual('11: interrupção da produção futura sinalizada', sim.origemSemEquipe, true)
    igual('11: perde apenas a produção projetada', sim.pecasPerdidasOrigem, 60)
    igual('11: risco de gargalo sinalizado', sim.riscoGargalo, true)
    verificar('11: alerta textual presente', /gargalo|carga|origem/i.test(sim.alertaOrigem || ''))
    igual('11: separa capacidade e previsão de peças prontas', service.compararCenarios(sim).length, 5)
  }

  {
    const etapa = (idEtapa, producaoPonderada, tempoTrabalhado) =>
      ({ idEtapa, producaoPonderada, tempoTrabalhado, samMedio: 1 })
    const estado = {
      todasEtapas: [etapa(1, 134, 240), etapa(2, 66, 240), etapa(3, 60, 60)],
      ponderadaTotal: 260, tempoTotal: 540,
    }
    const sim = service.simularRealocacao({
      estado,
      candidato: {
        funcionarioEmail: 'sofia', etapaOrigemId: 1, etapaDestinoId: 2,
        ritmoOrigem: 0.55, ritmoDestino: 1, registrosDestino: 1,
      },
      equipe: [
        { email: 'sofia', id: 1, minutos: 960, ritmo: 0.55 },
        { email: 'maria', id: 1, minutos: 960, ritmo: 0.6 },
        { email: 'ana', id: 2, minutos: 960, ritmo: 0.25 },
        { email: 'joao', id: 3, minutos: 60, ritmo: 1 },
      ],
      duracaoMinutos: 960,
    })
    const pct = (ponderada, tempo) => Math.round(ponderada * 1000 / tempo) / 10
    igual('11b: origem com Sofia e Maria', sim.antes.eficienciaOrigem, pct(134 + 528 + 576, 2160))
    igual('11b: origem preserva o realizado e acrescenta Maria', sim.depois.eficienciaOrigem, pct(134 + 576, 1200))
    igual('11b: destino só com Ana', sim.antes.eficienciaDestino, pct(66 + 240, 1200))
    igual('11b: destino com Ana e Sofia', sim.depois.eficienciaDestino, pct(66 + 240 + 960, 2160))
    igual('11b: não conta Sofia duas vezes e respeita jornada de João', sim.minutosProjetadosEquipe, 2940)
    igual('11b: fábrica sem transferência', sim.antes.eficienciaGeral, pct(260 + 528 + 576 + 240 + 60, 3480))
    igual('11b: fábrica com transferência', sim.depois.eficienciaGeral, pct(260 + 960 + 576 + 240 + 60, 3480))
    igual('11b: produção passada intacta', estado.ponderadaTotal, 260)
  }

  // ── 12. Realocação que não melhora a eficiência geral ──
  {
    const estado = {
      eficienciaGeralExata: 50,
      eficienciaGeral: 50,
      ponderadaTotal: 100,
      tempoTotal: 200,
      capacidadeTotal: 100,
      todasEtapas: [
        {
          idEtapa: 1,
          descricao: 'A',
          eficienciaExata: 50,
          eficiencia: 50,
          producaoPonderada: 50,
          tempoTrabalhado: 100,
          profissionais: 2,
          samMedio: 1,
          capacidade: 50,
          ritmo: 0.5,
        },
        {
          idEtapa: 2,
          descricao: 'B',
          eficienciaExata: 50,
          eficiencia: 50,
          producaoPonderada: 50,
          tempoTrabalhado: 100,
          profissionais: 2,
          samMedio: 1,
          capacidade: 50,
          ritmo: 0.5,
        },
      ],
    }

    const sim = service.simularRealocacao({
      estado,
      perfis: { porFuncionario: new Map(), porEtapa: new Map() },
      candidato: {
        funcionarioEmail: 'ana@x.com',
        funcionario: 'Ana',
        etapaOrigemId: 1,
        etapaOrigem: 'A',
        etapaDestinoId: 2,
        etapaDestino: 'B',
        confianca: 'alta',
        eficienciaOrigem: 50,
        eficienciaDestino: 50,
        ritmoOrigem: 0.5,
        ritmoDestino: 0.5,
        registrosDestino: 1,
        semHistoricoDestino: false,
      },
      duracaoMinutos: 60,
    })

    igual('12: ganho geral nulo', sim.deltaGeralPp, 0)

    const { recomendacao, mensagem } = service.gerarRecomendacao({ simulacoes: [sim] })
    igual('12: nenhuma recomendação inventada', recomendacao, null)
    verificar('12: explica a ausência de ganho', /Nenhuma transferência vantajosa/i.test(mensagem), mensagem)
  }

  console.log('\n=== EXTRA: FÓRMULA E JANELA ===')
  {
    // Eficiência: 100 peças × 0,5 min × 100 ÷ 60 min = 83%
    igual(
      'extra: eficiência usa tempo efetivamente trabalhado',
      service.calcularEstadoAtual({
        producoesBase: [
          producao({ email: 'joao@x.com', etapa: 20, quantidade: 100, tempo: 60, dia: '2026-11-21', hora: '09:00' }),
        ],
        etapas: Object.values(ETAPAS),
        referenciasPorEtapa: new Map(),
        diaBase: '2026-11-21',
      }).eficienciaGeral,
      83.3,
    )

    // Eficiência geral ponderada por tempo (não é média de percentuais):
    // etapa A: 50%(60 min) + etapa B: 100%(30 min) → 200/3 = 66,7%
    const estadoMisto = service.calcularEstadoAtual({
      producoesBase: [
        producao({ email: 'joao@x.com', etapa: 20, quantidade: 60, tempo: 60, dia: '2026-11-21', hora: '09:00' }),
        producao({ email: 'maria@x.com', etapa: 30, quantidade: 60, tempo: 30, dia: '2026-11-21', hora: '08:00' }),
      ],
      etapas: Object.values(ETAPAS),
      referenciasPorEtapa: new Map(),
      diaBase: '2026-11-21',
    })
    igual('extra: eficiência geral ponderada por tempo', estadoMisto.eficienciaGeral, 66.7)

    // Média simples das etapas seria (50+100)/2 = 75 — não pode ser o valor.
    verificar(
      'extra: não é média simples das etapas',
      estadoMisto.eficienciaGeral !== 75,
      `obtido ${estadoMisto.eficienciaGeral}`,
    )

    const cedo = service.resolverJanelaTurno({
      modoTempo: 'restante',
      agoraMinutos: 8 * 60,
      producoesDoDia: [{ hora_registro: '07:00' }],
      jornadaMinutos: 480,
    })
    igual('extra: turno 07:00–15:00 e agora 08:00 → 420 min', cedo.restanteTurnoMin, 420)

    const semDados = service.resolverJanelaTurno({
      modoTempo: 'personalizado',
      minutos: 45,
      agoraMinutos: 9 * 60,
      producoesDoDia: [],
      inicioTipicoMin: null,
      jornadaMinutos: 480,
    })
    igual('extra: sem histórico usa agora como início', semDados.inicioTurnoLabel, '09:00')
    igual('extra: personalizado respeita minutos', semDados.duracaoDisponivelMin, 45)
  }

  console.log(
    `\n${falhas === 0 ? '✅ TODOS OS TESTES PASSARAM' : `❌ ${falhas} verificação(ões) falharam`}`,
  )

  process.exit(falhas === 0 ? 0 : 1)
}

main()
