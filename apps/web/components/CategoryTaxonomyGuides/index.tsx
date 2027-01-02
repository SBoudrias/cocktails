import type { Category, WebsiteRef, YoutubeRef } from '@cocktails/data';
import uniqBy from 'lodash/uniqBy';
import { Globe } from 'lucide-react';
import VideoListCard from '#/components/card/VideoListCard';
import TaxonomyTree from '#/components/TaxonomyTree';
import GuidesSwitch from './GuidesSwitch';
import type { CategoryTaxonomyGuide } from './load';

function Citations({ refs }: { refs: WebsiteRef[] }) {
  return (
    <ul className="mx-4 mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-2.5">
      {refs.map((ref) => (
        <li key={ref.url} className="min-w-0">
          <a
            href={ref.url}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex max-w-full items-center gap-1.5 text-xs wrap-anywhere text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Globe className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 wrap-anywhere">{ref.name}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export default function CategoryTaxonomyGuides({
  category,
  bottleCount,
  guides,
  playedVideoIds,
}: {
  category: Category;
  bottleCount: number;
  guides: CategoryTaxonomyGuide[];
  playedVideoIds: ReadonlySet<string>;
}) {
  if (guides.length === 0) return null;

  return (
    <GuidesSwitch
      categoryName={category.name}
      description={category.description}
      bottleCount={bottleCount}
      guides={guides.map((guide) => {
        const videos = uniqBy(
          guide.refs.filter(
            (ref): ref is YoutubeRef =>
              ref.type === 'youtube' && !playedVideoIds.has(ref.videoId),
          ),
          'videoId',
        );
        const websites = uniqBy(
          guide.refs.filter((ref): ref is WebsiteRef => ref.type === 'website'),
          'url',
        );

        return {
          slug: guide.taxonomy.slug,
          name: guide.taxonomy.name,
          content: (
            <>
              {guide.caption !== undefined && (
                <p className="mx-4 pt-2.5 pb-3 text-base leading-snug text-muted-foreground">
                  {guide.caption}
                </p>
              )}
              <div className="px-4">
                <TaxonomyTree items={guide.items} taxonomySlug={guide.taxonomy.slug} />
              </div>
              {websites.length > 0 && <Citations refs={websites} />}
            </>
          ),
          below: (
            <VideoListCard
              title="Videos"
              refs={videos}
              className="mx-(--page-inset-tight) my-2"
            />
          ),
        };
      })}
    />
  );
}
