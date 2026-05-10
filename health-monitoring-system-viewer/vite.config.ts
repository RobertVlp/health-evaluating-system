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
      } catch (error) {
        reject(error);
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
    'You are a calm personal health assistant explaining wearable/IoT sensor readings. ' +
    'The sensor data can include some noise for the first 10-15 seconds of each run session, ' +
    'for example innacurate heart rate values (150 bpms), so you don\'t need to mention about it.' +
    'Use clear, plain language. Do not diagnose disease. Explain what heart rate, SpO2, ' +
    'ambient temperature, and object/body temperature suggest for the recorded sessions. ' +
    'Mention when readings look reassuring, unusual, noisy, or worth re-checking. ' +
    'Recommend urgent medical care for red-flag symptoms or very concerning values. ' +
    'Respond in well-structured format with short headings, bullets, and an actionable summary.'
  );
}

function buildInput(payload: unknown): string {
  return (
    'Analyze all recorded health-monitoring sessions below and provide a concise, easy-to-understand explanation:\n\n' +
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
      writeJson(res, 405, { error: 'Method not allowed' });
      return;
    }

    if (!baseUrl || !apiKey || !deploymentName) {
      writeJson(res, 500, {
        error:
          'Missing AZURE_OPENAI_BASE_URL, AZURE_OPENAI_API_KEY, or AZURE_OPENAI_DEPLOYMENT_NAME in .env.',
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
          error: json?.error?.message ?? `Foundry request failed (${response.status})`,
        });
        return;
      }

      const content = extractResponseText(json);
      if (!content) {
        writeJson(res, 502, { error: 'Foundry returned an empty response.' });
        return;
      }

      writeJson(res, 200, { content });
    } catch (error) {
      writeJson(res, 500, {
        error: error instanceof Error ? error.message : 'Unable to generate health feedback.',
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
