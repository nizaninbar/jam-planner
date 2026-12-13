import { useState } from 'react';
import type { Band } from '../types/band';
import { clampBeats, clampBpm } from '../utils/metronome';
import { BandLinks } from './BandLinks';
import { Metronome } from './Metronome';

interface ToolsViewProps {
  band: Band;
  canEdit: boolean;
  apply: (next: Promise<Band>) => Promise<boolean>;
}

export function ToolsView({ band, canEdit, apply }: ToolsViewProps) {
  const [bpm, setBpm] = useState(100);
  const [beats, setBeats] = useState(4);

  return (
    <div className="page-container">
      <h2 className="page-title">כלים</h2>
      <section className="tool-card">
        <h3 className="section-title">🥁 מטרונום</h3>
        <Metronome bpm={bpm} beats={beats} onBpmChange={(n) => setBpm(clampBpm(n))} onBeatsChange={(n) => setBeats(clampBeats(n))} />
      </section>
      <BandLinks band={band} canEdit={canEdit} apply={apply} />
    </div>
  );
}
