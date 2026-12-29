-- Fechamento do ciclo previsto × realizado das realocações.
-- Migração ADITIVA: adiciona apenas colunas anuláveis na tabela existente.

ALTER TABLE `RealocacaoInteligente`
  ADD COLUMN `realizadoEm` DATETIME(3) NULL,
  ADD COLUMN `eficienciaDestinoRealizada` DOUBLE NULL,
  ADD COLUMN `diferencaDestinoPp` DOUBLE NULL,
  ADD COLUMN `erroAbsolutoPp` DOUBLE NULL;
