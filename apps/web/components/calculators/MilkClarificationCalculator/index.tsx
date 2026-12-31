'use client';

import { tryConvertVolume } from '@cocktails/conversion';
import { useSearchParams } from 'next/navigation';
import { Suspense, useReducer } from 'react';
import type { ReactNode } from 'react';
import { match } from 'ts-pattern';
import { CalculatorInstructions } from '#/components/calculators/CalculatorInstructions';
import SplitColumns from '#/components/layout/SplitColumns';
import UnitSelector, { type Unit } from '#/components/Quantity/Selector';
import { Alert } from '#/components/ui/alert';
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card';
import { LabeledField } from '#/components/ui/labeled-field';
import { Select } from '#/components/ui/select';
import { formatAmount } from '#/modules/recipe/formatAmount';
import { buildMilkClarificationSteps } from '#/modules/techniques/milkClarification';

const DEFAULT_BATCH_VOLUME = 1000;
const DEFAULT_MILK_RATIO = 0.25;
const MILK_TYPES = ['Whole milk', 'Coconut milk', 'Other milk'];
const FRIENDLY_VOLUME_STEPS: Record<Unit, number> = { ml: 5, oz: 0.25 };

function isValidBatchVolume(value: string | number) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0;
}

function roundToFriendlyVolume(amount: number, unit: Unit) {
  const step = FRIENDLY_VOLUME_STEPS[unit];
  const rounded = Math.round(amount / step) * step;
  return rounded > 0 ? rounded : amount;
}

function getMilliliters(amount: number, unit: Unit) {
  return tryConvertVolume({ amount, unit }, 'ml')?.amount ?? amount;
}

function normalizeMilkType(milkType: string | null) {
  const normalizedMilkType = milkType?.trim().replaceAll(/\s+/g, ' ');

  if (!normalizedMilkType) {
    return 'Whole milk';
  }

  return (
    MILK_TYPES.find(
      (canonicalMilkType) =>
        canonicalMilkType.toLowerCase() === normalizedMilkType.toLowerCase(),
    ) ?? normalizedMilkType
  );
}

function getInitialBatchVolume(searchParams: Pick<URLSearchParams, 'get'>) {
  const unit: Unit = match(searchParams.get('unit'))
    .with('oz', () => 'oz' as const)
    .otherwise(() => 'ml' as const);
  const amount = Number(searchParams.get('amount'));

  if (!isValidBatchVolume(amount)) {
    return {
      batchVolumeValue: DEFAULT_BATCH_VOLUME as string | number,
      batchVolumeMilliliters: DEFAULT_BATCH_VOLUME,
      unit: 'ml' as Unit,
    };
  }

  const batchVolume = roundToFriendlyVolume(amount, unit);

  return {
    batchVolumeValue: batchVolume,
    batchVolumeMilliliters: getMilliliters(batchVolume, unit),
    unit,
  };
}

function getInitialMilkRatio(searchParams: Pick<URLSearchParams, 'get'>) {
  const ratio = Number(searchParams.get('ratio'));
  const isRecipeRatio = Number.isFinite(ratio) && ratio > 0 && ratio < 1;

  return {
    milkRatio: isRecipeRatio ? ratio : DEFAULT_MILK_RATIO,
    hasRecipeMilkRatio: isRecipeRatio,
  };
}

function formatMilkRatioPercent(ratio: number) {
  const percent = ratio * 100;
  return Number.isInteger(percent) ? percent : Math.round(percent * 10) / 10;
}

type CalculatorState = {
  batchVolumeMilliliters: number;
  batchVolumeValue: string | number;
  milkRatio: number;
  hasRecipeMilkRatio: boolean;
  milkType: string;
  customMilkType: string | undefined;
  unit: Unit;
};

function getInitialState(searchParams: Pick<URLSearchParams, 'get'>): CalculatorState {
  const milkType = normalizeMilkType(searchParams.get('milkType'));

  return {
    ...getInitialBatchVolume(searchParams),
    ...getInitialMilkRatio(searchParams),
    milkType,
    customMilkType: MILK_TYPES.includes(milkType) ? undefined : milkType,
  };
}

type CalculatorAction =
  | { type: 'change-batch-volume'; value: string }
  | { type: 'change-milk-type'; value: string }
  | { type: 'change-unit'; value: Unit };

function calculatorReducer(
  state: CalculatorState,
  action: CalculatorAction,
): CalculatorState {
  return match(action)
    .with({ type: 'change-batch-volume' }, ({ value }) => ({
      ...state,
      ...(isValidBatchVolume(value)
        ? { batchVolumeMilliliters: getMilliliters(Number(value), state.unit) }
        : {}),
      batchVolumeValue: value,
    }))
    .with({ type: 'change-milk-type' }, ({ value }) => ({
      ...state,
      milkType: value,
    }))
    .with({ type: 'change-unit' }, ({ value: unit }) => {
      if (unit === state.unit) {
        return state;
      }
      if (!isValidBatchVolume(state.batchVolumeValue)) {
        return { ...state, unit };
      }

      const converted = tryConvertVolume(
        { amount: state.batchVolumeMilliliters, unit: 'ml' },
        unit,
      );

      return {
        ...state,
        batchVolumeValue:
          converted == null
            ? state.batchVolumeValue
            : roundToFriendlyVolume(converted.amount, unit),
        unit,
      };
    })
    .exhaustive();
}

