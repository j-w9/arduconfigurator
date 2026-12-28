import {
  MAV_FTP_ERR,
  MAV_FTP_OPCODE,
  MAV_AUTOPILOT,
  MAV_CMD,
  MAV_MODE_FLAG,
  MAV_PARAM_TYPE,
  MAV_RESULT,
  MAV_SEVERITY,
  MAV_STATE,
  MAV_TYPE,
  MAVLINK_MESSAGE_IDS,
} from './constants.js'
import { decodeSingleV2Envelope, MavlinkV2Codec, TruncatingMavlinkV2Codec } from './mavlink-v2-codec.js'
import { createDronecanBusSimulator } from './mock-dronecan.js'
import { MAVLINK_GENERIC_ID_BY_NAME, type GenericMavlinkMessage } from './mavlink-generic.js'
import type {
  AutopilotVersionMessage,
  CommandAckMessage,
  CommandLongMessage,
  FileTransferProtocolMessage,
  GpsRawIntMessage,
  DistanceSensorMessage,
  EscTelemetryMessage,
  GlobalPositionIntMessage,
  LogRequestDataMessage,
  MagCalReportMessage,
  MavlinkEnvelope,
  MavlinkMessage,
  ParamRequestReadMessage,
  ParamSetMessage,
  ParamValueMessage
} from './messages.js'

export interface MockScenario {
  initialFrames: Uint8Array[]
  respondToOutbound: (frame: Uint8Array) => Uint8Array[]
  /**
   * Wire the scenario into a transport's dynamic-frame channel. When the
   * caller passes `dynamicCadenceMs` to `createArduCopterMockScenario`, the
   * returned scenario simulates slow real-vehicle behavior — battery sag, a
   * short RC link blip, and a one-shot EKF action notice — by emitting
   * SYS_STATUS / RC_CHANNELS / STATUSTEXT frames over time. Tests that omit
   * `dynamicCadenceMs` (the default) get a no-op emitter, so the mock stays
   * byte-for-byte equivalent to a purely static scenario.
   */
  attachDynamicEmitter: (emit: (frame: Uint8Array) => void) => () => void
}

export interface MockScenarioOptions {
  /**
   * How often the in-process state machine should tick, in milliseconds.
   * Each tick may sag the battery, blip the RC link, or fire the EKF
   * notice. Leave undefined (the default) to disable the state machine
   * entirely — the scenario then behaves as a purely static
   * mock. Demo runtimes typically pass 5000–10000.
   */
  dynamicCadenceMs?: number
  /**
   * How often to emit the guided-setup motion stream (ATTITUDE + RC_CHANNELS),
   * in milliseconds. Leave undefined (the default) and the mock emits attitude
   * and stick positions only as static one-shots, exactly as before.
   *
   * The demo needs this because the guided-setup exercises are driven ENTIRELY
   * by live motion: the orientation check waits for pitch <= -12 deg then roll
   * >= +12 deg, RC mapping waits for one channel at a time to move off its
   * baseline, and the stick-range exercise waits for each axis to reach both
   * ends of travel. Against a fixed level attitude and fixed stick positions
   * none of them can ever complete, which left guided setup unable to progress
   * past the Airframe step in demo mode.
   *
   * This is deliberately separate from `dynamicCadenceMs`: that cadence is the
   * slow scenario-event tick (~7 s in the demo), far too slow to drive an
   * exercise, and the existing state-machine tests depend on its exact framing.
   * Demo runtimes typically pass 250.
   */
  guidedMotionCadenceMs?: number
  /**
   * Clock override for deterministic tests. Defaults to `Date.now`.
   */
  now?: () => number
  /**
   * Override or remove individual parameters in the static baseline. Useful
   * for exercising vehicle states the default mock doesn't cover — e.g.
   * `{ BATT_MONITOR: 0 }` to drive the "no battery monitor" Failsafe path.
   * Setting a value to `null` removes the parameter from the mock,
   * mirroring ArduPilot's behaviour of not registering library params when
   * their owning subsystem is disabled.
   */
  parameterOverrides?: Record<string, number | null>
  /**
   * Mirror what a real autopilot keeps streaming AFTER a calibration ends.
   * Off by default so demo/e2e traffic is unchanged; the guided-action engine
   * tests turn it on to prove the runtime ignores this aftermath:
   *
   *  - Compass: ArduPilot sends a MAG_CAL_REPORT for every calibrator in a
   *    terminal state on each EXTRA3 tick until something stop()s it, and
   *    the autosave path never does — so the previous run's SUCCESS report
   *    keeps arriving, including once more BEFORE the next
   *    DO_START_MAG_CAL is acknowledged (the restart is applied by the
   *    calibrator thread after the ack is queued).
   *  - Accelerometer: once any cal has finished, AP_AccelCal re-sends the
   *    SUCCESS / FAILED sentinel ACCELCAL_VEHICLE_POS every second for the
   *    rest of the boot.
   *
   * The mock has no clock of its own for these, so it rides the GCS 1 Hz
   * HEARTBEAT the session emits: each outbound heartbeat answers with the
   * stale report / sentinel.
   */
  calibrationAftermath?: boolean
}

type ParameterState = Record<string, number>

