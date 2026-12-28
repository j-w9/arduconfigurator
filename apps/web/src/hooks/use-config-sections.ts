// Config-tab section catalog factored out of App.tsx. The Config view renders a
// BetaFlight-style grab-bag of editable parameter sections; this hook builds the
// id-keyed parameter map, the (mostly static, vehicle-aware) section definitions,
// and the membership predicate that the single "Apply Config" press uses to pull
// every staged config-section field. Output values are byte-identical to the
// inline App.tsx originals.

import { useCallback, useMemo } from 'react'

import { firmwareVersionAtLeast, type ConfiguratorSnapshot } from '@arduconfig/ardupilot-core'

import type { ConfigCategoryId, ConfigSection, ConfigSectionField } from '../views/Config'
import { fastRatePidOptions } from '../view-models/fast-rate-pid-options'

// COMPASS_ENABLE showWhen gate — module-level so the reference is stable across
// renders and doesn't defeat useMemo.
const compassEnabledGate = (v: (id: string) => number | undefined) => (v('COMPASS_ENABLE') ?? 1) !== 0

// Categories that render on the PERIPHERALS tab instead of Config. Both tabs
// are ConfigView instances over this one section list; membership here is what
// decides which half a section lands in, so a section moves between tabs by
// changing its category and nothing else.
export const PERIPHERAL_CATEGORY_IDS: readonly ConfigCategoryId[] = [
  'gps',
  'compass',
  'gimbal',
  'flow-lidar',
  'alerts',
  'relays',
  'external-vision'
]

function isPeripheralCategory(category: ConfigCategoryId | undefined): boolean {
  return category !== undefined && PERIPHERAL_CATEGORY_IDS.includes(category)
}

// Which top-tab group each section belongs to. Sections not listed fall back to
// 'system' (the catch-all), so a new section is never orphaned off the tabs.
const CATEGORY_BY_SECTION: Record<string, ConfigCategoryId> = {
  frame: 'airframe',
  'board-orientation': 'airframe',
  'esc-dshot': 'airframe',
  // Compass is attached hardware (very often an external mag on the GPS mast),
  // so it moved with GPS onto the Peripherals tab.
  compass: 'compass',
  // Scheduler and IMU settings are SYSTEM settings, not sensor setup.
  //
  // "System rates" is the main (PID) loop frequency, the gyro update rate and
  // the fast-sample mask — how hard the flight controller runs, which is the
  // same kind of decision as logging or board identity. Field report asked for
  // these under System, and the Sensors tab is becoming Peripherals (attached
  // hardware: GPS, compass, flow, lidar, gimbal), where an onboard IMU and a
  // scheduler rate plainly do not belong.
  'active-imu': 'system',
  'system-rates': 'system',
  'fast-loop-rate': 'system',
  gps: 'gps',
  'receiver-signal': 'rc',
  arming: 'arming',
  identity: 'system',
  logging: 'system',
  // A triggered camera is attached hardware, and it sits beside the mount that
  // carries it: Peripherals ▸ Camera & Gimbal.
  'camera-trigger': 'gimbal',
  'external-vision': 'external-vision',
  'ek3-source-sets': 'external-vision'
}

// Tag a built section with its category. Every field renders in the card's
// grid: the per-card "Advanced" fold that used to hide a few of them is gone,
// at the operator's request -- all fields shown, cleanly laid out.
function categorize(section: ConfigSection): ConfigSection {
  return {
    ...section,
    category: CATEGORY_BY_SECTION[section.id] ?? 'system'
  }
}

type EffectiveValue = (paramId: string) => number | undefined

function customRotationFields(orientParamId: string): ConfigSectionField[] {
  const show1 = (v: EffectiveValue): boolean => v(orientParamId) === 101
  const show2 = (v: EffectiveValue): boolean => v(orientParamId) === 102
  return [
    { paramId: 'CUST_ROT1_ROLL', label: 'Custom 1 roll', unit: 'deg', group: `cust-rot-1-${orientParamId}`, showWhen: show1 },
    { paramId: 'CUST_ROT1_PITCH', label: 'Custom 1 pitch', unit: 'deg', group: `cust-rot-1-${orientParamId}`, showWhen: show1 },
    { paramId: 'CUST_ROT1_YAW', label: 'Custom 1 yaw', unit: 'deg', group: `cust-rot-1-${orientParamId}`, showWhen: show1 },
    { paramId: 'CUST_ROT2_ROLL', label: 'Custom 2 roll', unit: 'deg', group: `cust-rot-2-${orientParamId}`, showWhen: show2 },
    { paramId: 'CUST_ROT2_PITCH', label: 'Custom 2 pitch', unit: 'deg', group: `cust-rot-2-${orientParamId}`, showWhen: show2 },
    { paramId: 'CUST_ROT2_YAW', label: 'Custom 2 yaw', unit: 'deg', group: `cust-rot-2-${orientParamId}`, showWhen: show2 }
  ]
}

