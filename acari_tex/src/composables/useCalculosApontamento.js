// ── CÁLCULOS DO APONTAMENTO ────────────────────────────────────────────
// Totais, eficiência, capacidade e tempos utilizados. As funções recebem o
// contexto (`ctx`) com os resolvers do componente:
//   ctx.horaBloqueadaPorAusencia(funcionario, hora)
//   ctx.resolverTempoPadrao(linha)
//   ctx.resolverTempoEfetivoReferencia(funcionario, linha)
//   ctx.duracaoSlotMinutos(hora)
//   ctx.calcularMinutosDisponiveisFuncionario(funcionario)
//   ctx.mapaProducaoPorOp (computed)
//   ctx.funcionariosDia (data)
// A fórmula oficial de eficiência/capacidade não muda: usa
// calcularEficiencia / calcularCapacidade de utils/calculosProducao.

import { calcularEficiencia, calcularCapacidade } from '@/utils/calculosProducao'

// ── ETAPA FINAL ──────────────────────────────────────
export function isEtapaFinal(linha) {
  if (!linha?.descricao) return false
  const d = linha.descricao.toLowerCase()
  if (d.includes('revisão intermediaria') || d.includes('revisao intermediaria')) return false
  return (
    d.includes('final') || d.includes('revisão final') || d.includes('revisao final') ||
    d.includes('revisão') || d.includes('revisao') ||
    d.includes('acabamento') || d.includes('qualidade') || d.includes('revisar peça pronta')
  )
}

// ── TOTAIS ────────────────────────────────────────────
export function calcularTotalLinha(ctx, linha, funcionario = null) {
  if (!linha?.registros) return 0
  return Object.entries(linha.registros).reduce((s, [hora, r]) => {
    if (funcionario && ctx.horaBloqueadaPorAusencia(funcionario, hora)) return s
    return s + Number(r?.quantidade || 0)
  }, 0)
}

export function calcularTempoUtilizadoLinha(ctx, linha, funcionario = null) {
  if (!linha?.registros) return 0
  return Object.entries(linha.registros).reduce((soma, [hora, reg]) => {
    if (funcionario && ctx.horaBloqueadaPorAusencia(funcionario, hora)) return soma
    if (reg && reg.quantidade > 0) return soma + (reg.tempoProduzido || ctx.duracaoSlotMinutos(hora))
    return soma
  }, 0)
}

export function calcularEficienciaLinhaPadrao(ctx, linha, funcionario = null) {
  const sam = ctx.resolverTempoPadrao(linha)
  let producaoPonderada = 0
  let tempoTrabalhado = 0
  for (const [hora, reg] of Object.entries(linha?.registros || {})) {
    if (funcionario && ctx.horaBloqueadaPorAusencia(funcionario, hora)) continue
    if (reg && reg.quantidade > 0) {
      producaoPonderada += reg.quantidade * sam
      tempoTrabalhado += reg.tempoProduzido || ctx.duracaoSlotMinutos(hora)
    }
  }
  return calcularEficiencia({ producaoPonderada, funcionarios: 1, tempoTrabalhado })
}

export function calcularEficienciaLinhaReferencia(ctx, funcionario, linha) {
  const sam = ctx.resolverTempoEfetivoReferencia(funcionario, linha)
  let producaoPonderada = 0
  let tempoTrabalhado = 0
  for (const [hora, reg] of Object.entries(linha?.registros || {})) {
    if (ctx.horaBloqueadaPorAusencia(funcionario, hora)) continue
    if (reg && reg.quantidade > 0) {
      producaoPonderada += reg.quantidade * sam
      tempoTrabalhado += reg.tempoProduzido || ctx.duracaoSlotMinutos(hora)
    }
  }
  return calcularEficiencia({ producaoPonderada, funcionarios: 1, tempoTrabalhado })
}

/**
 * Decide QUAL eficiência usar para alertas, conforme o tipo de empresa
 * (delegando 100% para os cálculos existentes).
 */
export function calcularEficienciaLinhaComRegra(ctx, linha, funcionario) {
  return calcularEficienciaLinhaReferencia(ctx, funcionario, linha)
}

export function resolverTempoEfetivoComRegra(ctx, funcionario, linha) {
  return ctx.resolverTempoEfetivoReferencia(funcionario, linha)
}

export function calcularPecasPorHoraLinha(ctx, linha, funcionario) {
  const tempoEfetivo = ctx.resolverTempoEfetivoReferencia(funcionario, linha)
  const esperadoPorHora = tempoEfetivo ? Math.round((60 / tempoEfetivo) * 10) / 10 : 0

  const quantidade = calcularTotalLinha(ctx, linha, funcionario)
  const tempoTrabalhado = calcularTempoUtilizadoLinha(ctx, linha, funcionario)
  const registradoPorHora = tempoTrabalhado ? Math.round((quantidade / tempoTrabalhado) * 60 * 10) / 10 : 0

  return { esperadoPorHora, registradoPorHora, quantidade, tempoTrabalhado }
}

