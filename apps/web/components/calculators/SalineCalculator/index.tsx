'use client';

import { Suspense, useState } from 'react';
import { Button } from '#/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card';
import { LabeledField } from '#/components/ui/labeled-field';

export default function SalineCalculator() {
  const [waterWeightValue, setWaterWeight] = useState<string | number>(80);
  const [salinityValue, setSalinity] = useState<string | number>(20);

  const waterWeight = Number(waterWeightValue);
  const salinity = Number(salinityValue);

  const isSalinityValid = !Number.isNaN(salinity) && salinity > 0 && salinity < 100;
  const isWaterWeightValid = !Number.isNaN(waterWeight) && waterWeight > 0;

  // Formula: S = (P/100 * W) / (1 - P/100)
  const saltWeight =
    isSalinityValid && isWaterWeightValid
      ? ((salinity / 100) * waterWeight) / (1 - salinity / 100)
      : Number.NaN;

  return (
    <Suspense>
      <Card className="mx-(--page-inset-tight) my-2">
        <CardHeader>
          <CardTitle>Saline Solution Calculator</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            A few drops brighten citrus and tame bitterness, seasoning a cocktail without
            making it taste salty.
          </p>
        </CardContent>
        <CardContent className="flex flex-col gap-4">
          {/* An unconditional row here (8px gap), the two fields
              stretching to equal height. */}
          <div className="flex flex-row gap-2">
            <LabeledField
              label="Water weight"
              unit="grams"
              value={waterWeightValue}
              type="number"
              onChange={(event) => {
                setWaterWeight(event.target.value);
              }}
              className="min-w-0 flex-1"
            />
            <LabeledField
              label="Target Salinity %"
              unit="%"
              value={salinityValue}
              type="number"
              onChange={(event) => {
                setSalinity(event.target.value);
              }}
              error={!isSalinityValid}
              helperText={!isSalinityValid ? 'Must be between 0 and 100' : undefined}
              className="min-w-0 flex-1"
            />
          </div>
          <LabeledField
            label="Salt to add"
            unit="grams"
            value={
              Number.isNaN(saltWeight)
                ? ''
                : saltWeight.toLocaleString('en', { maximumFractionDigits: 2 })
            }
            readOnly
          />
          <div className="flex justify-end">
            <Button
              variant="text-secondary"
              onClick={() => {
                setWaterWeight('');
                setSalinity(20);
              }}
            >
              Reset to defaults
            </Button>
          </div>
        </CardContent>
      </Card>
    </Suspense>
  );
}
