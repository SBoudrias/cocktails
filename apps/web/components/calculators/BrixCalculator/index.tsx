'use client';

import { Suspense, useState } from 'react';
import { Button } from '#/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card';
import { LabeledField } from '#/components/ui/labeled-field';

const DEFAULT_JUICE_WEIGHT = 100;

/** Why the current Brix value is rejected, or undefined when it is fine. */
function currentBrixError(currentBrix: number, isValid: boolean): string | undefined {
  if (isValid) {
    return undefined;
  }
  return currentBrix >= 100 ? 'Must be less than 100' : 'Must be lower than target Brix';
}

export default function BrixCalculator() {
  const [juiceWeightValue, setJuiceWeight] = useState<string | number>(
    DEFAULT_JUICE_WEIGHT,
  );
  const [currentBrixValue, setCurrentBrix] = useState<string | number>(0);
  const [targetBrixValue, setTargetBrix] = useState<string | number>(50);

  const juiceWeight = Number.parseFloat(juiceWeightValue as string);
  const currentBrix = Number.parseFloat(currentBrixValue as string) || 0;
  const targetBrix = Number.parseFloat(targetBrixValue as string);

  const isTargetBrixValid = !Number.isNaN(targetBrix) && targetBrix < 100;
  const isCurrentBrixValid =
    !Number.isNaN(currentBrix) && currentBrix < targetBrix && currentBrix < 100;

  // Formula: sugar_weight = (juice_weight * (target_brix - current_brix)) / (100 - target_brix)
  const sugarWeight =
    isTargetBrixValid && isCurrentBrixValid
      ? (juiceWeight * (targetBrix - currentBrix)) / (100 - targetBrix)
      : Number.NaN;

  return (
    <Suspense>
      <Card className="mx-(--page-inset-tight) my-2">
        <CardHeader>
          <CardTitle>Sugar Adjusting</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Turn fresh juice into a consistent syrup or match a recipe’s sweetness despite
            seasonal fruit variations.
          </p>
        </CardContent>
        <CardContent className="flex flex-col gap-4">
          {/* An unconditional row (the other calculators stack below
              600px). Cramped on phones, kept as-is. */}
          <div className="flex flex-row gap-2">
            <LabeledField
              label="Juice weight"
              unit="grams"
              value={juiceWeightValue}
              type="number"
              onChange={(event) => {
                setJuiceWeight(event.target.value);
              }}
              className="min-w-0 flex-1"
            />
            <LabeledField
              label="Juice Brix"
              unit="brix"
              value={currentBrixValue}
              type="number"
              onChange={(event) => {
                setCurrentBrix(event.target.value);
              }}
              error={!isCurrentBrixValid}
              helperText={currentBrixError(currentBrix, isCurrentBrixValid)}
              className="min-w-0 flex-1"
            />
            <LabeledField
              label="Target Brix"
              unit="brix"
              value={targetBrixValue}
              type="number"
              onChange={(event) => {
                setTargetBrix(event.target.value);
              }}
              error={!isTargetBrixValid}
              helperText={!isTargetBrixValid ? 'Must be less than 100' : undefined}
              className="min-w-0 flex-1"
            />
          </div>
          <LabeledField
            label="Sugar to add"
            unit="grams"
            value={
              Number.isNaN(sugarWeight)
                ? ''
                : sugarWeight.toLocaleString('en', { maximumFractionDigits: 2 })
            }
            readOnly
          />
          <div className="flex justify-end">
            <Button
              variant="text-secondary"
              onClick={() => {
                setJuiceWeight(DEFAULT_JUICE_WEIGHT);
                setCurrentBrix(0);
                setTargetBrix(50);
              }}
            >
              Reset to defaults
            </Button>
          </div>
          {/* 16px between every child; these notes carry no extra top
              margin (the parent's gap is the whole spacing). body2
              metrics: 14px on a 1.43 line box, foreground color. */}
          <p className="text-sm leading-[1.43]">
            Note: Use a refractometer to measure the current Brix level of your juice.
            Place a few drops of juice on the refractometer&apos;s prism, close the cover,
            and read the Brix value through the eyepiece.
          </p>
          <p className="text-sm leading-[1.43]">
            Degrees Brix (symbol °Bx) is a measure of the dissolved solids in a liquid. It
            is commonly used to measure dissolved sugar content of a solution. One degree
            Brix is 1 gram of sucrose solute dissolved in 100 grams of solution and
            represents the strength of the solution as percentage by mass.
          </p>
        </CardContent>
      </Card>
    </Suspense>
  );
}