export function calcularTotalFuncionario(ctx, funcionario) {
  if (!Array.isArray(funcionario?.linhas)) return 0
  return funcionario.linhas.reduce((soma, linha) => {
    if (!isEtapaFinal(linha)) return soma
    return soma + calcularTotalLinha(ctx, linha, funcionario)
  }, 0)
}

export function calcularTotalGeral(ctx) {
  return ctx.funcionariosDia.reduce((s, f) => s + calcularTotalFuncionario(ctx, f), 0)
}

export function calcularTotalOp(ctx, pecaId) {
  if (!pecaId) return 0
  const grupo = ctx.mapaProducaoPorOp.get(pecaId)
  if (!grupo) return 0
  let total = 0
  for (const func of grupo.funcionarios) {
    for (const linha of func.linhas || []) {
      if (!isEtapaFinal(linha)) continue
      total += calcularTotalLinha(ctx, linha, func)
    }
  }
  return total
}

export function calcularFuncionariosOp(ctx, opId) {
  if (!opId) return 0
  const grupo = ctx.mapaProducaoPorOp.get(opId)
  return grupo ? grupo.funcionarios.length : 0
}

export function calcularEficienciaOpPadrao(ctx, opId) {
  if (!opId) return 0
  const grupo = ctx.mapaProducaoPorOp.get(opId)
  if (!grupo) return 0
  let producaoPonderada = 0
  let tempoDisponivelTotal = 0

  for (const func of grupo.funcionarios) {
    const real = func._funcRef || func
    tempoDisponivelTotal += ctx.calcularMinutosDisponiveisFuncionario(real)

    for (const linha of func.linhas || []) {
      const sam = ctx.resolverTempoPadrao(linha)
      for (const [hora, reg] of Object.entries(linha.registros || {})) {
        if (ctx.horaBloqueadaPorAusencia(func, hora)) continue
        if (reg && reg.quantidade > 0) {
          producaoPonderada += reg.quantidade * sam
        }
      }
    }
  }

  if (!tempoDisponivelTotal) return 0
  return calcularEficiencia({ producaoPonderada, funcionarios: 1, tempoTrabalhado: tempoDisponivelTotal })
}

export function calcularCapacidadeOpPadrao(ctx, opId) {
  if (!opId) return 0
  const grupo = ctx.mapaProducaoPorOp.get(opId)
  if (!grupo) return 0
  let capacidade = 0
  let tempoRegistrado = 0

  for (const func of grupo.funcionarios) {
    for (const linha of func.linhas || []) {
      const sam = ctx.resolverTempoPadrao(linha)
      if (!sam) continue
      for (const [hora, reg] of Object.entries(linha.registros || {})) {
        if (ctx.horaBloqueadaPorAusencia(func, hora)) continue
        if (reg && reg.quantidade > 0) {
          const minutos = reg.tempoProduzido || ctx.duracaoSlotMinutos(hora)
          capacidade += calcularCapacidade({ funcionarios: 1, tempoTrabalhado: minutos, sam })
          tempoRegistrado += minutos
        }
      }
    }
  }

  if (!tempoRegistrado) {
    for (const func of grupo.funcionarios) {
      const real = func._funcRef || func
      for (const linha of func.linhas || []) {
        const sam = ctx.resolverTempoPadrao(linha) || 60
        const minutosDisponiveis = ctx.calcularMinutosDisponiveisFuncionario(real)
        capacidade += calcularCapacidade({ funcionarios: 1, tempoTrabalhado: minutosDisponiveis, sam })
      }
    }
  }

  return capacidade
}

export function calcularEficienciaFuncionarioPadrao(ctx, funcionario) {
  if (!funcionario?.linhas?.length) return 0
  const real = funcionario._funcRef || funcionario
  let producaoPonderada = 0

  for (const linha of funcionario.linhas) {
    if (!linha?.registros) continue
    const sam = ctx.resolverTempoPadrao(linha)
    for (const [hora, reg] of Object.entries(linha.registros)) {
      if (ctx.horaBloqueadaPorAusencia(funcionario, hora)) continue
      if (reg && reg.quantidade > 0) {
        producaoPonderada += reg.quantidade * sam
      }
    }
  }

  const tempoDisponivel = ctx.calcularMinutosDisponiveisFuncionario(real)
  if (!tempoDisponivel) return 0
  return calcularEficiencia({ producaoPonderada, funcionarios: 1, tempoTrabalhado: tempoDisponivel })
}

export function calcularEficienciaRegistroPadrao(ctx, quantidade, tempoProduzido, linha) {
  const sam = ctx.resolverTempoPadrao(linha)
  if (!quantidade || !tempoProduzido || !sam) return 0
  return calcularEficiencia({
    producaoPonderada: quantidade * sam,
    funcionarios: 1,
    tempoTrabalhado: tempoProduzido,
  })
}

