// The calculators' reading column: every card and list block on the seven
// routes shares --reading-max-w, which stays under the cards' 668px shear
// limit.
export default function CalculatorsLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <div className="mx-auto w-full max-w-(--reading-max-w)">{children}</div>;
}
