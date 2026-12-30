'use client';

import { cn } from 'cn';
import Link from 'next/link';
import { parseAsString, useQueryState } from 'nuqs';
import { type ComponentProps, useState } from 'react';
import { match } from 'ts-pattern';
import { Alert } from '#/components/ui/alert';
import { Button } from '#/components/ui/button';
import { buttonVariants } from '#/components/ui/button-variants';
import { Card, CardContent, CardHeader, CardTitle } from '#/components/ui/card';
import { LabeledField } from '#/components/ui/labeled-field';
import { ToggleGroup, ToggleGroupItem } from '#/components/ui/toggle-group';

const DEFAULT_TARGET_ACIDITY = 6;
const DEFAULT_SOLUTION_VOLUME = 100;

/** The ?juiceAmount URL parameter, shared by the compact calculator's input
 * and its full-calculator link (both read and write the same state). */
const juiceAmountParser = parseAsString.withDefault('1');

type AcidProfile = 'lime' | 'lemon';

function formatNumber(value: number) {
  return Number.isFinite(value)
    ? value.toLocaleString('en', { maximumFractionDigits: 2 })
    : '';
}

function AcidProfileSelector({
  profile,
  onChange,
}: {
  profile: AcidProfile;
  onChange: (profile: AcidProfile) => void;
}) {
  return (
    <ToggleGroup
      value={profile}
      onChange={onChange}
      aria-label="Target acid profile"
      fullWidth
    >
      <ToggleGroupItem value="lime">Lime</ToggleGroupItem>
      <ToggleGroupItem value="lemon">Lemon</ToggleGroupItem>
    </ToggleGroup>
  );
}

type LabeledFieldProps = ComponentProps<typeof LabeledField>;

/** One acidity input: its controlled state, units and validation copy. */
type AcidityField = Pick<
  LabeledFieldProps,
  'label' | 'unit' | 'value' | 'error' | 'helperText'
> & { onChange: LabeledFieldProps['onChange'] };

/**
 * The acidity state the powder and solution calculators share: the juice's
 * current acidity and the target acidity, as controlled inputs with their
 * validity rules. The juice volume itself stays with each calculator (weight
 * in grams for powder, amount in oz for solution), which prepends it to the
 * shared `acidityFields` when rendering.
 */
function useAcidity({ defaultAcidity }: { defaultAcidity: number }) {
  const [targetAcidityValue, setTargetAcidity] = useState(() =>
    DEFAULT_TARGET_ACIDITY.toString(),
  );
  const [acidAmountValue, setAcidAmount] = useState(() => defaultAcidity.toString());

  const targetAcidity = Number.parseFloat(targetAcidityValue);
  const acidAmount = Number.parseFloat(acidAmountValue);
  const isAcidAmountValid = Number.isFinite(acidAmount) && acidAmount >= 0;
  const isTargetAcidityValid =
    Number.isFinite(targetAcidity) && targetAcidity > acidAmount;

  const acidityFields: Array<AcidityField> = [
    {
      label: 'Juice acidity',
      unit: '%',
      value: acidAmountValue,
      onChange: (event) => {
        setAcidAmount(event.target.value);
      },
      error: !isAcidAmountValid,
      helperText: !isAcidAmountValid ? 'Must be zero or greater' : undefined,
    },
    {
      label: 'Target acidity',
      unit: '%',
      value: targetAcidityValue,
      onChange: (event) => {
        setTargetAcidity(event.target.value);
      },
      error: !isTargetAcidityValid,
      helperText: !isTargetAcidityValid
        ? 'Must be greater than juice acidity'
        : undefined,
    },
  ];

  return {
    targetAcidity,
    acidAmount,
    isAcidAmountValid,
    isTargetAcidityValid,
    acidityFields,
    reset: () => {
      setTargetAcidity(DEFAULT_TARGET_ACIDITY.toString());
      setAcidAmount(defaultAcidity.toString());
    },
  };
}

/**
 * The acidity inputs of both calculators: the shared Juice acidity and
 * Target acidity fields from `useAcidity`, preceded by the juice-volume
 * field each calculator passes in.
 */
function AcidityFields({
  juiceField,
  acidityFields,
}: {
  juiceField: AcidityField;
  acidityFields: Array<AcidityField>;
}) {
  return (
    <div className="flex flex-col gap-2 min-[600px]:flex-row min-[600px]:items-center">
      {[juiceField, ...acidityFields].map((field) => (
        <LabeledField
          key={field.label}
          type="number"
          className="min-w-0 flex-1"
          {...field}
        />
      ))}
    </div>
  );
}

