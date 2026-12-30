import { screen } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';

/**
 * Search the page for a term nothing matches, so it lands on its empty state.
 * The caller asserts the empty state it expects (the "No results found"
 * heading, whether SearchAllLink is there, the empty-state copy).
 */
export async function searchNoMatches(user: UserEvent): Promise<void> {
  const input = screen.getByRole('searchbox');
  await user.type(input, 'xyznonexistent');
}
