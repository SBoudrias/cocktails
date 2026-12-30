import { Card, CardContent } from '#/components/ui/card';

// A page's description card: an ingredient's or a category's own prose in a
// card at the top of its page. Given no text it renders nothing, so pages drop
// their guard around it. The paragraph reads at the cover card's description
// size, not at CardContent's default body size, so every page's description is
// the same.
export default function DescriptionCard({ text }: { text?: string }) {
  if (text === undefined || text === '') return null;

  return (
    <Card className="mx-(--page-inset-tight) my-2">
      <CardContent>
        <p className="text-base leading-snug">{text}</p>
      </CardContent>
    </Card>
  );
}
