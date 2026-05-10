import network
import ujson as json

from machine import I2C, Pin
import utime
import ssd1306
import umqtt.simple as mqtt

from secrets import WIFI_PASSWORD, WIFI_SSID, MQTT_SERVER_IP
from max30102 import MAX30102
from mlx90614.mlx90614 import MLX90614
from max3010x_mp.spo2_algorithm import Spo2Calculator
from max3010x_mp.stability_filter import VitalSignsFilter


I2C_BUS_ID = 0
I2C_SCL_PIN = 22
I2C_SDA_PIN = 21
I2C_FREQUENCY = 100000

TOUCH_PIN = 4
TOUCH_DEBOUNCE_MS = 350

WIFI_CONNECT_TIMEOUT_MS = 15000
WIFI_CONNECT_RETRIES = 3
WIFI_RESET_DELAY_MS = 500

MQTT_PORT = 1883
MQTT_CLIENT_ID = "esp32_health_monitor"
MQTT_TOPIC = "health/sensors"
MQTT_KEEPALIVE = 60

SENSOR_FIFO_AVERAGE = 8
SENSOR_SAMPLE_RATE = 200
SPO2_SAMPLING_FREQUENCY = int(SENSOR_SAMPLE_RATE / SENSOR_FIFO_AVERAGE)

TEMP_READ_INTERVAL_MS = 1000
VITALS_WINDOW_SIZE = 100
VITALS_WINDOW_SHIFT = 40
IDLE_LOOP_SLEEP_MS = 50


def encode(value):
    if isinstance(value, bytes):
        return value
    return str(value).encode()


def round_two(value):
    if value is None:
        return None
    if value >= 0:
        return int(value * 100 + 0.5) / 100
    return int(value * 100 - 0.5) / 100


def show_lines(display, line_1, line_2="", line_3="", line_4=""):
    display.fill(0)
    display.text(line_1, 0, 0, 1)
    if line_2:
        display.text(line_2, 0, 16, 1)
    if line_3:
        display.text(line_3, 0, 32, 1)
    if line_4:
        display.text(line_4, 0, 48, 1)
    display.show()


def show_vitals(display, heart_rate, spo2, outside_temp, object_temp):
    display.fill(0)
    display.text("HR: {} BPM".format(heart_rate), 0, 0, 1)
    display.text("SpO2: {} %".format(spo2), 0, 16, 1)
    if outside_temp is not None:
        display.text("Out: {:.1f} C".format(outside_temp), 0, 32, 1)
    if object_temp is not None:
        display.text("Obj: {:.1f} C".format(object_temp), 0, 48, 1)
    display.show()


def connect_wifi():
    wlan = network.WLAN(network.STA_IF)

    if wlan.isconnected():
        print("Connected to Wi-Fi:", wlan.ifconfig())
        return wlan

    last_error = None
    for attempt in range(1, WIFI_CONNECT_RETRIES + 1):
        try:
            print("Connecting to Wi-Fi... ({}/{})".format(attempt, WIFI_CONNECT_RETRIES))
            try:
                wlan.disconnect()
            except OSError:
                pass

            wlan.active(False)
            utime.sleep_ms(WIFI_RESET_DELAY_MS)
            wlan.active(True)
            utime.sleep_ms(WIFI_RESET_DELAY_MS)
            wlan.connect(WIFI_SSID, WIFI_PASSWORD)

            start_ms = utime.ticks_ms()
            while not wlan.isconnected():
                if utime.ticks_diff(utime.ticks_ms(), start_ms) > WIFI_CONNECT_TIMEOUT_MS:
                    raise RuntimeError("Wi-Fi connection timed out")
                utime.sleep_ms(250)

            break
        except OSError as exc:
            last_error = exc
            print("Wi-Fi internal error:", exc)
        except RuntimeError as exc:
            last_error = exc
            print("Wi-Fi connection failed:", exc)
    else:
        raise RuntimeError("Wi-Fi connection failed after retries: {}".format(last_error))

    print("Connected to Wi-Fi:", wlan.ifconfig())
    return wlan


def connect_mqtt():
    client = mqtt.MQTTClient(
        encode(MQTT_CLIENT_ID),
        MQTT_SERVER_IP,
        port=MQTT_PORT,
        keepalive=MQTT_KEEPALIVE,
    )
    client.connect()
    print("Connected to MQTT broker:", MQTT_SERVER_IP)
    return client


def setup_i2c():
    i2c = I2C(
        I2C_BUS_ID,
        scl=Pin(I2C_SCL_PIN),
        sda=Pin(I2C_SDA_PIN),
        freq=I2C_FREQUENCY,
    )
    print("I2C devices:", [hex(addr) for addr in i2c.scan()])
    utime.sleep_ms(200)
    return i2c


def setup_sensors(i2c):
    temp_sensor = MLX90614(i2c)
    max_sensor = MAX30102(i2c)
    max_sensor.setup_sensor(
        sample_rate=SENSOR_SAMPLE_RATE,
        sample_avg=SENSOR_FIFO_AVERAGE,
    )
    return temp_sensor, max_sensor


def setup_runtime():
    i2c = setup_i2c()
    display = ssd1306.SSD1306_I2C(128, 64, i2c)
    touch = Pin(TOUCH_PIN, Pin.IN)
    temp_sensor, max_sensor = setup_sensors(i2c)
    spo2_calc = Spo2Calculator(sampling_frequency=SPO2_SAMPLING_FREQUENCY)
    vitals_filter = VitalSignsFilter()
    return display, touch, temp_sensor, max_sensor, spo2_calc, vitals_filter


