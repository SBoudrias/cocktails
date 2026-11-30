import { screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { vi } from 'vitest';
import { setupApp } from '#/vitest.setup';

/**
 * The list pages' shared search behavior: typing into the searchbox syncs
 * `?search=` to the URL through nuqs. Mounts the page, types the term, and
 * returns the URL-update spy for the test to assert on.
 */
export async function typeInSearchSyncsUrl(page: ReactNode, term: string) {
  const onUrlUpdate = vi.fn();
  const { user } = await setupApp(page, { nuqsOptions: { onUrlUpdate } });

  await user.type(screen.getByRole('searchbox'), term);

  return onUrlUpdate;
}