export function useConfigSections(snapshot: ConfiguratorSnapshot) {
  const activeVehicle = snapshot.vehicle?.vehicle
  const configParametersById = useMemo(
    () => new Map(snapshot.parameters.map((parameter) => [parameter.id, parameter])),
    [snapshot.parameters]
  )
  // The fast-rate PID thread (FSTRATE_*) is a Copter feature, but it is also a
  // build-time option — plenty of Copter builds (e.g. the RADIX 2 HD) compile
  // without it and never stream FSTRATE_ENABLE. Gate the section on the param
  // actually being present so those FCs don't render an empty "(not reported)"
  // Fast loop rate card.
  const hasFastRate = configParametersById.has('FSTRATE_ENABLE')
  const gyroRateIndex = configParametersById.get('INS_GYRO_RATE')?.value
  const loopRateHz = configParametersById.get('SCHED_LOOP_RATE')?.value
  const fastRateDivisor = configParametersById.get('FSTRATE_DIV')?.value
  const fastRateOptions = useMemo(
    () => fastRatePidOptions({ gyroRateIndex, loopRateHz, currentDivisor: fastRateDivisor }),
    [gyroRateIndex, loopRateHz, fastRateDivisor]
  )
  // Compass section — gate on COMPASS_USE (present whenever a compass subsystem
  // is compiled in). Extra compasses / the disable mask only render when the FC
  // actually reports them, so a single-compass board stays uncluttered.
  // COMPASS_ENABLE is the master switch: 0 disables the entire compass
  // subsystem, so only the enable toggle renders and the rest is hidden via
  // showWhen (which reads drafts, so the fields react immediately).
  const hasCompass = configParametersById.has('COMPASS_USE')
  // Frame class/type — present on Copter (and Heli); Plane/Rover use different
  // frame params, so gate on FRAME_CLASS actually being in the synced tree.
  const hasExternalVision = configParametersById.has('VISO_TYPE')
  const hasEk3Sources = configParametersById.has('EK3_SRC1_POSXY')
  const hasFrame = configParametersById.has('FRAME_CLASS')
  const hasSubFrame = configParametersById.has('FRAME_CONFIG')
  const hasPlaneFrame = configParametersById.has('Q_ENABLE')
  // Pre-arm checks bitmask: ArduPilot 4.7 replaced ARMING_CHECK (checks to
  // PERFORM, with an "All" bit) with ARMING_SKIPCHK (checks to SKIP, inverted,
  // no "All"; default 0 = run everything). Can't be aliased — the meaning
  // inverts — so detect the firmware version and bind the right param, falling
  // back to which one the FC actually streams when the version is unknown.
  const armingIsSkip =
    firmwareVersionAtLeast(snapshot.hardware.board?.firmwareVersionParts, 4, 7) ??
    configParametersById.has('ARMING_SKIPCHK')
  const armingChecksParamId = armingIsSkip ? 'ARMING_SKIPCHK' : 'ARMING_CHECK'
  const armingChecksLabel = armingIsSkip ? 'Checks to skip' : 'Check bitmask'
  const armingDescription = armingIsSkip
    ? 'Pre-arm checks to skip + which inputs may arm. ARMING_SKIPCHK = 0 runs every check (recommended); set bits skip individual checks (ArduPilot 4.7+).'
    : 'Pre-arm checks bitmask + which inputs are allowed to arm. ARMING_CHECK "All checks" runs every check; clear it to disable individual checks.'
  const configSections: readonly ConfigSection[] = useMemo(() => ([
    ...(hasFrame
      ? [
          {
            id: 'frame',
            title: 'Frame',
            description:
              'Airframe geometry. FRAME_CLASS picks the motor count/layout family (Quad, Hexa, Y6, Octa, …) and FRAME_TYPE the arrangement (X, Plus, V, H, …). Changing these restructures the motor outputs — reboot and re-verify motor order/spin before flying.',
            fields: [
              { paramId: 'FRAME_CLASS', label: 'Frame class', digits: 0 },
              { paramId: 'FRAME_TYPE', label: 'Frame type', digits: 0 }
            ]
          }
        ]
      : []),
    ...(hasPlaneFrame
      ? [
          {
            id: 'frame',
            title: 'Frame',
            description:
              'Fixed-wing only: leave Q_ENABLE at 0. QuadPlane or tailsitter: enable VTOL, then pick the lift-motor frame class and type. Changing these restructures the VTOL motor outputs — reboot and re-verify motor order/spin before flying.',
            fields: [
              { paramId: 'Q_ENABLE', label: 'VTOL enable', digits: 0 },
              { paramId: 'Q_FRAME_CLASS', label: 'Frame class', digits: 0, showWhen: (v: EffectiveValue) => v('Q_ENABLE') === 1 },
              { paramId: 'Q_FRAME_TYPE', label: 'Frame type', digits: 0, showWhen: (v: EffectiveValue) => v('Q_ENABLE') === 1 }
            ]
          }
        ]
      : []),
    ...(hasSubFrame
      ? [
          {
            id: 'frame',
            title: 'Frame',
            description:
              'Thruster layout. FRAME_CONFIG selects the motor mixing geometry — BlueROV2 is the most common vectored configuration. Changing this restructures the thruster outputs — reboot and re-verify thruster mapping before diving.',
            fields: [
              { paramId: 'FRAME_CONFIG', label: 'Vehicle class', digits: 0 }
            ]
          }
        ]
      : []),
    {
      id: 'board-orientation',
      title: 'Board orientation',
      description: 'Which way the flight controller is mounted relative to the airframe.',
      // The AHRS_TRIM_X/Y/Z trims used to sit here behind Advanced. They are
      // OUTPUTS of level calibration, not settings: Calibration writes them, and
      // an operator who wants a different value re-levels rather than typing
      // radians. AHRS_TRIM_Z was never even that — ArduPilot documents it as
      // "@Description: Not Used" (AP_AHRS.cpp) with no @User line at all.
      // Offering three number fields invited hand-editing a calibration result,
      // which is how a vehicle ends up flying with a trim nobody can explain.
      // They remain reachable in the raw Parameters tab for anyone who needs
      // them.
      fields: [
        { paramId: 'AHRS_ORIENTATION', label: 'Orientation', digits: 0 },
        ...customRotationFields('AHRS_ORIENTATION')
      ]
    },
    ...(hasCompass
      ? [
          {
            id: 'compass',
            title: 'Compass',
            description:
              'Which compasses to use for yaw, how the primary external compass is mounted, and which driver types to block. ArduPilot auto-detects compasses — internal ones follow the board orientation; an external one uses its own orientation below.',
            fields: [
              ...(configParametersById.has('COMPASS_ENABLE')
                ? [{ paramId: 'COMPASS_ENABLE', label: 'Compass enable', digits: 0 }]
                : []),
              { paramId: 'COMPASS_USE', label: 'Use compass 1', digits: 0, showWhen: compassEnabledGate },
              ...(configParametersById.has('COMPASS_USE2')
                ? [{ paramId: 'COMPASS_USE2', label: 'Use compass 2', digits: 0, showWhen: compassEnabledGate }]
                : []),
              ...(configParametersById.has('COMPASS_USE3')
                ? [{ paramId: 'COMPASS_USE3', label: 'Use compass 3', digits: 0, showWhen: compassEnabledGate }]
                : []),
              { paramId: 'COMPASS_AUTODEC', label: 'Auto declination', digits: 0, showWhen: compassEnabledGate },
              { paramId: 'COMPASS_EXTERNAL', label: 'Compass 1 mounting', digits: 0, showWhen: compassEnabledGate },
              { paramId: 'COMPASS_ORIENT', label: 'Compass 1 orientation', digits: 0, showWhen: compassEnabledGate },
              ...customRotationFields('COMPASS_ORIENT').map((f) => ({ ...f, showWhen: compassEnabledGate })),
              { paramId: 'COMPASS_AUTO_ROT', label: 'Auto-check orientation', digits: 0, showWhen: compassEnabledGate },
              ...(configParametersById.has('COMPASS_DISBLMSK')
                ? [{ paramId: 'COMPASS_DISBLMSK', label: 'Disabled compass drivers', digits: 0, showWhen: compassEnabledGate }]
                : [])
            ]
          }
        ]
      : []),
    {
      id: 'esc-dshot',
      title: 'ESC & DShot',
      // Full width under Frame and Board orientation, its fields in an even
      // grid beside each other rather than one tall single-file card.
      wide: true,
      description: 'Output protocol and DShot/BLHeli behavior — set this before motor testing. DShot rate is a multiple of the main loop rate (System ▸ System rates); the resulting output rate should never fall below 500 Hz. Bidirectional DShot needs a DShot protocol; check it on the motor outputs (boards differ in how many outputs support it) and enable BLHeli auto. ESC type must be set (not "None") for reverse/3D DShot commands to be sent at all. Reverse a motor here (or on Motors ▸ Direction) instead of swapping wires.',
      fields: [
        // Row one is five one-line fields (protocol, DShot rate, ESC type,
        // BLHeli auto, poles -- the two short enums are dropdowns so none
        // wraps); row two is the two per-output masks side by side.
        { paramId: 'MOT_PWM_TYPE', label: 'ESC protocol', digits: 0 },
        // SCHED_LOOP_RATE used to be mirrored here, because DShot rate is a
        // MULTIPLE of it. Field report: it now lives on System (System rates)
        // and having it in two tabs was the confusing part, not the help. The
        // DShot rate row below names the relationship instead.
        { paramId: 'SERVO_DSHOT_RATE', label: 'DShot rate', digits: 0, layout: 'select' },
        { paramId: 'SERVO_DSHOT_ESC', label: 'ESC type', digits: 0 },
        { paramId: 'SERVO_BLH_AUTO', label: 'BLHeli auto', digits: 0, layout: 'select' },
        { paramId: 'SERVO_BLH_POLES', label: 'Motor poles', digits: 0 },
        { paramId: 'SERVO_BLH_BDMASK', label: 'Bidirectional DShot outputs', digits: 0 },
        { paramId: 'SERVO_BLH_RVMASK', label: 'Reverse motor outputs', digits: 0 }
      ]
    },
    {
      id: 'system-rates',
      title: 'System rates',
      description: 'Main (PID) loop frequency, gyro update rate, and fast-sampling IMU mask. Higher rates cost CPU and need capable hardware; changes take effect after a reboot.',
      fields: [
        { paramId: 'SCHED_LOOP_RATE', label: 'Main loop rate', unit: 'Hz', digits: 0 },
        { paramId: 'INS_GYRO_RATE', label: 'Gyro update rate', digits: 0 },
        // One box per IMU rather than a number to decode; raw value in the "i".
        { paramId: 'INS_FAST_SAMPLE', label: 'Fast sampling (IMU mask)', digits: 0, editor: 'imu-mask' }
      ]
    },
    // Fast-rate thread is ArduCopter-only (FSTRATE_* is not exposed on
    // Plane/Rover/Sub upstream). Keep it as its own section so the Copter
    // System Rates card stays uncluttered and non-Copter vehicles don't
    // render a misleading "missing" row.
    ...(activeVehicle === 'ArduCopter' && hasFastRate
      ? [
          {
            id: 'fast-loop-rate',
            title: 'Fast loop rate',
            description: 'Separate fast-rate PID thread (FSTRATE_*). Enables a higher-rate PID loop divided down from the gyro rate. Reboot required.',
            fields: [
              { paramId: 'FSTRATE_ENABLE', label: 'Enable fast rate', digits: 0 },
              // Offered as the PID loop rate it gives (gyro rate ÷ FSTRATE_DIV).
              {
                paramId: 'FSTRATE_DIV',
                label: 'PID loop rate',
                digits: 0,
                ...(fastRateOptions ? { options: fastRateOptions, layout: 'chips' as const } : {})
              }
            ]
          }
        ]
      : []),
    // Pilot rates (PILOT_Y_RATE/EXPO, the lean-angle limit, ACRO_* rates/expo)
    // used to be mirrored here as a third card on the RC tab. Field report:
    // they read as the FIRST thing on a tab whose job is getting a radio
    // talking, which is the wrong order — and they were only ever a mirror of
    // the Tuning tab, which already renders every one of those params
    // (TUNING_FLIGHT_FEEL_PARAM_IDS + TUNING_ACRO_PARAM_IDS) with sliders,
    // unit handling and the 4.5+/4.7 ANGLE_MAX -> ATC_ANGLE_MAX rename already
    // covered. Stick shaping is a tuning job, so Tuning is the home; the mirror
    // is dropped rather than moved to another Config tab so there is exactly one
    // place these are edited. Nothing became unreachable.
    {
      id: 'active-imu',
      title: 'Active IMU',
      // EK3_IMU_MASK, not INS_USE (field call, Tae): the mask picks which
      // IMUs the EKF runs a core on, while every IMU stays switched on, health
      // checked and logged. INS_USE does not renumber the IMUs (ArduPilot
      // indexes them by detection order either way), but it takes an IMU out
      // of the consistency checks and the logs, which is rarely what's wanted.
      description:
        'Which IMUs the EKF uses. Each ticked IMU runs its own EKF3 core; most boards run two. Takes effect after a reboot. To keep a noisy IMU out of flight, untick it here and leave it switched on, so it is still checked and logged.',
      fields: [{ paramId: 'EK3_IMU_MASK', label: 'EKF IMUs', digits: 0, editor: 'imu-mask' }]
    },
    {
      id: 'gps',
      title: 'GPS behavior',
      description: 'GPS driver type + auto-config + update rate, plus multi-GPS behavior (which receiver is primary and how the FC switches between them).',
      // Display order packs the card: the four one-line fields (two selects,
      // the rate chips, the primary pick) share the first row, the two tall
      // chip groups share the second, then the GNSS mask. Writes are keyed by id, unaffected by order.
      fields: [
        { paramId: 'GPS_TYPE', label: 'GPS type', digits: 0 },
        // The second receiver's driver is a GPS setting like the first one's,
        // not an "additional" one; it was the only row left in that card.
        { paramId: 'GPS_TYPE2', label: 'Secondary GPS type', digits: 0 },
        { paramId: 'GPS_RATE_MS', label: 'Update rate', unit: 'ms', digits: 0 },
        { paramId: 'GPS_PRIMARY', label: 'Primary GPS', digits: 0 },
        { paramId: 'GPS_AUTO_CONFIG', label: 'Auto config', digits: 0 },
        { paramId: 'GPS_AUTO_SWITCH', label: 'Auto switch', digits: 0 },
        { paramId: 'GPS_GNSS_MODE', label: 'GNSS mode', digits: 0 }
      ]
    },
    {
      id: 'receiver-signal',
      title: 'Receiver',
      description: 'The receiver link: accepted protocols, RC options, input rate and RSSI. Mapping, endpoints, reverse and the arm switch are on the Receiver tab; the mode channel is under Flight Modes.',
      fields: [
        // Protocol first: radio calibration cannot run until the link decodes,
        // so the operator who needs this knob most is the one seeing no RC
        // values yet. (Display order only; drafts are keyed by parameter id.)
        { paramId: 'RC_PROTOCOLS', label: 'RC protocols (type)', digits: 0 },
        { paramId: 'RC_OPTIONS', label: 'RC options', digits: 0 },
        { paramId: 'RC_SPEED', label: 'RC input rate', unit: 'Hz', digits: 0 },
        // The RSSI fields stack in one cell: the channel and the PWM range are
        // properties of the source.
        { paramId: 'RSSI_TYPE', label: 'RSSI source', digits: 0, group: 'rssi' },
        { paramId: 'RSSI_CHANNEL', label: 'RSSI channel', digits: 0, group: 'rssi' },
        { paramId: 'RSSI_CHAN_LOW', label: 'RSSI low PWM', unit: 'µs', digits: 0, group: 'rssi' },
        { paramId: 'RSSI_CHAN_HIGH', label: 'RSSI high PWM', unit: 'µs', digits: 0, group: 'rssi' }
      ]
    },
    {
      id: 'arming',
      title: 'Arming behavior',
      description: armingDescription,
      fields: [
        { paramId: armingChecksParamId, label: armingChecksLabel, digits: 0 },
        { paramId: 'ARMING_REQUIRE', label: 'Require arming', digits: 0 },
        { paramId: 'ARMING_RUDDER', label: 'Rudder arm', digits: 0 }
      ]
    },
    {
      id: 'identity',
      title: 'System identity',
      description: 'MAVLink identity. Change SYSID_THISMAV to coordinate a swarm; SYSID_MYGCS pins which GCS is trusted for failsafe.',
      fields: [
        { paramId: 'SYSID_THISMAV', label: 'This system id', digits: 0 },
        { paramId: 'SYSID_MYGCS', label: 'Trusted GCS id', digits: 0 },
        { paramId: 'BRD_BOOT_DELAY', label: 'Boot delay', unit: 'ms', digits: 0 }
      ]
    },
    ...(hasExternalVision
      ? [
          {
            id: 'external-vision',
            title: 'Visual odometry',
            wide: true,
            description:
              'External visual odometry camera (T265, VOXL, MAVLink). Set the type, mounting position and orientation, then point the EKF source sets below at ExternalNav for position/velocity/yaw.',
            fields: [
              { paramId: 'VISO_TYPE', label: 'Type', digits: 0 },
              { paramId: 'VISO_ORIENT', label: 'Orientation', digits: 0 },
              { paramId: 'VISO_POS_X', label: 'X offset', unit: 'm', group: 'viso-pos' },
              { paramId: 'VISO_POS_Y', label: 'Y offset', unit: 'm', group: 'viso-pos' },
              { paramId: 'VISO_POS_Z', label: 'Z offset', unit: 'm', group: 'viso-pos' },
              { paramId: 'VISO_SCALE', label: 'Scale' },
              { paramId: 'VISO_DELAY_MS', label: 'Delay', unit: 'ms', digits: 0 },
              { paramId: 'VISO_VEL_M_NSE', label: 'Velocity noise', unit: 'm/s', group: 'viso-noise' },
              { paramId: 'VISO_POS_M_NSE', label: 'Position noise', unit: 'm', group: 'viso-noise' },
              { paramId: 'VISO_YAW_M_NSE', label: 'Yaw noise', unit: 'rad', group: 'viso-noise' },
              { paramId: 'VISO_QUAL_MIN', label: 'Min quality', unit: '%', digits: 0 }
            ]
          }
        ]
      : []),
    ...(hasEk3Sources
      ? [
          {
            id: 'ek3-source-sets',
            title: 'EKF3 source sets',
            wide: true,
            description:
              'Which sensors the EKF uses for position, velocity and yaw. Source set 1 is the primary; sets 2 and 3 can be switched to in flight via RC or Lua. Set a source to ExternalNav to use visual odometry or an external navigation system.',
            fields: [
              { paramId: 'EK3_SRC1_POSXY', label: 'Position XY', digits: 0, group: 'src1' },
              { paramId: 'EK3_SRC1_VELXY', label: 'Velocity XY', digits: 0, group: 'src1' },
              { paramId: 'EK3_SRC1_POSZ', label: 'Position Z', digits: 0, group: 'src1' },
              { paramId: 'EK3_SRC1_VELZ', label: 'Velocity Z', digits: 0, group: 'src1' },
              { paramId: 'EK3_SRC1_YAW', label: 'Yaw', digits: 0, group: 'src1' },
              ...(configParametersById.has('EK3_SRC2_POSXY')
                ? [
                    { paramId: 'EK3_SRC2_POSXY', label: 'Position XY (2)', digits: 0, group: 'src2' },
                    { paramId: 'EK3_SRC2_VELXY', label: 'Velocity XY (2)', digits: 0, group: 'src2' },
                    { paramId: 'EK3_SRC2_POSZ', label: 'Position Z (2)', digits: 0, group: 'src2' },
                    { paramId: 'EK3_SRC2_VELZ', label: 'Velocity Z (2)', digits: 0, group: 'src2' },
                    { paramId: 'EK3_SRC2_YAW', label: 'Yaw (2)', digits: 0, group: 'src2' }
                  ]
                : []),
              ...(configParametersById.has('EK3_SRC3_POSXY')
                ? [
                    { paramId: 'EK3_SRC3_POSXY', label: 'Position XY (3)', digits: 0, group: 'src3' },
                    { paramId: 'EK3_SRC3_VELXY', label: 'Velocity XY (3)', digits: 0, group: 'src3' },
                    { paramId: 'EK3_SRC3_POSZ', label: 'Position Z (3)', digits: 0, group: 'src3' },
                    { paramId: 'EK3_SRC3_VELZ', label: 'Velocity Z (3)', digits: 0, group: 'src3' },
                    { paramId: 'EK3_SRC3_YAW', label: 'Yaw (3)', digits: 0, group: 'src3' }
                  ]
                : []),
              ...(configParametersById.has('EK3_SRC_OPTIONS')
                ? [{ paramId: 'EK3_SRC_OPTIONS', label: 'Source options', digits: 0 }]
                : [])
            ]
          }
        ]
      : []),
    {
      id: 'camera-trigger',
      title: 'Camera trigger',
      description: 'Triggered camera shutter behavior — type/duration/auto. Pair with a SERVOn_FUNCTION = 10 (Camera Trigger) output.',
      // Full width, so the five fields flow into columns instead of a tall
      // single-file list with the rest of the row empty. The Camera & Gimbal
      // sub-tab also holds the (wide) metadata-driven gimbal panel, so the
      // one-card `config-grid--wide` path does not apply here.
      wide: true,
      fields: [
        { paramId: 'CAM_TRIGG_TYPE', label: 'Trigger type', digits: 0 },
        { paramId: 'CAM_DURATION', label: 'Pulse duration', unit: 's·10', digits: 0 },
        { paramId: 'CAM_AUTO_ONLY', label: 'Auto only', digits: 0 },
        { paramId: 'CAM_SERVO_ON', label: 'Servo ON PWM', unit: 'µs', digits: 0 },
        { paramId: 'CAM_SERVO_OFF', label: 'Servo OFF PWM', unit: 'µs', digits: 0 }
      ]
    },
    // Statistics (STAT_*) moved to the Setup view's side panel — lifetime
    // counters read better next to the live instruments than buried in the
    // Config grab-bag.
  ] as readonly ConfigSection[]).map(categorize), [
    activeVehicle,
    hasFastRate,
    fastRateOptions,
    hasFrame,
    hasSubFrame,
    hasPlaneFrame,
    // hasCompass and configParametersById were MISSING here, and it was a real
    // bug, not a tidy-up: the compass card is gated on hasCompass and its extra
    // rows on configParametersById (COMPASS_USE2 / USE3 / DISBLMSK). If the
    // sections were first built before COMPASS_USE had arrived in the sync, the
    // memo never recomputed when it did — every other dependency is stable
    // after connect — so the compass card stayed absent for the whole session.
    // Caught as an intermittently missing Compass sub-tab on Peripherals; the
    // same staleness could drop the card from Config before the move.
    hasCompass,
    hasExternalVision,
    hasEk3Sources,
    configParametersById,
    armingChecksParamId,
    armingChecksLabel,
    armingDescription
  ])
  const configTabSections = useMemo(
    () => configSections.filter((section) => !isPeripheralCategory(section.category)),
    [configSections]
  )
  const peripheralSections = useMemo(
    () => configSections.filter((section) => isPeripheralCategory(section.category)),
    [configSections]
  )
  // The Config scope covers every editable section's paramId set —
  // staged drafts in any of them apply through a single "Apply Config"
  // press. STAT_* + any other readOnly-section ids are deliberately
  // excluded so a misclick on a read-only row never costs anything.
  // (The draft pool itself is selected later, after parameterDraftEntries
  // is declared — declaration order forced by the existing layout.)
  const isConfigParamId = useCallback((paramId: string): boolean => {
    return configTabSections.some(
      (section) => !section.readOnly && section.fields.some((field) => field.paramId === paramId)
    )
  }, [configTabSections])

  // Peripherals applies its own drafts, so a staged GPS change is never
  // swept up by a press of Apply on the Config tab (and vice versa).
  const isPeripheralParamId = useCallback((paramId: string): boolean => {
    return peripheralSections.some(
      (section) => !section.readOnly && section.fields.some((field) => field.paramId === paramId)
    )
  }, [peripheralSections])

  return {
    configParametersById,
    configSections: configTabSections,
    peripheralSections,
    isConfigParamId,
    isPeripheralParamId
  }
}
