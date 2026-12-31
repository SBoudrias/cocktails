import type { Metadata } from 'next';
import { Suspense } from 'react';
import AppHeader from '#/components/AppHeader';
import SuperJuiceCalculator from '#/components/calculators/SuperJuiceCalculator';
import SuperJuiceInstructions from '#/components/calculators/SuperJuiceCalculator/Instructions';
import PageColumn from '#/components/layout/PageColumn';
import SplitColumns from '#/components/layout/SplitColumns';
import { Card, CardContent } from '#/components/ui/card';
import Video from '#/components/Video';

export const metadata: Metadata = {
  title: 'Super Juice Calculator',
  description:
    'How much citric acid, malic acid, MSG, and water to blend with citrus peels for lemon, lime, orange, grapefruit, or kumquat super juice.',
};

export default function SuperJuiceCalculatorPage() {
  return (
    <PageColumn width="wide">
      <AppHeader title="Super Juice" />
      {/* The calculator pins on the left while the steps and the walkthrough
          scroll on the right. */}
      <SplitColumns
        ratio="even"
        stickyFirst
        className="lg:pt-4"
        first={
          <Suspense>
            <SuperJuiceCalculator />
          </Suspense>
        }
        second={
          <>
            <Suspense>
              <SuperJuiceInstructions />
            </Suspense>
            <Card className="mx-(--page-inset-tight) my-2">
              <CardContent>
                <Video video={{ videoId: '2RA3AaCO7A8', start: 313 }} />
              </CardContent>
            </Card>
          </>
        }
      />
    </PageColumn>
  );
}
