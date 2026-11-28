/**
 * analiseProfissionalService.js
 * ─────────────────────────────────────────────────────────────────────────────
 * ANÁLISE INDIVIDUAL DE PROFISSIONAIS
 *
 * Rota:
 *   GET /producao/profissional/:id?dataInicio=YYYY-MM-DD&dataFim=YYYY-MM-DD
 *
 * REGRA OFICIAL DE CÁLCULO
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Para cada lançamento:
 *
 *   Tempo Ficha = peças × Tempo Padrão da ETAPA
 *
 *   Tempo Fábrica = peças × SAM
 *
 * Onde o SAM (tempo considerado) é resolvido ETAPA a ETAPA, lançamento a
 * lançamento:
 *
 *   1. Referência individual resolvida nesta ordem:
 *        a. Tempo de Referência do profissional + OP + etapa  ('peca');
 *        b. Tempo de Referência do profissional + etapa       ('ultimo_registrado');
 *   2. SAM = MENOR tempo válido entre essa referência e o Tempo Padrão da
 *      etapa ('padrao_ficha'), exatamente como `resolverSam` do frontend
 *      (`resolverTempoEfetivoReferencia`, usado no registro de produção e
 *      na produção do dia) e como os relatórios (`usarMenorTempo: true`).
 *
 * Ou seja: a rota NÃO cria regra paralela — usa `selecionarTempoUtilizado`
 * com o critério 'menor', o mesmo das demais telas. Sem referência, vale o
 * padrão; sem padrão, vale a referência; sem nenhum dos dois, 0.
 *
 * `criterioTempo` permite trocar o critério ('menor' | 'referencia' |
 * 'maior'), usado no teste de paridade com o frontend.
 *
 * Consequência em comunicação com tempos mistos: uma profissional pode ter
 * referência numa etapa e não ter em outra — cada etapa entra com o seu
 * próprio tempo (referência numa, padrão na outra) e os tempos são somados
 * antes da divisão. Um único SAM NUNCA é aplicado à produção inteira.
 *
 * RELAÇÃO COM `src/utils/calculosProducao.js`
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * Fórmula, agrupamento e consolidação são os MESMOS do arquivo do frontend:
 *
 *   - um SAM por ETAPA (nunca um SAM único para a produção inteira);
 *   - Σ(quantidade × SAM) somado entre etapas/OPs antes de dividir;
 *   - Eficiência = Σ(qtd × SAM) × 100 ÷ (funcionários × tempo trabalhado),
 *     com 1 casa decimal, igual a `calcularEficiencia` do frontend;
 *   - tempo necessário = Σ(qtd × tempo considerado), sem arredondar nada no
 *     meio do caminho;
 *   - jamais média simples de percentuais nem de tempos.
 *
 * Quando os DOIS tempos existem, vale o MENOR — a mesma escolha das telas de
 * apontamento e do relatório (`resolverSam` do frontend). O teste de
 * paridade cobre 'menor' (regra do produto), 'referencia' e 'maior'.
 *
 * PEÇAS PROCESSADAS × PEÇAS ÚNICAS
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * `pecasProcessadas` soma as quantidades de TODAS as etapas (passagens).
 * `pecasUnicas` só é informado quando a OP tem UMA etapa com produção;
 * com 2+ etapas não há rastreio de lote e o campo fica `null`.
 *
 * DEDUPLICAÇÃO
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * A tela de registro mantém UMA célula por funcionário + OP + etapa + hora.
 * O banco, porém, permite a mesma célula duas vezes quando o tipo de
 * registro difere ('principal' × 'extra'), porque o tipo faz parte da
 * chave única. Isso gerava produção e tempo somados em dobro.
 *
 * Aqui a célula é tratada como um único apontamento (o de maior id),
 * independentemente do tipo. A regra é a mesma função compartilhada — só
 * muda a chave — e continua valendo para os relatórios por padrão.
 *
 * IMPORTANTE
 * ─────────────────────────────────────────────────────────────────────────────
 *
 * - Lançamentos com quantidade <= 0 NÃO entram na eficiência.
 * - Tempo Trabalhado de um lançamento válido é tempo_produzido.
 * - Quando tempo_produzido não estiver preenchido, utiliza 60 minutos
 *   (compatibilidade com lançamentos antigos, igual aos relatórios).
 * - A MESMA hora do funcionário vale no máximo 60 minutos: quando o banco
 *   tem excedente (a mesma hora em duas etapas com 60 min cada), a hora é
 *   limitada a 60 e distribuída proporcionalmente entre os lançamentos —
 *   a janela de tempo não é contada duas vezes por causa das etapas.
 *   O total cru e o excedente ficam em `tempoTrabalhadoBruto` e
 *   `minutosAjustadosHora`.
 * - A eficiência final usa 1 casa decimal (calcularEficienciaDecimal), igual
 *   a `calcularEficiencia` do calculosProducao.js; `*Exata` expõe o valor
 *   sem arredondamento.
 * - Nenhum tempo é arredondado antes do cálculo: os totais são somados com
 *   precisão total e só a apresentação usa round2.
 * - Não é feita média simples das eficiências das etapas.
 * - Quando existem várias OPs/etapas, os tempos ponderados são somados
 *   antes da divisão.
 *
 * A referência é escolhida considerando a DATA EM QUE A PRODUÇÃO ACONTECEU:
 *
 *   1. referência exatamente na data;
 *   2. referência anterior mais recente;
 *   3. referência sem data;
 *   4. referência futura mais próxima;
 *   5. se não houver referência válida, Tempo Padrão da etapa.
 *
 * EFICIÊNCIA
 * ─────────────────────────────────────────────────────────────────────────────
 *
 *   Eficiência (%) =
 *     Σ(Quantidade × SAM) × 100
 *     ─────────────────────────
 *          Tempo Trabalhado
 *
 *   Eficiência Ficha (%) =
 *     Σ(Quantidade × Tempo Padrão da Etapa) × 100
 *     ─────────────────────────────────────────────
 *                    Tempo Trabalhado
 *
 * CONSISTÊNCIA COM OS RELATÓRIOS
 * ─────────────────────────────────────────────────────────────────────────────
 * Este serviço reutiliza a FONTE ÚNICA das regras (utils/producaoCalculos.js):
 * mesmas datas (fuso), mesma resolução de referência, mesma fórmula de
 * eficiência e o mesmo dedupe usados pelos relatórios de produção. As
 * funções locais abaixo são delegações diretas ao módulo compartilhado — a
 * lógica NÃO é duplicada.
 *
 * Diferenças DELIBERADAS em relação aos relatórios:
 *   - critério do SAM: 'maior' aqui, 'menor' nos relatórios;
 *   - dedupe sem separar por `tipoRegistro` (célula única);
 *   - eficiência final com 1 casa decimal (os relatórios usam inteiro).
 */

