# Health Monitoring System — Viewer

Real-time web dashboard for the ESP32 / MAX30102 / MLX90614 health-monitoring rig in
[`health-evaluating-system/`](../health-evaluating-system). The dashboard subscribes to
the `health/sensors` MQTT topic via WebSocket and visualises heart rate, SpO₂ and the
two MLX90614 temperatures in real time.

## Features

- **Live MQTT stream** — connects with [mqtt.js](https://github.com/mqttjs/MQTT.js)
  over WebSocket. Broker URL, topic and (optional) credentials are editable from the UI
  and persisted to `localStorage`.
- **Clean realtime charts** — heart rate, SpO₂ and a combined ambient/object temperature
  chart (Recharts), plus per-metric cards with min / avg / max for the live window.
- **Freeze on stale, reset on resume** — when no sample is received for 5 s the charts
  freeze and the run is saved to history. The next sample starts a fresh run with a
  blank chart.
- **Run history (localStorage)** — every completed acquisition is timestamped, sorted
  newest-first, and can be re-opened to inspect detailed charts and averages.
- **Foundry health notes** — the history modal can send all saved sessions to the
  configured Microsoft Foundry / Azure OpenAI deployment and render the Markdown response
  as a personal-health-assistant style explanation.
- **Themed for light & dark** — light mode by default, with a manual dark-mode toggle.

## Getting started

```bash
npm install
npm run dev
```

The IoT firmware publishes to a TCP MQTT broker at `192.168.0.142:1883`. Browsers can
only speak MQTT over WebSocket, so the broker must expose a WS listener. With Mosquitto:

```conf
# /etc/mosquitto/conf.d/ws.conf
listener 1883
listener 9001
protocol websockets
allow_anonymous true
```

The default broker URL in the dashboard is `ws://192.168.0.142:9001/mqtt` — change it
in the connection bar to match your environment.

## Run with Docker Desktop

Build the production image locally:

```bash
docker build -t health-monitoring-system-viewer:latest .
```

Run it in Docker Desktop and open <http://localhost:8080>:

```bash
docker run --rm -p 8080:8080 health-monitoring-system-viewer:latest
```

The image uses the pinned LTS/stable `node:22.16.0-bookworm-slim` base image for
both the build stage and the production server.

Foundry environment variables are **not baked into the image**. Pass them when
you start the container:

```bash
docker run --rm -p 8080:8080 --env-file .env health-monitoring-system-viewer:latest
```

Or pass them individually:

```bash
docker run --rm -p 8080:8080 \
  -e AZURE_OPENAI_BASE_URL="https://your-resource.openai.azure.com" \
  -e AZURE_OPENAI_API_KEY="your-key" \
  -e AZURE_OPENAI_DEPLOYMENT_NAME="your-deployment" \
  health-monitoring-system-viewer:latest
```

### MQTT broker on your local computer

Yes, the dashboard can still connect to a broker running on your local computer as
long as that broker exposes MQTT over WebSocket. The MQTT connection is opened by
your browser, not by the server inside the container, so when you open the app on
the same computer that runs the broker you can use:

```text
ws://localhost:9001/mqtt
```

If someone opens the dashboard from another device, `localhost` means that other
device, so use the broker computer's LAN IP instead, for example
`ws://192.168.0.142:9001/mqtt`.

### Publish to Docker Hub

Replace `your-dockerhub-user` with your Docker Hub username:

```bash
docker login
docker build -t your-dockerhub-user/health-monitoring-system-viewer:latest .
docker push your-dockerhub-user/health-monitoring-system-viewer:latest
```

Others can then run it with:

```bash
docker run --rm -p 8080:8080 --env-file .env your-dockerhub-user/health-monitoring-system-viewer:latest
```

## Microsoft Foundry / Azure OpenAI feedback

The history modal includes an **Ask Foundry for insights** action. It sends all saved
runs from localStorage to the configured deployment through the OpenAI Responses API and
renders the model response with Markdown + GFM support.

Configure these environment variables in `.env`:

```env
AZURE_OPENAI_BASE_URL=
AZURE_OPENAI_API_KEY=
AZURE_OPENAI_DEPLOYMENT_NAME=
```

The key is read server-side by the local Vite dev/preview middleware or the
production container server at `/api/health-feedback`; the browser calls that
endpoint instead of receiving the key. For another public/static deployment,
provide the same endpoint through your backend/proxy.

## Available scripts

| Script           | Description                                |
| ---------------- | ------------------------------------------ |
| `npm run dev`    | Start the Vite dev server                  |
| `npm run build`  | Type-check and produce a production bundle |
| `npm run lint`   | Run ESLint                                 |
| `npm run preview`| Preview the production build               |

## Project layout

```
src/
  App.tsx                  # composition + state wiring
  main.tsx                 # entry point
  index.css                # global styles & theming
  types.ts                 # shared types
  lib/
    mqttClient.ts          # mqtt.js wrapper + payload parsing
    foundry.ts             # Microsoft Foundry / Azure OpenAI feedback request
    history.ts             # localStorage helpers
    format.ts              # date / number formatters
    stats.ts               # per-run aggregation
  hooks/
    useMqttStream.ts       # connection, samples, freeze-on-stale, run lifecycle
    useRunHistory.ts       # persisted history list
  components/
    ConnectionBar.tsx      # broker URL / topic / credentials form
    StatusPill.tsx         # connection + stream status indicator
    Dashboard.tsx          # live cards + charts
    MetricCard.tsx         # single-value card with min/avg/max
    MetricChart.tsx        # responsive line chart with custom tooltip
    HistoryModal.tsx       # saved-run modal + Foundry feedback
    RunDetail.tsx          # detailed view for a saved run
```
