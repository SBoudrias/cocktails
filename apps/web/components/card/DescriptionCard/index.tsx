import { Card, CardContent } from '#/components/ui/card';

// A page's description card: an ingredient's or a category's own prose in a
// card at the top of its page. Given no text it renders nothing, so pages drop
// their guard around it. textClassName styles the paragraph where the page
// wants a different size than CardContent's default.
export default function DescriptionCard({
  text,
  textClassName,
}: {
  text?: string;
  textClassName?: string;
}) {
  if (text === undefined || text === '') return null;

  return (
    <Card m={1}>
      <CardContent>
        <p className={textClassName}>{text}</p>
      </CardContent>
    </Card>
  );
}