export function calcularEficienciaOpReferencia(ctx, opId) {
  if (!opId) return 0
  const grupo = ctx.mapaProducaoPorOp.get(opId)
  if (!grupo) return 0
  let producaoPonderada = 0
  let tempoDisponivelTotal = 0

  for (const func of grupo.funcionarios) {
    const real = func._funcRef || func
    tempoDisponivelTotal += ctx.calcularMinutosDisponiveisFuncionario(real)

    for (const linha of func.linhas || []) {
      const sam = ctx.resolverTempoEfetivoReferencia(func, linha)
      for (const [hora, reg] of Object.entries(linha.registros || {})) {
        if (ctx.horaBloqueadaPorAusencia(func, hora)) continue
        if (reg && reg.quantidade > 0) {
          producaoPonderada += reg.quantidade * sam
        }
      }
    }
  }

  if (!tempoDisponivelTotal) return 0
  return calcularEficiencia({ producaoPonderada, funcionarios: 1, tempoTrabalhado: tempoDisponivelTotal })
}

export function calcularCapacidadeOpReferencia(ctx, opId) {
  if (!opId) return 0
  const grupo = ctx.mapaProducaoPorOp.get(opId)
  if (!grupo) return 0
  let capacidade = 0
  let tempoRegistrado = 0

  for (const func of grupo.funcionarios) {
    for (const linha of func.linhas || []) {
      const sam = ctx.resolverTempoEfetivoReferencia(func, linha)
      if (!sam) continue
      for (const [hora, reg] of Object.entries(linha.registros || {})) {
        if (ctx.horaBloqueadaPorAusencia(func, hora)) continue
        if (reg && reg.quantidade > 0) {
          const minutos = reg.tempoProduzido || ctx.duracaoSlotMinutos(hora)
          capacidade += calcularCapacidade({ funcionarios: 1, tempoTrabalhado: minutos, sam })
          tempoRegistrado += minutos
        }
      }
    }
  }

  if (!tempoRegistrado) {
    for (const func of grupo.funcionarios) {
      const real = func._funcRef || func
      for (const linha of func.linhas || []) {
        const sam = ctx.resolverTempoEfetivoReferencia(func, linha) || 60
        const minutosDisponiveis = ctx.calcularMinutosDisponiveisFuncionario(real)
        capacidade += calcularCapacidade({ funcionarios: 1, tempoTrabalhado: minutosDisponiveis, sam })
      }
    }
  }

  return capacidade
}

export function calcularEficienciaFuncionarioReferencia(ctx, funcionario) {
  if (!funcionario?.linhas?.length) return 0
  const real = funcionario._funcRef || funcionario
  let producaoPonderada = 0

  for (const linha of funcionario.linhas) {
    if (!linha?.registros) continue
    const sam = ctx.resolverTempoEfetivoReferencia(funcionario, linha)
    for (const [hora, reg] of Object.entries(linha.registros)) {
      if (ctx.horaBloqueadaPorAusencia(funcionario, hora)) continue
      if (reg && reg.quantidade > 0) {
        producaoPonderada += reg.quantidade * sam
      }
    }
  }

  const tempoDisponivel = ctx.calcularMinutosDisponiveisFuncionario(real)
  if (!tempoDisponivel) return 0
  return calcularEficiencia({ producaoPonderada, funcionarios: 1, tempoTrabalhado: tempoDisponivel })
}

export function calcularEficienciaRegistroReferencia(ctx, quantidade, tempoProduzido, linha, funcionario) {
  const sam = ctx.resolverTempoEfetivoReferencia(funcionario, linha)
  if (!quantidade || !tempoProduzido || !sam) return 0
  return calcularEficiencia({
    producaoPonderada: quantidade * sam,
    funcionarios: 1,
    tempoTrabalhado: tempoProduzido,
  })
}

// ── UTILITÁRIOS ───────────────────────────────────────
/**
 * Cor da eficiência — regra SOMENTE VISUAL, não altera nenhum cálculo:
 *   > 75%          → verde    (efic-alta)
 *   > 60% e ≤ 75%  → amarelo  (efic-media)
 *   ≤ 60%          → vermelho (efic-baixa)
 *   sem produção   → neutro
 */
export function getEficClass(pct) {
  const v = Number(pct)
  if (!v || v <= 0) return ''
  if (v > 75) return 'efic-alta'
  if (v > 60) return 'efic-media'
  return 'efic-baixa'
}

/** Reúne tudo num objeto, no padrão dos demais composables. */
export function useCalculosApontamento() {
  return {
    isEtapaFinal,
    calcularTotalLinha,
    calcularTempoUtilizadoLinha,
    calcularEficienciaLinhaPadrao,
    calcularEficienciaLinhaReferencia,
    calcularEficienciaLinhaComRegra,
    resolverTempoEfetivoComRegra,
    calcularPecasPorHoraLinha,
    calcularTotalFuncionario,
    calcularTotalGeral,
    calcularTotalOp,
    calcularFuncionariosOp,
    calcularEficienciaOpPadrao,
    calcularCapacidadeOpPadrao,
    calcularEficienciaFuncionarioPadrao,
    calcularEficienciaRegistroPadrao,
    calcularEficienciaOpReferencia,
    calcularCapacidadeOpReferencia,
    calcularEficienciaFuncionarioReferencia,
    calcularEficienciaRegistroReferencia,
    getEficClass,
  }
}
