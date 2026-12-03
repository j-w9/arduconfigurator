// ArduRover flight mode labels. Keys are the numeric values reported by
// HEARTBEAT.custom_mode and the MODE<n> parameter family on Rover/Boat
// builds (ArduPilot Rover `mode.h` `Mode::Number`). Rover and Sub were
// previously detected but fell back to the Copter mode table, so a real
// Rover showed Copter mode names — this is the real-vehicle fix. Numbers 2,
// 13 and 14 are intentionally unassigned in firmware (no Rover mode), so they
// are left as gaps rather than invented.
// sourced from ArduPilot Rover/mode.h enum class Mode::Number (master)
export const ARDUROVER_FLIGHT_MODE_LABELS: Record<number, string> = {
  0: 'Manual',
  1: 'Acro',
  3: 'Steering',
  4: 'Hold',
  5: 'Loiter',
  6: 'Follow',
  7: 'Simple',
  8: 'Dock',
  9: 'Circle',
  10: 'Auto',
  11: 'RTL',
  12: 'SmartRTL',
  15: 'Guided',
  16: 'Initialising'
}

export function arduroverFlightModeLabel(modeNumber: number | undefined): string | undefined {
  return modeNumber === undefined ? undefined : ARDUROVER_FLIGHT_MODE_LABELS[modeNumber]
}

export function formatArduroverFlightMode(modeNumber: number | undefined): string {
  return arduroverFlightModeLabel(modeNumber) ?? (modeNumber === undefined ? 'Unknown' : `Mode ${modeNumber}`)
}

// WindVane direction-sensor type for WNDVN_TYPE.
// Verbatim from ArduPilot libraries/AP_WindVane/AP_WindVane.cpp @Param: TYPE
// @Values (registered under the "WNDVN_" prefix by Rover/Parameters.cpp
// AP_SUBGROUPINFO(windvane, "WNDVN_", ...)).
export const ARDUROVER_WNDVN_TYPE_LABELS: Record<number, string> = {
  0: 'None',
  1: 'Heading when armed',
  2: 'RC input offset heading when armed',
  3: 'Analog',
  4: 'NMEA',
  10: 'SITL true',
  11: 'SITL apparent'
}

// WindVane speed-sensor type for WNDVN_SPEED_TYPE.
// Verbatim from AP_WindVane.cpp @Param: SPEED_TYPE @Values.
export const ARDUROVER_WNDVN_SPEED_TYPE_LABELS: Record<number, string> = {
  0: 'None',
  1: 'Airspeed library',
  2: 'Modern Devices Wind Sensor',
  3: 'RPM library',
  4: 'NMEA',
  10: 'SITL true',
  11: 'SITL apparent'
}

// WindVane calibration trigger for WNDVN_CAL.
// Verbatim from AP_WindVane.cpp @Param: CAL @Values.
export const ARDUROVER_WNDVN_CAL_LABELS: Record<number, string> = {
  0: 'None',
  1: 'Calibrate direction',
  2: 'Calibrate speed'
}

// Analog input pin values shared by WNDVN_DIR_PIN / WNDVN_SPEED_PIN /
// WNDVN_TEMP_PIN. Verbatim from AP_WindVane.cpp @Values for those pins.
export const ARDUROVER_WNDVN_ANALOG_PIN_LABELS: Record<number, string> = {
  11: 'Pixracer',
  13: 'Pixhawk ADC4',
  14: 'Pixhawk ADC3',
  15: 'Pixhawk ADC6/Pixhawk2 ADC',
  50: 'AUX1',
  51: 'AUX2',
  52: 'AUX3',
  53: 'AUX4',
  54: 'AUX5',
  55: 'AUX6',
  103: 'Pixhawk SBUS'
}

