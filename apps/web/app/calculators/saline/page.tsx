import type { Metadata } from 'next';
import { Suspense } from 'react';
import AppHeader from '#/components/AppHeader';
import SalineCalculator from '#/components/calculators/SalineCalculator';

export const metadata: Metadata = {
  title: 'Saline Solution Calculator',
  description:
    'How much salt to add to a weight of water to reach a target salinity: the 20% saline solution bartenders dose cocktails with.',
};

export default function SalineCalculatorPage() {
  return (
    <Suspense>
      <div className="mx-auto w-full max-w-(--reading-max-w)">
        <AppHeader title="Saline Solution Calculator" />
        <SalineCalculator />
      </div>
    </Suspense>
  );
}
