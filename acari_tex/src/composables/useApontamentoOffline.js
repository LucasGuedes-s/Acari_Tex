// ── PERSISTÊNCIA OFFLINE DO APONTAMENTO ────────────────────────────────
// Etapas selecionadas (IndexedDB com fallback para localStorage),
// produção pendente (localStorage) e escolha de tempo referência.

// ── ETAPAS SELECIONADAS (IndexedDB / fallback localStorage) ────────────
export const OFFLINE_DB_NAME = 'apontamento-offline'
export const OFFLINE_DB_VERSION = 1
export const OFFLINE_STORE_NAME = 'etapasSelecionadas'
export const OFFLINE_FALLBACK_KEY = 'apontamento-etapas-offline-fallback'

let _offlineDbPromise = null

export function abrirOfflineDB() {
  if (typeof window === 'undefined' || !window.indexedDB) return Promise.resolve(null)
  if (_offlineDbPromise) return _offlineDbPromise

  _offlineDbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(OFFLINE_DB_NAME, OFFLINE_DB_VERSION)

      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(OFFLINE_STORE_NAME)) {
          db.createObjectStore(OFFLINE_STORE_NAME, { keyPath: 'chave' })
        }
      }

      req.onsuccess = () => resolve(req.result)
      req.onerror = () => {
        console.warn('IndexedDB indisponível, usando localStorage como fallback offline.')
        resolve(null)
      }
    } catch (err) {
      console.warn('Erro ao abrir IndexedDB, usando localStorage como fallback.', err)
      resolve(null)
    }
  })

  return _offlineDbPromise
}

export function lerFallbackLocalStorage(chaveLS) {
  try {
    const bruto = localStorage.getItem(chaveLS)
    return bruto ? JSON.parse(bruto) : {}
  } catch {
    return {}
  }
}

export function escreverFallbackLocalStorage(chaveLS, mapa) {
  try {
    localStorage.setItem(chaveLS, JSON.stringify(mapa))
  } catch (err) {
    console.warn('Não foi possível gravar fallback offline no localStorage.', err)
  }
}

export const etapaOfflineStore = {
  async salvar(registro) {
    const db = await abrirOfflineDB()
    if (db) {
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(OFFLINE_STORE_NAME, 'readwrite')
          tx.objectStore(OFFLINE_STORE_NAME).put(registro)
          tx.oncomplete = () => resolve(true)
          tx.onerror = () => resolve(false)
        } catch {
          resolve(false)
        }
      })
    }
    const mapa = lerFallbackLocalStorage(OFFLINE_FALLBACK_KEY)
    mapa[registro.chave] = registro
    escreverFallbackLocalStorage(OFFLINE_FALLBACK_KEY, mapa)
    return true
  },

  async remover(chave) {
    const db = await abrirOfflineDB()
    if (db) {
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(OFFLINE_STORE_NAME, 'readwrite')
          tx.objectStore(OFFLINE_STORE_NAME).delete(chave)
          tx.oncomplete = () => resolve(true)
          tx.onerror = () => resolve(false)
        } catch {
          resolve(false)
        }
      })
    }
    const mapa = lerFallbackLocalStorage(OFFLINE_FALLBACK_KEY)
    delete mapa[chave]
    escreverFallbackLocalStorage(OFFLINE_FALLBACK_KEY, mapa)
    return true
  },

  async listarPorData(data) {
    const db = await abrirOfflineDB()
    if (db) {
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(OFFLINE_STORE_NAME, 'readonly')
          const req = tx.objectStore(OFFLINE_STORE_NAME).getAll()
          req.onsuccess = () => resolve((req.result || []).filter(r => r.data === data))
          req.onerror = () => resolve([])
        } catch {
          resolve([])
        }
      })
    }
    const mapa = lerFallbackLocalStorage(OFFLINE_FALLBACK_KEY)
    return Object.values(mapa).filter(r => r.data === data)
  },
}

export function chaveEtapaOffline(funcionarioId, opId, etapaId, data, tipo) {
  return `${funcionarioId}::${data}::${opId || 'sem-op'}::${etapaId}::${tipo}`
}

export async function persistirEtapaOffline(funcionario, linha, dataSelecionada) {
  if (!linha?.etapaId) return
  const real = funcionario?._funcRef || funcionario
  const chave = chaveEtapaOffline(real.email, linha.opId, linha.etapaId, dataSelecionada, linha.tipo)
  await etapaOfflineStore.salvar({
    chave,
    funcionarioId: real.email,
    opId: linha.opId || null,
    etapaId: linha.etapaId,
    data: dataSelecionada,
    tipoLinha: linha.tipo,
    horarioSelecao: new Date().toISOString(),
  })
}

export async function removerEtapaOfflineSeExistir(funcionario, opId, etapaId, tipo, dataSelecionada) {
  if (!etapaId) return
  const real = funcionario?._funcRef || funcionario
  const chave = chaveEtapaOffline(real.email, opId, etapaId, dataSelecionada, tipo)
  await etapaOfflineStore.remover(chave)
}

