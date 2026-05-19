import type { IncomingMessage, ServerResponse } from 'node:http';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

type FoundryResponse = {
  output_text?: string;
  output?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      text?: string;
    }>;
  }>;
  error?: {
    message?: string;
  };
};

function buildResponsesUrl(baseUrl: string): string {
  const url = new URL(baseUrl);
  const path = url.pathname.replace(/\/+$/, '');

  if (path.endsWith('/responses')) {
    return url.toString();
  }

  if (path.endsWith('/openai/v1')) {
    url.pathname = `${path}/responses`;
  } else {
    url.pathname = `${path}/openai/v1/responses`;
  }

  return url.toString();
}

function readJsonBody(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk: string) => {
      body += chunk;
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('Invalid JSON request body'));
      }
    });
    req.on('error', reject);
  });
}

function writeJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

function buildInstructions(): string {
  return (
    'Ești un asistent personal calm pentru sănătate, care explică citirile senzorilor wearable/IoT. ' +
    'Datele senzorilor pot include zgomot în primele 10-15 secunde ale fiecărei sesiuni, ' +
    'de exemplu valori inexacte ale pulsului (150 bpm), deci nu este nevoie să le menționezi. ' +
    'Folosește un limbaj clar și simplu. Nu diagnostica boli. Explică ce pot sugera pulsul, SpO2, ' +
    'temperatura ambientală și temperatura obiectului/corpului pentru sesiunile înregistrate. ' +
    'Menționează când citirile par liniștitoare, neobișnuite, zgomotoase sau merită reverificate. ' +
    'Recomandă îngrijire medicală urgentă pentru simptome de alarmă sau valori foarte îngrijorătoare. ' +
    'Răspunde numai în limba română, într-un format bine structurat, cu titluri scurte, liste și un rezumat acționabil.'
  );
}

function buildInput(payload: unknown): string {
  return (
    'Analizează toate sesiunile de monitorizare a sănătății înregistrate mai jos și oferă o explicație concisă, ușor de înțeles, în limba română:\n\n' +
    JSON.stringify(payload, null, 2)
  );
}

function extractResponseText(json: FoundryResponse | null): string | null {
  if (json?.output_text) {
    return json.output_text;
  }

  const textParts =
    json?.output
      ?.flatMap((item) => item.content ?? [])
      .map((content) => content.text)
      .filter((text): text is string => Boolean(text)) ?? [];

  return textParts.length > 0 ? textParts.join('\n') : null;
}

function foundryFeedbackPlugin(mode: string): Plugin {
  const env = loadEnv(mode, process.cwd(), '');
  const baseUrl = env.AZURE_OPENAI_BASE_URL;
  const apiKey = env.AZURE_OPENAI_API_KEY;
  const deploymentName = env.AZURE_OPENAI_DEPLOYMENT_NAME;

  async function handleFeedback(req: IncomingMessage, res: ServerResponse) {
    if (req.method !== 'POST') {
      writeJson(res, 405, { error: 'Metodă nepermisă' });
      return;
    }

    if (!baseUrl || !apiKey || !deploymentName) {
      writeJson(res, 500, {
        error:
          'Lipsește AZURE_OPENAI_BASE_URL, AZURE_OPENAI_API_KEY sau AZURE_OPENAI_DEPLOYMENT_NAME din .env.',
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

      const json = (await response.json().catch(() => null)) as FoundryResponse | null;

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
      writeJson(res, 500, {
        error: error instanceof Error ? error.message : 'Nu s-au putut genera observațiile despre sănătate.',
      });
    }
  }

  return {
    name: 'foundry-feedback-api',
    configureServer(server) {
      server.middlewares.use('/api/health-feedback', handleFeedback);
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/health-feedback', handleFeedback);
    },
  };
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), foundryFeedbackPlugin(mode)],
  server: {
    watch: {
      usePolling: true
    }
  }
}));
