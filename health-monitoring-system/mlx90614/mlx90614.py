"""
MicroPython MLX90614 IR temperature sensor driver
https://github.com/mcauser/micropython-mlx90614

MIT License
Copyright (c) 2016 Mike Causer

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
"""

import ustruct
import utime

class SensorBase:

	def read16(self, register, retries=3, delay_ms=20):
		last_exc = None
		for _ in range(retries):
			try:
				# MLX9061x responds with 2 data bytes + PEC (CRC) for SMBus reads.
				# Reading 3 bytes avoids leaving the PEC byte unread on the bus.
				try:
					data = self.i2c.readfrom_mem(self.address, register, 3)
				except TypeError:
					# Fallback for ports/drivers that only support 2-byte reads.
					data = self.i2c.readfrom_mem(self.address, register, 2)

				raw = data[0] | (data[1] << 8)

				# Common symptom of a missing device / bus error is reading 0xFFFF,
				# which converts to ~1037.55°C after scaling for temperature registers.
				if raw == 0xFFFF:
					raise OSError(5, 'I2C read returned 0xFFFF')

				return raw
			except OSError as exc:
				last_exc = exc
				utime.sleep_ms(delay_ms)
		raise last_exc

	def read_temp(self, register):
		temp = self.read16(register)
		# apply measurement resolution (0.02 degrees per LSB)
		temp *= .02
		# Kelvin to Celcius
		temp -= 273.15
		return temp

	def read_ambient_temp(self):
		return self.read_temp(self._REGISTER_TA)

	def read_object_temp(self):
		return self.read_temp(self._REGISTER_TOBJ1)

	def read_object2_temp(self):
		if self.dual_zone:
			return self.read_temp(self._REGISTER_TOBJ2)
		else:
			raise RuntimeError("Device only has one thermopile")

	@property
	def ambient_temp(self):
		return self.read_ambient_temp()

	@property
	def object_temp(self):
		return self.read_object_temp()

	@property
	def object2_temp(self):
		return self.read_object2_temp()

class MLX90614(SensorBase):

	_REGISTER_TA = 0x06
	_REGISTER_TOBJ1 = 0x07
	_REGISTER_TOBJ2 = 0x08

	def __init__(self, i2c, address=0x5a):
		self.i2c = i2c
		self.address = address
		# Detect dual-zone capability (best-effort; don't hard-fail startup on a flaky bus).
		try:
			config1 = self.read16(0x25)
			self.dual_zone = True if (config1 & (1 << 6)) else False
		except OSError:
			self.dual_zone = False

class MLX90615(SensorBase):

	_REGISTER_TA = 0x26
	_REGISTER_TOBJ1 = 0x27

	def __init__(self, i2c, address=0x5b):
		self.i2c = i2c
		self.address = address
		self.dual_zone = False
