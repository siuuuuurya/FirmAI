import fan_buggy from '../../backend/app/firmware/examples/fan_buggy.ino?raw';
import fan_fixed from '../../backend/app/firmware/examples/fan_fixed.ino?raw';
import temperature_controller_buggy from '../../backend/app/firmware/examples/temperature_controller_buggy.ino?raw';
import temperature_controller from '../../backend/app/firmware/examples/temperature_controller.ino?raw';
export interface FirmwarePreset {
  id: string;
  name: string;
  filename: string;
  category: 'prompt_example' | 'complex_fsm';
  variant: 'buggy' | 'fixed';
  description: string;
  code: string;
}

export const FIRMWARE_PRESETS: FirmwarePreset[] = [
  {
    id: 'fan_buggy',
    name: 'Cooling fan controller',
    filename: 'fan_buggy.ino',
    category: 'prompt_example',
    variant: 'buggy',
    description: 'Exact hackathon prompt example. Fan OFF below 30°C, ON at/above 30°C, error on sensor disconnection. Contains 2 planted bugs (off-by-one at 30°C and missing 1023 disconnect check).',
    code: fan_buggy,
  },
  {
    id: 'fan_fixed',
    name: 'Cooling fan controller',
    filename: 'fan_fixed.ino',
    category: 'prompt_example',
    variant: 'fixed',
    description: 'Golden reference for the cooling fan controller. Complies 100% with R1, R2, R3 (detects both shorted and disconnected sensor states, boundary exact at 30°C).',
    code: fan_fixed,
  },
  {
    id: 'temp_buggy',
    name: 'Temperature controller',
    filename: 'temperature_controller_buggy.ino',
    category: 'complex_fsm',
    variant: 'buggy',
    description: 'Complex multi-state controller with fan, heater, alarm LED, hysteresis, and sensor fault states. Injected with 3 subtle edge-case safety bugs.',
    code: temperature_controller_buggy,
  },
  {
    id: 'temp_golden',
    name: 'Temperature controller',
    filename: 'temperature_controller.ino',
    category: 'complex_fsm',
    variant: 'fixed',
    description: 'Golden reference implementation for the dual heating/cooling controller. All R1-R6 safety requirements and interlocks satisfied.',
    code: temperature_controller,
  },
];

export const SAMPLE_BUGGY_FILENAME = FIRMWARE_PRESETS[0].filename;
export const SAMPLE_BUGGY_SOURCE = FIRMWARE_PRESETS[0].code;
