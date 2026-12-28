import type { FirmwareMetadataBundle, ParameterValueOption } from './types.js'
import { AHRS_ORIENTATION_OPTIONS, LOG_DISARMED_OPTIONS } from './shared-enums.js'
import { buildMountParameterDefinitions } from './shared-mount.js'
import { buildRcOptionParameterDefinitions } from './arducopter.js'
import { buildExternalVisionParameterDefinitions } from './shared-external-vision.js'
import { buildOpticalFlowParameterDefinitions } from './shared-optical-flow.js'
import { buildRangefinderParameterDefinitions } from './shared-rangefinder.js'
import { RELAY_INSTANCE_COUNT, buildRelayParameterDefinitions } from './shared-relay.js'
import {
  ARDUCOPTER_BATTERY_MONITOR_LABELS,
  ARDUCOPTER_BATTERY_VOLTAGE_SOURCE_LABELS,
  ARDUCOPTER_FLTMODE_CHANNEL_LABELS,
  ARDUCOPTER_LOG_BACKEND_LABELS,
  ARDUCOPTER_OSD_CHANNEL_LABELS,
  ARDUCOPTER_OSD_SWITCH_METHOD_LABELS,
  ARDUCOPTER_OSD_TYPE_LABELS,
  ARDUCOPTER_RSSI_TYPE_LABELS,
  ARDUCOPTER_SERIAL_BAUD_LABELS,
  ARDUCOPTER_SERIAL_OPTION_BIT_LABELS,
  ARDUCOPTER_SERIAL_PROTOCOL_LABELS,
  ARDUCOPTER_SERIAL_RTSCTS_LABELS,
  ARDUCOPTER_VTX_ENABLE_LABELS,
  ARDUCOPTER_SERVO_FUNCTION_LABELS,
  ARDUCOPTER_ARMING_SKIPCHK_BIT_LABELS,
  ARDUCOPTER_BLH_AUTO_LABELS,
  ARDUCOPTER_DSHOT_ESC_TYPE_LABELS,
  ARDUCOPTER_DSHOT_RATE_LABELS,
  ARDUCOPTER_OUTPUT_CHANNEL_BIT_LABELS,
  ARDUCOPTER_ARMING_REQUIRE_LABELS,
  ARDUCOPTER_ARMING_RUDDER_LABELS,
  ARDUCOPTER_SCHED_LOOP_RATE_LABELS,
  ARDUCOPTER_INS_GYRO_RATE_LABELS,
  ARDUCOPTER_RC_OPTIONS_BIT_LABELS,
  ARDUCOPTER_COMPASS_EXTERNAL_LABELS,
  ARDUCOPTER_COMPASS_AUTO_ROT_LABELS,
  ARDUCOPTER_COMPASS_DISBLMSK_BIT_LABELS,
  ARDUCOPTER_CAM_TRIGG_TYPE_LABELS,
  ARDUCOPTER_CAM_AUTO_ONLY_LABELS
} from './arducopter-enums.js'
import {
  ARDUROVER_AUTO_TRIGGER_PIN_LABELS,
  ARDUROVER_BATTERY_FAILSAFE_ACTION_LABELS,
  ARDUROVER_CH7_OPTION_LABELS,
  ARDUROVER_CIRCLE_DIR_LABELS,
  ARDUROVER_DOCK_HDG_CORR_EN_LABELS,
  ARDUROVER_FLIGHT_MODE_LABELS,
  ARDUROVER_FOLL_OFS_TYPE_LABELS,
  ARDUROVER_FOLL_OPTIONS_BIT_LABELS,
  ARDUROVER_FS_OPTIONS_BIT_LABELS,
  ARDUROVER_GCS_PID_MASK_BIT_LABELS,
  ARDUROVER_GUID_OPTIONS_BIT_LABELS,
  ARDUROVER_LOG_BITMASK_BIT_LABELS,
  ARDUROVER_MANUAL_OPTIONS_BIT_LABELS,
  ARDUROVER_OA_TYPE_LABELS,
  ARDUROVER_PRX_ORIENT_LABELS,
  ARDUROVER_PRX_TYPE_LABELS,
  ARDUROVER_WNDVN_ANALOG_PIN_LABELS,
  ARDUROVER_WNDVN_CAL_LABELS,
  ARDUROVER_WNDVN_SPEED_TYPE_LABELS,
  ARDUROVER_WNDVN_TYPE_LABELS
} from './ardurover-enums.js'

function enumOptions(labelMap: Record<number, string>): ParameterValueOption[] {
  return Object.entries(labelMap)
    .map(([value, label]) => ({ value: Number(value), label }))
    .sort((left, right) => left.value - right.value)
}

function buildServoChannelParameterDefinitions(maxChannelNumber: number): FirmwareMetadataBundle['parameters'] {
  const definitions: FirmwareMetadataBundle['parameters'] = {}

  for (let channelNumber = 1; channelNumber <= maxChannelNumber; channelNumber += 1) {
    definitions[`SERVO${channelNumber}_FUNCTION`] = {
      id: `SERVO${channelNumber}_FUNCTION`,
      label: `Output ${channelNumber} Function`,
      description: `Assigned function for output channel ${channelNumber}.`,
      category: 'outputs',
      notes: ['After remapping outputs, confirm the new assignment with a guarded motor or output review before flight.'],
      options: enumOptions(ARDUCOPTER_SERVO_FUNCTION_LABELS)
    }
    definitions[`SERVO${channelNumber}_MIN`] = {
      id: `SERVO${channelNumber}_MIN`,
      label: `Output ${channelNumber} PWM Min`,
      description: `Minimum PWM value (microseconds) for output channel ${channelNumber}.`,
      category: 'outputs',
      unit: 'µs',
      minimum: 800,
      maximum: 2200,
      step: 1
    }
    definitions[`SERVO${channelNumber}_MAX`] = {
      id: `SERVO${channelNumber}_MAX`,
      label: `Output ${channelNumber} PWM Max`,
      description: `Maximum PWM value (microseconds) for output channel ${channelNumber}.`,
      category: 'outputs',
      unit: 'µs',
      minimum: 800,
      maximum: 2200,
      step: 1
    }
    definitions[`SERVO${channelNumber}_TRIM`] = {
      id: `SERVO${channelNumber}_TRIM`,
      label: `Output ${channelNumber} PWM Trim`,
      description: `Centre/idle PWM value (microseconds) for output channel ${channelNumber}.`,
      category: 'outputs',
      unit: 'µs',
      minimum: 800,
      maximum: 2200,
      step: 1
    }
    definitions[`SERVO${channelNumber}_REVERSED`] = {
      id: `SERVO${channelNumber}_REVERSED`,
      label: `Output ${channelNumber} Reversed`,
      description: `Whether the output direction on channel ${channelNumber} is inverted.`,
      category: 'outputs',
      minimum: 0,
      maximum: 1,
      options: [
        { value: 0, label: 'Normal' },
        { value: 1, label: 'Reversed' }
      ]
    }
  }

  return definitions
}

const enabledDisabledOptions: ParameterValueOption[] = [
  { value: 0, label: 'Disabled' },
  { value: 1, label: 'Enabled' }
]

