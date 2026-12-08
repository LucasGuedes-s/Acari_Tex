const stations = require('../Services/CycleCountStations.services');

/**
 * Autenticação de placa (ESP32) por chave individual da estação.
 *
 * - A chave vai no header `x-api-key`.
 * - A chave é comparada como hash SHA-256 (nunca em texto puro).
 * - A estação precisa estar ativa.
 * - Quando a rota informa `:station_id`, a chave obrigatoriamente pertence
 *   a essa estação.
 *
 * Requisições autenticadas por aqui recebem `req.station` e
 * `req.apiKeyType = 'station'`.
 */
async function stationApiKeyAuth(req, res, next) {
    const apiKey = req.headers['x-api-key'];

    if (!apiKey) {
        return res.status(401).json({
            error: 'INVALID_AUTH',
            message: 'API Key ausente. Por favor, forneça o header x-api-key.',
        });
    }

    try {
        const station = await stations.findStationByApiKey(apiKey);

        if (!station) {
            console.warn(`[CycleCount][Auth] Chave de estação inválida. ip=${req.ip}, rota=${req.originalUrl}`);
            return res.status(401).json({
                error: 'INVALID_AUTH',
                message: 'API Key inválida.',
            });
        }

        if (station.status !== 'active') {
            console.warn(`[CycleCount][Auth] Estação inativa: station_id=${station.stationId}`);
            return res.status(403).json({
                error: 'STATION_INACTIVE',
                message: 'Estação desativada. Ative a estação no Linha Tex.',
            });
        }

        if (req.params.station_id && req.params.station_id !== station.stationId) {
            console.warn(`[CycleCount][Auth] Chave da estação ${station.stationId} usada na rota da estação ${req.params.station_id}`);
            return res.status(403).json({
                error: 'STATION_KEY_MISMATCH',
                message: 'A API Key não pertence a esta estação.',
            });
        }

        req.station = station;
        req.apiKeyType = 'station';
        return next();
    } catch (err) {
        console.error('[CycleCount][Auth] Erro ao validar chave da estação:', err.message);
        return res.status(500).json({
            error: 'AUTH_ERROR',
            message: 'Erro ao validar a API Key.',
        });
    }
}

module.exports = stationApiKeyAuth;
