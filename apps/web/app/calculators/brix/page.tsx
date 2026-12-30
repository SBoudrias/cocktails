import type { Metadata } from 'next';
import { Suspense } from 'react';
import AppHeader from '#/components/AppHeader';
import BrixCalculator from '#/components/calculators/BrixCalculator';

export const metadata: Metadata = {
  title: 'Sugar Adjusting Calculator',
  description:
    'Work out how much sugar to add to a juice or syrup to hit a target Brix — from 50°Bx standard to 66°Bx rich — by weight and current Brix.',
};

export default function BrixCalculatorPage() {
  return (
    <>
      <AppHeader title="Sugar Adjusting" />
      <Suspense>
        <BrixCalculator />
      </Suspense>
    </>
  );
}
