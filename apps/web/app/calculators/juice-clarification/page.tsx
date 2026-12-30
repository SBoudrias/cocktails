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
    'How much agar agar and water to use to clarify a weight of juice: the calculation, the steps and a video to follow.',
};

export default function JuiceClarificationCalculatorPage() {
  return (
    <div className="mx-auto w-full max-w-(--reading-max-w)">
      <AppHeader title="Juice Clarification" />
      <Suspense>
        <JuiceClarificationCalculator />
      </Suspense>
      <Card className="m-2">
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
      <Card className="m-2">
        <CardContent>
          <p className="mb-4 text-sm">Juice clarification technique by Kate McGraw.</p>
          <Video video={{ videoId: '_5iicQymdTU', start: 193 }} />
        </CardContent>
      </Card>
    </div>
  );
}
