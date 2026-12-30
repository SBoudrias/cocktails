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
    'How much citric acid, malic acid, MSG and water to blend with a citrus peel for super juice, by fruit and peel weight.',
};

export default function SuperJuiceCalculatorPage() {
  return (
    <div className="mx-auto w-full max-w-(--reading-max-w)">
      <AppHeader title="Super Juice" />
      <Suspense>
        <SuperJuiceCalculator />
      </Suspense>
      <Suspense>
        <SuperJuiceInstructions />
      </Suspense>
      <Card className="m-2">
        <CardContent>
          <Video video={{ videoId: '2RA3AaCO7A8', start: 313 }} />
        </CardContent>
      </Card>
    </div>
  );
}
