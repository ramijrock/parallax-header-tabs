import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { ParallaxHeaderTheme, TabSheetLabels } from '../types';

export const defaultSheetLabels: TabSheetLabels = {
  title: 'Tabs',
  close: 'Close',
  editOrder: 'Edit order',
  editHint: 'Drag a tab by its grip to move it.',
  save: 'Save',
  cancel: 'Cancel',
  reorderTab: (title) => `Reorder ${title}`,
  gripHint: 'Drag to move',
  moveUp: 'Move up',
  moveDown: 'Move down',
};

const HIT_SLOP = { top: 10, bottom: 10, left: 10, right: 10 };

interface SheetHeaderProps {
  labels: TabSheetLabels;
  theme: ParallaxHeaderTheme;
  accentColor: string;
  isEditing: boolean;
  /** Omitted when there is no order to edit. */
  onEdit?: () => void;
  onClose: () => void;
}

/** Title, "Edit order" and the close button, above the sheet's list. */
export const SheetHeader = ({
  labels,
  theme,
  accentColor,
  isEditing,
  onEdit,
  onClose,
}: SheetHeaderProps) => (
  <View style={styles.header}>
    <View style={styles.headerRow}>
      <Text
        numberOfLines={1}
        accessibilityRole="header"
        style={[styles.title, { color: theme.text }]}
      >
        {isEditing ? labels.editOrder : labels.title}
      </Text>
      {onEdit && !isEditing ? (
        <Pressable
          accessibilityRole="button"
          hitSlop={HIT_SLOP}
          onPress={onEdit}
        >
          <Text style={[styles.buttonText, { color: accentColor }]}>
            {labels.editOrder}
          </Text>
        </Pressable>
      ) : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={labels.close}
        hitSlop={HIT_SLOP}
        onPress={onClose}
        style={styles.close}
      >
        {/* Drawn rather than typeset, so no icon font is required. */}
        <View
          style={[
            styles.closeLine,
            styles.closeLineDown,
            { backgroundColor: theme.text },
          ]}
        />
        <View
          style={[
            styles.closeLine,
            styles.closeLineUp,
            { backgroundColor: theme.text },
          ]}
        />
      </Pressable>
    </View>
    {isEditing ? (
      <Text style={[styles.hint, { color: theme.text }]}>
        {labels.editHint}
      </Text>
    ) : null}
  </View>
);

interface SheetFooterProps {
  labels: TabSheetLabels;
  theme: ParallaxHeaderTheme;
  accentColor: string;
  onAccentColor: string;
  canSave: boolean;
  onCancel: () => void;
  onSave: () => void;
}

/** Cancel and Save, under the list while its order is being edited. */
export const SheetFooter = ({
  labels,
  theme,
  accentColor,
  onAccentColor,
  canSave,
  onCancel,
  onSave,
}: SheetFooterProps) => (
  <View style={[styles.footer, { borderTopColor: theme.border }]}>
    <Pressable
      accessibilityRole="button"
      onPress={onCancel}
      style={[styles.button, { borderColor: accentColor }]}
    >
      <Text style={[styles.buttonText, { color: accentColor }]}>
        {labels.cancel}
      </Text>
    </Pressable>
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !canSave }}
      disabled={!canSave}
      onPress={onSave}
      style={[
        styles.button,
        { borderColor: accentColor, backgroundColor: accentColor },
        canSave ? null : styles.disabled,
      ]}
    >
      <Text style={[styles.buttonText, { color: onAccentColor }]}>
        {labels.save}
      </Text>
    </Pressable>
  </View>
);

const styles = StyleSheet.create({
  header: { paddingHorizontal: 4, paddingBottom: 12 },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  title: { flex: 1, fontSize: 16, fontWeight: '600' },
  hint: { marginTop: 8, fontSize: 12, opacity: 0.7 },
  close: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeLine: { position: 'absolute', width: 18, height: 2, borderRadius: 1 },
  closeLineDown: { transform: [{ rotate: '45deg' }] },
  closeLineUp: { transform: [{ rotate: '-45deg' }] },
  footer: {
    flexDirection: 'row',
    gap: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  button: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 1,
  },
  buttonText: { fontSize: 14, fontWeight: '600' },
  disabled: { opacity: 0.4 },
});
