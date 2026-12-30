import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { setupApp } from '#/vitest.setup';
import SalineCalculatorPage from './page';

describe('SalineCalculatorPage', () => {
  it('calculates a 20% saline solution by default and updates with input', async () => {
    const { user } = await setupApp(<SalineCalculatorPage />);
    const waterWeight = screen.getByRole('spinbutton', { name: 'Water weight' });
    const salinity = screen.getByRole('spinbutton', { name: 'Target Salinity %' });

    expect(waterWeight).toHaveValue(80);
    expect(salinity).toHaveValue(20);
    expect(screen.getByRole('textbox', { name: 'Salt to add' })).toHaveValue('20');

    await user.clear(waterWeight);
    await user.type(waterWeight, '160');

    expect(screen.getByRole('textbox', { name: 'Salt to add' })).toHaveValue('40');
  });

  it('explains the calculator purpose directly under the page heading', async () => {
    await setupApp(<SalineCalculatorPage />);

    const heading = screen.getByRole('heading', {
      level: 1,
      name: 'Saline Solution Calculator',
    });
    const [intro] = screen.getAllByRole('paragraph');
    expect(intro).toHaveTextContent(/mix a dropper bottle of saline solution/i);
    expect(
      heading.compareDocumentPosition(intro!) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });
});