// ArduRover battery-failsafe action values for BATT_FS_LOW_ACT / BATT_FS_CRT_ACT.
// Verbatim from ArduPilot AP_BattMonitor_Params.cpp @Values{Rover} (low and
// critical share the same set). Differs from the Copter enum (value 2 is "Hold"
// on Rover, "RTL" on Copter), so a connected Rover must not use the Copter map.
export const ARDUROVER_BATTERY_FAILSAFE_ACTION_LABELS: Record<number, string> = {
  0: 'Warn only',
  1: 'RTL',
  2: 'Hold',
  3: 'SmartRTL',
  4: 'SmartRTL or Hold',
  5: 'Terminate',
  6: 'Loiter or Hold'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: AUTO_TRIGGER_PIN @Values
export const ARDUROVER_AUTO_TRIGGER_PIN_LABELS: Record<number, string> = {
  [-1]: 'Disabled',
  0: 'APM TriggerPin0',
  1: 'APM TriggerPin1',
  2: 'APM TriggerPin2',
  3: 'APM TriggerPin3',
  4: 'APM TriggerPin4',
  5: 'APM TriggerPin5',
  6: 'APM TriggerPin6',
  7: 'APM TriggerPin7',
  8: 'APM TriggerPin8',
  50: 'AUX1',
  51: 'AUX2',
  52: 'AUX3',
  53: 'AUX4',
  54: 'AUX5',
  55: 'AUX6'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: CH7_OPTION @Values
export const ARDUROVER_CH7_OPTION_LABELS: Record<number, string> = {
  0: 'Nothing',
  1: 'SaveWaypoint',
  2: 'LearnCruiseSpeed',
  3: 'ArmDisarm',
  4: 'Manual',
  5: 'Acro',
  6: 'Steering',
  7: 'Hold',
  8: 'Auto',
  9: 'RTL',
  10: 'SmartRTL',
  11: 'Guided',
  12: 'Loiter'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: LOG_BITMASK @Bitmask
// Rover-specific log bitmask bits; differs from Copter (e.g. bit 13 is
// Steering on Rover, not NTF).
export const ARDUROVER_LOG_BITMASK_BIT_LABELS: Record<number, string> = {
  0: 'Fast Attitude',
  1: 'Medium Attitude',
  2: 'GPS',
  3: 'System Performance',
  4: 'Throttle',
  5: 'Navigation Tuning',
  7: 'IMU',
  8: 'Mission Commands',
  9: 'Battery Monitor',
  10: 'Rangefinder',
  11: 'Compass',
  12: 'Camera',
  13: 'Steering',
  14: 'RC Input-Output',
  19: 'Raw IMU',
  20: 'Video Stabilization',
  21: 'Optical Flow'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: GCS_PID_MASK @Bitmask
export const ARDUROVER_GCS_PID_MASK_BIT_LABELS: Record<number, string> = {
  0: 'Steering',
  1: 'Throttle',
  2: 'Pitch',
  3: 'Left Wheel',
  4: 'Right Wheel',
  5: 'Sailboat Heel',
  6: 'Velocity North',
  7: 'Velocity East'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: FS_OPTIONS @Bitmask
export const ARDUROVER_FS_OPTIONS_BIT_LABELS: Record<number, string> = {
  0: 'Failsafe enabled in Hold mode'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: GUID_OPTIONS @Bitmask
export const ARDUROVER_GUID_OPTIONS_BIT_LABELS: Record<number, string> = {
  6: 'SCurves used for navigation'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: MANUAL_OPTIONS @Bitmask
export const ARDUROVER_MANUAL_OPTIONS_BIT_LABELS: Record<number, string> = {
  0: 'Enable steering speed scaling'
}

// sourced from ArduPilot libraries/AC_Avoidance/AP_OAPathPlanner.cpp @Param: TYPE @Values
export const ARDUROVER_OA_TYPE_LABELS: Record<number, string> = {
  0: 'Disabled',
  1: 'BendyRuler',
  2: 'Dijkstra',
  3: 'Dijkstra with BendyRuler'
}

// sourced from ArduPilot libraries/AP_Proximity/AP_Proximity_Params.cpp @Param: _TYPE @Values
export const ARDUROVER_PRX_TYPE_LABELS: Record<number, string> = {
  0: 'None',
  2: 'MAVLink',
  3: 'TeraRangerTower',
  4: 'RangeFinder',
  5: 'RPLidarA2',
  6: 'TeraRangerTowerEvo',
  7: 'LightwareSF40c',
  8: 'LightwareSF45B',
  10: 'SITL',
  12: 'AirSimSITL',
  13: 'CygbotD1',
  14: 'DroneCAN',
  15: 'Scripting',
  16: 'LD06',
  17: 'MR72_CAN',
  18: 'HexsoonRadar'
}

// sourced from ArduPilot libraries/AP_Proximity/AP_Proximity_Params.cpp @Param: _ORIENT @Values
export const ARDUROVER_PRX_ORIENT_LABELS: Record<number, string> = {
  0: 'Default',
  1: 'Upside Down'
}

// sourced from ArduPilot libraries/AP_Follow/AP_Follow.cpp @Param: _OFS_TYPE @Values
export const ARDUROVER_FOLL_OFS_TYPE_LABELS: Record<number, string> = {
  0: 'North-East-Down',
  1: 'Relative to lead vehicle heading'
}

// sourced from ArduPilot libraries/AP_Follow/AP_Follow.cpp @Param: _OPTIONS @Values
export const ARDUROVER_FOLL_OPTIONS_BIT_LABELS: Record<number, string> = {
  0: 'Mount follows lead vehicle on mode enter'
}

// sourced from ArduPilot Rover/mode_circle.cpp @Param: _DIR @Values
// Registered under "CIRC" prefix by Rover mode_circle.cpp.
export const ARDUROVER_CIRCLE_DIR_LABELS: Record<number, string> = {
  0: 'Clockwise',
  1: 'Counter-Clockwise'
}

// sourced from ArduPilot Rover/mode_dock.cpp @Param: _HDG_CORR_EN @Values
// Registered under "DOCK" prefix by Rover mode_dock.cpp.
export const ARDUROVER_DOCK_HDG_CORR_EN_LABELS: Record<number, string> = {
  0: 'Disabled',
  1: 'Enabled'
}
