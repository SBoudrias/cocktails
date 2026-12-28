import type { Ref, Book, BookRef, YoutubeRef, PodcastRef, Source } from '@cocktails/data';
import slugify from '@sindresorhus/slugify';
import { match } from 'ts-pattern';
import type { CardMargin } from '#/components/ui/card';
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
  showBrowseLink = false,
  m,
}: {
  source: Source;
  chapterName?: string;
  refs?: Ref[];
  /** Whether the card sits on a recipe page: only there does the book card
   * link into the book's own page — the book's page opens with it. */
  showBrowseLink?: boolean;
  m?: CardMargin;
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
          showBrowseLink={showBrowseLink}
          m={m}
        />
      );
    })
    .with({ type: 'youtube-channel' }, (source) => {
      const ref = refs.find((ref): ref is YoutubeRef => ref.type === 'youtube');
      return <YoutubeAboutCard source={source} videoRef={ref} m={m} />;
    })
    .with({ type: 'podcast' }, (source) => {
      const ref = refs.find((ref): ref is PodcastRef => ref.type === 'podcast');
      return (
        <PodcastAboutCard
          source={source}
          episodeTitle={ref?.episodeTitle}
          episodeLink={ref?.episodeLink}
          m={m}
        />
      );
    })
    .exhaustive();
}
