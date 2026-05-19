import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, 'dist');
const port = Number.parseInt(process.env.PORT ?? '8080', 10);
const maxBodyBytes = 1024 * 1024;

const mimeTypes = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.gif', 'image/gif'],
  ['.html', 'text/html; charset=utf-8'],
  ['.ico', 'image/x-icon'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.webp', 'image/webp'],
  ['.woff2', 'font/woff2'],
]);

class HttpError extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
  }
}

function buildResponsesUrl(baseUrl) {
  const url = new URL(baseUrl);
  const cleanPath = url.pathname.replace(/\/+$/, '');

  if (cleanPath.endsWith('/responses')) {
    return url.toString();
  }

  if (cleanPath.endsWith('/openai/v1')) {
    url.pathname = `${cleanPath}/responses`;
  } else {
    url.pathname = `${cleanPath}/openai/v1/responses`;
  }

  return url.toString();
}

function buildInstructions() {
  return (
    'Ești un asistent personal pentru sănătate, care explică citirile senzorilor wearable/IoT. ' +
    'Datele senzorilor pot include zgomot în primele 10-15 secunde ale fiecărei sesiuni, ' +
    'de exemplu valori inexacte ale pulsului (150 bpm), deci nu este nevoie să le menționezi. ' +
    'Folosește un limbaj clar și simplu. Nu diagnostica boli. Explică ce pot sugera pulsul, SpO2, ' +
    'temperatura ambientală și temperatura obiectului/corpului pentru sesiunile înregistrate. ' +
    'Menționează când citirile par liniștitoare, neobișnuite, zgomotoase sau merită reverificate. ' +
    'Recomandă îngrijire medicală urgentă pentru simptome de alarmă sau valori foarte îngrijorătoare. ' +
    'Răspunde numai în limba română, într-un format bine structurat, cu titluri scurte, liste și un rezumat acționabil.'
  );
}

function buildInput(payload) {
  return (
    'Analizează toate sesiunile de monitorizare a sănătății înregistrate mai jos și oferă o explicație concisă, ușor de înțeles, în limba română:\n\n' +
    JSON.stringify(payload, null, 2)
  );
}

function extractResponseText(json) {
  if (json?.output_text) {
    return json.output_text;
  }

  const textParts =
    json?.output
      ?.flatMap((item) => item.content ?? [])
      .map((content) => content.text)
      .filter((text) => typeof text === 'string' && text.length > 0) ?? [];

  return textParts.length > 0 ? textParts.join('\n') : null;
}

function writeJson(res, statusCode, payload) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
  });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    let receivedBytes = 0;
    let rejected = false;

    req.setEncoding('utf8');
    req.on('data', (chunk) => {
      if (rejected) {
        return;
      }

      receivedBytes += Buffer.byteLength(chunk);
      if (receivedBytes > maxBodyBytes) {
        rejected = true;
        reject(new HttpError(413, 'Corpul cererii este prea mare.'));
        return;
      }
      body += chunk;
    });
    req.on('end', () => {
      if (rejected) {
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new HttpError(400, 'Invalid JSON request body.'));
      }
    });
    req.on('error', reject);
  });
}

async function handleHealthFeedback(req, res) {
  if (req.method !== 'POST') {
    writeJson(res, 405, { error: 'Metodă nepermisă' });
    return;
  }

  const baseUrl = process.env.AZURE_OPENAI_BASE_URL;
  const apiKey = process.env.AZURE_OPENAI_API_KEY;
  const deploymentName = process.env.AZURE_OPENAI_DEPLOYMENT_NAME;

  if (!baseUrl || !apiKey || !deploymentName) {
    writeJson(res, 500, {
      error:
        'Lipsește AZURE_OPENAI_BASE_URL, AZURE_OPENAI_API_KEY sau AZURE_OPENAI_DEPLOYMENT_NAME din mediul serverului.',
    });
    return;
  }

  try {
    const payload = await readJsonBody(req);
    const response = await fetch(buildResponsesUrl(baseUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'api-key': apiKey,
      },
      body: JSON.stringify({
        model: deploymentName,
        instructions: buildInstructions(),
        input: buildInput(payload),
        max_output_tokens: 1000,
      }),
    });

    const json = await response.json().catch(() => null);

    if (!response.ok) {
      writeJson(res, response.status, {
        error: json?.error?.message ?? `Cererea către Foundry a eșuat (${response.status})`,
      });
      return;
    }

    const content = extractResponseText(json);
    if (!content) {
      writeJson(res, 502, { error: 'Foundry a returnat un răspuns gol.' });
      return;
    }

    writeJson(res, 200, { content });
  } catch (error) {
    writeJson(res, error instanceof HttpError ? error.statusCode : 500, {
      error: error instanceof Error ? error.message : 'Nu s-au putut genera observațiile despre sănătate.',
    });
  }
}

function resolveStaticPath(pathname) {
  const segments = pathname
    .split('/')
    .filter(Boolean)
    .map((segment) => decodeURIComponent(segment));

  if (segments.some((segment) => segment === '..' || segment.includes('/') || segment.includes('\\'))) {
    return null;
  }

  return segments.length === 0 ? path.join(publicDir, 'index.html') : path.join(publicDir, ...segments);
}

async function serveFile(req, res, filePath, cacheImmutable = false) {
  const fileStat = await stat(filePath);
  if (!fileStat.isFile()) {
    return false;
  }

  const headers = {
    'Content-Type': mimeTypes.get(path.extname(filePath)) ?? 'application/octet-stream',
  };

  if (cacheImmutable) {
    headers['Cache-Control'] = 'public, max-age=31536000, immutable';
  }

  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return true;
  }

  createReadStream(filePath).pipe(res);
  return true;
}

async function handleStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    writeJson(res, 405, { error: 'Metodă nepermisă' });
    return;
  }

  if (pathname === '/healthz') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('ok\n');
    return;
  }

  const filePath = resolveStaticPath(pathname);
  if (!filePath) {
    writeJson(res, 403, { error: 'Interzis' });
    return;
  }

  try {
    const cacheImmutable = pathname.startsWith('/assets/');
    if (await serveFile(req, res, filePath, cacheImmutable)) {
      return;
    }
  } catch (error) {
    if (error?.code !== 'ENOENT' && error?.code !== 'ENOTDIR') {
      throw error;
    }
  }

  await serveFile(req, res, path.join(publicDir, 'index.html'));
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

    if (url.pathname === '/api/health-feedback') {
      await handleHealthFeedback(req, res);
      return;
    }

    await handleStatic(req, res, url.pathname);
  } catch (error) {
    writeJson(res, 500, {
      error: error instanceof Error ? error.message : 'Eroare internă de server.',
    });
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Vizualizatorul sistemului de monitorizare a sănătății ascultă pe portul ${port}`);
});
