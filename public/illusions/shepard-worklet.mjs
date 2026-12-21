/*
Copyright 2026 Myles Borins

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
*/
/* global AudioWorkletProcessor, registerProcessor, sampleRate */
import { ShepardCore } from './shepard-dsp.mjs';

class ShepardRissetProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const opts = (options && options.processorOptions) || {};
    this.core = new ShepardCore(sampleRate, opts);
    this.frameCount = 0;
    this.stopped = false;

    this.port.onmessage = (event) => {
      if (!event.data) return;
      if (event.data.type === 'stop') {
        this.stopped = true;
      } else if (event.data.type === 'params') {
        this.core.setParams(event.data.params);
      }
    };
  }

  process(_inputs, outputs) {
    if (this.stopped) return false;
    const output = outputs[0];
    if (!output || !output.length) return true;

    const channel0 = output[0];
    this.core.fillBuffer(channel0);

    for (let ch = 1; ch < output.length; ch++) {
      output[ch].set(channel0);
    }

    // Report exact phase back to main thread ~30x/sec for ASCII visualizer sync
    this.frameCount++;
    if (this.frameCount >= 12) {
      this.frameCount = 0;
      this.port.postMessage({
        octavePhase: this.core.octavePhase
      });
    }

    return true;
  }
}

registerProcessor('shepard-risset-processor', ShepardRissetProcessor);
