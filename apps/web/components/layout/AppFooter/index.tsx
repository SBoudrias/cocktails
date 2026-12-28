import Link from 'next/link';
import { siGithub } from 'simple-icons';
import BrandIcon from '#/components/icons/BrandIcon';
import TikiMark from '#/components/TikiMark';

// The footer: the two brand links pulled to the bottom edge of a tall flex
// row — Indexotica's home on the left, the GitHub link on the right.
export default function AppFooter() {
  return (
    <div className="flex min-h-[350px] items-end justify-between p-4">
      <Link href="/" className="flex items-center gap-1.5 text-foreground">
        {/* The mark's ink is symmetric in its 32px box, but its mass is not:
            the chamfered mug carries the weight, so the glyph's centroid sits
            1.7px below the box centre and the wordmark centred on the box
            reads high against the logo. Lifting the mark 2px (transform only
            — the wordmark keeps its baseline and no layout box moves) seats
            the logo on the text instead. */}
        <TikiMark size={32} className="-translate-y-0.5" /> Indexotica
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
  );
}
