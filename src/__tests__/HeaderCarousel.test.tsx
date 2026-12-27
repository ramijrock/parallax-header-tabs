import { createRef } from 'react';
import {
  Image,
  ScrollView,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { render, screen, fireEvent, act } from '@testing-library/react-native';
import {
  HeaderCarousel,
  type HeaderCarouselHandle,
} from '../components/HeaderCarousel';

const images = ['a.jpg', 'b.jpg', 'c.jpg'];

/** The width the hero reports on a device. */
const WIDTH = 390;

function layOut() {
  fireEvent(screen.getByTestId('carousel'), 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: WIDTH, height: 240 } },
  });
}

function settleAt(offset: number) {
  fireEvent(screen.getByTestId('carousel-strip'), 'momentumScrollEnd', {
    nativeEvent: { contentOffset: { x: offset, y: 0 } },
  });
}

/** The image each drawn dot stands for, in order. */
function dots() {
  return screen.queryAllByTestId(/^carousel-dot-\d+$/).map((dot) => ({
    index: Number(dot.props.testID.split('-').pop()),
    width: StyleSheet.flatten(dot.props.style).width as number,
  }));
}

/** The active dot is the wide one; an edge dot with more beyond it is small. */
function activeDot() {
  return dots().find((dot) => dot.width === 18)?.index ?? -1;
}

