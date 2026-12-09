import styles from './style.module.css';

/**
 * The app's own brand mark: the Molten Magma charred-ebony Ku tiki mug with
 * its flaming lime boat, flamed orange slice, and jade fronds — matching the
 * PWA icon set (tools/generate-icons.ts), simplified onto a 24x24 grid so it
 * reads crisply at 24-32px inline chrome on dark surfaces.
 *
 * `mark` (default) is the bare silhouette tuned for header/footer chrome
 * (no background). `detailed` adds the dark volcanic ember badge and spark
 * stars for large decorative use (the offline page).
 */
export default function TikiMark({
  variant = 'mark',
  size = 24,
  className,
  ...props
}: Omit<React.ComponentProps<'svg'>, 'children'> & {
  variant?: 'mark' | 'detailed';
  /** Rendered size in px; defaults to 24. */
  size?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={
        variant === 'mark'
          ? [styles.mark, className].filter(Boolean).join(' ')
          : className
      }
      {...props}
    >
      {variant === 'detailed' && (
        <g>
          <rect
            x="0.5"
            y="0.5"
            width="23"
            height="23"
            rx="5.5"
            className={styles.night}
          />
          <circle cx="12" cy="10.2" r="9.8" className={styles.auraOuter} />
          <circle cx="12" cy="9.6" r="6.8" className={styles.auraInner} />
          <path
            d="M 4.4 4.8 L 4.7 5.5 L 5.4 5.8 L 4.7 6.1 L 4.4 6.8 L 4.1 6.1 L 3.4 5.8 L 4.1 5.5 Z"
            className={styles.starGold}
          />
          <path
            d="M 19.6 5.2 L 19.9 5.8 L 20.5 6.1 L 19.9 6.4 L 19.6 7.0 L 19.3 6.4 L 18.7 6.1 L 19.3 5.8 Z"
            className={styles.starEmber}
          />
          <circle cx="4.2" cy="18.2" r="0.45" className={styles.starEmber} />
          <circle cx="19.8" cy="18.4" r="0.5" className={styles.starGold} />
        </g>
      )}

      {/* Center the mug's visual mass on (12, 12) for inline `mark` use so it
          aligns with neighboring 24px icons while the flame tip rises slightly
          past the top edge (`overflow: visible` via `styles.mark`). `detailed`
          frames the full silhouette inside the rounded night badge. */}
      <g
        transform={
          variant === 'mark'
            ? 'translate(12 12) scale(1.10) translate(-12 -13.3)'
            : 'translate(12 12.2) scale(0.86) translate(-12 -12.6)'
        }
      >
        {/* Flamed orange slice (left) and jade pineapple fronds (right). */}
        <circle cx="8.6" cy="7.6" r="2.0" className={styles.orangeRind} />
        <circle cx="8.6" cy="7.6" r="1.5" className={styles.orangeFlesh} />
        <path
          d="M 14.3 8.1 C 15.8 6.4 17.0 4.6 17.4 3.0 C 15.8 4.0 14.6 5.8 14.0 8.0 Z"
          className={styles.frondDark}
        />
        <path
          d="M 13.7 8.1 C 14.6 6.0 15.1 4.2 15.0 2.6 C 13.8 4.2 13.3 6.0 13.3 8.0 Z"
          className={styles.frondLight}
        />

        {/* Leaping overproof rum flame. */}
        <path
          d="M 12 1.8 C 13.6 3.9 14.4 5.6 13.9 7.2 C 13.5 8.1 12.8 8.5 12 8.5 C 11.2 8.5 10.5 8.1 10.1 7.2 C 9.6 5.6 10.4 3.9 12 1.8 Z"
          className={styles.flameOuter}
        />
        <path
          d="M 12 4.0 C 12.8 5.4 13.1 6.5 12.8 7.5 C 12.6 8.0 12.3 8.2 12 8.2 C 11.7 8.2 11.4 8.0 11.2 7.5 C 10.9 6.5 11.2 5.4 12 4.0 Z"
          className={styles.flameCore}
        />

        {/* Charred-ebony Ku mug body with lifted charcoal highlight for dark UI. */}
        <path
          d="M 6.2 8.5 L 17.8 8.5 L 16.8 14.2 L 16.3 20.5 Q 16.2 21.8 14.9 21.8 L 9.1 21.8 Q 7.8 21.8 7.7 20.5 L 7.2 14.2 Z"
          className={styles.mug}
        />
        <path
          d="M 7.8 9.2 L 9.8 9.2 L 10.2 20.2 L 8.5 20.2 Z"
          className={styles.mugHighlight}
        />

        {/* Rim, ruby rum, and floating spent lime boat. */}
        <ellipse cx="12" cy="8.5" rx="5.8" ry="1.15" className={styles.rim} />
        <ellipse cx="12" cy="8.5" rx="4.7" ry="0.72" className={styles.drink} />
        <path d="M 9.5 7.5 A 2.5 1.4 0 0 0 14.5 7.5 Z" className={styles.limeRind} />
        <ellipse cx="12" cy="7.5" rx="2.45" ry="0.45" className={styles.limePith} />

        {/* Molten lava forehead zigzag, cheek chevrons, and plinth ember line. */}
        <path
          d="M 6.9 9.9 L 8.6 10.5 L 10.1 9.8 L 12 10.8 L 13.9 9.8 L 15.4 10.5 L 17.1 9.9"
          className={styles.lavaLine}
          strokeWidth={0.65}
        />
        <path
          d="M 7.3 14.4 L 8.4 15.2 L 7.6 16.2"
          className={styles.lavaLine}
          strokeWidth={0.55}
        />
        <path
          d="M 16.7 14.4 L 15.6 15.2 L 16.4 16.2"
          className={styles.lavaLine}
          strokeWidth={0.55}
        />
        <path
          d="M 8.1 20.4 Q 12 20.9 15.9 20.4"
          className={styles.lavaLine}
          strokeWidth={0.65}
        />

        {/* Sculpted Ku warrior V-brow, glowing diamond ember eyes, and faceted nose. */}
        <path
          d="M 7.6 11.4 L 12 12.6 L 16.4 11.4"
          className={styles.brow}
          strokeWidth={1.25}
        />
        <polygon
          points="8.0,13.2 9.6,12.3 11.1,13.4 9.5,14.2"
          className={styles.carved}
        />
        <polygon
          points="8.7,13.25 9.6,12.75 10.4,13.35 9.5,13.8"
          className={styles.ember}
        />
        <circle cx="9.55" cy="13.25" r="0.35" className={styles.spark} />

        <polygon
          points="16.0,13.2 14.4,12.3 12.9,13.4 14.5,14.2"
          className={styles.carved}
        />
        <polygon
          points="15.3,13.25 14.4,12.75 13.6,13.35 14.5,13.8"
          className={styles.ember}
        />
        <circle cx="14.45" cy="13.25" r="0.35" className={styles.spark} />

        <polygon points="12,12.4 11.0,15.0 12,15.4" className={styles.noseLight} />
        <polygon points="12,12.4 13.0,15.0 12,15.4" className={styles.noseDark} />

        {/* Figure-8 glowing molten Ku grin with fangs and twin center teeth. */}
        <path
          d="M 8.5 18.2 C 8.3 16.3 10.1 15.8 12 16.4 C 13.9 15.8 15.7 16.3 15.5 18.2 C 15.3 19.3 13.7 19.4 12 18.7 C 10.3 19.4 8.7 19.3 8.5 18.2 Z"
          className={styles.mouthFrame}
        />
        <path
          d="M 9.1 18.1 C 9.0 16.8 10.4 16.4 12 16.9 C 13.6 16.4 15.0 16.8 14.9 18.1 C 14.7 18.7 13.5 18.8 12 18.2 C 10.5 18.8 9.3 18.7 9.1 18.1 Z"
          className={styles.mouthGlow}
        />
        <polygon points="9.6,16.8 10.6,16.7 10.1,18.2" className={styles.toothLight} />
        <polygon points="14.4,16.8 13.4,16.7 13.9,18.2" className={styles.toothLight} />
        <rect
          x="10.9"
          y="16.9"
          width="0.95"
          height="1.35"
          rx="0.2"
          className={styles.toothLight}
        />
        <rect
          x="12.15"
          y="16.9"
          width="0.95"
          height="1.35"
          rx="0.2"
          className={styles.toothGold}
        />
      </g>
    </svg>
  );
}
