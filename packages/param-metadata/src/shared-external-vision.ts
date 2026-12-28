// Shared external vision (VISO_*) and EKF source set (EK3_SRC*) parameter
// families. AP_VisualOdom is a single (non-instanced) driver object shared
// verbatim by Copter/Plane/Rover/Sub, and AP_NavEKF_Source likewise.
//
// EVERY value, range, unit and default below was read out of the firmware
// source, not from memory (the standing rule in this repo).
//
// Primary sources:
//   libraries/AP_VisualOdom/AP_VisualOdom.cpp — `AP_VisualOdom::var_info[]`
//   libraries/AP_NavEKF/AP_NavEKF_Source.cpp — `AP_NavEKF_Source::var_info[]`
//   Both read at `origin/master` (2026-12-28).

import type { FirmwareMetadataBundle, ParameterValueOption } from './types.js'

// --- VISO_TYPE ---
// @Values: 0:None,1:MAVLink,2:IntelT265,3:VOXL(ModalAI)
export const VISO_TYPE_OPTIONS: ParameterValueOption[] = [
  { value: 0, label: 'None' },
  { value: 1, label: 'MAVLink' },
  { value: 2, label: 'Intel T265' },
  { value: 3, label: 'VOXL (ModalAI)' }
]

// @Values: 0:Forward, 2:Right, 4:Back, 6:Left, 24:Up, 25:Down
export const VISO_ORIENT_OPTIONS: ParameterValueOption[] = [
  { value: 0, label: 'Forward' },
  { value: 2, label: 'Right' },
  { value: 4, label: 'Back' },
  { value: 6, label: 'Left' },
  { value: 24, label: 'Up' },
  { value: 25, label: 'Down' }
]

// --- EK3 Source Sets ---
// Position horizontal: @Values: 0:None, 3:GPS, 4:Beacon, 6:ExternalNav
export const EK3_SRC_POSXY_OPTIONS: ParameterValueOption[] = [
  { value: 0, label: 'None' },
  { value: 3, label: 'GPS' },
  { value: 4, label: 'Beacon' },
  { value: 6, label: 'ExternalNav' }
]

// Velocity horizontal: @Values: 0:None, 3:GPS, 4:Beacon, 5:OpticalFlow, 6:ExternalNav, 7:WheelEncoder
export const EK3_SRC_VELXY_OPTIONS: ParameterValueOption[] = [
  { value: 0, label: 'None' },
  { value: 3, label: 'GPS' },
  { value: 4, label: 'Beacon' },
  { value: 5, label: 'Optical flow' },
  { value: 6, label: 'ExternalNav' },
  { value: 7, label: 'Wheel encoder' }
]

// Position vertical: @Values: 0:None, 1:Baro, 2:RangeFinder, 3:GPS, 4:Beacon, 6:ExternalNav
export const EK3_SRC_POSZ_OPTIONS: ParameterValueOption[] = [
  { value: 0, label: 'None' },
  { value: 1, label: 'Baro' },
  { value: 2, label: 'Rangefinder' },
  { value: 3, label: 'GPS' },
  { value: 4, label: 'Beacon' },
  { value: 6, label: 'ExternalNav' }
]

// Velocity vertical: @Values: 0:None, 3:GPS, 4:Beacon, 6:ExternalNav
export const EK3_SRC_VELZ_OPTIONS: ParameterValueOption[] = [
  { value: 0, label: 'None' },
  { value: 3, label: 'GPS' },
  { value: 4, label: 'Beacon' },
  { value: 6, label: 'ExternalNav' }
]

// Yaw: @Values: 0:None, 1:Compass, 2:GPS, 3:GPS with Compass Fallback, 6:ExternalNav, 8:GSF
export const EK3_SRC_YAW_OPTIONS: ParameterValueOption[] = [
  { value: 0, label: 'None' },
  { value: 1, label: 'Compass' },
  { value: 2, label: 'GPS' },
  { value: 3, label: 'GPS with compass fallback' },
  { value: 6, label: 'ExternalNav' },
  { value: 8, label: 'GSF' }
]

const EK3_SRC_OPTIONS_BIT_LABELS: ParameterValueOption[] = [
  { value: 0, label: 'Fuse all velocities' },
  { value: 1, label: 'Align ExtNav pos with OptFlow' },
  { value: 3, label: 'Use per-core EKF sources' }
]

