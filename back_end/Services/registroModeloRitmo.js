const fs = require('node:fs/promises')
const path = require('node:path')
const { createHash, randomUUID } = require('node:crypto')
const { treinar } = require('./modeloRitmo')

// Uma versão por banco e estabelecimento. O arquivo contém apenas pesos e métricas.
const pasta = path.resolve(__dirname, '../.modelos')
const emCurso = new Map()

async function carregarOuTreinar(arquivo, perfis, hoje) {
  let anterior
  try {
    const salvo = JSON.parse(await fs.readFile(arquivo, 'utf8'))
    const idade = (Date.parse(hoje) - Date.parse(salvo.treinadoEm)) / 86400000
    if (idade >= 0 && typeof salvo.ativo === 'boolean' &&
        (!salvo.ativo || (salvo.pesos?.length === 4 && salvo.pesos.every(Number.isFinite)))) {
      if (idade < 7) return salvo
      anterior = salvo
    }
  } catch (erro) {
    if (erro.code !== 'ENOENT') console.warn('Modelo de ritmo ilegível. Recalculando.')
  }
  const modelo = treinar(perfis, hoje, anterior)
  try {
    await fs.mkdir(pasta, { recursive: true })
    const temporario = arquivo + '.' + randomUUID()
    await fs.writeFile(temporario, JSON.stringify(modelo), { mode: 0o600 })
    await fs.rename(temporario, arquivo)
  } catch {
    console.warn('Modelo de ritmo calculado sem armazenamento local.')
  }
  return modelo
}

async function obterModelo(cnpj, perfis, hoje) {
  const id = createHash('sha256').update(JSON.stringify([process.env.DATABASE_URL, cnpj])).digest('hex')
  const arquivo = path.join(pasta, `ritmo-v1-${id}.json`)
  if (!emCurso.has(arquivo)) {
    emCurso.set(arquivo, carregarOuTreinar(arquivo, perfis, hoje)
      .catch(() => ({ ativo: false, motivo: 'indisponivel' }))
      .finally(() => emCurso.delete(arquivo)))
  }
  return emCurso.get(arquivo)
}

module.exports = { obterModelo }
