/**
 * A headline whose words can move on their own: each word sits in a clip
 * mask (`.kf-w`) with an inner span (`.kf-wi`) that scenes animate. React owns
 * every span, so re-renders (language switch) never fight the animation, and
 * the spaces stay real text nodes, so screen readers and search engines read
 * one ordinary sentence. Without the motion layer it is plain text.
 */
export function SplitWords({ text, className = "" }: { text: string; className?: string }) {
  const words = text.split(/\s+/).filter(Boolean);
  return (
    <span className={`kf-split ${className}`}>
      {words.map((w, i) => (
        <span key={i}>
          <span className="kf-w">
            <span className="kf-wi">{w}</span>
          </span>
          {i < words.length - 1 ? " " : null}
        </span>
      ))}
    </span>
  );
}