function buildEk3SourceSetDefinitions(setIndex: number): FirmwareMetadataBundle['parameters'] {
  const n = setIndex
  const suffix = n === 1 ? '' : n === 2 ? ' (secondary)' : ' (tertiary)'
  return {
    [`EK3_SRC${n}_POSXY`]: {
      id: `EK3_SRC${n}_POSXY`,
      label: `Position XY source${suffix}`,
      description: `Horizontal position source for EKF3 source set ${n}.`,
      category: 'external-vision',
      options: EK3_SRC_POSXY_OPTIONS
    },
    [`EK3_SRC${n}_VELXY`]: {
      id: `EK3_SRC${n}_VELXY`,
      label: `Velocity XY source${suffix}`,
      description: `Horizontal velocity source for EKF3 source set ${n}.`,
      category: 'external-vision',
      options: EK3_SRC_VELXY_OPTIONS
    },
    [`EK3_SRC${n}_POSZ`]: {
      id: `EK3_SRC${n}_POSZ`,
      label: `Position Z source${suffix}`,
      description: `Vertical position source for EKF3 source set ${n}.`,
      category: 'external-vision',
      options: EK3_SRC_POSZ_OPTIONS
    },
    [`EK3_SRC${n}_VELZ`]: {
      id: `EK3_SRC${n}_VELZ`,
      label: `Velocity Z source${suffix}`,
      description: `Vertical velocity source for EKF3 source set ${n}.`,
      category: 'external-vision',
      options: EK3_SRC_VELZ_OPTIONS
    },
    [`EK3_SRC${n}_YAW`]: {
      id: `EK3_SRC${n}_YAW`,
      label: `Yaw source${suffix}`,
      description: `Yaw source for EKF3 source set ${n}.`,
      category: 'external-vision',
      options: EK3_SRC_YAW_OPTIONS
    }
  }
}

export function buildExternalVisionParameterDefinitions(): FirmwareMetadataBundle['parameters'] {
  return {
    VISO_TYPE: {
      id: 'VISO_TYPE',
      label: 'Visual odometry type',
      description: 'Visual odometry camera connection type.',
      category: 'external-vision',
      rebootRequired: true,
      options: VISO_TYPE_OPTIONS
    },
    VISO_POS_X: {
      id: 'VISO_POS_X',
      label: 'Camera X offset',
      description: 'X position of the camera in body frame. Positive X is forward of the origin.',
      category: 'external-vision',
      unit: 'm',
      minimum: -5,
      maximum: 5,
      step: 0.01
    },
    VISO_POS_Y: {
      id: 'VISO_POS_Y',
      label: 'Camera Y offset',
      description: 'Y position of the camera in body frame. Positive Y is to the right of the origin.',
      category: 'external-vision',
      unit: 'm',
      minimum: -5,
      maximum: 5,
      step: 0.01
    },
    VISO_POS_Z: {
      id: 'VISO_POS_Z',
      label: 'Camera Z offset',
      description: 'Z position of the camera in body frame. Positive Z is down from the origin.',
      category: 'external-vision',
      unit: 'm',
      minimum: -5,
      maximum: 5,
      step: 0.01
    },
    VISO_ORIENT: {
      id: 'VISO_ORIENT',
      label: 'Camera orientation',
      description: 'Visual odometry camera orientation.',
      category: 'external-vision',
      options: VISO_ORIENT_OPTIONS
    },
    VISO_SCALE: {
      id: 'VISO_SCALE',
      label: 'Scaling factor',
      description: 'Visual odometry scaling factor applied to position estimates from the sensor.',
      category: 'external-vision'
    },
    VISO_DELAY_MS: {
      id: 'VISO_DELAY_MS',
      label: 'Sensor delay',
      description: 'Visual odometry sensor delay relative to inertial measurements.',
      category: 'external-vision',
      unit: 'ms',
      minimum: 0,
      maximum: 250
    },
    VISO_VEL_M_NSE: {
      id: 'VISO_VEL_M_NSE',
      label: 'Velocity noise',
      description: 'Visual odometry velocity measurement noise.',
      category: 'external-vision',
      unit: 'm/s',
      minimum: 0.05,
      maximum: 5.0
    },
    VISO_POS_M_NSE: {
      id: 'VISO_POS_M_NSE',
      label: 'Position noise',
      description: 'Visual odometry position measurement noise minimum. Used if the sensor provides a lower value (or none).',
      category: 'external-vision',
      unit: 'm',
      minimum: 0.1,
      maximum: 10.0
    },
    VISO_YAW_M_NSE: {
      id: 'VISO_YAW_M_NSE',
      label: 'Yaw noise',
      description: 'Visual odometry yaw measurement noise minimum. Used if the sensor provides a lower value (or none).',
      category: 'external-vision',
      unit: 'rad',
      minimum: 0.05,
      maximum: 1.0
    },
    VISO_QUAL_MIN: {
      id: 'VISO_QUAL_MIN',
      label: 'Minimum quality',
      description: 'Only send visual odometry to EKF if quality is above this value. -1 to always send, 0 to send if good or unknown.',
      category: 'external-vision',
      unit: '%',
      minimum: -1,
      maximum: 100
    },
    EK3_SRC_OPTIONS: {
      id: 'EK3_SRC_OPTIONS',
      label: 'Source options',
      description: 'EKF source options. Fuse all velocities, align external nav position when using optical flow, or use per-core sources.',
      category: 'external-vision',
      bitmask: true,
      options: EK3_SRC_OPTIONS_BIT_LABELS
    },
    ...buildEk3SourceSetDefinitions(1),
    ...buildEk3SourceSetDefinitions(2),
    ...buildEk3SourceSetDefinitions(3)
  }
}
