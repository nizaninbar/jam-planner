import { addBandLink, deleteBandLink } from '../data/bandService';
import type { Band } from '../types/band';
import { LinkList } from './LinkList';

interface BandLinksProps {
  band: Band;
  canEdit: boolean;
  apply: (next: Promise<Band>) => Promise<boolean>;
}

// Band-wide links, shown as a card in the tools tab.
export function BandLinks({ band, canEdit, apply }: BandLinksProps) {
  return (
    <section className="tool-card">
      <h3 className="section-title">🔗 קישורים</h3>
      <LinkList
        links={band.links}
        canEdit={canEdit}
        emptyText="אין קישורים עדיין."
        onAdd={(description, url) => apply(addBandLink(band.id, band.links.length, description, url))}
        onDelete={(linkId) => apply(deleteBandLink(band.id, linkId))}
      />
    </section>
  );
}
