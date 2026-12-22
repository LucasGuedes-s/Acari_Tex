const express = require('express');
const zlib = require('zlib');
const app = express();
const cors = require('cors');
require('dotenv').config();
require('./opStatusCron')
const { S3Client, PutObjectCommand } = require("@aws-sdk/client-s3");
const multer = require("multer");
const { limparNotificacoesAntigas } = require('./Services/Dashboard.services');
const cacheResposta = require('./utils/cacheResposta');
const cron = require('node-cron');
const { concluirOpsAutomaticamente } = require('./Services/OP.services');
cron.schedule("0 19 * * 1-5", async () => {

    console.log("🔄 Verificando OPs para conclusão automática...");

    try {

        const quantidade = await concluirOpsAutomaticamente();
        cacheResposta.invalidarTudo();
        const notificacoes = await limparNotificacoesAntigas(); // Limpa notificações antigas
        console.log(`✅ ${quantidade} OP(s) concluída(s) automaticamente.`);
        console.log(`✅ ${notificacoes} notificação(ões) limpa(s).`);

    } catch (err) {

        console.error("❌ Erro ao verificar OPs:", err);

    }

}, {
    timezone: "America/Sao_Paulo"
});
// Middleware

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Compressão gzip das respostas (sem dependência externa).
// Reduz o tamanho de /pecas e /producao/estabelecimento.
app.use((req, res, next) => {
  if (!String(req.headers['accept-encoding'] || '').includes('gzip')) return next();
  const sendOriginal = res.send.bind(res);
  res.send = function (body) {
    if (body == null || req.method === 'HEAD' || res.getHeader('Content-Encoding')) {
      return sendOriginal(body);
    }
    const ehBuffer = Buffer.isBuffer(body);
    const ehTexto = typeof body === 'string';
    if (!ehBuffer && !ehTexto) return sendOriginal(body);
    const buf = ehBuffer ? body : Buffer.from(body);
    if (buf.length < 1024) return sendOriginal(body);
    zlib.gzip(buf, (err, gz) => {
      if (err) return sendOriginal(body);
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.removeHeader('Content-Length');
      sendOriginal(gz);
    });
  };
  next();
});

const allowedOrigins = [
  "http://localhost:8080",
  "https://linhatex.com.br",
  "https://www.linhatex.com.br"
];

app.use(cors({
  origin: function(origin, callback){
    if (!origin) return callback(null, true); // Postman, mobile apps nativos
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Not allowed by CORS"));
  },
  methods: ["GET","POST","PUT","PATCH","DELETE","OPTIONS"],
  allowedHeaders: ["Content-Type","Authorization","x-api-key"],
  preflightContinue: false,  // importante
  optionsSuccessStatus: 204   // resposta para OPTIONS
}));

app.set('trust proxy', 1);

// Qualquer escrita HTTP (POST/PUT/PATCH/DELETE) limpa o cache de respostas.
app.use((req, res, next) => {
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    cacheResposta.invalidarTudo();
  }
  next();
});

// Socket.IO
const http = require('http');
const { Server } = require('socket.io');
const server = http.createServer(app);

const iniciarSockets = require('./socket')

const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key']
  },
});

iniciarSockets(io)

app.use((req, res, next) => {
  req.io = io;
  next();
});

// ===== Configuração Cloudflare R2 =====

const storage = multer.memoryStorage();
const upload = multer({ storage });

// Configuração do Cliente S3 (Cloudflare R2)
const s3 = new S3Client({
    region: "auto",
    endpoint: process.env.CLOUDFLARE_R2_ENDPOINT,
    credentials: {
        accessKeyId: process.env.CLOUDFLARE_R2_ACCESS_KEY,
        secretAccessKey: process.env.CLOUDFLARE_R2_SECRET_KEY,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
});

app.post('/upload/foto', upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).send('Nenhum arquivo enviado.');
  }

  const fileName = `${Date.now()}_${req.file.originalname}`; // Gerar um nome único para o arquivo
  const fileContent = req.file.buffer;

    // Configurações do upload para o Cloudflare R2
    const params = {
        Bucket: process.env.CLOUDFLARE_R2_BUCKET,
        Key: `uploads/${fileName}`, // Caminho do arquivo no R2
        Body: fileContent,
        ContentType: req.file.mimetype,
    };

    try {
        // Envia o arquivo para o Cloudflare R2
        await s3.send(new PutObjectCommand(params));

        // URL pública do arquivo-
        const fileUrl = `${process.env.URL_PUBLICA}.r2.dev/uploads/${fileName}`;
        res.status(200).json({ fileUrl }); // Retorna a URL pública do arquivo
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Erro ao fazer upload do arquivo." });
    }
});


// ===== Rotas existentes =====
const routerEstoque = require('./Routes/EstoqueTecido.router.js');
const routerEstoqueAgulhas = require('./Routes/EstoqueAgulhas.router.js');
const routerFuncionarios = require('./Routes/Funcionarios.router.js');
const routerDashboard = require('./Routes/Dashboard.router.js');
const routerPecas = require('./Routes/Pecas.router.js');
const routerUser = require('./Routes/User.router.js');
const routerRelatorios = require('./Routes/Relatorios.router.js');
const routerIntercorrencias = require('./Routes/Intercorrencias.router.js');
const routerIa = require('./Routes/ia.router.js');
const EtapasRouter = require('./Routes/Etapas.router.js');
const FinanceiroRouter = require('./Routes/Financeiro.router.js');
const IntegracoesRouter = require('./Routes/Integracoes.router.js');
const relatorioProducaoRouter = require('./Routes/relatorioProducaoRoutes.js');
const analiseProfissionalRouter = require('./Routes/analiseProfissionalRoutes.js');
const CycleCountRouter = require('./Routes/CycleCount.router.js');
const routerAdmin = require('./Routes/Admin.router.js');
const comercialRoutes = require('./Routes/Comercial.router.js');
const inteligenciaProdutivaRoutes = require('./Routes/InteligenciaProdutiva.router.js');
//ROTAS
app.get('/teste', (req, res) => {
  res.send('Teste')
})

app.use(
  routerEstoque,
  routerEstoqueAgulhas,
  routerFuncionarios,
  routerDashboard,
  routerPecas,
  routerUser,
  routerRelatorios,
  routerIntercorrencias,
  routerIa,
  EtapasRouter,
  FinanceiroRouter,
  IntegracoesRouter,
  relatorioProducaoRouter,
  analiseProfissionalRouter,
  CycleCountRouter,
  routerAdmin,
  comercialRoutes,
  inteligenciaProdutivaRoutes,
);

// ===== Iniciar servidor =====
const PORT = process.env.PORT || 3333;
server.listen(PORT, () => {
  console.log(`Servidor iniciado em http://localhost:${PORT}`);

  const prisma = require('./config/prisma');
  prisma.aquecerPool()
    .then((ms) => console.log(`Pool Prisma aquecido em ${ms} ms`))
    .catch((err) => console.error('Falha ao aquecer o pool Prisma:', err.message));
});
