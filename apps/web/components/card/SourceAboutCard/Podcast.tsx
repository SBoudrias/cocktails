import type { Podcast as PodcastType } from '@cocktails/data';
import { ArrowUpRight, Podcast as PodcastIcon } from 'lucide-react';
import type { Route } from 'next';
import { buttonVariants } from '#/components/ui/button-variants';
import {
  Card,
  CardActions,
  CardContent,
  CardHeader,
  CardHeading,
  CardSubheader,
  CardTitle,
} from '#/components/ui/card';
import SourceRecipesLink from './RecipesLink';

export default function PodcastAboutCard({
  source,
  episodeTitle,
  episodeLink,
  sourceUrl,
  pageHeading = false,
  className,
}: {
  source: PodcastType;
  episodeTitle?: string;
  episodeLink?: string;
  /** The podcast's own page — set where the card is not on it (a recipe page). */
  sourceUrl?: Route<`/source/${string}/${string}`>;
  /** The card sits on the podcast's own page: its title is that page's one <h1>. */
  pageHeading?: boolean;
  className?: string;
}) {
  const Title = pageHeading ? CardHeading : CardTitle;

  return (
    <Card className={className}>
      <CardHeader>
        <Title>
          <PodcastIcon aria-hidden="true" />
          {source.name}
        </Title>
        {episodeTitle && <CardSubheader>Episode: {episodeTitle}</CardSubheader>}
      </CardHeader>
      <CardContent>
        <p className="text-muted-foreground">{source.description}</p>
      </CardContent>
      <CardActions>
        <SourceRecipesLink source={source} sourceUrl={sourceUrl} />
        <a
          href={episodeLink || source.link}
          target="_blank"
          rel="noreferrer noopener"
          className={buttonVariants({ variant: 'text-inherit' })}
        >
          {episodeLink ? 'Listen to episode' : 'Listen to podcast'}
          <ArrowUpRight className="-mr-1 ml-2 size-6" aria-hidden="true" />
        </a>
      </CardActions>
    </Card>
  );
}
