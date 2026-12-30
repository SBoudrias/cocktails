import type { Metadata } from 'next';
import { Suspense } from 'react';
import AppHeader from '#/components/AppHeader';
import BrixCalculator from '#/components/calculators/BrixCalculator';

export const metadata: Metadata = {
  title: 'Sugar Adjusting Calculator',
  description:
    'Work out how much sugar to add to a juice or syrup to hit a target Brix: enter the weight, its current Brix and the target.',
};

export default function BrixCalculatorPage() {
  return (
    <Suspense>
      <div className="mx-auto w-full max-w-(--reading-max-w)">
        <AppHeader title="Sugar Adjusting" />
        <BrixCalculator />
      </div>
    </Suspense>
  );
}
