/** 8-point spacing scale (with the 4/12/20 half-steps the brief allows). */
export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
  x3: 40,
  x4: 48,
  x5: 64,
} as const;

export const layout = {
  screenX: space.xl,
  section: space.xxl,
  touch: 44,
  headerHeight: 56,
  iconButton: 44,
  buttonHeight: 54,
  buttonHeightSm: 44,
  chipHeightSm: 36,
  rowMinHeight: 56,
  avatar: 44,
  avatarLg: 56,
  /** Square brand art on Wallet ready: fits a 360-wide phone with the card and both actions above the fold. */
  heroArt: 200,
  /** Profile identity mark (avatar or wallet art). */
  profileMark: 88,
  /** Launch-screen mark: matches Android's native splash (96dp image, mark ≈ 63% of it), so the hand-off doesn't jump. */
  splashMark: 60,
  tabBarHeight: 64,
  navPillWidth: 76,
  hairline: 1,
  maxContentWidth: 480,
} as const;
