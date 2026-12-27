import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
} from 'react';
import {
  Dimensions,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ImageProps,
  type ImageSourcePropType,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

/** A remote URL is accepted directly, so the common case needs no wrapper. */
export type CarouselImage = ImageSourcePropType | string;

export interface HeaderCarouselHandle {
  /** Slide to an image by position. Clamped to the ends. */
  scrollToIndex: (index: number, animated?: boolean) => void;
}

export interface HeaderCarouselProps {
  images: CarouselImage[];
  /** Fixed height. Omit to size from `style` — `StyleSheet.absoluteFill`, say. */
  height?: number;
  /**
   * Width-to-height ratio to size itself by, `16 / 9` and the like. This is
   * the one that lets the images decide the header's height: in flow with an
   * `aspectRatio`, the strip reports a real height, so `autoHeight` measures
   * the picture rather than the copy laid over it and nothing is cropped.
   * Ignored when `height` is given.
   */
  aspectRatio?: number;
  /** @default false */
  autoPlay?: boolean;
  /** Time each image is held, in ms. @default 4000 */
  interval?: number;
  /**
   * Wrap from the last image back to the first while auto-playing. The wrap
   * slides back through the run rather than jumping, so the list stays free of
   * cloned slides.
   * @default true
   */
  loop?: boolean;
  /** @default 0 */
  initialIndex?: number;
  onIndexChange?: (index: number) => void;
  /** Dots, shown only when there is more than one image. @default true */
  showPagination?: boolean;
  /**
   * Most dots to draw at once. A longer run is shown this many at a time: the
   * active dot walks across them, then the next set takes over. The dots at
   * either end are shrunk to show there is more that way.
   * @default 5
   */
  maxDots?: number;
  /**
   * The `3 / 12` pill beside the dots.
   * @default true once the images outnumber `maxDots`
   */
  showCounter?: boolean;
  /** @default 'rgba(255,255,255,0.45)' */
  dotColor?: string;
  /** @default '#ffffff' */
  activeDotColor?: string;
  /** Moves the dot row — default is bottom centre. */
  paginationStyle?: StyleProp<ViewStyle>;
  /** The counter pill. Its text takes `activeDotColor` unless overridden. */
  counterStyle?: StyleProp<ViewStyle>;
  counterTextStyle?: StyleProp<TextStyle>;
  /** @default 'cover' */
  resizeMode?: ImageProps['resizeMode'];
  /** Drawn above the images. Pass a scrim, a title, anything. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

const AUTOPLAY_INTERVAL = 4000;
const MAX_DOTS = 5;
/**
 * Slides mounted either side of the current one. Enough for a swipe to land
 * on a picture that is already drawn; everything further off is a blank of
 * the same width until the reader gets near it.
 */
const SLIDE_BUFFER = 1;

const toSource = (image: CarouselImage): ImageSourcePropType =>
  typeof image === 'string' ? { uri: image } : image;

/**
 * The dots a long run actually draws: one of a few fixed windows of `maxDots`,
 * spread evenly from the first image to the last. The window holds still while
 * the active dot walks across it, and only turns to the next once the active
 * dot has passed its end. Centring it on the current image instead would leave
 * the active dot parked in the middle for most of the run.
 */
const dotWindowFor = (index: number, count: number, maxDots: number) => {
  if (count <= maxDots) return { start: 0, end: count };
  if (maxDots < 1) return { start: 0, end: 0 };
  const furthest = count - maxDots;
  const turns = Math.ceil(count / maxDots) - 1;
  let start = 0;
  for (let turn = 1; index >= start + maxDots && turn <= turns; turn++) {
    start = Math.round((turn * furthest) / turns);
  }
  return { start, end: start + maxDots };
};

/**
 * A paging strip of images for the hero. It lives outside the vertical scroll
 * view — the hero always does — so its horizontal gestures never compete with
 * the body's vertical ones.
 *
 * Slide width comes from a measurement rather than `Dimensions`, so the paging
 * stays true inside a padded hero, on a split screen and after a rotation. The
 * window width is only the first guess, used until that measurement lands.
 *
 * A single image is drawn as a plain picture: no scroll container, no dots, no
 * counter and no autoplay, so nothing about it invites a swipe that would do
 * nothing.
 */
export const HeaderCarousel = forwardRef<
  HeaderCarouselHandle,
  HeaderCarouselProps
>(
  (
    {
      images,
      height,
      aspectRatio,
      autoPlay = false,
      interval = AUTOPLAY_INTERVAL,
      loop = true,
      initialIndex = 0,
      onIndexChange,
      showPagination = true,
      maxDots = MAX_DOTS,
      showCounter,
      dotColor = 'rgba(255,255,255,0.45)',
      activeDotColor = '#ffffff',
      paginationStyle,
      counterStyle,
      counterTextStyle,
      resizeMode = 'cover',
      children,
      style,
      testID,
    },
    ref
  ) => {
    const count = images.length;
    const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
    const [width, setWidth] = useState(() => Dimensions.get('window').width);
    const [index, setIndex] = useState(() =>
      Math.min(Math.max(initialIndex, 0), Math.max(count - 1, 0))
    );
    // Read by the autoplay timer, which must not be torn down and rebuilt on
    // every slide — that would restart the countdown mid-flight.
    const indexRef = useRef(index);
    // A drag suspends autoplay, so the timer never yanks an image out from
    // under a finger.
    const interacting = useRef(false);

    // The slides actually drawn as images. Only ever widened, and always one
    // unbroken run, so a slide that has been seen stays decoded and any slide
    // an animated jump or the loop's wrap passes over is already there.
    const [drawn, setDrawn] = useState(() => ({
      start: index - SLIDE_BUFFER,
      end: index + SLIDE_BUFFER,
    }));
    const reveal = useCallback((target: number) => {
      setDrawn((prev) => {
        const start = Math.min(prev.start, target - SLIDE_BUFFER);
        const end = Math.max(prev.end, target + SLIDE_BUFFER);
        return start === prev.start && end === prev.end ? prev : { start, end };
      });
    }, []);

    const goTo = useCallback(
      (next: number, animated = true) => {
        if (count === 0) return;
        const target = Math.min(Math.max(next, 0), count - 1);
        indexRef.current = target;
        setIndex(target);
        reveal(target);
        scrollRef.current?.scrollTo({ x: target * width, y: 0, animated });
      },
      [count, reveal, width]
    );

    useImperativeHandle(ref, () => ({ scrollToIndex: goTo }), [goTo]);

    // Reported on a settled slide only, so a caller is not woken for every
    // frame of a drag.
    const notify = useRef(onIndexChange);
    notify.current = onIndexChange;
    const mounted = useRef(false);
    useEffect(() => {
      if (!mounted.current) {
        mounted.current = true;
        return;
      }
      notify.current?.(index);
    }, [index]);

    const onMomentumScrollEnd = useCallback(
      (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        if (width <= 0) return;
        const next = Math.round(event.nativeEvent.contentOffset.x / width);
        if (next === indexRef.current) return;
        indexRef.current = next;
        setIndex(next);
        reveal(next);
      },
      [reveal, width]
    );

    const onLayout = useCallback((event: LayoutChangeEvent) => {
      const measured = event.nativeEvent.layout.width;
      if (measured > 0) setWidth(measured);
    }, []);

    // A width change moves every slide, so the current one is re-pinned rather
    // than left half off screen.
    useEffect(() => {
      scrollRef.current?.scrollTo({
        x: indexRef.current * width,
        y: 0,
        animated: false,
      });
    }, [width]);

    // A shorter list can strand the offset past the end.
    useEffect(() => {
      if (indexRef.current < count) return;
      goTo(count - 1, false);
    }, [count, goTo]);

    useEffect(() => {
      if (!autoPlay || count < 2 || width <= 0) return;
      const id = setInterval(() => {
        if (interacting.current) return;
        const next = indexRef.current + 1;
        if (next < count) goTo(next);
        else if (loop) goTo(0);
      }, interval);
      return () => clearInterval(id);
    }, [autoPlay, count, goTo, interval, loop, width]);

    const dotWindow = useMemo(
      () => dotWindowFor(index, count, maxDots),
      [count, index, maxDots]
    );

    const counting = showCounter ?? count > maxDots;
    // The lone image, or nothing when there are several — and `undefined` for
    // an empty list, which draws no picture at all.
    const single = count === 1 ? images[0] : undefined;

    // Sizing, in the order the props promise: a given height, else one derived
    // from the ratio and the measured width, else whatever `style` dictates.
    const resolvedHeight =
      height ?? (aspectRatio ? width / aspectRatio : undefined);

    const slideStyle = [
      styles.image,
      { width },
      // A real height once one is known: the `100%` fallback has nothing to
      // resolve against inside a horizontal scroll view that is itself sized
      // by its content.
      resolvedHeight === undefined ? null : { height: resolvedHeight },
    ];

    return (
      <View
        style={[
          styles.root,
          height === undefined ? null : { height },
          height === undefined && aspectRatio ? { aspectRatio } : null,
          style,
        ]}
        onLayout={onLayout}
        testID={testID}
      >
        {single ? (
          // One image is not a carousel, so it is not built as one: no paging
          // container, no momentum handlers, nothing to swipe or bounce.
          <Image
            source={toSource(single)}
            resizeMode={resizeMode}
            style={slideStyle}
            testID={testID ? `${testID}-image` : undefined}
          />
        ) : (
          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={onMomentumScrollEnd}
            onScrollBeginDrag={() => {
              interacting.current = true;
            }}
            onScrollEndDrag={() => {
              interacting.current = false;
            }}
            testID={testID ? `${testID}-strip` : undefined}
          >
            {images.map((image, position) =>
              // Keyed by position on purpose: the slides are positional, so a
              // changed list should swap sources in place rather than remount.
              position >= drawn.start && position <= drawn.end ? (
                <Image
                  key={position}
                  source={toSource(image)}
                  resizeMode={resizeMode}
                  style={slideStyle}
                />
              ) : (
                // Holds the slide's place, so every offset stays where paging
                // expects it, without decoding a picture nobody is near.
                <View key={position} style={slideStyle} />
              )
            )}
          </ScrollView>
        )}

        {children ? (
          // Lets a scrim or a title sit over the images without swallowing the
          // swipe that reaches the uncovered part of the slide.
          <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
            {children}
          </View>
        ) : null}

        {showPagination && count > 1 ? (
          <View
            pointerEvents="none"
            style={[styles.pagination, paginationStyle]}
            testID={testID ? `${testID}-pagination` : undefined}
          >
            {images.slice(dotWindow.start, dotWindow.end).map((_, offset) => {
              const position = dotWindow.start + offset;
              const isActive = position === index;
              // The end dots of a window with more beyond it are drawn small,
              // which is the only cue left once the count is capped.
              const isEdge =
                (position === dotWindow.start && dotWindow.start > 0) ||
                (position === dotWindow.end - 1 && dotWindow.end < count);
              return (
                <View
                  key={position}
                  testID={testID ? `${testID}-dot-${position}` : undefined}
                  style={[
                    styles.dot,
                    isEdge ? styles.dotEdge : null,
                    isActive ? styles.dotActive : null,
                    { backgroundColor: isActive ? activeDotColor : dotColor },
                  ]}
                />
              );
            })}
            {counting ? (
              <View
                style={[styles.counter, counterStyle]}
                testID={testID ? `${testID}-counter` : undefined}
              >
                <Text
                  style={[
                    styles.counterText,
                    { color: activeDotColor },
                    counterTextStyle,
                  ]}
                >
                  {index + 1} / {count}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  }
);

HeaderCarousel.displayName = 'HeaderCarousel';

const styles = StyleSheet.create({
  root: { overflow: 'hidden' },
  image: { height: '100%' },
  pagination: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 6, height: 6, borderRadius: 3, marginHorizontal: 3 },
  dotEdge: { width: 4, height: 4, borderRadius: 2 },
  dotActive: { width: 18, height: 6, borderRadius: 3 },
  counter: {
    marginLeft: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  counterText: { fontSize: 11, fontWeight: '600' },
});