const mockParameters: ParameterState = {
  FRAME_CLASS: 1,
  FRAME_TYPE: 1,
  // Gimbal / Mount (MNT1) — a real FC reports these whenever AP_Mount is
  // compiled in; seeded so the demo surfaces the full Gimbal/Mount config
  // section (single mount; MNT2_* metadata also ships for real hardware).
  MNT1_TYPE: 0,
  MNT1_DEFLT_MODE: 3,
  MNT1_RC_RATE: 0,
  MNT1_PITCH_MIN: -90,
  MNT1_PITCH_MAX: 0,
  MNT1_ROLL_MIN: -30,
  MNT1_ROLL_MAX: 30,
  MNT1_YAW_MIN: -180,
  MNT1_YAW_MAX: 180,
  MNT1_RETRACT_X: 0,
  MNT1_RETRACT_Y: 0,
  MNT1_RETRACT_Z: 0,
  MNT1_NEUTRAL_X: 0,
  MNT1_NEUTRAL_Y: 0,
  MNT1_NEUTRAL_Z: 0,
  MNT1_LEAD_RLL: 0,
  MNT1_LEAD_PTCH: 0,
  MNT1_OPTIONS: 0,
  MNT1_SYSID_DFLT: 0,
  // Rangefinder / Lidar (RNGFND1) — seeded so the demo surfaces the
  // Rangefinder/Lidar config section (downward-facing, disabled by default).
  // The analog/PWM knobs are seeded too so they reveal when TYPE is changed.
  // Downward rangefinder (MAVLink type, orientation Down) so the demo exercises
  // the rangefinder-gated surfaces — including the Expert-only Baro Thrust (VALT)
  // calibration card, which needs RNGFND1_TYPE > 0 to render.
  RNGFND1_TYPE: 100,
  RNGFND1_ORIENT: 25,
  RNGFND1_MIN: 0.2,
  RNGFND1_MAX: 7,
  // Fork param (AP_BARO_THST_COMP_ENABLED build) so the VALT card shows its full
  // editor rather than the "firmware doesn't expose this" n/a state.
  BARO1_THST_SCALE: 0,
  // Hover learning. MOT_HOVER_LEARN is stock (AP_MotorsMulticopter.cpp, default
  // 2 = Learn and Save); ACC_ZBIAS_LEARN is fork-only and gates the two-flight
  // card, so the demo carries it to exercise that flow.
  // MOT_HOVER_LEARN's firmware default is 2 (HOVER_LEARN_AND_SAVE), which is
  // why the hover card keys its stage off the learned VALUES rather than this.
  MOT_HOVER_LEARN: 2,
  ACC_ZBIAS_LEARN: 0,
  // The learned Z-bias, fork-only (INS_ACC_VRFB_Z / per-instance ACC_VRFB_Z).
  // Zero means nothing learned yet.
  INS_ACC_VRFB_Z: 0,
  INS_ACC2_VRFB_Z: 0,
  // Per-IMU thermal-calibration enable (INS_TCALn_ENABLE) so the Expert-only TCAL
  // card renders its full (per-IMU state) surface in demo instead of the n/a
  // variant. 0 = thermal cal off (the default), matching a fresh board.
  INS_TCAL1_ENABLE: 0,
  INS_TCAL2_ENABLE: 0,
  INS_TCAL3_ENABLE: 0,
  // No INS_TCALn_TMIN / TMAX here, on purpose. ENABLE carries
  // AP_PARAM_FLAG_ENABLE and AP_Param hides the rest of a disabled group
  // (_hide_disabled_groups defaults true), so a real board with thermal cal
  // off does not report them. The demo used to, which is how the card's
  // "stage the target as a draft" path looked fine here and dropped the target
  // on a real vehicle. A PARAM_SET by name still lands (AP_Param::find ignores
  // the hiding), as it does below.
  // Baro temperature calibration (AP_TempCalibration, a Copter g2 subgroup) —
  // a DIFFERENT family from the per-IMU INS_TCALn_* above. At the firmware's
  // own defaults for a board that has never learned: off, no range, no
  // exponent. TCAL_TEMP_MIN/MAX/BARO_EXP are @ReadOnly — the learn writes them.
  // ArduCopter's return altitude at the firmware default: 1500 cm = 15 m
  // (ArduCopter/config.h RTL_ALT_M_DEFAULT). Deliberately BELOW the guided
  // failsafe step's 20 m bar — that step exists to catch this default going
  // unexamined, and a demo that omitted the parameter entirely could not show
  // the check working at all.
  RTL_ALT: 1500,
  TCAL_ENABLED: 0,
  TCAL_TEMP_MIN: 0,
  TCAL_TEMP_MAX: 0,
  TCAL_BARO_EXP: 0,
  RNGFND1_GNDCLR: 0.1,
  RNGFND1_ADDR: 0,
  RNGFND1_POS_X: 0,
  RNGFND1_POS_Y: 0,
  RNGFND1_POS_Z: 0,
  RNGFND1_PIN: -1,
  RNGFND1_FUNCTION: 0,
  RNGFND1_SCALING: 3,
  RNGFND1_OFFSET: 0,
  RNGFND1_RMETRIC: 1,
  RNGFND1_STOP_PIN: -1,
  RNGFND1_PWRRNG: 0,
  // Optical flow, seeded CONFIGURED BUT DELIBERATELY SILENT: FLOW_TYPE is
  // non-zero so the Status & Info flow card renders, but the mock never emits
  // an OPTICAL_FLOW message, so the card sits in the "no data received" state.
  //
  // That state is the load-bearing one. A field report on this feature was an
  // operator with a DroneCAN flow sensor they had hand-soldered (no room for
  // the connector) with the wires crossed: the sensor was configured, no data
  // arrived, and the card saying so is what told them the solder job was wrong
  // instead of sending them to Mission Planner or the logs. The happy path is
  // covered by the rangefinder card, which the mock does stream.
  //
  // 6 = DroneCAN (AP_OpticalFlow.h Type::UAVCAN, i.e. HereFlow) — matching
  // that report, and specifically exercising the CAN-attached variant rather
  // than a directly-wired one.
  FLOW_TYPE: 6,
  // The rest of the FLOW_ family, seeded at ArduPilot defaults so the Servos ▸
  // Peripherals "Optical Flow" config section renders populated rather than as a
  // lone Type dropdown. Defaults read from AP_OpticalFlow.cpp var_info[]
  // (all zero). FLOW_OPTIONS and FLOW_HGT_OVR are DELIBERATELY absent: OPTIONS
  // is 4.7-only and this mock reports 4.6.0 (flightSwVersion 0x040600ff), and
  // HGT_OVR is AP_PARAM_FRAME_ROVER so a Copter never reports it. Both are
  // curated in the catalog and must stay invisible here — that is the proof the
  // "render only what the FC reports" gating works.
  FLOW_FXSCALER: 0,
  FLOW_FYSCALER: 0,
  FLOW_ORIENT_YAW: 0,
  FLOW_POS_X: 0,
  FLOW_POS_Y: 0,
  FLOW_POS_Z: 0,
  FLOW_ADDR: 0,
  // External vision (VISO_*) — seeded so the demo surfaces the External Vision
  // tab on Peripherals. Type = MAVLink (1), camera forward, at the origin.
  VISO_TYPE: 1,
  VISO_POS_X: 0,
  VISO_POS_Y: 0,
  VISO_POS_Z: 0,
  VISO_ORIENT: 0,
  VISO_SCALE: 1,
  VISO_DELAY_MS: 10,
  VISO_VEL_M_NSE: 0.1,
  VISO_POS_M_NSE: 0.2,
  VISO_YAW_M_NSE: 0.2,
  VISO_QUAL_MIN: 0,
  // EKF3 source sets — primary uses GPS, secondary uses ExternalNav, tertiary
  // defaults off. Seeded so the EKF3 Source Sets card renders in the demo.
  EK3_SRC1_POSXY: 3,
  EK3_SRC1_VELXY: 3,
  EK3_SRC1_POSZ: 1,
  EK3_SRC1_VELZ: 3,
  EK3_SRC1_YAW: 1,
  EK3_SRC2_POSXY: 6,
  EK3_SRC2_VELXY: 6,
  EK3_SRC2_POSZ: 6,
  EK3_SRC2_VELZ: 6,
  EK3_SRC2_YAW: 6,
  EK3_SRC3_POSXY: 0,
  EK3_SRC3_VELXY: 0,
  EK3_SRC3_POSZ: 1,
  EK3_SRC3_VELZ: 0,
  EK3_SRC3_YAW: 0,
  EK3_SRC_OPTIONS: 0,
  // Relays (RELAY1/RELAY2) — seeded so the demo surfaces the Relays tab
  // populated: relay 1 is a plain operator relay on an AUX pin (default off),
  // relay 2 is mapped to the camera shutter. Metadata ships RELAY1..RELAY6.
  RELAY1_FUNCTION: 1,
  RELAY1_PIN: 50,
  RELAY1_DEFAULT: 0,
  RELAY1_INVERTED: 0,
  RELAY2_FUNCTION: 4,
  RELAY2_PIN: 51,
  RELAY2_DEFAULT: 0,
  RELAY2_INVERTED: 0,
  // RCn_OPTION aux-function assignments (all 16 channels). Default 0 (Do Nothing);
  // the Relays tab "RC Channel" control binds a relay by writing one of these.
  RC1_OPTION: 0,
  RC2_OPTION: 0,
  RC3_OPTION: 0,
  RC4_OPTION: 0,
  RC5_OPTION: 0,
  RC6_OPTION: 0,
  RC7_OPTION: 0,
  RC8_OPTION: 0,
  RC9_OPTION: 0,
  RC10_OPTION: 0,
  RC11_OPTION: 0,
  RC12_OPTION: 0,
  RC13_OPTION: 0,
  RC14_OPTION: 0,
  RC15_OPTION: 0,
  RC16_OPTION: 0,
  AHRS_ORIENTATION: 0,
  // Config-tab fields a real FC always reports — included so the demo Config
  // surface is complete (no "— (not reported)" rows).
  AHRS_TRIM_X: 0.0032,
  AHRS_TRIM_Y: -0.0018,
  AHRS_TRIM_Z: 0,
  SYSID_THISMAV: 1,
  SYSID_MYGCS: 255,
  BRD_BOOT_DELAY: 0,
  GPS_GNSS_MODE: 0,
  CAM_TRIGG_TYPE: 0,
  CAM_DURATION: 10,
  CAM_AUTO_ONLY: 0,
  CAM_SERVO_ON: 1300,
  CAM_SERVO_OFF: 1100,
  COMPASS_ENABLE: 1,
  COMPASS_USE: 1,
  COMPASS_USE2: 0,
  COMPASS_USE3: 0,
  COMPASS_AUTODEC: 1,
  COMPASS_EXTERNAL: 1,
  COMPASS_ORIENT: 0,
  COMPASS_AUTO_ROT: 2,
  COMPASS_DISBLMSK: 0,
  // The compass order (AP_Compass.cpp): an external AK09916 on I2C bus 1 at
  // 0x0C first (devid 592905), the board's IST8310 on I2C bus 0 at 0x0E second
  // (658945), the third slot free. DEV_IDn mirrors PRIOn after a boot;
  // DEV_ID4..8 are compasses found with no slot left (none here).
  COMPASS_PRIO1_ID: 592905,
  COMPASS_PRIO2_ID: 658945,
  COMPASS_PRIO3_ID: 0,
  COMPASS_DEV_ID: 592905,
  COMPASS_DEV_ID2: 658945,
  COMPASS_DEV_ID3: 0,
  COMPASS_DEV_ID4: 0,
  COMPASS_DEV_ID5: 0,
  COMPASS_DEV_ID6: 0,
  COMPASS_DEV_ID7: 0,
  COMPASS_DEV_ID8: 0,
  COMPASS_EXTERN2: 0,
  COMPASS_EXTERN3: 0,
  COMPASS_ORIENT2: 0,
  COMPASS_ORIENT3: 0,
  COMPASS_OFS_X: -12.5,
  COMPASS_OFS_Y: 33.1,
  COMPASS_OFS_Z: -8,
  COMPASS_OFS2_X: 0,
  COMPASS_OFS2_Y: 0,
  COMPASS_OFS2_Z: 0,
  COMPASS_OFS3_X: 0,
  COMPASS_OFS3_Y: 0,
  COMPASS_OFS3_Z: 0,
  SERIAL0_PROTOCOL: 2,
  SERIAL0_BAUD: 115,
  SERIAL1_PROTOCOL: 23,
  SERIAL1_BAUD: 420,
  SERIAL1_OPTIONS: 0,
  BRD_SER1_RTSCTS: 0,
  SERIAL2_PROTOCOL: 2,
  SERIAL2_BAUD: 57,
  SERIAL2_OPTIONS: 0,
  BRD_SER2_RTSCTS: 2,
  SERIAL3_PROTOCOL: 5,
  SERIAL3_BAUD: 115,
  SERIAL3_OPTIONS: 0,
  BRD_SER3_RTSCTS: 0,
  SERIAL4_PROTOCOL: -1,
  SERIAL4_BAUD: 57,
  SERIAL4_OPTIONS: 0,
  BRD_SER4_RTSCTS: 0,
  SERIAL5_PROTOCOL: 37,
  SERIAL5_BAUD: 115,
  SERIAL5_OPTIONS: 1,
  BRD_SER5_RTSCTS: 0,
  SERIAL6_PROTOCOL: 42,
  SERIAL6_BAUD: 115,
  SERIAL6_OPTIONS: 0,
  BRD_SER6_RTSCTS: 0,
  SERIAL7_PROTOCOL: -1,
  SERIAL7_BAUD: 57,
  SERIAL7_OPTIONS: 0,
  SERIAL8_PROTOCOL: 16,
  SERIAL8_BAUD: 115,
  SERIAL8_OPTIONS: 0,
  // AP_SerialManager transparent passthru bridge (SERIAL_PASS*). Present so the
  // Expert-only ELRS Flash tab is gated on (SERIAL_PASS2) and can target the
  // RCIN receiver on Serial1 above. PASS2 defaults to -1 (bridge disabled).
  SERIAL_PASS1: 0,
  SERIAL_PASS2: -1,
  SERIAL_PASSTIMO: 15,
  // AP_Networking (NET_*) — a native-Ethernet demo config so the Expert-only
  // Networking view is populated. NET_ENABLE present = the FC supports networking.
  NET_ENABLE: 1,
  NET_DHCP: 0,
  NET_IPADDR0: 192,
  NET_IPADDR1: 168,
  NET_IPADDR2: 144,
  NET_IPADDR3: 14,
  NET_NETMASK: 24,
  NET_GWADDR0: 192,
  NET_GWADDR1: 168,
  NET_GWADDR2: 144,
  NET_GWADDR3: 1,
  NET_MACADDR0: 194,
  NET_MACADDR1: 175,
  NET_MACADDR2: 81,
  NET_MACADDR3: 3,
  NET_MACADDR4: 207,
  NET_MACADDR5: 70,
  NET_OPTIONS: 0,
  NET_P1_TYPE: 1,
  NET_P1_PROTOCOL: 2,
  NET_P1_IP0: 192,
  NET_P1_IP1: 168,
  NET_P1_IP2: 144,
  NET_P1_IP3: 255,
  NET_P1_PORT: 14550,
  NET_P2_TYPE: 0,
  NET_P3_TYPE: 0,
  NET_P4_TYPE: 0,
  GPS_TYPE: 9,
  GPS_TYPE2: 0,
  // DroneCAN GPS selected (GPS_TYPE=9) but the CAN bus is still off — the state
  // the CAN tab's "enable CAN bus" prompt is built for.
  CAN_P1_DRIVER: 0,
  CAN_D1_PROTOCOL: 0,
  GPS_AUTO_CONFIG: 1,
  GPS_AUTO_SWITCH: 0,
  GPS_PRIMARY: 0,
  GPS_RATE_MS: 200,
  OSD_TYPE: 5,
  OSD_CHAN: 8,
  OSD_SW_METHOD: 2,
  // Fork "OSD message cleanliness" params (sfd-osd-msg): abbreviate the MESSAGE
  // panel + per-screen severity filter (OSD1_MSG_LVL below, mirrored to 2-4).
  // Present here so the demo shows the detection-gated Message-panel controls.
  OSD_MSG_ABBR: 1,
  OSD_MSG_STYLE: 1, // blink/invert emphasis by severity (analog primary target)
  OSD_MSG_CAT: 0, // category allow-list bitmask; 0 = show all categories
  MSP_OPTIONS: 4,
  MSP_OSD_NCELLS: 0,
  VTX_ENABLE: 1,
  VTX_FREQ: 5800,
  VTX_POWER: 200,
  VTX_MAX_POWER: 800,
  VTX_OPTIONS: 0,
  // Allowed control transports (VTX_TYPES bitmask) — all four here so the demo
  // shows the new field: CRSF(1)|SmartAudio(2)|Tramp(4)|MSP(8) = 15.
  VTX_TYPES: 15,
  BATT_MONITOR: 4,
  BATT_VOLT_MULT: 12.02,
  BATT_AMP_PERVLT: 17,
  BATT_CAPACITY: 1300,
  BATT_ARM_VOLT: 13.8,
  BATT_ARM_MAH: 0,
  DISARM_DELAY: 10,
  BATT_FS_VOLTSRC: 1,
  BATT_LOW_VOLT: 14.4,
  BATT_LOW_MAH: 300,
  BATT_LOW_TIMER: 10,
  BATT_FS_LOW_ACT: 2,
  // Geofence, at ArduCopter's own defaults (AC_Fence.cpp): TYPE 7 is
  // ALT_MAX|CIRCLE|POLYGON (bits 1|2|4), ACTION 1 is RTL-or-Land, and the
  // boundaries are AC_FENCE_{ALT_MAX,ALT_MIN,CIRCLE_RADIUS,MARGIN}_DEFAULT.
  // A real Copter reports these whether or not the fence is enabled, so the
  // demo has to as well for the Failsafe tab's fence controls to appear.
  FENCE_ENABLE: 0,
  FENCE_TYPE: 7,
  FENCE_ACTION: 1,
  FENCE_ALT_MAX: 100,
  FENCE_ALT_MIN: -10,
  FENCE_RADIUS: 300,
  FENCE_MARGIN: 2,
  FENCE_AUTOENABLE: 0,
  BATT_CRT_VOLT: 13.8,
  BATT_CRT_MAH: 150,
  BATT_FS_CRT_ACT: 1,
  // Real ArduPilot params are float32; widened to a JS double, 0.15 becomes
  // 0.15000000596046448. Seed that exact value so the demo mirrors what a
  // real FC reports and exercises the Tuning tab's value rounding.
  ATC_INPUT_TC: 0.15000000596046448,
  ANGLE_MAX: 4500,
  PILOT_Y_RATE: 180,
  PILOT_Y_EXPO: 0.2,
  // Pilot-section feel params (Alt Hold + Loiter) so the demo shows the grouped
  // surface. Pre-SI-rename names (this mock represents a 4.5/4.6-era FC).
  PILOT_SPEED_UP: 250,
  PILOT_SPEED_DN: 150,
  PILOT_ACCEL_Z: 250,
  PILOT_THR_FILT: 0,
  THR_DZ: 100,
  PILOT_TKOFF_ALT: 0,
  LOIT_SPEED: 1250,
  LOIT_ACC_MAX: 500,
  LOIT_ANG_MAX: 0,
  LOIT_BRK_ACCEL: 250,
  LOIT_BRK_DELAY: 1,
  LOIT_BRK_JERK: 500,
  ATC_ACCEL_R_MAX: 140900,
  ATC_ACCEL_P_MAX: 140900,
  ATC_ACCEL_Y_MAX: 29300,
  FLTMODE_CH: 7,
  // ArduCopter defaults (Parameters.cpp): trainer Leveling and Limited, no options.
  ACRO_TRAINER: 2,
  ACRO_OPTIONS: 0,
  FLTMODE1: 0,
  FLTMODE2: 5,
  FLTMODE3: 6,
  FLTMODE4: 2,
  FLTMODE5: 16,
  FLTMODE6: 9,
  FS_THR_ENABLE: 1,
  FS_THR_VALUE: 975,
  RC_FS_TIMEOUT: 0.5,
  FS_OPTIONS: 0,
  // Lifetime counters so the Status & Info statistics panel reads like a
  // used airframe: ~110 h total / 24 h flight / 142 boots (STAT_RUNTIME and
  // STAT_FLTTIME are in seconds).
  STAT_RUNTIME: 396000,
  STAT_FLTTIME: 86400,
  STAT_BOOTCNT: 142,
  ARMING_CHECK: 1,
  ARMING_REQUIRE: 1,
  ARMING_RUDDER: 2,
  SCHED_LOOP_RATE: 400,
  INS_GYRO_RATE: 0,
  INS_FAST_SAMPLE: 1,
  // RC protocol allow-list — renders the RC-protocol bitmask with its new
  // metadata (checkbox grid) in the demo. RC_PROTOCOLS=512 = CRSF only.
  // NOTE: FSTRATE_* is deliberately NOT streamed here — the Config "Fast loop
  // rate" card is build-gated on FSTRATE_ENABLE, and an e2e verifies it stays
  // hidden (graceful degradation) when a build omits it (e.g. RADIX 2 HD).
  RC_PROTOCOLS: 512,
  // AP_RC_Logic engine (RCL_*) — present here so the demo Copter shows the REAL,
  // param-backed RC Mixer editor (RCL_ENABLE gate) with two example range terms:
  // ch5 -> ArmDisarm (153), ch6 -> LAND (18). Non-Copter demos omit RCL_* and
  // fall back to the preview scaffold.
  RCL_ENABLE: 1,
  RCL1_FUNC: 153,
  RCL1_OPT: 0,
  RCL1_SRC: 5,
  RCL1_MIN: 1700,
  RCL1_MAX: 2100,
  RCL2_FUNC: 18,
  RCL2_OPT: 0,
  RCL2_SRC: 6,
  RCL2_MIN: 1500,
  RCL2_MAX: 1900,
  // AP_Scripting (SCR_*) — present here so the Expert-only Lua Scripts tab is
  // visible and shows the "scripting enabled" state. SCR_ENABLE present = the
  // build has the Lua VM; the /APM/scripts listing is seeded in the mock FTP map.
  SCR_ENABLE: 1,
  SCR_HEAP_SIZE: 102400,
  INS_USE: 1,
  INS_USE2: 1,
  INS_USE3: 1,
  INS_ACC_ID: 2621706,
  INS_ACCOFFS_X: 0.12,
  INS_ACCOFFS_Y: -0.08,
  INS_ACCOFFS_Z: 0.35,
  INS_ACCSCAL_X: 1.001,
  INS_ACCSCAL_Y: 0.999,
  INS_ACCSCAL_Z: 1.002,
  INS_ACC2_ID: 2621962,
  INS_ACC2OFFS_X: 0.05,
  INS_ACC2OFFS_Y: -0.03,
  INS_ACC2OFFS_Z: 0.18,
  INS_ACC2SCAL_X: 1.0,
  INS_ACC2SCAL_Y: 1.001,
  INS_ACC2SCAL_Z: 0.998,
  INS_ACC3_ID: 0,
  EK3_IMU_MASK: 3,
  FS_GCS_ENABLE: 1,
  FS_EKF_ACTION: 1,
  FS_EKF_THRESH: 0.8,
  RCMAP_ROLL: 1,
  RCMAP_PITCH: 2,
  RCMAP_THROTTLE: 3,
  RCMAP_YAW: 4,
  RSSI_TYPE: 3,
  RSSI_CHANNEL: 8,
  RSSI_CHAN_LOW: 1000,
  RSSI_CHAN_HIGH: 2000,
  RC_SPEED: 150,
  RC_OPTIONS: 0,
  RC1_MIN: 1000,
  RC1_MAX: 2000,
  RC1_TRIM: 1500,
  RC1_REVERSED: 0,
  RC2_MIN: 1000,
  RC2_MAX: 2000,
  RC2_TRIM: 1500,
  // Mode-2 transmitters need RC2_REVERSED=1 for stick-back = pitch-up;
  // the demo seeds the "needs to be flipped" state (0) so the Receiver
  // tab's Channel Direction card looks the same as a fresh real FC and
  // the recommended-default hint has something to flag.
  RC2_REVERSED: 0,
  RC3_MIN: 1000,
  RC3_MAX: 2000,
  RC3_TRIM: 1500,
  RC3_REVERSED: 0,
  RC4_MIN: 1000,
  RC4_MAX: 2000,
  RC4_TRIM: 1500,
  RC4_REVERSED: 0,
  // A real ArduPilot reports MIN/MAX/TRIM/REVERSED for all sixteen input
  // channels, so the demo does too: every Receiver channel row carries its
  // reverse box and endpoints, not only the four sticks.
  RC5_MIN: 1000,
  RC5_MAX: 2000,
  RC5_TRIM: 1500,
  RC5_REVERSED: 0,
  RC6_MIN: 1000,
  RC6_MAX: 2000,
  RC6_TRIM: 1500,
  RC6_REVERSED: 0,
  RC7_MIN: 1000,
  RC7_MAX: 2000,
  RC7_TRIM: 1500,
  RC7_REVERSED: 0,
  RC8_MIN: 1000,
  RC8_MAX: 2000,
  RC8_TRIM: 1500,
  RC8_REVERSED: 0,
  RC9_MIN: 1000,
  RC9_MAX: 2000,
  RC9_TRIM: 1500,
  RC9_REVERSED: 0,
  RC10_MIN: 1000,
  RC10_MAX: 2000,
  RC10_TRIM: 1500,
  RC10_REVERSED: 0,
  RC11_MIN: 1000,
  RC11_MAX: 2000,
  RC11_TRIM: 1500,
  RC11_REVERSED: 0,
  RC12_MIN: 1000,
  RC12_MAX: 2000,
  RC12_TRIM: 1500,
  RC12_REVERSED: 0,
  RC13_MIN: 1000,
  RC13_MAX: 2000,
  RC13_TRIM: 1500,
  RC13_REVERSED: 0,
  RC14_MIN: 1000,
  RC14_MAX: 2000,
  RC14_TRIM: 1500,
  RC14_REVERSED: 0,
  RC15_MIN: 1000,
  RC15_MAX: 2000,
  RC15_TRIM: 1500,
  RC15_REVERSED: 0,
  RC16_MIN: 1000,
  RC16_MAX: 2000,
  RC16_TRIM: 1500,
  RC16_REVERSED: 0,
  ACRO_RP_RATE: 360,
  ACRO_Y_RATE: 240,
  ACRO_RP_EXPO: 0.35,
  ACRO_Y_EXPO: 0.2,
  // Angle-controller P, one per axis (AC_AttitudeControl defaults). The
  // Stabilize column of the PID tab: without these the demo showed the rate
  // gains with an empty outer loop above them.
  ATC_ANG_RLL_P: 4.5,
  ATC_ANG_PIT_P: 4.5,
  ATC_ANG_YAW_P: 4.5,
  ATC_RAT_RLL_P: 0.1,
  ATC_RAT_RLL_I: 0.135,
  ATC_RAT_RLL_D: 0.0027,
  ATC_RAT_RLL_FF: 0,
  ATC_RAT_RLL_D_FF: 0,
  ATC_RAT_RLL_IMAX: 0.5,
  ATC_RAT_RLL_PDMX: 0,
  ATC_RAT_RLL_SMAX: 0,
  ATC_RAT_PIT_P: 0.1,
  ATC_RAT_PIT_I: 0.135,
  ATC_RAT_PIT_D: 0.0027,
  ATC_RAT_PIT_FF: 0,
  ATC_RAT_PIT_D_FF: 0,
  ATC_RAT_PIT_IMAX: 0.5,
  ATC_RAT_PIT_PDMX: 0,
  ATC_RAT_PIT_SMAX: 0,
  ATC_RAT_YAW_P: 0.18,
  ATC_RAT_YAW_I: 0.018,
  ATC_RAT_YAW_D: 0,
  ATC_RAT_YAW_FF: 0,
  ATC_RAT_YAW_D_FF: 0,
  ATC_RAT_YAW_IMAX: 0.5,
  ATC_RAT_YAW_PDMX: 0,
  ATC_RAT_YAW_SMAX: 0,
  // AUTOTUNE_* config family at ArduPilot AC_AutoTune_Multi defaults so the
  // demo Copter populates the curated AutoTune surface (verbatim from
  // libraries/AC_AutoTune/AC_AutoTune_Multi.cpp var_info[]).
  AUTOTUNE_AXES: 7,
  AUTOTUNE_AGGR: 0.075,
  ATC_THR_MIX_MAX: 0.5,
  AUTOTUNE_MIN_D: 0.0005,
  AUTOTUNE_GMBK: 0.25,
  // Gyro/accel filters and the harmonic notch. Without these the Filter
  // Editor rendered only its middle section in demo mode, so no test could
  // reach the notch -- the part with the enum, the bitmask and the two
  // documented suggestions. Values are a plausible 5" build: notch off, so
  // the "REF of zero disables tracking" path is reachable by enabling it.
  INS_GYRO_FILTER: 40,
  INS_ACCEL_FILTER: 10,
  // AP_Filter's standalone filter bank (Filter/AP_Filter.cpp). Two slots
  // configured and one free, so the Filters page has a bank to show and the
  // axis index lists have something to name.
  FILT1_TYPE: 1,
  FILT1_NOTCH_FREQ: 80,
  FILT1_NOTCH_Q: 2,
  FILT1_NOTCH_ATT: 40,
  FILT2_TYPE: 1,
  FILT2_NOTCH_FREQ: 160,
  FILT2_NOTCH_Q: 2,
  FILT2_NOTCH_ATT: 40,
  FILT3_TYPE: 0,
  ATC_RAT_RLL_NTF: 0,
  ATC_RAT_RLL_NEF: 0,
  ATC_RAT_PIT_NTF: 0,
  ATC_RAT_PIT_NEF: 0,
  ATC_RAT_YAW_NTF: 1,
  ATC_RAT_YAW_NEF: 0,
  INS_HNTCH_ENABLE: 0,
  INS_HNTCH_MODE: 1,
  INS_HNTCH_REF: 0,
  INS_HNTCH_FREQ: 80,
  INS_HNTCH_BW: 40,
  INS_HNTCH_ATT: 40,
  INS_HNTCH_HMNCS: 3,
  INS_HNTCH_OPTS: 0,
  INS_HNTCH_FM_RAT: 1,
  // The SECOND harmonic notch. ArduPilot ships two (harmonic_notches[0] and
  // [1], AP_InertialSensor.cpp AP_SUBGROUPINFO "_HNTC2_") and a board reports
  // both, so a demo vehicle carrying only the first is not shaped like any
  // real copter -- and it made the Tuning ▸ Filters notch-2 group untestable.
  // The VTX user power table, which moved out of @VTX/vtxtable.dat into
  // parameters: -1 unused, 0 pit mode, otherwise milliwatts.
  VTX_PWRTBL_EN: 1,
  VTX_PWRTBL1: 0,
  VTX_PWRTBL2: 25,
  VTX_PWRTBL3: 200,
  VTX_PWRTBL4: 500,
  VTX_PWRTBL5: 800,
  VTX_PWRTBL6: -1,
  INS_HNTC2_ENABLE: 0,
  INS_HNTC2_MODE: 1,
  INS_HNTC2_REF: 0,
  INS_HNTC2_FREQ: 80,
  INS_HNTC2_BW: 40,
  INS_HNTC2_ATT: 40,
  INS_HNTC2_HMNCS: 3,
  INS_HNTC2_OPTS: 0,
  INS_HNTC2_FM_RAT: 1,
  MOT_THST_HOVER: 0.35,
  // Vertical acceleration controller, 4.6 names (the demo reports 4.6.0).
  PSC_ACCZ_P: 0.5,
  PSC_ACCZ_I: 1,
  ATC_RAT_RLL_FLTT: 35,
  ATC_RAT_RLL_FLTE: 0,
  ATC_RAT_RLL_FLTD: 35,
  ATC_RAT_PIT_FLTT: 35,
  ATC_RAT_PIT_FLTE: 0,
  ATC_RAT_PIT_FLTD: 35,
  ATC_RAT_YAW_FLTT: 35,
  ATC_RAT_YAW_FLTE: 2,
  ATC_RAT_YAW_FLTD: 0,
  MOT_PWM_TYPE: 5,
  ESC_CALIBRATION: 0,
  SERVO_DSHOT_RATE: 0,
  SERVO_DSHOT_ESC: 1,
  SERVO_BLH_AUTO: 0,
  SERVO_BLH_BDMASK: 0,
  SERVO_BLH_RVMASK: 0,
  SERVO_BLH_POLES: 14,
  MOT_PWM_MIN: 1000,
  MOT_PWM_MAX: 2000,
  MOT_SPIN_ARM: 0.08,
  MOT_SPIN_MIN: 0.12,
  MOT_SPIN_MAX: 0.95,
  NTF_LED_TYPES: 256,
  NTF_LED_LEN: 8,
  NTF_LED_BRIGHT: 2,
  NTF_LED_OVERRIDE: 0,
  NTF_BUZZ_TYPES: 1,
  NTF_BUZZ_VOLUME: 60,
  LOG_BACKEND_TYPE: 1,
  LOG_BITMASK: 0xFFFB,
  LOG_FILE_DSRMROT: 1,
  LOG_FILE_MB_FREE: 500,
  LOG_REPLAY: 0,
  LOG_DISARMED: 0,
  INS_LOG_BAT_CNT: 1024,
  INS_LOG_BAT_MASK: 0,
  INS_LOG_BAT_OPT: 0,
  INS_LOG_BAT_LGIN: 20,
  INS_LOG_BAT_LGCT: 32,
  // Per-screen "Screen Options" (mirrored to OSD2-4 below). Seed sensible
  // ArduPilot defaults so the demo's OSD Screen Options panel is populated.
  OSD1_ENABLE: 1,
  OSD1_MSG_LVL: 4, // Warning — mirrored to OSD2-4 by the loop below
  OSD1_TXT_RES: 0,
  OSD1_FONT: 0,
  OSD1_CHAN_MIN: 900,
  OSD1_CHAN_MAX: 2100,
  OSD1_ESC_IDX: 0,
  // OSD1_*_EN/X/Y seed a sensible default layout for the
  // preview HUD (five visible elements: battery, RSSI, altitude, current,
  // heading; throttle, ground speed, horizon disabled). The 30 entries here
  // make the OSD preview render straight from the catalog in demo mode.
  OSD1_BAT_VOLT_EN: 1,
  OSD1_BAT_VOLT_X: 1,
  OSD1_BAT_VOLT_Y: 14,
  OSD1_RSSI_EN: 1,
  OSD1_RSSI_X: 24,
  OSD1_RSSI_Y: 14,
  OSD1_ALTITUDE_EN: 1,
  OSD1_ALTITUDE_X: 1,
  OSD1_ALTITUDE_Y: 7,
  OSD1_THROTTLE_EN: 0,
  OSD1_THROTTLE_X: 1,
  OSD1_THROTTLE_Y: 12,
  OSD1_CURRENT_EN: 1,
  OSD1_CURRENT_X: 23,
  OSD1_CURRENT_Y: 13,
  OSD1_HEADING_EN: 1,
  OSD1_HEADING_X: 23,
  OSD1_HEADING_Y: 7,
  OSD1_GSPEED_EN: 0,
  OSD1_GSPEED_X: 1,
  OSD1_GSPEED_Y: 12,
  OSD1_HOME_EN: 0,
  OSD1_HOME_X: 12,
  OSD1_HOME_Y: 1,
  OSD1_HORIZON_EN: 0,
  OSD1_HORIZON_X: 12,
  OSD1_HORIZON_Y: 7,
  OSD1_FLTMODE_EN: 1,
  OSD1_FLTMODE_X: 12,
  OSD1_FLTMODE_Y: 0,
  // Full ArduPilot OSD element set (disabled by default) so the OSD
  // elements list shows every option a real FC would expose.
  OSD1_ACRVOLT_EN: 0,
  OSD1_ARMING_EN: 0,
  OSD1_ASPD1_EN: 0,
  OSD1_ASPD2_EN: 0,
  OSD1_ASPEED_EN: 0,
  OSD1_ATEMP_EN: 0,
  OSD1_AVGCELLV_EN: 0,
  OSD1_BAT2USED_EN: 0,
  OSD1_BAT2_VLT_EN: 0,
  OSD1_BATTBAR_EN: 0,
  OSD1_BATUSED_EN: 0,
  OSD1_BTEMP_EN: 0,
  OSD1_CALLSIGN_EN: 0,
  OSD1_CELLVOLT_EN: 0,
  OSD1_CLIMBEFF_EN: 0,
  OSD1_CLK_EN: 0,
  OSD1_COMPASS_EN: 0,
  OSD1_CRSSHAIR_EN: 0,
  OSD1_CURRENT2_EN: 0,
  OSD1_DIST_EN: 0,
  OSD1_EFF_EN: 0,
  OSD1_ESCAMPS_EN: 0,
  OSD1_ESCRPM_EN: 0,
  OSD1_ESCTEMP_EN: 0,
  OSD1_FENCE_EN: 0,
  OSD1_FLTIME_EN: 0,
  OSD1_GPSLAT_EN: 0,
  OSD1_GPSLONG_EN: 0,
  OSD1_HDOP_EN: 0,
  OSD1_HOMEDIR_EN: 0,
  OSD1_HOMEDIST_EN: 0,
  OSD1_LINK_Q_EN: 0,
  OSD1_MESSAGE_EN: 0,
  OSD1_PITCH_EN: 0,
  OSD1_PLUSCODE_EN: 0,
  OSD1_POWER_EN: 0,
  OSD1_RC_ANT_EN: 0,
  OSD1_RC_LQ_EN: 0,
  OSD1_RC_PWR_EN: 0,
  OSD1_RC_SNR_EN: 0,
  OSD1_RESTVOLT_EN: 0,
  OSD1_RNGF_EN: 0,
  OSD1_ROLL_EN: 0,
  OSD1_RPM_EN: 0,
  OSD1_RSSIDBM_EN: 0,
  OSD1_SATS_EN: 0,
  OSD1_SIDEBARS_EN: 0,
  OSD1_STATS_EN: 0,
  OSD1_TEMP_EN: 0,
  OSD1_TER_HGT_EN: 0,
  OSD1_VSPEED_EN: 0,
  OSD1_VTX_PWR_EN: 0,
  OSD1_WAYPOINT_EN: 0,
  OSD1_WIND_EN: 0,
  OSD1_XTRACK_EN: 0,
  SERVO1_FUNCTION: 33,
  SERVO1_MIN: 1000,
  SERVO1_TRIM: 1500,
  SERVO1_MAX: 2000,
  SERVO2_FUNCTION: 34,
  SERVO2_MIN: 1000,
  SERVO2_TRIM: 1500,
  SERVO2_MAX: 2000,
  SERVO3_FUNCTION: 35,
  SERVO3_MIN: 1000,
  SERVO3_TRIM: 1500,
  SERVO3_MAX: 2000,
  SERVO4_FUNCTION: 36,
  SERVO4_MIN: 1000,
  SERVO4_TRIM: 1500,
  SERVO4_MAX: 2000,
  SERVO5_FUNCTION: 0,
  SERVO6_FUNCTION: 0,
  SERVO7_FUNCTION: 0,
  SERVO8_FUNCTION: 0,
  SERVO9_FUNCTION: 120,
  SERVO10_FUNCTION: 0,
  SERVO11_FUNCTION: 0,
  SERVO12_FUNCTION: 0,
  SERVO13_FUNCTION: 0,
  SERVO14_FUNCTION: 0,
  SERVO15_FUNCTION: 0,
  SERVO16_FUNCTION: 0
}