def reset_acquisition(max_sensor, vitals_filter):
    max_sensor.clear_fifo()
    max_sensor.sense.red.clear()
    max_sensor.sense.IR.clear()
    vitals_filter.reset()
    return {
        "ir_window": [],
        "red_window": [],
        "outside_temp": None,
        "object_temp": None,
        "heart_rate": None,
        "spo2": None,
        "last_temp_read_ms": -TEMP_READ_INTERVAL_MS,
    }


def touched(button, last_touch_state, last_toggle_ms):
    current_state = button.value()
    now_ms = utime.ticks_ms()

    if current_state == last_touch_state:
        return False, last_touch_state, last_toggle_ms

    if utime.ticks_diff(now_ms, last_toggle_ms) < TOUCH_DEBOUNCE_MS:
        return False, last_touch_state, last_toggle_ms

    return current_state == 1, current_state, now_ms


def read_temperatures(temp_sensor, state):
    now_ms = utime.ticks_ms()
    if utime.ticks_diff(now_ms, state["last_temp_read_ms"]) < TEMP_READ_INTERVAL_MS:
        return

    state["last_temp_read_ms"] = now_ms

    try:
        state["outside_temp"] = temp_sensor.read_ambient_temp()
        state["object_temp"] = temp_sensor.read_object_temp()
        print("Outside Temp: {:.2f} C".format(state["outside_temp"]))
        print("Object Temp: {:.2f} C".format(state["object_temp"]))
    except OSError as exc:
        print("Temp sensor I2C error:", exc)


def collect_max30102_samples(max_sensor, state):
    max_sensor.check()

    while max_sensor.available():
        red_value = max_sensor.pop_red_from_storage()
        ir_value = max_sensor.pop_ir_from_storage()
        state["red_window"].append(red_value)
        state["ir_window"].append(ir_value)


def update_vitals(state, spo2_calc, vitals_filter):
    if len(state["ir_window"]) < VITALS_WINDOW_SIZE:
        return False

    ir_window = state["ir_window"][:VITALS_WINDOW_SIZE]
    red_window = state["red_window"][:VITALS_WINDOW_SIZE]
    spo2, spo2_valid, heart_rate, heart_rate_valid = spo2_calc.calculate(
        ir_window,
        red_window,
    )
    stable_heart_rate, heart_rate_valid, stable_spo2, spo2_valid = vitals_filter.update(
        heart_rate,
        heart_rate_valid,
        spo2,
        spo2_valid,
    )

    state["ir_window"] = state["ir_window"][VITALS_WINDOW_SHIFT:]
    state["red_window"] = state["red_window"][VITALS_WINDOW_SHIFT:]

    if heart_rate_valid and spo2_valid:
        state["heart_rate"] = stable_heart_rate
        state["spo2"] = stable_spo2
        return True

    return False


def build_payload(state):
    return {
        "heart_rate_bpm": state["heart_rate"],
        "spo2_percent": state["spo2"],
        "outside_temperature_c": round_two(state["outside_temp"]),
        "object_temperature_c": round_two(state["object_temp"]),
        "timestamp_ms": utime.ticks_ms(),
    }


def build_publish_payload(message):
    if "status" in message:
        return message
    return build_payload(message)


def has_complete_sensor_data(state):
    return (
        state["heart_rate"] is not None
        and state["spo2"] is not None
        and state["outside_temp"] is not None
        and state["object_temp"] is not None
    )


def publish_sensor_data(mqtt_client, message):
    payload = json.dumps(build_publish_payload(message))
    mqtt_client.publish(encode(MQTT_TOPIC), encode(payload))
    print("Published to {}: {}".format(MQTT_TOPIC, payload))


def publish_with_reconnect(mqtt_client, state):
    try:
        publish_sensor_data(mqtt_client, state)
        return mqtt_client
    except Exception as exc:
        print("MQTT publish failed:", exc)

    try:
        mqtt_client.disconnect()
    except Exception:
        pass

    try:
        mqtt_client = connect_mqtt()
        publish_sensor_data(mqtt_client, state)
    except Exception as exc:
        print("MQTT reconnect failed:", exc)

    return mqtt_client


def run():
    display, touch, temp_sensor, max_sensor, spo2_calc, vitals_filter = setup_runtime()

    show_lines(display, "Connecting...", "Wi-Fi + MQTT")
    connect_wifi()
    mqtt_client = connect_mqtt()

    acquiring = False
    touch_state = touch.value()
    last_toggle_ms = utime.ticks_ms()
    state = reset_acquisition(max_sensor, vitals_filter)

    show_lines(display, "Touch button", "to start")

    while True:
        touch_detected, touch_state, last_toggle_ms = touched(
            touch,
            touch_state,
            last_toggle_ms,
        )

        if touch_detected:
            acquiring = not acquiring
            state = reset_acquisition(max_sensor, vitals_filter)
            if acquiring:
                mqtt_client = publish_with_reconnect(mqtt_client, {"status": "started"})
                print("Acquisition started")
                show_lines(display, "Acquiring...", "Touch to stop")
            else:
                mqtt_client = publish_with_reconnect(mqtt_client, {"status": "stopped"})
                print("Acquisition stopped")
                show_lines(display, "Stopped", "Touch to start")

        if not acquiring:
            utime.sleep_ms(IDLE_LOOP_SLEEP_MS)
            continue

        read_temperatures(temp_sensor, state)
        collect_max30102_samples(max_sensor, state)

        if update_vitals(state, spo2_calc, vitals_filter):
            show_vitals(
                display,
                state["heart_rate"],
                state["spo2"],
                state["outside_temp"],
                state["object_temp"],
            )

            if has_complete_sensor_data(state):
                mqtt_client = publish_with_reconnect(mqtt_client, state)
        elif state["heart_rate"] is None or state["spo2"] is None:
            show_lines(display, "Calculating...", "Keep finger on", "the sensor")

        utime.sleep_ms(5)


run()
