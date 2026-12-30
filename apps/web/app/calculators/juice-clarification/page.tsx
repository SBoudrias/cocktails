import type { Metadata } from 'next';
import { Suspense } from 'react';
import AppHeader from '#/components/AppHeader';
import { InstructionSteps } from '#/components/calculators/InstructionSteps';
import JuiceClarificationCalculator from '#/components/calculators/JuiceClarificationCalculator';
import { Card, CardContent } from '#/components/ui/card';
import Video from '#/components/Video';

export const metadata: Metadata = {
  title: 'Juice Clarification Calculator',
  description:
    'Measure agar agar (0.3%) and water (30%) to clarify any weight of cloudy juice, with gel-filtration steps and a walkthrough video.',
};

export default function JuiceClarificationCalculatorPage() {
  return (
    <>
      <AppHeader
        title="Juice Clarification"
        underTitle={
          <p className="px-4 text-sm text-muted-foreground">
            Clarify cloudy juice with agar agar for crystal-clear drinks, cleaner
            carbonation, and longer shelf life. Enter your raw juice weight to measure the
            agar (0.3%) and water (30%), then follow the gel-filtration steps below.
          </p>
        }
      />
      <Suspense>
        <JuiceClarificationCalculator />
      </Suspense>
      <Card className="mx-(--page-inset-tight) my-2">
        <CardContent>
          <InstructionSteps
            id="juice-clarification-instructions"
            steps={[
              'Stir the agar agar into the water and let it bloom for a couple of minutes.',
              'Heat the mixture gently until it boils to activate the agar agar.',
              'Transfer it to a heatproof container and let it cool to room temperature until fully set.',
              'Break the agar gel into smaller pieces.',
              'Blend the gel while slowly pouring in the raw juice.',
              'Pour the mixture into a drip filter lined with two coffee filters.',
              'Let the juice filter without disturbing the gel raft. The first liquid may be cloudy while the raft forms.',
            ]}
          />
        </CardContent>
      </Card>
      <Card className="mx-(--page-inset-tight) my-2">
        <CardContent>
          <p className="mb-4 text-sm">Juice clarification technique by Kate McGraw.</p>
          <Video video={{ videoId: '_5iicQymdTU', start: 193 }} />
        </CardContent>
      </Card>
    </>
  );
}