// Backfill OSD1 X/Y for every element that only has an _EN entry. On real
// hardware every OSD element exposes an X and Y cell (so it's positionable
// even while disabled); the curated block above only positions the ~10 default
// elements. Lay the rest out on cascading default cells so the demo matches a
// real FC — every element is positionable on every screen, not just toggleable.
{
  let backfillCol = 1
  let backfillRow = 1
  for (const key of Object.keys(mockParameters)) {
    const enMatch = /^OSD1_(.+)_EN$/.exec(key)
    if (!enMatch) {
      continue
    }
    const base = `OSD1_${enMatch[1]}`
    if (mockParameters[`${base}_X`] === undefined) {
      mockParameters[`${base}_X`] = backfillCol
      mockParameters[`${base}_Y`] = backfillRow
      backfillRow += 1
      if (backfillRow > 14) {
        backfillRow = 1
        backfillCol += 8
      }
    }
  }
}

// ArduPilot exposes four independent OSD screens (OSD1-4), each with the FULL
// element set. The mock hand-seeds OSD1's curated layout above; mirror every
// OSD1 param onto OSD2-4 so the Betaflight-style element x screen matrix has a
// real checkbox for every element on every screen, exactly like hardware (each
// extra screen starts fully disabled but addressable; X/Y copy OSD1's cell so
// any element enabled later lands somewhere sane). Frame delivery is paced by
// the demo transport, so the larger param set doesn't slow connect.
for (const key of Object.keys(mockParameters)) {
  const match = /^OSD1_(.+)$/.exec(key)
  if (!match) {
    continue
  }
  const suffix = match[1]
  for (const screen of [2, 3, 4]) {
    const target = `OSD${screen}_${suffix}`
    mockParameters[target] = suffix.endsWith('_EN') ? 0 : mockParameters[key]
  }
}
// Distinct per-screen enabled sets: OSD2 = a clean cinematic set, OSD3 = a
// nav-focused set, OSD4 = a power/return set.
mockParameters.OSD2_BAT_VOLT_EN = 1
mockParameters.OSD2_FLTMODE_EN = 1
mockParameters.OSD2_HORIZON_EN = 1
mockParameters.OSD3_RSSI_EN = 1
mockParameters.OSD3_ALTITUDE_EN = 1
mockParameters.OSD3_HEADING_EN = 1
mockParameters.OSD4_CURRENT_EN = 1
mockParameters.OSD4_GSPEED_EN = 1
mockParameters.OSD4_HOME_EN = 1

const mockAutopilotVersion: AutopilotVersionMessage = {
  type: 'AUTOPILOT_VERSION',
  // A realistic ArduPilot bitmask (MISSION_FLOAT|PARAM_FLOAT|MISSION_INT|
  // COMMAND_INT|PARAM_ENCODE_BYTEWISE|FTP|SET_ATTITUDE_TARGET = bits 0-6 =
  // 127) with bit 7 (SET_POSITION_TARGET_LOCAL_NED) clear, like a fixed-wing
  // Plane that does not advertise bit 128. A literal, not
  // MAV_PROTOCOL_CAPABILITY.FTP, so the ftpSupported derivation is exercised
  // against an independent value.
  capabilities: 0b1111111n,
  flightSwVersion: 0x040600ff,
  middlewareSwVersion: 0,
  osSwVersion: 0,
  boardVersion: 59 << 16,
  // ArduPilot's flight_custom_version is the ASCII first-8-chars of the
  // build's git SHA (fwversion().fw_hash_str). These bytes decode to the
  // printable string "abcd1234".
  flightCustomVersion: new Uint8Array([0x61, 0x62, 0x63, 0x64, 0x31, 0x32, 0x33, 0x34]),
  middlewareCustomVersion: new Uint8Array(8),
  osCustomVersion: new Uint8Array(8),
  vendorId: 0,
  productId: 0,
  uid: 0x0123456789abcdefn
}

// Real ArduPilot format, including the RXDRP / FE / OE / NE columns that
// UARTDriver::uart_info actually prints (AP_HAL_ChibiOS/UARTDriver.cpp). The
// previous fixture stopped at RXBD, so nothing that reads framing errors — the
// guided-setup ports evidence, most of all — could be exercised in demo mode
// or e2e at all. Every port is CLEAN here — the demo vehicle is a healthy one,
// and seeding a fault would make the guided flow's Ports step permanently
// incomplete for every test that walks past it. A test that wants a fault uses
// ?demoParamOverrides= to create one.
const mockUartsText = [
  'UARTV1',
  'SERIAL0 OTG1    TX =    120 RX =     18 TXBD=     0 RXBD=     0 RXDRP=       0 FE=0 OE=0 NE=0 FlowCtrl=0',
  'SERIAL1 UART7   TX =    802 RX =    155 TXBD=     0 RXBD=     0 RXDRP=       0 FE=0 OE=0 NE=0 FlowCtrl=0',
  'SERIAL2 UART5   TX*=     63 RX*=      0 TXBD=   128 RXBD=     0 RXDRP=       0 FE=0 OE=0 NE=0 FlowCtrl=0',
  'SERIAL3 USART1  TX =      0 RX =      0 TXBD=     0 RXBD=     0 RXDRP=       0 FE=0 OE=0 NE=0 FlowCtrl=0',
  'SERIAL4 UART8   TX =      0 RX =      0 TXBD=     0 RXBD=     0 RXDRP=       0 FE=0 OE=0 NE=0 FlowCtrl=0',
  'SERIAL5 USART2  TX =      0 RX =      0 TXBD=     0 RXBD=     0 RXDRP=       0 FE=0 OE=0 NE=0 FlowCtrl=0',
  'SERIAL6 UART4   TX =      0 RX =      0 TXBD=     0 RXBD=     0 RXDRP=       0 FE=0 OE=0 NE=0 FlowCtrl=0',
  'SERIAL7 USART3  TX =      0 RX =      0 TXBD=     0 RXBD=     0 RXDRP=       0 FE=0 OE=0 NE=0 FlowCtrl=0',
  // SERIAL8 is OTG2 on an H743 — a second USB interface rather than a
  // solderable UART, which is why the Ports tab names and sorts it apart.
  'SERIAL8 OTG2    TX =      4 RX =      0 TXBD=     0 RXBD=     0 RXDRP=       0 FE=0 OE=0 NE=0 FlowCtrl=0'
].join('\n')

const mockUartsBytes = new TextEncoder().encode(mockUartsText)
const mockTimersBytes = new TextEncoder().encode(
  [
    'Timer Mapping',
    'PWM1 TIM5 CH1',
    'PWM2 TIM5 CH2',
    'PWM3 TIM5 CH3',
    'PWM4 TIM5 CH4'
  ].join('\n')
)
const mockHelloScriptBytes = new TextEncoder().encode(
  "gcs:send_text(6, 'hello from @SYS/scripts/hello.lua')\n"
)
const mockAutorunScriptBytes = new TextEncoder().encode(
  [
    "gcs:send_text(6, 'autorun bootstrap active')",
    'return true'
  ].join('\n')
)

type MockFtpFileMap = Map<string, Uint8Array>

function envelope(sequence: number, message: MavlinkMessage): MavlinkEnvelope {
  return {
    header: {
      systemId: 1,
      componentId: 1,
      sequence
    },
    message,
    timestampMs: Date.now()
  }
}

function rcChannelsMessage(timeBootMs: number): MavlinkMessage {
  return {
    type: 'RC_CHANNELS',
    timeBootMs,
    channelCount: 16,
    channels: [1500, 1500, 1100, 1500, 1000, 1500, 1500, 1500, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900],
    rssi: 100
  }
}

/**
 * A level board, in milli-g, matching what a real bench probe read: ~9.5 m/s²
 * down the -Z axis with a degree or two of resting tilt, and an uncalibrated
 * magnitude a few percent under 1g. Deliberately not a clean (0,0,-1000): the
 * orientation surfaces have to cope with a real accelerometer.
 */
function scaledImuMessage(timeBootMs: number): MavlinkMessage {
  return {
    type: 'SCALED_IMU',
    timeBootMs,
    accelMg: { x: 31, y: -7, z: -969 },
    temperatureCdeg: 3562
  }
}

function attitudeMessage(timeBootMs: number, rollRad = 0, pitchRad = 0, yawRad = 0): MavlinkMessage {
  return {
    type: 'ATTITUDE',
    timeBootMs,
    rollRad,
    pitchRad,
    yawRad,
    rollSpeedRadS: 0,
    pitchSpeedRadS: 0,
    yawSpeedRadS: 0
  }
}

// MAV_SYS_STATUS_PREARM_CHECK. A real ArduPilot always advertises this bit as
// present, enables it whenever ARMING_CHECK != 0, and sets health from the 1 Hz
// pre-arm run (libraries/GCS_MAVLink/GCS.cpp). The mock reported a flat zero
// bitmask, which is indistinguishable from firmware that doesn't publish
// pre-arm status at all — so the demo could never exercise the live path the UI
// now depends on. The demo vehicle passes its checks, hence health set too.
const MAV_SYS_STATUS_PREARM_CHECK = 0x10000000

function sysStatusMessage(voltageBatteryMv: number, batteryRemaining: number): MavlinkMessage {
  return {
    type: 'SYS_STATUS',
    sensorsPresent: MAV_SYS_STATUS_PREARM_CHECK,
    sensorsEnabled: MAV_SYS_STATUS_PREARM_CHECK,
    sensorsHealth: MAV_SYS_STATUS_PREARM_CHECK,
    load: 180,
    voltageBatteryMv,
    currentBatteryCa: 120,
    batteryRemaining,
    dropRateComm: 0,
    errorsComm: 0,
    errorsCount1: 0,
    errorsCount2: 0,
    errorsCount3: 0,
    errorsCount4: 0,
    sensorsPresentExtended: 0,
    sensorsEnabledExtended: 0,
    sensorsHealthExtended: 0
  }
}

function globalPositionMessage(timeBootMs: number): GlobalPositionIntMessage {
  return {
    type: 'GLOBAL_POSITION_INT',
    timeBootMs,
    latitudeE7: 377749300,
    longitudeE7: -1224194200,
    altitudeMm: 18420,
    relativeAltitudeMm: 1240,
    velocityXcms: 120,
    velocityYcms: -40,
    velocityZcms: 0,
    headingCdeg: 27450
  }
}

/**
 * A downward lidar that IS reporting — the demo's rangefinder happy path,
 * and the counterweight to the deliberately-silent optical flow above.
 *
 * Mirrors what ArduPilot's send_distance_sensor() would emit for RNGFND1 as
 * seeded in mockParameters: instance/id 0, MAV_DISTANCE_SENSOR_LASER (0),
 * orientation 25 (ROTATION_PITCH_270, downward), and min/max taken straight
 * from RNGFND1_MIN 0.2 m / RNGFND1_MAX 7 m. signal_quality 87 exercises the
 * "real percentage" branch rather than either sentinel (0 unknown, 1 invalid).
 *
 * `distanceCm` is walked by the caller so the card visibly updates instead of
 * showing one frozen number that could just as easily be a stale render.
 */
function distanceSensorMessage(timeBootMs: number, distanceCm: number): DistanceSensorMessage {
  return {
    type: 'DISTANCE_SENSOR',
    timeBootMs,
    minDistanceCm: 20,
    maxDistanceCm: 700,
    currentDistanceCm: distanceCm,
    sensorType: 0,
    id: 0,
    orientation: 25,
    covariance: 0,
    horizontalFov: 0,
    verticalFov: 0,
    signalQuality: 87
  }
}

/**
 * ESC telemetry for the demo's four motors.
 *
 * The demo quad is given working ESC telemetry (SERVO_BLH_BDMASK is seeded, so
 * bidirectional DShot is the plausible source) because the "no telemetry at
 * all" state is the trivial one — it needs no vehicle behaviour to reproduce
 * and is unit-tested directly on the view model. What the mock has to rehearse
 * is the path that can silently break: the SET_MESSAGE_INTERVAL request.
 *
 * RPM idles low and is walked per tick so the readout reads as live rather than
 * frozen. `count` is non-zero on every slot — a zero count marks an unpopulated
 * padding slot, which the runtime deliberately drops.
 */
function escTelemetryMessage(tick: number): EscTelemetryMessage {
  // Four distinct, deterministic RPMs so a mis-slotted decode is visible rather
  // than hidden behind four identical numbers.
  const rpm = [0, 1, 2, 3].map((slot) => 4200 + slot * 120 + (tick % 5) * 40)
  return {
    type: 'ESC_TELEMETRY',
    groupStartIndex: 0,
    temperatureC: [31, 32, 33, 34],
    voltageCv: [1610, 1608, 1612, 1609],
    currentCa: [180, 185, 190, 176],
    totalCurrentMah: [120, 122, 118, 125],
    rpm,
    count: [900 + tick, 901 + tick, 902 + tick, 903 + tick]
  }
}

/**
 * A deterministic sawtooth between 0.62 m and 2.42 m, stepping 0.20 m per
 * tick. Pure function of the tick index — no wall clock, no RNG — so a test
 * that pumps N ticks always sees the same distance, matching how the
 * attitude/stick choreography is built.
 */
function mockRangefinderDistanceCmForTick(tick: number): number {
  const steps = 10
  const phase = ((tick % (steps * 2)) + steps * 2) % (steps * 2)
  const rising = phase < steps ? phase : steps * 2 - phase
  return 62 + rising * 20
}

/**
 * Live output PWM for the demo, as a pure function of the motion tick.
 *
 * Deliberately MOVING rather than a static table: the whole reason to show
 * live outputs is watching them respond, so a demo that renders eight frozen
 * numbers would witness nothing — the readout could be wired to a constant and
 * still look right. Outputs 1-4 lean with the same roll/pitch choreography the
 * attitude stream flies, so the picture is coherent with the horizon.
 *
 * 9-16 stay at 0, which is the honest depiction of a board that does not drive
 * them and exercises the "not driven" rendering.
 */
export function mockServoOutputsForTick(tick: number): number[] {
  const { rollDeg, pitchDeg } = mockAttitudeForTick(tick)
  const roll = Math.round((rollDeg / 30) * 200)
  const pitch = Math.round((pitchDeg / 30) * 200)
  return [
    1500 + roll + pitch,
    1500 - roll - pitch,
    1500 + roll - pitch,
    1500 - roll + pitch,
    // A pair of plain servos: one tracking roll, one parked at trim.
    1500 + roll,
    1500,
    1000,
    2000,
    0, 0, 0, 0, 0, 0, 0, 0
  ]
}

function servoOutputRawMessage(timeUsec: number, tick: number): MavlinkMessage {
  return {
    type: 'SERVO_OUTPUT_RAW',
    timeUsec,
    port: 0,
    servos: mockServoOutputsForTick(tick)
  }
}

/** Deterministic noise in [-1, 1] — no RNG, so a replayed stream is identical. */
function mockNoise(tick: number, salt: number): number {
  const value = Math.sin(tick * 12.9898 + salt * 78.233) * 43758.5453
  return (value - Math.floor(value)) * 2 - 1
}

function genericMessage(name: string, fields: GenericMavlinkMessage['fields']): GenericMavlinkMessage {
  return { type: 'GENERIC', name, messageId: MAVLINK_GENERIC_ID_BY_NAME[name], fields }
}

/**
 * The extra telemetry a real ArduPilot streams that the configurator has no
 * typed decoder for — decoded generically, it is what the MAVLink Inspector's
 * Plot tab draws. One call per guided-motion tick (250 ms in the demo):
 * VFR_HUD and AHRS2 every tick (4 Hz); RAW_IMU, VIBRATION and
 * NAV_CONTROLLER_OUTPUT every 2nd (2 Hz); SCALED_PRESSURE, EKF_STATUS_REPORT,
 * BATTERY_STATUS, POWER_STATUS and LOCAL_POSITION_NED every 4th (1 Hz). A
 * disarmed vehicle on the bench, kept consistent with the typed demo streams:
 * attitude follows mockAttitudeForTick, position/altitude match
 * GLOBAL_POSITION_INT, the battery matches SYS_STATUS.
 */
export function mockExtraTelemetryForTick(
  tick: number,
  timeBootMs: number,
  battery: { voltageV: number; remainingPercent: number } = { voltageV: 16.42, remainingPercent: 72 }
): GenericMavlinkMessage[] {
  const seconds = tick * 0.25
  const { rollDeg, pitchDeg } = mockAttitudeForTick(tick)
  const roll = (rollDeg * Math.PI) / 180
  const pitch = (pitchDeg * Math.PI) / 180
  const altitudeM = 18.42 + 0.3 * Math.sin(seconds / 11)
  const messages: GenericMavlinkMessage[] = [
    genericMessage('VFR_HUD', {
      airspeed: 0.4 + 0.2 * Math.sin(seconds / 5),
      groundspeed: 0.3 + 0.2 * Math.sin(seconds / 7),
      heading: (Math.round(3 * Math.sin(seconds / 13)) + 360) % 360,
      throttle: 0,
      alt: altitudeM,
      climb: (0.3 / 11) * Math.cos(seconds / 11)
    }),
    genericMessage('AHRS2', {
      roll: roll + 0.004,
      pitch: pitch - 0.003,
      yaw: 0.01 * Math.sin(seconds / 13),
      altitude: altitudeM,
      lat: 377749300,
      lng: -1224194200
    })
  ]
  if (tick % 2 === 0) {
    messages.push(
      genericMessage('RAW_IMU', {
        time_usec: timeBootMs * 1000,
        // Specific force for the current attitude, in mg, plus sensor noise.
        xacc: Math.round(1000 * Math.sin(pitch) + 3 * mockNoise(tick, 1)),
        yacc: Math.round(-1000 * Math.sin(roll) * Math.cos(pitch) + 3 * mockNoise(tick, 2)),
        zacc: Math.round(-1000 * Math.cos(roll) * Math.cos(pitch) + 3 * mockNoise(tick, 3)),
        xgyro: Math.round(4 * mockNoise(tick, 4)),
        ygyro: Math.round(4 * mockNoise(tick, 5)),
        zgyro: Math.round(4 * mockNoise(tick, 6)),
        xmag: Math.round(212 + 5 * mockNoise(tick, 7)),
        ymag: Math.round(-48 + 5 * mockNoise(tick, 8)),
        zmag: Math.round(405 + 5 * mockNoise(tick, 9)),
        temperature: 3562
      }),
      genericMessage('VIBRATION', {
        time_usec: timeBootMs * 1000,
        vibration_x: 0.9 + 0.3 * mockNoise(tick, 10),
        vibration_y: 0.8 + 0.3 * mockNoise(tick, 11),
        vibration_z: 1.4 + 0.4 * mockNoise(tick, 12),
        clipping_0: Math.floor(tick / 400),
        clipping_1: 0,
        clipping_2: 0
      }),
      genericMessage('NAV_CONTROLLER_OUTPUT', {
        nav_roll: rollDeg + 0.2 * mockNoise(tick, 13),
        nav_pitch: pitchDeg + 0.2 * mockNoise(tick, 14),
        nav_bearing: 0,
        target_bearing: 0,
        wp_dist: 0,
        alt_error: 0.05 * mockNoise(tick, 15),
        aspd_error: 0,
        xtrack_error: 0
      })
    )
  }
  if (tick % 4 === 0) {
    const voltageMv = Math.round(battery.voltageV * 1000)
    messages.push(
      genericMessage('SCALED_PRESSURE', {
        time_boot_ms: timeBootMs,
        // ~0.12 hPa per metre near sea level.
        press_abs: 1013.25 - (altitudeM - 18.42) * 0.12 + 0.02 * mockNoise(tick, 16),
        press_diff: 0,
        temperature: 3120
      }),
      genericMessage('EKF_STATUS_REPORT', {
        // ATTITUDE | VELOCITY_HORIZ/VERT | POS_HORIZ_REL/ABS | POS_VERT_ABS |
        // PRED_POS_HORIZ_REL/ABS: a healthy, position-holding EKF.
        flags: 831,
        velocity_variance: 0.05 + 0.01 * mockNoise(tick, 17),
        pos_horiz_variance: 0.03 + 0.01 * mockNoise(tick, 18),
        pos_vert_variance: 0.04 + 0.01 * mockNoise(tick, 19),
        compass_variance: 0.02 + 0.005 * mockNoise(tick, 20),
        terrain_alt_variance: 0
      }),
      genericMessage('BATTERY_STATUS', {
        id: 0,
        battery_function: 1,
        type: 1,
        temperature: 32767,
        // No per-cell readings: ArduPilot puts the pack voltage in [0] and
        // marks the rest unused.
        voltages: [voltageMv, ...Array.from({ length: 9 }, () => 65535)],
        current_battery: 120,
        current_consumed: Math.round(seconds * 0.33),
        energy_consumed: -1,
        battery_remaining: battery.remainingPercent
      }),
      genericMessage('POWER_STATUS', {
        Vcc: Math.round(5010 + 15 * mockNoise(tick, 21)),
        Vservo: 0,
        // BRICK_VALID | USB_CONNECTED: a bench board on USB.
        flags: 5
      }),
      genericMessage('LOCAL_POSITION_NED', {
        time_boot_ms: timeBootMs,
        x: 0.5 * Math.sin(seconds / 8),
        y: 0.3 * Math.sin(seconds / 9),
        z: -1.24 - (altitudeM - 18.42),
        vx: (0.5 / 8) * Math.cos(seconds / 8),
        vy: (0.3 / 9) * Math.cos(seconds / 9),
        vz: -(0.3 / 11) * Math.cos(seconds / 11)
      })
    )
  }
  return messages
}

