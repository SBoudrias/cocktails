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
    <>
      <AppHeader
        title="Saline Solution Calculator"
        underTitle={
          <p className="px-4 text-sm text-muted-foreground">
            Mix a dropper bottle of saline solution to brighten citrus and tame bitterness
            with a few drops per drink. Enter your water weight and target salinity — 20%
            is standard — to get the exact grams of salt.
          </p>
        }
      />
      <Suspense>
        <SalineCalculator />
      </Suspense>
    </>
  );
}
