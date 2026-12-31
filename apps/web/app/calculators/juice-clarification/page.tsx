import type { Metadata } from 'next';
import AppHeader from '#/components/AppHeader';
import { InstructionSteps } from '#/components/calculators/InstructionSteps';
import JuiceClarificationCalculator from '#/components/calculators/JuiceClarificationCalculator';
import PageColumn from '#/components/layout/PageColumn';
import SplitColumns from '#/components/layout/SplitColumns';
import { Card, CardContent } from '#/components/ui/card';
import Video from '#/components/Video';

export const metadata: Metadata = {
  title: 'Juice Clarification Calculator',
  description:
    'Measure agar agar (0.3%) and water (30%) to clarify any weight of cloudy juice, with gel-filtration steps and a walkthrough video.',
};

export default function JuiceClarificationCalculatorPage() {
  return (
    <PageColumn width="wide">
      <AppHeader title="Juice Clarification" />
      {/* The calculator pins on the left, its steps and walkthrough scroll on
          the right. */}
      <SplitColumns
        ratio="even"
        stickyFirst
        className="lg:pt-4"
        first={<JuiceClarificationCalculator />}
        second={
          <>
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
                <p className="mb-4 text-sm">
                  Juice clarification technique by Kate McGraw.
                </p>
                <Video video={{ videoId: '_5iicQymdTU', start: 193 }} />
              </CardContent>
            </Card>
          </>
        }
      />
    </PageColumn>
  );
}