/** A healthy GPS with a 3D fix — the demo's happy path. */
function gpsRawIntMessage(): GpsRawIntMessage {
  return {
    type: 'GPS_RAW_INT',
    timeUsec: 1_700_000_000_000,
    fixType: 3,
    latitudeE7: 377749300,
    longitudeE7: -1224194200,
    altitudeMm: 18420,
    eph: 90,
    epv: 130,
    vel: 120,
    cog: 27450,
    satellitesVisible: 14
  }
}

function buildParameterFrames(parameterState: ParameterState): Uint8Array[] {
  const codec = new TruncatingMavlinkV2Codec()
  const entries = Object.entries(parameterState)
  return entries.map(([paramId, paramValue], index) => {
    const message: ParamValueMessage = {
      type: 'PARAM_VALUE',
      paramId,
      paramValue,
      paramType: MAV_PARAM_TYPE.REAL32,
      paramCount: entries.length,
      paramIndex: index
    }

    return codec.encode(envelope(index + 10, message))
  })
}

// Two deterministic fake onboard logs so the demo + e2e can exercise the
// list/download flow without hardware. Byte i of log `id` is
// (id * 31 + i) & 0xff, so the UI/tests can assert exact content.
const MOCK_ONBOARD_LOGS = [
  { id: 1, sizeBytes: 256, timeUtc: 1_700_000_000 },
  { id: 2, sizeBytes: 117, timeUtc: 1_700_086_400 }
] as const

const MOCK_LOG_DATA_CHUNK = 90

function mockLogByte(id: number, index: number): number {
  return (id * 31 + index) & 0xff
}

function buildLogEntryFrames(): Uint8Array[] {
  const codec = new TruncatingMavlinkV2Codec()
  const lastLogNum = MOCK_ONBOARD_LOGS[MOCK_ONBOARD_LOGS.length - 1]?.id ?? 0
  return MOCK_ONBOARD_LOGS.map((log, index) =>
    codec.encode(
      envelope(300 + index, {
        type: 'LOG_ENTRY',
        timeUtc: log.timeUtc,
        size: log.sizeBytes,
        id: log.id,
        numLogs: MOCK_ONBOARD_LOGS.length,
        lastLogNum
      })
    )
  )
}

function buildLogDataFrames(id: number, startOffset: number): Uint8Array[] {
  const log = MOCK_ONBOARD_LOGS.find((candidate) => candidate.id === id)
  if (!log) {
    return []
  }

  const codec = new TruncatingMavlinkV2Codec()
  const frames: Uint8Array[] = []
  let offset = Math.max(0, startOffset)
  let sequence = 320

  while (offset < log.sizeBytes) {
    const count = Math.min(MOCK_LOG_DATA_CHUNK, log.sizeBytes - offset)
    const data = new Uint8Array(MOCK_LOG_DATA_CHUNK)
    for (let i = 0; i < count; i += 1) {
      data[i] = mockLogByte(id, offset + i)
    }
    frames.push(codec.encode(envelope(sequence, { type: 'LOG_DATA', id, ofs: offset, count, data })))
    offset += count
    sequence += 1
  }

  return frames
}

// Deterministic onboard mag-cal stream. Real ArduPilot streams MAG_CAL_PROGRESS
// at ~1Hz while the operator rotates the vehicle, then a single MAG_CAL_REPORT.
// The mock collapses the rotation into four rising-percentage progress frames
// followed by a SUCCESS report so the demo + e2e can drive the runtime
// flow (DO_START_MAG_CAL -> progress -> report) without hardware.
const MOCK_MAG_CAL_PROGRESS_PCT = [10, 40, 70, 100] as const

function buildMagCalReportMessage(): MagCalReportMessage {
  return {
    type: 'MAG_CAL_REPORT',
    compassId: 0,
    calMask: 1,
    calStatus: 4,
    // The runtime requests autosave (DO_START_MAG_CAL param3=1), so a real
    // autopilot writes the fit itself and reports it as auto-saved.
    autosaved: 1,
    fitness: 2.5,
    ofsX: 12,
    ofsY: -8,
    ofsZ: 4,
    diagX: 1,
    diagY: 1,
    diagZ: 1,
    offdiagX: 0,
    offdiagY: 0,
    offdiagZ: 0,
    orientationConfidence: 1,
    oldOrientation: 0,
    newOrientation: 0,
    scaleFactor: 1
  }
}

function buildMagCalFrames(): Uint8Array[] {
  const codec = new TruncatingMavlinkV2Codec()
  const frames: Uint8Array[] = []
  const baseSequence = 360

  MOCK_MAG_CAL_PROGRESS_PCT.forEach((completionPct, index) => {
    const completionMask = new Uint8Array(10)
    // Light up sphere sections proportionally so the mask looks plausible.
    const sectionsSeen = Math.round((completionPct / 100) * 80)
    for (let bit = 0; bit < sectionsSeen; bit += 1) {
      completionMask[bit >> 3] |= 1 << (bit & 7)
    }
    frames.push(
      codec.encode(
        envelope(baseSequence + index, {
          type: 'MAG_CAL_PROGRESS',
          compassId: 0,
          calMask: 1,
          calStatus: 2,
          attempt: 1,
          completionPct,
          completionMask,
          directionX: index % 2 === 0 ? 1 : 0,
          directionY: index % 2 === 0 ? 0 : 1,
          directionZ: 0
        })
      )
    )
  })

  frames.push(codec.encode(envelope(baseSequence + MOCK_MAG_CAL_PROGRESS_PCT.length, buildMagCalReportMessage())))

  return frames
}

interface MockVehicleProfile {
  vehicleType: number
  connectText: string
  parameters: ParameterState
}

// ArduPlane / QuadPlane demo parameters. Reuses the shared Copter base for
// the families that are identical between firmwares (battery, serial ports,
// GPS, RC, OSD, VTX, logging, compass) and overlays the Plane-specific ones
// the wired ArduPlane catalog expects.
export const arduplaneMockParameters: ParameterState = {
  ...mockParameters,
  // Plane's return altitude, in METRES, at the firmware default
  // (ArduPlane/config.h ALT_HOLD_HOME = 100). Plane has no RTL_ALT — the
  // Copter base above carries one, which is exactly why the app resolves this
  // by vehicle rather than by whichever name it finds first.
  RTL_ALTITUDE: 100,
  Q_ENABLE: 1,
  Q_FRAME_CLASS: 1,
  Q_FRAME_TYPE: 1,
  // Fixed-wing control surfaces (the base mock leaves SERVO5-8 unassigned) so the
  // demo is a realistic QuadPlane — lift motors on SERVO1-4, surfaces on SERVO5-8
  // — and the plane control-surface checklist has something to show.
  SERVO5_FUNCTION: 4, // Aileron
  SERVO6_FUNCTION: 19, // Elevator
  SERVO7_FUNCTION: 21, // Rudder
  SERVO8_FUNCTION: 70, // Throttle
  SERVO6_REVERSED: 1, // elevator reversed, to exercise the reversal readout
  // VTOL transition + tiltrotor seed so the demo Plane exercises those Tuning
  // groups. Q_TILT_ENABLE=1 makes the demo a tiltrotor (motors 1+3 tilt).
  Q_TRANSITION_MS: 5000,
  Q_TRANS_DECEL: 2.0,
  Q_TRANS_FAIL: 0,
  Q_TRANS_FAIL_ACT: 0,
  Q_RTL_MODE: 0,
  Q_TILT_ENABLE: 1,
  Q_TILT_MASK: 5,
  Q_TILT_TYPE: 0,
  Q_TILT_MAX: 45,
  Q_TILT_RATE_UP: 40,
  Q_TILT_RATE_DN: 0,
  Q_TILT_YAW_ANGLE: 0,
  Q_TILT_FIX_ANGLE: 0,
  Q_TILT_FIX_GAIN: 0,
  Q_TILT_WING_FLAP: 0,
  // Tailsitter family (ArduPlane defaults) so the demo streams them — the
  // Tailsitter tuning group stays hidden here (Q_FRAME_CLASS=1, ENABLE=0) but
  // populates if the frame class is switched to Tailsitter.
  Q_TAILSIT_ENABLE: 0,
  Q_TAILSIT_ANGLE: 45,
  Q_TAILSIT_ANG_VT: 0,
  Q_TAILSIT_INPUT: 0,
  Q_TAILSIT_RLL_MX: 0,
  Q_TAILSIT_MOTMX: 0,
  Q_TAILSIT_VFGAIN: 0,
  Q_TAILSIT_VHGAIN: 0.5,
  Q_TAILSIT_VHPOW: 2.5,
  Q_TAILSIT_GSCMAX: 2,
  Q_TAILSIT_GSCMIN: 0.4,
  Q_TAILSIT_GSCMSK: 1,
  Q_TAILSIT_RAT_FW: 50,
  Q_TAILSIT_RAT_VT: 50,
  Q_TAILSIT_THR_VT: -1,
  Q_TAILSIT_VT_R_P: 1,
  Q_TAILSIT_VT_P_P: 1,
  Q_TAILSIT_VT_Y_P: 1,
  // Fixed-wing surface tuning / attitude family (ArduPlane defaults) so the
  // demo Plane exercises the real fixed-wing Tuning catalog, not just VTOL.
  RLL_RATE_P: 0.08,
  RLL_RATE_I: 0.15,
  RLL_RATE_D: 0.02,
  RLL_RATE_FF: 0.345,
  RLL_RATE_IMAX: 0.666,
  PTCH_RATE_P: 0.08,
  PTCH_RATE_I: 0.15,
  PTCH_RATE_D: 0.02,
  PTCH_RATE_FF: 0.345,
  PTCH_RATE_IMAX: 0.666,
  YAW_RATE_P: 0.05,
  YAW_RATE_I: 0.05,
  YAW_RATE_D: 0,
  YAW_RATE_FF: 0.15,
  YAW_RATE_IMAX: 0.666,
  RLL2SRV_TCONST: 0.5,
  RLL2SRV_RMAX: 75,
  PTCH2SRV_TCONST: 0.5,
  PTCH2SRV_RMAX_UP: 75,
  PTCH2SRV_RMAX_DN: 75,
  PTCH2SRV_RLL: 1,
  LIM_ROLL_CD: 4500,
  LIM_PITCH_MAX: 2000,
  LIM_PITCH_MIN: -2500,
  // Airspeed + cruise/throttle family (modern ArduPlane 4.5+ names, as a
  // current Plane reports) so the demo exercises the real airspeed catalog.
  ARSPD_TYPE: 1,
  ARSPD_USE: 1,
  ARSPD_RATIO: 2,
  ARSPD_AUTOCAL: 0,
  ARSPD_SKIP_CAL: 0,
  AIRSPEED_MIN: 9,
  AIRSPEED_MAX: 22,
  AIRSPEED_CRUISE: 14,
  STALL_PREVENTION: 1,
  TRIM_THROTTLE: 45,
  THR_MIN: 0,
  THR_MAX: 75,
  THR_SLEWRATE: 100,
  THROTTLE_NUDGE: 1,
  PTCH_TRIM_DEG: 0,
  // TECS speed/height + L1 nav (ArduPlane defaults) so the demo exercises
  // the real auto-flight tuning catalog.
  TECS_CLMB_MAX: 5,
  TECS_SINK_MIN: 2,
  TECS_SINK_MAX: 5,
  TECS_TIME_CONST: 5,
  TECS_THR_DAMP: 0.5,
  TECS_PTCH_DAMP: 0.3,
  TECS_INTEG_GAIN: 0.3,
  TECS_SPDWEIGHT: 1,
  TECS_PITCH_MAX: 15,
  TECS_PITCH_MIN: -15,
  TECS_RLL2THR: 10,
  NAVL1_PERIOD: 20,
  NAVL1_DAMPING: 0.75,
  NAVL1_XTRACK_I: 0.02,
  NAVL1_LIM_BANK: 60,
  // Mission & navigation geometry (ArduPlane defaults).
  WP_RADIUS: 90,
  WP_MAX_RADIUS: 0,
  WP_LOITER_RAD: 60,
  RTL_RADIUS: 0,
  RTL_AUTOLAND: 0,
  // Auto-landing family (ArduPlane defaults).
  LAND_TYPE: 0,
  LAND_SLOPE_RCALC: 2,
  LAND_ABORT_DEG: 0,
  LAND_PITCH_DEG: 0,
  LAND_FLARE_ALT: 3,
  LAND_FLARE_SEC: 2,
  LAND_PF_ALT: 10,
  LAND_PF_SEC: 6,
  LAND_PF_ARSPD: 0,
  LAND_THR_SLEW: 100,
  LAND_DISARMDELAY: 20,
  LAND_THEN_NEUTRL: 0,
  LAND_ABORT_THR: 0,
  LAND_FLAP_PERCNT: 0,
  LAND_FLARE_AIM: 50,
  LAND_WIND_COMP: 50,
  // Control mixing + flap schedule (ArduPlane defaults).
  KFF_RDDRMIX: 0.5,
  KFF_THR2PTCH: 0,
  MIXING_GAIN: 0.5,
  RUDD_DT_GAIN: 10,
  FLAP_1_PERCNT: 0,
  FLAP_1_SPEED: 12,
  FLAP_2_PERCNT: 0,
  FLAP_2_SPEED: 8,
  // QuadPlane VTOL family with standard ArduPlane defaults so the demo
  // Plane is a realistic QuadPlane (not a thin copter-base overlay) and
  // the VTOL tuning / assist / autotune surfaces have real values.
  Q_A_RAT_RLL_P: 0.135,
  Q_A_RAT_RLL_I: 0.135,
  Q_A_RAT_RLL_D: 0.0036,
  Q_A_RAT_RLL_FF: 0,
  Q_A_RAT_RLL_IMAX: 0.5,
  Q_A_RAT_RLL_FLTT: 20,
  Q_A_RAT_RLL_FLTD: 20,
  Q_A_RAT_RLL_SMAX: 0,
  Q_A_RAT_PIT_P: 0.135,
  Q_A_RAT_PIT_I: 0.135,
  Q_A_RAT_PIT_D: 0.0036,
  Q_A_RAT_PIT_FF: 0,
  Q_A_RAT_PIT_IMAX: 0.5,
  Q_A_RAT_PIT_FLTT: 20,
  Q_A_RAT_PIT_FLTD: 20,
  Q_A_RAT_PIT_SMAX: 0,
  Q_A_RAT_YAW_P: 0.18,
  Q_A_RAT_YAW_I: 0.018,
  Q_A_RAT_YAW_D: 0,
  Q_A_RAT_YAW_FF: 0,
  Q_A_RAT_YAW_IMAX: 0.5,
  Q_A_RAT_YAW_FLTT: 20,
  Q_A_RAT_YAW_FLTE: 2,
  Q_A_RAT_YAW_SMAX: 0,
  Q_A_ANG_RLL_P: 4.5,
  Q_A_ANG_PIT_P: 4.5,
  Q_A_ANG_YAW_P: 4.5,
  Q_A_RATE_RLL_MAX: 0,
  Q_A_RATE_PIT_MAX: 0,
  Q_A_RATE_YAW_MAX: 0,
  Q_A_ACCEL_R_MAX: 110000,
  Q_A_ACCEL_P_MAX: 110000,
  Q_A_ACCEL_Y_MAX: 27000,
  Q_ANGLE_MAX: 3000,
  Q_ASSIST_SPEED: 0,
  Q_ASSIST_ANGLE: 30,
  Q_ASSIST_ALT: 0,
  Q_ASSIST_DELAY: 0.5,
  Q_ASSIST_OPTIONS: 0,
  // Fixed-wing AUTOTUNE config at ArduPilot defaults (ArduPlane/Parameters.cpp:
  // AUTOTUNE_LEVEL default 6, AUTOTUNE_OPTIONS default 0) so the demo Plane
  // populates the curated fixed-wing AutoTune surface.
  AUTOTUNE_LEVEL: 6,
  AUTOTUNE_OPTIONS: 0,
  // QuadPlane VTOL AUTOTUNE config at the shared AC_AutoTune_Multi defaults
  // (AGGR 0.075, MIN_D 0.0005, GMBK 0.25; AXES 7 = roll+pitch+yaw) so the
  // demo QuadPlane populates the VTOL AutoTune group.
  Q_AUTOTUNE_AXES: 7,
  Q_AUTOTUNE_AGGR: 0.075,
  Q_AUTOTUNE_MIN_D: 0.0005,
  Q_AUTOTUNE_GMBK: 0.25,
  Q_M_PWM_TYPE: 0,
  Q_M_PWM_MIN: 1000,
  Q_M_PWM_MAX: 2000,
  Q_M_SPIN_ARM: 0.1,
  Q_M_SPIN_MIN: 0.15,
  Q_M_SPIN_MAX: 0.95,
  Q_M_THST_HOVER: 0.35,
  Q_M_BAT_VOLT_MAX: 0,
  Q_M_BAT_VOLT_MIN: 0,
  Q_P_POSXY_P: 1,
  Q_P_POSZ_P: 1,
  Q_P_VELXY_P: 2,
  Q_P_VELXY_I: 1,
  Q_P_ACCZ_P: 0.5,
  Q_P_ACCZ_I: 1,
  Q_WP_SPEED: 500,
  Q_WP_RADIUS: 200,
  Q_WP_SPEED_UP: 250,
  Q_WP_SPEED_DN: 150,
  Q_WP_ACCEL: 250,
  FS_LONG_ACTN: 1,
  FS_SHORT_ACTN: 1,
  FS_LONG_TIMEOUT: 5,
  FS_SHORT_TIMEOUT: 1.5,
  THR_FAILSAFE: 1,
  THR_FS_VALUE: 950,
  FLTMODE_CH: 8,
  FLTMODE1: 0,
  FLTMODE2: 5,
  FLTMODE3: 6,
  FLTMODE4: 10,
  FLTMODE5: 11,
  FLTMODE6: 12,
  // Soaring (SOAR_*) seeded ON with ArduPilot AP_Soaring defaults so the
  // demo Plane populates the curated Soaring surface. Defaults verbatim from
  // libraries/AP_Soaring/AP_Soaring.cpp var_info[].
  SOAR_ENABLE: 1,
  SOAR_VSPEED: 0.7,
  SOAR_Q1: 0.001,
  SOAR_Q2: 0.03,
  SOAR_R: 0.45,
  SOAR_DIST_AHEAD: 5,
  SOAR_MIN_THML_S: 20,
  SOAR_MIN_CRSE_S: 10,
  SOAR_POLAR_CD0: 0.027,
  SOAR_POLAR_B: 0.031,
  SOAR_POLAR_K: 25.6,
  SOAR_ALT_MAX: 350,
  SOAR_ALT_MIN: 50,
  SOAR_ALT_CUTOFF: 250,
  SOAR_MAX_DRIFT: -1,
  SOAR_MAX_RADIUS: -1,
  SOAR_THML_BANK: 30,
  SOAR_THML_ARSPD: 0,
  SOAR_CRSE_ARSPD: 0,
  SOAR_THML_FLAP: 0,
  // ADS-B transponder (ADSB_*) seeded with a uAvionix-MAVLink device so the
  // demo Plane populates the curated ADS-B surface. Defaults verbatim from
  // libraries/AP_ADSB/AP_ADSB.cpp var_info[].
  ADSB_TYPE: 1,
  ADSB_LIST_MAX: 25,
  ADSB_LIST_RADIUS: 10000,
  ADSB_ICAO_ID: 0,
  ADSB_EMIT_TYPE: 14,
  ADSB_LEN_WIDTH: 1,
  ADSB_OFFSET_LAT: 0,
  ADSB_OFFSET_LON: 1,
  ADSB_RF_SELECT: 0,
  ADSB_SQUAWK: 1200,
  ADSB_RF_CAPABLE: 0,
  ADSB_LIST_ALT: 0,
  ADSB_OPTIONS: 0,
  ADSB_LOG: 1,
  // ADS-B traffic avoidance (AVD_*) seeded ON. Defaults verbatim from
  // libraries/AC_Avoidance/AP_Avoidance.cpp var_info[]; the distance/time
  // horizons use the documented platform defaults (30 s, 300 m vertical).
  AVD_ENABLE: 1,
  AVD_F_ACTION: 2,
  AVD_W_ACTION: 1,
  AVD_F_RCVRY: 1,
  AVD_OBS_MAX: 20,
  AVD_W_TIME: 30,
  AVD_F_TIME: 30,
  AVD_W_DIST_XY: 1000,
  AVD_F_DIST_XY: 300,
  AVD_W_DIST_Z: 300,
  AVD_F_DIST_Z: 100,
  AVD_F_ALT_MIN: 0
}

