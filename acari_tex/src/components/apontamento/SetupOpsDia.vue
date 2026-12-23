<template>
  <!-- SETUP CARD -->
  <div class="setup-card">
    <div class="setup-topbar">
      <div class="setup-title">
        <div class="setup-icon">⚙️</div>
        <div>
          <h3>Configuração do Dia</h3>
          <span>{{ funcionariosDia.length }} funcionários ativos</span>
        </div>
      </div>
    </div>

    <!-- OPs ATIVAS -->
    <div class="ops-section">
      <div class="ops-list">
        <div v-for="(op, idx) in opsAtivas" :key="op._uid" class="op-card">
          <div class="op-card-header">
            <span class="op-badge">OP {{ idx + 1 }}</span>
            <button v-if="opsAtivas.length > 1" class="btn-remove-op" @click="$emit('remover-op', idx)">×</button>
          </div>

          <div class="op-fields">
            <div class="field field-op">
              <label>Ordem de Produção</label>
              <select v-model="op.pecaId" @change="$emit('salvar-meta')">
                <option value="">Selecione uma OP</option>
                <option v-for="peca in pecasDisponiveis(op.pecaId)" :key="peca.id_da_op" :value="peca.id_da_op">
                  {{ peca.descricao }}
                </option>
              </select>
            </div>

            <div class="field field-meta">
              <label>Meta do Dia</label>
              <div class="meta-input-wrap">
                <input
                  v-model.number="op.metaDia"
                  type="number"
                  min="0"
                  placeholder="0"
                  class="meta-input"
                  @input="$emit('salvar-meta')"
                />
                <span class="meta-suffix">peças</span>
              </div>
            </div>

            <div class="field field-total">
              <label>Produção Atual</label>
              <div class="total-box">{{ totalOp(op.pecaId) }}</div>
            </div>
          </div>

          <!-- BARRA DE PROGRESSO -->
          <div v-if="op.metaDia > 0 && op.pecaId" class="meta-progress">
            <div class="meta-progress-top">
              <span>Progresso</span>
              <strong>{{ totalOp(op.pecaId) }} / {{ op.metaDia }}</strong>
            </div>
            <div class="progress-bar">
              <div
                class="progress-fill"
                :style="{ width: Math.min((totalOp(op.pecaId) / op.metaDia) * 100, 100) + '%' }"
              ></div>
            </div>
            <div class="progress-footer">
              <span>{{ Math.round((totalOp(op.pecaId) / op.metaDia) * 100) || 0 }}% concluído</span>
              <span>Faltam {{ Math.max(op.metaDia - totalOp(op.pecaId), 0) }} peças</span>
            </div>
          </div>
        </div>

        <!--
          OPs descobertas a partir dos REGISTROS DE PRODUÇÃO que não estão
          mais entre as OPs configuradas no topo. A identificação/dedup é
          sempre pelo pecaId (ver sincronizarOpsExtras).
        -->
        <div v-for="op in opsExtras" :key="op._uid" class="op-card op-card--historico">
          <div class="op-card-header">
            <span class="op-badge op-badge--historico">🗄️ Fora da lista ativa</span>
          </div>

          <div class="op-fields">
            <div class="field field-op">
              <label>Ordem de Produção</label>
              <div class="op-fixa" :title="op.pecaId">{{ nomeOp(op.pecaId) }}</div>
            </div>

            <div class="field field-meta">
              <label>Meta do Dia</label>
              <div class="meta-input-wrap">
                <input
                  v-model.number="op.metaDia"
                  type="number"
                  min="0"
                  placeholder="0"
                  class="meta-input"
                  @input="$emit('salvar-meta')"
                />
                <span class="meta-suffix">peças</span>
              </div>
            </div>

            <div class="field field-total">
              <label>Produção Atual</label>
              <div class="total-box">{{ totalOp(op.pecaId) }}</div>
            </div>
          </div>

          <div v-if="op.metaDia > 0" class="meta-progress">
            <div class="meta-progress-top">
              <span>Progresso</span>
              <strong>{{ totalOp(op.pecaId) }} / {{ op.metaDia }}</strong>
            </div>
            <div class="progress-bar">
              <div
                class="progress-fill"
                :style="{ width: Math.min((totalOp(op.pecaId) / op.metaDia) * 100, 100) + '%' }"
              ></div>
            </div>
            <div class="progress-footer">
              <span>{{ Math.round((totalOp(op.pecaId) / op.metaDia) * 100) || 0 }}% concluído</span>
              <span>Faltam {{ Math.max(op.metaDia - totalOp(op.pecaId), 0) }} peças</span>
            </div>
          </div>
        </div>
      </div>

      <button class="btn-add-op" @click="$emit('adicionar-op')">
        <span>+</span> Nova OP
      </button>
    </div>

    <div v-if="(opsAtivas.length + opsExtras.length) > 1" class="total-geral-row">
      <span>Total geral de todas as OPs:</span>
      <div class="total-box-sm">{{ totalGeral }}</div>
    </div>
  </div>
