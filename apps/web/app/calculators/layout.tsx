import PageColumn from '#/components/layout/PageColumn';

// The calculators share one segment: the seven routes are one family of pages
// and all read at the same width, so the column lives here rather than
// repeated in each of the seven page files.
export default function CalculatorsLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <PageColumn>{children}</PageColumn>;
}
