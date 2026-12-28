import type { Metadata } from 'next';
import { Suspense } from 'react';
import SearchRedirect from './SearchRedirect';

export const metadata: Metadata = {
  title: 'Search',
  description:
    'Search Indexotica for cocktail recipes, bottles, ingredients, bars and authors: by name, by what is in the glass or by what is on the shelf.',
};

export default function SearchPage() {
  return (
    <Suspense fallback={null}>
      <SearchRedirect />
    </Suspense>
  );
}
