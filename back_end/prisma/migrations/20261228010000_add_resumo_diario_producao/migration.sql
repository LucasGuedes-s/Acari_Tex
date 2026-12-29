-- Resumos diários de produção por profissional, etapa e OP.
-- Migração ADITIVA: cria apenas tabelas novas.
-- opId usa 0 quando não há OP, porque no MySQL um índice único com NULL
-- permite várias linhas iguais.

CREATE TABLE `ResumoDiarioProducao` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `estabelecimentoCnpj` VARCHAR(191) NOT NULL,
  `dia` VARCHAR(191) NOT NULL,
  `funcionarioEmail` VARCHAR(191) NOT NULL,
  `etapaId` INTEGER NOT NULL,
  `opId` INTEGER NOT NULL DEFAULT 0,
  `registros` INTEGER NOT NULL DEFAULT 0,
  `producao` DOUBLE NOT NULL DEFAULT 0,
  `producaoPonderada` DOUBLE NOT NULL DEFAULT 0,
  `tempoTrabalhado` DOUBLE NOT NULL DEFAULT 0,
  `minutoInicio` INTEGER NULL,
  `ultimoMinuto` INTEGER NULL,
  `atualizadoEm` DATETIME(3) NOT NULL,

  UNIQUE INDEX `ResumoDiarioProducao_chave_unica`(`estabelecimentoCnpj`, `dia`, `funcionarioEmail`, `etapaId`, `opId`),
  INDEX `ResumoDiarioProducao_estabelecimentoCnpj_dia_idx`(`estabelecimentoCnpj`, `dia`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `ResumoDiarioSync` (
  `id` INTEGER NOT NULL AUTO_INCREMENT,
  `estabelecimentoCnpj` VARCHAR(191) NOT NULL,
  `dia` VARCHAR(191) NOT NULL,
  `atualizadoEm` DATETIME(3) NOT NULL,

  UNIQUE INDEX `ResumoDiarioSync_estabelecimentoCnpj_dia_key`(`estabelecimentoCnpj`, `dia`),
  PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