// The Plane demo spreads the Copter base directly (QuadPlane shares much of it),
// but RC Mixer (AP_RC_Logic, RCL_*) is a Copter-only configurator surface — drop
// it so the Plane demo's RC Mixer tab shows its preview scaffold, not the real
// editor (an e2e pins that fallback).
for (const key of Object.keys(arduplaneMockParameters)) {
  if (key === 'RCL_ENABLE' || /^RCL\d+_/.test(key)) {
    delete arduplaneMockParameters[key]
  }
}
// A real ArduPlane has none of these (its throttle failsafe is THR_FAILSAFE /
// THR_FS_VALUE, its frame is Q_FRAME_*, its return altitude RTL_ALTITUDE).
// Carrying them made the Plane demo pass checks a real Plane would not.
for (const key of ['FS_THR_ENABLE', 'FS_THR_VALUE', 'FRAME_CLASS', 'FRAME_TYPE', 'RTL_ALT', 'RTL_ALT_M']) {
  delete arduplaneMockParameters[key]
}

// Copter-only params that must NOT leak into the Rover/Sub overlays.
// Real ArduRover/ArduSub do not expose these (Rover uses MODE_CH /
// MODE1..6, Sub is joystick-driven with FRAME_CONFIG), so excluding them
// keeps the overlays vehicle-accurate.
const COPTER_ONLY_MOCK_KEYS = new Set<string>([
  'FRAME_CLASS',
  'FRAME_TYPE',
  'FLTMODE_CH',
  'FLTMODE1',
  'FLTMODE2',
  'FLTMODE3',
  'FLTMODE4',
  'FLTMODE5',
  'FLTMODE6',
  // Multirotor AC_AutoTune_Multi config — Rover/Sub have no classic AutoTune.
  'AUTOTUNE_AXES',
  'AUTOTUNE_AGGR',
  'AUTOTUNE_MIN_D',
  'AUTOTUNE_GMBK'
])

/** The Copter mock base minus the Copter-only mode/frame params, so the
 * Rover/Sub overlays inherit only vehicle-neutral params (board id,
 * comms, battery, GPS, compass) — never FLTMODE* / FRAME_CLASS. */
function nonCopterMockBase(): ParameterState {
  return Object.fromEntries(
    Object.entries(mockParameters).filter(
      // RC Mixer (AP_RC_Logic, RCL_*) is a Copter-only surface in the
      // configurator, so keep the RCL_* family off the non-Copter demos.
      ([key]) => !COPTER_ONLY_MOCK_KEYS.has(key) && !/^RCL(_|\d)/.test(key)
    )
  ) as ParameterState
}

// Minimal ArduRover demo overlay — just enough catalog-keyed params for
// the real Rover UI (modes, drive, steering, failsafe) to render and be
// e2e-driven. Demo realism is intentionally low priority; the value is
// exercising the real Rover code paths.
export const arduroverMockParameters: ParameterState = {
  ...nonCopterMockBase(),
  FRAME_CLASS: 1,
  MODE_CH: 8,
  MODE1: 0,
  MODE2: 4,
  MODE3: 10,
  MODE4: 11,
  MODE5: 5,
  MODE6: 3,
  FRAME_TYPE: 0,
  CRUISE_SPEED: 2,
  CRUISE_THROTTLE: 50,
  PILOT_STEER_TYPE: 0,
  INITIAL_MODE: 0,
  RTL_SPEED: 0,
  ACRO_TURN_RATE: 180,
  CRASH_ANGLE: 0,
  CRASH_THR_MIN: 5,
  CRASH_VEL_MIN: 0.08,
  CRASH_TRAT_MIN: 10,
  CRASH_TIMEOUT: 2,
  MANUAL_STR_EXPO: 0,
  ATC_STR_RAT_P: 0.2,
  ATC_STR_RAT_I: 0.2,
  ATC_STR_RAT_D: 0,
  ATC_STR_ANG_P: 2.5,
  ATC_SPEED_P: 0.2,
  ATC_SPEED_I: 0.2,
  // Steering & speed controller completeness (ArduRover defaults).
  ATC_STR_RAT_FF: 0.2,
  ATC_STR_RAT_IMAX: 1,
  ATC_STR_RAT_MAX: 360,
  ATC_STR_RAT_FLTT: 10,
  ATC_STR_RAT_FLTE: 0,
  ATC_STR_RAT_FLTD: 10,
  ATC_STR_RAT_SMAX: 0,
  ATC_STR_ACC_MAX: 180,
  ATC_STR_DEC_MAX: 0,
  ATC_SPEED_D: 0,
  ATC_SPEED_IMAX: 1,
  ATC_SPEED_FF: 0,
  ATC_SPEED_FLTT: 10,
  ATC_SPEED_FLTE: 0,
  ATC_SPEED_FLTD: 10,
  ATC_SPEED_SMAX: 0,
  ATC_ACCEL_MAX: 0,
  ATC_DECEL_MAX: 0,
  ATC_STOP_SPEED: 0.1,
  SPEED_MAX: 0,
  WP_SPEED: 2,
  WP_RADIUS: 2,
  TURN_RADIUS: 0.9,
  TURN_MAX_G: 0.6,
  // Navigation completeness (ArduRover defaults).
  NAVL1_DAMPING: 0.75,
  NAVL1_XTRACK_I: 0.02,
  WP_ACCEL: 0,
  WP_JERK: 0,
  ATC_TURN_MAX_G: 0.6,
  MOT_THR_MIN: 0,
  MOT_THR_MAX: 100,
  MOT_SLEWRATE: 100,
  MOT_PWM_TYPE: 0,
  MOT_SAFE_DISARM: 0,
  MOT_THST_EXPO: 0,
  MOT_SPD_SCA_BASE: 0,
  MOT_STR_THR_MIX: 0.5,
  PIVOT_TURN_ANGLE: 60,
  PIVOT_TURN_RATE: 60,
  LOIT_TYPE: 0,
  LOIT_RADIUS: 2,
  LOIT_SPEED_GAIN: 0.5,
  MIS_DONE_BEHAVE: 0,
  STICK_MIXING: 1,
  SIMPLE_TYPE: 0,
  BAL_PITCH_MAX: 10,
  BAL_PITCH_TRIM: 0,
  FS_ACTION: 2,
  FS_THR_ENABLE: 1,
  FS_THR_VALUE: 910,
  FS_TIMEOUT: 1.5,
  FS_GCS_ENABLE: 1,
  FS_CRASH_CHECK: 1,
  FS_EKF_ACTION: 1,
  FS_EKF_THRESH: 0.8,
  FS_GCS_TIMEOUT: 5,
  SERVO1_FUNCTION: 73, // Throttle Left
  SERVO1_MIN: 1000,
  SERVO1_MAX: 2000,
  SERVO1_TRIM: 1500,
  SERVO1_REVERSED: 0,
  SERVO2_FUNCTION: 74, // Throttle Right
  SERVO2_MIN: 1000,
  SERVO2_MAX: 2000,
  SERVO2_TRIM: 1500,
  SERVO2_REVERSED: 0,
  SERVO3_FUNCTION: 26, // Ground Steering
  SERVO3_MIN: 1000,
  SERVO3_MAX: 2000,
  SERVO3_TRIM: 1500,
  SERVO3_REVERSED: 0,
  SERVO4_FUNCTION: 0,
  SERVO5_FUNCTION: 0,
  SERVO6_FUNCTION: 0,
  SERVO7_FUNCTION: 0,
  SERVO8_FUNCTION: 0,
  // Sailing (disabled but present so the UI renders the section).
  SAIL_ENABLE: 0,
  WNDVN_TYPE: 0,
  // Object avoidance / proximity (disabled).
  OA_TYPE: 0,
  PRX1_TYPE: 0,
  PRX1_ORIENT: 0,
  // Follow mode (disabled).
  FOLL_ENABLE: 0,
  FOLL_SYSID: 0,
  FOLL_DIST_MAX: 100,
  // Circle mode defaults.
  CIRC_RADIUS: 20,
  CIRC_SPEED: 0,
  CIRC_DIR: 0,
  // Aux / options.
  CH7_OPTION: 0,
  FS_OPTIONS: 0,
  AUTO_TRIGGER_PIN: -1,
  MANUAL_OPTIONS: 0,
  GCS_PID_MASK: 0,
  // Dock mode (disabled).
  DOCK_SPEED: 0,
  DOCK_DIR: 0
}

// Minimal ArduSub demo overlay — Sub is joystick-driven (no mode switch).
export const ardusubMockParameters: ParameterState = {
  ...nonCopterMockBase(),
  FRAME_CONFIG: 1,
  JS_GAIN_DEFAULT: 0.5,
  JS_GAIN_MAX: 1,
  JS_GAIN_MIN: 0.25,
  JS_GAIN_STEPS: 4,
  JS_THR_GAIN: 1,
  PILOT_SPEED_UP: 100,
  PILOT_SPEED_DN: 100,
  PILOT_ACCEL_Z: 100,
  SURFACE_DEPTH: -10,
  ATC_RAT_RLL_P: 0.135,
  ATC_RAT_PIT_P: 0.135,
  ATC_RAT_YAW_P: 0.18,
  ATC_ANG_RLL_P: 6,
  ATC_ANG_PIT_P: 6,
  ATC_ANG_YAW_P: 6,
  // Attitude rate-controller completeness (ArduSub / AC_AttitudeControl defaults).
  // I/D gains seed the curated TuningSubSection roll/pitch/yaw rate groups
  // (ArduSub ships these on by default; values mirror the AC_AttitudeControl
  // Sub defaults). Yaw has no D term in the Sub catalog, so none is seeded.
  ATC_RAT_RLL_I: 0.09,
  ATC_RAT_RLL_D: 0.0036,
  ATC_RAT_PIT_I: 0.09,
  ATC_RAT_PIT_D: 0.0036,
  ATC_RAT_YAW_I: 0.018,
  ATC_RAT_RLL_FF: 0,
  ATC_RAT_RLL_IMAX: 0.5,
  ATC_RAT_RLL_FLTT: 20,
  ATC_RAT_RLL_FLTE: 0,
  ATC_RAT_RLL_FLTD: 20,
  ATC_RAT_RLL_SMAX: 0,
  ATC_RAT_PIT_FF: 0,
  ATC_RAT_PIT_IMAX: 0.5,
  ATC_RAT_PIT_FLTT: 20,
  ATC_RAT_PIT_FLTE: 0,
  ATC_RAT_PIT_FLTD: 20,
  ATC_RAT_PIT_SMAX: 0,
  ATC_RAT_YAW_FF: 0,
  ATC_RAT_YAW_IMAX: 0.5,
  ATC_RAT_YAW_FLTT: 20,
  ATC_RAT_YAW_FLTE: 2,
  ATC_RAT_YAW_FLTD: 0,
  ATC_RAT_YAW_SMAX: 0,
  // Vertical/depth position controller (modern ArduSub PSC_D_* names).
  PSC_D_POS_P: 1,
  PSC_D_VEL_P: 5,
  PSC_D_VEL_I: 0,
  PSC_D_VEL_D: 0,
  PSC_D_VEL_IMAX: 1,
  PSC_D_VEL_FLTE: 5,
  PSC_D_VEL_FLTD: 5,
  PSC_D_ACC_P: 0.1,
  PSC_D_ACC_I: 0.1,
  PSC_D_ACC_D: 0,
  PSC_D_ACC_IMAX: 0.4,
  PSC_D_ACC_FLTT: 10,
  PSC_D_ACC_FLTE: 20,
  PSC_D_ACC_FLTD: 10,
  PSC_D_ACC_SMAX: 0,
  PSC_JERK_D: 8,
  WPNAV_SPEED: 100,
  FS_LEAK_ENABLE: 2,
  FS_PRESS_ENABLE: 1,
  FS_TEMP_ENABLE: 1,
  FS_GCS_ENABLE: 2,
  FS_PILOT_INPUT: 1,
  FS_CRASH_CHECK: 1,
  // ArduSub/Parameters.cpp default. A tethered, joystick-driven ROV leaves it
  // there; inheriting the Copter base's 1 hid a failsafe-step deadlock.
  FS_THR_ENABLE: 0,
  FS_THR_VALUE: 975,
  FS_EKF_ACTION: 0,
  FS_EKF_THRESH: 0.8,
  // Mode switch (Sub can use one; channel 5 is typical).
  FLTMODE_CH: 5,
  FLTMODE1: 0, // Stabilize
  FLTMODE2: 2, // Depth Hold
  FLTMODE3: 19, // Manual
  FLTMODE4: 0,
  FLTMODE5: 0,
  FLTMODE6: 0,
  // Acro tuning.
  ACRO_TRAINER: 2,
  ACRO_EXPO: 0.3,
  ACRO_RP_P: 4.5,
  ACRO_YAW_P: 3.375,
  // Failsafe.
  FS_GCS_TIMEOUT: 5,
  // Throttle / ESC.
  THR_DZ: 100,
  RC_SPEED: 200,
  SURFTRAK_DEPTH: -50,
  // Joystick button functions (first four seeded).
  BTN0_FUNCTION: 0,
  BTN1_FUNCTION: 0,
  BTN2_FUNCTION: 0,
  BTN3_FUNCTION: 0,
  // Gripper (disabled).
  GRIP_ENABLE: 0,
  GRIP_TYPE: 0,
  // Leak detectors (1 enabled on Navigator built-in, 2+3 disabled).
  LEAK1_PIN: 27,
  LEAK1_LOGIC: 0,
  LEAK2_PIN: -1,
  LEAK2_LOGIC: 0,
  LEAK3_PIN: -1,
  LEAK3_LOGIC: 0,
  // Per-thruster direction (all normal).
  MOT_1_DIRECTION: 1,
  MOT_2_DIRECTION: 1,
  MOT_3_DIRECTION: 1,
  MOT_4_DIRECTION: 1,
  MOT_5_DIRECTION: 1,
  MOT_6_DIRECTION: 1,
  MOT_FV_CPLNG_K: 1,
  SERVO1_FUNCTION: 33, // Motor 1
  SERVO1_MIN: 1100,
  SERVO1_MAX: 1900,
  SERVO1_TRIM: 1500,
  SERVO1_REVERSED: 0,
  SERVO2_FUNCTION: 34, // Motor 2
  SERVO2_MIN: 1100,
  SERVO2_MAX: 1900,
  SERVO2_TRIM: 1500,
  SERVO2_REVERSED: 0,
  SERVO3_FUNCTION: 35, // Motor 3
  SERVO3_MIN: 1100,
  SERVO3_MAX: 1900,
  SERVO3_TRIM: 1500,
  SERVO3_REVERSED: 0,
  SERVO4_FUNCTION: 36, // Motor 4
  SERVO4_MIN: 1100,
  SERVO4_MAX: 1900,
  SERVO4_TRIM: 1500,
  SERVO4_REVERSED: 0,
  SERVO5_FUNCTION: 37, // Motor 5
  SERVO5_MIN: 1100,
  SERVO5_MAX: 1900,
  SERVO5_TRIM: 1500,
  SERVO5_REVERSED: 0,
  SERVO6_FUNCTION: 38, // Motor 6
  SERVO6_MIN: 1100,
  SERVO6_MAX: 1900,
  SERVO6_TRIM: 1500,
  SERVO6_REVERSED: 0,
  SERVO7_FUNCTION: 181, // Lights 1
  SERVO7_MIN: 1100,
  SERVO7_MAX: 1900,
  SERVO7_TRIM: 1100,
  SERVO7_REVERSED: 0,
  SERVO8_FUNCTION: 183, // Video Switch
  SERVO8_MIN: 1000,
  SERVO8_MAX: 2000,
  SERVO8_TRIM: 1500,
  SERVO8_REVERSED: 0
}

export function createArduCopterMockScenario(options: MockScenarioOptions = {}): MockScenario {
  return buildMockScenario(
    {
      vehicleType: MAV_TYPE.QUADROTOR,
      connectText: 'Prototype ArduCopter connected.',
      parameters: mockParameters
    },
    options
  )
}

export function createArduPlaneMockScenario(options: MockScenarioOptions = {}): MockScenario {
  return buildMockScenario(
    {
      vehicleType: MAV_TYPE.FIXED_WING,
      connectText: 'Prototype ArduPlane connected.',
      parameters: arduplaneMockParameters
    },
    options
  )
}

export function createArduRoverMockScenario(options: MockScenarioOptions = {}): MockScenario {
  return buildMockScenario(
    {
      vehicleType: MAV_TYPE.GROUND_ROVER,
      connectText: 'Prototype ArduRover connected.',
      parameters: arduroverMockParameters
    },
    options
  )
}

export function createArduSubMockScenario(options: MockScenarioOptions = {}): MockScenario {
  return buildMockScenario(
    {
      vehicleType: MAV_TYPE.SUBMARINE,
      connectText: 'Prototype ArduSub connected.',
      parameters: ardusubMockParameters
    },
    options
  )
}

