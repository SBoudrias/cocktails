import { getAuthor } from '@cocktails/data/authors';
import { getAuthorCredits } from '@cocktails/data/credits';
import { getRecipesByAuthor } from '@cocktails/data/recipes';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { AuthorAboutCard } from '#/components/card/EntityAboutCard';
import SearchableRecipePage from '#/components/SearchableRecipePage';
import {
  getAuthorSourcePicker,
  toBakedRecipeListItems,
} from '#/modules/recipe/recipeListItem';
import { authorDescription, authorTitle } from '#/modules/seo/seoMetadata';

type Props = {
  params: Promise<{ name: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { name } = await params;
  const author = await getAuthor(name);

  if (!author) {
    return {
      title: 'Author Not Found',
    };
  }

  const authorRecipes = await getRecipesByAuthor(author);

  return {
    title: authorTitle(author),
    description: authorDescription(author, authorRecipes),
  };
}

export async function generateStaticParams() {
  const authors = await getAuthorCredits();
  return authors.map(({ slug }) => ({ name: slug }));
}

export default async function AuthorRecipesPage({ params }: Props) {
  const { name } = await params;
  const author = await getAuthor(name);

  // getAuthor falls back to the recipes' attributions when the entity file is
  // missing, so no match means no author by that slug is credited anywhere.
  if (!author) {
    notFound();
  }

  const authorRecipes = await getRecipesByAuthor(author);

  if (authorRecipes.length === 0) {
    notFound();
  }

  // getAuthor resolves the entity's bars/sources refs into full entities, so
  // the card renders every dimension of the author from its one object.
  return (
    <SearchableRecipePage
      recipes={toBakedRecipeListItems(authorRecipes, {
        pickSource: getAuthorSourcePicker(author),
      })}
      catalogKey={`list/authors/${author.slug}`}
      recipeCount={authorRecipes.length}
      listHeader={`Recipes by ${author.name}`}
    >
      <AuthorAboutCard author={author} className="mx-(--page-inset) my-4" />
    </SearchableRecipePage>
  );
}
