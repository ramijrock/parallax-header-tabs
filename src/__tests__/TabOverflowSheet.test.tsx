import { Modal, ScrollView } from 'react-native';
import { act, render, screen, fireEvent } from '@testing-library/react-native';
import { TabOverflowSheet } from '../components/TabOverflowSheet';
import { defaultTheme } from '../theme';
import type { OverflowSheetOptions, TabItem } from '../types';

const tabs: TabItem[] = Array.from({ length: 4 }, (_, i) => ({
  key: `t${i}`,
  title: `Tab ${i}`,
}));

/** A row is 44 tall plus the 8 between rows: one step of a drag. */
const ROW = 44;
const STEP = ROW + 8;

function renderSheet(
  onTabsReorder = jest.fn(),
  onClose = jest.fn(),
  options?: OverflowSheetOptions
) {
  const utils = render(
    <TabOverflowSheet
      visible
      onClose={onClose}
      tabs={tabs}
      onSelect={() => {}}
      onTabsReorder={onTabsReorder}
      options={options}
      theme={defaultTheme}
    />
  );
  return { ...utils, onTabsReorder, onClose };
}

function handleOf(title: string) {
  return screen.getByLabelText(`Reorder ${title}`);
}

/** Every row is spaced by the first one's height. */
function layOutRows() {
  let node = screen.getByText('Tab 0').parent;
  while (node && !node.props.onLayout) node = node.parent;
  fireEvent(node!, 'layout', {
    nativeEvent: { layout: { x: 0, y: 0, width: 300, height: ROW } },
  });
}

/** What PanResponder reads a gesture from: one finger, start and now. */
function touch(startY: number, currentY: number) {
  const record = {
    touchActive: true,
    startPageX: 0,
    startPageY: startY,
    startTimeStamp: 0,
    currentPageX: 0,
    currentPageY: currentY,
    currentTimeStamp: 1,
    previousPageX: 0,
    previousPageY: startY,
    previousTimeStamp: 0,
  };
  return {
    nativeEvent: { touches: [{}], changedTouches: [{}] },
    persist: () => {},
    touchHistory: {
      numberActiveTouches: 1,
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: 1,
      touchBank: [record],
    },
  };
}

function dragBy(title: string, dy: number) {
  const handle = handleOf(title);
  fireEvent(handle, 'responderGrant', touch(0, 0));
  fireEvent(handle, 'responderMove', touch(0, dy));
  fireEvent(handle, 'responderRelease', touch(0, dy));
}

function order() {
  return screen.getAllByText(/^Tab \d$/).map((node) => node.props.children);
}

describe('TabOverflowSheet drag and drop', () => {
  beforeEach(() => {
    renderSheet();
    layOutRows();
  });

  it('drops a row where it is let go', () => {
    dragBy('Tab 0', STEP * 2);
    expect(order()).toEqual(['Tab 1', 'Tab 2', 'Tab 0', 'Tab 3']);
  });

  it('moves a row up as readily as down', () => {
    dragBy('Tab 3', -STEP);
    expect(order()).toEqual(['Tab 0', 'Tab 1', 'Tab 3', 'Tab 2']);
  });

  it('holds a row inside the list past either end', () => {
    dragBy('Tab 1', STEP * 10);
    expect(order()).toEqual(['Tab 0', 'Tab 2', 'Tab 3', 'Tab 1']);
  });

  it('leaves the order alone for a drag shorter than half a row', () => {
    dragBy('Tab 1', STEP * 0.4);
    expect(order()).toEqual(['Tab 0', 'Tab 1', 'Tab 2', 'Tab 3']);
  });
});

describe('TabOverflowSheet with a screen reader', () => {
  it('moves a row through the grip, which a screen reader cannot drag', () => {
    renderSheet();
    fireEvent(handleOf('Tab 1'), 'accessibilityAction', {
      nativeEvent: { actionName: 'moveUp' },
    });
    expect(order()).toEqual(['Tab 1', 'Tab 0', 'Tab 2', 'Tab 3']);
    fireEvent(handleOf('Tab 1'), 'accessibilityAction', {
      nativeEvent: { actionName: 'moveDown' },
    });
    expect(order()).toEqual(['Tab 0', 'Tab 1', 'Tab 2', 'Tab 3']);
  });

  it('offers only the moves a row can make', () => {
    renderSheet();
    const names = (title: string) =>
      handleOf(title).props.accessibilityActions.map(
        (action: { name: string }) => action.name
      );
    expect(names('Tab 0')).toEqual(['moveDown']);
    expect(names('Tab 3')).toEqual(['moveUp']);
  });
});