function buildMockScenario(profile: MockVehicleProfile, options: MockScenarioOptions = {}): MockScenario {
  const codec = new TruncatingMavlinkV2Codec()
  const parameters = { ...profile.parameters }
  if (options.parameterOverrides) {
    for (const [id, value] of Object.entries(options.parameterOverrides)) {
      if (value === null) {
        delete parameters[id]
      } else {
        parameters[id] = value
      }
    }
  }
  const ftpFiles = createMockFtpFiles()
  const ftpSessions = new Map<number, { path: string; mode: 'read' | 'write' }>()
  let nextFtpSession = 1
  // Tracks the pose the FC is currently asking the operator to confirm.
  // 0 means the calibration is not running. 1..6 maps to the six
  // ACCELCAL_VEHICLE_POS commandValues (level, left, right, nose-down,
  // nose-up, back). When the configurator confirms the sixth pose, the
  // mock emits the calibration-complete STATUSTEXT and resets the counter.
  let nextAccelPoseCommandValue = 0
  let accelSequence = 300
  // Post-calibration aftermath (see MockScenarioOptions.calibrationAftermath):
  // which terminal streams the "autopilot" would still be emitting.
  const calibrationAftermath = options.calibrationAftermath === true
  let magCalReportStreaming = false
  let accelSentinelStreaming = false

  // Dynamic state machine — see attachDynamicEmitter below. State lives on
  // the scenario closure so the demo's slow transitions (battery sag, RC
  // link blip, EKF notice) survive across ticks and across reconnects on
  // the same scenario instance.
  const dynamicState = createDynamicState()
  const dynamicCadenceMs = options.dynamicCadenceMs
  const guidedMotionCadenceMs = options.guidedMotionCadenceMs
  const now = options.now ?? (() => Date.now())
  // MAVLink v2 sequence is a single byte that the codec masks to 0..255.
  // Wrap explicitly so long-running demos don't drift to silly numbers.
  let dynamicSequence = 200

  function nextDynamicSequence(): number {
    const value = dynamicSequence
    dynamicSequence = (dynamicSequence + 1) & 0xff
    return value
  }

  // Simulated DroneCAN bus so the CAN inspector populates without hardware.
  // Activated by the runtime's MAV_CMD_CAN_FORWARD; answers GetNodeInfo /
  // param GetSet / ExecuteOpcode and broadcasts NodeStatus on the emitter tick.
  const dronecanSim = createDronecanBusSimulator()
  let dronecanBroadcastAccumMs = 0

  return {
    initialFrames: [
      codec.encode(
        envelope(1, {
          type: 'HEARTBEAT',
          autopilot: MAV_AUTOPILOT.ARDUPILOTMEGA,
          vehicleType: profile.vehicleType,
          baseMode: MAV_MODE_FLAG.CUSTOM_MODE_ENABLED,
          customMode: 0,
          systemStatus: MAV_STATE.STANDBY,
          mavlinkVersion: 3
        })
      ),
      codec.encode(
        envelope(2, {
          type: 'STATUSTEXT',
          severity: MAV_SEVERITY.INFO,
          text: profile.connectText,
          statusId: 0,
          chunkSequence: 0
        })
      ),
      // Nothing else. HEARTBEAT and the boot banner are the only things a real
      // ArduCopter puts on the wire before a GCS asks — every SRx_* default is
      // zero. SYS_STATUS, RC_CHANNELS, ATTITUDE, GLOBAL_POSITION_INT and
      // GPS_RAW_INT used to be here, which made the demo a poor witness for
      // exactly the surfaces that matter most.
    ],
    respondToOutbound: (frame) => {
      // The mock only decodes the message types it knows how to answer.
      // Frames it can't decode (e.g. SETUP_SIGNING / msgid 256, which has no
      // decoder and which a real FC consumes silently) are ignored rather
      // than crashing the response path.
      let outbound
      try {
        outbound = decodeSingleV2Envelope(frame)
      } catch {
        return []
      }
      const responses: Uint8Array[] = []

      switch (outbound.message.type) {
        case 'PARAM_REQUEST_LIST':
          responses.push(...buildParameterFrames(parameters))
          break
        case 'PARAM_REQUEST_READ': {
          // By-name read (the post-calibration re-read): answer with the
          // current value at its real index, as a real FC does. By-index
          // reads are left unanswered, as before.
          const request = outbound.message as ParamRequestReadMessage
          const ids = Object.keys(parameters)
          const index = request.paramId ? ids.indexOf(request.paramId) : -1
          if (index >= 0) {
            responses.push(
              codec.encode(
                envelope(nextDynamicSequence(), {
                  type: 'PARAM_VALUE',
                  paramId: request.paramId,
                  paramValue: parameters[request.paramId],
                  paramType: MAV_PARAM_TYPE.REAL32,
                  paramCount: ids.length,
                  paramIndex: index
                })
              )
            )
          }
          break
        }
        case 'PARAM_SET': {
          const paramSet = outbound.message as ParamSetMessage
          parameters[paramSet.paramId] = paramSet.paramValue
          const parameterIndex = Object.keys(parameters).indexOf(paramSet.paramId)
          responses.push(
            codec.encode(
              envelope(100, {
                type: 'PARAM_VALUE',
                paramId: paramSet.paramId,
                paramValue: paramSet.paramValue,
                paramType: MAV_PARAM_TYPE.REAL32,
                paramCount: Object.keys(parameters).length,
                paramIndex: parameterIndex
              })
            )
          )
          responses.push(
            codec.encode(
              envelope(101, {
                type: 'STATUSTEXT',
                severity: MAV_SEVERITY.INFO,
                text: `Parameter ${paramSet.paramId} updated.`,
                statusId: 0,
                chunkSequence: 0
              })
            )
          )
          responses.push(
            codec.encode(
              envelope(102, {
                type: 'PARAM_VALUE',
                paramId: paramSet.paramId,
                paramValue: paramSet.paramValue,
                paramType: MAV_PARAM_TYPE.REAL32,
                paramCount: Object.keys(parameters).length,
                paramIndex: parameterIndex
              })
            )
          )
          // Serial passthru: a real FC emits "Passthru enabled" (then locks the
          // bridge) once SERIAL_PASS2 is set to a valid port. Mirror that so the
          // ELRS-flash arm flow's STATUSTEXT gate resolves in demo/tests.
          if (paramSet.paramId === 'SERIAL_PASS2' && paramSet.paramValue >= 0) {
            responses.push(
              codec.encode(
                envelope(103, {
                  type: 'STATUSTEXT',
                  severity: MAV_SEVERITY.INFO,
                  text: 'Passthru enabled',
                  statusId: 0,
                  chunkSequence: 0
                })
              )
            )
          }
          break
        }
        case 'COMMAND_LONG':
          if (outbound.message.command === MAV_CMD.SET_MESSAGE_INTERVAL) {
            responses.push(
              codec.encode(
                envelope(90, {
                  type: 'COMMAND_ACK',
                  command: MAV_CMD.SET_MESSAGE_INTERVAL,
                  result: MAV_RESULT.ACCEPTED,
                  progress: 0,
                  resultParam2: 0,
                  targetSystem: outbound.header.systemId,
                  targetComponent: outbound.header.componentId
                })
              )
            )

            const requestedMessageId = Math.round(outbound.message.params[0] ?? 0)
            dynamicState.requestedMessageIds.add(requestedMessageId)
            if (requestedMessageId === MAVLINK_MESSAGE_IDS.RC_CHANNELS) {
              responses.push(codec.encode(envelope(91, rcChannelsMessage(1600))))
            }
            if (requestedMessageId === MAVLINK_MESSAGE_IDS.SYS_STATUS) {
              responses.push(codec.encode(envelope(92, sysStatusMessage(16420, 72))))
            }
            if (requestedMessageId === MAVLINK_MESSAGE_IDS.ATTITUDE) {
              responses.push(codec.encode(envelope(93, attitudeMessage(1600))))
            }
            if (requestedMessageId === MAVLINK_MESSAGE_IDS.SCALED_IMU) {
              responses.push(codec.encode(envelope(99, scaledImuMessage(1600))))
            }
            if (requestedMessageId === MAVLINK_MESSAGE_IDS.GLOBAL_POSITION_INT) {
              responses.push(codec.encode(envelope(94, globalPositionMessage(1600))))
            }
            if (requestedMessageId === MAVLINK_MESSAGE_IDS.GPS_RAW_INT) {
              responses.push(codec.encode(envelope(96, gpsRawIntMessage())))
            }
            if (requestedMessageId === MAVLINK_MESSAGE_IDS.SERVO_OUTPUT_RAW) {
              responses.push(codec.encode(envelope(98, servoOutputRawMessage(1_600_000, 0))))
            }
            // Answered ONLY on request, and absent from initialFrames. That is
            // deliberate: it makes the demo prove the same thing hardware does
            // — DISTANCE_SENSOR rides STREAM_EXTRA3 and arrives only because
            // the runtime asked for it. If the LIVE_TELEMETRY_REQUESTS entry
            // is ever dropped, the demo card goes dark too instead of quietly
            // passing while real hardware fails.
            if (requestedMessageId === MAVLINK_MESSAGE_IDS.DISTANCE_SENSOR) {
              responses.push(
                codec.encode(envelope(97, distanceSensorMessage(1600, mockRangefinderDistanceCmForTick(0))))
              )
            }
            // Same discipline for ESC telemetry: only ever answered because the
            // runtime asked. MSG_ESC_TELEMETRY rides STREAM_EXTRA1 on real
            // hardware and never arrives unrequested, so if the
            // LIVE_TELEMETRY_REQUESTS entry is dropped the demo readout goes
            // dark exactly as a flight controller would.
            if (requestedMessageId === MAVLINK_MESSAGE_IDS.ESC_TELEMETRY_1_TO_4) {
              dynamicState.escTelemetryRequested = true
              responses.push(codec.encode(envelope(98, escTelemetryMessage(0))))
            }
            // No OPTICAL_FLOW response, on purpose. FLOW_TYPE is seeded
            // non-zero so the flow card renders, but nothing ever answers —
            // the demo's standing rehearsal of "configured but no data".
          } else if (
            outbound.message.command === MAV_CMD.REQUEST_MESSAGE &&
            Math.round(outbound.message.params[0] ?? 0) === MAVLINK_MESSAGE_IDS.AUTOPILOT_VERSION
          ) {
            responses.push(codec.encode(envelope(95, mockAutopilotVersion)))
          } else if (outbound.message.command === MAV_CMD.DO_MOTOR_TEST) {
            const targetIndex = Math.round(outbound.message.params[0] ?? 0)
            const throttlePercent = Number((outbound.message.params[2] ?? 0).toFixed(1))
            const durationSeconds = Number((outbound.message.params[3] ?? 0).toFixed(1))
            const motorCount = Math.max(Math.round(outbound.message.params[4] ?? 1), 1)
            const motorOrder = Math.round(outbound.message.params[5] ?? 0)
            responses.push(
              codec.encode(
                envelope(94, {
                  type: 'COMMAND_ACK',
                  command: MAV_CMD.DO_MOTOR_TEST,
                  result: MAV_RESULT.ACCEPTED,
                  progress: 0,
                  resultParam2: 0,
                  targetSystem: outbound.header.systemId,
                  targetComponent: outbound.header.componentId
                })
              )
            )
            responses.push(
              codec.encode(
                envelope(95, {
                  type: 'STATUSTEXT',
                  severity: MAV_SEVERITY.WARNING,
                  text:
                    motorCount > 1
                      ? `Motor test accepted for ${motorCount} motors in sequence at ${throttlePercent}% for ${durationSeconds}s each.`
                      : motorOrder === 2
                        ? `Motor test accepted for M${targetIndex} at ${throttlePercent}% for ${durationSeconds}s.`
                        : `Motor test accepted for target ${targetIndex} at ${throttlePercent}% for ${durationSeconds}s.`,
                  statusId: 0,
                  chunkSequence: 0
                })
              )
            )
          } else if (
            outbound.message.command === MAV_CMD.PREFLIGHT_CALIBRATION &&
            outbound.message.params[5] === 1
          ) {
            // CompassMot (compass/motor interference) — ACK + a couple of
            // progress STATUSTEXTs so the demo mirrors a real run.
            responses.push(
              codec.encode(
                envelope(110, {
                  type: 'COMMAND_ACK',
                  command: MAV_CMD.PREFLIGHT_CALIBRATION,
                  result: MAV_RESULT.ACCEPTED,
                  progress: 0,
                  resultParam2: 0,
                  targetSystem: outbound.header.systemId,
                  targetComponent: outbound.header.componentId
                })
              ),
              codec.encode(
                envelope(111, {
                  type: 'STATUSTEXT',
                  severity: MAV_SEVERITY.INFO,
                  text: 'CompassMot calibration started.',
                  statusId: 0,
                  chunkSequence: 0
                })
              ),
              codec.encode(
                envelope(112, {
                  type: 'STATUSTEXT',
                  severity: MAV_SEVERITY.INFO,
                  text: 'CompassMot: raise throttle to 50-75%.',
                  statusId: 0,
                  chunkSequence: 0
                })
              )
            )
          } else if (isAccelerometerCalibration(outbound.message)) {
            // Real ArduPilot waits for the operator to confirm each pose
            // before sending the next prompt. Emitting every STATUSTEXT in
            // one batch would let the UI race through all six steps before
            // tests could observe the intermediate pose-guide, so emit only
            // the first two STATUSTEXTs plus an ACCELCAL_VEHICLE_POS prompt
            // for the level step, then wait for the configurator's
            // COMMAND_ACK confirms.
            nextAccelPoseCommandValue = 1
            // AP_AccelCal::start() resets _last_result, which ends the
            // previous run's sentinel stream.
            accelSentinelStreaming = false
            responses.push(
              codec.encode(
                envelope(101, {
                  type: 'COMMAND_ACK',
                  command: MAV_CMD.PREFLIGHT_CALIBRATION,
                  result: MAV_RESULT.ACCEPTED,
                  progress: 0,
                  resultParam2: 0,
                  targetSystem: outbound.header.systemId,
                  targetComponent: outbound.header.componentId
                })
              ),
              codec.encode(
                envelope(102, {
                  type: 'STATUSTEXT',
                  severity: MAV_SEVERITY.INFO,
                  text: 'Accelerometer calibration started.',
                  statusId: 0,
                  chunkSequence: 0
                })
              ),
              codec.encode(
                envelope(103, {
                  type: 'STATUSTEXT',
                  severity: MAV_SEVERITY.INFO,
                  text: 'Place vehicle level and keep it still.',
                  statusId: 0,
                  chunkSequence: 0
                })
              ),
              codec.encode(envelope(104, buildAccelPosePromptMessage(1)))
            )
          } else if (
            outbound.message.command === MAV_CMD.PREFLIGHT_CALIBRATION &&
            outbound.message.params[4] === 2
          ) {
            // Board-level (accel trim) calibration. Real ArduPilot runs the
            // trim sample inside the command handler and reports completion
            // *only* via the COMMAND_ACK result — no follow-up STATUSTEXT.
            // Mirror that exactly (ACK ACCEPTED, no STATUSTEXT) so the demo
            // exercises the same ack-completion path as real hardware.
            responses.push(
              codec.encode(
                envelope(120, {
                  type: 'COMMAND_ACK',
                  command: MAV_CMD.PREFLIGHT_CALIBRATION,
                  result: MAV_RESULT.ACCEPTED,
                  progress: 0,
                  resultParam2: 0,
                  targetSystem: outbound.header.systemId,
                  targetComponent: outbound.header.componentId
                })
              )
            )
          } else if (outbound.message.command === MAV_CMD.DO_START_MAG_CAL) {
            // Modern onboard mag cal. Ack the start, then
            // stream rising-percentage MAG_CAL_PROGRESS frames followed by a
            // SUCCESS MAG_CAL_REPORT so the guided action can run to
            // completion against the mock.
            if (calibrationAftermath && magCalReportStreaming) {
              // The previous run's terminal report, still streaming, lands
              // once more ahead of this start's ack — the calibrator thread
              // restarts the fit only after the command handler has queued
              // the ack.
              responses.push(codec.encode(envelope(200, buildMagCalReportMessage())))
            }
            magCalReportStreaming = true
            responses.push(
              codec.encode(
                envelope(201, {
                  type: 'COMMAND_ACK',
                  command: MAV_CMD.DO_START_MAG_CAL,
                  result: MAV_RESULT.ACCEPTED,
                  progress: 0,
                  resultParam2: 0,
                  targetSystem: outbound.header.systemId,
                  targetComponent: outbound.header.componentId
                })
              ),
              codec.encode(
                envelope(202, {
                  type: 'STATUSTEXT',
                  severity: MAV_SEVERITY.INFO,
                  text: 'Compass calibration started. Rotate the vehicle through all axes.',
                  statusId: 0,
                  chunkSequence: 0
                })
              ),
              ...buildMagCalFrames()
            )
          } else if (
            outbound.message.command === MAV_CMD.DO_ACCEPT_MAG_CAL ||
            outbound.message.command === MAV_CMD.DO_CANCEL_MAG_CAL
          ) {
            // The runtime persists a non-autosaved fit with DO_ACCEPT_MAG_CAL
            // and tears down an in-flight cal with DO_CANCEL_MAG_CAL on reset;
            // both just need a plain accepted ack from the mock.
            if (outbound.message.command === MAV_CMD.DO_CANCEL_MAG_CAL) {
              // cancel → CompassCalibrator::stop() → NOT_STARTED: the only
              // thing that ends the terminal report stream. Accept does not
              // (Compass::_accept_calibration saves and returns).
              magCalReportStreaming = false
            }
            responses.push(
              codec.encode(
                envelope(206, {
                  type: 'COMMAND_ACK',
                  command: outbound.message.command,
                  result: MAV_RESULT.ACCEPTED,
                  progress: 0,
                  resultParam2: 0,
                  targetSystem: outbound.header.systemId,
                  targetComponent: outbound.header.componentId
                })
              )
            )
          } else if (outbound.message.command === MAV_CMD.SCRIPTING) {
            // The demo advertises SCR_ params, so it must also answer the
            // scripting control command — otherwise "Restart scripting" only
            // ever demonstrates its timeout path. param1 2 = STOP,
            // 3 = STOP_AND_RESTART (AP_Scripting.cpp).
            const scriptingCommand = Math.round(outbound.message.params[0] ?? 0)
            responses.push(
              codec.encode(
                envelope(106, {
                  type: 'COMMAND_ACK',
                  command: MAV_CMD.SCRIPTING,
                  // AP_Scripting accepts STOP and STOP_AND_RESTART and DENIES
                  // the REPL commands; mirror that rather than blanket-accepting.
                  result:
                    scriptingCommand === 2 || scriptingCommand === 3
                      ? MAV_RESULT.ACCEPTED
                      : MAV_RESULT.DENIED,
                  progress: 0,
                  resultParam2: 0,
                  targetSystem: outbound.header.systemId,
                  targetComponent: outbound.header.componentId
                })
              ),
              codec.encode(
                envelope(107, {
                  type: 'STATUSTEXT',
                  severity: MAV_SEVERITY.INFO,
                  text: scriptingCommand === 3 ? 'Scripting restarted' : 'Scripting stopped',
                  statusId: 0,
                  chunkSequence: 0
                })
              )
            )
          } else if (outbound.message.command === MAV_CMD.STORAGE_FORMAT) {
            // GCS_Common.cpp handle_command_storage_format: only param1 = 1,
            // param2 = 1 is accepted; then IN_PROGRESS, AP_Filesystem's
            // STATUSTEXTs, and the concluding ACCEPTED.
            const confirmed =
              Math.round(outbound.message.params[0] ?? 0) === 1 && Math.round(outbound.message.params[1] ?? 0) === 1
            const formatAck = (result: number) =>
              codec.encode(
                envelope(108, {
                  type: 'COMMAND_ACK',
                  command: MAV_CMD.STORAGE_FORMAT,
                  result,
                  progress: 0,
                  resultParam2: 0,
                  targetSystem: outbound.header.systemId,
                  targetComponent: outbound.header.componentId
                })
              )
            const formatText = (text: string) =>
              codec.encode(
                envelope(109, {
                  type: 'STATUSTEXT',
                  severity: MAV_SEVERITY.NOTICE,
                  text,
                  statusId: 0,
                  chunkSequence: 0
                })
              )
            if (confirmed) {
              responses.push(
                formatAck(MAV_RESULT.IN_PROGRESS),
                formatText('Formatting SDCard'),
                formatText('Format: OK'),
                formatAck(MAV_RESULT.ACCEPTED)
              )
            } else {
              responses.push(formatAck(MAV_RESULT.UNSUPPORTED))
            }
          } else if (outbound.message.command === MAV_CMD.PREFLIGHT_REBOOT_SHUTDOWN) {
            responses.push(
              codec.encode(
                envelope(105, {
                  type: 'COMMAND_ACK',
                  command: MAV_CMD.PREFLIGHT_REBOOT_SHUTDOWN,
                  result: MAV_RESULT.ACCEPTED,
                  progress: 0,
                  resultParam2: 0,
                  targetSystem: outbound.header.systemId,
                  targetComponent: outbound.header.componentId
                })
              ),
              codec.encode(
                envelope(104, {
                  type: 'STATUSTEXT',
                  severity: MAV_SEVERITY.WARNING,
                  text: 'Autopilot reboot requested.',
                  statusId: 0,
                  chunkSequence: 0
                })
              )
            )
          } else if (outbound.message.command === MAV_CMD.PREFLIGHT_STORAGE) {
            // param1=2 → reset all parameters to defaults. Ack it so the
            // configurator's erase-settings flow completes.
            responses.push(
              codec.encode(
                envelope(106, {
                  type: 'COMMAND_ACK',
                  command: MAV_CMD.PREFLIGHT_STORAGE,
                  result: MAV_RESULT.ACCEPTED,
                  progress: 0,
                  resultParam2: 0,
                  targetSystem: outbound.header.systemId,
                  targetComponent: outbound.header.componentId
                })
              ),
              codec.encode(
                envelope(107, {
                  type: 'STATUSTEXT',
                  severity: MAV_SEVERITY.WARNING,
                  text: 'Parameters reset to defaults.',
                  statusId: 0,
                  chunkSequence: 0
                })
              )
            )
          } else if (outbound.message.command === MAV_CMD.RUN_PREARM_CHECKS) {
            // The demo vehicle passes every pre-arm check, and ArduPilot says
            // nothing at all when they pass — an accepted ack with no
            // STATUSTEXT is the whole of a healthy answer here.
            responses.push(
              codec.encode(
                envelope(108, {
                  type: 'COMMAND_ACK',
                  command: MAV_CMD.RUN_PREARM_CHECKS,
                  result: MAV_RESULT.ACCEPTED,
                  progress: 0,
                  resultParam2: 0,
                  targetSystem: outbound.header.systemId,
                  targetComponent: outbound.header.componentId
                })
              )
            )
          }
          break
        case 'COMMAND_ACK': {
          // The configurator confirms each accelerometer pose by sending a
          // COMMAND_ACK with command=0 and result=TEMPORARILY_REJECTED (see
          // runtime.advanceAccelerometerCalibration). Treat that as the
          // signal to advance the mock to the next pose prompt.
          const ack = outbound.message as CommandAckMessage
          if (
            ack.command === 0 &&
            ack.result === MAV_RESULT.TEMPORARILY_REJECTED &&
            nextAccelPoseCommandValue > 0
          ) {
            const nextCommandValue = nextAccelPoseCommandValue + 1
            const promptText = accelPosePromptText(nextCommandValue)
            if (promptText) {
              nextAccelPoseCommandValue = nextCommandValue
              responses.push(
                codec.encode(
                  envelope(accelSequence++, {
                    type: 'STATUSTEXT',
                    severity: MAV_SEVERITY.INFO,
                    text: promptText,
                    statusId: 0,
                    chunkSequence: 0
                  })
                ),
                codec.encode(envelope(accelSequence++, buildAccelPosePromptMessage(nextCommandValue)))
              )
            } else {
              // Sixth pose confirmed — finish the calibration.
              nextAccelPoseCommandValue = 0
              accelSentinelStreaming = true
              responses.push(
                codec.encode(
                  envelope(accelSequence++, {
                    type: 'STATUSTEXT',
                    severity: MAV_SEVERITY.INFO,
                    text: 'Accelerometer calibration complete.',
                    statusId: 0,
                    chunkSequence: 0
                  })
                )
              )
            }
          }
          break
        }
        case 'FILE_TRANSFER_PROTOCOL': {
          const request = decodeFtpPayload((outbound.message as FileTransferProtocolMessage).payload)
          const ftpFrames =
            request.opcode === MAV_FTP_OPCODE.BURST_READ_FILE
              ? buildMockFtpBurstFrames(request, ftpSessions, ftpFiles)
              : [handleMockFtpRequest(request, ftpSessions, () => nextFtpSession++, ftpFiles)]
          for (const ftpFrame of ftpFrames) {
            responses.push(
              codec.encode(
                envelope(250, {
                  type: 'FILE_TRANSFER_PROTOCOL',
                  targetNetwork: 0,
                  targetSystem: outbound.header.systemId,
                  targetComponent: outbound.header.componentId,
                  payload: encodeFtpPayload(ftpFrame)
                })
              )
            )
          }
          break
        }
        case 'HEARTBEAT':
          // The GCS heartbeat is the mock's 1 Hz clock for the aftermath
          // streams (see MockScenarioOptions.calibrationAftermath). Off by
          // default: a heartbeat answers with nothing, as before.
          if (calibrationAftermath && magCalReportStreaming) {
            responses.push(codec.encode(envelope(nextDynamicSequence(), buildMagCalReportMessage())))
          }
          if (calibrationAftermath && accelSentinelStreaming) {
            responses.push(codec.encode(envelope(nextDynamicSequence(), buildAccelPosePromptMessage(16777215))))
          }
          break
        case 'LOG_REQUEST_LIST':
          responses.push(...buildLogEntryFrames())
          break
        case 'LOG_REQUEST_DATA': {
          const request = outbound.message as LogRequestDataMessage
          responses.push(...buildLogDataFrames(request.id, request.ofs))
          break
        }
        case 'LOG_REQUEST_END':
          // Acknowledged by the FC leaving log-streaming mode; the mock has
          // no streaming state to tear down, so there is nothing to emit.
          break
        default:
          break
      }

      // DroneCAN inspector: MAV_CMD_CAN_FORWARD activates the bus simulator,
      // and forwarded service requests (GetNodeInfo / param GetSet /
      // ExecuteOpcode) get CAN_FRAME responses so nodes + params populate.
      for (const canFrame of dronecanSim.handleOutbound(outbound.message)) {
        responses.push(codec.encode(envelope(nextDynamicSequence(), canFrame)))
      }

      return responses
    },
    attachDynamicEmitter: (emit) => {
      const stopMotion = attachGuidedMotionEmitter(emit)

      if (!dynamicCadenceMs || dynamicCadenceMs <= 0) {
        // State machine disabled — preserve the static behavior.
        return stopMotion
      }

      // Pin the first tick's wall-clock baseline so battery sag math is
      // independent of however long the test took to wire things up.
      dynamicState.startedAtMs = now()

      const timer = setInterval(() => {
        const frames = tickDynamicState(dynamicState, parameters, codec, nextDynamicSequence, now())
        for (const frame of frames) {
          emit(frame)
        }
        // SCALED_IMU at ~1 Hz, the cadence the runtime asks for. Request-gated
        // like everything else: this is the stream behind the TCAL temperature
        // readout and the board-orientation card, so a dropped
        // LIVE_TELEMETRY_REQUESTS entry goes dark here exactly as it would on
        // hardware instead of passing in the demo.
        // The dynamic tick is slow (seconds), so emit a short burst rather than
        // a single frame: consumers that need to see whether the vehicle is
        // MOVING want consecutive readings, and one frame per tick can never
        // show that. Request-gated like everything else, so a dropped
        // LIVE_TELEMETRY_REQUESTS entry still goes dark exactly as on hardware.
        if (dynamicState.requestedMessageIds.has(MAVLINK_MESSAGE_IDS.SCALED_IMU)) {
          const bootMs = Math.max(0, now() - (dynamicState.startedAtMs || now()))
          for (let frame = 0; frame < 12; frame += 1) {
            emit(codec.encode(envelope(nextDynamicSequence(), scaledImuMessage(bootMs + frame * 100))))
          }
        }

        // Broadcast simulated DroneCAN NodeStatus at ~1 Hz (real-bus cadence)
        // once CAN forwarding is active, so the inspector discovers the nodes.
        dronecanBroadcastAccumMs += dynamicCadenceMs
        if (dronecanBroadcastAccumMs >= 1000) {
          dronecanBroadcastAccumMs = 0
          for (const canFrame of dronecanSim.broadcasts()) {
            emit(codec.encode(envelope(nextDynamicSequence(), canFrame)))
          }
        }
      }, dynamicCadenceMs)

      // Plain-CAN traffic sharing the demo bus, on its own fast timer: the
      // dynamic tick above runs every few seconds, and a bus monitor fed in
      // bursts that far apart shows nothing like a real bus. Silent until
      // forwarding is active (plainTraffic returns nothing before that), and
      // each stream keeps its own period (50 ms .. 2 s).
      const canTrafficTimer = setInterval(() => {
        for (const canFrame of dronecanSim.plainTraffic(Date.now())) {
          emit(codec.encode(envelope(nextDynamicSequence(), canFrame)))
        }
      }, 25)

      // Allow the host process to exit even if the demo bridge is still
      // running — important for the desktop bridge entrypoint.
      for (const handle of [timer, canTrafficTimer]) {
        if (typeof (handle as { unref?: () => void }).unref === 'function') {
          ;(handle as { unref?: () => void }).unref?.()
        }
      }

      return () => {
        clearInterval(timer)
        clearInterval(canTrafficTimer)
        stopMotion()
      }
    }
  }

  /**
   * The guided-setup motion stream. Opt-in via `guidedMotionCadenceMs`, so
   * every existing caller (and every test that omits it) keeps the previous
   * static attitude / stick behavior unchanged.
   */
  function attachGuidedMotionEmitter(emit: (frame: Uint8Array) => void): () => void {
    if (!guidedMotionCadenceMs || guidedMotionCadenceMs <= 0) {
      return () => {}
    }

    let motionTick = 0
    const motionTimer = setInterval(() => {
      motionTick += 1
      const timeBootMs = Math.max(0, now() - (dynamicState.startedAtMs || now()))
      const { rollDeg, pitchDeg } = mockAttitudeForTick(motionTick)
      // Request-gated like everything else. Attitude and RC drive the
      // orientation exercise, the horizon, RC calibration and the endpoints
      // check — the surfaces where a silently-dead stream is most dangerous —
      // so they must be the LEAST willing to paper over a missing request.
      if (dynamicState.requestedMessageIds.has(MAVLINK_MESSAGE_IDS.ATTITUDE)) {
        emit(
          codec.encode(
            envelope(
              nextDynamicSequence(),
              attitudeMessage(timeBootMs, (rollDeg * Math.PI) / 180, (pitchDeg * Math.PI) / 180)
            )
          )
        )
      }

      // Hold the sticks silent through the scripted RC link blip, otherwise
      // this stream would immediately paper over the zero-channel frame the
      // state machine emits and the link loss would never register.
      if (dynamicState.rcLinkStage === 'dropping') {
        emitExtraTelemetry(motionTick, timeBootMs)
        return
      }

      // Request-gated for the same reason as the rest: if the
      // LIVE_TELEMETRY_REQUESTS entry for SERVO_OUTPUT_RAW is ever dropped,
      // the demo readout goes dark exactly as a real flight controller would,
      // instead of passing while hardware fails.
      if (dynamicState.requestedMessageIds.has(MAVLINK_MESSAGE_IDS.SERVO_OUTPUT_RAW)) {
        emit(
          codec.encode(
            envelope(nextDynamicSequence(), servoOutputRawMessage(timeBootMs * 1000, motionTick))
          )
        )
      }

      if (dynamicState.requestedMessageIds.has(MAVLINK_MESSAGE_IDS.RC_CHANNELS)) {
        emit(
          codec.encode(
            envelope(nextDynamicSequence(), {
              type: 'RC_CHANNELS',
              timeBootMs,
              channelCount: 8,
              channels: mockRcChannelsForTick(motionTick),
              rssi: 100
            })
          )
        )
      }

      emitExtraTelemetry(motionTick, timeBootMs)
    }, guidedMotionCadenceMs)

    // The generically-decoded streams (VFR_HUD, VIBRATION, RAW_IMU, ...) that
    // feed the MAVLink Inspector's plots, after everything above so the typed
    // streams keep their order. The runtime never asks for these by id — a
    // real FC sends them on its SRx_* stream rates — so they ride the ATTITUDE
    // request: nothing streams before the runtime has started live telemetry.
    function emitExtraTelemetry(tick: number, timeBootMs: number): void {
      if (!dynamicState.requestedMessageIds.has(MAVLINK_MESSAGE_IDS.ATTITUDE)) {
        return
      }
      const battery = { voltageV: dynamicState.batteryVoltageV, remainingPercent: dynamicState.batteryRemainingPercent }
      for (const message of mockExtraTelemetryForTick(tick, timeBootMs, battery)) {
        emit(codec.encode(envelope(nextDynamicSequence(), message)))
      }
    }

    if (typeof (motionTimer as { unref?: () => void }).unref === 'function') {
      ;(motionTimer as { unref?: () => void }).unref?.()
    }

    return () => {
      clearInterval(motionTimer)
    }
  }
}

