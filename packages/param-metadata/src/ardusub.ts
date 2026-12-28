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
  ARDUCOPTER_MOT_PWM_TYPE_LABELS,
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
  ARDUCOPTER_CAM_AUTO_ONLY_LABELS,
  ARDUCOPTER_GPS_TYPE_LABELS,
  ARDUCOPTER_GPS_AUTO_CONFIG_LABELS,
  ARDUCOPTER_GPS_AUTO_SWITCH_LABELS,
  ARDUCOPTER_GPS_GNSS_MODE_BIT_LABELS,
  ARDUCOPTER_GPS_PRIMARY_LABELS,
  ARDUCOPTER_GPS_RATE_MS_LABELS
} from './arducopter-enums.js'
import {
  ARDUSUB_ACRO_EXPO_LABELS,
  ARDUSUB_ACRO_TRAINER_LABELS,
  ARDUSUB_BATTERY_FAILSAFE_ACTION_LABELS,
  ARDUSUB_BUTTON_FUNCTION_LABELS,
  ARDUSUB_CRASH_CHECK_LABELS,
  ARDUSUB_EKF_FS_ACTION_LABELS,
  ARDUSUB_EKF_FS_THRESH_LABELS,
  ARDUSUB_FLIGHT_MODE_LABELS,
  ARDUSUB_FLTMODE_CH_LABELS,
  ARDUSUB_FRAME_CONFIG_LABELS,
  ARDUSUB_GCS_FS_LABELS,
  ARDUSUB_LEAK_FS_LABELS,
  ARDUSUB_LOG_BITMASK_LABELS,
  ARDUSUB_PILOT_INPUT_FS_LABELS,
  ARDUSUB_PRESS_FS_LABELS,
  ARDUSUB_TEMP_FS_LABELS,
  ARDUSUB_TERRAIN_FS_LABELS,
  ARDUSUB_THR_FS_LABELS,
  ARDUSUB_WP_YAW_BEHAVIOR_LABELS,
  ARDUSUB_LEAK_PIN_LABELS,
  ARDUSUB_LEAK_LOGIC_LABELS,
  ARDUSUB_MOTOR_DIRECTION_LABELS
} from './ardusub-enums.js'

// First cut of the ArduSub catalog. Sub is joystick-driven (no RC mode
// switch / frame-class motor matrix), so the Sub-specific surface is the
// frame configuration, joystick gains, depth/pilot behavior, the Sub
// attitude controller, and the dive-specific failsafes (leak, internal
// pressure/temperature). Firmware-identical families
// (serial/battery/compass/GPS/RC/OSD/RSSI/VTX/logging) are reused from
// arducopter-enums exactly as the Plane/Rover bundles do.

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

// Gripper type for GRIP_TYPE.
// sourced from ArduPilot libraries/AP_Gripper/AP_Gripper.cpp @Param: TYPE @Values
const ARDUSUB_GRIP_TYPE_LABELS: Record<number, string> = {
  0: 'None',
  1: 'Servo',
  2: 'EPM'
}