// sourced from ArduPilot Rover/Parameters.cpp @Param: FS_ACTION @Values
const ARDUROVER_FS_ACTION_LABELS: Record<number, string> = {
  0: 'Nothing',
  1: 'RTL',
  2: 'Hold',
  3: 'SmartRTL or RTL',
  4: 'SmartRTL or Hold',
  5: 'Terminate',
  6: 'Loiter or Hold'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: FS_CRASH_CHECK @Values
const ARDUROVER_FS_CRASH_CHECK_LABELS: Record<number, string> = {
  0: 'Disabled',
  1: 'Hold',
  2: 'HoldAndDisarm'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: FS_EKF_ACTION @Values
const ARDUROVER_FS_EKF_ACTION_LABELS: Record<number, string> = {
  0: 'Disabled',
  1: 'Hold',
  2: 'ReportOnly'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: FS_THR_ENABLE @Values
const ARDUROVER_FS_THR_ENABLE_LABELS: Record<number, string> = {
  0: 'Disabled',
  1: 'Enabled',
  2: 'Enabled Continue with Mission in Auto'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: FS_GCS_ENABLE @Values
const ARDUROVER_GCS_FS_LABELS: Record<number, string> = {
  0: 'Disabled',
  1: 'Enabled',
  2: 'Enabled Continue with Mission in Auto'
}

const ARDUROVER_PILOT_STEER_TYPE_LABELS: Record<number, string> = {
  0: 'Default',
  1: 'Two paddles (input separately)',
  2: 'Direction reversed when backing up',
  3: 'Direction unchanged when backing up'
}

const ARDUROVER_FRAME_CLASS_LABELS: Record<number, string> = {
  0: 'Undefined',
  1: 'Rover',
  2: 'Boat',
  3: 'BalanceBot'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: FRAME_TYPE @Values
const ARDUROVER_FRAME_TYPE_LABELS: Record<number, string> = {
  0: 'Default',
  1: 'Omni3',
  2: 'OmniX',
  3: 'OmniPlus',
  4: 'Omni3Mecanum'
}

// sourced from ArduPilot libraries/AR_Motors/AP_MotorsUGV.cpp @Param: PWM_TYPE @Values
const ARDUROVER_MOT_PWM_TYPE_LABELS: Record<number, string> = {
  0: 'Normal',
  1: 'OneShot',
  2: 'OneShot125',
  3: 'BrushedWithRelay',
  4: 'BrushedBiPolar',
  5: 'DShot150',
  6: 'DShot300',
  7: 'DShot600',
  8: 'DShot1200'
}

// sourced from ArduPilot libraries/AR_Motors/AP_MotorsUGV.cpp @Param: SAFE_DISARM @Values
const ARDUROVER_MOT_SAFE_DISARM_LABELS: Record<number, string> = {
  0: 'PWM enabled while disarmed',
  1: 'PWM disabled while disarmed'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: LOIT_TYPE @Values
const ARDUROVER_LOIT_TYPE_LABELS: Record<number, string> = {
  0: 'Forward or reverse to target point',
  1: 'Always face bow towards target point',
  2: 'Always face stern towards target point'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: MIS_DONE_BEHAVE @Values
const ARDUROVER_MIS_DONE_BEHAVE_LABELS: Record<number, string> = {
  0: 'Hold in Auto Mode',
  1: 'Loiter in Auto Mode',
  2: 'Acro Mode',
  3: 'Manual Mode'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: SIMPLE_TYPE @Values
const ARDUROVER_SIMPLE_TYPE_LABELS: Record<number, string> = {
  0: 'InitialHeading',
  1: 'CardinalDirections'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: STICK_MIXING @Values
const ARDUROVER_STICK_MIXING_LABELS: Record<number, string> = {
  0: 'Disabled',
  1: 'Enabled'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: FS_EKF_THRESH @Values
const ARDUROVER_FS_EKF_THRESH_LABELS: Record<number, string> = {
  0.6: 'Strict',
  0.8: 'Default',
  1.0: 'Relaxed'
}

// sourced from ArduPilot Rover/Parameters.cpp @Param: MANUAL_STR_EXPO @Values
const ARDUROVER_MANUAL_STR_EXPO_LABELS: Record<number, string> = {
  0: 'Disabled',
  0.1: 'Very Low',
  0.2: 'Low',
  0.3: 'Medium',
  0.4: 'High',
  0.5: 'Very High'
}

const frameStarterCautions = [
  'FRAME_CLASS selects the vehicle type (ground rover, boat, or balance bot) and takes effect after a reboot.',
  'This only selects the vehicle class — finish motor/steering, sensor, and tuning setup afterward.',
  'A pre-apply snapshot is captured automatically so you can roll back to the previous setup if needed.'
]

const modeChannelNotes = [
  'RC channel for drive-mode selection (MODE1–MODE6). Default channel 8.'
]
const serialProtocolNotes = ['Reboot required after changing a serial protocol assignment.']
const serialBaudNotes = ['Baud is a coded value (for example 115 = 115200).']
const serialOptionsNotes = ['Advanced UART option bitmask; leave at 0 unless a peripheral needs inversion/half-duplex.']
const serialFlowControlNotes = ['RTS/CTS hardware flow control; most peripherals use 0 (disabled).']
const steeringRateNotes = [
  'Raise P until heading tracks without weaving, then add I for steady-state error.'
]
const speedThrottleNotes = [
  'Tune after the steering loop is stable.'
]
const cruiseNotes = [
  'Set from a real flat-ground run. The speed controller feeds forward from this pair.'
]
const sailNotes = [
  'SAIL_ENABLE requires a reboot. HEEL_MAX engages the heel PID below.'
]
const sailHeelNotes = [
  'Keeps heel below SAIL_HEEL_MAX. Gain ranges are not documented in source; start small.'
]
const windVaneNotes = [
  'WNDVN_CAL: 1 = direction, 2 = speed. Filter frequency -1 = off.'
]
const roverNavNotes = [
  'WP_ACCEL/WP_JERK shape speed changes between waypoints.'
]
const loiterNotes = [
  'LOIT_RADIUS is the free-drift zone around the target.'
]
const pivotNotes = [
  'Skid-steer in-place rotation when heading change exceeds PIVOT_TURN_ANGLE.'
]
const balanceBotNotes = [
  'Only applies when FRAME_CLASS = 3 (BalanceBot).'
]
const motorAdvancedNotes = [
  'MOT_THST_EXPO: 0 = linear. MOT_STR_THR_MIX: steering vs throttle priority on skid-steer.'
]
const followNotes = [
  'Tracks another MAVLink vehicle by SYSID. FOLL_OFS_X/Y/Z set the offset from the leader.'
]
const objectAvoidanceNotes = [
  'Wraps Auto/Guided navigation. OA_TYPE selects the algorithm; PRX1_TYPE feeds obstacles.'
]
const circleNotes = [
  'Fixed-radius loop around the entry point. CIRC_SPEED = 0 uses WP_SPEED.'
]
const dockNotes = [
  'Approaches a docking target along a compass heading. DOCK_HDG_CORR_EN corrects heading drift.'
]

function serialPortDisplayName(portNumber: number): string {
  switch (portNumber) {
    case 0:
      return 'USB / Console'
    case 1:
      return 'Telemetry 1'
    case 2:
      return 'Telemetry 2'
    case 3:
      return 'GPS / UART3'
    default:
      return `Serial ${portNumber}`
  }
}

function buildSerialPortParameterDefinitions(maxPortNumber: number): FirmwareMetadataBundle['parameters'] {
  const definitions: FirmwareMetadataBundle['parameters'] = {}

  for (let portNumber = 0; portNumber <= maxPortNumber; portNumber += 1) {
    const portLabel = serialPortDisplayName(portNumber)

    definitions[`SERIAL${portNumber}_PROTOCOL`] = {
      id: `SERIAL${portNumber}_PROTOCOL`,
      label: `${portLabel} Protocol`,
      description: `Assigned serial protocol for ${portLabel}.`,
      category: 'ports',
      minimum: -1,
      maximum: 50,
      rebootRequired: true,
      notes: serialProtocolNotes,
      options: enumOptions(ARDUCOPTER_SERIAL_PROTOCOL_LABELS)
    }

    definitions[`SERIAL${portNumber}_BAUD`] = {
      id: `SERIAL${portNumber}_BAUD`,
      label: `${portLabel} Baud`,
      description: `Configured baud rate for ${portLabel}.`,
      category: 'ports',
      minimum: 1,
      // 12.5 MBaud is encoded as the direct rate 12500000; the ceiling must
      // allow it or selecting the top baud option reads back as invalid.
      maximum: 12500000,
      notes: serialBaudNotes,
      options: enumOptions(ARDUCOPTER_SERIAL_BAUD_LABELS)
    }

    // SERIAL0 (Console UART) has no _OPTIONS register on real ArduPilot
    // firmware — only PROTOCOL + BAUD. Emitting it here would surface a
    // ghost entry under the raw Parameters tab that never matches anything
    // the FC streams. Only emit OPTIONS for SERIAL1..N.
    if (portNumber > 0) {
      definitions[`SERIAL${portNumber}_OPTIONS`] = {
        id: `SERIAL${portNumber}_OPTIONS`,
        label: `${portLabel} Serial Options`,
        description: `Advanced UART option bitmask for ${portLabel}.`,
        category: 'ports',
        minimum: 0,
        maximum: 8191,
        bitmask: true,
        rebootRequired: true,
        notes: serialOptionsNotes,
        options: enumOptions(ARDUCOPTER_SERIAL_OPTION_BIT_LABELS)
      }
    }

    if (portNumber > 0 && portNumber <= 6) {
      definitions[`BRD_SER${portNumber}_RTSCTS`] = {
        id: `BRD_SER${portNumber}_RTSCTS`,
        label: `${portLabel} Flow Control`,
        description: `RTS/CTS flow-control behavior for ${portLabel}.`,
        category: 'ports',
        minimum: 0,
        maximum: 3,
        rebootRequired: true,
        notes: serialFlowControlNotes,
        options: enumOptions(ARDUCOPTER_SERIAL_RTSCTS_LABELS)
      }
    }
  }

  return definitions
}

function buildModeParameterDefinitions(): FirmwareMetadataBundle['parameters'] {
  const definitions: FirmwareMetadataBundle['parameters'] = {
    MODE_CH: {
      id: 'MODE_CH',
      label: 'Mode Channel',
      description: 'Receiver channel used to select Rover drive modes.',
      category: 'modes',
      minimum: 0,
      maximum: 16,
      notes: modeChannelNotes,
      options: enumOptions(ARDUCOPTER_FLTMODE_CHANNEL_LABELS)
    }
  }
  for (let slot = 1; slot <= 6; slot += 1) {
    definitions[`MODE${slot}`] = {
      id: `MODE${slot}`,
      label: `Drive Mode ${slot}`,
      description: `Mode assigned to switch position ${slot}.`,
      category: 'modes',
      options: enumOptions(ARDUROVER_FLIGHT_MODE_LABELS)
    }
  }
  return definitions
}

export const arduroverMetadata: FirmwareMetadataBundle = {
  firmware: 'ArduRover',
  appViews: [
    { id: 'setup', label: 'Setup', description: 'Connection, calibration, and guided Rover setup.', order: 1 },
    { id: 'ports', label: 'Ports', description: 'Serial roles, GPS links, and peripheral setup.', order: 2 },
    { id: 'osd', label: 'OSD', description: 'FPV display backend, screen mode, and overlay switching.', order: 4 },
    { id: 'receiver', label: 'Receiver', description: 'RC mapping, ranges, and drive modes.', order: 5 },
    { id: 'motors', label: 'Motors', description: 'Throttle / skid-motor output assignments and drive-config motor behavior.', order: 7 },
    { id: 'servos', label: 'Servos', description: 'Steering servo and aux peripheral servo outputs.', order: 7.5 },
    { id: 'failsafe', label: 'Failsafe', description: 'Rover throttle/GCS failsafe and battery failsafe overview.', order: 9 },
    { id: 'logs', label: 'Logs', description: 'Onboard log backend, retention, and replay summary.', order: 10 },
    { id: 'snapshots', label: 'Snapshots', description: 'Capture, compare, and restore known-good parameter sets.', order: 11 },
    { id: 'tuning', label: 'Tuning', description: 'Steering-rate, speed/throttle, navigation, and sailing tuning.', order: 12 },
    { id: 'presets', label: 'Presets', description: 'Future home for Rover tuning presets (not populated in the first cut).', order: 13 },
    { id: 'config', label: 'Setup', description: 'Setup — drive, RC, modes, arming, battery, and system settings.', order: 13.5 },
    { id: 'parameters', label: 'Parameters', description: 'Low-level parameter editing and backup work.', order: 14 }
  ],
  categories: {
    drive: { id: 'drive', label: 'Drive', description: 'Cruise speed/throttle and pilot steering behavior.', order: 1, viewId: 'motors' },
    sensors: { id: 'sensors', label: 'Sensors', description: 'Board orientation and sensor-related setup.', order: 2, viewId: 'setup' },
    ports: { id: 'ports', label: 'Ports', description: 'Serial roles, baud rates, and peripheral transport settings.', order: 3, viewId: 'ports' },
    vtx: { id: 'vtx', label: 'VTX', description: 'Video transmitter control settings.', order: 4, viewId: 'osd' },
    osd: { id: 'osd', label: 'OSD', description: 'On-screen display backend and switching.', order: 5, viewId: 'osd' },
    radio: { id: 'radio', label: 'Receiver', description: 'RC input mapping and ranges.', order: 6, viewId: 'receiver' },
    modes: { id: 'modes', label: 'Modes', description: 'Drive-mode switch assignments.', order: 7, viewId: 'receiver' },
    motors: { id: 'motors', label: 'Motors & Outputs', description: 'Throttle limits and motor output behavior.', order: 8, viewId: 'motors' },
    gimbal: { id: 'gimbal', label: 'Gimbal / Mount', description: 'Camera gimbal/mount driver, control mode, and per-axis angle limits (MNT1/MNT2).', order: 8.5, viewId: 'motors' },
    rangefinder: { id: 'rangefinder', label: 'Rangefinder / Lidar', description: 'Rangefinder driver, orientation, range limits, and mounting offsets (RNGFND1).', order: 8.6, viewId: 'motors' },
    // Paired with Rangefinder above. Rover is the one vehicle that can skip the
    // rangefinder entirely (FLOW_HGT_OVR fixes the sensor height instead).
    'optical-flow': { id: 'optical-flow', label: 'Optical Flow', description: 'Optical flow sensor driver, yaw alignment, scale correction, height override, and mounting offsets (FLOW_).', order: 8.65, viewId: 'motors' },
    relays: { id: 'relays', label: 'Relays', description: 'GPIO relay function mapping, pin assignment, default state, and signal inversion (RELAY1..RELAY6).', order: 8.7, viewId: 'servos' },
    steering: { id: 'steering', label: 'Steering Tuning', description: 'Steering-rate and steering-angle controller gains.', order: 9, viewId: 'tuning' },
    speed: { id: 'speed', label: 'Speed Tuning', description: 'Throttle/speed controller gains.', order: 10, viewId: 'tuning' },
    navigation: { id: 'navigation', label: 'Navigation', description: 'Waypoint and turn behavior.', order: 11, viewId: 'tuning' },
    sailing: { id: 'sailing', label: 'Sailing', description: 'Sailboat trim angles, heel limit, and the sail-heel controller.', order: 11.4, viewId: 'tuning' },
    windvane: { id: 'windvane', label: 'Wind Vane', description: 'Wind direction/speed sensor selection, scaling, and filtering.', order: 11.6, viewId: 'tuning' },
    'auto-mission': { id: 'auto-mission', label: 'Auto / Mission', description: 'Mission completion behavior, loiter tuning, stick mixing, and Simple mode.', order: 11.8, viewId: 'tuning' },
    'balance-bot': { id: 'balance-bot', label: 'Balance Bot', description: 'Pitch limits and trim for two-wheeled self-balancing rovers (FRAME_CLASS=3).', order: 11.9, viewId: 'tuning' },
    follow: { id: 'follow', label: 'Follow', description: 'Follow-mode target, offset, and distance settings.', order: 12.1, viewId: 'tuning' },
    'object-avoidance': { id: 'object-avoidance', label: 'Object Avoidance', description: 'Path-planning algorithm and proximity sensor for obstacle avoidance.', order: 12.2, viewId: 'tuning' },
    circle: { id: 'circle', label: 'Circle', description: 'Circle mode radius, speed, and direction.', order: 12.3, viewId: 'tuning' },
    dock: { id: 'dock', label: 'Dock', description: 'Dock mode approach speed, heading correction, and stopping distance.', order: 12.4, viewId: 'tuning' },
    power: { id: 'power', label: 'Power', description: 'Battery monitoring and arming voltage.', order: 12, viewId: 'config' },
    failsafe: { id: 'failsafe', label: 'Failsafe', description: 'Throttle, GCS, and battery failsafe behavior.', order: 13, viewId: 'failsafe' },
    logging: { id: 'logging', label: 'Logging', description: 'Dataflash backend and retention.', order: 14, viewId: 'parameters' }
  },
  presetGroups: {
    'starter-config': {
      id: 'starter-config',
      label: 'Starter Config',
      description: 'One-tap vehicle-class selection to bootstrap a fresh board — sets the frame class only.',
      order: 0
    }
  },
  presets: {
    'starter-rover': {
      id: 'starter-rover',
      label: 'Rover',
      description: 'Standard wheeled/tracked ground rover.',
      groupId: 'starter-config',
      order: 0,
      values: [{ paramId: 'FRAME_CLASS', value: 1 }],
      tags: ['frame', 'rover', 'starter'],
      cautions: frameStarterCautions
    },
    'starter-boat': {
      id: 'starter-boat',
      label: 'Boat',
      description: 'Surface watercraft (enables boat-specific behavior such as loiter-at-station).',
      groupId: 'starter-config',
      order: 1,
      values: [{ paramId: 'FRAME_CLASS', value: 2 }],
      tags: ['frame', 'boat', 'starter'],
      cautions: frameStarterCautions
    },
    'starter-balancebot': {
      id: 'starter-balancebot',
      label: 'Balance Bot',
      description: 'Two-wheeled self-balancing rover.',
      groupId: 'starter-config',
      order: 2,
      values: [{ paramId: 'FRAME_CLASS', value: 3 }],
      tags: ['frame', 'balancebot', 'starter'],
      cautions: frameStarterCautions
    }
  },
  parameters: {
    // Arming checks were missing from this bundle entirely, so the Arming
    // config section — which renders for EVERY vehicle — fell back to a bare
    // number with no bit labels. Both spellings are curated because ArduPilot
    // 4.7 replaced ARMING_CHECK with the INVERTED ARMING_SKIPCHK (a set bit
    // SKIPS that check); use-config-sections.ts picks by detected version.
    ARMING_CHECK: {
      id: 'ARMING_CHECK',
      label: 'Pre-arm checks',
      description:
        'Which pre-arm safety checks must pass before the vehicle will arm. "All checks" (bit 0) runs every check; clear it to pick individual checks. Disabling checks is a flight-safety risk — only do so deliberately on the bench.',
      category: 'failsafe',
      minimum: 0,
      maximum: 1048575,
      step: 1,
      bitmask: true,
      options: enumOptions(ARDUCOPTER_ARMING_SKIPCHK_BIT_LABELS)
    },
    ARMING_SKIPCHK: {
      id: 'ARMING_SKIPCHK',
      label: 'Pre-arm checks to skip',
      description:
        'Which pre-arm safety checks to SKIP before arming (ArduPilot 4.7+, replaces ARMING_CHECK). A set bit disables that check; leave at 0 to run every check. Skipping checks is a flight-safety risk — only do so deliberately on the bench.',
      category: 'failsafe',
      minimum: 0,
      maximum: 1048575,
      step: 1,
      bitmask: true,
      options: enumOptions(ARDUCOPTER_ARMING_SKIPCHK_BIT_LABELS)
    },
    ...buildServoChannelParameterDefinitions(32),
    ...buildSerialPortParameterDefinitions(8),
    ...buildModeParameterDefinitions(),
    ...buildRcOptionParameterDefinitions(5, 16),
    ...buildMountParameterDefinitions(1),
    ...buildMountParameterDefinitions(2),
    ...buildRangefinderParameterDefinitions(1),
    ...buildOpticalFlowParameterDefinitions(),
    ...buildExternalVisionParameterDefinitions(),
    ...Array.from({ length: RELAY_INSTANCE_COUNT }, (_, index) =>
      buildRelayParameterDefinitions(index + 1)
    ).reduce((merged, family) => ({ ...merged, ...family }), {}),

    AHRS_ORIENTATION: {
      id: 'AHRS_ORIENTATION',
      label: 'Board Orientation',
      description: 'Mounting orientation of the autopilot relative to the rover.',
      category: 'sensors',
      minimum: 0,
      maximum: 102,
      options: AHRS_ORIENTATION_OPTIONS
    },
    COMPASS_ENABLE: { id: 'COMPASS_ENABLE', label: 'Compass subsystem', description: 'Master compass enable. When disabled, the entire compass subsystem is off.', category: 'sensors', minimum: 0, maximum: 1, options: enabledDisabledOptions },
    COMPASS_USE: { id: 'COMPASS_USE', label: 'Use Compass 1', description: 'Use the first compass for yaw.', category: 'sensors', options: enabledDisabledOptions },
    COMPASS_USE2: { id: 'COMPASS_USE2', label: 'Use Compass 2', description: 'Use the second compass for yaw.', category: 'sensors', options: enabledDisabledOptions },
    COMPASS_USE3: { id: 'COMPASS_USE3', label: 'Use Compass 3', description: 'Use the third compass for yaw.', category: 'sensors', options: enabledDisabledOptions },
    GPS_TYPE: { id: 'GPS_TYPE', label: 'GPS 1 Type', description: 'Driver for the primary GPS.', category: 'sensors', minimum: 0, maximum: 25 },
    GPS_TYPE2: { id: 'GPS_TYPE2', label: 'GPS 2 Type', description: 'Driver for the secondary GPS.', category: 'sensors', minimum: 0, maximum: 25 },

    FRAME_CLASS: { id: 'FRAME_CLASS', label: 'Vehicle Class', description: 'Base vehicle type — ground rover, boat, or balance bot. Selects the motor/steering mixing model.', category: 'drive', rebootRequired: true, options: enumOptions(ARDUROVER_FRAME_CLASS_LABELS) },
    FRAME_TYPE: { id: 'FRAME_TYPE', label: 'Frame Type', description: 'Steering/motor mixing geometry. Default for normal rover; Omni variants for holonomic platforms.', category: 'drive', rebootRequired: true, options: enumOptions(ARDUROVER_FRAME_TYPE_LABELS) },
    CRUISE_SPEED: { id: 'CRUISE_SPEED', label: 'Cruise Speed', description: 'Target ground speed (m/s) used as the reference for the speed↔throttle relationship.', category: 'drive', minimum: 0, maximum: 100, step: 0.1, notes: cruiseNotes },
    CRUISE_THROTTLE: { id: 'CRUISE_THROTTLE', label: 'Cruise Throttle', description: 'Throttle percentage that produces CRUISE_SPEED on flat ground.', category: 'drive', minimum: 0, maximum: 100, step: 1, notes: cruiseNotes },
    PILOT_STEER_TYPE: { id: 'PILOT_STEER_TYPE', label: 'Pilot Steer Type', description: 'How manual steering input maps to the steering output.', category: 'drive', options: enumOptions(ARDUROVER_PILOT_STEER_TYPE_LABELS) },
    // sourced from ArduPilot Rover/Parameters.cpp @Param: INITIAL_MODE
    INITIAL_MODE: { id: 'INITIAL_MODE', label: 'Initial Mode', description: 'Drive mode selected on boot. Useful with AUTO_TRIGGER_PIN or AUTO_KICKSTART to start in Auto without a receiver.', category: 'drive', options: enumOptions(ARDUROVER_FLIGHT_MODE_LABELS) },
    // sourced from ArduPilot Rover/Parameters.cpp @Param: RTL_SPEED @Range 0 100
    RTL_SPEED: { id: 'RTL_SPEED', label: 'RTL Speed', description: 'Speed (m/s) used during Return-to-Launch; 0 = use WP_SPEED or CRUISE_SPEED.', category: 'drive', minimum: 0, maximum: 100, step: 0.1 },
    // sourced from ArduPilot Rover/Parameters.cpp @Param: ACRO_TURN_RATE @Range 0 360
    ACRO_TURN_RATE: { id: 'ACRO_TURN_RATE', label: 'Acro Turn Rate', description: 'Maximum turn rate in Acro mode (deg/s).', category: 'drive', minimum: 0, maximum: 360, step: 1 },
    // sourced from ArduPilot Rover/Parameters.cpp @Param: CRASH_ANGLE @Range 0 60
    CRASH_ANGLE: { id: 'CRASH_ANGLE', label: 'Crash Angle', description: 'Roll/pitch angle (deg) that triggers crash detection; 0 disables.', category: 'drive', minimum: 0, maximum: 60, step: 1 },
    CRASH_THR_MIN: { id: 'CRASH_THR_MIN', label: 'Crash Throttle Min', description: 'Throttle (%) above which low speed triggers crash detection. 0 disables velocity/turn-rate checks.', category: 'drive', unit: '%', minimum: 0, maximum: 100, step: 1 },
    CRASH_VEL_MIN: { id: 'CRASH_VEL_MIN', label: 'Crash Velocity Min', description: 'Velocity (m/s) below which crash is detected when throttle exceeds CRASH_THR_MIN. 0 disables.', category: 'drive', unit: 'm/s', minimum: 0, maximum: 60, step: 0.1 },
    CRASH_TRAT_MIN: { id: 'CRASH_TRAT_MIN', label: 'Crash Turn Rate Min', description: 'Turn rate (deg/s) below which crash is detected when throttle exceeds CRASH_THR_MIN. 0 disables.', category: 'drive', unit: 'deg/s', minimum: 0, maximum: 360, step: 1 },
    CRASH_TIMEOUT: { id: 'CRASH_TIMEOUT', label: 'Crash Timeout', description: 'Seconds the crash condition must persist before triggering.', category: 'drive', unit: 's', minimum: 0, maximum: 60, step: 0.5 },
    // sourced from ArduPilot Rover/Parameters.cpp @Param: MANUAL_STR_EXPO @Range -0.5 0.95
    MANUAL_STR_EXPO: { id: 'MANUAL_STR_EXPO', label: 'Manual Steering Expo', description: 'Steering expo for faster response at stick edges.', category: 'drive', minimum: -0.5, maximum: 0.95, step: 0.1, options: enumOptions(ARDUROVER_MANUAL_STR_EXPO_LABELS) },

    // --- Pivot turn (skid-steer) ---
    // sourced from ArduPilot Rover/Parameters.cpp @Param: PIVOT_TURN_ANGLE @Range 0 360
    PIVOT_TURN_ANGLE: { id: 'PIVOT_TURN_ANGLE', label: 'Pivot Turn Angle', description: 'Heading-change threshold (deg) to trigger a pivot turn in Auto. 0 = disabled.', category: 'navigation', minimum: 0, maximum: 360, step: 1, notes: pivotNotes },
    // sourced from ArduPilot Rover/Parameters.cpp @Param: PIVOT_TURN_RATE @Range 0 360
    PIVOT_TURN_RATE: { id: 'PIVOT_TURN_RATE', label: 'Pivot Turn Rate', description: 'Desired pivot turn rotation rate (deg/s).', category: 'navigation', minimum: 0, maximum: 360, step: 1, notes: pivotNotes },

    // --- Loiter / mission completion ---
    // sourced from ArduPilot Rover/Parameters.cpp @Param: LOIT_TYPE @Values
    LOIT_TYPE: { id: 'LOIT_TYPE', label: 'Loiter Type', description: 'Facing behavior when moving to the loiter target.', category: 'auto-mission', options: enumOptions(ARDUROVER_LOIT_TYPE_LABELS), notes: loiterNotes },
    // sourced from ArduPilot Rover/Parameters.cpp @Param: LOIT_RADIUS @Range 0 20
    LOIT_RADIUS: { id: 'LOIT_RADIUS', label: 'Loiter Radius', description: 'Distance (m) from the target within which the rover drifts freely.', category: 'auto-mission', minimum: 0, maximum: 20, step: 1, notes: loiterNotes },
    // sourced from ArduPilot Rover/Parameters.cpp @Param: LOIT_SPEED_GAIN (no @Range in source)
    LOIT_SPEED_GAIN: { id: 'LOIT_SPEED_GAIN', label: 'Loiter Speed Gain', description: 'Gain multiplier for speed when outside the loiter radius.', category: 'auto-mission', minimum: 0, maximum: 10, step: 0.1, notes: loiterNotes },
    // sourced from ArduPilot Rover/Parameters.cpp @Param: MIS_DONE_BEHAVE @Values
    MIS_DONE_BEHAVE: { id: 'MIS_DONE_BEHAVE', label: 'Mission Done Behavior', description: 'What the rover does after completing its Auto mission.', category: 'auto-mission', options: enumOptions(ARDUROVER_MIS_DONE_BEHAVE_LABELS) },
    // sourced from ArduPilot Rover/Parameters.cpp @Param: STICK_MIXING @Values
    STICK_MIXING: { id: 'STICK_MIXING', label: 'Stick Mixing', description: 'Allow user steering input in Auto modes.', category: 'auto-mission', options: enumOptions(ARDUROVER_STICK_MIXING_LABELS) },
    // sourced from ArduPilot Rover/Parameters.cpp @Param: SIMPLE_TYPE @Values
    SIMPLE_TYPE: { id: 'SIMPLE_TYPE', label: 'Simple Mode Type', description: 'Heading reference for Simple mode.', category: 'auto-mission', rebootRequired: true, options: enumOptions(ARDUROVER_SIMPLE_TYPE_LABELS) },

    // --- Balance Bot ---
    // sourced from ArduPilot Rover/Parameters.cpp @Param: BAL_PITCH_MAX @Range 0 15
    BAL_PITCH_MAX: { id: 'BAL_PITCH_MAX', label: 'BalanceBot Max Pitch', description: 'Maximum pitch angle (deg) at full throttle.', category: 'balance-bot', minimum: 0, maximum: 15, step: 0.1, notes: balanceBotNotes },
    // sourced from ArduPilot Rover/Parameters.cpp @Param: BAL_PITCH_TRIM @Range -2 2
    BAL_PITCH_TRIM: { id: 'BAL_PITCH_TRIM', label: 'BalanceBot Pitch Trim', description: 'Pitch trim offset (deg) to compensate for center-of-mass tilt.', category: 'balance-bot', minimum: -2, maximum: 2, step: 0.1, notes: balanceBotNotes },

    ATC_STR_RAT_P: { id: 'ATC_STR_RAT_P', label: 'Steering Rate P', description: 'Steering-rate controller proportional gain.', category: 'steering', minimum: 0, maximum: 2, step: 0.001, notes: steeringRateNotes },
    ATC_STR_RAT_I: { id: 'ATC_STR_RAT_I', label: 'Steering Rate I', description: 'Steering-rate controller integral gain.', category: 'steering', minimum: 0, maximum: 2, step: 0.001, notes: steeringRateNotes },
    ATC_STR_RAT_D: { id: 'ATC_STR_RAT_D', label: 'Steering Rate D', description: 'Steering-rate controller derivative gain.', category: 'steering', minimum: 0, maximum: 0.5, step: 0.001, notes: steeringRateNotes },
    ATC_STR_RAT_FF: { id: 'ATC_STR_RAT_FF', label: 'Steering Rate FF', description: 'Steering-rate controller feed-forward gain.', category: 'steering', minimum: 0, maximum: 3, step: 0.001 },
    ATC_STR_RAT_IMAX: { id: 'ATC_STR_RAT_IMAX', label: 'Steering Rate IMAX', description: 'Maximum integrator authority for the steering-rate loop.', category: 'steering', minimum: 0, maximum: 1, step: 0.01 },
    ATC_STR_RAT_MAX: { id: 'ATC_STR_RAT_MAX', label: 'Steering Rate Max', description: 'Maximum commanded steering rate (deg/s); 0 = no limit.', category: 'steering', minimum: 0, maximum: 1000, step: 1 },
    ATC_STR_ANG_P: { id: 'ATC_STR_ANG_P', label: 'Steering Angle P', description: 'Heading-angle to steering-rate proportional gain.', category: 'steering', minimum: 0, maximum: 10, step: 0.01 },
    ATC_STR_RAT_FLTT: { id: 'ATC_STR_RAT_FLTT', label: 'Steering Rate Target Filter', description: 'Steering-rate controller target low-pass filter frequency (Hz).', category: 'steering', minimum: 0, maximum: 100, step: 0.1, notes: steeringRateNotes },
    ATC_STR_RAT_FLTE: { id: 'ATC_STR_RAT_FLTE', label: 'Steering Rate Error Filter', description: 'Steering-rate controller error low-pass filter frequency (Hz).', category: 'steering', minimum: 0, maximum: 100, step: 0.1, notes: steeringRateNotes },
    ATC_STR_RAT_FLTD: { id: 'ATC_STR_RAT_FLTD', label: 'Steering Rate D Filter', description: 'Steering-rate controller derivative-term low-pass filter frequency (Hz).', category: 'steering', minimum: 0, maximum: 100, step: 0.1, notes: steeringRateNotes },
    ATC_STR_RAT_SMAX: { id: 'ATC_STR_RAT_SMAX', label: 'Steering Rate Slew Limit', description: 'Upper limit on the slew rate from the combined steering P and D terms (0 = disabled).', category: 'steering', minimum: 0, maximum: 200, step: 0.5, notes: steeringRateNotes },
    ATC_STR_ACC_MAX: { id: 'ATC_STR_ACC_MAX', label: 'Steering Accel Max', description: 'Maximum steering angular acceleration (deg/s/s); 0 = no limit.', category: 'steering', minimum: 0, maximum: 1000, step: 0.1 },
    ATC_STR_DEC_MAX: { id: 'ATC_STR_DEC_MAX', label: 'Steering Decel Max', description: 'Maximum steering angular deceleration (deg/s/s); 0 = no limit.', category: 'steering', minimum: 0, maximum: 1000, step: 0.1 },

    ATC_SPEED_P: { id: 'ATC_SPEED_P', label: 'Speed P', description: 'Throttle/speed controller proportional gain.', category: 'speed', minimum: 0, maximum: 2, step: 0.001, notes: speedThrottleNotes },
    ATC_SPEED_I: { id: 'ATC_SPEED_I', label: 'Speed I', description: 'Throttle/speed controller integral gain.', category: 'speed', minimum: 0, maximum: 2, step: 0.001, notes: speedThrottleNotes },
    ATC_SPEED_D: { id: 'ATC_SPEED_D', label: 'Speed D', description: 'Throttle/speed controller derivative gain.', category: 'speed', minimum: 0, maximum: 0.5, step: 0.001, notes: speedThrottleNotes },
    ATC_SPEED_IMAX: { id: 'ATC_SPEED_IMAX', label: 'Speed IMAX', description: 'Maximum integrator authority for the speed loop.', category: 'speed', minimum: 0, maximum: 1, step: 0.01 },
    ATC_ACCEL_MAX: { id: 'ATC_ACCEL_MAX', label: 'Acceleration Max', description: 'Maximum commanded acceleration (m/s/s); 0 = no limit.', category: 'speed', minimum: 0, maximum: 10, step: 0.1 },
    ATC_DECEL_MAX: { id: 'ATC_DECEL_MAX', label: 'Deceleration Max', description: 'Maximum commanded deceleration (m/s/s); 0 = use ATC_ACCEL_MAX.', category: 'speed', minimum: 0, maximum: 10, step: 0.1 },
    ATC_BRAKE: { id: 'ATC_BRAKE', label: 'Brake Enable', description: 'Allow reverse throttle to actively brake the rover.', category: 'speed', options: enabledDisabledOptions },
    ATC_SPEED_FF: { id: 'ATC_SPEED_FF', label: 'Speed FF', description: 'Throttle/speed controller feed-forward gain.', category: 'speed', minimum: 0, maximum: 0.5, step: 0.001, notes: speedThrottleNotes },
    ATC_SPEED_FLTT: { id: 'ATC_SPEED_FLTT', label: 'Speed Target Filter', description: 'Speed controller target low-pass filter frequency (Hz).', category: 'speed', minimum: 0, maximum: 100, step: 0.1, notes: speedThrottleNotes },
    ATC_SPEED_FLTE: { id: 'ATC_SPEED_FLTE', label: 'Speed Error Filter', description: 'Speed controller error low-pass filter frequency (Hz).', category: 'speed', minimum: 0, maximum: 100, step: 0.1, notes: speedThrottleNotes },
    ATC_SPEED_FLTD: { id: 'ATC_SPEED_FLTD', label: 'Speed D Filter', description: 'Speed controller derivative-term low-pass filter frequency (Hz).', category: 'speed', minimum: 0, maximum: 100, step: 0.1, notes: speedThrottleNotes },
    ATC_SPEED_SMAX: { id: 'ATC_SPEED_SMAX', label: 'Speed Slew Limit', description: 'Upper limit on the slew rate from the combined speed P and D terms (0 = disabled).', category: 'speed', minimum: 0, maximum: 200, step: 0.5, notes: speedThrottleNotes },
    ATC_STOP_SPEED: { id: 'ATC_STOP_SPEED', label: 'Stop Speed', description: 'Motor output is zeroed once vehicle speed falls below this value (m/s).', category: 'speed', minimum: 0, maximum: 0.5, step: 0.01, notes: speedThrottleNotes },
    SPEED_MAX: { id: 'SPEED_MAX', label: 'Maximum Speed', description: 'Maximum speed (m/s) at full throttle; 0 = estimate from CRUISE_SPEED/CRUISE_THROTTLE.', category: 'speed', minimum: 0, maximum: 30, step: 0.1, notes: speedThrottleNotes },

    WP_SPEED: { id: 'WP_SPEED', label: 'Waypoint Speed', description: 'Target speed (m/s) between waypoints in Auto; 0 = use CRUISE_SPEED.', category: 'navigation', minimum: 0, maximum: 100, step: 0.1 },
    WP_RADIUS: { id: 'WP_RADIUS', label: 'Waypoint Radius', description: 'Distance (m) from a waypoint at which it is considered reached.', category: 'navigation', minimum: 0, maximum: 100, step: 0.1 },
    // Rover 4.3 nav controller refactor: the L1 nav controller (NAVL1_*) and
    // overshoot-permissive cornering (WP_OVERSHOOT) were retired in favor of
    // the s-curve kinematic path planner driven by WP_ACCEL / WP_JERK. The
    // separate top-level TURN_MAX_G was rehomed under the AR_AttitudeControl
    // class as ATC_TURN_MAX_G (same unit, same range — alias-safe). Keep the
    // legacy IDs so curated UX still renders if an older firmware reports
    // them, but flag them so it's obvious which one matches your firmware.
    WP_OVERSHOOT: { id: 'WP_OVERSHOOT', label: 'Waypoint Overshoot (legacy)', description: 'Legacy Rover <4.3 cross-track overshoot allowance (m). Removed in 4.3 s-curve refactor; modern firmware shapes corners with WP_ACCEL / WP_JERK instead.', category: 'navigation', minimum: 0, maximum: 10, step: 0.1 },
    TURN_RADIUS: { id: 'TURN_RADIUS', label: 'Turn Radius', description: 'Minimum turning radius (m) of the vehicle at low speed.', category: 'navigation', minimum: 0, maximum: 10, step: 0.1 },
    TURN_MAX_G: { id: 'TURN_MAX_G', label: 'Turn Max G (legacy)', description: 'Legacy Rover <4.3 name. Modern firmware reports ATC_TURN_MAX_G (same unit g, same range).', category: 'navigation', minimum: 0.1, maximum: 10, step: 0.1 },
    NAVL1_PERIOD: { id: 'NAVL1_PERIOD', label: 'L1 Period (legacy)', description: 'Legacy Rover <4.3 L1-nav-controller period (s). L1 nav was retired in 4.3 in favor of the s-curve kinematic path planner — no direct replacement; tune WP_ACCEL / WP_JERK instead.', category: 'navigation', minimum: 1, maximum: 60, step: 1, notes: roverNavNotes },
    NAVL1_DAMPING: { id: 'NAVL1_DAMPING', label: 'L1 Damping (legacy)', description: 'Legacy Rover <4.3 L1-nav-controller damping. L1 nav was retired in 4.3; tune the s-curve planner (WP_ACCEL/JERK) instead.', category: 'navigation', minimum: 0.6, maximum: 1, step: 0.05, notes: roverNavNotes },
    NAVL1_XTRACK_I: { id: 'NAVL1_XTRACK_I', label: 'L1 Crosstrack Integrator (legacy)', description: 'Legacy Rover <4.3 L1 crosstrack-integrator gain. L1 nav was retired in 4.3 — crosstrack is now controlled by the s-curve planner.', category: 'navigation', minimum: 0, maximum: 0.1, step: 0.01, notes: roverNavNotes },
    WP_ACCEL: { id: 'WP_ACCEL', label: 'Waypoint Acceleration', description: 'Acceleration (m/s/s) used between waypoints; 0 = use ATC_ACCEL_MAX.', category: 'navigation', minimum: 0, maximum: 100, step: 0.1, notes: roverNavNotes },
    WP_JERK: { id: 'WP_JERK', label: 'Waypoint Jerk', description: 'Rate of change of acceleration (m/s/s/s) between waypoints; 0 = same as acceleration.', category: 'navigation', minimum: 0, maximum: 100, step: 0.1, notes: roverNavNotes },
    ATC_TURN_MAX_G: { id: 'ATC_TURN_MAX_G', label: 'Turn Max G', description: 'Maximum cornering lateral acceleration (g). Modern AR_AttitudeControl name; older firmware reports TURN_MAX_G with the same unit and range.', category: 'navigation', minimum: 0.1, maximum: 10, step: 0.01, notes: roverNavNotes },

    // Sailboat family — verbatim from ArduPilot Rover/sailboat.cpp Sailboat
    // var_info[], registered under the "SAIL_" prefix by Rover/Parameters.cpp
    // AP_SUBGROUPINFO(sailboat, "SAIL_", ...). @Range / @Increment / defaults
    // sourced directly from that table; no invented bounds.
    SAIL_ENABLE: { id: 'SAIL_ENABLE', label: 'Enable Sailboat', description: 'This enables Sailboat functionality.', category: 'sailing', rebootRequired: true, notes: sailNotes, options: enabledDisabledOptions },
    SAIL_ANGLE_MIN: { id: 'SAIL_ANGLE_MIN', label: 'Sail Min Angle', description: 'Mainsheet tight, angle between centerline and boom.', category: 'sailing', unit: 'deg', minimum: 0, maximum: 90, step: 1, notes: sailNotes },
    SAIL_ANGLE_MAX: { id: 'SAIL_ANGLE_MAX', label: 'Sail Max Angle', description: 'Mainsheet loose, angle between centerline and boom. For direct-control rotating masts, the rotation angle at SERVOx_MAX/_MIN; this value can exceed 90 degrees if the linkages can physically rotate the mast past that angle.', category: 'sailing', unit: 'deg', minimum: 0, maximum: 90, step: 1, notes: sailNotes },
    SAIL_ANGLE_IDEAL: { id: 'SAIL_ANGLE_IDEAL', label: 'Sail Ideal Angle', description: 'Ideal angle between sail and apparent wind.', category: 'sailing', unit: 'deg', minimum: 0, maximum: 90, step: 1, notes: sailNotes },
    SAIL_HEEL_MAX: { id: 'SAIL_HEEL_MAX', label: 'Sailing Maximum Heel Angle', description: 'When in auto sail trim modes the heel will be limited to this value using PID control.', category: 'sailing', unit: 'deg', minimum: 0, maximum: 90, step: 1, notes: sailNotes },
    SAIL_NO_GO_ANGLE: { id: 'SAIL_NO_GO_ANGLE', label: 'Sailing No-Go Zone Angle', description: 'The typical closest angle to the wind the vehicle will sail at; the vehicle will sail at this angle when going upwind.', category: 'sailing', unit: 'deg', minimum: 0, maximum: 90, step: 1, notes: sailNotes },
    SAIL_WNDSPD_MIN: { id: 'SAIL_WNDSPD_MIN', label: 'Sailboat Minimum Wind Speed', description: 'Minimum wind speed to continue sailing in; at lower wind speeds the sailboat will motor if one is fitted.', category: 'sailing', unit: 'm/s', minimum: 0, maximum: 5, step: 0.1, notes: sailNotes },
    SAIL_XTRACK_MAX: { id: 'SAIL_XTRACK_MAX', label: 'Sailing Max Cross Track Error', description: 'The sailboat will tack when it reaches this cross-track error, defining a corridor 2x this value wide; 0 disables.', category: 'sailing', unit: 'm', minimum: 5, maximum: 25, step: 1, notes: sailNotes },
    SAIL_LOIT_RADIUS: { id: 'SAIL_LOIT_RADIUS', label: 'Sailing Loiter Radius', description: 'When in sailing modes the vehicle will keep moving within this loiter radius.', category: 'sailing', unit: 'm', minimum: 0, maximum: 20, step: 1, notes: sailNotes },

    // Sail-heel PID — produces ATC_SAIL_* via AR_AttitudeControl.cpp
    // AP_SUBGROUPINFO(_sailboat_heel_pid, "_SAIL_", ...) nested under the
    // "ATC_" group. The base AC_PID library documents NO @Range for the
    // gain terms, so P/I/D/FF/IMAX/FLT* carry no editor bounds (avoid
    // inventing them); only SMAX has the source-documented @Range 0 200.
    ATC_SAIL_P: { id: 'ATC_SAIL_P', label: 'Sail Heel P', description: 'Sail-heel controller proportional gain.', category: 'sailing', step: 0.001, notes: sailHeelNotes },
    ATC_SAIL_I: { id: 'ATC_SAIL_I', label: 'Sail Heel I', description: 'Sail-heel controller integral gain.', category: 'sailing', step: 0.001, notes: sailHeelNotes },
    ATC_SAIL_D: { id: 'ATC_SAIL_D', label: 'Sail Heel D', description: 'Sail-heel controller derivative gain.', category: 'sailing', step: 0.001, notes: sailHeelNotes },
    ATC_SAIL_FF: { id: 'ATC_SAIL_FF', label: 'Sail Heel FF', description: 'Sail-heel controller feed-forward gain.', category: 'sailing', step: 0.001, notes: sailHeelNotes },
    ATC_SAIL_IMAX: { id: 'ATC_SAIL_IMAX', label: 'Sail Heel IMAX', description: 'Maximum integrator authority for the sail-heel loop.', category: 'sailing', step: 0.01, notes: sailHeelNotes },
    ATC_SAIL_FLTT: { id: 'ATC_SAIL_FLTT', label: 'Sail Heel Target Filter', description: 'Sail-heel controller target low-pass filter frequency (Hz).', category: 'sailing', unit: 'Hz', step: 0.1, notes: sailHeelNotes },
    ATC_SAIL_FLTE: { id: 'ATC_SAIL_FLTE', label: 'Sail Heel Error Filter', description: 'Sail-heel controller error low-pass filter frequency (Hz).', category: 'sailing', unit: 'Hz', step: 0.1, notes: sailHeelNotes },
    ATC_SAIL_FLTD: { id: 'ATC_SAIL_FLTD', label: 'Sail Heel D Filter', description: 'Sail-heel controller derivative-term low-pass filter frequency (Hz).', category: 'sailing', unit: 'Hz', step: 0.1, notes: sailHeelNotes },
    ATC_SAIL_SMAX: { id: 'ATC_SAIL_SMAX', label: 'Sail Heel Slew Limit', description: 'Upper limit on the slew rate from the combined sail-heel P and D terms (0 = disabled).', category: 'sailing', minimum: 0, maximum: 200, step: 0.5, notes: sailHeelNotes },

    // Wind Vane family — verbatim from ArduPilot
    // libraries/AP_WindVane/AP_WindVane.cpp var_info[], registered under the
    // "WNDVN_" prefix (NOT "WNDVNE_") by Rover/Parameters.cpp
    // AP_SUBGROUPINFO(windvane, "WNDVN_", ...). Filter defaults are -1-aware
    // (a value of -1 disables the filter), so no minimum is asserted on the
    // *_FILT params.
    WNDVN_TYPE: { id: 'WNDVN_TYPE', label: 'Wind Vane Type', description: 'Wind direction sensor type.', category: 'windvane', rebootRequired: true, notes: windVaneNotes, options: enumOptions(ARDUROVER_WNDVN_TYPE_LABELS) },
    WNDVN_DIR_PIN: { id: 'WNDVN_DIR_PIN', label: 'Wind Vane Direction Pin', description: 'Analog input pin to read as wind vane direction.', category: 'windvane', minimum: -1, maximum: 127, notes: windVaneNotes, options: enumOptions(ARDUROVER_WNDVN_ANALOG_PIN_LABELS) },
    WNDVN_DIR_V_MIN: { id: 'WNDVN_DIR_V_MIN', label: 'Wind Vane Voltage Minimum', description: 'Minimum voltage supplied by analog wind vane. When using pin 103, the maximum value of the parameter is 3.3V.', category: 'windvane', unit: 'V', minimum: 0, maximum: 5, step: 0.01, notes: windVaneNotes },
    WNDVN_DIR_V_MAX: { id: 'WNDVN_DIR_V_MAX', label: 'Wind Vane Voltage Maximum', description: 'Maximum voltage supplied by analog wind vane. When using pin 103, the maximum value of the parameter is 3.3V.', category: 'windvane', unit: 'V', minimum: 0, maximum: 5, step: 0.01, notes: windVaneNotes },
    WNDVN_DIR_OFS: { id: 'WNDVN_DIR_OFS', label: 'Wind Vane Headwind Offset', description: 'Angle offset when the analog wind vane is indicating a headwind, i.e. 0 degrees relative to vehicle.', category: 'windvane', unit: 'deg', minimum: 0, maximum: 360, step: 1, notes: windVaneNotes },
    WNDVN_DIR_FILT: { id: 'WNDVN_DIR_FILT', label: 'Wind Vane Direction Filter', description: 'Apparent wind vane direction low-pass filter frequency; a value of -1 disables the filter.', category: 'windvane', unit: 'Hz', step: 0.1, notes: windVaneNotes },
    WNDVN_CAL: { id: 'WNDVN_CAL', label: 'Wind Vane Calibration', description: 'Start wind vane calibration by setting this to 1 (direction) or 2 (speed).', category: 'windvane', notes: windVaneNotes, options: enumOptions(ARDUROVER_WNDVN_CAL_LABELS) },
    WNDVN_DIR_DZ: { id: 'WNDVN_DIR_DZ', label: 'Wind Vane Deadzone', description: 'Wind vane deadzone when using an analog sensor.', category: 'windvane', unit: 'deg', minimum: 0, maximum: 360, step: 1, notes: windVaneNotes },
    WNDVN_SPEED_MIN: { id: 'WNDVN_SPEED_MIN', label: 'Wind Vane Cutoff Wind Speed', description: 'Wind vane direction is ignored when apparent wind speed is below this value (if a wind-speed sensor is present).', category: 'windvane', unit: 'm/s', minimum: 0, maximum: 5, step: 0.1, notes: windVaneNotes },
    WNDVN_SPEED_TYPE: { id: 'WNDVN_SPEED_TYPE', label: 'Wind Speed Sensor Type', description: 'Wind speed sensor type.', category: 'windvane', rebootRequired: true, notes: windVaneNotes, options: enumOptions(ARDUROVER_WNDVN_SPEED_TYPE_LABELS) },
    WNDVN_SPEED_PIN: { id: 'WNDVN_SPEED_PIN', label: 'Wind Speed Sensor Pin', description: 'Wind speed analog input pin for the Modern Devices Wind Sensor rev. p.', category: 'windvane', minimum: -1, maximum: 127, notes: windVaneNotes, options: enumOptions(ARDUROVER_WNDVN_ANALOG_PIN_LABELS) },
    WNDVN_TEMP_PIN: { id: 'WNDVN_TEMP_PIN', label: 'Wind Speed Temp Pin', description: 'Wind speed sensor analog temperature input pin for the Modern Devices Wind Sensor rev. p; set to -1 to disable temperature readings.', category: 'windvane', minimum: -1, maximum: 127, notes: windVaneNotes, options: enumOptions(ARDUROVER_WNDVN_ANALOG_PIN_LABELS) },
    WNDVN_SPEED_OFS: { id: 'WNDVN_SPEED_OFS', label: 'Wind Speed Voltage Offset', description: 'Wind speed sensor analog voltage offset at zero wind speed.', category: 'windvane', unit: 'V', minimum: 0, maximum: 3.3, step: 0.01, notes: windVaneNotes },
    WNDVN_SPEED_FILT: { id: 'WNDVN_SPEED_FILT', label: 'Wind Speed Filter', description: 'Apparent wind speed low-pass filter frequency; a value of -1 disables the filter.', category: 'windvane', unit: 'Hz', step: 0.1, notes: windVaneNotes },
    WNDVN_TRUE_FILT: { id: 'WNDVN_TRUE_FILT', label: 'True Wind Filter', description: 'True wind speed and direction low-pass filter frequency; a value of -1 disables the filter.', category: 'windvane', unit: 'Hz', step: 0.1, notes: windVaneNotes },

    MOT_THR_MIN: { id: 'MOT_THR_MIN', label: 'Throttle Minimum', description: 'Minimum throttle percentage applied when moving (deadzone compensation).', category: 'motors', minimum: 0, maximum: 100, step: 1 },
    MOT_THR_MAX: { id: 'MOT_THR_MAX', label: 'Throttle Maximum', description: 'Maximum throttle percentage the controller may command.', category: 'motors', minimum: 0, maximum: 100, step: 1 },
    MOT_SLEWRATE: { id: 'MOT_SLEWRATE', label: 'Throttle Slew Rate', description: 'Maximum throttle change per second (% / s); 0 = no limit.', category: 'motors', minimum: 0, maximum: 1000, step: 1 },
    MOT_PWM_TYPE: { id: 'MOT_PWM_TYPE', label: 'Motor PWM Type', description: 'Output signal type for the throttle/steering motors.', category: 'motors', options: enumOptions(ARDUROVER_MOT_PWM_TYPE_LABELS) },
    MOT_SAFE_DISARM: { id: 'MOT_SAFE_DISARM', label: 'Safe Disarm', description: 'Whether PWM output is disabled while the rover is disarmed.', category: 'motors', options: enumOptions(ARDUROVER_MOT_SAFE_DISARM_LABELS) },
    MOT_THST_EXPO: { id: 'MOT_THST_EXPO', label: 'Throttle Expo', description: 'Throttle curve exponent (-1 to +1, 0 is linear).', category: 'motors', minimum: -1, maximum: 1, step: 0.01, notes: motorAdvancedNotes },
    MOT_SPD_SCA_BASE: { id: 'MOT_SPD_SCA_BASE', label: 'Speed Scaling Base', description: 'Speed (m/s) above which steering is scaled down. 0 = no speed scaling.', category: 'motors', minimum: 0, maximum: 10, step: 0.1, notes: motorAdvancedNotes },
    MOT_STR_THR_MIX: { id: 'MOT_STR_THR_MIX', label: 'Steering/Throttle Mix', description: 'Priority of steering vs throttle on skid-steer when both saturate (0.5 = equal).', category: 'motors', minimum: 0.5, maximum: 1, step: 0.01, notes: motorAdvancedNotes },
    // sourced from ArduPilot libraries/AR_Motors/AP_MotorsUGV.cpp @Param: PWM_FREQ @Range 1 20
    MOT_PWM_FREQ: { id: 'MOT_PWM_FREQ', label: 'Motor PWM Frequency', description: 'PWM frequency for brushed motors (kHz).', category: 'motors', unit: 'kHz', minimum: 1, maximum: 20, step: 1, rebootRequired: true },
    // sourced from ArduPilot libraries/AR_Motors/AP_MotorsUGV.cpp @Param: VEC_ANGLEMAX @Range 0 90
    MOT_VEC_ANGLEMAX: { id: 'MOT_VEC_ANGLEMAX', label: 'Vector Thrust Max Angle', description: 'Maximum angle (deg) between steering center and full travel for vectored thrust (boats).', category: 'motors', unit: 'deg', minimum: 0, maximum: 90, step: 1 },
    // sourced from ArduPilot libraries/AR_Motors/AP_MotorsUGV.cpp @Param: THST_ASYM @Range 1.0 10.0
    MOT_THST_ASYM: { id: 'MOT_THST_ASYM', label: 'Thrust Asymmetry', description: 'Forward-to-reverse speed ratio for skid-steering (2.0 = motors move twice as fast forward).', category: 'motors', minimum: 1, maximum: 10, step: 0.1 },

    SERVO_DSHOT_RATE: { id: 'SERVO_DSHOT_RATE', label: 'DShot Rate', description: 'How often DShot ESC frames are sent. 0 pins the rate to a fixed 1 kHz; the rest are multiples of the main loop rate.', category: 'outputs', minimum: 0, maximum: 4, rebootRequired: true, options: enumOptions(ARDUCOPTER_DSHOT_RATE_LABELS) },
    SERVO_DSHOT_ESC: { id: 'SERVO_DSHOT_ESC', label: 'ESC type (DShot commands)', description: 'Which DShot command set your ESC firmware understands. "None" disables ALL DShot special commands including reverse-direction and 3D mode.', category: 'outputs', minimum: 0, maximum: 4, rebootRequired: true, options: enumOptions(ARDUCOPTER_DSHOT_ESC_TYPE_LABELS) },
    SERVO_BLH_AUTO: { id: 'SERVO_BLH_AUTO', label: 'BLHeli auto-enable', description: 'Auto-enable BLHeli/DShot passthrough + telemetry on all DShot outputs.', category: 'outputs', minimum: 0, maximum: 1, rebootRequired: true, options: enumOptions(ARDUCOPTER_BLH_AUTO_LABELS) },
    SERVO_BLH_BDMASK: { id: 'SERVO_BLH_BDMASK', label: 'Bidirectional DShot outputs', description: 'Per-output bitmask of channels running bidirectional DShot (RPM telemetry).', category: 'outputs', minimum: 0, maximum: 4294967295, rebootRequired: true, bitmask: true, options: enumOptions(ARDUCOPTER_OUTPUT_CHANNEL_BIT_LABELS) },
    SERVO_BLH_RVMASK: { id: 'SERVO_BLH_RVMASK', label: 'Reverse motor direction', description: 'Per-output bitmask: check an output to reverse that motor via DShot without swapping wires. Requires SERVO_DSHOT_ESC set (not "None") and a reboot.', category: 'outputs', minimum: 0, maximum: 4294967295, rebootRequired: true, bitmask: true, options: enumOptions(ARDUCOPTER_OUTPUT_CHANNEL_BIT_LABELS) },
    SERVO_BLH_POLES: { id: 'SERVO_BLH_POLES', label: 'Motor magnet poles', description: 'Number of motor magnet poles, used to convert ESC eRPM telemetry to real RPM.', category: 'outputs', minimum: 1, maximum: 127, step: 1, rebootRequired: true },

    SCHED_LOOP_RATE: { id: 'SCHED_LOOP_RATE', label: 'Main loop rate', description: 'Scheduler / PID main loop frequency. Reboot required.', category: 'tuning', minimum: 50, maximum: 400, rebootRequired: true, options: enumOptions(ARDUCOPTER_SCHED_LOOP_RATE_LABELS) },
    INS_GYRO_RATE: { id: 'INS_GYRO_RATE', label: 'Gyro update rate', description: 'IMU gyro sample rate. Higher rates feed faster gyro data to the filters but cost CPU. Reboot required.', category: 'tuning', minimum: 0, maximum: 3, rebootRequired: true, options: enumOptions(ARDUCOPTER_INS_GYRO_RATE_LABELS) },
    INS_FAST_SAMPLE: { id: 'INS_FAST_SAMPLE', label: 'Fast sampling (IMU mask)', description: 'Bitmask of which IMUs run fast gyro sampling. Bit 0 = first IMU.', category: 'tuning', minimum: 0, maximum: 7, step: 1 },

    EK3_IMU_MASK: {
      id: 'EK3_IMU_MASK', label: 'EKF IMUs',
      description: 'Which IMUs the EKF uses: one EKF3 core per ticked IMU.',
      category: 'sensors',
      options: [
        { value: 0, label: 'First IMU' }, { value: 1, label: 'Second IMU' },
        { value: 2, label: 'Third IMU' }, { value: 3, label: 'Fourth IMU' },
        { value: 4, label: 'Fifth IMU' }, { value: 5, label: 'Sixth IMU' }
      ],
      bitmask: true, rebootRequired: true
    },

    COMPASS_AUTODEC: { id: 'COMPASS_AUTODEC', label: 'Auto declination', description: 'Automatically calculate the magnetic declination from the GPS position.', category: 'sensors', minimum: 0, maximum: 1, options: enabledDisabledOptions },
    COMPASS_EXTERNAL: { id: 'COMPASS_EXTERNAL', label: 'Compass 1 mounting', description: 'Whether the first compass is connected externally.', category: 'sensors', minimum: 0, maximum: 2, options: enumOptions(ARDUCOPTER_COMPASS_EXTERNAL_LABELS) },
    COMPASS_ORIENT: { id: 'COMPASS_ORIENT', label: 'Compass 1 orientation', description: 'Orientation of the first EXTERNAL compass relative to the vehicle.', category: 'sensors', minimum: 0, maximum: 102, options: AHRS_ORIENTATION_OPTIONS },
    COMPASS_AUTO_ROT: { id: 'COMPASS_AUTO_ROT', label: 'Auto-check orientation', description: 'During compass calibration, check (and optionally fix) the external compass orientation automatically.', category: 'sensors', minimum: 0, maximum: 3, options: enumOptions(ARDUCOPTER_COMPASS_AUTO_ROT_LABELS) },
    COMPASS_DISBLMSK: { id: 'COMPASS_DISBLMSK', label: 'Disabled compass drivers', description: 'Bitmask of compass driver types to block from being used.', category: 'sensors', bitmask: true, options: enumOptions(ARDUCOPTER_COMPASS_DISBLMSK_BIT_LABELS) },

    SYSID_THISMAV: { id: 'SYSID_THISMAV', label: 'MAVLink System ID', description: 'Unique MAVLink system identifier for this autopilot.', category: 'sensors', minimum: 1, maximum: 255, step: 1 },
    SYSID_MYGCS: { id: 'SYSID_MYGCS', label: 'Ground Station System ID', description: 'System ID of the ground station this autopilot accepts commands from.', category: 'sensors', minimum: 1, maximum: 255, step: 1 },
    BRD_BOOT_DELAY: { id: 'BRD_BOOT_DELAY', label: 'Boot delay', description: 'Milliseconds to wait at boot before starting the scheduler.', category: 'sensors', minimum: 0, maximum: 10000, step: 100, rebootRequired: true },

    ARMING_REQUIRE: { id: 'ARMING_REQUIRE', label: 'Arming required', description: 'Whether motors require arming before they will spin.', category: 'failsafe', minimum: 0, maximum: 2, options: enumOptions(ARDUCOPTER_ARMING_REQUIRE_LABELS) },
    ARMING_RUDDER: { id: 'ARMING_RUDDER', label: 'Rudder arm/disarm', description: 'Whether the rudder stick can arm and/or disarm the vehicle.', category: 'failsafe', minimum: 0, maximum: 2, options: enumOptions(ARDUCOPTER_ARMING_RUDDER_LABELS) },

    RC_OPTIONS: { id: 'RC_OPTIONS', label: 'Receiver Options', description: 'Advanced RC input and receiver-behavior bitmask.', category: 'radio', minimum: 0, maximum: 65535, step: 1, bitmask: true, options: enumOptions(ARDUCOPTER_RC_OPTIONS_BIT_LABELS) },
    RC_PROTOCOLS: {
      id: 'RC_PROTOCOLS', label: 'RC protocols',
      description: 'Which RC receiver protocols the autopilot will accept. Leave "All" to auto-detect, or select a single protocol.',
      category: 'radio', rebootRequired: true, bitmask: true,
      options: [
        { value: 0, label: 'All (auto-detect)' }, { value: 1, label: 'PPM' },
        { value: 2, label: 'IBUS' }, { value: 3, label: 'SBUS' },
        { value: 4, label: 'SBUS (non-inverted)' }, { value: 5, label: 'DSM' },
        { value: 6, label: 'SUMD' }, { value: 7, label: 'SRXL' },
        { value: 8, label: 'SRXL2' }, { value: 9, label: 'CRSF' },
        { value: 10, label: 'ST24' }, { value: 11, label: 'FPort' },
        { value: 12, label: 'FPort2' }, { value: 13, label: 'FastSBUS' },
        { value: 14, label: 'DroneCAN' }, { value: 15, label: 'Ghost' },
        { value: 16, label: 'MAVLink Radio' }, { value: 18, label: 'SITL UDP' }
      ]
    },
    RC_SPEED: { id: 'RC_SPEED', label: 'RC Input Rate', description: 'Maximum RC input update rate accepted from the receiver link.', category: 'radio', unit: 'Hz', minimum: 1, maximum: 500, step: 1 },

    CAM_TRIGG_TYPE: { id: 'CAM_TRIGG_TYPE', label: 'Camera Trigger Type', description: 'How the camera shutter is triggered.', category: 'peripherals', minimum: 0, maximum: 3, rebootRequired: true, options: enumOptions(ARDUCOPTER_CAM_TRIGG_TYPE_LABELS) },
    CAM_DURATION: { id: 'CAM_DURATION', label: 'Camera Shutter Duration', description: 'How long the camera shutter is held open, in deci-seconds.', category: 'peripherals', unit: 'ds', minimum: 0, maximum: 50, step: 1 },
    CAM_AUTO_ONLY: { id: 'CAM_AUTO_ONLY', label: 'Distance Trigger in AUTO Only', description: 'When enabled, distance-based camera triggering only runs in AUTO mode.', category: 'peripherals', minimum: 0, maximum: 1, options: enumOptions(ARDUCOPTER_CAM_AUTO_ONLY_LABELS) },
    CAM_SERVO_ON: { id: 'CAM_SERVO_ON', label: 'Servo On PWM', description: 'PWM value to send when triggering the camera servo.', category: 'peripherals', unit: 'µs', minimum: 1000, maximum: 2000, step: 1 },
    CAM_SERVO_OFF: { id: 'CAM_SERVO_OFF', label: 'Servo Off PWM', description: 'PWM value to send when releasing the camera servo.', category: 'peripherals', unit: 'µs', minimum: 1000, maximum: 2000, step: 1 },

    BATT_MONITOR: { id: 'BATT_MONITOR', label: 'Battery Monitor', description: 'Battery monitoring backend.', category: 'power', rebootRequired: true, options: enumOptions(ARDUCOPTER_BATTERY_MONITOR_LABELS) },
    BATT_CAPACITY: { id: 'BATT_CAPACITY', label: 'Battery Capacity', description: 'Pack capacity in mAh.', category: 'power', minimum: 0, maximum: 100000, step: 50 },
    BATT_ARM_VOLT: { id: 'BATT_ARM_VOLT', label: 'Arming Voltage', description: 'Minimum pack voltage required to arm.', category: 'power', minimum: 0, maximum: 60, step: 0.1 },
    BATT_FS_VOLTSRC: { id: 'BATT_FS_VOLTSRC', label: 'Failsafe Voltage Source', description: 'Whether failsafe uses raw or sag-compensated voltage.', category: 'power', options: enumOptions(ARDUCOPTER_BATTERY_VOLTAGE_SOURCE_LABELS) },
    BATT_LOW_VOLT: { id: 'BATT_LOW_VOLT', label: 'Low Voltage', description: 'Pack voltage that triggers the low-battery failsafe.', category: 'failsafe', minimum: 0, maximum: 60, step: 0.1 },
    BATT_FS_LOW_ACT: { id: 'BATT_FS_LOW_ACT', label: 'Low Battery Action', description: 'Action taken on the low-battery failsafe.', category: 'failsafe', options: enumOptions(ARDUROVER_BATTERY_FAILSAFE_ACTION_LABELS) },
    BATT_CRT_VOLT: { id: 'BATT_CRT_VOLT', label: 'Critical Voltage', description: 'Pack voltage that triggers the critical-battery failsafe.', category: 'failsafe', minimum: 0, maximum: 60, step: 0.1 },
    BATT_FS_CRT_ACT: { id: 'BATT_FS_CRT_ACT', label: 'Critical Battery Action', description: 'Action taken on the critical-battery failsafe.', category: 'failsafe', options: enumOptions(ARDUROVER_BATTERY_FAILSAFE_ACTION_LABELS) },

    FS_ACTION: { id: 'FS_ACTION', label: 'Failsafe Action', description: 'What the rover does when a throttle/GCS failsafe fires.', category: 'failsafe', options: enumOptions(ARDUROVER_FS_ACTION_LABELS) },
    FS_THR_ENABLE: { id: 'FS_THR_ENABLE', label: 'Throttle Failsafe', description: 'Enable the RC throttle failsafe.', category: 'failsafe', options: enumOptions(ARDUROVER_FS_THR_ENABLE_LABELS) },
    FS_THR_VALUE: { id: 'FS_THR_VALUE', label: 'Throttle Failsafe PWM', description: 'Throttle PWM below this value triggers the failsafe.', category: 'failsafe', minimum: 910, maximum: 1100, step: 1 },
    FS_TIMEOUT: { id: 'FS_TIMEOUT', label: 'Failsafe Timeout', description: 'Seconds a failsafe condition must persist before the action fires.', category: 'failsafe', minimum: 0.1, maximum: 30, step: 0.1 },
    FS_GCS_ENABLE: { id: 'FS_GCS_ENABLE', label: 'GCS Failsafe', description: 'Enable the ground-station link failsafe.', category: 'failsafe', options: enumOptions(ARDUROVER_GCS_FS_LABELS) },
    FS_CRASH_CHECK: { id: 'FS_CRASH_CHECK', label: 'Crash Check Action', description: 'Action when a crash/stuck condition is detected.', category: 'failsafe', options: enumOptions(ARDUROVER_FS_CRASH_CHECK_LABELS) },
    FS_EKF_ACTION: { id: 'FS_EKF_ACTION', label: 'EKF Failsafe Action', description: 'Action on an EKF (state estimate) failsafe.', category: 'failsafe', options: enumOptions(ARDUROVER_FS_EKF_ACTION_LABELS) },
    FS_EKF_THRESH: { id: 'FS_EKF_THRESH', label: 'EKF Failsafe Threshold', description: 'EKF compass/velocity variance threshold that triggers the failsafe.', category: 'failsafe', minimum: 0, maximum: 1, step: 0.1, options: enumOptions(ARDUROVER_FS_EKF_THRESH_LABELS) },

    FS_GCS_TIMEOUT: { id: 'FS_GCS_TIMEOUT', label: 'GCS Failsafe Timeout', description: 'Seconds before triggering the GCS failsafe.', category: 'failsafe', minimum: 2, maximum: 120, step: 1 },

    RSSI_TYPE: { id: 'RSSI_TYPE', label: 'RSSI Type', description: 'Signal-strength input source.', category: 'radio', options: enumOptions(ARDUCOPTER_RSSI_TYPE_LABELS) },
    RCMAP_ROLL: { id: 'RCMAP_ROLL', label: 'Steering Channel', description: 'RC channel mapped to steering.', category: 'radio', minimum: 1, maximum: 16, step: 1 },
    RCMAP_THROTTLE: { id: 'RCMAP_THROTTLE', label: 'Throttle Channel', description: 'RC channel mapped to throttle.', category: 'radio', minimum: 1, maximum: 16, step: 1 },

    VTX_ENABLE: { id: 'VTX_ENABLE', label: 'VTX Control', description: 'Enable MAVLink/SmartAudio video-transmitter control.', category: 'vtx', options: enumOptions(ARDUCOPTER_VTX_ENABLE_LABELS) },
    OSD_TYPE: { id: 'OSD_TYPE', label: 'OSD Backend', description: 'On-screen display backend.', category: 'osd', options: enumOptions(ARDUCOPTER_OSD_TYPE_LABELS) },
    OSD_CHAN: { id: 'OSD_CHAN', label: 'OSD Screen Channel', description: 'RC channel used to switch OSD screens.', category: 'osd', options: enumOptions(ARDUCOPTER_OSD_CHANNEL_LABELS) },
    OSD_SW_METHOD: { id: 'OSD_SW_METHOD', label: 'OSD Switch Method', description: 'How the OSD screen-switch channel is interpreted.', category: 'osd', options: enumOptions(ARDUCOPTER_OSD_SWITCH_METHOD_LABELS) },

    LOG_BACKEND_TYPE: { id: 'LOG_BACKEND_TYPE', label: 'Log Backend', description: 'Where dataflash logs are written.', category: 'logging', options: enumOptions(ARDUCOPTER_LOG_BACKEND_LABELS) },
    LOG_BITMASK: { id: 'LOG_BITMASK', label: 'Log Bitmask', description: 'Bitmask selecting which message groups are logged.', category: 'logging', minimum: 0, maximum: 65535, step: 1, bitmask: true, options: enumOptions(ARDUROVER_LOG_BITMASK_BIT_LABELS) },
    LOG_FILE_DSRMROT: { id: 'LOG_FILE_DSRMROT', label: 'Rotate Log On Disarm', description: 'Start a new log file each time the rover disarms.', category: 'logging', options: enabledDisabledOptions },
    LOG_DISARMED: { id: 'LOG_DISARMED', label: 'Log While Disarmed', description: 'Continue logging while the rover is disarmed.', category: 'logging', minimum: 0, maximum: 3, options: LOG_DISARMED_OPTIONS },

    // --- Auto mode trigger ---
    // sourced from ArduPilot Rover/Parameters.cpp @Param: AUTO_TRIGGER_PIN
    AUTO_TRIGGER_PIN: { id: 'AUTO_TRIGGER_PIN', label: 'Auto Trigger Pin', description: 'Pin number to enable the throttle in Auto mode. If held low, the motor runs; releasing stops the motor. Use with INITIAL_MODE for a press-button-to-start rover.', category: 'auto-mission', minimum: -1, maximum: 127, options: enumOptions(ARDUROVER_AUTO_TRIGGER_PIN_LABELS) },
    // sourced from ArduPilot Rover/Parameters.cpp @Param: AUTO_KICKSTART @Range 0 20
    AUTO_KICKSTART: { id: 'AUTO_KICKSTART', label: 'Auto Kickstart', description: 'X acceleration (m/s/s) to trigger the motor start in Auto mode. 0 = start immediately on mode switch.', category: 'auto-mission', unit: 'm/s/s', minimum: 0, maximum: 20, step: 0.1 },
    // sourced from ArduPilot Rover/Parameters.cpp @Param: CH7_OPTION
    CH7_OPTION: { id: 'CH7_OPTION', label: 'Channel 7 Option', description: 'Function assigned to RC channel 7.', category: 'radio', options: enumOptions(ARDUROVER_CH7_OPTION_LABELS) },

    // --- GCS PID tuning ---
    // sourced from ArduPilot Rover/Parameters.cpp @Param: GCS_PID_MASK @Bitmask
    GCS_PID_MASK: { id: 'GCS_PID_MASK', label: 'GCS PID Tuning Mask', description: 'Bitmask of PIDs to send MAVLink PID_TUNING messages for.', category: 'steering', minimum: 0, maximum: 255, bitmask: true, options: enumOptions(ARDUROVER_GCS_PID_MASK_BIT_LABELS) },
    // sourced from ArduPilot Rover/Parameters.cpp @Param: FS_OPTIONS @Bitmask
    FS_OPTIONS: { id: 'FS_OPTIONS', label: 'Failsafe Options', description: 'Bitmask to enable failsafe options.', category: 'failsafe', minimum: 0, maximum: 1, bitmask: true, options: enumOptions(ARDUROVER_FS_OPTIONS_BIT_LABELS) },
    // sourced from ArduPilot Rover/Parameters.cpp @Param: GUID_OPTIONS @Bitmask
    GUID_OPTIONS: { id: 'GUID_OPTIONS', label: 'Guided Mode Options', description: 'Options that change Guided mode behavior.', category: 'auto-mission', bitmask: true, options: enumOptions(ARDUROVER_GUID_OPTIONS_BIT_LABELS) },
    // sourced from ArduPilot Rover/Parameters.cpp @Param: MANUAL_OPTIONS @Bitmask
    MANUAL_OPTIONS: { id: 'MANUAL_OPTIONS', label: 'Manual Mode Options', description: 'Manual mode specific options.', category: 'drive', bitmask: true, options: enumOptions(ARDUROVER_MANUAL_OPTIONS_BIT_LABELS) },

    // --- Follow mode ---
    // sourced from ArduPilot libraries/AP_Follow/AP_Follow.cpp
    FOLL_ENABLE: { id: 'FOLL_ENABLE', label: 'Follow Enable', description: 'Enable or disable following a target.', category: 'follow', rebootRequired: true, notes: followNotes, options: enabledDisabledOptions },
    FOLL_SYSID: { id: 'FOLL_SYSID', label: 'Follow Target SYSID', description: 'MAVLink system ID of the vehicle to follow. 0 = no target selected.', category: 'follow', minimum: 0, maximum: 255, step: 1, notes: followNotes },
    FOLL_DIST_MAX: { id: 'FOLL_DIST_MAX', label: 'Follow Max Distance', description: 'Maximum distance (m) to leader before the follow estimate is considered invalid. 0 = no limit.', category: 'follow', unit: 'm', minimum: 0, maximum: 1000, step: 1, notes: followNotes },
    FOLL_OFS_TYPE: { id: 'FOLL_OFS_TYPE', label: 'Follow Offset Type', description: 'Whether the offset is in NED coordinates or relative to the leader heading.', category: 'follow', notes: followNotes, options: enumOptions(ARDUROVER_FOLL_OFS_TYPE_LABELS) },
    FOLL_OFS_X: { id: 'FOLL_OFS_X', label: 'Follow Offset X (North/Forward)', description: 'Offset from leader in meters north or forward (depends on FOLL_OFS_TYPE). Positive = ahead/north.', category: 'follow', unit: 'm', minimum: -100, maximum: 100, step: 1, notes: followNotes },
    FOLL_OFS_Y: { id: 'FOLL_OFS_Y', label: 'Follow Offset Y (East/Right)', description: 'Offset from leader in meters east or right (depends on FOLL_OFS_TYPE). Positive = right/east.', category: 'follow', unit: 'm', minimum: -100, maximum: 100, step: 1, notes: followNotes },
    FOLL_OFS_Z: { id: 'FOLL_OFS_Z', label: 'Follow Offset Z (Down)', description: 'Offset from leader in meters down. Positive = below.', category: 'follow', unit: 'm', minimum: -100, maximum: 100, step: 1, notes: followNotes },
    FOLL_OPTIONS: { id: 'FOLL_OPTIONS', label: 'Follow Options', description: 'Follow mode options bitmask.', category: 'follow', bitmask: true, notes: followNotes, options: enumOptions(ARDUROVER_FOLL_OPTIONS_BIT_LABELS) },

    // --- Object avoidance ---
    // sourced from ArduPilot libraries/AC_Avoidance/AP_OAPathPlanner.cpp
    OA_TYPE: { id: 'OA_TYPE', label: 'OA Path Planner', description: 'Object-avoidance path-planning algorithm.', category: 'object-avoidance', rebootRequired: true, notes: objectAvoidanceNotes, options: enumOptions(ARDUROVER_OA_TYPE_LABELS) },
    // sourced from ArduPilot libraries/AC_Avoidance/AP_OAPathPlanner.cpp @Param: MARGIN_MAX @Range 0.1 100
    OA_MARGIN_MAX: { id: 'OA_MARGIN_MAX', label: 'OA Margin Max', description: 'Ignore obstacles more than this many meters away.', category: 'object-avoidance', unit: 'm', minimum: 0.1, maximum: 100, step: 1, notes: objectAvoidanceNotes },

    // --- Proximity sensor ---
    // sourced from ArduPilot libraries/AP_Proximity/AP_Proximity_Params.cpp
    PRX1_TYPE: { id: 'PRX1_TYPE', label: 'Proximity 1 Type', description: 'Type of proximity sensor connected.', category: 'object-avoidance', rebootRequired: true, notes: objectAvoidanceNotes, options: enumOptions(ARDUROVER_PRX_TYPE_LABELS) },
    PRX1_ORIENT: { id: 'PRX1_ORIENT', label: 'Proximity 1 Orientation', description: 'Mounting orientation of the proximity sensor.', category: 'object-avoidance', notes: objectAvoidanceNotes, options: enumOptions(ARDUROVER_PRX_ORIENT_LABELS) },

    // --- Circle mode ---
    // sourced from ArduPilot Rover/mode_circle.cpp
    CIRC_RADIUS: { id: 'CIRC_RADIUS', label: 'Circle Radius', description: 'Distance (m) from the center the vehicle drives at.', category: 'circle', unit: 'm', minimum: 0, maximum: 100, step: 1, notes: circleNotes },
    CIRC_SPEED: { id: 'CIRC_SPEED', label: 'Circle Speed', description: 'Speed (m/s) around the circle. 0 = use WP_SPEED.', category: 'circle', unit: 'm/s', minimum: 0, maximum: 10, step: 0.1, notes: circleNotes },
    CIRC_DIR: { id: 'CIRC_DIR', label: 'Circle Direction', description: 'Direction of travel around the circle.', category: 'circle', notes: circleNotes, options: enumOptions(ARDUROVER_CIRCLE_DIR_LABELS) },

    // --- Dock mode ---
    // sourced from ArduPilot Rover/mode_dock.cpp
    DOCK_SPEED: { id: 'DOCK_SPEED', label: 'Dock Speed', description: 'Speed limit (m/s) in dock mode.', category: 'dock', unit: 'm/s', minimum: 0, maximum: 100, step: 0.1, notes: dockNotes },
    DOCK_DIR: { id: 'DOCK_DIR', label: 'Dock Direction', description: 'Compass heading (deg) for the approach direction. -1 = unset.', category: 'dock', unit: 'deg', minimum: -1, maximum: 360, step: 1, notes: dockNotes },
    DOCK_HDG_CORR_EN: { id: 'DOCK_HDG_CORR_EN', label: 'Dock Heading Correction', description: 'When enabled, the autopilot corrects the heading to approach the target along the desired line.', category: 'dock', notes: dockNotes, options: enumOptions(ARDUROVER_DOCK_HDG_CORR_EN_LABELS) },
    DOCK_HDG_CORR_WT: { id: 'DOCK_HDG_CORR_WT', label: 'Dock Heading Correction Weight', description: 'How aggressively the vehicle corrects its heading to stay on the approach line.', category: 'dock', minimum: 0, maximum: 0.9, step: 0.05, notes: dockNotes },
    DOCK_STOP_DIST: { id: 'DOCK_STOP_DIST', label: 'Dock Stop Distance', description: 'Distance (m) from the docking target at which the vehicle starts stopping.', category: 'dock', unit: 'm', minimum: 0, maximum: 2, step: 0.01, notes: dockNotes }
  },
  setupSections: [
    {
      id: 'link',
      title: 'Vehicle Link',
      description: 'Connect and pull the parameters.',
      requiredParameters: [],
      actions: ['request-parameters']
    },
    {
      id: 'ports',
      title: 'Ports',
      description: 'Check the serial port protocols match the connected peripherals.',
      requiredParameters: ['SERIAL1_PROTOCOL', 'SERIAL2_PROTOCOL'],
    },
    {
      id: 'airframe',
      title: 'Airframe',
      description: 'Confirm the frame class matches the vehicle (normal, boat, balancebot).',
      requiredParameters: ['FRAME_CLASS']
    },
    {
      id: 'sensors',
      title: 'Sensors',
      description: 'Check the board orientation and compass.',
      requiredParameters: ['AHRS_ORIENTATION', 'COMPASS_USE'],
      actions: ['calibrate-accelerometer', 'calibrate-level', 'calibrate-compass']
    },
    {
      id: 'radio',
      title: 'Radio',
      description: 'Check the sticks and the mode channel.',
      requiredParameters: ['MODE_CH'],
      requiredLiveSignals: ['rc-input'],
    },
    {
      id: 'modes',
      title: 'Drive Modes',
      description: 'Confirm the mode switch selects the drive modes you expect.',
      requiredParameters: ['MODE_CH', 'MODE1', 'MODE2', 'MODE3', 'MODE4', 'MODE5', 'MODE6'],
      requiredLiveSignals: ['rc-input'],
    },
    {
      // A Rover with every SERVOn_FUNCTION at 0 used to complete the wizard.
      id: 'outputs',
      title: 'Outputs',
      description: 'Check which outputs drive steering and throttle (SERVOn_FUNCTION).',
      requiredParameters: [],
    },
    {
      id: 'drive',
      title: 'Drive',
      description: 'Set cruise speed, cruise throttle and steering.',
      requiredParameters: ['CRUISE_SPEED', 'CRUISE_THROTTLE']
    },
    {
      id: 'power',
      title: 'Battery',
      description: 'Check the battery monitor reads right.',
      requiredParameters: ['BATT_MONITOR', 'BATT_CAPACITY'],
      // BATT_MONITOR=0 disables battery monitoring entirely. Same trap as
      // Copter / Plane — the section reading "complete" with monitoring
      // off is misleading.
      requiredNonZeroParameters: ['BATT_MONITOR'],
      requiredLiveSignals: ['battery-telemetry'],
    },
    {
      id: 'failsafe',
      title: 'Failsafe',
      description: 'Review the throttle, GCS and battery failsafes.',
      requiredParameters: [
        'FS_THR_ENABLE',
        'FS_THR_VALUE',
        'FS_ACTION',
        'BATT_FS_VOLTSRC',
        'BATT_LOW_VOLT',
        'BATT_FS_LOW_ACT',
        'BATT_CRT_VOLT',
        'BATT_FS_CRT_ACT'
      ],
      requiredLiveSignals: ['rc-input', 'battery-telemetry'],
    },
    {
      id: 'readiness',
      title: 'Ready to Drive',
      description: 'Pre-drive checks before the first outing.',
      requiredParameters: ['ARMING_CHECK', 'LOG_BITMASK'],
    },
    {
      id: 'maiden',
      title: 'First Drive',
      description: 'Review the first drive from its log.',
      requiredParameters: [],
    }
  ]
}