const { PrismaClient } = require('@prisma/client')

const {
  // Datas / fuso
  dataLocalSP,
  dataProducaoSP,
  diaDaProducao,
  noPeriodo,
  normalizarDataReferencia,
  extrairDataReferencia,
  tempoDaReferencia,
  parseDataUTC,
  rangeConsulta,
  rangeConsultaAmpliada,
  formatarBR,
  // Fórmulas oficiais
  round2,
  calcularEficiencia,
  calcularEficienciaExata,
  calcularEficienciaDecimal,
  calcularCapacidade,
  CRITERIOS_TEMPO,
  criterioTempoDeOrigem,
  // SAM / referências
  escolherMaisRecenteSemAlvo,
  escolherReferenciaPorData,
  montarResultadoSAM,
  resolverSAMPorProducao,
  agruparReferenciasPorEtapa,
  // Dedupe (mesma regra dos relatórios)
  removerProducoesDuplicadas,
} = require('../utils/producaoCalculos')

const prisma = new PrismaClient()

const MS_DIA = 24 * 60 * 60 * 1000

/**
 * Remove APENAS o ruído binário da soma de ponto flutuante (ex.:
 * 208.71999999999997 → 208.72), preservando as casas decimais reais dos
 * tempos (1.375 continua 1.375). Não é arredondamento de negócio.
 */
const numeroPreciso = value => Number((Number(value) || 0).toPrecision(12))

// ══════════════════════════════════════════════════════════════════════════════
// DATA / FUSO — delegam a utils/producaoCalculos.js (fonte única)
// ══════════════════════════════════════════════════════════════════════════════





// ══════════════════════════════════════════════════════════════════════════════
// HELPERS DE DATA DA CONSULTA
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Período anterior de mesma duração (para a seção de evolução).
 */
function resolverPeriodoAnterior(dataInicio, dataFim) {
  const inicio = parseDataUTC(dataInicio)
  const fim = parseDataUTC(dataFim)

  const duracaoDias =
    Math.round(
      (fim.getTime() - inicio.getTime()) / MS_DIA
    ) + 1

  const fimAnterior = new Date(
    inicio.getTime() - MS_DIA
  )

  const inicioAnterior = new Date(
    fimAnterior.getTime() -
      (duracaoDias - 1) * MS_DIA
  )

  const iso = d =>
    d.toISOString().slice(0, 10)

  return {
    inicio: iso(inicioAnterior),
    fim: iso(fimAnterior),
    duracaoDias,
  }
}


// ══════════════════════════════════════════════════════════════════════════════
// USUÁRIO
// ══════════════════════════════════════════════════════════════════════════════

function escolherUsuarioPorEmail(usuarios, idRecebido) {
  const alvo =
    String(idRecebido || '')
      .trim()
      .toLowerCase()

  if (!alvo) return null

  return (usuarios || []).find(
    u =>
      String(u.email || '')
        .trim()
        .toLowerCase() === alvo
  ) || null
}

// ══════════════════════════════════════════════════════════════════════════════
// ARREDONDAMENTO / FÓRMULAS OFICIAIS
// ══════════════════════════════════════════════════════════════════════════════

// round2, calcularEficiencia e calcularCapacidade →
// utils/producaoCalculos.js (fonte única das fórmulas oficiais).

// ══════════════════════════════════════════════════════════════════════════════
// TEMPO DE REFERÊNCIA / SAM
// ══════════════════════════════════════════════════════════════════════════════

// valorRecenciaRef, escolherMaisRecenteSemAlvo, escolherReferenciaPorData,
// montarResultadoSAM, resolverSAMPorProducao e agruparReferenciasPorEtapa →
// utils/producaoCalculos.js (fonte única, mesma regra dos relatórios).

