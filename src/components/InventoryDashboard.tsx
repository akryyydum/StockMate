import { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { LucideIcon } from 'lucide-react-native';
import ArrowLeftRight from 'lucide-react-native/icons/arrow-left-right';
import ArrowUpDown from 'lucide-react-native/icons/arrow-up-down';
import Boxes from 'lucide-react-native/icons/boxes';
import Check from 'lucide-react-native/icons/check';
import CircleDollarSign from 'lucide-react-native/icons/circle-dollar-sign';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import Coffee from 'lucide-react-native/icons/coffee';
import Download from 'lucide-react-native/icons/download';
import Maximize2 from 'lucide-react-native/icons/maximize-2';
import Package from 'lucide-react-native/icons/package';
import Printer from 'lucide-react-native/icons/printer';
import X from 'lucide-react-native/icons/x';
import * as Print from 'expo-print';
import TriangleAlert from 'lucide-react-native/icons/triangle-alert';
import {
  authApi,
  InventoryItem,
  InventoryStatus,
  LowStockItem,
  NewInventoryItem,
} from '../auth/authApi';
import { useAppTheme } from '../ThemeProvider';
import { fontFamilies, ThemeColors } from '../theme';
import { createCurrencyFormatter, type CurrencyCode } from '../utils/currency';
import { LoadingAnimation } from './LoadingAnimation';

type Props = {
  accessToken: string;
  currencyCode: CurrencyCode;
  onLowStockChange: (items: LowStockItem[]) => void;
};

type ItemForm = {
  name: string;
  category: string;
  unit: string;
  quantity: string;
  minimumStock: string;
  unitCost: string;
};

type StatusFilter = 'all' | InventoryStatus;
type MovementForm = { item: InventoryItem; type: 'in' | 'out' } | null;
type SortColumn = 'name' | 'quantity' | 'minimumStock' | 'unitCost' | 'stockValue' | 'status' | 'updatedAt';
type SortOrder = 'ascending' | 'descending' | 'recent' | 'oldest';

const SORT_OPTIONS: { value: SortOrder; label: string; detail: string }[] = [
  { value: 'ascending', label: 'Ascending', detail: 'A to Z · smallest to largest' },
  { value: 'descending', label: 'Descending', detail: 'Z to A · largest to smallest' },
  { value: 'recent', label: 'Most recent', detail: 'Recently updated first' },
  { value: 'oldest', label: 'Oldest', detail: 'Longest since last update' },
];

const EMPTY_FORM: ItemForm = {
  name: '',
  category: 'Coffee',
  unit: '',
  quantity: '0',
  minimumStock: '1',
  unitCost: '0',
};

const UNIT_OPTIONS = [
  'kg',
  'g',
  'lb',
  'oz',
  'L',
  'mL',
  'pcs',
  'box',
  'bag',
  'bottle',
  'can',
  'pack',
  'jar',
];

const STATUS_LABELS: Record<StatusFilter, string> = {
  all: 'All statuses',
  'in-stock': 'In stock',
  'low-stock': 'Low stock',
  'out-of-stock': 'Out of stock',
};

const SORT_COLUMN_LABELS: Record<SortColumn, string> = {
  name: 'Item',
  quantity: 'Quantity',
  minimumStock: 'Minimum stock',
  unitCost: 'Unit cost',
  stockValue: 'Stock value',
  status: 'Status',
  updatedAt: 'Updated',
};

export function InventoryDashboard({ accessToken, currencyCode, onLowStockChange }: Props) {
  const { palette } = useAppTheme();
  const { width } = useWindowDimensions();
  const isNarrow = width < 600;
  const metricBasis = width >= 980 ? '22%' : width >= 600 ? '30%' : '47%';
  const styles = createStyles(palette);
  const currency = useMemo(() => createCurrencyFormatter(currencyCode), [currencyCode]);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [summary, setSummary] = useState({
    stockValue: 0,
    lowStockItems: 0,
    outOfStockItems: 0,
    totalItems: 0,
    movementsToday: 0,
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortColumn, setSortColumn] = useState<SortColumn>('updatedAt');
  const [sortOrder, setSortOrder] = useState<SortOrder>('recent');
  const [sortMenuColumn, setSortMenuColumn] = useState<SortColumn | null>(null);
  const [fullScreen, setFullScreen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [itemModal, setItemModal] = useState(false);
  const [unitDropdownOpen, setUnitDropdownOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [form, setForm] = useState<ItemForm>(EMPTY_FORM);
  const [movement, setMovement] = useState<MovementForm>(null);
  const [movementQuantity, setMovementQuantity] = useState('1');
  const inventoryModalVisible = itemModal || movement !== null;

  useEffect(() => {
    let active = true;
    authApi.inventory(accessToken)
      .then((data) => {
        if (!active) return;
        setItems(data.items);
        setSummary(data.summary);
        onLowStockChange(data.items.filter((item) => item.status === 'low-stock'));
      })
      .catch((loadError: unknown) => {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : 'Unable to load inventory.');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [accessToken, onLowStockChange]);

  const filteredItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    const matches = items.filter((item) => {
      const matchesQuery =
        !query || `${item.name} ${item.category} ${item.unit}`.toLowerCase().includes(query);
      return matchesQuery && (statusFilter === 'all' || item.status === statusFilter);
    });
    return matches.sort((first, second) => {
      if (sortOrder === 'recent' || sortOrder === 'oldest') {
        const firstDate = Date.parse(first.updatedAt);
        const secondDate = Date.parse(second.updatedAt);
        const firstTime = Number.isNaN(firstDate) ? 0 : firstDate;
        const secondTime = Number.isNaN(secondDate) ? 0 : secondDate;
        return sortOrder === 'recent' ? secondTime - firstTime : firstTime - secondTime;
      }

      let comparison = 0;
      switch (sortColumn) {
        case 'name':
        case 'status':
          comparison = first[sortColumn].localeCompare(second[sortColumn]);
          break;
        case 'updatedAt': {
          const firstDate = Date.parse(first.updatedAt);
          const secondDate = Date.parse(second.updatedAt);
          comparison = (Number.isNaN(firstDate) ? 0 : firstDate) - (Number.isNaN(secondDate) ? 0 : secondDate);
          break;
        }
        default:
          comparison = first[sortColumn] - second[sortColumn];
      }
      return sortOrder === 'ascending' ? comparison : -comparison;
    });
  }, [items, search, sortColumn, sortOrder, statusFilter]);

  function chooseSortOrder(order: SortOrder) {
    if (sortMenuColumn === null) return;
    setSortColumn(order === 'recent' || order === 'oldest' ? 'updatedAt' : sortMenuColumn);
    setSortOrder(order);
    setSortMenuColumn(null);
  }

  async function exportCsv() {
    setError(null);
    setNotice(null);
    setExporting(true);
    try {
      const fileName = `stockmate-inventory-${new Date().toISOString().replace(/[:.]/g, '-')}.csv`;
      const csv = `\uFEFF${createInventoryCsv(filteredItems)}`;
      if (Platform.OS === 'web') {
        const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      } else {
        const [{ File, Paths }, Sharing] = await Promise.all([
          import('expo-file-system'),
          import('expo-sharing'),
        ]);
        if (!(await Sharing.isAvailableAsync())) {
          throw new Error('File sharing is not available on this device.');
        }
        const file = new File(Paths.cache, fileName);
        try {
          file.create();
          await file.write(csv);
          await Sharing.shareAsync(file.uri, {
            dialogTitle: 'Export inventory CSV',
            mimeType: 'text/csv',
            UTI: 'public.comma-separated-values-text',
          });
        } finally {
          if (file.exists) file.delete();
        }
      }
      setNotice(`CSV is ready for ${filteredItems.length} item${filteredItems.length === 1 ? '' : 's'}.`);
    } catch (exportError) {
      setError(exportError instanceof Error ? `Unable to export CSV: ${exportError.message}` : 'Unable to export CSV.');
    } finally {
      setExporting(false);
    }
  }

  async function printInventory() {
    setError(null);
    setNotice(null);
    setPrinting(true);
    try {
      const html = createInventoryPrintHtml(filteredItems, currency);
      if (Platform.OS === 'web') {
        const printWindow = window.open('', '_blank');
        if (!printWindow) {
          throw new Error('The browser blocked the print window. Allow pop-ups and try again.');
        }
        printWindow.document.open();
        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.focus();
        printWindow.addEventListener('afterprint', () => printWindow.close(), { once: true });
        printWindow.print();
      } else {
        await Print.printAsync({ html });
      }
    } catch (printError) {
      setError(printError instanceof Error ? `Unable to print inventory: ${printError.message}` : 'Unable to print inventory.');
    } finally {
      setPrinting(false);
    }
  }

  async function refreshInventory() {
    const data = await authApi.inventory(accessToken);
    setItems(data.items);
    setSummary(data.summary);
    onLowStockChange(data.items.filter((item) => item.status === 'low-stock'));
  }

  function openCreateItem() {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setUnitDropdownOpen(false);
    setError(null);
    setItemModal(true);
  }

  function openEditItem(item: InventoryItem) {
    setEditingItem(item);
    setUnitDropdownOpen(false);
    setForm({
      name: item.name,
      category: item.category,
      unit: item.unit,
      quantity: String(item.quantity),
      minimumStock: String(item.minimumStock),
      unitCost: String(item.unitCost),
    });
    setError(null);
    setItemModal(true);
  }

  async function saveItem() {
    setError(null);
    setNotice(null);
    const quantity = Number(form.quantity);
    const minimumStock = Number(form.minimumStock);
    const unitCost = Number(form.unitCost);
    if (
      !form.name.trim() ||
      !form.category.trim() ||
      !form.unit.trim() ||
      !Number.isFinite(quantity) ||
      quantity < 0 ||
      !Number.isFinite(minimumStock) ||
      minimumStock < 0 ||
      !Number.isFinite(unitCost) ||
      unitCost < 0
    ) {
      setError('Enter an item name, category, select a unit, and provide valid non-negative quantities and cost.');
      return;
    }

    const itemData: NewInventoryItem = {
      name: form.name.trim(),
      category: form.category.trim(),
      unit: form.unit.trim(),
      quantity,
      minimumStock,
      unitCost,
    };
    setBusy(true);
    try {
      if (editingItem) {
        await authApi.updateInventoryItem(accessToken, editingItem.id, itemData);
        setNotice(`${itemData.name} updated.`);
      } else {
        await authApi.createInventoryItem(accessToken, itemData);
        setNotice(`${itemData.name} added to inventory.`);
      }
      setItemModal(false);
      try {
        await refreshInventory();
      } catch (refreshError) {
        setError(
          refreshError instanceof Error
            ? `Saved successfully, but inventory could not be refreshed: ${refreshError.message}`
            : 'Saved successfully, but inventory could not be refreshed.',
        );
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save this item.');
    } finally {
      setBusy(false);
    }
  }

  async function saveMovement() {
    if (!movement) return;
    const quantity = Number(movementQuantity);
    if (!Number.isFinite(quantity) || quantity <= 0) {
      setError('Enter a quantity greater than zero.');
      return;
    }
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await authApi.moveInventory(accessToken, movement.item.id, movement.type, quantity);
      setNotice(
        `${movement.item.name}: ${movement.type === 'in' ? 'stock received' : 'stock used'} (${quantity} ${movement.item.unit}).`,
      );
      setMovement(null);
      try {
        await refreshInventory();
      } catch (refreshError) {
        setError(
          refreshError instanceof Error
            ? `Stock was updated, but inventory could not be refreshed: ${refreshError.message}`
            : 'Stock was updated, but inventory could not be refreshed.',
        );
      }
    } catch (moveError) {
      setError(moveError instanceof Error ? moveError.message : 'Unable to update stock.');
    } finally {
      setBusy(false);
    }
  }

  function renderFilters() {
    const statusFilters = (Object.keys(STATUS_LABELS) as StatusFilter[]).map((filter) => (
      <Pressable
        accessibilityRole="button"
        key={filter}
        onPress={() => setStatusFilter(filter)}
        style={[styles.statusFilter, filter === statusFilter && styles.statusFilterSelected]}
      >
        <Text
          style={[
            styles.statusFilterText,
            filter === statusFilter && styles.statusFilterTextSelected,
          ]}
        >
          {STATUS_LABELS[filter]}
        </Text>
      </Pressable>
    ));

    return (
      <View style={[styles.filters, isNarrow && styles.filtersNarrow]}>
        <TextInput
          accessibilityLabel="Search inventory"
          onChangeText={setSearch}
          placeholder="Search inventory..."
          placeholderTextColor={palette.muted}
          style={styles.search}
          value={search}
        />
        {isNarrow ? (
          <View style={styles.statusFiltersWrap}>{statusFilters}</View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.statusFilters}
          >
            {statusFilters}
          </ScrollView>
        )}
      </View>
    );
  }

  function renderTable() {
    if (isNarrow) {
      const sortLabel = SORT_OPTIONS.find((option) => option.value === sortOrder)?.label ?? 'Ascending';
      return (
        <View style={styles.mobileInventoryList}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Sort inventory by ${SORT_COLUMN_LABELS[sortColumn]}, ${sortLabel.toLowerCase()}`}
            onPress={() => setSortMenuColumn(sortColumn)}
            style={({ pressed }) => [styles.mobileSortButton, pressed && styles.smallButtonPressed]}
          >
            <ArrowUpDown size={16} color={palette.dirtyOrange} strokeWidth={2} />
            <Text style={styles.mobileSortText}>
              Sort by {SORT_COLUMN_LABELS[sortColumn]} · {sortLabel}
            </Text>
          </Pressable>
          {filteredItems.map((item) => (
            <View key={item.id} style={styles.mobileItemCard}>
              <View style={styles.mobileItemHeader}>
                <View style={styles.itemMark}>
                  <Package size={17} color={palette.dirtyOrange} strokeWidth={1.9} />
                </View>
                <View style={styles.itemCopy}>
                  <Text numberOfLines={1} style={styles.itemName}>{item.name}</Text>
                  <Text numberOfLines={1} style={styles.itemSub}>{item.category} · {item.unit}</Text>
                </View>
                <StatusBadge status={item.status} />
              </View>
              <View style={styles.mobileItemValues}>
                <MobileItemValue label="ON HAND" value={`${formatQuantity(item.quantity)} ${item.unit}`} />
                <MobileItemValue label="MIN. STOCK" value={`${formatQuantity(item.minimumStock)} ${item.unit}`} />
                <MobileItemValue label="UNIT COST" value={currency.format(item.unitCost)} />
                <MobileItemValue label="STOCK VALUE" value={currency.format(item.stockValue)} />
              </View>
              <View style={styles.mobileItemFooter}>
                <Text style={styles.mobileUpdated}>Updated {formatUpdatedAt(item.updatedAt)}</Text>
                <View style={styles.mobileItemActions}>
                  <SmallButton label="+" variant="in" onPress={() => openMovement(item, 'in', setMovement, setMovementQuantity, setError)} />
                  <SmallButton label="-" variant="out" onPress={() => openMovement(item, 'out', setMovement, setMovementQuantity, setError)} />
                  <SmallButton label="Edit" onPress={() => openEditItem(item)} />
                </View>
              </View>
            </View>
          ))}
        </View>
      );
    }

    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tableScrollContent}
      >
        <View style={styles.table}>
          <View style={[styles.tableRow, styles.tableHeader]}>
            <View pointerEvents="none" style={styles.tableHeaderSheen} />
            <TableCell
              label="ITEM"
              width={210}
              header
              onPress={() => setSortMenuColumn('name')}
              selected={sortColumn === 'name'}
            />
            <TableCell
              label="QUANTITY"
              width={110}
              header
              onPress={() => setSortMenuColumn('quantity')}
              selected={sortColumn === 'quantity'}
            />
            <TableCell
              label="MIN. STOCK"
              width={112}
              header
              onPress={() => setSortMenuColumn('minimumStock')}
              selected={sortColumn === 'minimumStock'}
            />
            <TableCell
              label="UNIT COST"
              width={112}
              header
              onPress={() => setSortMenuColumn('unitCost')}
              selected={sortColumn === 'unitCost'}
            />
            <TableCell
              label="STOCK VALUE"
              width={124}
              header
              onPress={() => setSortMenuColumn('stockValue')}
              selected={sortColumn === 'stockValue'}
            />
            <TableCell
              label="STATUS"
              width={112}
              header
              onPress={() => setSortMenuColumn('status')}
              selected={sortColumn === 'status'}
            />
            <TableCell
              label="UPDATED"
              width={132}
              header
              onPress={() => setSortMenuColumn('updatedAt')}
              selected={sortColumn === 'updatedAt'}
            />
            <TableCell label="ACTIONS" width={216} header />
          </View>
          {filteredItems.map((item, index) => (
            <View key={item.id} style={[styles.tableRow, index % 2 === 1 && styles.tableRowAlternate]}>
              <View style={[styles.cell, styles.itemCell, { width: 210, flexGrow: 210 }]}>
                <View style={styles.itemMark}>
                  <Package size={17} color={palette.dirtyOrange} strokeWidth={1.9} />
                </View>
                <View style={styles.itemCopy}>
                  <Text numberOfLines={1} style={styles.itemName}>{item.name}</Text>
                  <Text numberOfLines={1} style={styles.itemSub}>{item.category} · {item.unit}</Text>
                </View>
              </View>
              <TableCell label={formatQuantity(item.quantity)} unit={item.unit} width={110} strong />
              <TableCell label={formatQuantity(item.minimumStock)} unit={item.unit} width={112} />
              <TableCell label={currency.format(item.unitCost)} width={112} />
              <TableCell label={currency.format(item.stockValue)} width={124} />
              <View style={[styles.cell, { width: 112, flexGrow: 112 }]}>
                <StatusBadge status={item.status} />
              </View>
              <TableCell label={formatUpdatedAt(item.updatedAt)} width={132} />
              <View style={[styles.cell, styles.actionCell, { width: 216, flexGrow: 216 }]}>
                <SmallButton label="+" variant="in" onPress={() => openMovement(item, 'in', setMovement, setMovementQuantity, setError)} />
                <SmallButton label="-" variant="out" onPress={() => openMovement(item, 'out', setMovement, setMovementQuantity, setError)} />
                <SmallButton label="Edit" onPress={() => openEditItem(item)} />
              </View>
            </View>
          ))}
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={styles.page}>
      <View style={[styles.headingRow, isNarrow && styles.headingRowNarrow]}>
        <View style={styles.headingCopy}>
          <Text style={styles.overline}>YOUR WORKSPACE / STOCKROOM</Text>
          <Text style={styles.title}>Everything on your shelves.</Text>
          <Text style={styles.subtitle}>A live view of the goods that keep your business moving.</Text>
        </View>
        <View style={[styles.headingAction, isNarrow && styles.headingActionNarrow]}>
          <Button label="+  Add item" onPress={openCreateItem} />
        </View>
      </View>

      {error && !itemModal && !movement ? <Feedback text={error} danger /> : null}
      {notice ? <Feedback text={notice} /> : null}

      <View style={styles.metrics}>
        <MetricCard
          label="Stock value"
          value={currency.format(summary.stockValue)}
          detail="Current inventory at cost"
          icon={CircleDollarSign}
          accent="dirty"
          basis={metricBasis}
        />
        <MetricCard
          label="Low stock items"
          value={String(summary.lowStockItems)}
          detail={summary.outOfStockItems ? `${summary.outOfStockItems} out of stock` : 'At or below minimum'}
          icon={TriangleAlert}
          accent="yellow"
          basis={metricBasis}
        />
        <MetricCard
          label="Total items"
          value={String(summary.totalItems)}
          detail={`${Math.max(0, summary.totalItems - summary.outOfStockItems)} with stock on hand`}
          icon={Boxes}
          accent="orange"
          basis={metricBasis}
        />
        <MetricCard
          label="Movements today"
          value={String(summary.movementsToday)}
          detail="Stock ins and outs"
          icon={ArrowLeftRight}
          accent="ink"
          basis={metricBasis}
        />
      </View>

      <View style={styles.inventoryCard}>
        <View style={[styles.listHeading, isNarrow && styles.listHeadingNarrow]}>
          <View>
            <Text style={styles.cardTitle}>Your inventory</Text>
            <Text style={styles.cardHint}>Browse, search, and keep every item in shape.</Text>
          </View>
          <View style={[styles.listHeadingActions, isNarrow && styles.listHeadingActionsNarrow]}>
            {loading ? <LoadingAnimation size={20} /> : null}
            <ToolbarButton
              icon={Maximize2}
              label="Full screen"
              onPress={() => setFullScreen(true)}
            />
          </View>
        </View>

        {renderFilters()}

        {loading ? (
          <View style={styles.loading}>
            <LoadingAnimation label="Loading inventory" size={40} />
          </View>
        ) : filteredItems.length === 0 ? (
          <View style={styles.empty}>
            <Coffee size={29} color={palette.dirtyOrange} strokeWidth={1.7} />
            <Text style={styles.emptyTitle}>
              {items.length === 0 ? 'Your inventory starts here' : 'No items match those filters'}
            </Text>
            <Text style={styles.emptyHint}>
              {items.length === 0
                ? 'Add your coffee beans, milk, syrups, and other café essentials.'
                : 'Try a different search or status.'}
            </Text>
            {items.length === 0 ? <Button label="+  Add your first item" onPress={openCreateItem} /> : null}
          </View>
        ) : (
          renderTable()
        )}
      </View>

      <Modal
        animationType="slide"
        onRequestClose={() => setFullScreen(false)}
        visible={fullScreen}
      >
        <SafeAreaView style={styles.fullscreenPanel} edges={['top', 'bottom']}>
          <View style={styles.fullscreenHeading}>
            <View style={styles.fullscreenHeadingCopy}>
              <Text style={styles.overline}>YOUR WORKSPACE / FULL VIEW</Text>
              <Text style={styles.fullscreenTitle}>Inventory</Text>
              <Text style={styles.cardHint}>{filteredItems.length} items · sorted and filtered view</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close full-screen inventory"
              onPress={() => setFullScreen(false)}
              style={({ pressed }) => [styles.closeButton, pressed && styles.smallButtonPressed]}
            >
              <X size={20} color={palette.ink} strokeWidth={2} />
            </Pressable>
          </View>
          <View style={styles.fullscreenActions}>
            <Button label="+  Add item" onPress={openCreateItem} />
            <ToolbarButton
              icon={Download}
              label={exporting ? 'Preparing CSV...' : 'Export CSV'}
              onPress={exportCsv}
              busy={exporting}
            />
            <ToolbarButton
              icon={Printer}
              label={printing ? 'Preparing print...' : 'Print'}
              onPress={printInventory}
              busy={printing}
            />
          </View>
          {error && !itemModal && !movement ? <Feedback text={error} danger /> : null}
          {notice ? <Feedback text={notice} /> : null}
          {renderFilters()}
          <ScrollView
            style={styles.fullscreenTable}
            contentContainerStyle={styles.fullscreenTableContent}
            keyboardShouldPersistTaps="handled"
          >
            {loading ? (
              <View style={styles.loading}>
                <LoadingAnimation label="Loading inventory" size={40} />
              </View>
            ) : filteredItems.length === 0 ? (
              <View style={styles.empty}>
                <Coffee size={29} color={palette.dirtyOrange} strokeWidth={1.7} />
                <Text style={styles.emptyTitle}>No items match those filters</Text>
                <Text style={styles.emptyHint}>Try a different search or status.</Text>
              </View>
            ) : renderTable()}
          </ScrollView>
        </SafeAreaView>
      </Modal>

      <Modal
        animationType="fade"
        onRequestClose={() => setSortMenuColumn(null)}
        transparent
        visible={sortMenuColumn !== null}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close sort options"
            onPress={() => setSortMenuColumn(null)}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.sortMenuCard}>
            <Text style={styles.sortMenuEyebrow}>TABLE FILTER</Text>
            <Text style={styles.sortMenuTitle}>
              Sort {sortMenuColumn ? SORT_COLUMN_LABELS[sortMenuColumn].toLowerCase() : 'inventory'}
            </Text>
            {isNarrow ? (
              <View style={styles.sortColumnPicker}>
                {(Object.keys(SORT_COLUMN_LABELS) as SortColumn[]).map((column) => {
                  const selected = sortMenuColumn === column;
                  return (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      key={column}
                      onPress={() => setSortMenuColumn(column)}
                      style={[styles.sortColumnOption, selected && styles.sortColumnOptionSelected]}
                    >
                      <Text style={[styles.sortColumnText, selected && styles.sortColumnTextSelected]}>
                        {SORT_COLUMN_LABELS[column]}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            {SORT_OPTIONS.map((option) => {
              const dateOrder = option.value === 'recent' || option.value === 'oldest';
              const selected =
                sortOrder === option.value &&
                (dateOrder
                  ? sortColumn === 'updatedAt' && sortMenuColumn === 'updatedAt'
                  : sortColumn === sortMenuColumn);
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  key={option.value}
                  onPress={() => chooseSortOrder(option.value)}
                  style={({ pressed }) => [
                    styles.sortOption,
                    selected && styles.sortOptionSelected,
                    pressed && styles.smallButtonPressed,
                  ]}
                >
                  <View style={styles.sortOptionCopy}>
                    <Text style={[styles.sortOptionLabel, selected && styles.sortOptionLabelSelected]}>
                      {option.label}
                    </Text>
                    <Text style={styles.sortOptionDetail}>{option.detail}</Text>
                  </View>
                  {selected ? <Check size={18} color={palette.dirtyOrange} strokeWidth={2.2} /> : null}
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>

      <Modal
        animationType="fade"
        onRequestClose={() => {
          setItemModal(false);
          setMovement(null);
        }}
        transparent
        visible={inventoryModalVisible}
      >
        {inventoryModalVisible ? (
          <View style={styles.modalBackdrop}>
          <ScrollView
            contentContainerStyle={styles.modalScroll}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>
                {movement
                  ? `${movement.type === 'in' ? 'Receive stock' : 'Record stock used'}`
                  : editingItem
                    ? 'Edit inventory item'
                    : 'Add inventory item'}
              </Text>
              <Text style={styles.modalSubtitle}>
                {movement
                  ? `${movement.item.name} · current stock ${formatQuantity(movement.item.quantity)} ${movement.item.unit}`
                  : 'Enter the product details used by your café.'}
              </Text>

              {movement ? (
                <Field
                  label={`Quantity (${movement.item.unit})`}
                  value={movementQuantity}
                  onChangeText={setMovementQuantity}
                  keyboardType="decimal-pad"
                />
              ) : (
                <>
                  <Field label="Item name *" value={form.name} onChangeText={(name) => setForm({ ...form, name })} placeholder="e.g. Oat milk" />
                  <View style={styles.fieldPair}>
                    <Field label="Category" value={form.category} onChangeText={(category) => setForm({ ...form, category })} placeholder="Coffee" />
                    <View style={styles.modalField}>
                      <Text style={styles.modalFieldLabel}>Unit *</Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Choose unit"
                        accessibilityState={{ expanded: unitDropdownOpen }}
                        onPress={() => setUnitDropdownOpen((open) => !open)}
                        style={({ pressed }) => [styles.unitSelector, pressed && styles.smallButtonPressed]}
                      >
                        <Text style={[styles.unitSelectorText, !form.unit && styles.unitPlaceholder]}>
                          {form.unit || 'Select a unit'}
                        </Text>
                        <ChevronDown size={16} color={palette.muted} strokeWidth={1.9} />
                      </Pressable>
                      {unitDropdownOpen ? (
                        <View style={styles.unitOptions}>
                          {[...new Set([
                            ...UNIT_OPTIONS,
                            ...(form.unit && !UNIT_OPTIONS.includes(form.unit) ? [form.unit] : []),
                          ])].map((unit) => {
                            const selected = form.unit === unit;
                            return (
                              <Pressable
                                accessibilityRole="button"
                                accessibilityState={{ selected }}
                                key={unit}
                                onPress={() => {
                                  setForm((current) => ({ ...current, unit }));
                                  setUnitDropdownOpen(false);
                                }}
                                style={[styles.unitOption, selected && styles.unitOptionSelected]}
                              >
                                <Text style={[styles.unitOptionText, selected && styles.unitOptionTextSelected]}>
                                  {unit}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      ) : null}
                    </View>
                  </View>
                  <View style={styles.fieldPair}>
                    <Field label="Quantity on hand *" value={form.quantity} onChangeText={(quantity) => setForm({ ...form, quantity })} keyboardType="decimal-pad" />
                    <Field label="Minimum stock *" value={form.minimumStock} onChangeText={(minimumStock) => setForm({ ...form, minimumStock })} keyboardType="decimal-pad" />
                  </View>
                  <Field label="Cost per unit (₱) *" value={form.unitCost} onChangeText={(unitCost) => setForm({ ...form, unitCost })} keyboardType="decimal-pad" />
                </>
              )}

              {error ? <Feedback text={error} danger /> : null}
              <View style={styles.modalActions}>
                <SmallButton
                  label="Cancel"
                  onPress={() => {
                    setItemModal(false);
                    setUnitDropdownOpen(false);
                    setMovement(null);
                    setError(null);
                  }}
                />
                <Button
                  label={movement ? (movement.type === 'in' ? 'Receive stock' : 'Record usage') : editingItem ? 'Save changes' : 'Add item'}
                  onPress={() => void (movement ? saveMovement() : saveItem())}
                  busy={busy}
                />
              </View>
            </View>
          </ScrollView>
          </View>
        ) : null}
      </Modal>
    </View>
  );
}

function openMovement(
  item: InventoryItem,
  type: 'in' | 'out',
  setMovement: (value: MovementForm) => void,
  setQuantity: (value: string) => void,
  setError: (value: string | null) => void,
) {
  setMovement({ item, type });
  setQuantity('1');
  setError(null);
}

function formatQuantity(quantity: number) {
  return Number.isInteger(quantity) ? quantity.toLocaleString() : quantity.toLocaleString(undefined, { maximumFractionDigits: 3 });
}

function formatUpdatedAt(value: string) {
  const timestamp = Date.parse(value);
  return Number.isNaN(timestamp)
    ? '—'
    : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(timestamp);
}

function csvTextCell(value: string) {
  const safeValue = /^[\s]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replace(/"/g, '""')}"`;
}

function createInventoryCsv(items: InventoryItem[]) {
  const headers = [
    'Item',
    'Category',
    'Unit',
    'Quantity',
    'Minimum Stock',
    'Unit Cost',
    'Stock Value',
    'Status',
    'Last Updated',
  ];
  const rows = items.map((item) => [
    csvTextCell(item.name),
    csvTextCell(item.category),
    csvTextCell(item.unit),
    String(item.quantity),
    String(item.minimumStock),
    String(item.unitCost),
    String(item.stockValue),
    csvTextCell(item.status),
    csvTextCell(item.updatedAt),
  ]);
  return [headers.map(csvTextCell).join(','), ...rows.map((row) => row.join(','))].join('\r\n');
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createInventoryPrintHtml(items: InventoryItem[], currency: Intl.NumberFormat) {
  const headers = ['Item', 'Category', 'Quantity', 'Minimum stock', 'Unit cost', 'Stock value', 'Status', 'Last updated'];
  const rows = items.map((item) => `
    <tr>
      <td><strong>${escapeHtml(item.name)}</strong></td>
      <td>${escapeHtml(item.category)} · ${escapeHtml(item.unit)}</td>
      <td>${escapeHtml(`${formatQuantity(item.quantity)} ${item.unit}`)}</td>
      <td>${escapeHtml(`${formatQuantity(item.minimumStock)} ${item.unit}`)}</td>
      <td>${escapeHtml(currency.format(item.unitCost))}</td>
      <td>${escapeHtml(currency.format(item.stockValue))}</td>
      <td>${escapeHtml(item.status.replace(/-/g, ' '))}</td>
      <td>${escapeHtml(formatUpdatedAt(item.updatedAt))}</td>
    </tr>`).join('');
  return `<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>StockMate inventory</title>
        <style>
          @page { size: landscape; margin: 14mm; }
          body { color: #24211f; font: 12px Arial, sans-serif; }
          h1 { margin: 0 0 6px; font-size: 24px; }
          p { margin: 0 0 20px; color: #716961; }
          table { width: 100%; border-collapse: collapse; }
          th { padding: 10px 8px; background: #f3e7d8; color: #8d4b28; text-align: left; }
          td { padding: 9px 8px; border-bottom: 1px solid #e8dfd5; vertical-align: top; }
          tbody tr:nth-child(even) { background: #fcf8f2; }
        </style>
      </head>
      <body>
        <h1>StockMate inventory</h1>
        <p>${items.length} item${items.length === 1 ? '' : 's'} · ${escapeHtml(new Date().toLocaleString())}</p>
        <table>
          <thead><tr>${headers.map((header) => `<th>${escapeHtml(header)}</th>`).join('')}</tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </body>
    </html>`;
}

function MetricCard({
  basis,
  label,
  value,
  detail,
  icon: Icon,
  accent,
}: {
  basis: string;
  label: string;
  value: string;
  detail: string;
  icon: LucideIcon;
  accent: 'dirty' | 'yellow' | 'orange' | 'ink';
}) {
  const { palette } = useAppTheme();
  const styles = createStyles(palette);
  return (
    <View style={[styles.metricCard, styles[`metricSurface_${accent}`], { flexBasis: basis }]}>
      <View pointerEvents="none" style={[styles.metricOrb, styles[`metricOrb_${accent}`]]} />
      <View pointerEvents="none" style={styles.metricSheen} />
      <View style={styles.metricTop}>
        <Text style={styles.metricLabel}>{label}</Text>
        <View style={[styles.metricIcon, styles[`metricIcon_${accent}`]]}>
          <Icon size={16} color={metricIconColor(accent, palette)} strokeWidth={1.9} />
        </View>
      </View>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricDetail}>{detail}</Text>
    </View>
  );
}

function metricIconColor(accent: 'dirty' | 'yellow' | 'orange' | 'ink', palette: ThemeColors) {
  if (accent === 'yellow') return palette.statusInText;
  if (accent === 'orange') return palette.pumpkinOrange;
  if (accent === 'ink') return palette.ink;
  return palette.dirtyOrange;
}

function TableCell({
  label,
  unit,
  width,
  header = false,
  strong = false,
  onPress,
  selected = false,
}: {
  label: string;
  unit?: string;
  width: number;
  header?: boolean;
  strong?: boolean;
  onPress?: () => void;
  selected?: boolean;
}) {
  const { palette } = useAppTheme();
  const styles = createStyles(palette);
  return (
    <View style={[styles.cell, { width, flexGrow: width }]}>
      {header && onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Sort by ${label.toLowerCase()}`}
          accessibilityState={{ selected }}
          onPress={onPress}
          style={({ pressed }) => [styles.sortHeaderButton, pressed && styles.sortHeaderPressed]}
        >
          <Text style={[styles.tableHeaderText, selected && styles.tableHeaderTextSelected]}>{label}</Text>
          <ArrowUpDown
            size={13}
            color={selected ? palette.dirtyOrange : palette.muted}
            strokeWidth={2}
          />
        </Pressable>
      ) : unit && !header ? (
        <Text style={styles.cellText}>
          <Text style={strong && styles.cellStrong}>{label}</Text>
          <Text style={styles.cellUnit}> {unit}</Text>
        </Text>
      ) : (
        <Text style={[header ? styles.tableHeaderText : styles.cellText, strong && styles.cellStrong]}>
          {label}
        </Text>
      )}
    </View>
  );
}

function MobileItemValue({ label, value }: { label: string; value: string }) {
  const { palette } = useAppTheme();
  const styles = createStyles(palette);
  return (
    <View style={styles.mobileItemValue}>
      <Text style={styles.mobileItemValueLabel}>{label}</Text>
      <Text numberOfLines={1} style={styles.mobileItemValueText}>{value}</Text>
    </View>
  );
}

function ToolbarButton({
  icon: Icon,
  label,
  onPress,
  busy = false,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  busy?: boolean;
}) {
  const { palette } = useAppTheme();
  const styles = createStyles(palette);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.toolbarButton, pressed && styles.smallButtonPressed]}
    >
      {busy ? (
        <LoadingAnimation size={16} />
      ) : (
        <>
          <Icon size={16} color={palette.dirtyOrange} strokeWidth={2} />
          <Text style={styles.toolbarButtonText}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

function StatusBadge({ status }: { status: InventoryStatus }) {
  const { palette } = useAppTheme();
  const styles = createStyles(palette);
  return (
    <View
      style={[
        styles.statusBadge,
        status === 'in-stock'
          ? styles.statusIn
          : status === 'low-stock'
            ? styles.statusLow
            : styles.statusOut,
      ]}
    >
      <Text
        style={[
          styles.statusText,
          status === 'in-stock'
            ? styles.statusTextIn
            : status === 'low-stock'
              ? styles.statusTextLow
              : styles.statusTextOut,
        ]}
      >
        {status === 'in-stock' ? 'In stock' : status === 'low-stock' ? 'Low stock' : 'Out of stock'}
      </Text>
    </View>
  );
}

function SmallButton({
  label,
  onPress,
  variant,
}: {
  label: string;
  onPress: () => void;
  variant?: 'in' | 'out';
}) {
  const { palette } = useAppTheme();
  const styles = createStyles(palette);
  const variantStyle = variant === 'in'
    ? styles.smallButtonIn
    : variant === 'out'
      ? styles.smallButtonOut
      : null;
  const textStyle = variant === 'in'
    ? styles.smallButtonTextIn
    : variant === 'out'
      ? styles.smallButtonTextOut
      : null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={variant === 'in' ? 'Add stock' : variant === 'out' ? 'Remove stock' : label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.smallButton,
        variantStyle,
        pressed && (variant ? styles.movementButtonPressed : styles.smallButtonPressed),
      ]}
    >
      <Text style={[styles.smallButtonText, textStyle]}>{label}</Text>
    </Pressable>
  );
}

function Button({
  label,
  onPress,
  busy = false,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
}) {
  const { palette } = useAppTheme();
  const styles = createStyles(palette);
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.primaryButton, pressed && styles.primaryButtonPressed]}
    >
      {busy ? <LoadingAnimation size={20} /> : <Text style={styles.primaryButtonText}>{label}</Text>}
    </Pressable>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  keyboardType?: 'default' | 'decimal-pad';
}) {
  const { palette } = useAppTheme();
  const styles = createStyles(palette);
  return (
    <View style={styles.modalField}>
      <Text style={styles.modalFieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        keyboardType={keyboardType}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={palette.muted}
        style={styles.modalInput}
        value={value}
      />
    </View>
  );
}

function Feedback({ text, danger = false }: { text: string; danger?: boolean }) {
  const { palette } = useAppTheme();
  const styles = createStyles(palette);
  return (
    <Text accessibilityRole="alert" style={[styles.feedback, danger ? styles.feedbackDanger : null]}>
      {text}
    </Text>
  );
}

function createStyles(palette: ThemeColors) {
  return StyleSheet.create({
  page: { gap: 22 },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headingRowNarrow: { flexDirection: 'column', alignItems: 'stretch' },
  headingCopy: { flex: 1 },
  headingAction: { alignItems: 'flex-end' },
  headingActionNarrow: { alignItems: 'flex-end' },
  overline: { color: palette.dirtyOrange, fontSize: 9, letterSpacing: 1.8, fontFamily: fontFamilies.semiBold, marginBottom: 8 },
  title: { color: palette.ink, fontSize: 31, letterSpacing: -1.1, fontFamily: fontFamilies.bold },
  subtitle: { color: palette.muted, fontSize: 13, fontFamily: fontFamilies.regular, marginTop: 7 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  metricCard: {
    flexGrow: 1,
    minWidth: 0,
    padding: 20,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: palette.line,
    backgroundColor: palette.glassSurface,
    shadowColor: palette.ink,
    shadowOpacity: 0.12,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 5,
  },
  metricSurface_dirty: { borderBottomWidth: 3, borderBottomColor: palette.pumpkinOrange },
  metricSurface_yellow: { borderBottomWidth: 3, borderBottomColor: palette.burntYellow },
  metricSurface_orange: { borderBottomWidth: 3, borderBottomColor: palette.dirtyOrange },
  metricSurface_ink: { borderBottomWidth: 3, borderBottomColor: palette.ink },
  metricOrb: { position: 'absolute', top: 10, right: 10, width: 58, height: 58, borderRadius: 29, borderWidth: 1, borderColor: palette.glassEdge, opacity: 0.42 },
  metricOrb_dirty: { backgroundColor: palette.orangeSoft },
  metricOrb_yellow: { backgroundColor: palette.yellowSoft },
  metricOrb_orange: { backgroundColor: palette.accentSoft },
  metricOrb_ink: { backgroundColor: palette.surfaceSubtle },
  metricSheen: { position: 'absolute', top: 1, left: 18, right: 18, height: 1, borderRadius: 1, backgroundColor: palette.glassHighlight },
  metricTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  metricLabel: { color: palette.muted, fontSize: 13, fontFamily: fontFamilies.medium },
  metricIcon: { width: 37, height: 37, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  metricIcon_dirty: { backgroundColor: palette.orangeSoft },
  metricIcon_yellow: { backgroundColor: palette.yellowSoft },
  metricIcon_orange: { backgroundColor: palette.orangeSoft },
  metricIcon_ink: { backgroundColor: palette.boneWhite },
  metricValue: { color: palette.ink, fontSize: 29, letterSpacing: -0.8, fontFamily: fontFamilies.bold, marginTop: 15 },
  metricDetail: { color: palette.muted, fontSize: 11, fontFamily: fontFamilies.regular, marginTop: 5 },
  cardTitle: { color: palette.ink, fontSize: 17, letterSpacing: -0.3, fontFamily: fontFamilies.semiBold },
  cardHint: { color: palette.muted, fontSize: 12, fontFamily: fontFamilies.regular, marginTop: 4 },
  inventoryCard: { width: '100%', minWidth: 0, backgroundColor: palette.glassSurface, borderRadius: 28, borderWidth: 1, borderColor: palette.glassEdge, overflow: 'hidden', shadowColor: palette.ink, shadowOpacity: 0.14, shadowRadius: 28, shadowOffset: { width: 0, height: 12 }, elevation: 6 },
  listHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 22, backgroundColor: palette.glassSurface },
  listHeadingNarrow: { flexDirection: 'column', alignItems: 'stretch', gap: 12 },
  listHeadingActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  listHeadingActionsNarrow: { justifyContent: 'flex-end' },
  filters: { gap: 12, paddingHorizontal: 22, paddingBottom: 18 },
  filtersNarrow: { paddingHorizontal: 16 },
  search: { height: 52, borderRadius: 17, borderWidth: 1, borderColor: palette.line, paddingHorizontal: 17, backgroundColor: palette.surfaceSubtle, color: palette.ink, fontSize: Platform.OS === 'web' ? 16 : 13, fontFamily: fontFamilies.regular },
  statusFilters: { gap: 7, alignItems: 'center' },
  statusFiltersWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  statusFilter: { paddingHorizontal: 15, paddingVertical: 11, borderRadius: 99, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surfaceSubtle },
  statusFilterSelected: { borderColor: palette.pumpkinOrange, backgroundColor: palette.accentSoft, transform: [{ scale: 1.02 }] },
  statusFilterText: { color: palette.muted, fontSize: 11, fontFamily: fontFamilies.medium },
  statusFilterTextSelected: { color: palette.dirtyOrange, fontFamily: fontFamilies.semiBold },
  loading: { minHeight: 170, justifyContent: 'center', alignItems: 'center', gap: 9 },
  loadingText: { color: palette.muted, fontSize: 11, fontFamily: fontFamilies.regular },
  empty: { minHeight: 210, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyIcon: { fontSize: 28, marginBottom: 8 },
  emptyTitle: { color: palette.ink, fontSize: 18, fontFamily: fontFamilies.semiBold },
  emptyHint: { maxWidth: 320, color: palette.muted, textAlign: 'center', fontSize: 13, lineHeight: 20, fontFamily: fontFamilies.regular, marginTop: 5, marginBottom: 14 },
  mobileInventoryList: { gap: 12, paddingHorizontal: 16, paddingBottom: 18 },
  mobileSortButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 14, borderRadius: 15, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.glassSurface },
  mobileSortText: { flex: 1, color: palette.ink, fontSize: 12, fontFamily: fontFamilies.semiBold },
  mobileItemCard: { gap: 12, padding: 14, borderRadius: 20, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.glassSurface },
  mobileItemHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mobileItemValues: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  mobileItemValue: { flexGrow: 1, flexBasis: '44%', minWidth: 105, gap: 3, paddingHorizontal: 11, paddingVertical: 9, borderRadius: 13, backgroundColor: palette.surfaceSubtle },
  mobileItemValueLabel: { color: palette.muted, fontSize: 9, letterSpacing: 0.8, fontFamily: fontFamilies.semiBold },
  mobileItemValueText: { color: palette.ink, fontSize: 13, fontFamily: fontFamilies.semiBold },
  mobileItemFooter: { gap: 9 },
  mobileUpdated: { color: palette.muted, fontSize: 10, fontFamily: fontFamilies.regular },
  mobileItemActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tableScrollContent: { flexGrow: 1 },
  table: { width: '100%', minWidth: 1128, paddingHorizontal: 12, paddingBottom: 8 },
  tableRow: { width: '100%', minHeight: 74, flexDirection: 'row', alignItems: 'center', marginTop: 8, borderWidth: 1, borderColor: palette.glassEdge, borderRadius: 18, backgroundColor: palette.glassSurface },
  tableRowAlternate: { backgroundColor: palette.surfaceSubtle },
  tableHeader: { position: 'relative', minHeight: 60, marginTop: 0, borderRadius: 17, backgroundColor: palette.accentSoft, overflow: 'hidden' },
  tableHeaderSheen: { position: 'absolute', top: 1, left: 18, right: 18, height: 1, borderRadius: 1, backgroundColor: palette.glassHighlight, zIndex: 1 },
  cell: { minHeight: 68, justifyContent: 'center', paddingHorizontal: 9 },
  tableHeaderText: { color: palette.dirtyOrange, fontSize: 9, letterSpacing: 1, fontFamily: fontFamilies.semiBold },
  tableHeaderTextSelected: { color: palette.pumpkinOrange },
  sortHeaderButton: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 5 },
  sortHeaderPressed: { opacity: 0.7 },
  cellText: { color: palette.ink, fontSize: 13, fontFamily: fontFamilies.regular },
  cellStrong: { color: palette.ink, fontFamily: fontFamilies.semiBold },
  cellUnit: { color: palette.muted, fontSize: 11, fontFamily: fontFamilies.regular },
  itemCell: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 10 },
  itemMark: { width: 38, height: 38, flexShrink: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.orangeSoft, shadowColor: palette.dirtyOrange, shadowOpacity: 0.14, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  itemCopy: { flex: 1, minWidth: 0 },
  itemName: { color: palette.ink, fontSize: 14, fontFamily: fontFamilies.semiBold },
  itemSub: { color: palette.muted, fontSize: 12, fontFamily: fontFamilies.regular, marginTop: 4 },
  statusBadge: { alignSelf: 'flex-start', borderRadius: 99, paddingHorizontal: 11, paddingVertical: 7 },
  statusIn: { backgroundColor: palette.statusInBackground },
  statusLow: { backgroundColor: palette.statusLowBackground },
  statusOut: { backgroundColor: palette.statusOutBackground },
  statusText: { fontSize: 10, fontFamily: fontFamilies.semiBold },
  statusTextIn: { color: palette.statusInText },
  statusTextLow: { color: palette.statusLowText },
  statusTextOut: { color: palette.statusOutText },
  actionCell: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  smallButton: { minHeight: 42, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 13, borderRadius: 14, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.paper },
  smallButtonIn: { width: 44, height: 44, paddingHorizontal: 0, borderWidth: 0, backgroundColor: '#009A00' },
  smallButtonOut: { width: 44, height: 44, paddingHorizontal: 0, borderWidth: 0, backgroundColor: '#CC0000' },
  smallButtonPressed: { backgroundColor: palette.accentSoft, transform: [{ scale: 0.97 }] },
  movementButtonPressed: { opacity: 0.82, transform: [{ scale: 0.97 }] },
  smallButtonText: { color: palette.dirtyOrange, fontSize: 12, fontFamily: fontFamilies.semiBold },
  smallButtonTextIn: { color: '#fff', fontSize: 25, lineHeight: 30, fontFamily: fontFamilies.bold },
  smallButtonTextOut: { color: '#fff', fontSize: 25, lineHeight: 30, fontFamily: fontFamilies.bold },
  primaryButton: { minHeight: 52, paddingHorizontal: 22, justifyContent: 'center', alignItems: 'center', borderRadius: 17, borderWidth: 1, borderColor: palette.glassEdge, borderBottomWidth: 3, borderBottomColor: palette.dirtyOrange, backgroundColor: palette.pumpkinOrange, shadowColor: palette.dirtyOrange, shadowOpacity: 0.34, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 6 },
  primaryButtonPressed: { opacity: 0.9, transform: [{ scale: 0.985 }] },
  primaryButtonText: { color: '#fff', fontSize: 14, fontFamily: fontFamilies.semiBold },
  toolbarButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 15, borderRadius: 16, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.glassSurface, shadowColor: palette.ink, shadowOpacity: 0.08, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 2 },
  toolbarButtonText: { color: palette.ink, fontSize: 12, fontFamily: fontFamilies.semiBold },
  fullscreenPanel: { flex: 1, width: '100%', minWidth: 0, overflow: 'hidden', paddingHorizontal: 18, paddingTop: 12, backgroundColor: palette.background },
  fullscreenHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14 },
  fullscreenHeadingCopy: { flex: 1 },
  fullscreenTitle: { color: palette.ink, fontSize: 27, letterSpacing: -0.8, fontFamily: fontFamilies.bold },
  closeButton: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 16, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.glassSurface },
  fullscreenActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 9, marginBottom: 12 },
  fullscreenTable: { flex: 1, minHeight: 0, minWidth: 0 },
  fullscreenTableContent: { flexGrow: 1, width: '100%', paddingBottom: 18 },
  sortMenuCard: { width: '100%', maxWidth: 430, alignSelf: 'center', padding: 18, borderRadius: 26, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.glassSurface, shadowColor: palette.ink, shadowOpacity: 0.2, shadowRadius: 40, shadowOffset: { width: 0, height: 18 }, elevation: 16 },
  sortMenuEyebrow: { color: palette.dirtyOrange, fontSize: 9, letterSpacing: 1.7, fontFamily: fontFamilies.semiBold },
  sortMenuTitle: { color: palette.ink, fontSize: 21, fontFamily: fontFamilies.bold, marginTop: 4, marginBottom: 10 },
  sortColumnPicker: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 10 },
  sortColumnOption: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 12, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surfaceSubtle },
  sortColumnOptionSelected: { borderColor: palette.pumpkinOrange, backgroundColor: palette.accentSoft },
  sortColumnText: { color: palette.muted, fontSize: 11, fontFamily: fontFamilies.medium },
  sortColumnTextSelected: { color: palette.dirtyOrange, fontFamily: fontFamilies.semiBold },
  sortOption: { minHeight: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingHorizontal: 12, borderRadius: 15 },
  sortOptionSelected: { backgroundColor: palette.accentSoft },
  sortOptionCopy: { flex: 1 },
  sortOptionLabel: { color: palette.ink, fontSize: 13, fontFamily: fontFamilies.semiBold },
  sortOptionLabelSelected: { color: palette.dirtyOrange },
  sortOptionDetail: { color: palette.muted, fontSize: 11, fontFamily: fontFamilies.regular, marginTop: 3 },
  modalBackdrop: { flex: 1, justifyContent: 'center', backgroundColor: palette.overlay, padding: 16 },
  modalScroll: { flexGrow: 1, justifyContent: 'center' },
  modalCard: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 24, borderRadius: 28, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.glassSurface, shadowColor: palette.ink, shadowOpacity: 0.2, shadowRadius: 40, shadowOffset: { width: 0, height: 18 }, elevation: 16 },
  modalTitle: { color: palette.ink, fontSize: 22, fontFamily: fontFamilies.bold },
  modalSubtitle: { color: palette.muted, fontSize: 12, lineHeight: 19, fontFamily: fontFamilies.regular, marginTop: 4, marginBottom: 18 },
  modalField: { flex: 1, minWidth: 0, marginBottom: 12 },
  modalFieldLabel: { color: palette.ink, fontSize: 11, fontFamily: fontFamilies.semiBold, marginBottom: 6 },
  modalInput: { minHeight: 52, borderWidth: 1, borderColor: palette.line, borderRadius: 15, paddingHorizontal: 15, color: palette.ink, backgroundColor: palette.surfaceSubtle, fontSize: Platform.OS === 'web' ? 16 : 13, fontFamily: fontFamilies.regular },
  unitSelector: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, borderWidth: 1, borderColor: palette.line, borderRadius: 10, paddingHorizontal: 13, backgroundColor: palette.paper },
  unitSelectorText: { color: palette.ink, fontSize: 13, fontFamily: fontFamilies.regular },
  unitPlaceholder: { color: palette.muted },
  unitOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 7, padding: 8, borderWidth: 1, borderColor: palette.line, borderRadius: 10, backgroundColor: palette.surfaceSubtle },
  unitOption: { minWidth: 52, minHeight: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 11, borderRadius: 8, backgroundColor: palette.paper },
  unitOptionSelected: { backgroundColor: palette.accentSoft, borderWidth: 1, borderColor: palette.pumpkinOrange },
  unitOptionText: { color: palette.muted, fontSize: 12, fontFamily: fontFamilies.medium },
  unitOptionTextSelected: { color: palette.dirtyOrange, fontFamily: fontFamilies.semiBold },
  fieldPair: { flexDirection: 'row', gap: 10 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 8, marginTop: 8 },
  feedback: { color: palette.dirtyOrange, fontSize: 12, fontFamily: fontFamilies.medium, marginBottom: 10 },
  feedbackDanger: { color: palette.danger },
  });
}