const serialProtocolNotes = ['Reboot required after changing a serial protocol assignment.']
const serialBaudNotes = ['Baud is a coded value (for example 115 = 115200).']
const serialOptionsNotes = ['Advanced UART option bitmask; leave at 0 unless a peripheral needs inversion/half-duplex.']
const serialFlowControlNotes = ['RTS/CTS hardware flow control; most peripherals use 0 (disabled).']
const frameConfigNotes = [
  'Must match the physical thruster layout. Reboot after changing.'
]
const frameStarterCautions = [
  'Reconfigures thruster mixing after reboot.',
  'Selects the thruster layout only — finish joystick, sensor, and tuning setup afterward.',
  'A pre-apply snapshot is captured automatically.'
]
const joystickGainNotes = [
  'Pilots step between JS_GAIN_MIN and JS_GAIN_MAX in JS_GAIN_STEPS increments.'
]
const depthNotes = [
  'SURFACE_DEPTH is the depth (cm, negative) treated as "at the surface" for arming and surface failsafe.'
]
const buttonNotes = [
  'Modes and actions are bound to joystick buttons via BTNn_FUNCTION.',
  'BTNn_SFUNCTION is the alternate action while the shift button (function 1) is held.'
]
const depthControlNotes = [
  'Vertical position/velocity/acceleration cascade for Depth Hold and Auto. Tune the inner (accel) loop first.'
]
const attitudeNotes = [
  'Rate-controller gains. Tune in Depth Hold after frame config and thruster directions are confirmed.'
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

// ArduSub registers BTN0_ .. BTN31_ (32 JSButton subgroups) in
// ArduSub/Parameters.cpp, each exposing FUNCTION + SFUNCTION. Build all 64
// entries from the shared button-function @Values map so every joystick
// binding a connected Sub reports gets a real label.
const ARDUSUB_BUTTON_COUNT = 32

function buildJoystickButtonParameterDefinitions(): FirmwareMetadataBundle['parameters'] {
  const definitions: FirmwareMetadataBundle['parameters'] = {}
  const options = enumOptions(ARDUSUB_BUTTON_FUNCTION_LABELS)

  for (let buttonNumber = 0; buttonNumber < ARDUSUB_BUTTON_COUNT; buttonNumber += 1) {
    definitions[`BTN${buttonNumber}_FUNCTION`] = {
      id: `BTN${buttonNumber}_FUNCTION`,
      label: `Button ${buttonNumber} Function`,
      description: `Action bound to joystick button ${buttonNumber}.`,
      category: 'joystick',
      notes: buttonNotes,
      options
    }
    definitions[`BTN${buttonNumber}_SFUNCTION`] = {
      id: `BTN${buttonNumber}_SFUNCTION`,
      label: `Button ${buttonNumber} Shifted Function`,
      description: `Action bound to joystick button ${buttonNumber} while the shift button is held.`,
      category: 'joystick',
      notes: buttonNotes,
      options
    }
  }

  return definitions
}

export const ardusubMetadata: FirmwareMetadataBundle = {
  firmware: 'ArduSub',
  appViews: [
    { id: 'setup', label: 'Setup', description: 'Connection, calibration, and guided Sub setup.', order: 1 },
    { id: 'ports', label: 'Ports', description: 'Serial roles, GPS links, and peripheral setup.', order: 2 },
    { id: 'osd', label: 'OSD', description: 'Display backend, screen mode, and overlay switching.', order: 4 },
    { id: 'receiver', label: 'Receiver', description: 'Joystick/RC mapping and ranges.', order: 5 },
    { id: 'motors', label: 'Motors', description: 'Thruster output assignments and frame config.', order: 7 },
    { id: 'servos', label: 'Servos', description: 'Auxiliary servo outputs — gimbal, gripper, manipulator, etc.', order: 7.5 },
    { id: 'failsafe', label: 'Failsafe', description: 'Leak, pressure, temperature, GCS, and battery failsafe overview.', order: 9 },
    { id: 'logs', label: 'Logs', description: 'Onboard log backend, retention, and replay summary.', order: 10 },
    { id: 'snapshots', label: 'Snapshots', description: 'Capture, compare, and restore known-good parameter sets.', order: 11 },
    { id: 'tuning', label: 'Tuning', description: 'Sub attitude, pilot, and waypoint-navigation tuning.', order: 12 },
    { id: 'presets', label: 'Presets', description: 'Future home for Sub tuning presets (not populated in the first cut).', order: 13 },
    { id: 'config', label: 'Setup', description: 'Setup — frame, controls, arming, battery, and system settings.', order: 13.5 },
    { id: 'parameters', label: 'Parameters', description: 'Low-level parameter editing and backup work.', order: 14 }
  ],
  categories: {
    frame: { id: 'frame', label: 'Frame Config', description: 'Thruster frame configuration.', order: 1, viewId: 'motors' },
    gimbal: { id: 'gimbal', label: 'Gimbal / Mount', description: 'Camera gimbal/mount driver, control mode, and per-axis angle limits (MNT1/MNT2).', order: 1.5, viewId: 'motors' },
    rangefinder: { id: 'rangefinder', label: 'Rangefinder / Lidar', description: 'Rangefinder/echosounder driver, orientation, range limits, and mounting offsets (RNGFND1).', order: 1.6, viewId: 'motors' },
    // Paired with Rangefinder above — flow needs a height reference.
    'optical-flow': { id: 'optical-flow', label: 'Optical Flow', description: 'Optical flow sensor driver, yaw alignment, scale correction, and mounting offsets (FLOW_).', order: 1.65, viewId: 'motors' },
    relays: { id: 'relays', label: 'Relays', description: 'GPIO relay function mapping, pin assignment, default state, and signal inversion (RELAY1..RELAY6).', order: 1.7, viewId: 'servos' },
    joystick: { id: 'joystick', label: 'Joystick', description: 'Pilot joystick gain and control behavior.', order: 2, viewId: 'receiver' },
    modes: { id: 'modes', label: 'Modes', description: 'Flight-mode switch assignments.', order: 2.5, viewId: 'receiver' },
    acro: { id: 'acro', label: 'Acro', description: 'Acro mode expo, trainer, and balance settings.', order: 2.7, viewId: 'tuning' },
    gripper: { id: 'gripper', label: 'Gripper', description: 'Gripper/manipulator enable, type, and PWM settings.', order: 2.8, viewId: 'servos' },
    pilot: { id: 'pilot', label: 'Pilot & Depth', description: 'Vertical speed, acceleration, and surface depth.', order: 3, viewId: 'tuning' },
    sensors: { id: 'sensors', label: 'Sensors', description: 'Board orientation and sensor-related setup.', order: 4, viewId: 'setup' },
    ports: { id: 'ports', label: 'Ports', description: 'Serial roles, baud rates, and peripheral transport settings.', order: 5, viewId: 'ports' },
    vtx: { id: 'vtx', label: 'VTX', description: 'Video transmitter control settings.', order: 6, viewId: 'osd' },
    osd: { id: 'osd', label: 'OSD', description: 'On-screen display backend and switching.', order: 7, viewId: 'osd' },
    radio: { id: 'radio', label: 'Receiver', description: 'RC input mapping and ranges.', order: 8, viewId: 'receiver' },
    attitude: { id: 'attitude', label: 'Attitude Tuning', description: 'Sub attitude rate and angle controller gains.', order: 9, viewId: 'tuning' },
    navigation: { id: 'navigation', label: 'Navigation', description: 'Waypoint speed/acceleration behavior.', order: 10, viewId: 'tuning' },
    depth: { id: 'depth', label: 'Depth & Position Control', description: 'Vertical (depth) position/velocity/acceleration controller used by Depth Hold and Auto.', order: 11, viewId: 'tuning' },
    power: { id: 'power', label: 'Power', description: 'Battery monitoring and arming voltage.', order: 12, viewId: 'config' },
    failsafe: { id: 'failsafe', label: 'Failsafe', description: 'Leak, pressure, temperature, GCS, and battery failsafe behavior.', order: 13, viewId: 'failsafe' },
    logging: { id: 'logging', label: 'Logging', description: 'Dataflash backend and retention.', order: 14, viewId: 'parameters' }
  },
  presetGroups: {
    'starter-config': {
      id: 'starter-config',
      label: 'Starter Config',
      description: 'One-tap thruster-layout selection to bootstrap a fresh board — sets the frame configuration only.',
      order: 0
    }
  },
  presets: {
    'starter-vectored': {
      id: 'starter-vectored',
      label: 'Vectored',
      description: 'Standard vectored frame — full horizontal control (e.g. BlueROV2 layout).',
      groupId: 'starter-config',
      order: 0,
      values: [{ paramId: 'FRAME_CONFIG', value: 1 }],
      tags: ['frame', 'vectored', 'starter'],
      cautions: frameStarterCautions
    },
    'starter-vectored-6dof': {
      id: 'starter-vectored-6dof',
      label: 'Vectored 6DOF',
      description: 'Vectored frame with independent vertical/lateral control (8-thruster 6DOF).',
      groupId: 'starter-config',
      order: 1,
      values: [{ paramId: 'FRAME_CONFIG', value: 2 }],
      tags: ['frame', 'vectored', '6dof', 'starter'],
      cautions: frameStarterCautions
    },
    'starter-bluerov1': {
      id: 'starter-bluerov1',
      label: 'BlueROV1',
      description: 'Original BlueROV1 thruster layout.',
      groupId: 'starter-config',
      order: 2,
      values: [{ paramId: 'FRAME_CONFIG', value: 0 }],
      tags: ['frame', 'bluerov', 'starter'],
      cautions: frameStarterCautions
    },
    'starter-simplerov-4': {
      id: 'starter-simplerov-4',
      label: 'SimpleROV-4',
      description: 'Four-thruster SimpleROV layout.',
      groupId: 'starter-config',
      order: 3,
      values: [{ paramId: 'FRAME_CONFIG', value: 5 }],
      tags: ['frame', 'simplerov', 'starter'],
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
    ...buildServoChannelParameterDefinitions(16),
    ...buildSerialPortParameterDefinitions(8),
    ...buildJoystickButtonParameterDefinitions(),
    ...buildRcOptionParameterDefinitions(5, 16),
    ...buildMountParameterDefinitions(1),
    ...buildMountParameterDefinitions(2),
    ...buildRangefinderParameterDefinitions(1),
    ...buildOpticalFlowParameterDefinitions(),
    ...buildExternalVisionParameterDefinitions(),
    ...Array.from({ length: RELAY_INSTANCE_COUNT }, (_, index) =>
      buildRelayParameterDefinitions(index + 1)
    ).reduce((merged, family) => ({ ...merged, ...family }), {}),

    FRAME_CONFIG: { id: 'FRAME_CONFIG', label: 'Frame Configuration', description: 'Thruster layout of the Sub. Set this according to your vehicle/motor configuration.', category: 'frame', rebootRequired: true, notes: frameConfigNotes, options: enumOptions(ARDUSUB_FRAME_CONFIG_LABELS) },

    JS_GAIN_DEFAULT: { id: 'JS_GAIN_DEFAULT', label: 'Joystick Default Gain', description: 'Default gain at boot; must be within [JS_GAIN_MIN, JS_GAIN_MAX].', category: 'joystick', minimum: 0.1, maximum: 1, step: 0.01, notes: joystickGainNotes },
    JS_GAIN_MAX: { id: 'JS_GAIN_MAX', label: 'Joystick Max Gain', description: 'Highest selectable gain step.', category: 'joystick', minimum: 0.2, maximum: 1, step: 0.01, notes: joystickGainNotes },
    JS_GAIN_MIN: { id: 'JS_GAIN_MIN', label: 'Joystick Min Gain', description: 'Lowest selectable gain step.', category: 'joystick', minimum: 0.1, maximum: 0.8, step: 0.01, notes: joystickGainNotes },
    JS_GAIN_STEPS: { id: 'JS_GAIN_STEPS', label: 'Joystick Gain Steps', description: 'Number of gain increments between min and max (1 = always use JS_GAIN_DEFAULT).', category: 'joystick', minimum: 1, maximum: 10, step: 1 },
    JS_THR_GAIN: { id: 'JS_THR_GAIN', label: 'Joystick Throttle Gain', description: 'Scalar applied to the throttle channel; scaled with the current joystick gain.', category: 'joystick', minimum: 0.5, maximum: 4, step: 0.1 },
    JS_LIGHTS_STEPS: { id: 'JS_LIGHTS_STEPS', label: 'Lights Brightness Steps', description: 'Number of brightness steps between minimum and maximum light output.', category: 'joystick', unit: 'PWM', minimum: 1, maximum: 10, step: 1 },

    // --- Mode switch ---
    // sourced from ArduPilot ArduSub/Parameters.cpp @Param: FLTMODE_CH
    FLTMODE_CH: { id: 'FLTMODE_CH', label: 'Mode Channel', description: 'RC channel used to select the active flight mode via FLTMODE1–FLTMODE6.', category: 'modes', options: enumOptions(ARDUSUB_FLTMODE_CH_LABELS) },
    FLTMODE1: { id: 'FLTMODE1', label: 'Flight Mode 1', description: 'Flight mode when PWM of mode channel is ≤ 1230.', category: 'modes', options: enumOptions(ARDUSUB_FLIGHT_MODE_LABELS) },
    FLTMODE2: { id: 'FLTMODE2', label: 'Flight Mode 2', description: 'Flight mode when PWM of mode channel is 1231–1360.', category: 'modes', options: enumOptions(ARDUSUB_FLIGHT_MODE_LABELS) },
    FLTMODE3: { id: 'FLTMODE3', label: 'Flight Mode 3', description: 'Flight mode when PWM of mode channel is 1361–1490.', category: 'modes', options: enumOptions(ARDUSUB_FLIGHT_MODE_LABELS) },
    FLTMODE4: { id: 'FLTMODE4', label: 'Flight Mode 4', description: 'Flight mode when PWM of mode channel is 1491–1620.', category: 'modes', options: enumOptions(ARDUSUB_FLIGHT_MODE_LABELS) },
    FLTMODE5: { id: 'FLTMODE5', label: 'Flight Mode 5', description: 'Flight mode when PWM of mode channel is 1621–1749.', category: 'modes', options: enumOptions(ARDUSUB_FLIGHT_MODE_LABELS) },
    FLTMODE6: { id: 'FLTMODE6', label: 'Flight Mode 6', description: 'Flight mode when PWM of mode channel is ≥ 1750.', category: 'modes', options: enumOptions(ARDUSUB_FLIGHT_MODE_LABELS) },

    // --- Acro ---
    // sourced from ArduPilot ArduSub/Parameters.cpp
    ACRO_TRAINER: { id: 'ACRO_TRAINER', label: 'Acro Trainer', description: 'Type of trainer used in Acro mode.', category: 'acro', options: enumOptions(ARDUSUB_ACRO_TRAINER_LABELS) },
    ACRO_EXPO: { id: 'ACRO_EXPO', label: 'Acro Expo', description: 'Acro roll/pitch expo to allow faster rotation when stick at edges.', category: 'acro', minimum: -0.5, maximum: 0.95, step: 0.01, options: enumOptions(ARDUSUB_ACRO_EXPO_LABELS) },
    ACRO_BAL_ROLL: { id: 'ACRO_BAL_ROLL', label: 'Acro Balance Roll', description: 'Rate at which roll angle returns to level in Acro mode. A higher value returns to level faster.', category: 'acro', minimum: 0, maximum: 3, step: 0.1 },
    ACRO_BAL_PITCH: { id: 'ACRO_BAL_PITCH', label: 'Acro Balance Pitch', description: 'Rate at which pitch angle returns to level in Acro mode. A higher value returns to level faster.', category: 'acro', minimum: 0, maximum: 3, step: 0.1 },
    ACRO_RP_P: { id: 'ACRO_RP_P', label: 'Acro Roll/Pitch P', description: 'Converts pilot roll/pitch input into a rotation rate in Acro mode.', category: 'acro', minimum: 1, maximum: 10, step: 0.1 },
    ACRO_YAW_P: { id: 'ACRO_YAW_P', label: 'Acro Yaw P', description: 'Converts pilot yaw input into a rotation rate in Acro mode.', category: 'acro', minimum: 1, maximum: 10, step: 0.1 },

    // --- Gripper ---
    // sourced from ArduPilot libraries/AP_Gripper/AP_Gripper.cpp
    GRIP_ENABLE: { id: 'GRIP_ENABLE', label: 'Gripper Enable', description: 'Enable or disable the gripper/manipulator.', category: 'gripper', rebootRequired: true, options: enabledDisabledOptions },
    GRIP_TYPE: { id: 'GRIP_TYPE', label: 'Gripper Type', description: 'Type of gripper mechanism.', category: 'gripper', options: enumOptions(ARDUSUB_GRIP_TYPE_LABELS) },
    GRIP_GRAB: { id: 'GRIP_GRAB', label: 'Gripper Grab PWM', description: 'PWM value sent to the gripper servo to initiate grabbing.', category: 'gripper', unit: 'µs', minimum: 1000, maximum: 2000, step: 1 },
    GRIP_RELEASE: { id: 'GRIP_RELEASE', label: 'Gripper Release PWM', description: 'PWM value sent to the gripper servo to release.', category: 'gripper', unit: 'µs', minimum: 1000, maximum: 2000, step: 1 },

    PILOT_SPEED_UP: { id: 'PILOT_SPEED_UP', label: 'Ascend Speed', description: 'Maximum vertical ascending speed the pilot may request.', category: 'pilot', unit: 'cm/s', minimum: 20, maximum: 500, step: 10 },
    PILOT_SPEED_DN: { id: 'PILOT_SPEED_DN', label: 'Descend Speed', description: 'Maximum vertical descending speed the pilot may request; 0 = use PILOT_SPEED_UP.', category: 'pilot', unit: 'cm/s', minimum: 20, maximum: 500, step: 10 },
    PILOT_SPEED: { id: 'PILOT_SPEED', label: 'Horizontal Speed', description: 'Maximum horizontal speed the pilot may request.', category: 'pilot', unit: 'cm/s', minimum: 10, maximum: 500, step: 10 },
    PILOT_ACCEL_Z: { id: 'PILOT_ACCEL_Z', label: 'Vertical Acceleration', description: 'Vertical acceleration used when the pilot is controlling altitude.', category: 'pilot', unit: 'cm/s/s', minimum: 50, maximum: 500, step: 10 },
    PILOT_THR_FILT: { id: 'PILOT_THR_FILT', label: 'Throttle Filter Cutoff', description: 'Throttle filter cutoff frequency, active whenever altitude control is inactive; 0 = disable.', category: 'pilot', unit: 'Hz', minimum: 0, maximum: 10, step: 0.5 },
    SURFACE_DEPTH: { id: 'SURFACE_DEPTH', label: 'Surface Depth', description: 'Depth the external pressure sensor reads when the vehicle is considered at the surface.', category: 'pilot', unit: 'cm', minimum: -100, maximum: 0, step: 1, notes: depthNotes },
    SURFACE_MAX_THR: { id: 'SURFACE_MAX_THR', label: 'Surface Maximum Throttle', description: 'Maximum upward throttle near the surface; throttle scales linearly from full to this value as the vehicle approaches the surface (attenuation starts 1 m from surface).', category: 'pilot', minimum: 0, maximum: 1, step: 0.01 },
    THR_DZ: { id: 'THR_DZ', label: 'Throttle Deadzone', description: 'PWM deadzone above and below mid throttle. Used in AltHold, Loiter, PosHold.', category: 'pilot', unit: 'PWM', minimum: 0, maximum: 300, step: 1 },
    RC_SPEED: { id: 'RC_SPEED', label: 'ESC Update Rate', description: 'Update rate sent to ESCs (Hz).', category: 'outputs', unit: 'Hz', minimum: 50, maximum: 490, step: 1 },
    SURFTRAK_DEPTH: { id: 'SURFTRAK_DEPTH', label: 'Surface Track Min Depth', description: 'Minimum depth (cm) to engage surface tracking mode.', category: 'pilot', unit: 'cm', minimum: -500, maximum: 0, step: 1, notes: depthNotes },

    // --- Leak detectors ---
    // sourced from ArduPilot libraries/AP_LeakDetector/AP_LeakDetector.cpp
    LEAK1_PIN: { id: 'LEAK1_PIN', label: 'Leak Detector 1 Pin', description: 'Pin that leak detector 1 is connected to. -1 to disable.', category: 'peripherals', minimum: -1, maximum: 127, step: 1, rebootRequired: true, options: enumOptions(ARDUSUB_LEAK_PIN_LABELS) },
    LEAK1_LOGIC: { id: 'LEAK1_LOGIC', label: 'Leak Detector 1 Logic', description: 'Default reading of leak detector 1 when dry.', category: 'peripherals', options: enumOptions(ARDUSUB_LEAK_LOGIC_LABELS) },
    LEAK2_PIN: { id: 'LEAK2_PIN', label: 'Leak Detector 2 Pin', description: 'Pin that leak detector 2 is connected to. -1 to disable.', category: 'peripherals', minimum: -1, maximum: 127, step: 1, rebootRequired: true, options: enumOptions(ARDUSUB_LEAK_PIN_LABELS) },
    LEAK2_LOGIC: { id: 'LEAK2_LOGIC', label: 'Leak Detector 2 Logic', description: 'Default reading of leak detector 2 when dry.', category: 'peripherals', options: enumOptions(ARDUSUB_LEAK_LOGIC_LABELS) },
    LEAK3_PIN: { id: 'LEAK3_PIN', label: 'Leak Detector 3 Pin', description: 'Pin that leak detector 3 is connected to. -1 to disable.', category: 'peripherals', minimum: -1, maximum: 127, step: 1, rebootRequired: true, options: enumOptions(ARDUSUB_LEAK_PIN_LABELS) },
    LEAK3_LOGIC: { id: 'LEAK3_LOGIC', label: 'Leak Detector 3 Logic', description: 'Default reading of leak detector 3 when dry.', category: 'peripherals', options: enumOptions(ARDUSUB_LEAK_LOGIC_LABELS) },

    ATC_RAT_RLL_P: { id: 'ATC_RAT_RLL_P', label: 'Roll Rate P', description: 'Roll rate-controller proportional gain.', category: 'attitude', minimum: 0, maximum: 0.5, step: 0.005, notes: attitudeNotes },
    ATC_RAT_RLL_I: { id: 'ATC_RAT_RLL_I', label: 'Roll Rate I', description: 'Roll rate-controller integral gain.', category: 'attitude', minimum: 0, maximum: 0.5, step: 0.005, notes: attitudeNotes },
    ATC_RAT_RLL_D: { id: 'ATC_RAT_RLL_D', label: 'Roll Rate D', description: 'Roll rate-controller derivative gain.', category: 'attitude', minimum: 0, maximum: 0.05, step: 0.001, notes: attitudeNotes },
    ATC_RAT_PIT_P: { id: 'ATC_RAT_PIT_P', label: 'Pitch Rate P', description: 'Pitch rate-controller proportional gain.', category: 'attitude', minimum: 0, maximum: 0.5, step: 0.005, notes: attitudeNotes },
    ATC_RAT_PIT_I: { id: 'ATC_RAT_PIT_I', label: 'Pitch Rate I', description: 'Pitch rate-controller integral gain.', category: 'attitude', minimum: 0, maximum: 0.5, step: 0.005, notes: attitudeNotes },
    ATC_RAT_PIT_D: { id: 'ATC_RAT_PIT_D', label: 'Pitch Rate D', description: 'Pitch rate-controller derivative gain.', category: 'attitude', minimum: 0, maximum: 0.05, step: 0.001, notes: attitudeNotes },
    ATC_RAT_YAW_P: { id: 'ATC_RAT_YAW_P', label: 'Yaw Rate P', description: 'Yaw rate-controller proportional gain.', category: 'attitude', minimum: 0, maximum: 1, step: 0.005, notes: attitudeNotes },
    ATC_RAT_YAW_I: { id: 'ATC_RAT_YAW_I', label: 'Yaw Rate I', description: 'Yaw rate-controller integral gain.', category: 'attitude', minimum: 0, maximum: 1, step: 0.005, notes: attitudeNotes },
    ATC_ANG_RLL_P: { id: 'ATC_ANG_RLL_P', label: 'Roll Angle P', description: 'Roll angle-to-rate proportional gain.', category: 'attitude', minimum: 0, maximum: 12, step: 0.1 },
    ATC_ANG_PIT_P: { id: 'ATC_ANG_PIT_P', label: 'Pitch Angle P', description: 'Pitch angle-to-rate proportional gain.', category: 'attitude', minimum: 0, maximum: 12, step: 0.1 },
    ATC_ANG_YAW_P: { id: 'ATC_ANG_YAW_P', label: 'Yaw Angle P', description: 'Yaw angle-to-rate proportional gain.', category: 'attitude', minimum: 0, maximum: 12, step: 0.1 },
    ATC_RAT_RLL_FF: { id: 'ATC_RAT_RLL_FF', label: 'Roll Rate FF', description: 'Roll rate-controller feed-forward gain.', category: 'attitude', minimum: 0, maximum: 1, step: 0.001, notes: attitudeNotes },
    ATC_RAT_RLL_IMAX: { id: 'ATC_RAT_RLL_IMAX', label: 'Roll Rate IMAX', description: 'Maximum integrator authority for the roll rate loop.', category: 'attitude', minimum: 0, maximum: 1, step: 0.01, notes: attitudeNotes },
    ATC_RAT_RLL_FLTT: { id: 'ATC_RAT_RLL_FLTT', label: 'Roll Rate Target Filter', description: 'Roll rate-controller target low-pass filter frequency (Hz).', category: 'attitude', minimum: 0, maximum: 200, step: 1, notes: attitudeNotes },
    ATC_RAT_RLL_FLTE: { id: 'ATC_RAT_RLL_FLTE', label: 'Roll Rate Error Filter', description: 'Roll rate-controller error low-pass filter frequency (Hz).', category: 'attitude', minimum: 0, maximum: 200, step: 1, notes: attitudeNotes },
    ATC_RAT_RLL_FLTD: { id: 'ATC_RAT_RLL_FLTD', label: 'Roll Rate D Filter', description: 'Roll rate-controller derivative-term low-pass filter frequency (Hz).', category: 'attitude', minimum: 0, maximum: 200, step: 1, notes: attitudeNotes },
    ATC_RAT_RLL_SMAX: { id: 'ATC_RAT_RLL_SMAX', label: 'Roll Rate Slew Limit', description: 'Upper limit on the slew rate from the combined roll P and D terms (0 = disabled).', category: 'attitude', minimum: 0, maximum: 200, step: 1, notes: attitudeNotes },
    ATC_RAT_PIT_FF: { id: 'ATC_RAT_PIT_FF', label: 'Pitch Rate FF', description: 'Pitch rate-controller feed-forward gain.', category: 'attitude', minimum: 0, maximum: 1, step: 0.001, notes: attitudeNotes },
    ATC_RAT_PIT_IMAX: { id: 'ATC_RAT_PIT_IMAX', label: 'Pitch Rate IMAX', description: 'Maximum integrator authority for the pitch rate loop.', category: 'attitude', minimum: 0, maximum: 1, step: 0.01, notes: attitudeNotes },
    ATC_RAT_PIT_FLTT: { id: 'ATC_RAT_PIT_FLTT', label: 'Pitch Rate Target Filter', description: 'Pitch rate-controller target low-pass filter frequency (Hz).', category: 'attitude', minimum: 0, maximum: 200, step: 1, notes: attitudeNotes },
    ATC_RAT_PIT_FLTE: { id: 'ATC_RAT_PIT_FLTE', label: 'Pitch Rate Error Filter', description: 'Pitch rate-controller error low-pass filter frequency (Hz).', category: 'attitude', minimum: 0, maximum: 200, step: 1, notes: attitudeNotes },
    ATC_RAT_PIT_FLTD: { id: 'ATC_RAT_PIT_FLTD', label: 'Pitch Rate D Filter', description: 'Pitch rate-controller derivative-term low-pass filter frequency (Hz).', category: 'attitude', minimum: 0, maximum: 200, step: 1, notes: attitudeNotes },
    ATC_RAT_PIT_SMAX: { id: 'ATC_RAT_PIT_SMAX', label: 'Pitch Rate Slew Limit', description: 'Upper limit on the slew rate from the combined pitch P and D terms (0 = disabled).', category: 'attitude', minimum: 0, maximum: 200, step: 1, notes: attitudeNotes },
    ATC_RAT_YAW_FF: { id: 'ATC_RAT_YAW_FF', label: 'Yaw Rate FF', description: 'Yaw rate-controller feed-forward gain.', category: 'attitude', minimum: 0, maximum: 1, step: 0.001, notes: attitudeNotes },
    ATC_RAT_YAW_IMAX: { id: 'ATC_RAT_YAW_IMAX', label: 'Yaw Rate IMAX', description: 'Maximum integrator authority for the yaw rate loop.', category: 'attitude', minimum: 0, maximum: 1, step: 0.01, notes: attitudeNotes },
    ATC_RAT_YAW_FLTT: { id: 'ATC_RAT_YAW_FLTT', label: 'Yaw Rate Target Filter', description: 'Yaw rate-controller target low-pass filter frequency (Hz).', category: 'attitude', minimum: 0, maximum: 200, step: 1, notes: attitudeNotes },
    ATC_RAT_YAW_FLTE: { id: 'ATC_RAT_YAW_FLTE', label: 'Yaw Rate Error Filter', description: 'Yaw rate-controller error low-pass filter frequency (Hz).', category: 'attitude', minimum: 0, maximum: 200, step: 1, notes: attitudeNotes },
    ATC_RAT_YAW_FLTD: { id: 'ATC_RAT_YAW_FLTD', label: 'Yaw Rate D Filter', description: 'Yaw rate-controller derivative-term low-pass filter frequency (Hz).', category: 'attitude', minimum: 0, maximum: 200, step: 1, notes: attitudeNotes },
    ATC_RAT_YAW_SMAX: { id: 'ATC_RAT_YAW_SMAX', label: 'Yaw Rate Slew Limit', description: 'Upper limit on the slew rate from the combined yaw P and D terms (0 = disabled).', category: 'attitude', minimum: 0, maximum: 200, step: 1, notes: attitudeNotes },

    PSC_D_POS_P: { id: 'PSC_D_POS_P', label: 'Depth Position P', description: 'Vertical position controller P gain (modern name; older firmware: PSC_POSZ_P).', category: 'depth', minimum: 0.5, maximum: 4, step: 0.01, notes: depthControlNotes },
    PSC_POSZ_P: { id: 'PSC_POSZ_P', label: 'Depth Position P (legacy)', description: 'Legacy name for the vertical position P gain; modern firmware reports PSC_D_POS_P.', category: 'depth', minimum: 0.5, maximum: 4, step: 0.01, notes: depthControlNotes },
    PSC_D_VEL_P: { id: 'PSC_D_VEL_P', label: 'Depth Velocity P', description: 'Vertical velocity controller P gain (modern name; older firmware: PSC_VELZ_P).', category: 'depth', minimum: 1, maximum: 10, step: 0.1, notes: depthControlNotes },
    PSC_D_VEL_I: { id: 'PSC_D_VEL_I', label: 'Depth Velocity I', description: 'Vertical velocity controller I gain (modern name; older firmware: PSC_VELZ_I).', category: 'depth', minimum: 0, maximum: 10, step: 0.1, notes: depthControlNotes },
    PSC_D_VEL_D: { id: 'PSC_D_VEL_D', label: 'Depth Velocity D', description: 'Vertical velocity controller D gain (modern name; older firmware: PSC_VELZ_D).', category: 'depth', minimum: 0, maximum: 2, step: 0.01, notes: depthControlNotes },
    PSC_D_VEL_IMAX: { id: 'PSC_D_VEL_IMAX', label: 'Depth Velocity IMAX', description: 'Vertical velocity controller integrator maximum.', category: 'depth', minimum: 1, maximum: 10, step: 0.1, notes: depthControlNotes },
    PSC_D_VEL_FLTE: { id: 'PSC_D_VEL_FLTE', label: 'Depth Velocity Error Filter', description: 'Vertical velocity controller error filter frequency (Hz).', category: 'depth', minimum: 0, maximum: 100, step: 1, notes: depthControlNotes },
    PSC_D_VEL_FLTD: { id: 'PSC_D_VEL_FLTD', label: 'Depth Velocity D Filter', description: 'Vertical velocity controller derivative-input filter frequency (Hz).', category: 'depth', minimum: 0, maximum: 100, step: 1, notes: depthControlNotes },
    PSC_VELZ_P: { id: 'PSC_VELZ_P', label: 'Depth Velocity P (legacy)', description: 'Legacy name for the vertical velocity P gain; modern firmware reports PSC_D_VEL_P.', category: 'depth', minimum: 1, maximum: 10, step: 0.1, notes: depthControlNotes },
    PSC_VELZ_I: { id: 'PSC_VELZ_I', label: 'Depth Velocity I (legacy)', description: 'Legacy name for the vertical velocity I gain; modern firmware reports PSC_D_VEL_I.', category: 'depth', minimum: 0, maximum: 10, step: 0.1, notes: depthControlNotes },
    PSC_VELZ_D: { id: 'PSC_VELZ_D', label: 'Depth Velocity D (legacy)', description: 'Legacy name for the vertical velocity D gain; modern firmware reports PSC_D_VEL_D.', category: 'depth', minimum: 0, maximum: 2, step: 0.01, notes: depthControlNotes },
    PSC_D_ACC_P: { id: 'PSC_D_ACC_P', label: 'Depth Accel P', description: 'Vertical acceleration controller P gain (modern name; older firmware: PSC_ACCZ_P).', category: 'depth', minimum: 0.01, maximum: 0.25, step: 0.001, notes: depthControlNotes },
    PSC_D_ACC_I: { id: 'PSC_D_ACC_I', label: 'Depth Accel I', description: 'Vertical acceleration controller I gain (modern name; older firmware: PSC_ACCZ_I).', category: 'depth', minimum: 0, maximum: 0.5, step: 0.001, notes: depthControlNotes },
    PSC_D_ACC_D: { id: 'PSC_D_ACC_D', label: 'Depth Accel D', description: 'Vertical acceleration controller D gain (modern name; older firmware: PSC_ACCZ_D).', category: 'depth', minimum: 0, maximum: 0.1, step: 0.001, notes: depthControlNotes },
    PSC_D_ACC_IMAX: { id: 'PSC_D_ACC_IMAX', label: 'Depth Accel IMAX', description: 'Vertical acceleration controller integrator maximum.', category: 'depth', minimum: 0, maximum: 1, step: 0.01, notes: depthControlNotes },
    PSC_D_ACC_FLTT: { id: 'PSC_D_ACC_FLTT', label: 'Depth Accel Target Filter', description: 'Vertical acceleration controller target filter frequency (Hz).', category: 'depth', minimum: 1, maximum: 50, step: 1, notes: depthControlNotes },
    PSC_D_ACC_FLTE: { id: 'PSC_D_ACC_FLTE', label: 'Depth Accel Error Filter', description: 'Vertical acceleration controller error filter frequency (Hz).', category: 'depth', minimum: 1, maximum: 100, step: 1, notes: depthControlNotes },
    PSC_D_ACC_FLTD: { id: 'PSC_D_ACC_FLTD', label: 'Depth Accel D Filter', description: 'Vertical acceleration controller derivative filter frequency (Hz).', category: 'depth', minimum: 1, maximum: 100, step: 1, notes: depthControlNotes },
    PSC_D_ACC_SMAX: { id: 'PSC_D_ACC_SMAX', label: 'Depth Accel Slew Limit', description: 'Vertical acceleration controller slew-rate limit (0 = disabled).', category: 'depth', minimum: 0, maximum: 100, step: 0.1, notes: depthControlNotes },
    PSC_ACCZ_P: { id: 'PSC_ACCZ_P', label: 'Depth Accel P (legacy)', description: 'Legacy name for the vertical acceleration P gain; modern firmware reports PSC_D_ACC_P.', category: 'depth', minimum: 0.01, maximum: 0.25, step: 0.001, notes: depthControlNotes },
    PSC_ACCZ_I: { id: 'PSC_ACCZ_I', label: 'Depth Accel I (legacy)', description: 'Legacy name for the vertical acceleration I gain; modern firmware reports PSC_D_ACC_I.', category: 'depth', minimum: 0, maximum: 0.5, step: 0.001, notes: depthControlNotes },
    PSC_ACCZ_D: { id: 'PSC_ACCZ_D', label: 'Depth Accel D (legacy)', description: 'Legacy name for the vertical acceleration D gain; modern firmware reports PSC_D_ACC_D.', category: 'depth', minimum: 0, maximum: 0.1, step: 0.001, notes: depthControlNotes },
    PSC_JERK_D: { id: 'PSC_JERK_D', label: 'Depth Jerk Limit', description: 'Jerk limit for the vertical kinematic input shaping (m/s/s/s). Modern name; older firmware: PSC_JERK_Z.', category: 'depth', minimum: 1, maximum: 50, step: 1, notes: depthControlNotes },
    PSC_JERK_Z: { id: 'PSC_JERK_Z', label: 'Depth Jerk Limit (legacy)', description: 'Legacy name for the vertical jerk limit; modern firmware reports PSC_JERK_D.', category: 'depth', minimum: 1, maximum: 50, step: 1, notes: depthControlNotes },
    // Sub waypoint nav family renamed in lock-step with the Plane Q_WP_*
    // refactor (4.5+): WPNAV_* -> WP_*, AND unit changed cm-based -> m-based
    // (100x value shift). Catalog both forms with their own units. Alias
    // shim deliberately omitted across this whole family — a raw value
    // mirror would be 100x off.
    WPNAV_SPEED: { id: 'WPNAV_SPEED', label: 'Waypoint Speed (legacy, cm/s)', description: 'Legacy ArduSub <4.5 name in cm/s. Modern firmware reports WP_SPD in m/s.', category: 'navigation', unit: 'cm/s', minimum: 20, maximum: 1000, step: 10 },
    WP_SPD: { id: 'WP_SPD', label: 'Waypoint Speed', description: 'Horizontal target speed between waypoints.', category: 'navigation', unit: 'm/s', minimum: 0.1, maximum: 20, step: 0.1 },
    WPNAV_SPEED_UP: { id: 'WPNAV_SPEED_UP', label: 'Waypoint Ascend Speed (legacy, cm/s)', description: 'Legacy ArduSub <4.5 name in cm/s. Modern firmware reports WP_SPD_UP in m/s.', category: 'navigation', unit: 'cm/s', minimum: 10, maximum: 1000, step: 10 },
    WP_SPD_UP: { id: 'WP_SPD_UP', label: 'Waypoint Ascend Speed', description: 'Vertical ascent speed target in Auto.', category: 'navigation', unit: 'm/s', minimum: 0.1, maximum: 10, step: 0.1 },
    WPNAV_SPEED_DN: { id: 'WPNAV_SPEED_DN', label: 'Waypoint Descend Speed (legacy, cm/s)', description: 'Legacy ArduSub <4.5 name in cm/s. Modern firmware reports WP_SPD_DN in m/s.', category: 'navigation', unit: 'cm/s', minimum: 10, maximum: 500, step: 10 },
    WP_SPD_DN: { id: 'WP_SPD_DN', label: 'Waypoint Descend Speed', description: 'Vertical descent speed target in Auto.', category: 'navigation', unit: 'm/s', minimum: 0.1, maximum: 10, step: 0.1 },
    WPNAV_ACCEL: { id: 'WPNAV_ACCEL', label: 'Waypoint Acceleration (legacy, cm/s²)', description: 'Legacy ArduSub <4.5 name in cm/s². Modern firmware reports WP_ACC in m/s².', category: 'navigation', unit: 'cm/s²', minimum: 50, maximum: 500, step: 10 },
    WP_ACC: { id: 'WP_ACC', label: 'Waypoint Acceleration', description: 'Horizontal acceleration between waypoints.', category: 'navigation', unit: 'm/s²', minimum: 0.5, maximum: 5, step: 0.1 },
    WPNAV_RADIUS: { id: 'WPNAV_RADIUS', label: 'Waypoint Radius (legacy, cm)', description: 'Legacy ArduSub <4.5 name in cm. Modern firmware reports WP_RADIUS_M in m.', category: 'navigation', unit: 'cm', minimum: 10, maximum: 1000, step: 10 },
    WP_RADIUS_M: { id: 'WP_RADIUS_M', label: 'Waypoint Radius', description: 'Acceptance radius for completing a waypoint.', category: 'navigation', unit: 'm', minimum: 0.05, maximum: 10, step: 0.05 },
    WP_YAW_BEHAVIOR: { id: 'WP_YAW_BEHAVIOR', label: 'Mission Yaw Behavior', description: 'How the autopilot controls yaw during missions and RTL.', category: 'navigation', options: enumOptions(ARDUSUB_WP_YAW_BEHAVIOR_LABELS) },
    XTRACK_ANG_LIM: { id: 'XTRACK_ANG_LIM', label: 'Crosstrack Angle Limit', description: 'Maximum angle between the current track and desired heading during waypoint navigation.', category: 'navigation', unit: 'deg', minimum: 10, maximum: 90, step: 1 },

    MOT_PWM_TYPE: { id: 'MOT_PWM_TYPE', label: 'ESC protocol', description: 'Output signal type for the motors.', category: 'outputs', options: enumOptions(ARDUCOPTER_MOT_PWM_TYPE_LABELS) },

    // --- Per-thruster direction ---
    // sourced from ArduPilot libraries/AP_Motors/AP_Motors6DOF.cpp
    MOT_1_DIRECTION: { id: 'MOT_1_DIRECTION', label: 'Motor 1 Direction', description: 'Reverse motor 1 rotation without swapping wires.', category: 'motors', options: enumOptions(ARDUSUB_MOTOR_DIRECTION_LABELS) },
    MOT_2_DIRECTION: { id: 'MOT_2_DIRECTION', label: 'Motor 2 Direction', description: 'Reverse motor 2 rotation without swapping wires.', category: 'motors', options: enumOptions(ARDUSUB_MOTOR_DIRECTION_LABELS) },
    MOT_3_DIRECTION: { id: 'MOT_3_DIRECTION', label: 'Motor 3 Direction', description: 'Reverse motor 3 rotation without swapping wires.', category: 'motors', options: enumOptions(ARDUSUB_MOTOR_DIRECTION_LABELS) },
    MOT_4_DIRECTION: { id: 'MOT_4_DIRECTION', label: 'Motor 4 Direction', description: 'Reverse motor 4 rotation without swapping wires.', category: 'motors', options: enumOptions(ARDUSUB_MOTOR_DIRECTION_LABELS) },
    MOT_5_DIRECTION: { id: 'MOT_5_DIRECTION', label: 'Motor 5 Direction', description: 'Reverse motor 5 rotation without swapping wires.', category: 'motors', options: enumOptions(ARDUSUB_MOTOR_DIRECTION_LABELS) },
    MOT_6_DIRECTION: { id: 'MOT_6_DIRECTION', label: 'Motor 6 Direction', description: 'Reverse motor 6 rotation without swapping wires.', category: 'motors', options: enumOptions(ARDUSUB_MOTOR_DIRECTION_LABELS) },
    MOT_7_DIRECTION: { id: 'MOT_7_DIRECTION', label: 'Motor 7 Direction', description: 'Reverse motor 7 rotation without swapping wires.', category: 'motors', options: enumOptions(ARDUSUB_MOTOR_DIRECTION_LABELS) },
    MOT_8_DIRECTION: { id: 'MOT_8_DIRECTION', label: 'Motor 8 Direction', description: 'Reverse motor 8 rotation without swapping wires.', category: 'motors', options: enumOptions(ARDUSUB_MOTOR_DIRECTION_LABELS) },
    MOT_9_DIRECTION: { id: 'MOT_9_DIRECTION', label: 'Motor 9 Direction', description: 'Reverse motor 9 rotation without swapping wires.', category: 'motors', options: enumOptions(ARDUSUB_MOTOR_DIRECTION_LABELS) },
    MOT_10_DIRECTION: { id: 'MOT_10_DIRECTION', label: 'Motor 10 Direction', description: 'Reverse motor 10 rotation without swapping wires.', category: 'motors', options: enumOptions(ARDUSUB_MOTOR_DIRECTION_LABELS) },
    MOT_11_DIRECTION: { id: 'MOT_11_DIRECTION', label: 'Motor 11 Direction', description: 'Reverse motor 11 rotation without swapping wires.', category: 'motors', options: enumOptions(ARDUSUB_MOTOR_DIRECTION_LABELS) },
    MOT_12_DIRECTION: { id: 'MOT_12_DIRECTION', label: 'Motor 12 Direction', description: 'Reverse motor 12 rotation without swapping wires.', category: 'motors', options: enumOptions(ARDUSUB_MOTOR_DIRECTION_LABELS) },
    MOT_FV_CPLNG_K: { id: 'MOT_FV_CPLNG_K', label: 'Forward/Vertical Coupling', description: 'Forward/vertical to pitch decoupling factor. 0 to disable, 1.2 normal.', category: 'motors', minimum: 0, maximum: 1.5, step: 0.1 },

    SERVO_DSHOT_RATE: { id: 'SERVO_DSHOT_RATE', label: 'DShot Rate', description: 'How often DShot ESC frames are sent. 0 pins the rate to a fixed 1 kHz; the rest are multiples of the main loop rate.', category: 'outputs', minimum: 0, maximum: 4, rebootRequired: true, options: enumOptions(ARDUCOPTER_DSHOT_RATE_LABELS) },
    SERVO_DSHOT_ESC: { id: 'SERVO_DSHOT_ESC', label: 'ESC type (DShot commands)', description: 'Which DShot command set your ESC firmware understands. "None" disables ALL DShot special commands.', category: 'outputs', minimum: 0, maximum: 4, rebootRequired: true, options: enumOptions(ARDUCOPTER_DSHOT_ESC_TYPE_LABELS) },
    SERVO_BLH_AUTO: { id: 'SERVO_BLH_AUTO', label: 'BLHeli auto-enable', description: 'Auto-enable BLHeli/DShot passthrough + telemetry on all DShot outputs.', category: 'outputs', minimum: 0, maximum: 1, rebootRequired: true, options: enumOptions(ARDUCOPTER_BLH_AUTO_LABELS) },
    SERVO_BLH_BDMASK: { id: 'SERVO_BLH_BDMASK', label: 'Bidirectional DShot outputs', description: 'Per-output bitmask of channels running bidirectional DShot (RPM telemetry).', category: 'outputs', minimum: 0, maximum: 4294967295, rebootRequired: true, bitmask: true, options: enumOptions(ARDUCOPTER_OUTPUT_CHANNEL_BIT_LABELS) },
    SERVO_BLH_RVMASK: { id: 'SERVO_BLH_RVMASK', label: 'Reverse motor direction', description: 'Per-output bitmask: check an output to reverse that motor via DShot without swapping wires.', category: 'outputs', minimum: 0, maximum: 4294967295, rebootRequired: true, bitmask: true, options: enumOptions(ARDUCOPTER_OUTPUT_CHANNEL_BIT_LABELS) },
    SERVO_BLH_POLES: { id: 'SERVO_BLH_POLES', label: 'Motor magnet poles', description: 'Number of motor magnet poles, used to convert ESC eRPM telemetry to real RPM.', category: 'outputs', minimum: 1, maximum: 127, step: 1, rebootRequired: true },

    SCHED_LOOP_RATE: { id: 'SCHED_LOOP_RATE', label: 'Main loop rate', description: 'Scheduler / PID main loop frequency. Reboot required.', category: 'tuning', minimum: 50, maximum: 400, rebootRequired: true, options: enumOptions(ARDUCOPTER_SCHED_LOOP_RATE_LABELS) },
    INS_GYRO_RATE: { id: 'INS_GYRO_RATE', label: 'Gyro update rate', description: 'IMU gyro sample rate. Higher rates cost CPU and need capable hardware. Reboot required.', category: 'tuning', minimum: 0, maximum: 3, rebootRequired: true, options: enumOptions(ARDUCOPTER_INS_GYRO_RATE_LABELS) },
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
      description: 'Which RC receiver protocols the autopilot will accept.',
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

    GPS_TYPE: { id: 'GPS_TYPE', label: 'GPS Type', description: 'GPS module type/driver.', category: 'gps', rebootRequired: true, options: enumOptions(ARDUCOPTER_GPS_TYPE_LABELS) },
    GPS_TYPE2: { id: 'GPS_TYPE2', label: 'GPS 2 Type', description: 'Second GPS module type/driver.', category: 'gps', rebootRequired: true, options: enumOptions(ARDUCOPTER_GPS_TYPE_LABELS) },
    GPS_AUTO_CONFIG: { id: 'GPS_AUTO_CONFIG', label: 'GPS Auto Config', description: 'Whether to auto-configure the GPS module on startup.', category: 'gps', options: enumOptions(ARDUCOPTER_GPS_AUTO_CONFIG_LABELS) },
    GPS_AUTO_SWITCH: { id: 'GPS_AUTO_SWITCH', label: 'GPS Auto Switch', description: 'How the autopilot switches between primary and secondary GPS.', category: 'gps', options: enumOptions(ARDUCOPTER_GPS_AUTO_SWITCH_LABELS) },
    GPS_PRIMARY: { id: 'GPS_PRIMARY', label: 'Primary GPS', description: 'Which GPS is the primary position source.', category: 'gps', options: enumOptions(ARDUCOPTER_GPS_PRIMARY_LABELS) },
    GPS_RATE_MS: { id: 'GPS_RATE_MS', label: 'GPS Update Rate', description: 'Requested GPS update period.', category: 'gps', options: enumOptions(ARDUCOPTER_GPS_RATE_MS_LABELS) },
    GPS_GNSS_MODE: { id: 'GPS_GNSS_MODE', label: 'GNSS Systems', description: 'Which satellite systems the GPS module uses.', category: 'gps', bitmask: true, options: enumOptions(ARDUCOPTER_GPS_GNSS_MODE_BIT_LABELS) },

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
    BATT_FS_LOW_ACT: { id: 'BATT_FS_LOW_ACT', label: 'Low Battery Action', description: 'Action taken on the low-battery failsafe.', category: 'failsafe', options: enumOptions(ARDUSUB_BATTERY_FAILSAFE_ACTION_LABELS) },
    BATT_CRT_VOLT: { id: 'BATT_CRT_VOLT', label: 'Critical Voltage', description: 'Pack voltage that triggers the critical-battery failsafe.', category: 'failsafe', minimum: 0, maximum: 60, step: 0.1 },
    BATT_FS_CRT_ACT: { id: 'BATT_FS_CRT_ACT', label: 'Critical Battery Action', description: 'Action taken on the critical-battery failsafe.', category: 'failsafe', options: enumOptions(ARDUSUB_BATTERY_FAILSAFE_ACTION_LABELS) },

    FS_LEAK_ENABLE: { id: 'FS_LEAK_ENABLE', label: 'Leak Failsafe', description: 'Action when a leak sensor trips — the most safety-critical Sub failsafe.', category: 'failsafe', options: enumOptions(ARDUSUB_LEAK_FS_LABELS) },
    FS_PRESS_ENABLE: { id: 'FS_PRESS_ENABLE', label: 'Internal Pressure Failsafe', description: 'Action when internal pressure exceeds FS_PRESS_MAX (enclosure breach indicator).', category: 'failsafe', options: enumOptions(ARDUSUB_PRESS_FS_LABELS) },
    FS_PRESS_MAX: { id: 'FS_PRESS_MAX', label: 'Max Internal Pressure', description: 'Internal pressure (Pa) above which the pressure failsafe fires.', category: 'failsafe', minimum: 0, maximum: 200000, step: 1000 },
    FS_TEMP_ENABLE: { id: 'FS_TEMP_ENABLE', label: 'Internal Temperature Failsafe', description: 'Action when internal temperature exceeds FS_TEMP_MAX.', category: 'failsafe', options: enumOptions(ARDUSUB_TEMP_FS_LABELS) },
    FS_TEMP_MAX: { id: 'FS_TEMP_MAX', label: 'Max Internal Temperature', description: 'Internal temperature (°C) above which the temperature failsafe fires.', category: 'failsafe', minimum: 0, maximum: 120, step: 1 },
    FS_GCS_ENABLE: { id: 'FS_GCS_ENABLE', label: 'GCS Failsafe', description: 'Action when the surface/ground-station link is lost.', category: 'failsafe', options: enumOptions(ARDUSUB_GCS_FS_LABELS) },
    FS_GCS_TIMEOUT: { id: 'FS_GCS_TIMEOUT', label: 'GCS Failsafe Timeout', description: 'Seconds without a GCS heartbeat before the GCS failsafe triggers.', category: 'failsafe', unit: 's', minimum: 0, maximum: 120, step: 1 },
    FS_THR_ENABLE: { id: 'FS_THR_ENABLE', label: 'Throttle Failsafe', description: 'Action when the RC throttle channel drops below FS_THR_VALUE.', category: 'failsafe', options: enumOptions(ARDUSUB_THR_FS_LABELS) },
    FS_THR_VALUE: { id: 'FS_THR_VALUE', label: 'Throttle Failsafe PWM', description: 'PWM level on channel 3 below which throttle failsafe triggers.', category: 'failsafe', unit: 'PWM', minimum: 910, maximum: 1100, step: 1 },
    FS_PILOT_INPUT: { id: 'FS_PILOT_INPUT', label: 'Pilot Input Failsafe', description: 'Action when no pilot (joystick) input is received for FS_PILOT_TIMEOUT.', category: 'failsafe', options: enumOptions(ARDUSUB_PILOT_INPUT_FS_LABELS) },
    FS_PILOT_TIMEOUT: { id: 'FS_PILOT_TIMEOUT', label: 'Pilot Input Timeout', description: 'Maximum interval between received pilot inputs before the pilot-input failsafe triggers.', category: 'failsafe', unit: 's', minimum: 0.1, maximum: 3, step: 0.1 },
    FS_EKF_ACTION: { id: 'FS_EKF_ACTION', label: 'EKF Failsafe Action', description: 'Action on an EKF (state estimate) failsafe.', category: 'failsafe', options: enumOptions(ARDUSUB_EKF_FS_ACTION_LABELS) },
    FS_EKF_THRESH: { id: 'FS_EKF_THRESH', label: 'EKF Failsafe Threshold', description: 'EKF compass/velocity variance threshold that triggers the failsafe.', category: 'failsafe', minimum: 0, maximum: 1, step: 0.1, options: enumOptions(ARDUSUB_EKF_FS_THRESH_LABELS) },
    FS_CRASH_CHECK: { id: 'FS_CRASH_CHECK', label: 'Crash Check', description: 'Action when a crash/entanglement is detected.', category: 'failsafe', options: enumOptions(ARDUSUB_CRASH_CHECK_LABELS) },
    FS_TERRAIN_ENAB: { id: 'FS_TERRAIN_ENAB', label: 'Terrain Failsafe', description: 'Action to take if terrain information is lost during Auto mode.', category: 'failsafe', options: enumOptions(ARDUSUB_TERRAIN_FS_LABELS) },

    RSSI_TYPE: { id: 'RSSI_TYPE', label: 'RSSI Type', description: 'Signal-strength input source.', category: 'radio', options: enumOptions(ARDUCOPTER_RSSI_TYPE_LABELS) },
    RCMAP_ROLL: { id: 'RCMAP_ROLL', label: 'Roll/Lateral Channel', description: 'RC/joystick channel mapped to roll/lateral.', category: 'radio', minimum: 1, maximum: 16, step: 1 },
    RCMAP_PITCH: { id: 'RCMAP_PITCH', label: 'Pitch/Forward Channel', description: 'RC/joystick channel mapped to pitch/forward.', category: 'radio', minimum: 1, maximum: 16, step: 1 },
    RCMAP_THROTTLE: { id: 'RCMAP_THROTTLE', label: 'Throttle/Vertical Channel', description: 'RC/joystick channel mapped to vertical throttle.', category: 'radio', minimum: 1, maximum: 16, step: 1 },
    RCMAP_YAW: { id: 'RCMAP_YAW', label: 'Yaw Channel', description: 'RC/joystick channel mapped to yaw.', category: 'radio', minimum: 1, maximum: 16, step: 1 },

    AHRS_ORIENTATION: { id: 'AHRS_ORIENTATION', label: 'Board Orientation', description: 'Mounting orientation of the autopilot relative to the sub.', category: 'sensors', minimum: 0, maximum: 102, options: AHRS_ORIENTATION_OPTIONS },
    COMPASS_ENABLE: { id: 'COMPASS_ENABLE', label: 'Compass subsystem', description: 'Master compass enable. When disabled, the entire compass subsystem is off.', category: 'sensors', minimum: 0, maximum: 1, options: enabledDisabledOptions },
    COMPASS_USE: { id: 'COMPASS_USE', label: 'Use Compass 1', description: 'Use the first compass for yaw.', category: 'sensors', options: enabledDisabledOptions },
    COMPASS_USE2: { id: 'COMPASS_USE2', label: 'Use Compass 2', description: 'Use the second compass for yaw.', category: 'sensors', options: enabledDisabledOptions },
    COMPASS_USE3: { id: 'COMPASS_USE3', label: 'Use Compass 3', description: 'Use the third compass for yaw.', category: 'sensors', options: enabledDisabledOptions },

    VTX_ENABLE: { id: 'VTX_ENABLE', label: 'VTX Control', description: 'Enable MAVLink/SmartAudio video-transmitter control.', category: 'vtx', options: enumOptions(ARDUCOPTER_VTX_ENABLE_LABELS) },
    OSD_TYPE: { id: 'OSD_TYPE', label: 'OSD Backend', description: 'On-screen display backend.', category: 'osd', options: enumOptions(ARDUCOPTER_OSD_TYPE_LABELS) },
    OSD_CHAN: { id: 'OSD_CHAN', label: 'OSD Screen Channel', description: 'Channel used to switch OSD screens.', category: 'osd', options: enumOptions(ARDUCOPTER_OSD_CHANNEL_LABELS) },
    OSD_SW_METHOD: { id: 'OSD_SW_METHOD', label: 'OSD Switch Method', description: 'How the OSD screen-switch channel is interpreted.', category: 'osd', options: enumOptions(ARDUCOPTER_OSD_SWITCH_METHOD_LABELS) },

    LOG_BACKEND_TYPE: { id: 'LOG_BACKEND_TYPE', label: 'Log Backend', description: 'Where dataflash logs are written.', category: 'logging', options: enumOptions(ARDUCOPTER_LOG_BACKEND_LABELS) },
    LOG_BITMASK: { id: 'LOG_BITMASK', label: 'Log Bitmask', description: 'Bitmask selecting which message groups are logged.', category: 'logging', minimum: 0, maximum: 65535, step: 1, bitmask: true, options: enumOptions(ARDUSUB_LOG_BITMASK_LABELS) },
    LOG_FILE_DSRMROT: { id: 'LOG_FILE_DSRMROT', label: 'Rotate Log On Disarm', description: 'Start a new log file each time the sub disarms.', category: 'logging', options: enabledDisabledOptions },
    LOG_DISARMED: { id: 'LOG_DISARMED', label: 'Log While Disarmed', description: 'Continue logging while the sub is disarmed.', category: 'logging', minimum: 0, maximum: 3, options: LOG_DISARMED_OPTIONS }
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
      id: 'frame',
      title: 'Frame',
      description: 'Set FRAME_CONFIG to match the thruster layout.',
      requiredParameters: ['FRAME_CONFIG']
    },
    {
      id: 'sensors',
      title: 'Sensors',
      description: 'Check the board orientation and compass.',
      requiredParameters: ['AHRS_ORIENTATION', 'COMPASS_USE'],
      actions: ['calibrate-accelerometer', 'calibrate-level', 'calibrate-compass']
    },
    {
      id: 'controls',
      title: 'Controls',
      description: 'Check the joystick gain range.',
      requiredParameters: ['JS_GAIN_DEFAULT'],
      requiredLiveSignals: ['rc-input'],
    },
    {
      id: 'power',
      title: 'Battery',
      description: 'Check the battery monitor reads right.',
      requiredParameters: ['BATT_MONITOR', 'BATT_CAPACITY'],
      // BATT_MONITOR=0 disables battery monitoring entirely. Same trap as
      // Copter / Plane / Rover — the section reading "complete" with
      // monitoring off is misleading (and arguably more dangerous on Sub
      // where losing track of battery underwater is a recoverable but
      // urgent failure mode).
      requiredNonZeroParameters: ['BATT_MONITOR'],
      requiredLiveSignals: ['battery-telemetry'],
    },
    {
      id: 'failsafe',
      title: 'Failsafe',
      description: 'Review the leak, pressure, temperature, GCS and battery failsafes.',
      requiredParameters: [
        'FS_LEAK_ENABLE',
        'FS_PRESS_ENABLE',
        'FS_GCS_ENABLE',
        'BATT_FS_VOLTSRC',
        'BATT_LOW_VOLT',
        'BATT_FS_LOW_ACT',
        'BATT_CRT_VOLT',
        'BATT_FS_CRT_ACT'
      ],
      requiredLiveSignals: ['battery-telemetry'],
    },
    {
      id: 'readiness',
      title: 'Ready to Dive',
      description: 'Pre-dive checks before the first deployment.',
      requiredParameters: ['ARMING_CHECK', 'LOG_BITMASK'],
    },
    {
      id: 'maiden',
      title: 'First Dive',
      description: 'Review the first dive from its log.',
      requiredParameters: [],
    }
  ]
}