function agregarProducoes(
  producoesValidas,
  {
    referenciasPorEtapa,
    funcionarioEmail,
    opsMap = new Map(),
    /**
     * Critério do tempo considerado, etapa a etapa.
     *
     * 'menor' (padrão desta rota) = MENOR tempo válido entre o padrão da
     * etapa e a referência individual do profissional. É a regra única do
     * projeto: `resolverTempoEfetivoReferencia`→`resolverSam` no frontend
     * (registro de produção, produção do dia) e `usarMenorTempo: true` nos
     * relatórios. A tela de análise individual mostra exatamente o que as
     * demais telas mostram.
     *
     * 'referencia' = referência individual sempre que existir (padrão só
     * como fallback) e 'maior' = maior tempo válido. Ficam disponíveis
     * apenas para comparação/auditoria.
     */
    criterioTempo = 'menor',
  }
) {
  const diasMap = new Map()
  const opEtapaMap = new Map()

  const opsIds = new Set()
  const etapasIds = new Set()

  let producaoTotal = 0
  let tempoTrabalhadoTotal = 0
  let tempoFichaTotal = 0
  let tempoReferenciaTotal = 0
  let tempoReferenciaOriginalTotal = 0
  let quantidadeComReferenciaTotal = 0

  let registros = 0
  let registrosIgnorados = 0

  /**
   * TEMPO TRABALHADO — UMA HORA É UMA HORA
   *
   * A tela de registro garante que a soma dos minutos de um funcionário
   * numa mesma hora não passe de 60: quando há produção em duas etapas na
   * mesma hora, os 60 minutos são divididos entre elas.
   *
   * Quando o banco ainda guarda mais de 60 minutos na mesma hora (sobra de
   * regravações em que a divisão não foi aplicada — p.ex. a mesma hora em
   * duas etapas com 60 min cada), somar os apontamentos contaria a MESMA
   * janela de tempo mais de uma vez e inflaria o denominador da eficiência.
   * Aqui a hora é limitada a 60 minutos, distribuídos na proporção de cada
   * lançamento, e o excedente fica exposto em `minutosAjustadosHora`.
   *
   * O ajuste só vale quando MAIS DE UM lançamento ocupa a mesma hora
   * (aí existe sobreposição de janela). Um único lançamento com 90 minutos
   * continua com 90 — é um registro explícito, não uma hora contada duas
   * vezes. O teto nunca fica abaixo do maior lançamento da hora.
   */
  const MINUTOS_MAX_HORA = 60

  const minutosPorHora = new Map()

  for (const prod of producoesValidas || []) {
    if ((Number(prod.quantidade_pecas) || 0) <= 0) continue

    const hora = String(prod.hora_registro || '').trim()
    if (!hora) continue

    const chave = `${dataProducaoSP(prod.data_inicio)}|${hora}`
    const minutos =
      Number(prod.tempo_produzido) > 0 ? Number(prod.tempo_produzido) : 60

    const grupo = minutosPorHora.get(chave) || { total: 0, maior: 0, itens: 0 }
    grupo.total += minutos
    grupo.maior = Math.max(grupo.maior, minutos)
    grupo.itens += 1
    minutosPorHora.set(chave, grupo)
  }

  const fatorHora = new Map()
  let minutosAjustadosHora = 0

  for (const [chave, grupo] of minutosPorHora) {
    if (grupo.itens < 2) continue

    const teto = Math.max(MINUTOS_MAX_HORA, grupo.maior)

    if (grupo.total > teto) {
      fatorHora.set(chave, teto / grupo.total)
      minutosAjustadosHora += grupo.total - teto
    }
  }

  for (
    const prod of producoesValidas || []
  ) {
    const qtd =
      Number(
        prod.quantidade_pecas
      ) || 0

    /**
     * REGRA IMPORTANTE:
     *
     * Produção zerada não entra na eficiência.
     *
     * No apontamento, quantidade 0 representa ausência de produção
     * naquele lançamento e não deve acrescentar 60 minutos ao denominador.
     */
    if (qtd <= 0) {
      registrosIgnorados++
      continue
    }

    /**
     * Tempo efetivamente trabalhado, ANTES do ajuste de hora.
     *
     * Compatibilidade com os lançamentos atuais:
     * quando não houver tempo informado, 60 minutos.
     */
    const tempoProduzidoBruto =
      Number(
        prod.tempo_produzido
      ) > 0
        ? Number(prod.tempo_produzido)
        : 60

    const etapaTempoPadrao =
      Number(
        prod.producao_etapa
          ?.tempo_padrao
      ) || 0

    const idOp =
      prod.id_da_op

    const idEtapa =
      prod.id_da_funcao

    const diaStr =
      dataProducaoSP(
        prod.data_inicio
      )

    /**
     * Tempo efetivamente trabalhado do lançamento.
     *
     * A janela (dia + hora) nunca vale mais de 60 minutos no total: quando
     * o banco tem excedente na hora, cada lançamento entra com sua parte
     * proporcional (ver `fatorHora`). Sem hora registrada, nada é ajustado.
     */
    const tempoProduzido =
      tempoProduzidoBruto *
      (
        fatorHora.get(
          `${diaStr}|${String(prod.hora_registro || '').trim()}`
        ) || 1
      )

    /**
     * Todas as referências desta etapa.
     *
     * O Map é:
     *
     *   id_da_funcao -> TempoReferencia[]
     */
    const refs =
      referenciasPorEtapa.get(
        idEtapa
      ) || []

    /**
     * SAM correto PARA ESTE lançamento.
     *
     * Não usamos uma referência única para todo o período.
     *
     * As referências vêm agrupadas por etapa (referenciasPorEtapa) e a
     * resolução filtra pelo FUNCIONÁRIO do lançamento — fonte única
     * (utils/producaoCalculos.js), mesma regra dos relatórios.
     */
    let samRes =
  resolverSAMPorProducao({
    refs,
    funcionarioEmail,
    idOp,
    dataProducao: diaStr,
    tempoPadrao: etapaTempoPadrao,
    usarMaiorTempo: criterioTempo === 'maior',
    usarMenorTempo: criterioTempo !== 'maior' && criterioTempo !== 'referencia',
  })

// Sem referência válida para esta OP+etapa → usa a mais atual da etapa
if (!(Number(samRes?.tempoReferencia) > 0)) {
  const refFallback = escolherReferenciaMaisAtualDaEtapa(refs, funcionarioEmail)

  if (refFallback) {
    const tRef = Number(tempoDaReferencia(refFallback)) || 0
    const tPad = etapaTempoPadrao

    let tempo
    if (criterioTempo === 'referencia') tempo = tRef
    else if (criterioTempo === 'maior') tempo = Math.max(tRef, tPad)
    else tempo = tPad > 0 ? Math.min(tRef, tPad) : tRef   // 'menor'

    samRes = {
      tempo,
      tempoReferencia: tRef,
      origem: 'ultimo_registrado',
      criterioTempo:
        tRef === tPad ? 'iguais' : tRef < tPad ? 'referencia' : 'padrao',
    }
  }
}

    const sam =
      Number(samRes?.tempo) || 0

    /**
     * Referência individual ORIGINAL (sem comparação com o padrão).
     * Serve para auditoria: quando o tempo padrão vence a comparação, a
     * referência continua exposta no JSON, sem participar do cálculo.
     */
    const tempoReferenciaOriginalUnit =
      Number(
        samRes?.tempoReferencia
      ) || 0

    /**
     * Tempo ponderado.
     */
    const tempoFicha =
      qtd *
      etapaTempoPadrao

    const tempoReferencia =
      qtd * sam

    const tempoReferenciaOriginal =
      qtd *
      tempoReferenciaOriginalUnit

    // ─────────────────────────────────────────────────────────────────────────
    // RESUMO GERAL
    // ─────────────────────────────────────────────────────────────────────────

    producaoTotal += qtd
    tempoTrabalhadoTotal +=
      tempoProduzido

    tempoFichaTotal +=
      tempoFicha

    tempoReferenciaTotal +=
      tempoReferencia

    tempoReferenciaOriginalTotal +=
      tempoReferenciaOriginal

    if (tempoReferenciaOriginalUnit > 0) {
      quantidadeComReferenciaTotal += qtd
    }

    registros++

    opsIds.add(idOp)
    etapasIds.add(idEtapa)

    // ─────────────────────────────────────────────────────────────────────────
    // POR DIA
    // ─────────────────────────────────────────────────────────────────────────

    if (!diasMap.has(diaStr)) {
      diasMap.set(diaStr, {
        data: diaStr,
        producao: 0,
        tempoTrabalhado: 0,
        tempoTrabalhadoBruto: 0,
        tempoFicha: 0,
        tempoReferencia: 0,
      })
    }

    const dia =
      diasMap.get(diaStr)

    dia.producao += qtd
    dia.tempoTrabalhado +=
      tempoProduzido

    dia.tempoTrabalhadoBruto +=
      tempoProduzidoBruto

    dia.tempoFicha +=
      tempoFicha

    dia.tempoReferencia +=
      tempoReferencia

    // ─────────────────────────────────────────────────────────────────────────
    // POR OP + ETAPA
    // ─────────────────────────────────────────────────────────────────────────

    const chave =
      `${idOp}|${idEtapa}`

    if (!opEtapaMap.has(chave)) {
      opEtapaMap.set(chave, {
        idOp,
        idEtapa,
        descricaoEtapa:
          prod.producao_etapa
            ?.descricao ||
          'Sem etapa',

        producao: 0,
        tempoTrabalhado: 0,
        tempoFicha: 0,
        tempoReferencia: 0,
        tempoReferenciaOriginal: 0,
        quantidadeComReferencia: 0,

        registros: 0,

        samSet: new Set(),
        origens: new Set(),
        origensTempoUtilizado: new Set(),
        criterios: new Set(),

        primeiraData: diaStr,
        ultimaData: diaStr,

        diasMap: new Map(),
      })
    }

    const row =
      opEtapaMap.get(chave)

    row.producao += qtd

    row.tempoTrabalhado +=
      tempoProduzido

    row.tempoFicha +=
      tempoFicha

    row.tempoReferencia +=
      tempoReferencia

    row.tempoReferenciaOriginal +=
      tempoReferenciaOriginal

    if (tempoReferenciaOriginalUnit > 0) {
      row.quantidadeComReferencia += qtd
    }

    row.registros++

    row.samSet.add(
      Math.round(sam * 1000) /
        1000
    )

    if (samRes?.origem) {
      row.origens.add(
        samRes.origem
      )
    }

    /**
     * De onde veio o tempo considerado deste lançamento.
     *
     * No critério 'referencia' (padrão da rota) o `montarResultadoSAM` já
     * devolve `criterioTempo` ('referencia' | 'iguais' | 'padrao'). Nos
     * critérios de comparação ('maior'/'menor') a origem detalhada vem em
     * `origemTempoUtilizado` e é traduzida pela função compartilhada.
     */
    const criterioEtapa =
      samRes?.origemTempoUtilizado
        ? criterioTempoDeOrigem(
            samRes.origemTempoUtilizado
          )
        : samRes?.criterioTempo ||
          CRITERIOS_TEMPO.INDISPONIVEL

    if (samRes?.origemTempoUtilizado) {
      row.origensTempoUtilizado.add(
        samRes.origemTempoUtilizado
      )
    }

    row.criterios.add(
      criterioEtapa
    )

    if (
      diaStr &&
      (
        !row.primeiraData ||
        diaStr < row.primeiraData
      )
    ) {
      row.primeiraData =
        diaStr
    }

    if (
      diaStr &&
      diaStr > row.ultimaData
    ) {
      row.ultimaData =
        diaStr
    }

    // ─────────────────────────────────────────────────────────────────────────
    // OP + ETAPA + DIA
    // ─────────────────────────────────────────────────────────────────────────

    if (
      !row.diasMap.has(diaStr)
    ) {
      row.diasMap.set(diaStr, {
        data: diaStr,
        producao: 0,
        tempoTrabalhado: 0,
        tempoFicha: 0,
        tempoReferencia: 0,
      })
    }

    const rowDia =
      row.diasMap.get(diaStr)

    rowDia.producao += qtd

    rowDia.tempoTrabalhado +=
      tempoProduzido

    rowDia.tempoFicha +=
      tempoFicha

    rowDia.tempoReferencia +=
      tempoReferencia
  }

  // ════════════════════════════════════════════════════════════════════════════
  // POR DIA
  // ════════════════════════════════════════════════════════════════════════════

  const porDia =
    [...diasMap.values()]
      .sort(
        (a, b) =>
          a.data.localeCompare(
            b.data
          )
      )
      .map(d => ({
        data: d.data,

        producao:
          d.producao,

        tempoTrabalhado:
          round2(
            d.tempoTrabalhado
          ),

        tempoFicha:
          round2(
            d.tempoFicha
          ),

        tempoReferencia:
          round2(
            d.tempoReferencia
          ),

        /**
         * Σ(quantidade × tempo considerado) do dia, sem arredondamento.
         */
        tempoNecessario:
          numeroPreciso(
            d.tempoReferencia
          ),

        tempoPadraoTotal:
          numeroPreciso(
            d.tempoFicha
          ),

        tempoTrabalhadoMin:
          numeroPreciso(
            d.tempoTrabalhado
          ),

        /**
         * Soma crua dos minutos do dia, sem o ajuste de 60 min por hora.
         */
        tempoTrabalhadoBruto:
          numeroPreciso(
            d.tempoTrabalhadoBruto
          ),

        /**
         * Mesma fórmula do frontend (1 casa decimal).
         */
        eficienciaReferencia:
          calcularEficienciaDecimal({
            producaoPonderada: d.tempoReferencia,
            tempoTrabalhado: d.tempoTrabalhado,
          }),

        eficienciaFicha:
          calcularEficienciaDecimal({
            producaoPonderada: d.tempoFicha,
            tempoTrabalhado: d.tempoTrabalhado,
          }),

        tempoMedioPorPeca:
          d.producao > 0
            ? round2(
                d.tempoTrabalhado /
                  d.producao
              )
            : 0,

        tempoReferenciaMedio:
          d.producao > 0
            ? round2(
                d.tempoReferencia /
                  d.producao
              )
            : 0,
      }))

  // ════════════════════════════════════════════════════════════════════════════
  // POR OP + ETAPA
  // ════════════════════════════════════════════════════════════════════════════

  const porOp =
    [...opEtapaMap.values()]
      .map(row => {
        /**
         * Média ponderada do SAM.
         *
         * NÃO é média simples dos SAMs cadastrados.
         */
        const samMedio =
          row.producao > 0
            ? row.tempoReferencia /
              row.producao
            : 0

        const opInfo =
          opsMap.get(
            row.idOp
          )

        const origemTempoReferencia =
          row.origens.has('peca')
            ? 'peca'
            : row.origens.has(
                'ultimo_registrado'
              )
              ? 'ultimo_registrado'
              : 'padrao_ficha'

        const dias =
          [...row.diasMap.values()]
            .sort(
              (a, b) =>
                a.data.localeCompare(
                  b.data
                )
            )
            .map(d => ({
              data: d.data,

              producao:
                d.producao,

              tempoTrabalhado:
                round2(
                  d.tempoTrabalhado
                ),

              tempoFicha:
                round2(
                  d.tempoFicha
                ),

              tempoReferencia:
                round2(
                  d.tempoReferencia
                ),

              tempoNecessario:
                numeroPreciso(
                  d.tempoReferencia
                ),

              tempoPadraoTotal:
                numeroPreciso(
                  d.tempoFicha
                ),

              tempoTrabalhadoMin:
                numeroPreciso(
                  d.tempoTrabalhado
                ),

              tempoRealizadoPorPeca:
                d.producao > 0
                  ? round2(
                      d.tempoTrabalhado /
                        d.producao
                    )
                  : 0,

              tempoReferenciaIndividual:
                d.producao > 0
                  ? round2(
                      d.tempoReferencia /
                        d.producao
                    )
                  : 0,

              eficienciaReferencia:
                calcularEficienciaDecimal({
                  producaoPonderada: d.tempoReferencia,
                  tempoTrabalhado: d.tempoTrabalhado,
                }),

              eficienciaFicha:
                calcularEficienciaDecimal({
                  producaoPonderada: d.tempoFicha,
                  tempoTrabalhado: d.tempoTrabalhado,
                }),
            }))

        return {
          idOp: row.idOp,

          descricaoOp:
            opInfo?.descricao ||
            null,

          opQuantidadeTotal:
            opInfo?.quantidade_pecas ??
            null,

          /**
           * Tempo padrão da ETAPA.
           *
           * Nunca substituímos pelo tempo padrão total da peça.
           */
          idEtapa:
            row.idEtapa,

          descricaoEtapa:
            row.descricaoEtapa,

          producao:
            row.producao,

          /**
           * Quantidade PROCESSADA nesta OP + etapa (passagens pela etapa).
           * Não é “peças únicas” da OP: a mesma peça pode passar por várias
           * etapas. Ver `resumo.pecasUnicas`.
           */
          quantidadeProcessada:
            row.producao,

          tempoPadrao:
            row.producao > 0
              ? round2(
                  row.tempoFicha /
                    row.producao
                )
              : 0,

          /**
           * SAM médio efetivamente utilizado
           * nas peças desta OP + etapa (min/peça).
           */
          tempoReferenciaIndividual:
            round2(
              samMedio
            ),

          /**
           * Tempo efetivamente considerado no cálculo (min/peça), sem
           * arredondamento de apresentação.
           */
          tempoUtilizado:
            numeroPreciso(
              samMedio
            ),

          /**
           * Mesmo valor de `tempoUtilizado`, com o nome usado na
           * documentação da fórmula (tempo considerado por peça).
           */
          tempoConsiderado:
            numeroPreciso(
              samMedio
            ),

          /**
           * Tempo necessário para a quantidade produzida:
           * Σ(quantidade × tempo considerado).
           */
          tempoNecessario:
            numeroPreciso(
              row.tempoReferencia
            ),

          /**
           * Σ(quantidade × tempo padrão da etapa).
           */
          tempoPadraoTotal:
            numeroPreciso(
              row.tempoFicha
            ),

          /**
           * Tempo efetivamente trabalhado (min), base da eficiência.
           */
          tempoTrabalhadoMin:
            numeroPreciso(
              row.tempoTrabalhado
            ),

          /**
           * Referência individual ORIGINAL (min/peça), sem a comparação
           * com o tempo padrão. `null` quando não existe referência válida.
           */
          tempoReferenciaOriginalIndividual:
            row.quantidadeComReferencia > 0
              ? numeroPreciso(
                  row.tempoReferenciaOriginal /
                    row.quantidadeComReferencia
                )
              : null,

          /**
           * Σ(quantidade × referência individual original).
           */
          tempoReferenciaOriginalTotal:
            numeroPreciso(
              row.tempoReferenciaOriginal
            ),

          /**
           * De onde veio o tempo considerado (auditoria).
           */
          origensTempoUtilizado:
            [...row.origensTempoUtilizado],

          /**
           * Critério do tempo considerado nesta etapa:
           * 'referencia' | 'padrao' | 'iguais' | 'indisponivel' | 'misto'.
           * 'misto' = a etapa usou critérios diferentes ao longo do período.
           */
          criterioTempo:
            row.criterios.size === 0
              ? CRITERIOS_TEMPO.INDISPONIVEL
              : row.criterios.size === 1
                ? [...row.criterios][0]
                : 'misto',

          criteriosTempo:
            [...row.criterios],

          /**
           * Indica que existiram SAMs diferentes
           * ao longo do período.
           */
          trVariavel:
            row.samSet.size > 1,

          origemTempoReferencia,

          tempoRealizadoMin:
            round2(
              row.tempoTrabalhado
            ),

          tempoRealizadoPorPeca:
            row.producao > 0
              ? round2(
                  row.tempoTrabalhado /
                    row.producao
                )
              : 0,

          capacidade:
            calcularCapacidade({
              tempoTrabalhado: row.tempoTrabalhado,
              sam: samMedio,
            }),

          eficienciaFicha:
            calcularEficienciaDecimal({
              producaoPonderada: row.tempoFicha,
              tempoTrabalhado: row.tempoTrabalhado,
            }),

          eficienciaReferencia:
            calcularEficienciaDecimal({
              producaoPonderada: row.tempoReferencia,
              tempoTrabalhado: row.tempoTrabalhado,
            }),

          /**
           * Mesma eficiência SEM arredondamento (auditoria).
           */
          eficienciaReferenciaExata:
            calcularEficienciaExata({
              producaoPonderada: row.tempoReferencia,
              tempoTrabalhado: row.tempoTrabalhado,
            }),

          registros:
            row.registros,

          primeiraData:
            row.primeiraData,

          ultimaData:
            row.ultimaData,

          dias,
        }
      })
      .sort(
        (a, b) =>
          b.producao -
            a.producao ||
          a.idOp -
            b.idOp ||
          a.idEtapa -
            b.idEtapa
      )

  // ════════════════════════════════════════════════════════════════════════════
  // RESUMO
  // ════════════════════════════════════════════════════════════════════════════

  // ─────────────────────────────────────────────────────────────────────────
  // PEÇAS ÚNICAS × PEÇAS PROCESSADAS
  // ─────────────────────────────────────────────────────────────────────────
  //
  // `producaoTotal` é a soma das quantidades de TODAS as etapas (passagens).
  // Numa OP em que a profissional fez 100 peças na costura e 100 na revisão
  // há 200 passagens, mas no máximo 100 peças físicas.
  //
  // Só é possível afirmar a quantidade de peças únicas quando a OP teve UMA
  // única etapa com produção — aí a quantidade processada é a quantidade de
  // peças. Com 2+ etapas não existe rastreio de lote nos registros, então o
  // campo fica `null` (nada é inventado).

  const idsOps = [...new Set(porOp.map(r => r.idOp))]

  const pecasUnicasPorOp = idsOps.map(idOp => {
    const etapas = porOp.filter(r => r.idOp === idOp)
    const processadas = etapas.reduce((s, r) => s + r.producao, 0)
    const etapasComProducao = etapas.filter(r => r.producao > 0).length

    return {
      idOp,
      descricaoOp: etapas[0]?.descricaoOp ?? null,
      etapasComProducao,
      pecasProcessadas: processadas,
      pecasUnicas: etapasComProducao === 1 ? processadas : null,
    }
  })

  const opsDeterminadas = pecasUnicasPorOp.filter(o => o.pecasUnicas != null)

  const pecasUnicas = opsDeterminadas.length
    ? opsDeterminadas.reduce((s, o) => s + o.pecasUnicas, 0)
    : null

  const resumo = {
    producaoTotal,

    /**
     * Peças PROCESSADAS = Σ quantidade de todas as etapas (é o que
     * multiplica os tempos). Não confundir com peças únicas.
     */
    pecasProcessadas:
      producaoTotal,

    /**
     * Peças fisicamente distintas, quando determinável (ver acima).
     * `null` quando nenhuma OP permite afirmar.
     */
    pecasUnicas,

    /**
     * `true` quando `pecasUnicas` cobre apenas parte das OPs (as demais
     * têm 2+ etapas e não permitem afirmar a quantidade física).
     */
    pecasUnicasParcial:
      pecasUnicas != null &&
      opsDeterminadas.length < pecasUnicasPorOp.length,

    pecasUnicasPorOp,

    /**
     * Quantidade de apontamentos válidos (células) usados no cálculo.
     */
    apontamentos:
      registros,

    horasTrabalhadas:
      round2(
        tempoTrabalhadoTotal /
          60
      ),

    /**
     * Fórmula oficial (calculosProducao.js): 1 casa decimal.
     */
    eficienciaReferencia:
      calcularEficienciaDecimal({
        producaoPonderada: tempoReferenciaTotal,
        tempoTrabalhado: tempoTrabalhadoTotal,
      }),

    eficienciaFicha:
      calcularEficienciaDecimal({
        producaoPonderada: tempoFichaTotal,
        tempoTrabalhado: tempoTrabalhadoTotal,
      }),

    /**
     * Versão SEM arredondamento (auditoria).
     */
    eficienciaReferenciaExata:
      calcularEficienciaExata({
        producaoPonderada: tempoReferenciaTotal,
        tempoTrabalhado: tempoTrabalhadoTotal,
      }),

    eficienciaFichaExata:
      calcularEficienciaExata({
        producaoPonderada: tempoFichaTotal,
        tempoTrabalhado: tempoTrabalhadoTotal,
      }),

    tempoMedioPorPeca:
      producaoTotal > 0
        ? round2(
            tempoTrabalhadoTotal /
              producaoTotal
          )
        : 0,

    tempoReferenciaMedio:
      producaoTotal > 0
        ? round2(
            tempoReferenciaTotal /
              producaoTotal
          )
        : 0,

    tempoPadraoMedio:
      producaoTotal > 0
        ? round2(
            tempoFichaTotal /
              producaoTotal
          )
        : 0,

    /**
     * Tempo necessário total = Σ(quantidade × tempo considerado).
     * Sem arredondamento: é o numerador real da eficiência.
     */
    tempoNecessario:
      numeroPreciso(
        tempoReferenciaTotal
      ),

    /**
     * Σ(quantidade × tempo padrão da etapa).
     */
    tempoPadraoTotal:
      numeroPreciso(
        tempoFichaTotal
      ),

    /**
     * Tempo efetivamente trabalhado em minutos (denominador real).
     */
    tempoTrabalhadoMin:
      numeroPreciso(
        tempoTrabalhadoTotal
      ),

    /**
     * Tempo trabalhado ANTES do ajuste de hora (soma crua).
     * Só difere de `tempoTrabalhadoMin` quando o banco tem mais de 60 min
     * na mesma hora do funcionário.
     */
    tempoTrabalhadoBruto:
      numeroPreciso(
        tempoTrabalhadoTotal +
          minutosAjustadosHora
      ),

    /**
     * Minutos desconsiderados por excederem 60 min na mesma hora
     * (mesma janela contada por etapas diferentes).
     */
    minutosAjustadosHora:
      numeroPreciso(
        minutosAjustadosHora
      ),

    /**
     * Referência individual original (min/peça), sem comparação com o
     * padrão. `null` quando nenhuma peça tem referência válida.
     */
    tempoReferenciaOriginalMedio:
      quantidadeComReferenciaTotal > 0
        ? numeroPreciso(
            tempoReferenciaOriginalTotal /
              quantidadeComReferenciaTotal
          )
        : null,

    /**
     * Quantidade de peças cuja etapa possui referência individual válida.
     */
    quantidadeComReferencia:
      quantidadeComReferenciaTotal,

    opsTrabalhadas:
      opsIds.size,

    etapasTrabalhadas:
      etapasIds.size,

    diasTrabalhados:
      porDia.filter(
        d => d.producao > 0
      ).length,

    registros,

    /**
     * Informativo.
     *
     * Não participa da fórmula.
     */
    registrosIgnorados,
  }

  return {
    resumo,
    porDia,
    porOp,
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// EVOLUÇÃO
// ══════════════════════════════════════════════════════════════════════════════

function montarEvolucao(
  agregadoAtual,
  agregadoAnterior,
  periodoAnterior
) {
  const temDadosAnteriores =
    (
      agregadoAnterior
        ?.resumo
        ?.registros || 0
    ) > 0 &&
    (
      agregadoAnterior
        ?.resumo
        ?.producaoTotal || 0
    ) > 0

  const efAtual =
    agregadoAtual
      ?.resumo
      ?.eficienciaReferencia ??
    0

  const efAnterior =
    temDadosAnteriores
      ? agregadoAnterior
          .resumo
          .eficienciaReferencia
      : null

  return {
    temDadosAnteriores,

    periodoAnterior: {
      inicio:
        periodoAnterior.inicio,
      fim:
        periodoAnterior.fim,
    },

    eficienciaReferenciaAtual:
      efAtual,

    eficienciaReferenciaAnterior:
      efAnterior,

    /**
     * Variação em pontos percentuais.
     */
    variacaoPontos:
      temDadosAnteriores
        ? round2(
            efAtual -
              efAnterior
          )
        : null,

    producaoAtual:
      agregadoAtual
        ?.resumo
        ?.producaoTotal ??
      0,

    producaoAnterior:
      temDadosAnteriores
        ? agregadoAnterior
            .resumo
            .producaoTotal
        : null,

    tempoMedioPorPecaAtual:
      agregadoAtual
        ?.resumo
        ?.tempoMedioPorPeca ??
      0,

    tempoMedioPorPecaAnterior:
      temDadosAnteriores
        ? agregadoAnterior
            .resumo
            .tempoMedioPorPeca
        : null,

    tempoReferenciaMedioAtual:
      agregadoAtual
        ?.resumo
        ?.tempoReferenciaMedio ??
      0,

    tempoReferenciaMedioAnterior:
      temDadosAnteriores
        ? agregadoAnterior
            .resumo
            .tempoReferenciaMedio
        : null,
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// CONSULTA PRINCIPAL
// ══════════════════════════════════════════════════════════════════════════════

async function gerarAnaliseProfissional(
  cnpj,
  funcionarioId,
  {
    dataInicio,
    dataFim,
  }
) {
  if (!cnpj) {
    const err =
      new Error(
        'Estabelecimento não identificado.'
      )

    err.statusCode = 400

    throw err
  }

  if (!funcionarioId) {
    const err =
      new Error(
        'Identificador do profissional é obrigatório.'
      )

    err.statusCode = 400

    throw err
  }

  if (!dataInicio || !dataFim) {
    const err =
      new Error(
        'Envie dataInicio e dataFim (formato YYYY-MM-DD).'
      )

    err.statusCode = 400

    throw err
  }

  /**
   * Validação simples das datas.
   */
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(
      dataInicio
    ) ||
    !/^\d{4}-\d{2}-\d{2}$/.test(
      dataFim
    )
  ) {
    const err =
      new Error(
        'dataInicio e dataFim devem estar no formato YYYY-MM-DD.'
      )

    err.statusCode = 400

    throw err
  }

  /**
   * Janela ampliada (±3h de margem de fuso) — MESMA estratégia dos
   * relatórios: captura lançamentos reais gravados à noite em SP que caem
   * no dia UTC seguinte; o recorte exato do período é feito em memória
   * com diaDaProducao + noPeriodo.
   */
  const {
    gte,
    lt,
  } =
    rangeConsultaAmpliada(
      dataInicio,
      dataFim
    )

  const periodoAnterior =
    resolverPeriodoAnterior(
      dataInicio,
      dataFim
    )

  const rangeAnterior =
    rangeConsultaAmpliada(
      periodoAnterior.inicio,
      periodoAnterior.fim
    )

  // ════════════════════════════════════════════════════════════════════════════
  // PROFISSIONAIS
  // ════════════════════════════════════════════════════════════════════════════

  const usuarios =
    await prisma.usuarios.findMany({
      where: {
        estabelecimentoCnpj:
          cnpj,
      },

      select: {
        email: true,
        nome: true,
        foto: true,
        funcoes: true,
        status: true,
      },
    })

  const usuario =
    escolherUsuarioPorEmail(
      usuarios,
      funcionarioId
    )

  if (!usuario) {
    const err =
      new Error(
        'Profissional não encontrado neste estabelecimento.'
      )

    err.statusCode = 404
    err.code =
      'PROFISSIONAL_NAO_ENCONTRADO'

    throw err
  }

  const email =
    usuario.email

  // ════════════════════════════════════════════════════════════════════════════
  // CONSULTAS
  // ════════════════════════════════════════════════════════════════════════════

  const [
    producoesAtuais,
    producoesAnteriores,
    tempoReferencia,
  ] =
    await Promise.all([
      /**
       * Período atual.
       */
      prisma.producao.findMany({
        where: {
          id_Estabelecimento:
            cnpj,

          id_funcionario:
            email,

          data_inicio: {
            gte,
            lt,
          },
        },

        include: {
          producao_funcionario: {
            select: {
              nome: true,
              foto: true,
            },
          },

          producao_etapa: {
            select: {
              id_da_funcao:
                true,

              descricao:
                true,

              tempo_padrao:
                true,
            },
          },

          producao_peca: {
            select: {
              id_da_op:
                true,

              descricao:
                true,

              tempo_padrao:
                true,
            },
          },
        },

        orderBy: [
          {
            data_inicio:
              'asc',
          },

          {
            horaNumero:
              'asc',
          },
        ],
      }),

      /**
       * Período anterior.
       */
      prisma.producao.findMany({
        where: {
          id_Estabelecimento:
            cnpj,

          id_funcionario:
            email,

          data_inicio: {
            gte:
              rangeAnterior.gte,

            lt:
              rangeAnterior.lt,
          },
        },

        include: {
          producao_etapa: {
            select: {
              id_da_funcao:
                true,

              descricao:
                true,

              tempo_padrao:
                true,
            },
          },

          producao_peca: {
            select: {
              id_da_op:
                true,

              descricao:
                true,

              tempo_padrao:
                true,
            },
          },
        },

        orderBy: [
          {
            data_inicio:
              'asc',
          },

          {
            horaNumero:
              'asc',
          },
        ],
      }),

      /**
       * TODAS as referências do profissional.
       *
       * Não filtramos por data aqui porque precisamos escolher
       * historicamente a referência correta para cada lançamento.
       */
      prisma.tempoReferencia.findMany({
        where: {
          estabelecimentoCnpj:
            cnpj,

          id_funcionario:
            email,
        },

        select: {
          id: true,

          id_funcionario:
            true,

          id_da_funcao:
            true,

          tempo_minutos:
            true,

          tempo_por_peca:
            true,

          criadoEm:
            true,

          data_medicao:
            true,

          opId:
            true,
        },

        orderBy: {
          id: 'asc',
        },
      }),
    ])

  // ════════════════════════════════════════════════════════════════════════════
  // OPS
  // ════════════════════════════════════════════════════════════════════════════

  const opIds =
    [
      ...new Set(
        producoesAtuais
          .map(
            p => p.id_da_op
          )
          .filter(
            id => id != null
          )
      ),
    ]

  const ops =
    opIds.length
      ? await prisma.pecasOP.findMany({
          where: {
            id_Estabelecimento:
              cnpj,

            id_da_op: {
              in: opIds,
            },
          },

          select: {
            id_da_op:
              true,

            descricao:
              true,

            quantidade_pecas:
              true,

            tempo_padrao:
              true,
          },
        })
      : []

  const opsMap =
    new Map(
      ops.map(
        op => [
          op.id_da_op,
          op,
        ]
      )
    )

  // ════════════════════════════════════════════════════════════════════════════
  // REFERÊNCIAS POR ETAPA
  // ════════════════════════════════════════════════════════════════════════════

  /**
   * Map:
   *
   *   id_da_funcao -> TempoReferencia[]
   *
   * A seleção da referência acontece somente na hora de processar
   * cada produção, porque a data da produção é necessária.
   */
  const referenciasPorEtapa =
    new Map()

  for (
    const ref of tempoReferencia
  ) {
    const idFuncao =
      ref.id_da_funcao

    if (
      !referenciasPorEtapa.has(
        idFuncao
      )
    ) {
      referenciasPorEtapa.set(
        idFuncao,
        []
      )
    }

    referenciasPorEtapa
      .get(idFuncao)
      .push(ref)
  }

  // ════════════════════════════════════════════════════════════════════════════
  // DEDUPLICAÇÃO
  // ════════════════════════════════════════════════════════════════════════════

  /**
   * IMPORTANTE:
   *
   * Mesma regra de dedupe dos relatórios (fonte única) aplicada aos
   * lançamentos atuais e anteriores.
   *
   * Diferença desta rota: a célula (funcionário + OP + etapa + dia + hora)
   * é única, independentemente de `tipoRegistro`. Sem isso, a mesma
   * produção gravada como 'principal' e 'extra' era somada duas vezes —
   * quantidade e tempo em dobro. Ver `removerProducoesDuplicadas`.
   *
   * O recorte exato do período é refeito em memória (diaDaProducao +
   * noPeriodo) porque a consulta usa a janela ampliada de ±3h.
   */
  const noPeriodoAtual = p =>
    noPeriodo(diaDaProducao(p.data_inicio), dataInicio, dataFim)

  const noPeriodoAnterior = p =>
    noPeriodo(diaDaProducao(p.data_inicio), periodoAnterior.inicio, periodoAnterior.fim)

  const atuaisValidas =
    removerProducoesDuplicadas(
      producoesAtuais.filter(noPeriodoAtual),
      {
        separarPorTipoRegistro: false,
      }
    )

  const anterioresValidas =
    removerProducoesDuplicadas(
      producoesAnteriores.filter(noPeriodoAnterior),
      {
        separarPorTipoRegistro: false,
      }
    )

  if (
    atuaisValidas.removidos > 0
  ) {
    console.log(
      `[analiseProfissional] ` +
      `${atuaisValidas.removidos} lançamento(s) duplicado(s) ignorado(s) ` +
      `para ${email}.`
    )
  }

  // ════════════════════════════════════════════════════════════════════════════
  // AGREGAÇÃO
  // ════════════════════════════════════════════════════════════════════════════

  const ctx = {
    referenciasPorEtapa,
    funcionarioEmail:
      email,
    opsMap,
  }

  const agregadoAtual =
    agregarProducoes(
      atuaisValidas.producoes,
      ctx
    )

  const agregadoAnterior =
    agregarProducoes(
      anterioresValidas.producoes,
      ctx
    )

  // ════════════════════════════════════════════════════════════════════════════
  // RESPOSTA
  // ════════════════════════════════════════════════════════════════════════════

  return {
    profissional: {
      id: email,

      nome:
        usuario.nome ||
        email,

      foto:
        usuario.foto ||
        null,

      funcoes:
        usuario.funcoes ||
        null,

      status:
        usuario.status ||
        null,
    },

    periodo: {
      inicio:
        dataInicio,

      fim:
        dataFim,

      label:
        `${formatarBR(dataInicio)} a ${formatarBR(dataFim)}`,
    },

    vazio:
      atuaisValidas.producoes.length === 0,

    resumo:
      agregadoAtual.resumo,

    evolucao:
      montarEvolucao(
        agregadoAtual,
        agregadoAnterior,
        periodoAnterior
      ),

    porDia:
      agregadoAtual.porDia,

    porOp:
      agregadoAtual.porOp,
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// EXPORTS
// ══════════════════════════════════════════════════════════════════════════════
/**
 * Fallback: referência MAIS ATUAL do profissional na mesma etapa,
 * de qualquer OP. Só é usada quando não existe referência para a OP.
 * Ordem de "atualidade": data_medicao > criadoEm > id.
 */
function escolherReferenciaMaisAtualDaEtapa(refs, funcionarioEmail) {
  const alvo = String(funcionarioEmail || '').trim().toLowerCase()

  const validas = (refs || []).filter(r =>
    String(r.id_funcionario || '').trim().toLowerCase() === alvo &&
    (Number(tempoDaReferencia(r)) || 0) > 0
  )

  if (!validas.length) return null

  const stamp = r => {
    const d = r.data_medicao || r.criadoEm
    const t = d ? new Date(d).getTime() : 0
    return Number.isFinite(t) ? t : 0
  }

  return validas.sort((a, b) => stamp(b) - stamp(a) || b.id - a.id)[0]
}
module.exports = {
  gerarAnaliseProfissional,

  // Helpers exportados para testes.
  formatarBR,
  parseDataUTC,
  rangeConsulta,
  resolverPeriodoAnterior,
  escolherUsuarioPorEmail,

  normalizarDataReferencia,
  extrairDataReferencia,
  tempoDaReferencia,
  dataProducaoSP,

  escolherReferenciaPorData,
  resolverSAMPorProducao,

  calcularEficiencia,
  calcularCapacidade,

  removerProducoesDuplicadas,
  agregarProducoes,
  escolherReferenciaMaisAtualDaEtapa,
  montarEvolucao,
}