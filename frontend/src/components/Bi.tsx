/**
 * English label with its Hindi line underneath, for the emergency screens.
 * Both are real text (not a toggle), so a stranger reading either language finds the button.
 */
export function Bi({ en, hi, inline = false }: { en: React.ReactNode; hi: string; inline?: boolean }) {
  return (
    <>
      {en}
      <span className={inline ? 'hi hi-inline' : 'hi'} lang="hi">{inline ? ` · ${hi}` : hi}</span>
    </>
  );
}