</template>

<script>
export default {
  name: 'SetupOpsDia',

  props: {
    opsAtivas: { type: Array, default: () => [] },
    opsExtras: { type: Array, default: () => [] },
    funcionariosDia: { type: Array, default: () => [] },
    pecas: { type: Array, default: () => [] },
    nomeOp: { type: Function, default: (pecaId) => pecaId },
    totalOp: { type: Function, default: () => 0 },
    totalGeral: { type: Number, default: 0 },
  },

  emits: ['adicionar-op', 'remover-op', 'salvar-meta'],

  methods: {
    pecasDisponiveis(pecaIdAtual) {
      const selecionadas = this.opsAtivas.map(o => o.pecaId).filter(id => id && id !== pecaIdAtual)
      return this.pecas.filter(p => !selecionadas.includes(p.id_da_op))
    },
  },
}
</script>

<style scoped>
/* ── SETUP CARD ─────────────────────────────────────── */
.setup-card {
  background: linear-gradient(135deg, #ffffff, #f8fcf9);
  border-radius: 24px;
  border: 1px solid #dceee3;
  padding: 1.4rem;
  margin-bottom: 1rem;
  box-shadow: 0 4px 18px rgba(0, 0, 0, .03);
}

.setup-topbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  margin-bottom: 1.4rem;
  flex-wrap: wrap;
}

.setup-title {
  display: flex;
  align-items: center;
  gap: 14px;
}

.setup-icon {
  width: 52px;
  height: 52px;
  border-radius: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, #0d6632, #118a43);
  color: white;
  font-size: 22px;
  box-shadow: 0 8px 20px rgba(13, 102, 50, .2);
}

.setup-title h3 {
  margin: 0;
  font-size: 23px;
  color: #052e14;
}

.setup-title span {
  font-size: 14px;
  color: #72907e;
}

