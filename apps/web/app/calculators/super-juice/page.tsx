import type { Metadata } from 'next';
import { Suspense } from 'react';
import AppHeader from '#/components/AppHeader';
import SuperJuiceCalculator from '#/components/calculators/SuperJuiceCalculator';
import SuperJuiceInstructions from '#/components/calculators/SuperJuiceCalculator/Instructions';
import { Card, CardContent } from '#/components/ui/card';
import Video from '#/components/Video';

export const metadata: Metadata = {
  title: 'Super Juice Calculator',
  description:
    'How much citric acid, malic acid, MSG, and water to blend with citrus peels for lemon, lime, orange, grapefruit, or kumquat super juice.',
};

export default function SuperJuiceCalculatorPage() {
  return (
    <>
      <AppHeader
        title="Super Juice"
        underTitle={
          <p className="px-4 text-sm text-muted-foreground">
            Stretch a handful of citrus into roughly eight times the juice by extracting
            peel oils with citric and malic acid. Pick your fruit and enter the peel
            weight (or whole weight for kumquats) to scale acids, MSG, and water.
          </p>
        }
      />
      <Suspense>
        <SuperJuiceCalculator />
      </Suspense>
      <Suspense>
        <SuperJuiceInstructions />
      </Suspense>
      <Card className="mx-(--page-inset-tight) my-2">
        <CardContent>
          <Video video={{ videoId: '2RA3AaCO7A8', start: 313 }} />
        </CardContent>
      </Card>
    </>
  );
}
