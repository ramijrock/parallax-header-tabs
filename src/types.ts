import type { ReactElement, ReactNode, ComponentType, Ref } from 'react';
import type {
  Animated,
  NativeScrollEvent,
  NativeSyntheticEvent,
  StyleProp,
  ViewStyle,
} from 'react-native';

/** A tab in the sticky bar. `key` identifies it — never the array index. */
export interface TabItem {
  key: string;
  title: string;
  /** Rendered left of the title. Any node, so the package needs no icon library. */
  icon?: ReactNode;
  /** Used instead of `icon` while the tab is active. Falls back to `icon`. */
  activeIcon?: ReactNode;
  /** Free-form payload handed back to your callbacks untouched. */
  data?: unknown;
}

/** Handed to `TabBarOptions.renderTab`. */
export interface RenderTabArgs {
  tab: TabItem;
  index: number;
  isActive: boolean;
}

/**
 * How a tab bar looks. The press, the measuring, the centring and the
 * accessibility state stay the package's own whatever is drawn here.
 *
 * Keep the object stable — a module constant or a `useMemo` — since the strip
 * is memoised and a fresh one redraws every tab.
 */
export interface TabBarOptions {
  /** Draws a tab's content in place of the icon and label. */
  renderTab?: (args: RenderTabArgs) => ReactNode;
  /** The pressable around each tab. Overrides the default padding. */
  tabStyle?: StyleProp<ViewStyle>;
  /**
   * The bar itself: an inset, rounded corners, a shadow. Its `top`, height
   * and transform belong to the layout and cannot be set from here.
   */
  barStyle?: StyleProp<ViewStyle>;
  /** The row the tabs scroll in. `flexGrow: 1` lets them share a wide screen. */
  contentStyle?: StyleProp<ViewStyle>;
  /** The sliding underline. @default true */
  showIndicator?: boolean;
}

/** Every string in the overflow sheet, for translating it. */
export interface TabSheetLabels {
  title: string;
  /** Read out for the close button, which is drawn as a cross. */
  close: string;
  /** The button that starts editing, and the title while it lasts. */
  editOrder: string;
  editHint: string;
  save: string;
  cancel: string;
  /** Read out for a row's grip. */
  reorderTab: (title: string) => string;
  gripHint: string;
  /** What a screen reader offers in place of a drag. */
  moveUp: string;
  moveDown: string;
}

export interface OverflowSheetOptions {
  /** A title and a close button above the list. @default false */
  showHeader?: boolean;
  /**
   * Put reordering behind an "Edit order" button and publish it on Save only;
   * closing the sheet any other way drops the new order. Brings the header
   * with it. Needs `onTabsReorder`, and is ignored with `renderTabList`.
   * @default false
   */
  confirmReorder?: boolean;
  labels?: Partial<TabSheetLabels>;
  /** The sheet's buttons. Falls back to the theme's `activeText`. */
  accentColor?: string;
  /** Text on a filled button. Falls back to the theme's `overlay`. */
  onAccentColor?: string;
}

export interface ParallaxHeaderTheme {
  /** Page background behind the scrolling body. */
  background: string;
  /** Tab bar and sub tab bar background. */
  surface: string;
  /** Inactive tab label. */
  text: string;
  /** Active tab label. */
  activeText: string;
  /** Underline that slides to the active tab. */
  indicator: string;
  /** Hairline under the bars. */
  border: string;
  /** Collapsed banner label. */
  bannerText: string;
  /** Collapsed banner fill, used when no `BannerBackground` is supplied. */
  bannerBackground: string;
  /** Overflow sheet fill. */
  overlay: string;
}

