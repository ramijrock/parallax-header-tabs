import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type {
  OverflowSheetOptions,
  ParallaxHeaderProps,
  ParallaxHeaderTheme,
  TabItem,
  TabSheetLabels,
} from '../types';
import { ROW_GAP, useRowDrag } from '../useRowDrag';
import { defaultSheetLabels, SheetFooter, SheetHeader } from './TabSheetChrome';

export interface TabOverflowSheetProps {
  visible: boolean;
  onClose: () => void;
  tabs: TabItem[];
  activeKey?: string;
  onSelect: (key: string) => void;
  onTabsReorder?: (tabs: TabItem[]) => void;
  renderTabList?: ParallaxHeaderProps['renderTabList'];
  options?: OverflowSheetOptions;
  theme: ParallaxHeaderTheme;
  onFeedback?: () => void;
}

const GRIP_HIT_SLOP = { top: 8, bottom: 8, left: 12, right: 4 };

const sameOrder = (a: TabItem[], b: TabItem[]) =>
  a.length === b.length && a.every((tab, index) => tab.key === b[index]?.key);

const reorder = (list: TabItem[], from: number, to: number) => {
  const next = list.slice();
  const [moved] = next.splice(from, 1);
  if (moved) next.splice(to, 0, moved);
  return next;
};

interface DragHandleProps {
  index: number;
  count: number;
  title: string;
  color: string;
  labels: TabSheetLabels;
  /** Moves the row by one, for a screen reader, which cannot drag. */
  onStep: (from: number, to: number) => void;
  onStart: (index: number) => void;
  onMove: (dy: number) => void;
  onEnd: () => void;
}

/**
 * The grip a row is dragged by. Only the grip starts a drag, so the rest of
 * the row still takes a tap and the list still scrolls under a finger that
 * lands anywhere else.
 */
const DragHandle = ({
  index,
  count,
  title,
  color,
  labels,
  onStep,
  onStart,
  onMove,
  onEnd,
}: DragHandleProps) => {
  // Read through a ref: the responder is built once, and the row's index
  // changes under it with every drop.
  const latest = useRef({ index, onStart, onMove, onEnd });
  latest.current = { index, onStart, onMove, onEnd };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      // Held to the end, so the scroll view cannot take the gesture over
      // halfway through a drag.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => latest.current.onStart(latest.current.index),
      onPanResponderMove: (_, gesture) => latest.current.onMove(gesture.dy),
      onPanResponderRelease: () => latest.current.onEnd(),
      onPanResponderTerminate: () => latest.current.onEnd(),
    })
  ).current;

  // A screen reader cannot drag, so the grip offers the same move as two
  // actions instead — nothing extra on screen, and the list stays reorderable
  // by VoiceOver and TalkBack.
  const actions = [
    ...(index > 0 ? [{ name: 'moveUp', label: labels.moveUp }] : []),
    ...(index < count - 1
      ? [{ name: 'moveDown', label: labels.moveDown }]
      : []),
  ];

  return (
    <View
      {...responder.panHandlers}
      accessible
      accessibilityRole="button"
      accessibilityLabel={labels.reorderTab(title)}
      accessibilityHint={labels.gripHint}
      hitSlop={GRIP_HIT_SLOP}
      accessibilityActions={actions}
      onAccessibilityAction={(event) => {
        const step = event.nativeEvent.actionName === 'moveUp' ? -1 : 1;
        onStep(index, index + step);
      }}
      style={styles.handle}
    >
      {/* Drawn rather than typeset, so no icon font is required. */}
      {[0, 1, 2].map((line) => (
        <View key={line} style={styles.gripLine}>
          <View style={[styles.gripDot, { backgroundColor: color }]} />
          <View style={[styles.gripDot, { backgroundColor: color }]} />
        </View>
      ))}
    </View>
  );
};

/**
 * Full tab list for when the strip is too crowded to scan.
 *
 * Built on React Native's own Modal, so nothing extra is needed to install
 * this package. Reordering, when enabled, is staged in a working copy and only
 * published on close — or, with `confirmReorder`, on Save alone — so the
 * visible bar never rearranges under the finger.
 * Rows are dragged by the grip on their left, on React Native's own
 * `PanResponder`, so the package stays free of a gesture dependency; a screen
 * reader moves them through the grip's accessibility actions. Hand
 * `renderTabList` your own list to replace all of it.
 */
