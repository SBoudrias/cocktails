import styles from './style.module.css';

/**
 * The app's own brand mark: the Molten Magma charred-ebony Ku tiki mug with
 * its flaming lime boat, flamed orange slice, and jade fronds — matching the
 * PWA icon set (tools/generate-icons.ts), drawn on a 32x32 grid with bold,
 * full-frame proportions so the dark silhouette carries equal visual weight
 * beside header titles and footer brand icons.
 *
 * `mark` (default) is the bare silhouette tuned for header/footer chrome
 * (no background). `detailed` adds the dark volcanic ember badge and spark
 * stars for large decorative use (the offline page).
 */
export default function TikiMark({
  variant = 'mark',
  size = 32,
  className,
  ...props
}: Omit<React.ComponentProps<'svg'>, 'children'> & {
  variant?: 'mark' | 'detailed';
  /** Rendered size in px; defaults to 32. */
  size?: number;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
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
          <rect x="0.5" y="0.5" width="31" height="31" rx="7" className={styles.night} />
          <circle cx="16" cy="13.8" r="13.2" className={styles.auraOuter} />
          <circle cx="16" cy="13" r="9.4" className={styles.auraInner} />
          <path
            d="M 5.6 6.2 L 6.0 7.2 L 7.0 7.6 L 6.0 8.0 L 5.6 9.0 L 5.2 8.0 L 4.2 7.6 L 5.2 7.2 Z"
            className={styles.starGold}
          />
          <path
            d="M 26.4 6.8 L 26.8 7.7 L 27.7 8.1 L 26.8 8.5 L 26.4 9.4 L 26.0 8.5 L 25.1 8.1 L 26.0 7.7 Z"
            className={styles.starEmber}
          />
          <circle cx="5.4" cy="24.2" r="0.65" className={styles.starEmber} />
          <circle cx="26.6" cy="24.4" r="0.7" className={styles.starGold} />
        </g>
      )}

      {/* For bare `mark`, fill almost the entire 32x32 frame so the charred
          mug matches the optical mass of adjacent wordmarks and circular
          brand icons. `detailed` insets slightly inside the rounded badge. */}
      <g
        transform={
          variant === 'mark'
            ? 'translate(16 16) scale(1.03) translate(-16 -16)'
            : 'translate(16 16.4) scale(0.84) translate(-16 -16.2)'
        }
      >
        {/* Flamed orange slice (left) and jade pineapple fronds (right). */}
        <circle cx="10.4" cy="9.8" r="3.1" className={styles.orangeRind} />
        <circle cx="10.4" cy="9.8" r="2.3" className={styles.orangeFlesh} />
        <path
          d="M 19.8 10.6 C 22.3 8.1 24.1 5.4 24.8 3.0 C 22.3 4.5 20.3 7.1 19.3 10.4 Z"
          className={styles.frondDark}
        />
        <path
          d="M 18.8 10.6 C 20.2 7.4 21.0 4.6 20.8 2.2 C 19.0 4.6 18.2 7.4 18.2 10.4 Z"
          className={styles.frondLight}
        />

        {/* Leaping overproof rum flame. */}
        <path
          d="M 16 1.2 C 18.6 4.4 19.8 7.0 19.1 9.4 C 18.5 10.7 17.3 11.2 16 11.2 C 14.7 11.2 13.5 10.7 12.9 9.4 C 12.2 7.0 13.4 4.4 16 1.2 Z"
          className={styles.flameOuter}
        />
        <path
          d="M 16 3.0 C 17.7 5.4 18.4 7.4 17.9 9.3 C 17.5 10.3 16.8 10.8 16 10.8 C 15.2 10.8 14.5 10.3 14.1 9.3 C 13.6 7.4 14.3 5.4 16 3.0 Z"
          className={styles.flameMid}
        />
        <path
          d="M 16 5.2 C 17.0 7.0 17.3 8.4 17.0 9.6 C 16.7 10.3 16.4 10.6 16 10.6 C 15.6 10.6 15.3 10.3 15.0 9.6 C 14.7 8.4 15.0 7.0 16 5.2 Z"
          className={styles.flameCore}
        />

        {/* Broad charred-ebony Ku mug body with lifted charcoal highlight. */}
        <path
          d="M 6.0 11.2 L 26.0 11.2 L 24.3 19.4 L 23.5 28.4 Q 23.3 30.4 21.2 30.4 L 10.8 30.4 Q 8.7 30.4 8.5 28.4 L 7.7 19.4 Z"
          className={styles.mug}
        />
        <path
          d="M 8.6 12.2 L 11.9 12.2 L 12.6 28.0 L 9.8 28.0 Z"
          className={styles.mugHighlight}
        />

        {/* Rim, ruby rum, and floating spent lime boat. */}
        <ellipse cx="16" cy="11.2" rx="10.0" ry="1.8" className={styles.rim} />
        <ellipse cx="16" cy="11.2" rx="8.2" ry="1.15" className={styles.drink} />
        <path d="M 11.9 9.6 A 4.1 2.2 0 0 0 20.1 9.6 Z" className={styles.limeRind} />
        <ellipse cx="16" cy="9.6" rx="4.0" ry="0.72" className={styles.limePith} />

        {/* Molten lava forehead zigzag, cheek chevrons, and plinth ember line. */}
        <path
          d="M 7.1 13.4 L 10.0 14.4 L 12.8 13.2 L 16 14.8 L 19.2 13.2 L 22.0 14.4 L 24.9 13.4"
          className={styles.lavaLine}
          strokeWidth={1.0}
        />
        <path
          d="M 7.7 19.8 L 9.6 21.0 L 8.2 22.6"
          className={styles.lavaLine}
          strokeWidth={0.9}
        />
        <path
          d="M 24.3 19.8 L 22.4 21.0 L 23.8 22.6"
          className={styles.lavaLine}
          strokeWidth={0.9}
        />
        <path
          d="M 9.1 28.4 Q 16 29.2 22.9 28.4"
          className={styles.lavaLine}
          strokeWidth={1.0}
        />

        {/* Sculpted Ku warrior V-brow, glowing diamond ember eyes, and faceted nose. */}
        <path
          d="M 8.3 15.6 L 16 17.5 L 23.7 15.6"
          className={styles.brow}
          strokeWidth={1.9}
        />
        <polygon
          points="8.9,18.2 11.7,16.8 14.3,18.5 11.5,19.8"
          className={styles.carved}
        />
        <polygon
          points="10.0,18.3 11.7,17.5 13.2,18.4 11.5,19.2"
          className={styles.ember}
        />
        <circle cx="11.6" cy="18.3" r="0.55" className={styles.spark} />

        <polygon
          points="23.1,18.2 20.3,16.8 17.7,18.5 20.5,19.8"
          className={styles.carved}
        />
        <polygon
          points="22.0,18.3 20.3,17.5 18.8,18.4 20.5,19.2"
          className={styles.ember}
        />
        <circle cx="20.4" cy="18.3" r="0.55" className={styles.spark} />

        <polygon points="16,17.0 14.3,21.0 16,21.6" className={styles.noseLight} />
        <polygon points="16,17.0 17.7,21.0 16,21.6" className={styles.noseDark} />

        {/* Figure-8 glowing molten Ku grin with fangs and twin center teeth. */}
        <path
          d="M 9.8 25.3 C 9.4 22.4 12.6 21.6 16 22.6 C 19.4 21.6 22.6 22.4 22.2 25.3 C 21.8 27.0 19.0 27.2 16 26.0 C 13.0 27.2 10.2 27.0 9.8 25.3 Z"
          className={styles.mouthFrame}
        />
        <path
          d="M 10.8 25.1 C 10.6 23.1 13.1 22.5 16 23.3 C 18.9 22.5 21.4 23.1 21.2 25.1 C 20.9 26.2 18.6 26.3 16 25.3 C 13.4 26.3 11.1 26.2 10.8 25.1 Z"
          className={styles.mouthGlow}
        />
        <polygon points="11.6,23.2 13.3,23.0 12.4,25.3" className={styles.toothLight} />
        <polygon points="20.4,23.2 18.7,23.0 19.6,25.3" className={styles.toothLight} />
        <rect
          x="14.1"
          y="23.3"
          width="1.6"
          height="2.2"
          rx="0.3"
          className={styles.toothLight}
        />
        <rect
          x="16.3"
          y="23.3"
          width="1.6"
          height="2.2"
          rx="0.3"
          className={styles.toothGold}
        />
      </g>
    </svg>
  );
}
