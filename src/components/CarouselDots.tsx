import { useLayoutEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

export interface CarouselDotsProps {
  count: number;
  index: number;
  maxDots: number;
  dotColor: string;
  activeDotColor: string;
  /** Prefix for each dot's own id. */
  testID?: string;
}

const DOT = 6;
const EDGE_DOT = 4;
const ACTIVE_DOT = 18;
/** A dot and the space around it. */
const STEP = 12;
/** What the active dot takes up beyond a plain one. */
const ACTIVE_EXTRA = ACTIVE_DOT - DOT;
const DURATION = 300;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

/**
 * The dot row. A run longer than `maxDots` keeps its active dot in the middle
 * and slides the others past it, so the slide has to be seen: without it, one
 * image of the middle of the run draws exactly the same row as the next. The
 * old active dot shrinks as it moves off, and the one arriving grows into its
 * place.
 *
 * Only the dots on show, and one either side to slide in, are mounted.
 */
export const CarouselDots = ({
  count,
  index,
  maxDots,
  dotColor,
  activeDotColor,
  testID,
}: CarouselDotsProps) => {
  const visible = clamp(maxDots, 0, count);
  const progress = useRef(new Animated.Value(index)).current;
  const previous = useRef(index);

  // Before paint, so the new row never shows settled and then jumps back.
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = index;
    if (from === index) return;
    // A single step however far the jump: only the neighbours are mounted.
    progress.setValue(index - Math.sign(index - from));
    const animation = Animated.timing(progress, {
      toValue: index,
      duration: DURATION,
      easing: Easing.out(Easing.cubic),
      // Width and colour are not the native driver's to animate.
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [index, progress]);

  /** First dot on show with image `at` current: centred, pinned at the ends. */
  const startAt = (at: number) =>
    clamp(at - Math.floor(visible / 2), 0, count - visible);

  const sizeAt = (position: number, at: number) => {
    const start = startAt(at);
    const last = start + visible - 1;
    if (position < start || position > last) return 0;
    if (position === at) return ACTIVE_DOT;
    // Small where there is more beyond it.
    const isEdge =
      (position === start && start > 0) ||
      (position === last && last < count - 1);
    return isEdge ? EDGE_DOT : DOT;
  };

  const leftAt = (position: number, at: number) => {
    const slot = (position - startAt(at)) * STEP;
    const size = sizeAt(position, at);
    return (
      slot +
      (position > at ? ACTIVE_EXTRA : 0) +
      (STEP - Math.min(size, DOT)) / 2
    );
  };

  const first = Math.max(startAt(index) - 1, 0);
  const last = Math.min(startAt(index) + visible, count - 1);
  const positions =
    visible === 0
      ? []
      : Array.from({ length: last - first + 1 }, (_, i) => first + i);

  // Everything is linear between one image and the next, so the rows either
  // side of the current one are all an animation needs.
  const steps = [index - 1, index, index + 1];
  const between = (valueAt: (at: number) => number | string) =>
    progress.interpolate({
      inputRange: steps,
      // Numbers or colours, never a mix: each caller returns one kind.
      outputRange: steps.map((at) =>
        valueAt(clamp(at, 0, count - 1))
      ) as number[],
      extrapolate: 'clamp',
    });

  const rowWidth = visible === 0 ? 0 : visible * STEP + ACTIVE_EXTRA;

  return (
    <View style={[styles.row, { width: rowWidth }]}>
      {positions.map((position) => {
        const height = between((at) => Math.min(sizeAt(position, at), DOT));
        return (
          <Animated.View
            key={position}
            testID={testID ? `${testID}-${position}` : undefined}
            style={[
              styles.dot,
              {
                left: between((at) => leftAt(position, at)),
                top: between(
                  (at) => (DOT - Math.min(sizeAt(position, at), DOT)) / 2
                ),
                width: between((at) => sizeAt(position, at)),
                height,
                backgroundColor: between((at) =>
                  position === at ? activeDotColor : dotColor
                ),
              },
            ]}
          />
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  row: { height: DOT },
  dot: { position: 'absolute', borderRadius: DOT / 2 },
});
