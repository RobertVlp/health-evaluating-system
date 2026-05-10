"""
MicroPython port of the SparkFun/Maxim heart-rate beat detector.

Derived from the original `src/heartRate.cpp` implementation in this repository.
"""

# Copyright (C) 2016 Maxim Integrated Products, Inc., All Rights Reserved.
# Permission is hereby granted, free of charge, to any person obtaining a copy
# of this software and associated documentation files (the "Software"), to deal
# in the Software without restriction, including without limitation the rights
# to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
# copies of the Software, and to permit persons to whom the Software is
# furnished to do so, subject to the following conditions:
#
# The above copyright notice and this permission notice shall be included in all
# copies or substantial portions of the Software.


def _uint16(value):
    return value & 0xFFFF


def _int16(value):
    value &= 0xFFFF
    if value & 0x8000:
        return value - 0x10000
    return value


class HeartRateDetector:
    """Stateful sample-by-sample heart-beat detector."""

    FIR_COEFFS = (172, 321, 579, 927, 1360, 1858, 2390, 2916, 3391, 3768, 4012, 4096)

    def __init__(self):
        self.reset()

    def reset(self):
        self.ir_ac_max = 20
        self.ir_ac_min = -20

        self.ir_ac_signal_current = 0
        self.ir_ac_signal_previous = 0
        self.ir_ac_signal_min = 0
        self.ir_ac_signal_max = 0
        self.ir_average_estimated = 0

        self.positive_edge = 0
        self.negative_edge = 0
        self.ir_avg_reg = 0

        self.cbuf = [0] * 32
        self.offset = 0

    def _average_dc_estimator(self, sample):
        sample = _uint16(sample)
        self.ir_avg_reg += (((sample << 15) - self.ir_avg_reg) >> 4)
        return _int16(self.ir_avg_reg >> 15)

    @staticmethod
    def _mul16(x, y):
        return _int16(x) * _int16(y)

    def _low_pass_fir_filter(self, din):
        din = _int16(din)
        self.cbuf[self.offset] = din

        z = self._mul16(self.FIR_COEFFS[11], self.cbuf[(self.offset - 11) & 0x1F])

        for i in range(11):
            sample_sum = self.cbuf[(self.offset - i) & 0x1F] + self.cbuf[(self.offset - 22 + i) & 0x1F]
            z += self._mul16(self.FIR_COEFFS[i], sample_sum)

        self.offset = (self.offset + 1) & 0x1F
        return _int16(z >> 15)

    def check_for_beat(self, sample):
        """
        Feed one IR sample into the detector.

        Returns True when a beat is detected on the current sample.
        """

        beat_detected = False

        self.ir_ac_signal_previous = self.ir_ac_signal_current
        self.ir_average_estimated = self._average_dc_estimator(sample)
        self.ir_ac_signal_current = self._low_pass_fir_filter(sample - self.ir_average_estimated)

        if self.ir_ac_signal_previous < 0 and self.ir_ac_signal_current >= 0:
            self.ir_ac_max = self.ir_ac_signal_max
            self.ir_ac_min = self.ir_ac_signal_min

            self.positive_edge = 1
            self.negative_edge = 0
            self.ir_ac_signal_max = 0

            if 20 < (self.ir_ac_max - self.ir_ac_min) < 1000:
                beat_detected = True

        if self.ir_ac_signal_previous > 0 and self.ir_ac_signal_current <= 0:
            self.positive_edge = 0
            self.negative_edge = 1
            self.ir_ac_signal_min = 0

        if self.positive_edge and self.ir_ac_signal_current > self.ir_ac_signal_previous:
            self.ir_ac_signal_max = self.ir_ac_signal_current

        if self.negative_edge and self.ir_ac_signal_current < self.ir_ac_signal_previous:
            self.ir_ac_signal_min = self.ir_ac_signal_current

        return beat_detected

    checkForBeat = check_for_beat


_default_detector = HeartRateDetector()


def check_for_beat(sample):
    """Module-level convenience wrapper that mirrors the original API style."""

    return _default_detector.check_for_beat(sample)


checkForBeat = check_for_beat


def reset_heart_rate_detector():
    """Reset the module-level detector state."""

    _default_detector.reset()