describe('TabOverflowSheet reorder publishing', () => {
  it('publishes a dragged order on close, not on the drop', () => {
    const { onTabsReorder } = renderSheet();
    layOutRows();
    dragBy('Tab 0', STEP);
    expect(onTabsReorder).not.toHaveBeenCalled();

    act(() => screen.UNSAFE_getByType(Modal).props.onRequestClose());
    expect(
      onTabsReorder.mock.calls[0][0].map((tab: TabItem) => tab.key)
    ).toEqual(['t1', 't0', 't2', 't3']);
  });

  it('publishes a dragged order when a tab is selected', () => {
    const { onTabsReorder, onClose } = renderSheet();
    layOutRows();
    dragBy('Tab 0', STEP);
    fireEvent.press(screen.getByText('Tab 2'));
    expect(onTabsReorder).toHaveBeenCalledTimes(1);
    expect(
      onTabsReorder.mock.calls[0][0].map((tab: TabItem) => tab.key)
    ).toEqual(['t1', 't0', 't2', 't3']);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('publishes nothing when a tab is selected without a reorder', () => {
    const { onTabsReorder } = renderSheet();
    fireEvent.press(screen.getByText('Tab 2'));
    expect(onTabsReorder).not.toHaveBeenCalled();
  });
});

describe('TabOverflowSheet scrolling under a drag', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  /** Two rows fit; the other two are out of view. */
  function renderShortSheet() {
    renderSheet();
    layOutRows();
    const list = screen.UNSAFE_getByType(ScrollView);
    fireEvent(list, 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width: 300, height: STEP * 2 } },
    });
  }

  it('carries a row held at the edge to a place that was out of view', () => {
    renderShortSheet();
    const handle = handleOf('Tab 0');
    fireEvent(handle, 'responderGrant', touch(0, 0));
    fireEvent(handle, 'responderMove', touch(0, STEP * 1.5));
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    fireEvent(handle, 'responderRelease', touch(0, STEP * 1.5));
    expect(order()).toEqual(['Tab 1', 'Tab 2', 'Tab 3', 'Tab 0']);
  });

  it('does not scroll for a row held inside the list', () => {
    renderShortSheet();
    const handle = handleOf('Tab 0');
    fireEvent(handle, 'responderGrant', touch(0, 0));
    fireEvent(handle, 'responderMove', touch(0, STEP));
    act(() => {
      jest.advanceTimersByTime(2000);
    });
    fireEvent(handle, 'responderRelease', touch(0, STEP));
    expect(order()).toEqual(['Tab 1', 'Tab 0', 'Tab 2', 'Tab 3']);
  });
});

describe('TabOverflowSheet with confirmReorder', () => {
  const renderConfirming = () =>
    renderSheet(jest.fn(), jest.fn(), { confirmReorder: true });

  const editAndDrag = () => {
    fireEvent.press(screen.getByText('Edit order'));
    layOutRows();
    dragBy('Tab 0', STEP);
  };

  it('opens as a plain list, with no grips', () => {
    renderConfirming();
    expect(screen.queryByLabelText('Reorder Tab 0')).toBeNull();
    expect(screen.queryByText('Save')).toBeNull();
    expect(screen.getByLabelText('Close')).toBeTruthy();
  });

  it('publishes the new order on Save', () => {
    const { onTabsReorder, onClose } = renderConfirming();
    editAndDrag();
    fireEvent.press(screen.getByText('Save'));
    expect(
      onTabsReorder.mock.calls[0][0].map((tab: TabItem) => tab.key)
    ).toEqual(['t1', 't0', 't2', 't3']);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('has nothing to save until the order changes', () => {
    const { onTabsReorder, onClose } = renderConfirming();
    fireEvent.press(screen.getByText('Edit order'));
    fireEvent.press(screen.getByText('Save'));
    expect(onTabsReorder).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('drops the new order on Cancel and stays open', () => {
    const { onTabsReorder, onClose } = renderConfirming();
    editAndDrag();
    fireEvent.press(screen.getByText('Cancel'));
    expect(order()).toEqual(['Tab 0', 'Tab 1', 'Tab 2', 'Tab 3']);
    expect(onTabsReorder).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('drops the new order when closed any other way', () => {
    const { onTabsReorder, onClose } = renderConfirming();
    editAndDrag();
    fireEvent.press(screen.getByLabelText('Close'));
    act(() => screen.UNSAFE_getByType(Modal).props.onRequestClose());
    expect(onTabsReorder).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('ignores a tap on a row while editing', () => {
    const { onClose } = renderConfirming();
    fireEvent.press(screen.getByText('Edit order'));
    fireEvent.press(screen.getByText('Tab 2'));
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('TabOverflowSheet header', () => {
  it('is left out unless asked for', () => {
    renderSheet();
    expect(screen.queryByLabelText('Close')).toBeNull();
  });

  it('shows translated labels', () => {
    renderSheet(jest.fn(), jest.fn(), {
      showHeader: true,
      labels: { title: 'Onglets', close: 'Fermer' },
    });
    expect(screen.getByText('Onglets')).toBeTruthy();
    expect(screen.getByLabelText('Fermer')).toBeTruthy();
  });
});

describe('TabOverflowSheet touches', () => {
  // iOS refuses to scroll a list while a view above it holds the touch.
  it('has nothing around the list that takes a touch while editing', () => {
    renderSheet(jest.fn(), jest.fn(), {
      showHeader: true,
      confirmReorder: true,
    });
    fireEvent.press(screen.getByText('Edit order'));

    const takers: unknown[] = [];
    let node = screen.UNSAFE_getByType(ScrollView).parent;
    while (node && node.type !== Modal) {
      if (node.props.onStartShouldSetResponder?.()) takers.push(node.type);
      if (node.props.onPress) takers.push(node.type);
      node = node.parent;
    }
    expect(node?.type).toBe(Modal);
    expect(takers).toEqual([]);
  });

  it('closes on a tap outside the card, and not on one inside it', () => {
    const { onClose } = renderSheet(jest.fn(), jest.fn(), {
      showHeader: true,
      confirmReorder: true,
    });
    fireEvent.press(screen.getByText('Tabs'));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('tab-sheet-backdrop'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
