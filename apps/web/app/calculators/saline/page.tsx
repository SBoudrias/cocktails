import type { Metadata } from 'next';
import { Suspense } from 'react';
import AppHeader from '#/components/AppHeader';
import SalineCalculator from '#/components/calculators/SalineCalculator';
import PageColumn from '#/components/layout/PageColumn';

export const metadata: Metadata = {
  title: 'Saline Solution Calculator',
  description:
    'How much salt to add to a weight of water to reach a target salinity: the 20% saline solution bartenders dose cocktails with.',
};

export default function SalineCalculatorPage() {
  return (
    // One card, two fields: like the sugar calculator it stays on the
    // reading column rather than stretching across the wide one.
    <PageColumn>
      <AppHeader title="Saline Solution Calculator" />
      <Suspense>
        <SalineCalculator />
      </Suspense>
    </PageColumn>
  );
}
