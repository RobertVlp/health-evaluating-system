"""MicroPython ports of the MAX3010x heart-rate and SpO2 algorithms."""

from .heart_rate import HeartRateDetector, checkForBeat, check_for_beat, reset_heart_rate_detector
from .spo2_algorithm import (
    DEFAULT_BUFFER_SIZE,
    DEFAULT_SAMPLING_FREQUENCY,
    INVALID_RESULT,
    MAX_HEART_RATE,
    MIN_HEART_RATE,
    Spo2Calculator,
    heart_rate_and_oxygen_saturation,
    maxim_heart_rate_and_oxygen_saturation,
)
from .stability_filter import StepLimitedValueFilter, VitalSignsFilter

__all__ = (
    "DEFAULT_BUFFER_SIZE",
    "DEFAULT_SAMPLING_FREQUENCY",
    "INVALID_RESULT",
    "MAX_HEART_RATE",
    "MIN_HEART_RATE",
    "HeartRateDetector",
    "Spo2Calculator",
    "StepLimitedValueFilter",
    "VitalSignsFilter",
    "checkForBeat",
    "check_for_beat",
    "reset_heart_rate_detector",
    "heart_rate_and_oxygen_saturation",
    "maxim_heart_rate_and_oxygen_saturation",
)
