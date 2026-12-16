import { Animated, I18nManager, StyleSheet, Text } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { TabStrip, type TabStripProps } from '../components/TabStrip';
import { defaultTheme } from '../theme';
import type { TabItem } from '../types';

const tabs: TabItem[] = [
  { key: 'a', title: 'A' },
  { key: 'b', title: 'B' },
  { key: 'c', title: 'C' },
];

// The x/width the three tabs would report on a device.
const geometry: Record<string, { x: number; width: number }> = {
  a: { x: 0, width: 80 },
  b: { x: 80, width: 120 },
  c: { x: 200, width: 100 },
};

const props = (activeKey: string): TabStripProps => ({
  tabs,
  activeKey,
  onSelect: () => {},
  theme: defaultTheme,
  height: 48,
  testID: 'strip',
});

function layOut() {
  for (const tab of tabs) {
    fireEvent(screen.getByLabelText(tab.title), 'layout', {
      nativeEvent: { layout: { ...geometry[tab.key], y: 0, height: 48 } },
    });
  }
}

/** The bar is one pixel wide and scaled, so read back the span it covers. */
function indicatorSpan() {
  const style = StyleSheet.flatten(
    screen.getByTestId('strip-indicator').props.style
  );
  const [{ translateX }, { scaleX }] = style.transform as [
    { translateX: number },
    { scaleX: number },
  ];
  return { left: translateX + 0.5 - scaleX / 2, width: scaleX };
}

describe('TabStrip indicator', () => {
  it('is invisible until the tabs have been measured', () => {
    render(<TabStrip {...props('a')} />);
    expect(indicatorSpan().width).toBe(0);
  });

  it('snaps onto the active tab as it lays out', () => {
    const timing = jest.spyOn(Animated, 'timing');
    const { update } = render(<TabStrip {...props('b')} />);
    layOut();
    update(<TabStrip {...props('b')} />);

    expect(indicatorSpan()).toEqual({ left: 80, width: 120 });
    // The first placement must not animate in from the far left.
    expect(timing).not.toHaveBeenCalled();
    timing.mockRestore();
  });

  it('slides to the newly selected tab', () => {
    const timing = jest.spyOn(Animated, 'timing');
    const { update } = render(<TabStrip {...props('b')} />);
    layOut();
    timing.mockClear();

    update(<TabStrip {...props('c')} />);

    // Native driver, so the JS-side value cannot be read back under jest —
    // assert the targets instead: tab c's centre, stretched to its width.
    const targets = timing.mock.calls.map(([, config]) => config);
    expect(targets).toEqual([
      expect.objectContaining({ toValue: 249.5, useNativeDriver: true }),
      expect.objectContaining({ toValue: 100, useNativeDriver: true }),
    ]);
    timing.mockRestore();
  });
});

describe('TabStrip in RTL', () => {
  const original = I18nManager.isRTL;
  afterEach(() => {
    I18nManager.isRTL = original;
  });

  it('anchors the indicator to the physical left, where x is measured', () => {
    const anchor = () => {
      const { start, end } = StyleSheet.flatten(
        screen.getByTestId('strip-indicator').props.style
      );
      return { start, end };
    };
    I18nManager.isRTL = false;
    const { unmount } = render(<TabStrip {...props('a')} />);
    expect(anchor()).toEqual({ start: 0, end: undefined });
    unmount();

    I18nManager.isRTL = true;
    render(<TabStrip {...props('a')} />);
    expect(anchor()).toEqual({ start: undefined, end: 0 });
  });
});

describe('TabStrip options', () => {
  it('draws custom tabs and keeps the press and the selected state', () => {
    const onSelect = jest.fn();
    render(
      <TabStrip
        {...props('b')}
        onSelect={onSelect}
        options={{
          showIndicator: false,
          renderTab: ({ tab, index, isActive }) => (
            <Text>{`${index}:${tab.title}:${isActive ? 'on' : 'off'}`}</Text>
          ),
        }}
      />
    );
    expect(screen.getByText('1:B:on')).toBeTruthy();
    expect(screen.queryByText('B')).toBeNull();
    expect(screen.queryByTestId('strip-indicator')).toBeNull();
    fireEvent.press(screen.getByText('2:C:off'));
    expect(onSelect).toHaveBeenCalledWith('c');
    expect(screen.getByLabelText('B').props.accessibilityState.selected).toBe(
      true
    );
  });
});