const milkClarificationCardHeader = (
  <>
    <CardHeader>
      <CardTitle>Milk Clarification</CardTitle>
    </CardHeader>
    <CardContent>
      <p className="text-muted-foreground">
        Soften harsh tannins into a crystal-clear, silky milk punch that stays fresh in
        the fridge for weeks.
      </p>
    </CardContent>
  </>
);

function MilkClarificationCalculatorContent({
  aside,
}: {
  /** The page's right-column content below the steps (its recipe list). */
  aside?: ReactNode;
}) {
  const searchParams = useSearchParams();
  const [state, dispatch] = useReducer(calculatorReducer, searchParams, getInitialState);
  const {
    batchVolumeValue,
    milkRatio,
    hasRecipeMilkRatio,
    milkType,
    customMilkType,
    unit,
  } = state;
  const milkOptions = customMilkType ? [...MILK_TYPES, customMilkType] : MILK_TYPES;
  const isBatchVolumeValid = isValidBatchVolume(batchVolumeValue);
  const milkVolume = isBatchVolumeValid
    ? roundToFriendlyVolume(Number(batchVolumeValue) * milkRatio, unit)
    : Number.NaN;
  const milkQuantityText = isBatchVolumeValid
    ? `${formatAmount(milkVolume)} ${unit} of ${milkType.toLowerCase()}`
    : undefined;

  const milkGuidance = match(milkType)
    .with('Whole milk', () => undefined)
    .otherwise(() => 'Results vary by product, so test a small batch before scaling up.');

  const instructions = buildMilkClarificationSteps({
    milkType,
    milkAmount: milkQuantityText,
    includeAcidityCheck: true,
  });

  return (
    <SplitColumns
      ratio="even"
      stickyFirst
      className="lg:pt-4"
      first={
        <Card className="mx-(--page-inset-tight) my-2">
          {milkClarificationCardHeader}
          <CardContent>
            <section aria-label="Milk quantity" className="flex flex-col gap-4">
              <LabeledField
                label="Cocktail batch volume"
                unit={unit}
                value={batchVolumeValue}
                type="number"
                onChange={(event) => {
                  dispatch({ type: 'change-batch-volume', value: event.target.value });
                }}
                error={!isBatchVolumeValid}
                helperText={
                  isBatchVolumeValid
                    ? 'Cocktail mixture before adding milk.'
                    : 'Must be greater than 0'
                }
                min={0}
                step="any"
              />
              <div className="flex flex-col gap-4 min-[600px]:flex-row">
                <Select
                  label="Milk"
                  value={milkType}
                  options={milkOptions}
                  onChange={(value) => {
                    dispatch({ type: 'change-milk-type', value });
                  }}
                  className="min-w-0 flex-1"
                />
                <LabeledField
                  label={
                    hasRecipeMilkRatio
                      ? 'Recipe milk-to-batch ratio'
                      : 'Milk-to-batch ratio'
                  }
                  unit="%"
                  value={formatMilkRatioPercent(milkRatio)}
                  readOnly
                  className="min-w-0 flex-1"
                />
              </div>
              <UnitSelector
                value={unit}
                onChange={(nextUnit) => {
                  dispatch({ type: 'change-unit', value: nextUnit });
                }}
              />
              <div role="status" aria-live="polite">
                {isBatchVolumeValid ? (
                  <p className="text-2xl leading-8 font-normal">
                    Add {formatAmount(milkVolume)} {unit} of {milkType.toLowerCase()}
                  </p>
                ) : (
                  <p className="text-base">
                    Enter a valid batch volume to calculate the milk to add.
                  </p>
                )}
                {milkGuidance && <p className="text-sm">{milkGuidance}</p>}
              </div>
              {!hasRecipeMilkRatio && (
                <p className="text-sm">
                  This uses a {formatMilkRatioPercent(milkRatio)}% milk-to-batch starting
                  point from the{' '}
                  <a
                    href="https://www.campariacademy.com/en-us/training/tools-techniques/milk-punch-guide-and-recipes/"
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="text-primary underline"
                  >
                    Campari Academy milk punch guide
                  </a>
                  . If following a recipe, use its specified milk quantity instead of this
                  general starting point.
                </p>
              )}
              <Alert severity="warning">
                Clarified dairy milk punch still contains dairy allergens. Check
                alternative milks for nut or soy allergens.
              </Alert>
            </section>
          </CardContent>
        </Card>
      }
      second={
        <>
          <CalculatorInstructions steps={instructions} />
          {aside}
        </>
      }
    />
  );
}

export default function MilkClarificationCalculator({
  aside,
}: {
  /** The page's right-column content below the steps (its recipe list). */
  aside?: ReactNode;
}) {
  return (
    // Render the card header and intro as the Suspense fallback so the static
    // export ships them in HTML while useSearchParams suspends the inputs.
    <Suspense
      fallback={
        <SplitColumns
          ratio="even"
          stickyFirst
          className="lg:pt-4"
          first={
            <Card className="mx-(--page-inset-tight) my-2">
              {milkClarificationCardHeader}
            </Card>
          }
          second={aside}
        />
      }
    >
      <MilkClarificationCalculatorContent aside={aside} />
    </Suspense>
  );
}