/** Props for a caller-supplied background behind the collapsed banner. */
export interface BannerBackgroundProps {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

/**
 * Everything the body's scroller needs, ready to spread onto one of your own.
 *
 * The props are the very ones the built-in `ScrollView` is given, so a
 * `FlatList` wearing them scrolls, refreshes, pages and collapses the header
 * exactly as the built-in body does.
 */
export interface ParallaxScrollProps {
  /**
   * Deliberately loose: the same object is spread onto a `ScrollView`, a
   * `FlatList` or a `SectionList`, and a ref typed to any one of them is not
   * assignable to the others.
   */
  ref: Ref<any>;
  /** The native-driven `Animated.event`. Needs an `Animated.*` component. */
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  scrollEventThrottle: number;
  /** Carries the space the hero and the bars reserve. Do not drop it. */
  contentContainerStyle: { paddingTop: number };
  /** Present only when `onRefresh` was given. */
  refreshControl?: ReactElement;
  keyboardShouldPersistTaps: 'handled';
  showsVerticalScrollIndicator: boolean;
  testID?: string;
}

/** Handed to `renderScrollComponent`. */
export interface ParallaxScrollRenderArgs {
  scrollProps: ParallaxScrollProps;
  /**
   * The built-in empty state, already sized to the space below the bars.
   * Hand it to `ListEmptyComponent` to keep the empty screen you had.
   */
  emptyComponent: ReactElement;
  /**
   * The shared offset every part of the header reads. A second scroller —
   * one page of a pager — can be brought into step by reading it.
   */
  scrollY: Animated.Value;
  /** How far the body scrolls before the tab bar pins. */
  collapseDistance: number;
  /** The space the hero and the bars reserve — `contentContainerStyle`'s. */
  contentPaddingTop: number;
}

export interface ParallaxHeaderHandle {
  /** Select a tab by key. No-op for an unknown key. */
  setTab: (key: string) => void;
  /** Select a sub tab by key. No-op for an unknown key. */
  setSubTab: (key: string) => void;
  /** Bring a tab into view without changing the selection. */
  scrollToTab: (key: string) => void;
  scrollTo: (y: number, animated?: boolean) => void;
  scrollToTop: (animated?: boolean) => void;
}

export interface ParallaxHeaderProps {
  // ── Header ──────────────────────────────────────────────────────────────
  /**
   * The expanded hero content. Give its root `flexGrow: 1` if you set a
   * `headerHeight` taller than the content itself — flexbox stretches a child
   * across, never down, so a natural-height root leaves the rest of the hero
   * bare and a child under `absoluteFill` (a `HeaderCarousel`) stops at the
   * content's height rather than the hero's.
   *
   * `flexGrow: 1`, not `flex: 1`: the shorthand also sets `flexBasis: 0`, and
   * with no `headerHeight` there is no free space to grow back into, so the
   * hero collapses to its padding instead of measuring its content.
   */
  header?: ReactNode;
  /**
   * Expanded hero height. With `autoHeight` this is a floor, not a fixed size
   * — and omitting it there means no floor at all: the hero is exactly what
   * its content measures, so a hero-filling child (a `HeaderCarousel` under
   * `absoluteFill`) is sized by the content too.
   * @default 300, and no floor with `autoHeight`
   */
  headerHeight?: number;
  /**
   * Measure the hero and grow past `headerHeight` when its content is taller
   * (an extra row of tags, a long title, a wide tablet). Every offset derives
   * from the resulting height, so nothing needs compensating by hand.
   * @default false
   */
  autoHeight?: boolean;
  /**
   * Pinned to the left of the top strip — a back button belongs here. Drawn
   * above the hero and above the collapsed banner and never moves, so it
   * stays hit-testable and legible in both states. The banner's title is
   * centred and untouched by it.
   */
  headerLeft?: ReactNode;
  /** The same strip, right-hand side — an overflow or "more" control. */
  headerRight?: ReactNode;
  /**
   * How much slower than the scroll the hero moves. 0 pins it, 1 scrolls it
   * away at full speed.
   * @default 0.5
   */
  parallaxFactor?: number;
  /**
   * Draw the hero above the body instead of behind it, so buttons inside it
   * can be pressed. By default the body's scroller covers the hero and takes
   * every touch. The hero then travels with the content at full speed —
   * `parallaxFactor` is ignored, as a slower hero would cover the rows — and is
   * clipped to its own height. A drag that starts on hero content that takes
   * touches does not scroll the body.
   * @default false
   */
  headerOnTop?: boolean;
  /**
   * Where the tab bar comes to rest once collapsed — set this to your safe
   * area top plus any fixed nav bar.
   * @default 0
   */
  stickyTopInset?: number;
  /** @default 48 */
  tabBarHeight?: number;

  // ── Tabs ────────────────────────────────────────────────────────────────
  tabs?: TabItem[];
  /** Controlled selection. Omit to let the component own it. */
  activeTabKey?: string;
  /** Initial selection when uncontrolled. Defaults to the first tab. */
  defaultTabKey?: string;
  onTabChange?: (tab: TabItem, index: number) => void;

