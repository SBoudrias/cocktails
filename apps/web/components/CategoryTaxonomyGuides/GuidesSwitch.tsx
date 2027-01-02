'use client';

import { Tabs, TabsList, TabsPanel, TabsTab } from '@ui-sdk/react/tabs';
import { cn } from 'cn';
import { parseAsString, useQueryState } from 'nuqs';
import type { ReactNode } from 'react';
import PreferredTaxonomyMark from '#/components/PreferredTaxonomyMark';
import usePreferredTaxonomy from '#/hooks/usePreferredTaxonomy';

// Keep server-rendered guide content opaque to the client; categories have
// recursive parent chains and should never cross this boundary as data.
export default function GuidesSwitch({
  categoryName,
  description,
  bottleCount,
  guides,
}: {
  categoryName: string;
  description?: string;
  bottleCount: number;
  guides: { slug: string; name: string; content: ReactNode; below?: ReactNode }[];
}) {
  // The open guide lives in the URL: /list/taxonomies deep links a cover page
  // on the guide its row names, and a tab click leaves a link to the guide it
  // switched to. The static export has no query string, so both panels ship
  // and the switch opens the linked one once on the client. Without a linked
  // guide, the reader's preferred taxonomy opens the page; it is read after
  // mount, so the hydrating render keeps the first guide's tab.
  const [guideParam, setGuideParam] = useQueryState('guide', parseAsString);
  const preferred = usePreferredTaxonomy();
  const active =
    guides.find((guide) => guide.slug === guideParam)?.slug ??
    guides.find((guide) => guide.slug === preferred)?.slug ??
    guides.at(0)?.slug ??
    null;
  const tabbed = guides.length > 1;

  const content = (
    <>
      <section
        aria-label={`${categoryName} styles`}
        className="mx-(--page-inset-tight) my-2 rounded-[20px_8px_20px_8px] surface"
      >
        {description !== undefined && (
          <p className="px-4 py-3 text-base leading-snug text-foreground/85">
            {description}
          </p>
        )}
        <div
          className={cn(
            'mx-4 flex items-center justify-between gap-3 pt-2.5 pb-2',
            description !== undefined && 'border-t',
          )}
        >
          {tabbed ? (
            <TabsList
              aria-label={`${categoryName} classification`}
              className="flex min-w-0 items-center gap-3 border-0 bg-transparent p-0"
            >
              {guides.map((guide) => (
                <TabsTab
                  key={guide.slug}
                  value={guide.slug}
                  className="min-h-9 min-w-0 rounded-none border-0 border-b-2 border-transparent bg-transparent px-0 pt-0 pb-1 text-xs font-normal text-muted-foreground shadow-none outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 data-selected:border-primary data-selected:bg-transparent data-selected:text-foreground"
                >
                  <span className="inline-flex items-center gap-1.5">
                    {guide.name}
                    <PreferredTaxonomyMark
                      taxonomySlugs={[guide.slug]}
                      className="size-3 shrink-0 fill-secondary/30 text-secondary"
                    />
                  </span>
                </TabsTab>
              ))}
            </TabsList>
          ) : (
            <span className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
              Styles
            </span>
          )}
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {bottleCount} {bottleCount === 1 ? 'bottle' : 'bottles'}
          </span>
        </div>
        {guides.map((guide) =>
          tabbed ? (
            // The hidden trees remain in the static export for crawlers.
            <TabsPanel
              key={guide.slug}
              value={guide.slug}
              keepMounted
              className="pt-0 pb-3 text-base"
            >
              {guide.content}
            </TabsPanel>
          ) : (
            <div key={guide.slug} className="pb-3">
              {guide.content}
            </div>
          ),
        )}
      </section>
      {guides.map((guide) => (
        <div key={guide.slug} hidden={guide.slug !== active}>
          {guide.below}
        </div>
      ))}
    </>
  );

  return tabbed ? (
    <Tabs
      value={active}
      // ui-sdk passes the change details as a second argument, where nuqs
      // takes its own options.
      onValueChange={(value) => {
        void setGuideParam(value);
      }}
      className="gap-0"
    >
      {content}
    </Tabs>
  ) : (
    content
  );
}
