import type { Book } from '@cocktails/data';
import { cn } from 'cn';
import { ArrowUpRight, Bookmark, BookOpen } from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { buttonVariants } from '#/components/ui/button-variants';
import {
  Card,
  CardActions,
  CardContent,
  CardHeader,
  CardHeading,
  CardTitle,
} from '#/components/ui/card';

// Stable empty default: an array literal in the parameter list allocates a
// fresh array on every render.
const NO_PAGES: number[] = [];

// The bookmark band's page label: one page as "Page 181", a spread as
// "Pages 137, 270" — the pages arrive deduped and in page order.
function pagesLabel(pages: number[]): string {
  return pages.length === 1 ? `Page ${pages[0]}` : `Pages ${pages.join(', ')}`;
}

export default function BookAboutCard({
  source,
  chapterName,
  pages = NO_PAGES,
  sourceUrl,
  pageHeading = false,
  className,
}: {
  source: Book;
  chapterName?: string;
  /** The pages of the book this recipe is on, in page order. */
  pages?: number[];
  /** The book's own page — set where the card is not on it (a recipe page). */
  sourceUrl?: Route<`/source/${string}/${string}`>;
  /** The card sits on the book's own page: its title is that page's one <h1>. */
  pageHeading?: boolean;
  className?: string;
}) {
  const Title = pageHeading ? CardHeading : CardTitle;

  return (
    <Card className={className}>
      <CardHeader>
        <Title>
          <BookOpen aria-hidden="true" />
          {source.name}
        </Title>
        {(pages.length > 0 || chapterName) && (
          <div
            role="group"
            aria-label={pages.length > 0 ? 'Page in the book' : 'Chapter in the book'}
            className="mt-2 flex flex-wrap items-center gap-2"
          >
            {pages.length > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-md border border-secondary/40 bg-secondary/14 px-2.5 py-0.5 text-sm font-medium text-(--secondary-light) tabular-nums">
                <Bookmark className="size-3.5" aria-hidden="true" />
                {pagesLabel(pages)}
              </span>
            )}
            {chapterName && (
              <span className="text-sm text-foreground/85">{chapterName}</span>
            )}
          </div>
        )}
      </CardHeader>
      <CardContent>
        <p className="text-muted-foreground">{source.description}</p>
      </CardContent>
      <CardActions>
        {sourceUrl && (
          <Link
            href={sourceUrl}
            // The text button's jade (`--primary`) drops under 4.5:1 on the
            // glass plate; the light jade holds ~9:1.
            className={cn(buttonVariants({ variant: 'text' }), 'text-(--primary-light)')}
          >
            {/* The label is generic; the card's subject rides along for screen
                readers and Lighthouse's link-text audit, which reads the
                anchor's text. The parenthesis is what the accessible name's
                space-joined children make read right ("Browse book (Test
                Book)"); a colon would land as "Browse book : Test Book". */}
            Browse book
            <span className="sr-only"> ({source.name})</span>
          </Link>
        )}
        <a
          href={source.link}
          target="_blank"
          rel="noreferrer"
          className={buttonVariants({ variant: 'text-inherit' })}
        >
          Learn more
          {/* The visible label is the generic "learn more"; the card's
              subject rides along for screen readers and Lighthouse's
              link-text audit, which reads the anchor's text. */}
          <span className="sr-only"> about {source.name}</span>
          <ArrowUpRight className="-mr-1 ml-2 size-6" aria-hidden="true" />
        </a>
      </CardActions>
    </Card>
  );
}