function PowderCalculator({
  defaultAcidity,
  profile,
  onProfileChange,
  showFullCalculatorLink,
}: {
  defaultAcidity: number;
  profile: AcidProfile;
  onProfileChange: (profile: AcidProfile) => void;
  showFullCalculatorLink: boolean;
}) {
  const [weightValue, setWeight] = useState('100');
  const {
    targetAcidity,
    acidAmount,
    isAcidAmountValid,
    isTargetAcidityValid,
    acidityFields,
    reset,
  } = useAcidity({ defaultAcidity });

  const weight = Number.parseFloat(weightValue);
  const acidPercentages = match(profile)
    .with('lime', () => ({
      citric: targetAcidity * (2 / 3) - acidAmount,
      malic: targetAcidity * (1 / 3),
    }))
    .with('lemon', () => ({
      citric: targetAcidity - acidAmount,
      malic: 0,
    }))
    .exhaustive();

  const isWeightValid = Number.isFinite(weight) && weight > 0;
  const isProfilePossible = !isTargetAcidityValid || acidPercentages.citric >= 0;
  const isAdjustmentValid =
    isWeightValid && isAcidAmountValid && isTargetAcidityValid && isProfilePossible;

  const citricAcid = isAdjustmentValid
    ? (acidPercentages.citric * weight) / 100
    : Number.NaN;
  const malicAcid = isAdjustmentValid
    ? (acidPercentages.malic * weight) / 100
    : Number.NaN;

  return (
    <CardContent className="flex flex-col gap-4">
      <AcidProfileSelector profile={profile} onChange={onProfileChange} />
      <AcidityFields
        juiceField={{
          label: 'Juice weight',
          unit: 'grams',
          value: weightValue,
          onChange: (event) => {
            setWeight(event.target.value);
          },
          error: !isWeightValid,
          helperText: !isWeightValid ? 'Must be greater than zero' : undefined,
        }}
        acidityFields={acidityFields}
      />
      {!isProfilePossible && (
        <Alert severity="error">
          The juice already contains too much citric acid to reach the selected Lime
          profile by adding acid.
        </Alert>
      )}
      <p className="text-base">Mix and dilute into the juice:</p>
      <LabeledField
        label="Citric acid"
        unit="grams"
        value={formatNumber(citricAcid)}
        readOnly
      />
      {match(profile)
        .with('lime', () => (
          <LabeledField
            label="Malic acid"
            unit="grams"
            value={formatNumber(malicAcid)}
            readOnly
          />
        ))
        .with('lemon', () => null)
        .exhaustive()}
      <div
        className={cn(
          'flex gap-2',
          showFullCalculatorLink ? 'justify-between' : 'justify-end',
        )}
        role="group"
        aria-label="Powder adjustment actions"
      >
        {showFullCalculatorLink && <FullCalculatorLink />}
        <Button
          variant="text-secondary"
          onClick={() => {
            reset();
            setWeight('100');
          }}
          aria-label="Reset powder adjustment to defaults"
        >
          Reset to defaults
        </Button>
      </div>
    </CardContent>
  );
}

