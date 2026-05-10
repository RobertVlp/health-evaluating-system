# Health Monitoring System

An ESP32-based health monitoring project with a companion web dashboard. The device reads heart rate and SpO2 from a MAX30102 sensor, ambient/object temperature from an MLX90614 sensor, shows live values on an OLED display, and publishes readings to MQTT.

## Project structure

| Path | Description |
| --- | --- |
| `health-monitoring-system/` | MicroPython firmware for the ESP32, sensors, display, touch start/stop control, Wi-Fi, and MQTT publishing. |
| `health-monitoring-system-viewer/` | React/Vite dashboard that subscribes to MQTT over WebSocket, charts live readings, stores run history, and can request Azure OpenAI health feedback. |

## Quick start

1. Configure the ESP32 Wi-Fi and MQTT broker settings in `health-monitoring-system/secrets.py`, then upload the firmware files to the board.
2. Start an MQTT broker with a WebSocket listener for browser clients.
3. Run the viewer:

```bash
cd health-monitoring-system-viewer
npm install
npm run dev
```

The firmware publishes sensor data on `health/sensors`; the dashboard connects to that topic and displays live samples plus saved acquisition history.