  subTabs?: TabItem[];
  activeSubTabKey?: string;
  defaultSubTabKey?: string;
  onSubTabChange?: (tab: TabItem, index: number) => void;

  /** Look of the tab bar — pills, icons, an inset card. Keep it stable. */
  tabBarOptions?: TabBarOptions;
  /** The same for the sub tab bar. */
  subTabBarOptions?: TabBarOptions;

  // ── Body ────────────────────────────────────────────────────────────────
  children?: ReactNode;
  /** Pinned to the bottom of the screen, above the scroll view. */
  footer?: ReactNode;
  /**
   * Draw the empty state instead of the body. Say it outright whenever the
   * body renders its own nothing — a screen component that returns `null` for
   * a tab with no rows still arrives here as one child, and no amount of
   * looking at `children` can see inside it. Left unset, a body with no
   * children at all is taken at its word and counts as empty.
   */
  empty?: boolean;
  /**
   * Message for the built-in empty state.
   * @default 'No data found'
   */
  emptyText?: string;
  /** Replaces the built-in empty state entirely. */
  renderEmpty?: () => ReactNode;
  /**
   * Render the body's scroller yourself, so a `FlatList` can *be* the scroll
   * view instead of living inside one. Spread the `scrollProps` you are given
   * onto an `Animated.FlatList` (or `Animated.SectionList`) and the list
   * virtualises properly while the header behaves exactly as before — the
   * hero and the bars are siblings of the scroller, never inside it, so
   * nothing about the layout changes.
   *
   * `children` is ignored while this is set: the list owns the body.
   */
  renderScrollComponent?: (args: ParallaxScrollRenderArgs) => ReactNode;

  // ── Collapsed banner ────────────────────────────────────────────────────
  /** Shown in the banner once the header has collapsed. */
  title?: string;
  /**
   * Height of the collapsed banner. The tab bar pins directly beneath it, so
   * raising this pushes the pinned tabs down rather than letting the banner
   * cover them. Ignored when there is no `title` and no `renderBanner`.
   * @default 48
   */
  bannerHeight?: number;
  /** Replaces the default banner body entirely. */
  renderBanner?: () => ReactNode;
  /**
   * Drawn behind the banner. Pass Expo's `BlurView` for frosted glass, or
   * leave unset for a solid fill — that keeps the package free of any Expo
   * dependency.
   */
  BannerBackground?: ComponentType<BannerBackgroundProps>;
  /**
   * Let the banner take touches while it is showing, for a `renderBanner` with
   * a button in it. Off, touches pass straight through it.
   * @default false
   */
  bannerInteractive?: boolean;
  onBannerVisibilityChange?: (visible: boolean) => void;

  // ── Scrolling ───────────────────────────────────────────────────────────
  /** Fires once per approach to the bottom, on drag end as well as momentum. */
  onEndReached?: () => void;
  /** Distance from the bottom that counts as reaching it, in px. @default 120 */
  onEndReachedThreshold?: number;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Raw scroll offset, every frame. */
  onScroll?: (y: number) => void;

  // ── Overflow sheet ──────────────────────────────────────────────────────
  /** Show the overflow button once there are more tabs than this. @default 4 */
  overflowThreshold?: number;
  /**
   * Enables reordering in the overflow sheet and receives the new order.
   * Omit to make the sheet selection-only.
   */
  onTabsReorder?: (tabs: TabItem[]) => void;
  /**
   * Replaces the sheet's list, drag grips included. Supply this to plug in a
   * list of your own (react-native-draggable-flatlist, say) without the
   * package depending on one. Call `select` to pick a tab and `commit` to publish a new order.
   */
  renderTabList?: (args: {
    tabs: TabItem[];
    activeKey?: string;
    select: (tab: TabItem) => void;
    commit: (tabs: TabItem[]) => void;
    close: () => void;
  }) => ReactNode;

  /** The sheet's header, its Edit order / Save flow, and its strings. */
  overflowSheetOptions?: OverflowSheetOptions;

  // ── Misc ────────────────────────────────────────────────────────────────
  theme?: Partial<ParallaxHeaderTheme>;
  style?: StyleProp<ViewStyle>;
  /** Called before a haptic-worthy interaction. Wire to expo-haptics if wanted. */
  onFeedback?: () => void;
  testID?: string;
}