export async function restaurarEtapasOffline({
  dataSelecionada,
  funcionariosDia,
  novaLinha,
  aplicarDadosDaEtapa,
  salvarMetaDia,
}) {
  const registros = await etapaOfflineStore.listarPorData(dataSelecionada)
  if (!registros.length) return

  let algumaRestauracao = false

  for (const registro of registros) {
    const funcionario = funcionariosDia.find(f => f.email === registro.funcionarioId)
    if (!funcionario) continue

    const jaConfirmadoPeloServidor = (funcionario.linhas || []).some(
      l => l.etapaId === registro.etapaId && (l.opId || null) === (registro.opId || null)
    )
    if (jaConfirmadoPeloServidor) {
      await etapaOfflineStore.remover(registro.chave)
      continue
    }

    let linha = null
    if (registro.tipoLinha === 'principal') {
      linha = (funcionario.linhas || []).find(l => l.tipo === 'principal' && !l.etapaId)
    }
    if (!linha) {
      linha = novaLinha('extra')
      if (!Array.isArray(funcionario.linhas)) funcionario.linhas = []
      funcionario.linhas.push(linha)
    }

    linha.etapaId = registro.etapaId
    linha.opId = registro.opId
    aplicarDadosDaEtapa(funcionario, linha)
    algumaRestauracao = true
  }

  if (algumaRestauracao) {
    salvarMetaDia()
  }
}

// ── PRODUÇÃO PENDENTE (localStorage) ───────────────────────────────────
// Todo valor digitado é gravado IMEDIATAMENTE (sem debounce), com chave única
// por estabelecimento + data + funcionário + OP + etapa + hora.
export const LS_PRODUCAO_PREFIXO = 'apontamento_producao_pendente'

export function chaveLocalStorageProducao(estabelecimento, data, funcionarioId, opId, etapaId, hora) {
  return `${LS_PRODUCAO_PREFIXO}::${estabelecimento}::${data}::${funcionarioId}::${opId || 'sem-op'}::${etapaId}::${hora}`
}

export function salvarPendenteLocalStorage(chaveLS, valor) {
  try {
    localStorage.setItem(chaveLS, JSON.stringify({ ...valor, timestamp: Date.now() }))
  } catch (err) {
    console.warn('Não foi possível gravar no localStorage (camada anti-perda).', err)
  }
}

export function lerPendenteLocalStorage(chaveLS) {
  try {
    const bruto = localStorage.getItem(chaveLS)
    return bruto ? JSON.parse(bruto) : null
  } catch {
    return null
  }
}

export function removerPendenteLocalStorage(chaveLS) {
  try {
    localStorage.removeItem(chaveLS)
  } catch (err) {
    console.warn('Não foi possível remover a chave do localStorage.', err)
  }
}

/** Lista todas as chaves pendentes de um estabelecimento+data específicos. */
export function listarChavesPendentesLocalStorage(estabelecimento, data) {
  const prefixoAlvo = `${LS_PRODUCAO_PREFIXO}::${estabelecimento}::${data}::`
  const chaves = []
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i)
    if (k && k.startsWith(prefixoAlvo)) chaves.push(k)
  }
  return chaves
}

// ── ESCOLHA DE TEMPO (Ficha x Referência) ──────────────────────────────
export const LS_TEMPO_REF_PREFIXO = 'apontamento_tempo_referencia_escolhido'

export function chaveLocalStorageTempoRef(estabelecimento, data, funcionarioId, opId, etapaId) {
  return `${LS_TEMPO_REF_PREFIXO}::${estabelecimento}::${data}::${funcionarioId}::${opId || 'sem-op'}::${etapaId}`
}

export function salvarTempoRefLocalStorage(chaveLS, valor) {
  try {
    localStorage.setItem(chaveLS, JSON.stringify(valor))
  } catch (err) {
    console.warn('Erro ao salvar tempo referência no localStorage.', err)
  }
}

export function lerTempoRefLocalStorage(chaveLS) {
  try {
    const bruto = localStorage.getItem(chaveLS)
    return bruto ? JSON.parse(bruto) : null
  } catch {
    return null
  }
}

/** Reúne tudo num objeto, no padrão dos demais composables. */
export function useApontamentoOffline() {
  return {
    abrirOfflineDB,
    lerFallbackLocalStorage,
    escreverFallbackLocalStorage,
    etapaOfflineStore,
    chaveEtapaOffline,
    persistirEtapaOffline,
    removerEtapaOfflineSeExistir,
    restaurarEtapasOffline,
    chaveLocalStorageProducao,
    salvarPendenteLocalStorage,
    lerPendenteLocalStorage,
    removerPendenteLocalStorage,
    listarChavesPendentesLocalStorage,
    chaveLocalStorageTempoRef,
    salvarTempoRefLocalStorage,
    lerTempoRefLocalStorage,
  }
}
