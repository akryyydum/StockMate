import { useState } from 'react';
import BellRing from 'lucide-react-native/icons/bell-ring';
import X from 'lucide-react-native/icons/x';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import type { LowStockItem } from '../auth/authApi';
import { useAppTheme } from '../ThemeProvider';
import { fontFamilies, ThemeColors } from '../theme';

type Props = {
  items: LowStockItem[];
};

export function LowStockNotification({ items }: Props) {
  const { palette } = useAppTheme();
  const { width } = useWindowDimensions();
  const styles = createStyles(palette);
  const [visible, setVisible] = useState(false);
  const lowStockItems = Array.isArray(items) ? items : [];

  if (!lowStockItems.length) return null;

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${lowStockItems.length} low-stock ${lowStockItems.length === 1 ? 'item' : 'items'}. View details.`}
        accessibilityState={{ expanded: visible }}
        onPress={() => setVisible(true)}
        style={({ pressed }) => [styles.trigger, pressed && styles.pressed]}
      >
        <BellRing size={21} color={palette.statusLowText} strokeWidth={2} />
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{lowStockItems.length > 99 ? '99+' : lowStockItems.length}</Text>
        </View>
      </Pressable>

      <Modal
        animationType="fade"
        onRequestClose={() => setVisible(false)}
        transparent
        visible={visible}
      >
        <View style={styles.backdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close low-stock notifications"
            onPress={() => setVisible(false)}
            style={styles.dismiss}
          />
          <View style={[styles.panel, { width: Math.min(width - 32, 380) }]}>
            <View style={styles.header}>
              <View style={styles.heading}>
                <BellRing size={19} color={palette.statusLowText} strokeWidth={2} />
                <Text style={styles.title}>Low stock</Text>
                <View style={styles.countPill}>
                  <Text style={styles.countText}>{lowStockItems.length}</Text>
                </View>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close low-stock notifications"
                onPress={() => setVisible(false)}
                style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
              >
                <X size={18} color={palette.muted} strokeWidth={2} />
              </Pressable>
            </View>
            <Text style={styles.subtitle}>These items are at or below their minimum level.</Text>
            <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
              {lowStockItems.map((item) => (
                <View key={item.id} style={styles.itemRow}>
                  <View style={styles.itemCopy}>
                    <Text numberOfLines={1} style={styles.itemName}>{item.name}</Text>
                    <Text style={styles.minimum}>
                      Minimum {formatQuantity(item.minimumStock)} {item.unit}
                    </Text>
                  </View>
                  <View style={styles.quantityPill}>
                    <Text style={styles.quantityText}>
                      {formatQuantity(item.quantity)} {item.unit}
                    </Text>
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

function formatQuantity(quantity: number) {
  return quantity.toLocaleString(undefined, { maximumFractionDigits: 3 });
}

function createStyles(palette: ThemeColors) {
  return StyleSheet.create({
    trigger: {
      width: 48,
      height: 48,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 14,
      borderWidth: 1,
      borderColor: palette.statusLowText,
      backgroundColor: palette.statusLowBackground,
    },
    badge: {
      position: 'absolute',
      top: -5,
      right: -5,
      minWidth: 20,
      height: 20,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 4,
      borderRadius: 10,
      backgroundColor: palette.statusOutText,
    },
    badgeText: { color: '#fff', fontSize: 10, fontFamily: fontFamilies.bold },
    pressed: { opacity: 0.75 },
    backdrop: {
      flex: 1,
      alignItems: 'flex-end',
      paddingTop: 92,
      paddingHorizontal: 16,
      backgroundColor: palette.overlay,
    },
    dismiss: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
    panel: {
      maxWidth: 380,
      maxHeight: '70%',
      padding: 18,
      borderWidth: 1,
      borderColor: palette.line,
      borderRadius: 16,
      backgroundColor: palette.paper,
      elevation: 8,
      shadowColor: palette.ink,
      shadowOpacity: 0.16,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 5 },
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 12,
    },
    heading: { flexDirection: 'row', alignItems: 'center', gap: 9 },
    title: { color: palette.ink, fontSize: 18, fontFamily: fontFamilies.semiBold },
    countPill: {
      minWidth: 24,
      alignItems: 'center',
      paddingHorizontal: 7,
      paddingVertical: 3,
      borderRadius: 99,
      backgroundColor: palette.statusLowBackground,
    },
    countText: { color: palette.statusLowText, fontSize: 11, fontFamily: fontFamilies.semiBold },
    closeButton: {
      width: 38,
      height: 38,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: 10,
      backgroundColor: palette.surfaceSubtle,
    },
    subtitle: {
      color: palette.muted,
      fontSize: 12,
      lineHeight: 18,
      fontFamily: fontFamilies.regular,
      marginTop: 4,
      marginBottom: 8,
    },
    list: { flexShrink: 1 },
    listContent: { paddingBottom: 2 },
    itemRow: {
      minHeight: 62,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      paddingVertical: 9,
      borderTopWidth: 1,
      borderTopColor: palette.line,
    },
    itemCopy: { flex: 1, minWidth: 0 },
    itemName: { color: palette.ink, fontSize: 13, fontFamily: fontFamilies.semiBold },
    minimum: { color: palette.muted, fontSize: 11, fontFamily: fontFamilies.regular, marginTop: 3 },
    quantityPill: {
      alignItems: 'center',
      paddingHorizontal: 9,
      paddingVertical: 6,
      borderRadius: 8,
      backgroundColor: palette.statusLowBackground,
    },
    quantityText: { color: palette.statusLowText, fontSize: 11, fontFamily: fontFamilies.semiBold },
  });
}