function SolutionRecipe({
  profile,
  onProfileChange,
}: {
  profile: AcidProfile;
  onProfileChange: (profile: AcidProfile) => void;
}) {
  const [solutionVolumeValue, setSolutionVolume] = useState(() =>
    DEFAULT_SOLUTION_VOLUME.toString(),
  );
  const solutionVolume = Number.parseFloat(solutionVolumeValue);
  const isSolutionVolumeValid = Number.isFinite(solutionVolume) && solutionVolume > 0;
  const scale = isSolutionVolumeValid
    ? solutionVolume / DEFAULT_SOLUTION_VOLUME
    : Number.NaN;
  const recipe = match(profile)
    .with('lime', () => ({
      citricAcid: 24 * scale,
      malicAcid: 11 * scale,
      approximateWater: 78 * scale,
    }))
    .with('lemon', () => ({
      citricAcid: 35 * scale,
      malicAcid: null,
      approximateWater: null,
    }))
    .exhaustive();

  return (
    <section aria-labelledby="make-acid-solution-heading" className="flex flex-col gap-4">
      {/* The section heading, rendered as an h3: 20px/500/32px. */}
      <h3 id="make-acid-solution-heading" className="text-xl leading-8 font-medium">
        Make the solution
      </h3>
      <AcidProfileSelector profile={profile} onChange={onProfileChange} />
      <p className="text-sm">
        The “1%” name describes its dosing: 1 ml added to 1 oz of juice raises acidity by
        1 percentage point.
      </p>
      <LabeledField
        label="Bottle size"
        unit="ml"
        value={solutionVolumeValue}
        type="number"
        onChange={(event) => {
          setSolutionVolume(event.target.value);
        }}
        error={!isSolutionVolumeValid}
        helperText={!isSolutionVolumeValid ? 'Must be greater than zero' : undefined}
      />
      <LabeledField
        label="Citric acid for solution"
        unit="grams"
        value={formatNumber(recipe.citricAcid)}
        readOnly
      />
      {match(recipe.malicAcid)
        .with(null, () => null)
        .otherwise((malicAcid) => (
          <LabeledField
            label="Malic acid for solution"
            unit="grams"
            value={formatNumber(malicAcid)}
            readOnly
          />
        ))}
      {match(recipe.approximateWater)
        .with(null, () => null)
        .otherwise((approximateWater) => (
          <LabeledField
            label="Approximate water"
            unit="grams"
            value={formatNumber(approximateWater)}
            readOnly
          />
        ))}
      {isSolutionVolumeValid && (
        <p className="text-base">
          Dissolve the acids in some water, then add enough water to reach{' '}
          {formatNumber(solutionVolume)} ml total volume.
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button
          variant="text-secondary"
          onClick={() => {
            setSolutionVolume(DEFAULT_SOLUTION_VOLUME.toString());
          }}
          aria-label="Reset solution recipe to defaults"
        >
          Reset to defaults
        </Button>
      </div>
    </section>
  );
}

function SolutionCalculator({
  defaultAcidity,
  showFullCalculatorLink,
}: {
  defaultAcidity: number;
  showFullCalculatorLink: boolean;
}) {
  const [juiceAmountValue, setJuiceAmount] = useQueryState(
    'juiceAmount',
    juiceAmountParser,
  );
  const [initialJuiceAmount] = useState(juiceAmountValue);
  const {
    targetAcidity,
    acidAmount,
    isAcidAmountValid,
    isTargetAcidityValid,
    acidityFields,
    reset,
  } = useAcidity({ defaultAcidity });

  const juiceAmount = Number.parseFloat(juiceAmountValue);
  const isJuiceAmountValid = Number.isFinite(juiceAmount) && juiceAmount > 0;
  const solutionAmount =
    isJuiceAmountValid && isAcidAmountValid && isTargetAcidityValid
      ? juiceAmount * (targetAcidity - acidAmount)
      : Number.NaN;

  return (
    <CardContent className="flex flex-col gap-4">
      <AcidityFields
        juiceField={{
          label: 'Juice amount',
          unit: 'oz',
          value: juiceAmountValue,
          onChange: (event) => {
            void setJuiceAmount(event.target.value);
          },
          error: !isJuiceAmountValid,
          helperText: !isJuiceAmountValid ? 'Must be greater than zero' : undefined,
        }}
        acidityFields={acidityFields}
      />
      <LabeledField
        label="Acid solution to add"
        unit="ml"
        value={formatNumber(solutionAmount)}
        readOnly
      />
      <div
        className={cn(
          'flex gap-2',
          showFullCalculatorLink ? 'justify-between' : 'justify-end',
        )}
        role="group"
        aria-label="Solution adjustment actions"
      >
        {showFullCalculatorLink && <FullCalculatorLink />}
        <Button
          variant="text-secondary"
          onClick={() => {
            void setJuiceAmount(initialJuiceAmount);
            reset();
          }}
          aria-label="Reset juice adjustment to defaults"
        >
          Reset to defaults
        </Button>
      </div>
    </CardContent>
  );
}

// A text button shape rendered on the link itself.
function FullCalculatorLink() {
  const [juiceAmount] = useQueryState('juiceAmount', juiceAmountParser);

  return (
    <Link
      href={{
        pathname: '/calculators/acid-adjusting',
        query: { juiceAmount },
      }}
      className={buttonVariants({ variant: 'text' })}
    >
      Full calculator
    </Link>
  );
}

export default function AcidAdjustingCalculator({
  defaultAcidity,
  compact = false,
}: {
  defaultAcidity: number;
  compact?: boolean;
}) {
  const [type, setType] = useState<'powder' | 'solution'>('solution');
  const [profile, setProfile] = useState<AcidProfile>('lime');

  return (
    <>
      <Card className="mx-(--page-inset-tight) my-2">
        <CardHeader>
          <CardTitle>Acid Adjusting</CardTitle>
        </CardHeader>
        {!compact && (
          <CardContent>
            <p className="text-muted-foreground">
              Give a sweeter juice the tartness of lime or lemon so it can anchor a sour
              on its own.
            </p>
          </CardContent>
        )}
        {/* The technique switch on its own full-width line under the title
            — it used to sit in the header's corner, too close to the
            frame's top edge; this is the same form-line pattern as the acid
            profile selectors in the calculators below. */}
        <CardContent>
          <ToggleGroup
            value={type}
            onChange={setType}
            aria-label="Preferred acid-adjusting technique"
            fullWidth
          >
            <ToggleGroupItem value="solution">Solution</ToggleGroupItem>
            <ToggleGroupItem value="powder">Powder</ToggleGroupItem>
          </ToggleGroup>
        </CardContent>
        {match(type)
          .with('powder', () => (
            <PowderCalculator
              defaultAcidity={defaultAcidity}
              profile={profile}
              onProfileChange={setProfile}
              showFullCalculatorLink={compact}
            />
          ))
          .with('solution', () => (
            <SolutionCalculator
              defaultAcidity={defaultAcidity}
              showFullCalculatorLink={compact}
            />
          ))
          .exhaustive()}
      </Card>
      {/* The solution recipe as its own card — only on the full calculator
          page, and only for the solution technique (the powder card carries
          its own acid profile selector). */}
      {!compact && type === 'solution' && (
        <Card className="mx-(--page-inset-tight) my-2">
          <CardContent>
            <SolutionRecipe profile={profile} onProfileChange={setProfile} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
