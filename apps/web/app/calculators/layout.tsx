// The calculators' reading column: one wrapper for all seven calculator
// routes, the width every card and list block on them shares
// (--reading-max-w — under the cards' 668px shear limit).
export default function CalculatorsLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return <div className="mx-auto w-full max-w-(--reading-max-w)">{children}</div>;
}
