import type { TaxonomySubstitutionOptions } from '@cocktails/data';
import { type HeaderMode, LinkList } from '#/components/list/LinkList';
import PreferredTaxonomyOrder from '#/components/PreferredTaxonomyOrder';
import { EQUIVALENTS_CAPTION } from '#/components/SubstitutionLists/labels';
import { renderTaxonomyOption } from './renderTaxonomyOption';

/**
 * The substitution options a taxonomy mapping supplies, one list per target
 * taxonomy, headered "{Taxonomy} equivalents": the same spirit under another
 * guide, listed after the drop-in bottles and before the nearby styles. The
 * reader's preferred taxonomy's list leads the rest.
 */
export default function TaxonomyOptionsList({
  groups,
  recipeCounts,
  headerMode = 'sticky',
}: {
  groups: TaxonomySubstitutionOptions[];
  /** Recipe reference counts by ingredient slug, shown next to bottle rows. */
  recipeCounts?: Map<string, number>;
  /** Passed to the LinkLists: 'flow' inside the substitution drawer's sheet. */
  headerMode?: HeaderMode;
}) {
  return (
    <PreferredTaxonomyOrder
      items={groups.map((group) => ({
        key: group.taxonomy.slug,
        taxonomySlugs: [group.taxonomy.slug],
        content: (
          <LinkList
            header={`${group.taxonomy.name} equivalents`}
            headerCaption={EQUIVALENTS_CAPTION}
            items={group.options}
            headerMode={headerMode}
            renderItem={(option) => renderTaxonomyOption(option, recipeCounts)}
          />
        ),
      }))}
    />
  );
}
