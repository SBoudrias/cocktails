import type { YoutubeRef, YoutubeChannel } from '@cocktails/data';
import { ArrowUpRight } from 'lucide-react';
import type { Route } from 'next';
import { siYoutube } from 'simple-icons';
import BrandIcon from '#/components/icons/BrandIcon';
import { buttonVariants } from '#/components/ui/button-variants';
import {
  type CardMargin,
  Card,
  CardActions,
  CardContent,
  CardHeader,
  CardHeading,
  CardTitle,
} from '#/components/ui/card';
import Video from '#/components/Video';
import SourceRecipesLink from './RecipesLink';

export default function YoutubeAboutCard({
  source,
  videoRef,
  sourceUrl,
  pageHeading = false,
  m,
}: {
  source: YoutubeChannel;
  videoRef?: YoutubeRef;
  /** The channel's own page — set where the card is not on it (a recipe page). */
  sourceUrl?: Route<`/source/${string}/${string}`>;
  /** The card sits on the channel's own page: its title is that page's one <h1>. */
  pageHeading?: boolean;
  m?: CardMargin;
}) {
  const Title = pageHeading ? CardHeading : CardTitle;

  return (
    <Card m={m}>
      <CardHeader>
        <Title>
          <BrandIcon icon={siYoutube} />
          {source.name}
        </Title>
      </CardHeader>
      {videoRef && (
        <CardContent>
          <Video id={videoRef.videoId} start={videoRef.start} />
        </CardContent>
      )}
      <CardContent>
        <p className="text-muted-foreground">{source.description}</p>
      </CardContent>
      <CardActions>
        <SourceRecipesLink source={source} sourceUrl={sourceUrl} />
        <a
          href={source.links[0]}
          target="_blank"
          rel="noreferrer noopener"
          className={buttonVariants({ variant: 'text-inherit' })}
        >
          Go to channel
          <ArrowUpRight className="-mr-1 ml-2 size-6" aria-hidden="true" />
        </a>
      </CardActions>
    </Card>
  );
}
