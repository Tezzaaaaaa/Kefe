import type { ControlDefinition, FrameBase, VisualiserRenderer } from '@/engine/contracts';
import type { LayerConfig } from '@/domain/project';

export interface VisualiserOptions {
  id: string;
  name: string;
  description: string;
  category: string;
  controls: ControlDefinition[];
  defaultConfig?: LayerConfig;
  draw: (frame: FrameBase) => boolean | void;
}

/** Small factory shared by the imported visualiser scenes. */
export function makeEffect(options: VisualiserOptions): VisualiserRenderer {
  const defaultConfig: LayerConfig = {};
  for (const control of options.controls) defaultConfig[control.key] = control.default;
  Object.assign(defaultConfig, options.defaultConfig);
  return {
    kind: 'visualiser',
    id: options.id,
    name: options.name,
    description: options.description,
    category: options.category,
    controls: options.controls,
    defaultConfig,
    draw(frame) {
      options.draw(frame);
    },
  };
}
