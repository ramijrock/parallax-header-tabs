import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentRef,
} from 'react';
import {
  Animated,
  ScrollView,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import type { TabItem } from './types';

/** Space under every row. Part of one step of a drag. */
export const ROW_GAP = 8;
const SHIFT_DURATION = 150;
/** A drag this short is a lift, not yet a direction to scroll in. */
const SCROLL_SLOP = 8;
/** Fastest the list scrolls under a held row, in px per frame. */
const MAX_SCROLL_STEP = 12;

const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), max);

interface Drag {
  from: number;
  hover: number;
  /** How far the finger has moved. */
  dy: number;
  /** Where the list was scrolled to when the row was lifted. */
  startOffset: number;
}

/**
 * Drag and drop for a column of equally tall rows.
 *
 * The lifted row follows the finger; the rows it passes step aside by one row.
 * Nothing is reordered until the drop, so a drag is one state change rather
 * than one per row crossed. Held past either edge, the list scrolls under the
 * row, so it can reach a place that was out of view.
 */
export const useRowDrag = (
  rows: TabItem[],
  onDrop: (from: number, to: number) => void,
  onFeedback?: () => void
) => {
  const latest = useRef({ rows, onDrop, onFeedback });
  latest.current = { rows, onDrop, onFeedback };

  const drag = useRef<Drag | null>(null);
  const dragY = useRef(new Animated.Value(0)).current;
  const shifts = useRef(new Map<string, Animated.Value>()).current;
  const [draggingKey, setDraggingKey] = useState<string | null>(null);

  // Every row is one line tall, so one measurement spaces them all.
  const rowHeight = useRef(0);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollOffset = useRef(0);
  const viewport = useRef(0);
  const frame = useRef<number | null>(null);

  const shiftFor = useCallback(
    (key: string) => {
      let value = shifts.get(key);
      if (!value) {
        value = new Animated.Value(0);
        shifts.set(key, value);
      }
      return value;
    },
    [shifts]
  );

  const stopScrolling = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  }, []);

  /** Puts the lifted row under the finger, and the others out of its way. */
  const place = useCallback(() => {
    const current = drag.current;
    if (!current) return;
    const height = rowHeight.current;
    const list = latest.current.rows;
    // Held inside the list, so a row cannot be dragged off either end.
    const y = clamp(
      current.dy + scrollOffset.current - current.startOffset,
      -current.from * height,
      (list.length - 1 - current.from) * height
    );
    dragY.setValue(y);

    const hover = clamp(
      current.from + Math.round(y / height),
      0,
      list.length - 1
    );
    if (hover === current.hover) return;
    current.hover = hover;
    latest.current.onFeedback?.();
    list.forEach((tab, index) => {
      if (index === current.from) return;
      const toValue =
        index > current.from && index <= hover
          ? -height
          : index < current.from && index >= hover
            ? height
            : 0;
      Animated.timing(shiftFor(tab.key), {
        toValue,
        duration: SHIFT_DURATION,
        useNativeDriver: false,
      }).start();
    });
  }, [dragY, shiftFor]);

  /** Scrolls while the lifted row is held past an edge, a step per frame. */
  const scrollStep = useCallback(() => {
    frame.current = null;
    const current = drag.current;
    if (!current || viewport.current <= 0) return;
    const height = rowHeight.current;
    // Where the finger holds the row, measured from the top of the viewport.
    const top = current.from * height + current.dy - current.startOffset;
    const below = top + height - ROW_GAP - viewport.current;

    let step = 0;
    if (current.dy < -SCROLL_SLOP && top < 0) {
      step = -Math.min(MAX_SCROLL_STEP, 2 - top / 4);
    } else if (current.dy > SCROLL_SLOP && below > 0) {
      step = Math.min(MAX_SCROLL_STEP, 2 + below / 4);
    }
    const furthest = Math.max(
      0,
      latest.current.rows.length * height - viewport.current
    );
    const next = clamp(scrollOffset.current + step, 0, furthest);
    if (step === 0 || next === scrollOffset.current) return;

    scrollOffset.current = next;
    scrollRef.current?.scrollTo({ y: next, animated: false });
    place();
    frame.current = requestAnimationFrame(scrollStep);
  }, [place]);

  const start = useCallback(
    (index: number) => {
      const tab = latest.current.rows[index];
      if (!tab || rowHeight.current <= 0) return;
      drag.current = {
        from: index,
        hover: index,
        dy: 0,
        startOffset: scrollOffset.current,
      };
      dragY.setValue(0);
      setDraggingKey(tab.key);
      latest.current.onFeedback?.();
    },
    [dragY]
  );

  const move = useCallback(
    (dy: number) => {
      if (!drag.current) return;
      drag.current.dy = dy;
      place();
      if (frame.current === null) {
        frame.current = requestAnimationFrame(scrollStep);
      }
    },
    [place, scrollStep]
  );

  /** Lets go of the row without moving it. */
  const cancel = useCallback(() => {
    stopScrolling();
    drag.current = null;
    setDraggingKey(null);
  }, [stopScrolling]);

  const end = useCallback(() => {
    const current = drag.current;
    if (current && current.hover !== current.from) {
      latest.current.onDrop(current.from, current.hover);
    }
    cancel();
  }, [cancel]);

  useEffect(() => stopScrolling, [stopScrolling]);

  // Zeroed only once the drop has rendered. By then no row is bound to these
  // values any more, so the reset cannot pull a row back to its old place for
  // a frame before the new order lands.
  useLayoutEffect(() => {
    if (draggingKey !== null) return;
    dragY.setValue(0);
    shifts.forEach((value) => {
      value.stopAnimation();
      value.setValue(0);
    });
  }, [draggingKey, dragY, shifts]);

  const onRowLayout = useCallback((event: LayoutChangeEvent) => {
    rowHeight.current = event.nativeEvent.layout.height + ROW_GAP;
  }, []);

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    viewport.current = event.nativeEvent.layout.height;
  }, []);

  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      // During a drag the offset is set above; these events only trail it.
      if (drag.current) return;
      scrollOffset.current = event.nativeEvent.contentOffset.y;
    },
    []
  );

  /**
   * A row's transform, only while a drag is live: at rest a row has none at
   * all, so a drop cannot leave one behind.
   */
  const rowTransform = (key: string) =>
    draggingKey === null
      ? null
      : {
          transform: [
            { translateY: key === draggingKey ? dragY : shiftFor(key) },
          ],
        };

  return {
    draggingKey,
    start,
    move,
    end,
    cancel,
    onRowLayout,
    rowTransform,
    /** Spread onto the `ScrollView` the rows are in. */
    scrollProps: {
      ref: scrollRef,
      onLayout,
      onScroll,
      scrollEventThrottle: 16,
      scrollEnabled: draggingKey === null,
    },
  };
};
