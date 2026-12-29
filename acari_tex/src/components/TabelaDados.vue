<template>
  <div class="tabela-dados-rolagem" :class="{ 'tabela-dados-rolagem--responsiva': responsiva }">
    <table class="tabela-dados" :class="classeTabela">
      <thead>
        <tr>
          <th
            v-for="coluna in colunasNormalizadas"
            :key="coluna.key"
            :class="coluna.class"
            :style="estiloColuna(coluna)"
            scope="col"
          >
            {{ coluna.label }}
          </th>
        </tr>
      </thead>

      <tbody>
        <template v-if="linhas && linhas.length">
          <tr
            v-for="(linha, indice) in linhas"
            :key="chaveLinha(linha, indice)"
            :class="[
              rowClass ? rowClass(linha, indice) : '',
              { 'tabela-dados-linha--clicavel': clicavel },
            ]"
            @click="clicavel && $emit('linha-click', linha, indice)"
          >
            <td
              v-for="coluna in colunasNormalizadas"
              :key="coluna.key"
              :class="coluna.class"
              :style="estiloColuna(coluna)"
            >
              <slot
                :name="`celula-${coluna.key}`"
                :linha="linha"
                :coluna="coluna"
                :indice="indice"
                :valor="valorDaLinha(linha, coluna)"
              >
                {{ formatarValor ? formatarValor(valorDaLinha(linha, coluna), linha, coluna) : valorDaLinha(linha, coluna) }}
              </slot>
            </td>
          </tr>
        </template>

        <tr v-else>
          <td :colspan="colunasNormalizadas.length" class="tabela-dados-vazio">
            <slot name="vazio">{{ textoVazio }}</slot>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script>
export default {
  name: 'TabelaDados',

  props: {
    colunas: { type: Array, required: true },
    linhas: { type: Array, default: () => [] },
    rowKey: { type: [String, Function], default: '' },
    textoVazio: { type: String, default: 'Nenhum registro encontrado.' },
    classeTabela: { type: [String, Array, Object], default: '' },
    clicavel: { type: Boolean, default: false },
    rowClass: { type: Function, default: null },
    formatarValor: { type: Function, default: null },
    responsiva: { type: Boolean, default: true },
  },

  emits: ['linha-click'],

  computed: {
    colunasNormalizadas() {
      return (this.colunas || []).map((coluna, indice) => {
        if (typeof coluna === 'string') {
          return { key: coluna, label: coluna };
        }
        return {
          key: coluna.key ?? coluna.campo ?? String(indice),
          label: coluna.label ?? coluna.titulo ?? coluna.key ?? '',
          class: coluna.class ?? coluna.classe ?? '',
          style: coluna.style ?? null,
          width: coluna.width ?? null,
          valor: coluna.valor ?? coluna.formatar ?? null,
        };
      });
    },
  },

  methods: {
    chaveLinha(linha, indice) {
      if (typeof this.rowKey === 'function') return this.rowKey(linha, indice);
      if (this.rowKey && linha && typeof linha === 'object') {
        return linha[this.rowKey] ?? indice;
      }
      if (linha && typeof linha === 'object') {
        return linha.id ?? linha.codigo ?? linha.cnpj ?? linha[this.colunasNormalizadas[0]?.key] ?? indice;
      }
      return indice;
    },

    valorDaLinha(linha, coluna) {
      if (typeof coluna.valor === 'function') return coluna.valor(linha);
      if (!linha || !coluna.key) return '';
      if (!String(coluna.key).includes('.')) return linha[coluna.key];
      return String(coluna.key)
        .split('.')
        .reduce((valor, parte) => (valor == null ? undefined : valor[parte]), linha);
    },

    estiloColuna(coluna) {
      const estilo = coluna.style ? { ...coluna.style } : {};
      if (coluna.width) estilo.width = coluna.width;
      return estilo;
    },
  },
};
</script>

<style scoped>
.tabela-dados-rolagem {
  width: 100%;
  overflow-x: auto;
}

.tabela-dados {
  width: 100%;
  border-collapse: collapse;
  text-align: left;
}

.tabela-dados th {
  padding: 13px 12px;
  border-bottom: 1px solid #e8eee9;
  background: #f7f9f7;
  color: #64748b;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
}

.tabela-dados td {
  padding: 14px 12px;
  border-bottom: 1px solid #eef1ee;
  color: #26372e;
  font-size: 13px;
  vertical-align: middle;
}

.tabela-dados tbody tr:last-child td {
  border-bottom: none;
}

.tabela-dados tbody tr:hover td {
  background: #f8fbf9;
}

.tabela-dados-linha--clicavel {
  cursor: pointer;
}

.tabela-dados-vazio {
  padding: 28px 12px !important;
  color: #6b7280 !important;
  text-align: center;
}

@media (max-width: 768px) {
  .tabela-dados-rolagem--responsiva .tabela-dados {
    min-width: 680px;
  }
}
</style>
