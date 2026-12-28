import type { Book } from '@cocktails/data';
import { ArrowUpRight, BookOpen } from 'lucide-react';
import { buttonVariants } from '#/components/ui/button-variants';
import {
  type CardMargin,
  Card,
  CardActions,
  CardContent,
  CardHeader,
  CardSubheader,
  CardTitle,
} from '#/components/ui/card';

export default function BookAboutCard({
  source,
  chapterName,
  page,
  m,
}: {
  source: Book;
  chapterName?: string;
  page?: number;
  m?: CardMargin;
}) {
  const subheader = [chapterName, typeof page === 'number' ? `page ${page}` : undefined]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card m={m}>
      <CardHeader>
        <CardTitle>
          <BookOpen aria-hidden="true" />
          {source.name}
        </CardTitle>
        {subheader && <CardSubheader>{subheader}</CardSubheader>}
      </CardHeader>
      <CardContent>
        <p className="text-muted-foreground">{source.description}</p>
      </CardContent>
      <CardActions>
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
