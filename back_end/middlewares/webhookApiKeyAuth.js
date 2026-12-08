const config = require('../config/app.config.js');
const stations = require('../Services/CycleCountStations.services');

/**
 * Autenticação do webhook (/cyclecount/webhook).
 *
 * Aceita dois tipos de chave, sem quebrar as câmeras já integradas:
 *  - chave global antiga (`CYCLECOUNT_API_KEY`) -> req.apiKeyType = 'global';
 *  - chave individual da estação (placa ESP32)  -> req.apiKeyType = 'station'.
 *
 * A chave de estação inativa também é recusada aqui.
 */
async function webhookApiKeyAuth(req, res, next) {
    const apiKey = req.headers['x-api-key'];

    if (!apiKey) {
        return res.status(401).json({
            error: 'INVALID_AUTH',
            message: 'API Key ausente. Por favor, forneça o header x-api-key.',
        });
    }

    try {
        if (config.cyclecount.apiKey && apiKey === config.cyclecount.apiKey) {
            req.apiKeyType = 'global';
            return next();
        }

        const station = await stations.findStationByApiKey(apiKey);
        if (!station) {
            console.warn(`[CycleCount][Webhook] Chave inválida. ip=${req.ip}`);
            return res.status(401).json({
                error: 'INVALID_AUTH',
                message: 'API Key inválida.',
            });
        }

        if (station.status !== 'active') {
            console.warn(`[CycleCount][Webhook] Estação inativa: station_id=${station.stationId}`);
            return res.status(403).json({
                error: 'STATION_INACTIVE',
                message: 'Estação desativada. Ative a estação no Linha Tex.',
            });
        }

        req.station = station;
        req.apiKeyType = 'station';
        return next();
    } catch (err) {
        console.error('[CycleCount][Webhook] Erro ao validar API Key:', err.message);
        return res.status(500).json({
            error: 'AUTH_ERROR',
            message: 'Erro ao validar a API Key.',
        });
    }
}

module.exports = webhookApiKeyAuth;
