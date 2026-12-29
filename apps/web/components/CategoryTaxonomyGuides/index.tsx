import type { YoutubeRef } from '@cocktails/data';
import uniqBy from 'lodash/uniqBy';
import VideoListCard from '#/components/card/VideoListCard';
import WebsiteListCard from '#/components/card/WebsiteListCard';
import TaxonomyTree from '#/components/TaxonomyTree';
import { Card, CardContent } from '#/components/ui/card';
import GuidesSwitch from './GuidesSwitch';
import type { CategoryTaxonomyGuide } from './load';

/**
 * A cover category's taxonomy guides: the caption that says who made the
 * classification and from what, the tree of the classes it holds — the
 * section of it this cover roots — then the guide's sources. A cover two
 * taxonomies classify (Rum) switches between them; one with a single guide
 * draws it straight away.
 */
export default function CategoryTaxonomyGuides({
  guides,
  playedVideoIds,
}: {
  guides: CategoryTaxonomyGuide[];
  /** The videos the page already plays above the tree: a guide citing one of
   * them again does not repeat it. */
  playedVideoIds: ReadonlySet<string>;
}) {
  if (guides.length === 0) return null;

  // The guide's name rides the caption on a cover with no switch to say it.
  const named = guides.length === 1;

  return (
    <GuidesSwitch
      guides={guides.map((guide) => {
        const videos = uniqBy(
          guide.refs.filter(
            (ref): ref is YoutubeRef =>
              ref.type === 'youtube' && !playedVideoIds.has(ref.videoId),
          ),
          'videoId',
        );
        const websites = uniqBy(
          guide.refs.filter((ref) => ref.type === 'website'),
          'url',
        );

        return {
          slug: guide.taxonomy.slug,
          name: guide.taxonomy.name,
          content: (
            <>
              {guide.caption !== undefined && (
                <Card m={1}>
                  <CardContent className="py-3">
                    {named && (
                      <div className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                        {guide.taxonomy.name}
                      </div>
                    )}
                    <p className="leading-snug text-foreground/80">{guide.caption}</p>
                  </CardContent>
                </Card>
              )}
              <TaxonomyTree sections={guide.sections} />
              {videos.length > 0 && <VideoListCard title="Videos" refs={videos} m={1} />}
              {websites.length > 0 && <WebsiteListCard refs={websites} m={1} />}
            </>
          ),
        };
      })}
    />
  );
}
