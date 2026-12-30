import type { Ref, Book, BookRef, YoutubeRef, PodcastRef, Source } from '@cocktails/data';
import slugify from '@sindresorhus/slugify';
import type { Route } from 'next';
import { match } from 'ts-pattern';
import BookAboutCard from './Book';
import PodcastAboutCard from './Podcast';
import YoutubeAboutCard from './Youtube';

const EMPTY_REFS: Ref[] = [];

/**
 * Whether a book ref names this book: refs carry the book's title, which
 * slugifies to the source's own slug (`smugglers-cove`) or to the slug of
 * its full name — `Death & Co: Modern Classic Cocktails` lives under
 * `death-and-co`, so only the name slug meets it. A ref naming another book
 * matches neither.
 */
function isRefForBook(ref: Ref, source: Book): ref is BookRef {
  if (ref.type !== 'book') return false;

  const titleSlug = slugify(ref.title);
  return titleSlug === source.slug || titleSlug === slugify(source.name);
}

export default function SourceAboutCard({
  source,
  chapterName,
  refs = EMPTY_REFS,
  sourceUrl,
  pageHeading = false,
  className,
}: {
  source: Source;
  chapterName?: string;
  refs?: Ref[];
  /** The source's own page, when the card does not sit on it (a recipe
   * page): the card links back to every recipe of the book, channel or
   * podcast it describes. Omitted on the source page itself. */
  sourceUrl?: Route<`/source/${string}/${string}`>;
  /** The card sits on the source's own page, so its title is that page's one
   * <h1> — on a recipe page the AppBar carries the heading instead. */
  pageHeading?: boolean;
  className?: string;
}) {
  return match(source)
    .with({ type: 'book' }, (source) => {
      // A recipe referencing one book many times (a page-137-and-270 spread)
      // carries one ref per page; the band lists them in page order.
      const pages = [
        ...new Set(
          refs.filter((ref) => isRefForBook(ref, source)).map((ref) => ref.page),
        ),
      ].toSorted((a, b) => a - b);

      return (
        <BookAboutCard
          source={source}
          chapterName={chapterName}
          pages={pages}
          sourceUrl={sourceUrl}
          pageHeading={pageHeading}
          className={className}
        />
      );
    })
    .with({ type: 'youtube-channel' }, (source) => {
      const ref = refs.find((ref): ref is YoutubeRef => ref.type === 'youtube');
      return (
        <YoutubeAboutCard
          source={source}
          videoRef={ref}
          sourceUrl={sourceUrl}
          pageHeading={pageHeading}
          className={className}
        />
      );
    })
    .with({ type: 'podcast' }, (source) => {
      const ref = refs.find((ref): ref is PodcastRef => ref.type === 'podcast');
      return (
        <PodcastAboutCard
          source={source}
          sourceUrl={sourceUrl}
          episodeTitle={ref?.episodeTitle}
          episodeLink={ref?.episodeLink}
          pageHeading={pageHeading}
          className={className}
        />
      );
    })
    .exhaustive();
}
