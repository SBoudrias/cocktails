import { describe, expect, it } from 'vitest';
import {
  getAbsoluteUrl,
  getOrganizationNode,
  SITE_NAME,
} from '#/modules/structuredData/shared';

describe('getAbsoluteUrl', () => {
  it('puts a site path on the site origin', () => {
    expect(getAbsoluteUrl('/recipes/book/test-book/test-drink')).toBe(
      `https://indexoti.ca/recipes/book/test-book/test-drink/`,
    );
    expect(getAbsoluteUrl('/')).toBe('https://indexoti.ca/');
  });
});

describe('getOrganizationNode', () => {
  it('names the site organization under one @id, so every copy merges', () => {
    const organization = getOrganizationNode();

    expect(SITE_NAME).toBe('Indexotica');
    expect(organization.name).toBe(SITE_NAME);
    expect(organization['@id']).toBe(getAbsoluteUrl('/#organization'));
  });
});
