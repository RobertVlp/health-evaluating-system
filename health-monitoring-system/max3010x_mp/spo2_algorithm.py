"""
MicroPython port of the SparkFun/Maxim SpO2 + heart-rate windowed algorithm.

Derived from the original `src/spo2_algorithm.cpp` implementation in this
repository, with Python-friendly packaging for ESP32-class boards.
"""

# Copyright (C) 2015-2016 Maxim Integrated Products, Inc., All Rights Reserved.
# Permission is hereby granted, free of charge, to any person obtaining a copy
# of this software and associated documentation files (the "Software"), to deal
# in the Software without restriction, including without limitation the rights
# to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
# copies of the Software, and to permit persons to whom the Software is
# furnished to do so, subject to the following conditions:
#
# The above copyright notice and this permission notice shall be included in all
# copies or substantial portions of the Software.

DEFAULT_SAMPLING_FREQUENCY = 25
DEFAULT_BUFFER_SIZE = DEFAULT_SAMPLING_FREQUENCY * 4
MA4_SIZE = 4
MAX_NUM_PEAKS = 15
MAX_RATIO_COUNT = 5
INVALID_RESULT = -999
MIN_HEART_RATE = 40
MAX_HEART_RATE = 180
PEAK_INTERVAL_TOLERANCE_PERCENT = 25

SPO2_TABLE = (
    95, 95, 95, 96, 96, 96, 97, 97, 97, 97, 97, 98, 98, 98, 98, 98, 99, 99, 99, 99,
    99, 99, 99, 99, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100, 100,
    100, 100, 100, 100, 99, 99, 99, 99, 99, 99, 99, 99, 98, 98, 98, 98, 98, 98, 97, 97,
    97, 97, 96, 96, 96, 96, 95, 95, 95, 94, 94, 94, 93, 93, 93, 92, 92, 92, 91, 91,
    90, 90, 89, 89, 89, 88, 88, 87, 87, 86, 86, 85, 85, 84, 84, 83, 82, 82, 81, 81,
    80, 80, 79, 78, 78, 77, 76, 76, 75, 74, 74, 73, 72, 72, 71, 70, 69, 69, 68, 67,
    66, 66, 65, 64, 63, 62, 62, 61, 60, 59, 58, 57, 56, 56, 55, 54, 53, 52, 51, 50,
    49, 48, 47, 46, 45, 44, 43, 42, 41, 40, 39, 38, 37, 36, 35, 34, 33, 31, 30, 29,
    28, 27, 26, 25, 23, 22, 21, 20, 19, 17, 16, 15, 14, 12, 11, 10, 9, 7, 6, 5,
    3, 2, 1, 0,
)


def _trunc_div(numerator, denominator):
    if denominator == 0:
        raise ZeroDivisionError("division by zero")

    quotient = abs(numerator) // abs(denominator)
    if (numerator < 0) ^ (denominator < 0):
        return -quotient
    return quotient


def _sort_ascend(values):
    size = len(values)
    for i in range(1, size):
        current = values[i]
        j = i
        while j > 0 and current < values[j - 1]:
            values[j] = values[j - 1]
            j -= 1
        values[j] = current


def _median(values):
    sorted_values = list(values)
    _sort_ascend(sorted_values)
    middle = len(sorted_values) // 2
    if len(sorted_values) & 1:
        return sorted_values[middle]
    return _trunc_div(sorted_values[middle - 1] + sorted_values[middle], 2)


def _sort_indices_descend(signal, indices):
    size = len(indices)
    for i in range(1, size):
        current = indices[i]
        j = i
        while j > 0 and signal[current] > signal[indices[j - 1]]:
            indices[j] = indices[j - 1]
            j -= 1
        indices[j] = current


def _peaks_above_min_height(signal, min_height):
    locs = []
    i = 1
    size = len(signal)

    while i < size - 1:
        if signal[i] > min_height and signal[i] > signal[i - 1]:
            width = 1
            while i + width < size and signal[i] == signal[i + width]:
                width += 1

            if i + width < size and signal[i] > signal[i + width] and len(locs) < MAX_NUM_PEAKS:
                locs.append(i)
                i += width + 1
            else:
                i += width
        else:
            i += 1

    return locs


def _remove_close_peaks(locs, signal, min_distance):
    _sort_indices_descend(signal, locs)

    i = -1
    num_peaks = len(locs)
    while i < num_peaks:
        old_num_peaks = num_peaks
        num_peaks = i + 1

        for j in range(i + 1, old_num_peaks):
            distance = locs[j] - (-1 if i == -1 else locs[i])
            if distance > min_distance or distance < -min_distance:
                locs[num_peaks] = locs[j]
                num_peaks += 1

        i += 1

    del locs[num_peaks:]
    _sort_ascend(locs)


def _find_peaks(signal, min_height, min_distance, max_num):
    locs = _peaks_above_min_height(signal, min_height)
    _remove_close_peaks(locs, signal, min_distance)
    if len(locs) > max_num:
        del locs[max_num:]
    return locs


