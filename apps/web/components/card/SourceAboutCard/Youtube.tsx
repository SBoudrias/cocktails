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
  CardTitle,
} from '#/components/ui/card';
import Video from '#/components/Video';
import SourceRecipesLink from './RecipesLink';

export default function YoutubeAboutCard({
  source,
  videoRef,
  sourceUrl,
  m,
}: {
  source: YoutubeChannel;
  videoRef?: YoutubeRef;
  /** The channel's own page — set where the card is not on it (a recipe page). */
  sourceUrl?: Route<`/source/${string}/${string}`>;
  m?: CardMargin;
}) {
  return (
    <Card m={m}>
      <CardHeader>
        <CardTitle>
          <BrandIcon icon={siYoutube} />
          {source.name}
        </CardTitle>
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
        {sourceUrl && (
          <SourceRecipesLink
            sourceUrl={sourceUrl}
            recipeAmount={source.recipeAmount}
            sourceName={source.name}
          />
        )}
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
