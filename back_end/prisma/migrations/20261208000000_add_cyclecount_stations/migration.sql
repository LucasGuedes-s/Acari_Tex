-- Integração do sensor de vibração ESP32 com o módulo CycleCount.
-- Migração ADITIVA: cria a tabela de estações, adiciona o índice que garante
-- uma única sessão aberta por estação e estende CycleCountAdjustment para os
-- ajustes enviados pela placa. Nenhum dado existente é apagado ou reescrito.

-- CreateTable
CREATE TABLE `CycleCountStation` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `stationId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `estabelecimentoCnpj` VARCHAR(191) NOT NULL,
    `apiKeyHash` VARCHAR(64) NOT NULL,
    `apiKeyHint` VARCHAR(16) NOT NULL,
    `status` VARCHAR(191) NOT NULL DEFAULT 'active',
    `lastSeenAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `CycleCountStation_stationId_key`(`stationId`),
    UNIQUE INDEX `CycleCountStation_apiKeyHash_key`(`apiKeyHash`),
    INDEX `CycleCountStation_estabelecimentoCnpj_idx`(`estabelecimentoCnpj`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `CycleCountStation`
ADD CONSTRAINT `CycleCountStation_estabelecimentoCnpj_fkey`
FOREIGN KEY (`estabelecimentoCnpj`)
REFERENCES `Estabelecimento`(`cnpj`)
ON DELETE RESTRICT
ON UPDATE CASCADE;

-- Uma sessão aberta por estação: índice unique sobre `activeStationKey`.
-- Sessões encerradas ficam com NULL (MySQL aceita vários NULL em índice unique).
ALTER TABLE `CycleCountSession`
ADD COLUMN `activeStationKey` VARCHAR(191) NULL;

-- Backfill defensivo: apenas estações com UMA única sessão aberta recebem a chave.
UPDATE `CycleCountSession` s
JOIN (
    SELECT `stationId`, MAX(`id`) AS keepId
    FROM `CycleCountSession`
    WHERE `status` = 'active'
    GROUP BY `stationId`
    HAVING COUNT(*) = 1
) g ON g.keepId = s.id
SET s.`activeStationKey` = s.`stationId`;

CREATE UNIQUE INDEX `CycleCountSession_activeStationKey_key` ON `CycleCountSession`(`activeStationKey`);

-- CycleCountAdjustment: identificador de idempotência e contexto da sessão.
ALTER TABLE `CycleCountAdjustment`
ADD COLUMN `eventId` VARCHAR(191) NULL,
ADD COLUMN `sessionId` VARCHAR(191) NULL,
ADD COLUMN `stationId` VARCHAR(191) NULL,
ADD COLUMN `refCycleId` INTEGER NULL,
ADD COLUMN `source` VARCHAR(191) NULL,
ADD COLUMN `rawPayload` JSON NULL;

-- Regra antiga: um único ajuste por evento. Agora a idempotência é por `eventId`,
-- o que permite ajustes repetidos (com ids distintos) sem violar o schema.
ALTER TABLE `CycleCountAdjustment`
DROP INDEX `CycleCountAdjustment_cycleCountEventId_key`;

CREATE UNIQUE INDEX `CycleCountAdjustment_eventId_key` ON `CycleCountAdjustment`(`eventId`);
CREATE INDEX `CycleCountAdjustment_sessionId_idx` ON `CycleCountAdjustment`(`sessionId`);

-- AddForeignKey
ALTER TABLE `CycleCountAdjustment`
ADD CONSTRAINT `CycleCountAdjustment_sessionId_fkey`
FOREIGN KEY (`sessionId`)
REFERENCES `CycleCountSession`(`sessionId`)
ON DELETE SET NULL
ON UPDATE CASCADE;