export const TabOverflowSheet = ({
  visible,
  onClose,
  tabs,
  activeKey,
  onSelect,
  onTabsReorder,
  renderTabList,
  options,
  theme,
  onFeedback,
}: TabOverflowSheetProps) => {
  const reorderable = typeof onTabsReorder === 'function';
  // A list of the caller's own brings its own way of editing.
  const confirms =
    reorderable && !renderTabList && options?.confirmReorder === true;
  const showHeader = confirms || options?.showHeader === true;
  const labels = { ...defaultSheetLabels, ...options?.labels };
  const accentColor = options?.accentColor ?? theme.activeText;
  const onAccentColor = options?.onAccentColor ?? theme.overlay;

  const [draft, setDraft] = useState<TabItem[]>(tabs);
  const [isEditing, setIsEditing] = useState(false);
  const canDrag = confirms ? isEditing : reorderable;

  const drop = useCallback((from: number, to: number) => {
    setDraft((prev) => reorder(prev, from, to));
  }, []);
  const drag = useRowDrag(draft, drop, onFeedback);
  const { cancel: cancelDrag } = drag;

  // Re-seed whenever the sheet opens, so a staged order never outlives it.
  // Before paint, so the last session's order or edit mode never shows.
  useLayoutEffect(() => {
    if (visible) setDraft(tabs);
  }, [visible, tabs]);
  useLayoutEffect(() => {
    if (!visible) return;
    setIsEditing(false);
    // Android's back button can close the sheet with a row still in hand.
    cancelDrag();
  }, [visible, cancelDrag]);

  const commit = useCallback(
    (next: TabItem[]) => {
      if (!reorderable || sameOrder(next, tabs)) return;
      onTabsReorder?.(next);
    },
    [reorderable, tabs, onTabsReorder]
  );

  const close = useCallback(() => {
    if (!confirms) commit(draft);
    onClose();
  }, [confirms, commit, draft, onClose]);

  const save = () => {
    commit(draft);
    onClose();
  };

  const cancelEditing = () => {
    cancelDrag();
    setDraft(tabs);
    setIsEditing(false);
  };

  const select = useCallback(
    (tab: TabItem) => {
      onSelect(tab.key);
      // Selecting closes the sheet too, so it keeps a staged order like `close`.
      commit(draft);
      onClose();
    },
    [onSelect, commit, draft, onClose]
  );

  const move = useCallback(
    (from: number, to: number) => {
      if (to < 0 || to >= draft.length) return;
      onFeedback?.();
      setDraft((prev) => reorder(prev, from, to));
    },
    [draft.length, onFeedback]
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={close}
    >
      <View style={styles.container}>
        {/* Behind the card, never around it: iOS will not scroll a list while
            a view above it holds the touch, and while editing the rows are
            disabled, so a pressable parent would be the one to take it. */}
        <Pressable
          testID="tab-sheet-backdrop"
          accessible={false}
          style={[StyleSheet.absoluteFill, styles.backdrop]}
          onPress={close}
        />
        <View style={[styles.card, { backgroundColor: theme.overlay }]}>
          {showHeader ? (
            <SheetHeader
              labels={labels}
              theme={theme}
              accentColor={accentColor}
              isEditing={isEditing}
              onEdit={
                confirms && tabs.length > 1
                  ? () => setIsEditing(true)
                  : undefined
              }
              onClose={close}
            />
          ) : null}
          {renderTabList ? (
            renderTabList({
              tabs: draft,
              activeKey,
              select,
              commit: setDraft,
              close,
            })
          ) : (
            <ScrollView
              {...drag.scrollProps}
              showsVerticalScrollIndicator={false}
            >
              {draft.map((tab, index) => {
                const isActive = tab.key === activeKey;
                const isDragged = tab.key === drag.draggingKey;
                return (
                  <Animated.View
                    key={tab.key}
                    onLayout={index === 0 ? drag.onRowLayout : undefined}
                    style={[
                      styles.row,
                      drag.rowTransform(tab.key),
                      isDragged
                        ? [styles.rowLifted, { backgroundColor: theme.overlay }]
                        : null,
                    ]}
                  >
                    {canDrag ? (
                      <DragHandle
                        index={index}
                        count={draft.length}
                        title={tab.title}
                        color={theme.text}
                        onStep={move}
                        labels={labels}
                        onStart={drag.start}
                        onMove={drag.move}
                        onEnd={drag.end}
                      />
                    ) : null}
                    <TouchableOpacity
                      accessibilityRole="menuitem"
                      accessibilityState={{ selected: isActive }}
                      // While editing, a stray tap must not lose the order.
                      disabled={isEditing}
                      onPress={() => select(tab)}
                      style={[styles.item, { borderColor: theme.border }]}
                    >
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.itemText,
                          { color: isActive ? theme.activeText : theme.text },
                        ]}
                      >
                        {tab.title}
                      </Text>
                    </TouchableOpacity>
                  </Animated.View>
                );
              })}
            </ScrollView>
          )}
          {isEditing ? (
            <SheetFooter
              labels={labels}
              theme={theme}
              accentColor={accentColor}
              onAccentColor={onAccentColor}
              canSave={!sameOrder(draft, tabs)}
              onCancel={cancelEditing}
              onSave={save}
            />
          ) : null}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { backgroundColor: 'rgba(0,0,0,0.45)' },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxHeight: '60%',
    borderRadius: 12,
    padding: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: ROW_GAP },
  // Over the rows it passes, and opaque, so they do not show through it.
  rowLifted: { zIndex: 1, elevation: 4, borderRadius: 8 },
  handle: { paddingRight: 10, paddingVertical: 8, justifyContent: 'center' },
  gripLine: { flexDirection: 'row', marginVertical: 1.5 },
  gripDot: { width: 3, height: 3, borderRadius: 1.5, marginHorizontal: 1.5 },
  item: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  itemText: { fontSize: 15, fontWeight: '500' },
});