// --- Guided-setup motion choreography ------------------------------------
//
// A deterministic, endlessly repeating rehearsal of the physical actions the
// guided-setup exercises wait for. Frame counts below are in motion ticks, so
// at the demo's 250 ms cadence the attitude loop runs ~13 s and the stick loop
// ~15 s — long enough to read on screen, short enough that an operator who
// starts an exercise sees it complete without waiting.
//
// Both loops are pure functions of the tick index: no wall clock, no RNG, so a
// replayed or re-run session produces the identical stream.

/** Degrees of tilt held during the pitch/roll legs. The orientation exercise
 *  needs |angle| > 12; 22 clears it with margin for the ramp in/out. */
const MOCK_MOTION_TILT_DEG = 22

interface MockAttitudeLeg {
  ticks: number
  rollDeg: number
  pitchDeg: number
}

// Ordered to match ORIENTATION_EXERCISE_ORDER in the web app (level ->
// pitch-forward -> roll-right), so an exercise started at any point in the loop
// completes within at most two cycles. Nose-forward is NEGATIVE pitch, matching
// ArduPilot's ATTITUDE convention.
const MOCK_ATTITUDE_LEGS: MockAttitudeLeg[] = [
  { ticks: 12, rollDeg: 0, pitchDeg: 0 },
  { ticks: 12, rollDeg: 0, pitchDeg: -MOCK_MOTION_TILT_DEG },
  { ticks: 8, rollDeg: 0, pitchDeg: 0 },
  { ticks: 12, rollDeg: MOCK_MOTION_TILT_DEG, pitchDeg: 0 },
  { ticks: 8, rollDeg: 0, pitchDeg: 0 }
]

const MOCK_ATTITUDE_LOOP_TICKS = MOCK_ATTITUDE_LEGS.reduce((total, leg) => total + leg.ticks, 0)

/** Ease between legs so the demo horizon glides instead of snapping. */
function easeInOut(progress: number): number {
  return progress < 0.5 ? 2 * progress * progress : 1 - 2 * (1 - progress) * (1 - progress)
}

export function mockAttitudeForTick(tick: number): { rollDeg: number; pitchDeg: number } {
  const loopTick = ((tick % MOCK_ATTITUDE_LOOP_TICKS) + MOCK_ATTITUDE_LOOP_TICKS) % MOCK_ATTITUDE_LOOP_TICKS
  let offset = 0
  for (let index = 0; index < MOCK_ATTITUDE_LEGS.length; index += 1) {
    const leg = MOCK_ATTITUDE_LEGS[index]
    if (loopTick < offset + leg.ticks) {
      const previous = MOCK_ATTITUDE_LEGS[(index - 1 + MOCK_ATTITUDE_LEGS.length) % MOCK_ATTITUDE_LEGS.length]
      // Ramp over the first third of the leg, then hold — the exercise samples
      // the held portion, so the target angle is stable while it checks.
      const legProgress = (loopTick - offset) / leg.ticks
      const blend = easeInOut(Math.min(1, legProgress / 0.34))
      return {
        rollDeg: previous.rollDeg + (leg.rollDeg - previous.rollDeg) * blend,
        pitchDeg: previous.pitchDeg + (leg.pitchDeg - previous.pitchDeg) * blend
      }
    }
    offset += leg.ticks
  }
  return { rollDeg: 0, pitchDeg: 0 }
}

interface MockStickLeg {
  ticks: number
  /** 1-based RC channel this leg moves; every other channel sits at rest. */
  channelNumber?: number
  pwm?: number
}

// One axis at a time, in RCMAP order (roll=1, pitch=2, throttle=3, yaw=4), with
// a rest gap between axes. The gap matters: RC mapping locks onto the channel
// that moves ALONE, so overlapping legs would make it ambiguous.
//
// Each axis sweeps to the wrong end FIRST and finishes on its named positive
// direction (roll right, pitch up, throttle up, yaw right), because the
// direction latch keeps the last decisive sample. Pitch "up" is stick-back =
// LOW pwm, which the demo deliberately reads as reversed while RC2_REVERSED=0 —
// that is the teaching moment the Receiver tab's direction card exists for, and
// it flips to correct as soon as the operator writes RC2_REVERSED=1.
const MOCK_STICK_REST_PWM: Record<number, number> = { 1: 1500, 2: 1500, 3: 1100, 4: 1500 }
const MOCK_STICK_LEGS: MockStickLeg[] = [
  { ticks: 4 },
  { ticks: 5, channelNumber: 1, pwm: 1200 },
  { ticks: 6, channelNumber: 1, pwm: 1800 },
  { ticks: 4 },
  { ticks: 5, channelNumber: 2, pwm: 1800 },
  { ticks: 6, channelNumber: 2, pwm: 1200 },
  { ticks: 4 },
  { ticks: 6, channelNumber: 3, pwm: 1900 },
  { ticks: 4 },
  { ticks: 5, channelNumber: 4, pwm: 1200 },
  { ticks: 6, channelNumber: 4, pwm: 1800 },
  { ticks: 4 }
]

const MOCK_STICK_LOOP_TICKS = MOCK_STICK_LEGS.reduce((total, leg) => total + leg.ticks, 0)

export function mockRcChannelsForTick(tick: number): number[] {
  const loopTick = ((tick % MOCK_STICK_LOOP_TICKS) + MOCK_STICK_LOOP_TICKS) % MOCK_STICK_LOOP_TICKS
  const channels = [
    MOCK_STICK_REST_PWM[1],
    MOCK_STICK_REST_PWM[2],
    MOCK_STICK_REST_PWM[3],
    MOCK_STICK_REST_PWM[4],
    // CH5/CH6 are the endpoint exercise's optional switch channels. They toggle
    // on a slow independent divisor so the capture can see both ends.
    tick % 40 < 20 ? 1000 : 2000,
    tick % 60 < 30 ? 1000 : 2000,
    1500,
    1500,
    // CH9..CH16: a 16-channel link, as most CRSF/ELRS receivers are. Spread
    // across the range so each row's bar is visibly its own channel.
    1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900
  ]

  let offset = 0
  for (const leg of MOCK_STICK_LEGS) {
    if (loopTick < offset + leg.ticks) {
      if (leg.channelNumber !== undefined && leg.pwm !== undefined) {
        channels[leg.channelNumber - 1] = leg.pwm
      }
      return channels
    }
    offset += leg.ticks
  }
  return channels
}

interface DynamicMockState {
  startedAtMs: number
  batteryVoltageV: number
  batteryRemainingPercent: number
  // Tracks how far through the sag profile we've progressed so we can floor
  // the voltage at BATT_CRT_VOLT and emit landing STATUSTEXT exactly once.
  batterySagStage: 'nominal' | 'low' | 'critical' | 'landed'
  rcLinkStage: 'healthy' | 'dropping' | 'recovering' | 'recovered'
  ekfStage: 'idle' | 'fired' | 'cleared'
  // Number of ticks observed. Used to schedule one-shot transitions
  // deterministically without relying on wall-clock math inside the test.
  tickCount: number
  // Set when the runtime asks for MSG_ESC_TELEMETRY. Latched rather than
  // always-on so the demo cannot pass while the real request is missing.
  escTelemetryRequested: boolean
  /**
   * Every message id the runtime has asked for with SET_MESSAGE_INTERVAL.
   *
   * The demo emits a live message ONLY if its id is in here, which is the whole
   * point: ArduCopter's SRx_* defaults are all zero, so a real flight
   * controller streams nothing unasked. Emitting unconditionally is what let
   * the optical-flow and ESC-telemetry bugs pass a full green e2e suite while
   * being stone dead on hardware — and it left the two highest-stakes surfaces,
   * stick input and attitude, unguarded.
   */
  requestedMessageIds: Set<number>
}

function createDynamicState(): DynamicMockState {
  return {
    startedAtMs: 0,
    // Start a hair above the low threshold so the very first tick already
    // moves the needle. Real ArduCopter flights start higher, but the
    // configurator demo wants visible motion within seconds.
    batteryVoltageV: 16.42,
    batteryRemainingPercent: 72,
    batterySagStage: 'nominal',
    rcLinkStage: 'healthy',
    ekfStage: 'idle',
    tickCount: 0,
    escTelemetryRequested: false,
    requestedMessageIds: new Set<number>()
  }
}

function tickDynamicState(
  state: DynamicMockState,
  parameters: ParameterState,
  codec: MavlinkV2Codec,
  nextSequence: () => number,
  nowMs: number
): Uint8Array[] {
  state.tickCount += 1
  const frames: Uint8Array[] = []

  // --- Battery sag --------------------------------------------------------
  // Drop voltage by a fixed step until we cross BATT_LOW_VOLT, then
  // BATT_CRT_VOLT, then "land" and freeze. STATUSTEXT for each boundary.
  const lowThresholdV = parameters.BATT_LOW_VOLT ?? 14.4
  const criticalThresholdV = parameters.BATT_CRT_VOLT ?? 13.8
  const sagStepV = 0.18

  if (state.batterySagStage !== 'landed') {
    state.batteryVoltageV = Math.max(state.batteryVoltageV - sagStepV, criticalThresholdV)
    state.batteryRemainingPercent = Math.max(state.batteryRemainingPercent - 4, 5)

    if (state.batterySagStage === 'nominal' && state.batteryVoltageV <= lowThresholdV) {
      state.batterySagStage = 'low'
      frames.push(
        encodeStatusText(
          codec,
          nextSequence,
          MAV_SEVERITY.WARNING,
          'Battery 1 low: switch to land soon.'
        )
      )
    } else if (state.batterySagStage === 'low' && state.batteryVoltageV <= criticalThresholdV) {
      state.batterySagStage = 'critical'
      frames.push(
        encodeStatusText(
          codec,
          nextSequence,
          MAV_SEVERITY.CRITICAL,
          'Battery 1 critical: land immediately.'
        )
      )
    } else if (state.batterySagStage === 'critical') {
      // Hold at the critical threshold for a beat, then "land" and stop
      // sagging. The land step emits a final STATUSTEXT and freezes voltage.
      state.batterySagStage = 'landed'
      frames.push(
        encodeStatusText(
          codec,
          nextSequence,
          MAV_SEVERITY.INFO,
          'Landed safely. Battery sag held at critical threshold.'
        )
      )
    }
  }

  // SYS_STATUS carries battery voltage AND every sensor-presence chip, so an
  // ungated one here would have masked a missing request for both.
  if (state.requestedMessageIds.has(MAVLINK_MESSAGE_IDS.SYS_STATUS)) {
    frames.push(
      codec.encode(
        envelope(
          nextSequence(),
          sysStatusMessage(
            Math.round(state.batteryVoltageV * 1000),
            state.batteryRemainingPercent
          )
        )
      )
    )
  }

  // --- RC link blip -------------------------------------------------------
  // On the third tick, drop the RC link for one tick, then recover. The
  // configurator's liveVerification.rcInput.verified flips false when
  // channelCount is 0, so we send a zero-channel RC_CHANNELS frame.
  if (state.rcLinkStage === 'healthy' && state.tickCount === 3) {
    state.rcLinkStage = 'dropping'
    frames.push(encodeRcChannels(codec, nextSequence, nowMs - state.startedAtMs, true))
    frames.push(
      encodeStatusText(
        codec,
        nextSequence,
        MAV_SEVERITY.WARNING,
        'RC link lost: failsafe triggered.'
      )
    )
  } else if (state.rcLinkStage === 'dropping') {
    state.rcLinkStage = 'recovering'
    frames.push(encodeRcChannels(codec, nextSequence, nowMs - state.startedAtMs, false))
    frames.push(
      encodeStatusText(
        codec,
        nextSequence,
        MAV_SEVERITY.INFO,
        'RC link recovered.'
      )
    )
  } else if (state.rcLinkStage === 'recovering') {
    state.rcLinkStage = 'recovered'
  }

  // --- EKF action notice --------------------------------------------------
  // Fire once on the fourth tick. Reuses STATUSTEXT — the runtime's
  // failsafe banner reads any message containing "EKF" with a WARNING or
  // higher severity.
  if (state.ekfStage === 'idle' && state.tickCount === 4) {
    state.ekfStage = 'fired'
    const ekfAction = parameters.FS_EKF_ACTION ?? 1
    frames.push(
      encodeStatusText(
        codec,
        nextSequence,
        MAV_SEVERITY.WARNING,
        `EKF variance: FS_EKF_ACTION=${ekfAction} engaged.`
      )
    )
  } else if (state.ekfStage === 'fired') {
    state.ekfStage = 'cleared'
    frames.push(
      encodeStatusText(
        codec,
        nextSequence,
        MAV_SEVERITY.INFO,
        'EKF variance cleared.'
      )
    )
  }

  // --- Rangefinder ---------------------------------------------------------
  // Keep the downward lidar alive for as long as the demo runs, walking the
  // distance so the Status & Info card reads as a live measurement rather
  // than a value frozen at connect. Gated on RNGFND1_TYPE so a test using
  // ?demoParamOverrides=RNGFND1_TYPE:0 gets a genuinely unconfigured
  // rangefinder — no card, and no stray frames contradicting that.
  // Gated on the REQUEST as well as the parameter. Parameter-only gating
  // undercut the discipline the one-shot path documents: dropping the
  // LIVE_TELEMETRY_REQUESTS entry would have stopped the one-shot while this
  // tick kept the card alive, so the regression guard did not actually hold.
  if (
    (parameters.RNGFND1_TYPE ?? 0) !== 0 &&
    state.requestedMessageIds.has(MAVLINK_MESSAGE_IDS.DISTANCE_SENSOR)
  ) {
    frames.push(
      codec.encode(
        envelope(
          nextSequence(),
          distanceSensorMessage(
            Math.max(0, nowMs - (state.startedAtMs || nowMs)),
            mockRangefinderDistanceCmForTick(state.tickCount)
          )
        )
      )
    )
  }

  // --- ESC telemetry -------------------------------------------------------
  // Only once the runtime has asked for the stream, mirroring hardware.
  if (state.escTelemetryRequested) {
    frames.push(codec.encode(envelope(nextSequence(), escTelemetryMessage(state.tickCount))))
  }

  return frames
}

function encodeStatusText(
  codec: MavlinkV2Codec,
  nextSequence: () => number,
  severity: number,
  text: string
): Uint8Array {
  return codec.encode(
    envelope(nextSequence(), {
      type: 'STATUSTEXT',
      severity,
      text,
      statusId: 0,
      chunkSequence: 0
    })
  )
}

function encodeRcChannels(
  codec: MavlinkV2Codec,
  nextSequence: () => number,
  timeBootMs: number,
  dropped: boolean
): Uint8Array {
  if (dropped) {
    return codec.encode(
      envelope(nextSequence(), {
        type: 'RC_CHANNELS',
        timeBootMs: Math.max(0, timeBootMs),
        channelCount: 0,
        channels: [0, 0, 0, 0, 0, 0, 0, 0],
        rssi: 0
      })
    )
  }
  return codec.encode(envelope(nextSequence(), rcChannelsMessage(Math.max(0, timeBootMs))))
}