/* ── OPs SECTION ────────────────────────────────────── */
.ops-section {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.ops-list {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
}

.op-card {
  flex: 1 1 340px;
  background: white;
  border: 1px solid #dceee3;
  border-radius: 18px;
  padding: 1rem 1.1rem;
  display: flex;
  flex-direction: column;
  gap: .75rem;
  box-shadow: 0 2px 10px rgba(0, 0, 0, .03);
}

.op-card--historico {
  background: linear-gradient(135deg, #fefcf6, #faf8f2);
  border-color: #e6ddc0;
}

.op-badge--historico {
  color: #7a6a2e;
  background: #f0ead2;
}

.op-fixa {
  height: 46px;
  display: flex;
  align-items: center;
  border-radius: 13px;
  border: 1px dashed #dceee3;
  background: #f7faf8;
  padding: 0 12px;
  font-size: 14px;
  font-weight: 700;
  color: #4c6656;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.op-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.op-badge {
  font-size: 12px;
  font-weight: 800;
  letter-spacing: .06em;
  color: #0d6632;
  background: #e7f8ef;
  border-radius: 8px;
  padding: 3px 10px;
  text-transform: uppercase;
}

.btn-remove-op {
  width: 26px;
  height: 26px;
  border: none;
  border-radius: 8px;
  background: #ffecec;
  color: #d93b3b;
  font-size: 16px;
  font-weight: 700;
  cursor: pointer;
  line-height: 1;
}

.op-fields {
  display: grid;
  grid-template-columns: 1fr 180px 120px;
  gap: .75rem;
  align-items: end;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field label {
  font-size: 12px;
  font-weight: 700;
  color: #648673;
  padding-left: 2px;
}

.field select {
  height: 46px;
  border-radius: 13px;
  border: 1px solid #dceee3;
  background: white;
  padding: 0 12px;
  font-family: inherit;
  font-size: 14px;
  width: 100%;
  transition: .2s;
}

.field select:focus {
  border-color: #118a43;
  box-shadow: 0 0 0 4px rgba(17, 138, 67, .08);
  outline: none;
}

.meta-input-wrap {
  height: 46px;
  border-radius: 13px;
  border: 1px solid #dceee3;
  background: white;
  display: flex;
  align-items: center;
  overflow: hidden;
  transition: .2s;
}

.meta-input-wrap:focus-within {
  border-color: #118a43;
  box-shadow: 0 0 0 4px rgba(17, 138, 67, .08);
}

.meta-input {
  flex: 1;
  height: 100%;
  border: none;
  background: transparent;
  padding: 0 12px;
  font-size: 17px;
  font-weight: 700;
  color: #052e14;
}

.meta-input:focus {
  outline: none;
}

.meta-suffix {
  height: 100%;
  padding: 0 12px;
  display: flex;
  align-items: center;
  background: #f2f8f4;
  border-left: 1px solid #e2eee7;
  color: #5d8470;
  font-size: 12px;
  font-weight: 700;
}

.total-box {
  height: 46px;
  border-radius: 13px;
  background: linear-gradient(135deg, #0d6632, #118a43);
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 23px;
  font-weight: 800;
  box-shadow: 0 6px 16px rgba(13, 102, 50, .2);
}

.meta-progress {
  margin-top: .25rem;
  padding: .85rem 1rem;
  border-radius: 14px;
  background: linear-gradient(135deg, #f7fcf9, #edf7f1);
  border: 1px solid #dceee3;
}

.meta-progress-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
  font-size: 13px;
  color: #537664;
}

.meta-progress-top strong {
  color: #052e14;
  font-size: 14px;
}

.progress-bar {
  width: 100%;
  height: 12px;
  border-radius: 999px;
  background: #dceee3;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #0d6632, #20b15a);
  transition: width .3s ease;
}

.progress-footer {
  margin-top: 8px;
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: #648673;
}

.btn-add-op {
  align-self: flex-start;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 40px;
  padding: 0 18px;
  border: 2px dashed #b2d9c0;
  border-radius: 13px;
  background: transparent;
  color: #0d6632;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: .2s;
  font-family: inherit;
}

.btn-add-op:hover {
  background: #edf7f1;
  border-color: #0d6632;
}

.btn-add-op span {
  font-size: 18px;
  line-height: 1;
}

.total-geral-row {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  margin-top: 1rem;
  padding-top: 1rem;
  border-top: 1px solid #e6f2ea;
  font-size: 14px;
  font-weight: 700;
  color: #537664;
}

.total-box-sm {
  min-width: 80px;
  height: 40px;
  border-radius: 12px;
  background: linear-gradient(135deg, #0d6632, #118a43);
  color: white;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 19px;
  font-weight: 800;
  box-shadow: 0 4px 12px rgba(13, 102, 50, .2);
  padding: 0 16px;
}

@media (max-width: 1024px) {
  .op-fields {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .progress-footer {
    flex-direction: column;
    gap: 4px;
  }

  .ops-list {
    flex-direction: column;
  }
}
</style>
