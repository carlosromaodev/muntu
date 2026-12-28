// A app fica fora dos workspaces do MUNTU, mas usa as mesmas versões já
// instaladas em ../node_modules (Expo 58). O Metro precisa de as ver.
const path = require('path');
const http = require('http');
const { getDefaultConfig } = require('expo/metro-config');

const root = path.resolve(__dirname, '..');
const config = getDefaultConfig(__dirname);
if (require('fs').existsSync(path.join(root, 'node_modules'))) {
  config.watchFolders = [...new Set([...(config.watchFolders ?? []), path.join(root, 'node_modules')])];
  config.resolver.nodeModulesPaths = [path.join(__dirname, 'node_modules'), path.join(root, 'node_modules')];
}

// A API do MUNTU RUN (porta 3100) passa pelo próprio servidor do Expo em /v1.
// Assim o telemóvel só precisa de chegar ao Expo: funciona na mesma rede, com
// "tunel" e sem abrir outra porta na firewall do Windows.
const API = { host: '127.0.0.1', port: Number(process.env.TREINOS_API_PORT || 3100) };
const previous = config.server?.enhanceMiddleware;
config.server = {
  ...config.server,
  enhanceMiddleware: (middleware, server) => {
    const base = previous ? previous(middleware, server) : middleware;
    return (req, res, next) => {
      if (!req.url || !(req.url === '/v1' || req.url.startsWith('/v1/'))) return base(req, res, next);
      const headers = { ...req.headers, host: `${API.host}:${API.port}` };
      const up = http.request({ ...API, method: req.method, path: req.url, headers }, (r) => {
        res.writeHead(r.statusCode || 502, r.headers);
        r.pipe(res);
      });
      up.setTimeout(30000, () => up.destroy(new Error('timeout')));
      up.on('error', () => {
        if (res.headersSent) return res.end();
        res.writeHead(503, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
        res.end(JSON.stringify({ code: 'API_DESLIGADA', message: 'A API do MUNTU RUN não está a correr no PC. Abre scripts\\treinos-tudo.cmd (ou treino\\backend-arrancar.cmd) e tenta de novo.' }));
      });
      req.pipe(up);
    };
  },
};
module.exports = config;
