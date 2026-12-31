import type { Recipe } from '@cocktails/data';
import { render, screen, fireEvent } from '@testing-library/react';
import { onTestFinished } from 'vitest';
import IngredientList from './index';

function getLinkSearchParams(name: string | RegExp) {
  const href = screen.getByRole('link', { name }).getAttribute('href');
  if (href == null) {
    throw new Error('Expected ingredient link to have an href');
  }
  return new URL(href, 'https://example.com').searchParams;
}

describe('IngredientList', () => {
  const mockIngredients: Recipe['ingredients'] = [
    {
      name: 'Gin',
      slug: 'gin',
      type: 'spirit',
      quantity: { amount: 2, unit: 'oz' as const },
      categories: [],
      refs: [],
      ingredients: [],
    },
    {
      name: 'Lemon Juice',
      slug: 'lemon-juice',
      type: 'juice',
      quantity: { amount: 1, unit: 'oz' as const },
      categories: [],
      refs: [],
      ingredients: [],
    },
  ];

  it('should render serving selector with default value of 1', () => {
    render(<IngredientList ingredients={mockIngredients} />);

    const servingInput = screen.getByLabelText('Number of servings');
    expect(servingInput).toHaveValue(1);
  });

  it('should use provided default servings', () => {
    render(<IngredientList ingredients={mockIngredients} defaultServings={4} />);

    const servingInput = screen.getByLabelText('Number of servings');
    expect(servingInput).toHaveValue(4);
  });

  it('should update serving size when user changes input', () => {
    render(<IngredientList ingredients={mockIngredients} />);

    const servingInput = screen.getByLabelText('Number of servings');
    fireEvent.change(servingInput, { target: { value: '3' } });

    expect(servingInput).toHaveValue(3);
  });

  it('should display approximate and ranged source quantities', () => {
    const sourceQuantities: Recipe['ingredients'] = [
      {
        name: 'Yellow Chartreuse',
        slug: 'yellow-chartreuse',
        type: 'liqueur',
        quantity: { amount: 0.5, modifier: 'scant', unit: 'oz' },
        categories: [],
        refs: [],
        ingredients: [],
      },
      {
        name: 'Mint leaves',
        slug: 'mint-leaves',
        type: 'other',
        quantity: { amount: 6, maximum: 8, unit: 'unit' },
        categories: [],
        refs: [],
        ingredients: [],
      },
    ];

    render(<IngredientList ingredients={sourceQuantities} />);

    const ingredientList = screen.getByRole('list');
    const modifier = screen.getByText('scant');
    const rangeSeparator = screen.getByText('to');

    expect(rangeSeparator).toHaveAttribute('class', modifier.getAttribute('class'));
    expect(ingredientList).toHaveTextContent('½');
    expect(screen.getByText('6')).toBeVisible();
    expect(rangeSeparator).toBeVisible();
    expect(screen.getByText('8')).toBeVisible();
    expect(ingredientList).toHaveTextContent('Mint leaves');
  });

  it('should scale ingredient quantities when servings change', () => {
    const fractionalIngredients: Recipe['ingredients'] = [
      {
        name: 'Test Ingredient',
        slug: 'test-ingredient',
        type: 'spirit',
        quantity: { amount: 0.75, unit: 'oz' as const },
        categories: [],
        refs: [],
        ingredients: [],
      },
    ];

    render(<IngredientList ingredients={fractionalIngredients} defaultServings={1} />);

    // Initially should show ¾ (0.75 displayed as fraction)
    expect(screen.getByText('¾')).toBeInTheDocument();

    // Change to 3 servings
    const servingInput = screen.getByLabelText('Number of servings');
    fireEvent.change(servingInput, { target: { value: '3' } });

    // Should now show 2 ¼ (0.75 * 3 = 2.25, displayed as 2 ¼)
    expect(screen.getByText('2 ¼')).toBeInTheDocument();
  });

  it('keeps counting quantities in their source unit when metric display is selected', () => {
    // Selecting the unit stores it: leave the preferred unit as the test found it.
    onTestFinished(() => {
      window.localStorage.clear();
    });
    const ingredients: Recipe['ingredients'] = [
      {
        name: 'Angostura bitters',
        slug: 'angostura-bitters',
        type: 'bitter',
        quantity: { amount: 2, unit: 'dash' },
        categories: [],
        refs: [],
        ingredients: [],
      },
    ];

    render(<IngredientList ingredients={ingredients} />);

    fireEvent.click(screen.getByRole('radio', { name: 'ml' }));

    const ingredientList = screen.getByRole('list');
    expect(ingredientList).toHaveTextContent('2 dash');
    expect(ingredientList).not.toHaveTextContent('ml');
  });

  it('keeps ordinary ingredient links free of recipe context', () => {
    render(<IngredientList ingredients={mockIngredients} />);

    expect(screen.getByRole('link', { name: /Lemon Juice/i })).toHaveAttribute(
      'href',
      '/ingredient/juice/lemon-juice',
    );
  });

  it('links techniques with the scaled quantity and unit', () => {
    const contextualIngredients: Recipe['ingredients'] = [
      {
        name: 'Lime juice',
        slug: 'lime-juice',
        type: 'juice',
        quantity: { amount: 0.75, unit: 'oz' },
        technique: [{ technique: 'clarification' }, { technique: 'acid-adjustment' }],
        categories: [],
        refs: [],
        ingredients: [],
      },
    ];

    render(<IngredientList ingredients={contextualIngredients} />);

    const initialParams = getLinkSearchParams(/acid-adjusted clarified Lime juice/i);
    expect(initialParams.getAll('technique')).toEqual([
      'clarification',
      'acid-adjustment',
    ]);
    expect(initialParams.get('amount')).toBe('0.75');
    expect(initialParams.get('unit')).toBe('oz');
    expect(initialParams.get('juiceAmount')).toBe('0.75');

    fireEvent.change(screen.getByLabelText('Number of servings'), {
      target: { value: '3' },
    });

    const scaledParams = getLinkSearchParams(/acid-adjusted clarified Lime juice/i);
    expect(scaledParams.get('amount')).toBe('2.25');
    expect(scaledParams.get('unit')).toBe('oz');
    expect(scaledParams.get('juiceAmount')).toBe('2.25');
  });

  it('keeps fat-washed rows linked to the bottle without a percentage sub-line', () => {
    render(
      <IngredientList
        ingredients={[
          {
            name: 'Four Roses Bourbon',
            slug: 'four-roses-bourbon',
            type: 'spirit',
            technique: {
              technique: 'fat-wash',
              fat: 'bacon fat',
              method: 'room-temp',
              percentage: 6,
              duration_minutes: 240,
            },
            quantity: { amount: 2, unit: 'oz' },
            categories: [],
            refs: [],
            ingredients: [],
          },
        ]}
      />,
    );

    const bourbonLink = screen.getByRole('link', {
      name: /bacon fat–washed Four Roses Bourbon/i,
    });
    expect(bourbonLink).not.toHaveTextContent('6% fat');
    const url = new URL(
      bourbonLink.getAttribute('href') ?? '',
      'https://cocktail-index.test',
    );
    expect(url.pathname).toBe('/ingredient/spirit/four-roses-bourbon');
  });

  it('paints the list glass under both toolbar controls', () => {
    render(<IngredientList ingredients={mockIngredients} />);

    // The toolbar rides the page art: both controls take the same surface
    // the ingredients block above them is painted with, and the pair reads
    // as one control group. The picker's glass sits on its wrapper, since
    // the group paints a transparent fill of its own over the surface's.
    const unitPicker = screen.getByRole('radiogroup', {
      name: 'Preferred measurement unit',
    });
    expect(unitPicker.parentElement).toHaveClass('surface', 'rounded-lg');
    expect(document.querySelector('fieldset')).toHaveClass('surface', 'rounded-lg');
  });

  it('shows only the requested toolbar controls', () => {
    const { rerender } = render(
      <IngredientList ingredients={mockIngredients} controls="unit" />,
    );
    expect(
      screen.getByRole('radiogroup', { name: 'Preferred measurement unit' }),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText('Number of servings')).not.toBeInTheDocument();

    rerender(<IngredientList ingredients={mockIngredients} controls="serving" />);
    expect(
      screen.queryByRole('radiogroup', { name: 'Preferred measurement unit' }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText('Number of servings')).toBeInTheDocument();

    rerender(<IngredientList ingredients={mockIngredients} controls={false} />);
    expect(
      screen.queryByRole('radiogroup', { name: 'Preferred measurement unit' }),
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Number of servings')).not.toBeInTheDocument();
  });
});
