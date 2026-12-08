const config = {
    jwtSecret: process.env.JWT_SECRET,
    cyclecount: {
        // Chave global usada pelas câmeras (e pela API externa do CycleCount).
        apiKey: process.env.CYCLECOUNT_API_KEY,
        // Janela de tolerância para eventos atrasados da placa (queda de internet).
        // Eventos de sessões já encerradas dentro desta janela ainda são aceitos.
        closedSessionGraceMs: Number(process.env.CYCLECOUNT_EVENT_GRACE_MS || 24 * 60 * 60 * 1000),
    }
}
module.exports = config;