function isAccelerometerCalibration(message: CommandLongMessage): boolean {
  return message.command === MAV_CMD.PREFLIGHT_CALIBRATION && message.params[4] === 1
}

// Pose prompts mirror the STATUSTEXT strings real ArduPilot emits between
// ACCELCAL_VEHICLE_POS commands. The runtime keys its UI off these texts and
// off the accompanying ACCELCAL_VEHICLE_POS COMMAND_LONG (commandValue 1..6).
const ACCEL_POSE_PROMPT_TEXTS: Record<number, string> = {
  2: 'Place vehicle on its LEFT side.',
  3: 'Place vehicle on its RIGHT side.',
  4: 'Place vehicle nose down.',
  5: 'Place vehicle nose up.',
  6: 'Place vehicle on its back.'
}

function accelPosePromptText(commandValue: number): string | undefined {
  return ACCEL_POSE_PROMPT_TEXTS[commandValue]
}

function buildAccelPosePromptMessage(commandValue: number): CommandLongMessage {
  return {
    type: 'COMMAND_LONG',
    command: MAV_CMD.ACCELCAL_VEHICLE_POS,
    targetSystem: 0,
    targetComponent: 0,
    confirmation: 0,
    params: [commandValue, 0, 0, 0, 0, 0, 0]
  }
}

interface MockFtpPayload {
  seqNumber: number
  session: number
  opcode: number
  size: number
  reqOpcode: number
  burstComplete: number
  offset: number
  data: Uint8Array
}

function decodeFtpPayload(bytes: Uint8Array): MockFtpPayload {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const size = bytes[4] ?? 0
  return {
    seqNumber: view.getUint16(0, true),
    session: bytes[2] ?? 0,
    opcode: bytes[3] ?? 0,
    size,
    reqOpcode: bytes[5] ?? 0,
    burstComplete: bytes[6] ?? 0,
    offset: view.getUint32(8, true),
    data: bytes.slice(12, 12 + size)
  }
}

function encodeFtpPayload(payload: MockFtpPayload): Uint8Array {
  const bytes = new Uint8Array(251)
  const view = new DataView(bytes.buffer)
  view.setUint16(0, payload.seqNumber, true)
  bytes[2] = payload.session & 0xff
  bytes[3] = payload.opcode & 0xff
  bytes[4] = payload.size & 0xff
  bytes[5] = payload.reqOpcode & 0xff
  bytes[6] = payload.burstComplete & 0xff
  view.setUint32(8, payload.offset >>> 0, true)
  bytes.set(payload.data.slice(0, Math.min(payload.size, 239)), 12)
  return bytes
}

function handleMockFtpRequest(
  request: MockFtpPayload,
  sessions: Map<number, { path: string; mode: 'read' | 'write' }>,
  allocateSession: () => number,
  files: MockFtpFileMap
): MockFtpPayload {
  switch (request.opcode) {
    case MAV_FTP_OPCODE.LIST_DIRECTORY: {
      const path = normalizeMockFtpPath(new TextDecoder().decode(request.data).replace(/\0+$/, ''))
      const entries = listMockDirectoryEntries(files, path)
      if (!entries) {
        return ftpNak(request, MAV_FTP_ERR.FILE_NOT_FOUND)
      }
      if (request.offset >= entries.length) {
        return ftpNak(request, MAV_FTP_ERR.EOF)
      }

      const data = encodeMockDirectoryEntries(entries, request.offset)
      if (data.length === 0) {
        return ftpNak(request, MAV_FTP_ERR.EOF)
      }

      return ftpAck(request, {
        size: data.length,
        offset: request.offset,
        data
      })
    }
    case MAV_FTP_OPCODE.OPEN_FILE_RO: {
      const path = normalizeMockFtpPath(new TextDecoder().decode(request.data).replace(/\0+$/, ''))
      const fileBytes = files.get(path)
      if (!fileBytes) {
        return ftpNak(request, MAV_FTP_ERR.FILE_NOT_FOUND)
      }

      const session = allocateSession()
      sessions.set(session, { path, mode: 'read' })
      const data = new Uint8Array(4)
      // ArduPilot `@`-mounted virtual files (@SYS/@PARAM/…) are generated
      // on the fly and report size 0 on OPEN; the client must read them
      // until the EOF NAK. Real files report their length. Mirror that so
      // the mock exercises the read-until-EOF termination path.
      const reportedSize = path.startsWith('@') ? 0 : fileBytes.length
      new DataView(data.buffer).setUint32(0, reportedSize, true)
      return ftpAck(request, {
        session,
        size: 4,
        data
      })
    }
    case MAV_FTP_OPCODE.READ_FILE: {
      const session = sessions.get(request.session)
      if (!session || session.mode !== 'read') {
        return ftpNak(request, MAV_FTP_ERR.INVALID_SESSION)
      }
      const fileBytes = files.get(session.path)
      if (!fileBytes) {
        return ftpNak(request, MAV_FTP_ERR.FILE_NOT_FOUND)
      }
      if (request.offset >= fileBytes.length) {
        return ftpNak(request, MAV_FTP_ERR.EOF)
      }

      const end = Math.min(request.offset + request.size, fileBytes.length)
      const data = fileBytes.slice(request.offset, end)
      return ftpAck(request, {
        session: request.session,
        size: data.length,
        offset: request.offset,
        data
      })
    }
    case MAV_FTP_OPCODE.CREATE_FILE: {
      const path = normalizeMockFtpPath(new TextDecoder().decode(request.data).replace(/\0+$/, ''))
      const parentPath = parentMockFtpPath(path)
      if (!parentPath || !directoryExists(files, parentPath)) {
        return ftpNak(request, MAV_FTP_ERR.FILE_NOT_FOUND)
      }
      if (files.has(path)) {
        return ftpNak(request, MAV_FTP_ERR.FILE_EXISTS)
      }

      const session = allocateSession()
      files.set(path, new Uint8Array(0))
      sessions.set(session, { path, mode: 'write' })
      return ftpAck(request, {
        session
      })
    }
    case MAV_FTP_OPCODE.WRITE_FILE: {
      const session = sessions.get(request.session)
      if (!session || session.mode !== 'write') {
        return ftpNak(request, MAV_FTP_ERR.INVALID_SESSION)
      }

      const currentBytes = files.get(session.path) ?? new Uint8Array(0)
      const writeBytes = request.data.slice(0, request.size)
      const nextBytes = new Uint8Array(Math.max(currentBytes.length, request.offset + writeBytes.length))
      nextBytes.set(currentBytes)
      nextBytes.set(writeBytes, request.offset)
      files.set(session.path, nextBytes)
      return ftpAck(request, {
        session: request.session
      })
    }
    case MAV_FTP_OPCODE.REMOVE_FILE: {
      const path = normalizeMockFtpPath(new TextDecoder().decode(request.data).replace(/\0+$/, ''))
      if (!files.has(path)) {
        return ftpNak(request, MAV_FTP_ERR.FILE_NOT_FOUND)
      }
      files.delete(path)
      return ftpAck(request)
    }
    case MAV_FTP_OPCODE.REMOVE_DIRECTORY: {
      const path = normalizeMockFtpPath(new TextDecoder().decode(request.data).replace(/\0+$/, ''))
      if (!directoryExists(files, path)) {
        return ftpNak(request, MAV_FTP_ERR.FILE_NOT_FOUND)
      }
      if (path === '@SYS' || listMockDirectoryEntries(files, path)?.length) {
        return ftpNak(request, MAV_FTP_ERR.FAIL)
      }
      return ftpAck(request)
    }
    case MAV_FTP_OPCODE.TERMINATE_SESSION:
      sessions.delete(request.session)
      return ftpAck(request, {
        session: request.session
      })
    case MAV_FTP_OPCODE.RESET_SESSIONS:
      sessions.clear()
      return ftpAck(request)
    default:
      return ftpNak(request, MAV_FTP_ERR.UNKNOWN_COMMAND)
  }
}

// BURST_READ_FILE streams many data packets per request (unlike READ_FILE's
// one-chunk-per-round-trip), so it returns an array of frames rather than a
// single response. The mock streams the whole file from the requested offset
// in one burst and sets burstComplete on the final packet.
function buildMockFtpBurstFrames(
  request: MockFtpPayload,
  sessions: Map<number, { path: string; mode: 'read' | 'write' }>,
  files: MockFtpFileMap
): MockFtpPayload[] {
  const session = sessions.get(request.session)
  if (!session || session.mode !== 'read') {
    return [ftpNak(request, MAV_FTP_ERR.INVALID_SESSION)]
  }
  const fileBytes = files.get(session.path)
  if (!fileBytes) {
    return [ftpNak(request, MAV_FTP_ERR.FILE_NOT_FOUND)]
  }
  if (request.offset >= fileBytes.length) {
    return [ftpNak(request, MAV_FTP_ERR.EOF)]
  }

  const chunkSize = request.size > 0 ? Math.min(request.size, 239) : 239
  const frames: MockFtpPayload[] = []
  let offset = request.offset
  while (offset < fileBytes.length) {
    const end = Math.min(offset + chunkSize, fileBytes.length)
    const data = fileBytes.slice(offset, end)
    frames.push(
      ftpAck(request, {
        session: request.session,
        size: data.length,
        offset,
        data,
        burstComplete: end >= fileBytes.length ? 1 : 0
      })
    )
    offset = end
  }
  return frames
}

// Deterministic dataflash-log bytes so a burst download has stable content to
// assert against. Sizes are chosen to span several 239-byte burst packets.
function makeMockLogBytes(seed: number, length: number): Uint8Array {
  const bytes = new Uint8Array(length)
  for (let index = 0; index < length; index += 1) {
    bytes[index] = (index + seed) & 0xff
  }
  return bytes
}

/**
 * Stand-ins for the two files the expert bootloader hash preview reads.
 *
 * `@ROMFS/bootloader.bin` is the image a real firmware would flash;
 * `@SYS/flash.bin` is the program flash mapped from 0x08000000, whose leading
 * bytes are the installed bootloader. The mock deliberately makes the two
 * DIFFER in one byte at the very start, so the demo exercises the interesting
 * verdict ("the bootloader will change") rather than the trivially-equal one,
 * and so a comparison that only looked at the length would be caught.
 *
 * Size is a realistic ~48 KB bootloader. flash.bin is longer than that on
 * purpose: a reader that fails to bound its prefix read would pull the whole
 * thing and produce a spurious mismatch.
 */
const MOCK_BOOTLOADER_BYTES = 48 * 1024

function createMockEmbeddedBootloaderBytes(): Uint8Array {
  const bytes = makeMockLogBytes(0x5a, MOCK_BOOTLOADER_BYTES)
  bytes[0] = 0xe1
  return bytes
}

function createMockFlashRegionBytes(): Uint8Array {
  // Same content, one differing leading byte — an "older" installed bootloader.
  const bytes = makeMockLogBytes(0x5a, MOCK_BOOTLOADER_BYTES * 2)
  bytes[0] = 0xd0
  return bytes
}

// Build a valid @VTX/vtxtable.dat blob for the demo so the VTX view shows the
// real band/frequency table editor (feature-detected) instead of the "Table
// not available" preview. Self-contained (protocol-mavlink can't import the
// ardupilot-core codec) — byte format + CRC match AP_VideoTX_Table::serialize.
function mockVtxCrc32(bytes: Uint8Array, length: number): number {
  let crc = 0
  for (let i = 0; i < length; i += 1) {
    let c = (crc ^ bytes[i]) & 0xff
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? (0xedb88320 ^ (c >>> 1)) >>> 0 : c >>> 1
    }
    crc = (c ^ (crc >>> 8)) >>> 0
  }
  return crc >>> 0
}

function createMockVtxTableBytes(): Uint8Array {
  const NAME_LEN = 8
  const numChannels = 8
  const bands = [
    { name: 'Boscam A', letter: 'A', factory: true, freq: [5865, 5845, 5825, 5805, 5785, 5765, 5745, 5725] },
    { name: 'Raceband', letter: 'R', factory: true, freq: [5658, 5695, 5732, 5769, 5806, 5843, 5880, 5917] },
    { name: 'Fatshark', letter: 'F', factory: true, freq: [5740, 5760, 5780, 5800, 5820, 5840, 5860, 5880] }
  ]
  // VERSION 2: bands only. Power levels are parameters now (VTX_PWRTBL_EN /
  // VTX_PWRTBL1..6), seeded in mockParameters — a demo blob that still carried
  // a power section would not be the shape any real board reports.
  const size = 5 + bands.length * (NAME_LEN + 2 + numChannels * 2) + 4
  const buf = new Uint8Array(size)
  let o = 0
  buf[o++] = 0x54 // magic 0x5654 LE ('VT')
  buf[o++] = 0x56
  buf[o++] = 2 // version
  buf[o++] = bands.length
  buf[o++] = numChannels
  for (const band of bands) {
    for (let i = 0; i < NAME_LEN; i += 1) buf[o + i] = i < band.name.length ? band.name.charCodeAt(i) : 0
    o += NAME_LEN
    buf[o++] = band.letter.charCodeAt(0)
    buf[o++] = band.factory ? 1 : 0
    for (let c = 0; c < numChannels; c += 1) {
      buf[o++] = band.freq[c] & 0xff
      buf[o++] = (band.freq[c] >> 8) & 0xff
    }
  }
  const crc = mockVtxCrc32(buf, o)
  buf[o++] = crc & 0xff
  buf[o++] = (crc >> 8) & 0xff
  buf[o++] = (crc >> 16) & 0xff
  buf[o++] = (crc >> 24) & 0xff
  return buf
}

// OSD message shorthand table (@OSD/shorthand.dat, ArduPilot fork). Same blob
// shape as the VTX table: magic 'OS'/version/count, count×(from[16]+to[10]), CRC.
function createMockOsdShorthandBytes(): Uint8Array {
  const FROM_LEN = 16
  const TO_LEN = 10
  const entries = [
    { from: 'PreArm:', to: 'PA:' },
    { from: 'Arming motors', to: 'ARMED' },
    { from: 'GPS: u-blox', to: 'GPS OK' }
  ]
  const buf = new Uint8Array(4 + entries.length * (FROM_LEN + TO_LEN) + 4)
  let o = 0
  buf[o++] = 0x4f // magic 0x534F LE ('OS')
  buf[o++] = 0x53
  buf[o++] = 1 // version
  buf[o++] = entries.length
  for (const entry of entries) {
    for (let i = 0; i < FROM_LEN; i += 1) buf[o + i] = i < entry.from.length && i < FROM_LEN - 1 ? entry.from.charCodeAt(i) : 0
    o += FROM_LEN
    for (let i = 0; i < TO_LEN; i += 1) buf[o + i] = i < entry.to.length && i < TO_LEN - 1 ? entry.to.charCodeAt(i) : 0
    o += TO_LEN
  }
  const crc = mockVtxCrc32(buf, o)
  buf[o++] = crc & 0xff
  buf[o++] = (crc >> 8) & 0xff
  buf[o++] = (crc >> 16) & 0xff
  buf[o++] = (crc >> 24) & 0xff
  return buf
}

function createMockFtpFiles(): MockFtpFileMap {
  return new Map<string, Uint8Array>([
    ['@SYS/uarts.txt', mockUartsBytes.slice()],
    // OSD message shorthand table (@OSD FTP mount, fork feature) — present so the
    // demo shows the shorthand editor and supports read/write round-trips.
    ['@OSD/shorthand.dat', createMockOsdShorthandBytes()],
    // VTX band/power table (@VTX FTP mount) — present so the demo Copter shows
    // the real table editor. Non-Copter/other demos can omit it to exercise the
    // "Table not available" preview fallback.
    ['@VTX/vtxtable.dat', createMockVtxTableBytes()],
    ['@SYS/timers.txt', mockTimersBytes.slice()],
    // A hard-fault crash dump (AP_HAL_ChibiOS crashdump.c, exposed read-only
    // as @SYS/crash_dump.bin). Contents do not matter to the browser.
    ['@SYS/crash_dump.bin', new Uint8Array(256)],
    // Bootloader identity pair — see createMockEmbeddedBootloaderBytes.
    ['@ROMFS/bootloader.bin', createMockEmbeddedBootloaderBytes()],
    ['@SYS/flash.bin', createMockFlashRegionBytes()],
    ['@SYS/scripts/autorun.lua', mockAutorunScriptBytes.slice()],
    ['@SYS/scripts/hello.lua', mockHelloScriptBytes.slice()],
    // SD-card Lua scripts directory (/APM/scripts) — what the Lua Scripts tab
    // lists. Seeded so the demo shows an installed script and supports
    // install/upload/remove round-trips against the mock FTP write/delete path.
    ['/APM/scripts/hello.lua', mockHelloScriptBytes.slice()],
    // Onboard dataflash logs, downloaded via BURST_READ_FILE from /APM/LOGS.
    ['/APM/LOGS/00000001.BIN', makeMockLogBytes(1, 600)],
    ['/APM/LOGS/00000002.BIN', makeMockLogBytes(2, 528)]
  ])
}

function normalizeMockFtpPath(path: string): string {
  const trimmed = path.trim()
  if (!trimmed) {
    return '@SYS'
  }
  if (trimmed === '/') {
    return trimmed
  }
  const collapsed = trimmed.replace(/\/+/g, '/')
  if (/^@[A-Za-z0-9_-]+$/.test(collapsed)) {
    return collapsed
  }
  return collapsed.replace(/\/+$/, '')
}

function parentMockFtpPath(path: string): string | undefined {
  const normalizedPath = normalizeMockFtpPath(path)
  if (normalizedPath === '/' || /^@[A-Za-z0-9_-]+$/.test(normalizedPath)) {
    return undefined
  }
  const separatorIndex = normalizedPath.lastIndexOf('/')
  return separatorIndex > 0 ? normalizedPath.slice(0, separatorIndex) : undefined
}

function directoryExists(files: MockFtpFileMap, path: string): boolean {
  const normalizedPath = normalizeMockFtpPath(path)
  // Always-present virtual mounts. @VTX is backed by AP_VideoTX's RAM table,
  // so it exists even after vtxtable.dat is deleted mid-overwrite (an
  // overwriting upload does REMOVE_FILE then CREATE_FILE; without this the
  // mount would vanish between the two and the re-create would fail).
  if (normalizedPath === '@SYS' || normalizedPath === '@VTX' || normalizedPath === '@OSD') {
    return true
  }
  const prefix = `${normalizedPath}/`
  return [...files.keys()].some((filePath) => filePath.startsWith(prefix))
}

function listMockDirectoryEntries(files: MockFtpFileMap, path: string): Array<{ kind: 'file' | 'directory'; name: string; sizeBytes?: number }> | undefined {
  const normalizedPath = normalizeMockFtpPath(path)
  if (!directoryExists(files, normalizedPath)) {
    return undefined
  }

  const prefix = normalizedPath === '/' ? '/' : `${normalizedPath}/`
  const entries = new Map<string, { kind: 'file' | 'directory'; name: string; sizeBytes?: number }>()

  files.forEach((bytes, filePath) => {
    if (!filePath.startsWith(prefix)) {
      return
    }

    const remainder = filePath.slice(prefix.length)
    if (!remainder) {
      return
    }

    const slashIndex = remainder.indexOf('/')
    if (slashIndex === -1) {
      entries.set(remainder, {
        kind: 'file',
        name: remainder,
        sizeBytes: bytes.length
      })
      return
    }

    const directoryName = remainder.slice(0, slashIndex)
    if (!entries.has(directoryName)) {
      entries.set(directoryName, {
        kind: 'directory',
        name: directoryName
      })
    }
  })

  return [...entries.values()].sort((left, right) => {
    if (left.kind !== right.kind) {
      return left.kind === 'directory' ? -1 : 1
    }
    return left.name.localeCompare(right.name, undefined, { sensitivity: 'base', numeric: true })
  })
}

function encodeMockDirectoryEntries(
  entries: Array<{ kind: 'file' | 'directory'; name: string; sizeBytes?: number }>,
  offset: number
): Uint8Array {
  const encoder = new TextEncoder()
  const parts: string[] = []

  for (let index = offset; index < entries.length; index += 1) {
    const entry = entries[index]
    const token = entry.kind === 'directory' ? `D${entry.name}` : `F${entry.name}\t${entry.sizeBytes ?? 0}`
    const nextParts = [...parts, token]
    if (encoder.encode(nextParts.join('\0')).length > 200) {
      break
    }
    parts.push(token)
  }

  return encoder.encode(parts.join('\0'))
}

// The MAVLink FTP server replies with request seq + 1 (ArduPilot
// GCS_FTP.cpp `reply.seq_number = request.seq_number + 1`).
function ftpResponseSeq(request: MockFtpPayload): number {
  return (request.seqNumber + 1) & 0xffff
}

function ftpAck(
  request: MockFtpPayload,
  overrides: Partial<Omit<MockFtpPayload, 'seqNumber' | 'opcode' | 'reqOpcode'>> = {}
): MockFtpPayload {
  return {
    seqNumber: ftpResponseSeq(request),
    session: overrides.session ?? request.session,
    opcode: MAV_FTP_OPCODE.ACK,
    size: overrides.size ?? 0,
    reqOpcode: request.opcode,
    burstComplete: overrides.burstComplete ?? 0,
    offset: overrides.offset ?? request.offset,
    data: overrides.data ?? new Uint8Array(0)
  }
}

function ftpNak(request: MockFtpPayload, errorCode: number): MockFtpPayload {
  return {
    seqNumber: ftpResponseSeq(request),
    session: request.session,
    opcode: MAV_FTP_OPCODE.NAK,
    size: 1,
    reqOpcode: request.opcode,
    burstComplete: 0,
    offset: request.offset,
    data: new Uint8Array([errorCode])
  }
}
