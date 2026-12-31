import { SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { siGithub } from 'simple-icons';
import BrandIcon from '#/components/icons/BrandIcon';
import TikiMark from '#/components/TikiMark';
import { getPreferencesUrl } from '#/modules/url';

// The footer: the two brand links pulled to the bottom edge of a tall flex
// row — Indexotica's home on the left, the reader's settings and the GitHub
// link on the right.
export default function AppFooter() {
  return (
    <div className="mx-auto flex min-h-[350px] w-full max-w-(--reading-max-w) items-end justify-between px-(--page-inset) py-4">
      {/* The row pulls both links to its bottom edge, and the two are not the
          same height: the mark makes this one 32px against the GitHub link's
          24px. `items-center` therefore centred the wordmark in a 32px box and
          set its baseline 4px above the GitHub link's — the row read ragged.
          `items-end` puts both wordmarks on one baseline (their 24px line
          boxes bottom out on the same edge) and the mark's box on the row's
          foot with the GitHub icon. The mark is 32px tall, so its drawn mass
          still sits 2.2px high of the wordmark's capital centre; the 2px
          transform drops the logo onto it without moving any layout box. */}
      <Link href="/" className="flex items-end gap-1.5 text-foreground">
        <TikiMark size={32} className="translate-y-0.5" /> Indexotica
      </Link>
      <div className="flex flex-col items-end gap-2 sm:flex-row sm:gap-5">
        <Link
          href={getPreferencesUrl()}
          className="flex items-center gap-1 text-foreground"
        >
          <SlidersHorizontal className="size-4" aria-hidden="true" /> Preferences
        </Link>
        <a
          href="https://github.com/SBoudrias/cocktails/"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-foreground"
        >
          <BrandIcon icon={siGithub} size="lg" /> Contribute on GitHub
        </a>
      </div>
    </div>
  );
}
