import React from 'react';

/*
 * Hand-drawn "naive" illustrations for Parité.
 * Outlines use currentColor (forest ink by default); colour fills are printed
 * slightly off-register from the outline, like a risograph or a felt-tip sketch.
 * All doodles are decorative unless a `title` is passed.
 */

const INK = 'currentColor';
const VIOLET = '#7D50F2';
const VIOLET_SOFT = '#ECE3FF';
const BEIGE = '#E0D1B4';
const CREAM = '#FFFBF3';
const FERN_SOFT = '#DFE9D3';
const BLUSH = '#F6DED3';

export interface DoodleProps {
  className?: string;
  title?: string;
}

const stroke = {
  fill: 'none',
  stroke: INK,
  strokeWidth: 2.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

const thin = { ...stroke, strokeWidth: 2 };

const DoodleSvg: React.FC<React.PropsWithChildren<DoodleProps & { viewBox: string }>> = ({
  className = '',
  title,
  viewBox,
  children,
}) => (
  <svg
    viewBox={viewBox}
    className={`doodle ${className}`.trim()}
    xmlns="http://www.w3.org/2000/svg"
    {...(title ? { role: 'img', 'aria-label': title } : { 'aria-hidden': true, focusable: false })}
  >
    {children}
  </svg>
);

export const ParityMark: React.FC<DoodleProps> = props => (
  <DoodleSvg viewBox="0 0 48 48" {...props}>
    <path d="M10 13 C 16 6, 35 5, 42 12 C 48 19, 47 35, 41 41 C 34 47, 16 47, 10 41 C 4 34, 4 20, 10 13 Z" fill="#182E21" />
    <path d="M7 10 C 13 3, 32 2, 39 9 C 45 16, 44 32, 38 38 C 31 44, 13 44, 7 38 C 1 31, 1 17, 7 10 Z" fill={VIOLET} stroke="#182E21" strokeWidth="2.2" strokeLinejoin="round" />
    <path d="M23 9.5 L 27.5 23 L 23 23 Z" fill={CREAM} stroke="#182E21" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M23 36.5 L 18.5 23 L 23 23 Z" fill="#182E21" stroke="#182E21" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M27.5 23 L 23 36.5 L 23 23 Z" fill={BEIGE} stroke="#182E21" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M18.5 23 L 23 9.5 L 23 23 Z" fill={CREAM} stroke="#182E21" strokeWidth="1.6" strokeLinejoin="round" />
    <circle cx="23" cy="23" r="2.2" fill={CREAM} stroke="#182E21" strokeWidth="1.4" />
  </DoodleSvg>
);

export const DoodleSparkle: React.FC<DoodleProps & { color?: string }> = ({ color = VIOLET, ...props }) => (
  <DoodleSvg viewBox="0 0 40 40" {...props}>
    <path d="M21 6 C 22 15, 25 18, 35 20 C 25 22, 22 26, 21 35 C 20 26, 17 22, 7 20 C 17 18, 20 15, 21 6 Z" fill={color} />
    <path d="M19 4 C 20 13, 23 16, 33 18 C 23 20, 20 24, 19 33 C 18 24, 15 20, 5 18 C 15 16, 18 13, 19 4 Z" {...thin} />
  </DoodleSvg>
);

export const DoodleSquiggle: React.FC<DoodleProps & { color?: string }> = ({ color = VIOLET, ...props }) => (
  <DoodleSvg viewBox="0 0 200 20" {...props}>
    <path
      d="M3 12 C 20 4, 36 17, 54 9 C 72 2, 88 16, 108 9 C 126 3, 142 15, 160 8 C 172 4, 186 11, 197 7"
      fill="none"
      stroke={color}
      strokeWidth="4.5"
      strokeLinecap="round"
      vectorEffect="non-scaling-stroke"
    />
  </DoodleSvg>
);

export const DoodleArrow: React.FC<DoodleProps> = props => (
  <DoodleSvg viewBox="0 0 90 70" {...props}>
    <path d="M84 8 C 62 2, 38 10, 30 28 C 24 42, 30 56, 44 62" {...stroke} />
    <path d="M33 52 C 37 57, 41 60, 45 62 C 40 64, 35 65, 30 67" {...stroke} />
  </DoodleSvg>
);

export const DoodleCheck: React.FC<DoodleProps & { color?: string }> = ({ color = FERN_SOFT, ...props }) => (
  <DoodleSvg viewBox="0 0 32 32" {...props}>
    <path d="M7 6 C 13 3, 23 4, 27 9 C 31 15, 29 24, 23 27 C 17 30, 9 29, 6 24 C 3 19, 3 10, 7 6 Z" fill={color} />
    <path d="M9 17 C 11 19, 13 21, 14 23 C 17 17, 21 12, 26 8" {...stroke} strokeWidth="2.8" />
  </DoodleSvg>
);

export const DoodleSuitcase: React.FC<DoodleProps> = props => (
  <DoodleSvg viewBox="0 0 140 130" {...props}>
    <path d="M30 50 C 54 46, 100 45, 126 49 C 130 66, 130 96, 127 115 C 102 119, 54 119, 29 116 C 26 96, 26 68, 30 50 Z" fill={BEIGE} />
    <path d="M23 44 C 47 40, 96 39, 119 43 C 123 60, 123 90, 120 109 C 95 113, 48 113, 22 110 C 19 90, 19 62, 23 44 Z" {...stroke} />
    <path d="M56 42 C 55 31, 58 25, 70 25 C 82 25, 85 30, 84 42" {...stroke} />
    <path d="M62 42 C 62 35, 64 31, 70 31 C 77 31, 79 34, 78 42" {...thin} />
    <path d="M42 43 C 43 64, 43 88, 42 111" {...thin} />
    <path d="M100 42 C 101 64, 101 88, 100 111" {...thin} />
    <circle cx="74" cy="78" r="13" fill={VIOLET} />
    <path d="M58 75 C 58 67, 65 62, 71 62 C 79 63, 84 69, 83 76 C 82 84, 76 89, 70 89 C 62 89, 58 82, 58 75 Z" {...thin} />
    <path d="M71 82 C 65 77, 65 72, 68.5 72 C 70 72, 71 73.2, 71 74.5 C 71 73.2, 72 72, 73.5 72 C 77 72, 77 77, 71 82 Z" fill={CREAM} stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
    <path d="M27 58 L 30 52 L 33 58 L 39 59 L 34.5 63 L 35.5 69 L 30 66 L 24.5 69 L 25.5 63 L 21 59 Z" fill={BLUSH} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
    <circle cx="34" cy="117" r="4.5" {...thin} />
    <circle cx="108" cy="117" r="4.5" {...thin} />
  </DoodleSvg>
);

export const DoodlePlane: React.FC<DoodleProps> = props => (
  <DoodleSvg viewBox="0 0 170 110" {...props}>
    <path
      d="M6 98 C 24 94, 36 76, 52 72 C 72 68, 76 92, 60 93 C 44 94, 46 68, 70 60 C 88 54, 102 54, 114 50"
      fill="none"
      stroke={INK}
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeDasharray="3 8"
    />
    <path d="M117 55 L 167 21 L 144 78 L 132 63 Z" fill={VIOLET_SOFT} />
    <path d="M112 50 L 163 16 L 139 74 L 128 58 Z" {...stroke} />
    <path d="M128 58 L 163 16" {...thin} />
    <path d="M128 58 L 125 72 L 136 66" {...thin} />
  </DoodleSvg>
);

export const DoodleCoins: React.FC<DoodleProps> = props => (
  <DoodleSvg viewBox="0 0 120 100" {...props}>
    <path d="M22 50 C 22 44, 64 44, 64 50 L 64 80 C 64 86, 22 86, 22 80 Z" fill={BEIGE} />
    <path d="M18 46 C 18 39, 60 39, 60 46 C 60 52, 18 52, 18 46 Z" {...stroke} />
    <path d="M18 46 L 18 75 C 18 81, 60 81, 60 75 L 60 46" {...stroke} />
    <path d="M18 56 C 18 62, 60 62, 60 56" {...thin} />
    <path d="M18 65 C 18 71, 60 71, 60 65" {...thin} />
    <circle cx="88" cy="66" r="16" fill={VIOLET_SOFT} />
    <path d="M70 62 C 70 52, 78 46, 86 46 C 96 46, 102 54, 101 63 C 100 73, 93 79, 85 79 C 76 79, 70 72, 70 62 Z" {...stroke} />
    <path d="M78 62 C 78 57, 82 54, 86 54 C 91 54, 94 58, 93 63 C 92 68, 89 71, 85 71 C 81 71, 78 67, 78 62 Z" {...thin} />
    <path d="M96 34 L 99 26" {...thin} />
    <path d="M104 40 L 111 36" {...thin} />
    <path d="M30 30 L 33 23" {...thin} />
  </DoodleSvg>
);

export const DoodleReceipt: React.FC<DoodleProps> = props => (
  <DoodleSvg viewBox="0 0 100 130" {...props}>
    <path d="M25 17 C 43 15, 67 15, 85 17 C 86 49, 86 83, 85 115 L 77 123 L 69 115 L 61 123 L 53 115 L 45 123 L 37 115 L 29 123 L 25 117 C 24 85, 24 49, 25 17 Z" fill={BEIGE} />
    <path d="M20 12 C 38 10, 62 10, 80 12 C 81 44, 81 78, 80 110 L 72 118 L 64 110 L 56 118 L 48 110 L 40 118 L 32 110 L 24 118 L 20 112 C 19 80, 19 44, 20 12 Z" {...stroke} />
    <path d="M32 30 C 44 29, 56 29, 68 30" {...thin} />
    <path d="M32 44 C 42 43, 50 43, 58 44" {...thin} />
    <path d="M32 58 C 44 57, 56 57, 66 58" {...thin} />
    <path d="M32 74 L 68 74" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeDasharray="2 5" />
    <path d="M32 89 C 42 88, 48 88, 54 89" {...stroke} strokeWidth="3.2" />
    <circle cx="66" cy="92" r="9" fill={VIOLET} />
    <path d="M61 91 C 62.5 92.5, 63.5 94, 64 95.5 C 66 92, 68 89.5, 71 87.5" fill="none" stroke={CREAM} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </DoodleSvg>
);

export const DoodleScale: React.FC<DoodleProps> = props => (
  <DoodleSvg viewBox="0 0 120 110" {...props}>
    <path d="M13 64 C 17 74, 37 74, 41 64 Z" fill={FERN_SOFT} />
    <path d="M85 56 C 89 66, 109 66, 113 56 Z" fill={VIOLET_SOFT} />
    <path d="M60 20 C 60 46, 60 74, 60 94" {...stroke} />
    <path d="M38 98 C 50 94, 70 94, 82 98 C 80 103, 40 103, 38 98 Z" {...stroke} />
    <path d="M22 34 C 40 29, 80 25, 98 27" {...stroke} />
    <circle cx="60" cy="16" r="4" {...thin} />
    <path d="M23 34 L 13 61 M 23 34 L 35 61" {...thin} />
    <path d="M97 28 L 85 53 M 97 28 L 107 53" {...thin} />
    <path d="M9 61 C 13 71, 33 71, 38 61 Z" {...stroke} />
    <path d="M81 53 C 85 63, 105 63, 110 53 Z" {...stroke} />
    <path d="M17 57 C 17 54, 29 54, 29 57 C 29 60, 17 60, 17 57 Z" fill={BEIGE} stroke={INK} strokeWidth="1.6" />
  </DoodleSvg>
);

export const DoodleLock: React.FC<DoodleProps> = props => (
  <DoodleSvg viewBox="0 0 100 120" {...props}>
    <path d="M25 57 C 45 54, 67 54, 87 57 C 89 75, 89 97, 87 113 C 67 116, 45 116, 25 113 C 23 97, 23 75, 25 57 Z" fill={BEIGE} />
    <path d="M32 52 C 30 30, 38 18, 50 18 C 62 18, 70 30, 68 52" {...stroke} />
    <path d="M40 52 C 39 36, 43 27, 50 27 C 57 27, 61 36, 60 52" {...thin} />
    <path d="M20 52 C 40 49, 62 49, 82 52 C 84 70, 84 92, 82 108 C 62 111, 40 111, 20 108 C 18 92, 18 70, 20 52 Z" {...stroke} />
    <path d="M51 92 C 40 84, 40 73, 47 73 C 50 73, 51 75, 51 77.5 C 51 75, 53 73, 56 73 C 63 73, 62 84, 51 92 Z" fill={VIOLET} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
  </DoodleSvg>
);

export const DoodleGlobe: React.FC<DoodleProps> = props => (
  <DoodleSvg viewBox="0 0 120 120" {...props}>
    <path d="M64 19 C 90 19, 109 39, 109 64 C 109 90, 90 109, 64 109 C 38 109, 19 90, 19 64 C 19 39, 38 19, 64 19 Z" fill={VIOLET_SOFT} />
    <path d="M60 14 C 86 14, 106 34, 106 60 C 106 86, 86 106, 60 106 C 34 106, 14 86, 14 60 C 14 34, 34 14, 60 14 Z" {...stroke} />
    <path d="M60 15 C 43 32, 43 88, 60 105" {...thin} />
    <path d="M60 15 C 77 32, 77 88, 60 105" {...thin} />
    <path d="M15 60 C 40 66, 80 66, 105 60" {...thin} />
    <path d="M23 37 C 44 42, 76 42, 97 37" {...thin} />
    <path d="M23 83 C 44 78, 76 78, 97 83" {...thin} />
    <path d="M4 46 C 22 18, 96 8, 116 36" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" strokeDasharray="2 6" />
    <circle cx="111" cy="31" r="7" fill={BEIGE} stroke={INK} strokeWidth="2" />
  </DoodleSvg>
);

export const DoodleEnvelope: React.FC<DoodleProps> = props => (
  <DoodleSvg viewBox="0 0 130 100" {...props}>
    <path d="M19 27 C 51 24, 91 24, 121 27 C 123 49, 123 71, 121 91 C 91 94, 51 94, 19 91 C 17 71, 17 49, 19 27 Z" fill={BEIGE} />
    <path d="M14 22 C 46 19, 86 19, 116 22 C 118 44, 118 66, 116 86 C 86 89, 46 89, 14 86 C 12 66, 12 44, 14 22 Z" {...stroke} />
    <path d="M15 24 C 36 40, 50 52, 65 56 C 80 52, 96 40, 115 24" {...stroke} />
    <path d="M65 64 C 56 57, 56 49, 61.5 49 C 63.5 49, 65 50.5, 65 52.5 C 65 50.5, 66.5 49, 68.5 49 C 74 49, 74 57, 65 64 Z" fill={VIOLET} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
    <path d="M2 40 L 9 40 M 0 52 L 8 52 M 3 64 L 9 64" {...thin} />
  </DoodleSvg>
);

export const DoodleTea: React.FC<DoodleProps> = props => (
  <DoodleSvg viewBox="0 0 120 120" {...props}>
    <path d="M29 59 C 49 56, 81 56, 97 59 C 97 85, 85 103, 63 103 C 41 103, 29 85, 29 59 Z" fill={BEIGE} />
    <path d="M24 54 C 44 51, 76 51, 92 54 C 92 80, 80 98, 58 98 C 36 98, 24 80, 24 54 Z" {...stroke} />
    <path d="M92 62 C 104 60, 108 72, 100 80 C 96 84, 90 84, 87 82" {...stroke} />
    <path d="M12 104 C 38 110, 80 110, 106 103" {...stroke} />
    <path d="M44 44 C 38 36, 50 30, 44 20" {...thin} />
    <path d="M58 42 C 52 34, 64 28, 58 16" {...thin} />
    <path d="M72 44 C 66 36, 78 30, 72 22" {...thin} />
    <path d="M58 82 C 50 76, 50 70, 54.5 70 C 56.5 70, 58 71.5, 58 73.5 C 58 71.5, 59.5 70, 61.5 70 C 66 70, 66 76, 58 82 Z" fill={VIOLET} />
  </DoodleSvg>
);

export const DoodleFriends: React.FC<DoodleProps> = props => (
  <DoodleSvg viewBox="0 0 240 150" {...props}>
    {/* bodies: colour printed off-register */}
    <path d="M35 144 C 35 106, 45 66, 63 64 C 82 64, 92 106, 92 144 Z" fill={VIOLET} />
    <path d="M99 144 C 99 100, 109 60, 125 58 C 142 58, 152 100, 152 144 Z" fill={BEIGE} />
    <path d="M161 144 C 161 106, 169 68, 185 66 C 201 66, 211 106, 211 144 Z" fill={FERN_SOFT} />

    {/* left friend */}
    <path d="M30 140 C 30 102, 40 62, 59 60 C 78 60, 88 102, 88 140" {...stroke} />
    <path d="M42 34 C 42 22, 51 16, 60 17 C 70 18, 76 26, 75 37 C 74 48, 66 53, 58 53 C 48 53, 42 45, 42 34 Z" {...stroke} fill={CREAM} />
    <path d="M42 31 C 44 19, 60 11, 73 22 C 69 24, 64 23, 60 26 C 56 22, 50 25, 47 31 Z" fill={INK} />
    <circle cx="53" cy="36" r="1.9" fill={INK} />
    <circle cx="65" cy="36" r="1.9" fill={INK} />
    <path d="M53 44 C 56 47, 62 47, 65 43" {...thin} />
    <path d="M38 92 C 28 80, 24 68, 22 58" {...stroke} />
    <circle cx="21" cy="53" r="4.5" {...thin} fill={CREAM} />

    {/* middle friend holding the receipt */}
    <path d="M94 140 C 94 96, 104 56, 120 54 C 137 54, 147 96, 147 140" {...stroke} />
    <path d="M104 30 C 104 18, 112 11, 121 11 C 131 11, 138 19, 137 31 C 136 43, 128 49, 120 49 C 110 49, 104 41, 104 30 Z" {...stroke} fill={CREAM} />
    <path d="M103 25 C 102 13, 112 5, 122 8 C 131 5, 141 13, 138 25 C 134 19, 129 17, 123 19 C 118 15, 110 19, 103 25 Z" fill={INK} />
    <circle cx="114" cy="31" r="1.9" fill={INK} />
    <circle cx="127" cy="31" r="1.9" fill={INK} />
    <path d="M114 39 C 118 43, 124 43, 128 38" {...thin} />
    <path d="M106 92 C 108 88, 110 86, 112 85" {...thin} />
    <path d="M136 92 C 134 88, 132 86, 130 85" {...thin} />
    <path d="M110 80 L 133 80 L 133 103 L 129 107 L 125 103 L 121 107 L 117 103 L 113 107 L 110 103 Z" {...thin} fill={CREAM} />
    <path d="M115 87 L 128 87 M 115 93 L 124 93" fill="none" stroke={INK} strokeWidth="1.6" strokeLinecap="round" />

    {/* right friend with a coin */}
    <path d="M156 140 C 156 102, 164 64, 180 62 C 196 62, 206 102, 206 140" {...stroke} />
    <path d="M164 41 C 164 30, 171 23, 180 23 C 190 23, 196 31, 196 42 C 196 52, 188 58, 180 58 C 170 58, 164 51, 164 41 Z" {...stroke} fill={CREAM} />
    <path d="M163 36 C 163 24, 196 21, 197 36 Z" {...thin} fill={BLUSH} />
    <circle cx="180" cy="19" r="4.2" {...thin} fill={BLUSH} />
    <circle cx="174" cy="42" r="1.9" fill={INK} />
    <circle cx="186" cy="42" r="1.9" fill={INK} />
    <path d="M174 49 C 178 52, 183 52, 187 48" {...thin} />
    <path d="M201 92 C 211 82, 215 70, 216 60" {...stroke} />
    <circle cx="218" cy="51" r="8" {...thin} fill={BEIGE} />
    <circle cx="218" cy="51" r="3.4" fill="none" stroke={INK} strokeWidth="1.5" />

    {/* ground + sparkles */}
    <path d="M8 141 C 60 137, 120 145, 232 139" {...stroke} />
    <path d="M89 14 L 91 7 M 84 18 L 78 15 M 95 18 L 100 14" {...thin} />
    <path d="M150 8 C 151 13, 153 15, 158 16 C 153 17, 151 19, 150 24 C 149 19, 147 17, 142 16 C 147 15, 149 13, 150 8 Z" fill={VIOLET} />
  </DoodleSvg>
);