describe('HeaderCarousel', () => {
  it('renders one slide per image, sized to the measured width', () => {
    render(<HeaderCarousel images={images} testID="carousel" />);
    layOut();
    // Pictures and place-holders alike: every slot the paging counts on.
    const slides = screen.UNSAFE_getByType(ScrollView).props.children as {
      props: { style: StyleProp<ViewStyle> };
    }[];
    expect(slides).toHaveLength(3);
    expect(
      slides.map((slide) => StyleSheet.flatten(slide.props.style)?.width)
    ).toEqual([WIDTH, WIDTH, WIDTH]);
  });

  it('draws only the images near the current one', () => {
    const many = Array.from({ length: 12 }, (_, i) => `${i}.jpg`);
    render(<HeaderCarousel images={many} testID="carousel" />);
    layOut();
    const sources = () =>
      screen
        .UNSAFE_getAllByType(Image)
        .map((slide) => (slide.props.source as { uri: string }).uri);
    expect(sources()).toEqual(['0.jpg', '1.jpg']);

    settleAt(WIDTH);
    expect(sources()).toEqual(['0.jpg', '1.jpg', '2.jpg']);
  });

  it('draws every slide a jump passes over, and keeps them', () => {
    const many = Array.from({ length: 12 }, (_, i) => `${i}.jpg`);
    const ref = createRef<HeaderCarouselHandle>();
    render(<HeaderCarousel ref={ref} images={many} testID="carousel" />);
    layOut();

    act(() => ref.current?.scrollToIndex(5));
    expect(screen.UNSAFE_getAllByType(Image)).toHaveLength(7);

    // Back to the start: nothing seen is dropped again.
    act(() => ref.current?.scrollToIndex(0));
    expect(screen.UNSAFE_getAllByType(Image)).toHaveLength(7);
  });

  it('sizes itself from a ratio, so the images can drive the header height', () => {
    render(
      <HeaderCarousel images={images} aspectRatio={3 / 2} testID="carousel" />
    );
    layOut();
    // In flow rather than absolutely filled, so the strip reports a height and
    // `autoHeight` measures the picture instead of the copy over it.
    expect(
      StyleSheet.flatten(screen.getByTestId('carousel').props.style)
    ).toMatchObject({ aspectRatio: 1.5 });
    // A real height on every slide: the `100%` fallback has nothing to resolve
    // against inside a horizontal scroll view sized by its own content.
    const heights = screen
      .UNSAFE_getAllByType(Image)
      .map((slide) => StyleSheet.flatten(slide.props.style).height);
    expect(heights).toEqual([WIDTH / 1.5, WIDTH / 1.5]);
  });

  it('lets an explicit height win over the ratio', () => {
    render(
      <HeaderCarousel
        images={images}
        height={200}
        aspectRatio={3 / 2}
        testID="carousel"
      />
    );
    layOut();
    const style = StyleSheet.flatten(
      screen.getByTestId('carousel').props.style
    );
    expect(style.height).toBe(200);
    expect(style.aspectRatio).toBeUndefined();
  });

  it('follows a swipe with the dots and reports the new index', () => {
    const onIndexChange = jest.fn();
    render(
      <HeaderCarousel
        images={images}
        onIndexChange={onIndexChange}
        testID="carousel"
      />
    );
    layOut();
    expect(activeDot()).toBe(0);

    settleAt(WIDTH * 2);

    expect(activeDot()).toBe(2);
    expect(onIndexChange).toHaveBeenCalledWith(2);
    // Mounting is not a change.
    expect(onIndexChange).toHaveBeenCalledTimes(1);
  });

  it('caps the dots and turns to the next set along a long run', () => {
    const many = Array.from({ length: 12 }, (_, i) => `${i}.jpg`);
    render(<HeaderCarousel images={many} testID="carousel" />);
    layOut();

    // Pinned at the start: five dots, only the far one shrunk.
    expect(dots().map((dot) => dot.index)).toEqual([0, 1, 2, 3, 4]);
    expect(dots().map((dot) => dot.width)).toEqual([18, 6, 6, 6, 4]);

    settleAt(WIDTH * 6);

    // The middle set, shrunk at both ends.
    expect(dots().map((dot) => dot.index)).toEqual([4, 5, 6, 7, 8]);
    expect(activeDot()).toBe(6);
    expect(dots().map((dot) => dot.width)).toEqual([4, 6, 18, 6, 4]);

    settleAt(WIDTH * 11);

    // Pinned at the end rather than running past it.
    expect(dots().map((dot) => dot.index)).toEqual([7, 8, 9, 10, 11]);
    expect(activeDot()).toBe(11);
  });

  it.each([7, 8, 9, 10, 11, 12, 16, 23, 40])(
    'moves the active dot on every swipe through %i images',
    (count) => {
      const many = Array.from({ length: count }, (_, i) => `${i}.jpg`);
      render(<HeaderCarousel images={many} testID="carousel" />);
      layOut();

      const slots = many.map((_, position) => {
        settleAt(WIDTH * position);
        expect(dots()).toHaveLength(5);
        expect(activeDot()).toBe(position);
        return dots().findIndex((dot) => dot.index === position);
      });

      expect(slots[0]).toBe(0);
      expect(slots[count - 1]).toBe(4);
      slots.slice(1).forEach((slot, i) => expect(slot).not.toBe(slots[i]));
    }
  );

  it('counts the images once they outnumber the dots', () => {
    const { update } = render(
      <HeaderCarousel images={images} testID="carousel" />
    );
    layOut();
    expect(screen.queryByTestId('carousel-counter')).toBeNull();

    const many = Array.from({ length: 12 }, (_, i) => `${i}.jpg`);
    update(<HeaderCarousel images={many} testID="carousel" />);
    expect(screen.getByTestId('carousel-counter')).toHaveTextContent('1 / 12');

    settleAt(WIDTH * 6);
    expect(screen.getByTestId('carousel-counter')).toHaveTextContent('7 / 12');
  });

  it('draws a single image as a picture rather than a carousel', () => {
    // `showCounter` asked for outright, to prove the pill is still withheld.
    render(
      <HeaderCarousel images={['only.jpg']} showCounter testID="carousel" />
    );
    expect(screen.getByTestId('carousel-image')).toBeTruthy();
    expect(screen.UNSAFE_getAllByType(Image)).toHaveLength(1);
    // No paging container, so there is nothing to swipe or bounce.
    expect(screen.queryByTestId('carousel-strip')).toBeNull();
    expect(screen.queryByTestId('carousel-pagination')).toBeNull();
    expect(screen.queryByTestId('carousel-counter')).toBeNull();
  });

  it('draws nothing for an empty list', () => {
    render(<HeaderCarousel images={[]} testID="carousel" />);
    expect(screen.UNSAFE_queryAllByType(Image)).toHaveLength(0);
    expect(screen.queryByTestId('carousel-pagination')).toBeNull();
  });

  it('advances on its own and wraps to the first image', () => {
    jest.useFakeTimers();
    const ref = createRef<HeaderCarouselHandle>();
    render(
      <HeaderCarousel
        ref={ref}
        images={images}
        autoPlay
        interval={1000}
        testID="carousel"
      />
    );
    layOut();

    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(activeDot()).toBe(1);

    act(() => {
      jest.advanceTimersByTime(2000);
    });
    // Past the end, back to the start rather than off the edge.
    expect(activeDot()).toBe(0);
    jest.useRealTimers();
  });

  it('holds still while a finger is down', () => {
    jest.useFakeTimers();
    render(
      <HeaderCarousel
        images={images}
        autoPlay
        interval={1000}
        testID="carousel"
      />
    );
    layOut();
    fireEvent(screen.getByTestId('carousel-strip'), 'scrollBeginDrag');

    act(() => {
      jest.advanceTimersByTime(3000);
    });

    expect(activeDot()).toBe(0);
    jest.useRealTimers();
  });
});