class Spo2Calculator:
    """Reusable window-based SpO2 and heart-rate calculator."""

    def __init__(self, sampling_frequency=DEFAULT_SAMPLING_FREQUENCY):
        self.sampling_frequency = int(sampling_frequency)

    def _valid_heart_rate_from_peaks(self, valley_locs):
        if len(valley_locs) < 2:
            return INVALID_RESULT, False

        min_interval = _trunc_div(self.sampling_frequency * 60 + MAX_HEART_RATE - 1, MAX_HEART_RATE)
        max_interval = _trunc_div(self.sampling_frequency * 60, MIN_HEART_RATE)

        intervals = []
        for k in range(1, len(valley_locs)):
            interval = valley_locs[k] - valley_locs[k - 1]
            if min_interval <= interval <= max_interval:
                intervals.append(interval)

        if not intervals:
            return INVALID_RESULT, False

        reference_interval = _median(intervals)
        tolerance = _trunc_div(reference_interval * PEAK_INTERVAL_TOLERANCE_PERCENT, 100)
        if tolerance < 2:
            tolerance = 2

        accepted_intervals = []
        for interval in intervals:
            if abs(interval - reference_interval) <= tolerance:
                accepted_intervals.append(interval)

        if len(intervals) > 1 and len(accepted_intervals) < 2:
            return INVALID_RESULT, False

        interval_sum = 0
        for interval in accepted_intervals:
            interval_sum += interval
        average_interval = _trunc_div(interval_sum, len(accepted_intervals))
        if average_interval <= 0:
            return INVALID_RESULT, False

        heart_rate = _trunc_div(self.sampling_frequency * 60, average_interval)
        if MIN_HEART_RATE <= heart_rate <= MAX_HEART_RATE:
            return heart_rate, True
        return INVALID_RESULT, False

    def calculate(self, ir_buffer, red_buffer):
        """
        Calculate `(spo2, spo2_valid, heart_rate, heart_rate_valid)`.

        `ir_buffer` and `red_buffer` should be equal-length sequences of integer
        samples. The original Maxim code expects a 4 second window.
        """

        if len(ir_buffer) != len(red_buffer):
            raise ValueError("IR and red buffers must have the same length")

        buffer_size = len(ir_buffer)
        if buffer_size < MA4_SIZE + 2:
            raise ValueError("buffer is too short for the SpO2 algorithm")

        ir_mean = 0
        for sample in ir_buffer:
            ir_mean += int(sample)
        ir_mean //= buffer_size

        x = [0] * buffer_size
        y = [0] * buffer_size

        for k in range(buffer_size):
            x[k] = -(int(ir_buffer[k]) - ir_mean)

        for k in range(buffer_size - MA4_SIZE):
            x[k] = _trunc_div(x[k] + x[k + 1] + x[k + 2] + x[k + 3], 4)

        peak_search_size = buffer_size - MA4_SIZE

        threshold = 0
        for value in x[:peak_search_size]:
            threshold += value
        threshold = _trunc_div(threshold, peak_search_size)
        if threshold < 30:
            threshold = 30
        if threshold > 60:
            threshold = 60

        valley_locs = _find_peaks(x[:peak_search_size], threshold, 4, MAX_NUM_PEAKS)
        heart_rate, heart_rate_valid = self._valid_heart_rate_from_peaks(valley_locs)

        for k in range(buffer_size):
            x[k] = int(ir_buffer[k])
            y[k] = int(red_buffer[k])

        for loc in valley_locs:
            if loc >= buffer_size:
                return INVALID_RESULT, False, heart_rate, heart_rate_valid

        ratio_values = []
        for k in range(len(valley_locs) - 1):
            left = valley_locs[k]
            right = valley_locs[k + 1]

            if right - left > 3:
                y_dc_max = -16777216
                x_dc_max = -16777216
                y_dc_max_idx = 0
                x_dc_max_idx = 0

                for i in range(left, right):
                    if x[i] > x_dc_max:
                        x_dc_max = x[i]
                        x_dc_max_idx = i

                    if y[i] > y_dc_max:
                        y_dc_max = y[i]
                        y_dc_max_idx = i

                y_ac = (y[right] - y[left]) * (y_dc_max_idx - left)
                y_ac = y[left] + _trunc_div(y_ac, right - left)
                y_ac = y[y_dc_max_idx] - y_ac

                x_ac = (x[right] - x[left]) * (x_dc_max_idx - left)
                x_ac = x[left] + _trunc_div(x_ac, right - left)
                x_ac = x[x_dc_max_idx] - x_ac

                numerator = (y_ac * x_dc_max) >> 7
                denominator = (x_ac * y_dc_max) >> 7

                if denominator > 0 and len(ratio_values) < MAX_RATIO_COUNT and numerator != 0:
                    ratio_values.append(_trunc_div(numerator * 100, denominator))

        if ratio_values:
            _sort_ascend(ratio_values)
            middle_idx = len(ratio_values) // 2
            if middle_idx > 1:
                ratio_average = _trunc_div(ratio_values[middle_idx - 1] + ratio_values[middle_idx], 2)
            else:
                ratio_average = ratio_values[middle_idx]
        else:
            ratio_average = 0

        if 2 < ratio_average < len(SPO2_TABLE):
            spo2 = SPO2_TABLE[ratio_average]
            spo2_valid = True
        else:
            spo2 = INVALID_RESULT
            spo2_valid = False

        return spo2, spo2_valid, heart_rate, heart_rate_valid

    heart_rate_and_oxygen_saturation = calculate
    maxim_heart_rate_and_oxygen_saturation = calculate


def heart_rate_and_oxygen_saturation(ir_buffer, red_buffer, sampling_frequency=DEFAULT_SAMPLING_FREQUENCY):
    """
    Convenience wrapper for one-off calculations.

    Reuse `Spo2Calculator` directly if you are calculating continuously on an ESP32.
    """

    return Spo2Calculator(sampling_frequency).calculate(ir_buffer, red_buffer)


maxim_heart_rate_and_oxygen_saturation = heart_rate_and_oxygen_saturation
