"""Small filters for stabilizing MAX3010x vital-sign estimates."""


class StepLimitedValueFilter:
    """Reject isolated jumps while allowing sustained changes through."""

    def __init__(self, min_value, max_value, max_step, confirm_count=3):
        self.min_value = min_value
        self.max_value = max_value
        self.max_step = max_step
        self.confirm_count = confirm_count
        self.reset()

    def reset(self):
        self.value = None
        self.pending_value = None
        self.pending_count = 0

    def update(self, value, valid=True):
        if not valid or value is None or value < self.min_value or value > self.max_value:
            return self.value, self.value is not None

        value = int(value)
        if self.value is None:
            self.value = value
            self.pending_value = None
            self.pending_count = 0
            return self.value, True

        if abs(value - self.value) <= self.max_step:
            self.value = (self.value * 2 + value) // 3
            self.pending_value = None
            self.pending_count = 0
            return self.value, True

        if self.pending_value is not None and abs(value - self.pending_value) <= self.max_step:
            self.pending_count += 1
            self.pending_value = (self.pending_value + value) // 2
        else:
            self.pending_value = value
            self.pending_count = 1

        if self.pending_count >= self.confirm_count:
            self.value = self.pending_value
            self.pending_value = None
            self.pending_count = 0

        return self.value, self.value is not None


class VitalSignsFilter:
    """Stable display filter for windowed HR and SpO2 calculations."""

    def __init__(self, heart_rate_step=18, spo2_step=3, confirm_count=3):
        self.heart_rate = StepLimitedValueFilter(40, 180, heart_rate_step, confirm_count)
        self.spo2 = StepLimitedValueFilter(70, 100, spo2_step, confirm_count)

    def reset(self):
        self.heart_rate.reset()
        self.spo2.reset()

    def update(self, heart_rate, heart_rate_valid, spo2, spo2_valid):
        stable_hr, hr_valid = self.heart_rate.update(heart_rate, heart_rate_valid)
        stable_spo2, stable_spo2_valid = self.spo2.update(spo2, spo2_valid)
        return stable_hr, hr_valid, stable_spo2, stable_spo2_valid