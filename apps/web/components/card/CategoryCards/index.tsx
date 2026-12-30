import type { Category } from '@cocktails/data';
import {
  Carousel,
  CarouselContent,
  CarouselIndicator,
  CarouselIndicatorGroup,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
  CarouselViewport,
} from '@ui-sdk/react/carousel';
import { ChevronLeft, ChevronRight, Tag } from 'lucide-react';
import Link from 'next/link';
import { buttonVariants } from '#/components/ui/button-variants';
import {
  Card,
  CardActions,
  CardContent,
  CardHeader,
  CardTitle,
} from '#/components/ui/card';
import { getCategoryUrl } from '#/modules/url';

// The app's control look over web.css's neutral button defaults (its
// --ui-* tokens are light/dark greys that clash with the jade palette).
const controlClass =
  'cursor-pointer rounded-lg border-0 bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50';

function CategoryCard({ category }: { category: Category }) {
  return (
    <Card className="mx-(--page-inset-tight) my-2">
      <CardHeader>
        <CardTitle className="text-xl">
          <Tag className="mr-1 inline size-5 align-text-bottom" aria-hidden="true" />
          {category.name}
        </CardTitle>
      </CardHeader>
      <CardContent>{category.description}</CardContent>
      <CardActions>
        <Link
          href={getCategoryUrl(category)}
          className={buttonVariants({ variant: 'text' })}
        >
          Learn more
          {/* The visible label is the generic "learn more"; the category the
              card describes rides along for screen readers and Lighthouse's
              link-text audit, which reads the anchor's text. */}
          <span className="sr-only"> about {category.name}</span>
        </Link>
      </CardActions>
    </Card>
  );
}

/**
 * One description card per category the bottle holds that describes itself:
 * a single card when only one does, a carousel paging through them when
 * several do.
 */
export default function CategoryCards({ categories }: { categories: Category[] }) {
  const described = categories.filter((category) => category.description);
  const [first] = described;
  if (first === undefined) return null;
  if (described.length === 1) return <CategoryCard category={first} />;

  return (
    <Carousel
      aria-label="Category descriptions"
      loop
      slidesPerPage={1}
      // items-stretch: web.css's centered grid tracks would shrink the
      // viewport in this column flex — each card spans the page.
      className="flex w-full max-w-none flex-col items-stretch gap-2"
    >
      <CarouselViewport>
        <CarouselContent>
          {described.map((category) => (
            <CarouselItem key={category.slug}>
              <CategoryCard category={category} />
            </CarouselItem>
          ))}
        </CarouselContent>
      </CarouselViewport>
      <div className="flex items-center justify-center gap-2">
        <CarouselPrevious aria-label="Previous category" className={controlClass}>
          <ChevronLeft />
        </CarouselPrevious>
        <CarouselIndicatorGroup
          aria-label="Choose a category"
          // items-center: web.css aligns flex rows to the start, so the dots
          // would grow downward instead of sharing one axis.
          className="items-center gap-2"
        >
          {described.map((category, index) => (
            <CarouselIndicator
              key={category.slug}
              page={index + 1}
              aria-label={category.name}
              // Same box for every dot: a border colored like the fill when
              // selected, transparent otherwise — no resize on status change.
              className="size-3 rounded-full border-2 border-transparent bg-foreground/30 p-0 hover:bg-foreground/50 data-selected:border-primary data-selected:bg-primary data-selected:hover:bg-primary"
            />
          ))}
        </CarouselIndicatorGroup>
        <CarouselNext aria-label="Next category" className={controlClass}>
          <ChevronRight />
        </CarouselNext>
      </div>
    </Carousel>
  );
}
