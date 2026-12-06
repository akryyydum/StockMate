import { useCallback, useEffect, useMemo, useState } from 'react';
import type { LucideIcon } from 'lucide-react-native';
import Activity from 'lucide-react-native/icons/activity';
import ArrowLeftRight from 'lucide-react-native/icons/arrow-left-right';
import ArrowDownToLine from 'lucide-react-native/icons/arrow-down-to-line';
import ArrowUpFromLine from 'lucide-react-native/icons/arrow-up-from-line';
import BadgeCheck from 'lucide-react-native/icons/badge-check';
import Boxes from 'lucide-react-native/icons/boxes';
import CircleDollarSign from 'lucide-react-native/icons/circle-dollar-sign';
import LogIn from 'lucide-react-native/icons/log-in';
import PackagePlus from 'lucide-react-native/icons/package-plus';
import Pencil from 'lucide-react-native/icons/pencil';
import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import UserPlus from 'lucide-react-native/icons/user-plus';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import List from 'lucide-react-native/icons/list';
import X from 'lucide-react-native/icons/x';
import {
  Pressable,
  ScrollView,
  Modal,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  authApi,
  ActivityPage,
  DashboardActivity,
  DashboardOverview,
  LowStockItem,
} from '../auth/authApi';
import { useAppTheme } from '../ThemeProvider';
import { fontFamilies, ThemeColors } from '../theme';
import { createCurrencyFormatter, type CurrencyCode } from '../utils/currency';
import { LoadingAnimation } from './LoadingAnimation';

type Props = {
  accessToken: string;
  currencyCode: CurrencyCode;
  userName: string;
  onLowStockChange: (items: LowStockItem[]) => void;
};

export function Dashboard({ accessToken, currencyCode, userName, onLowStockChange }: Props) {
  const { palette } = useAppTheme();
  const { width } = useWindowDimensions();
  const isNarrow = width < 600;
  const metricBasis = width >= 1250 ? '15%' : width >= 760 ? '30%' : '47%';
  const styles = createStyles(palette);
  const currency = useMemo(() => createCurrencyFormatter(currencyCode), [currencyCode]);
  const [data, setData] = useState<DashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activityModalVisible, setActivityModalVisible] = useState(false);
  const [activityPage, setActivityPage] = useState<ActivityPage | null>(null);
  const [activityPageLoading, setActivityPageLoading] = useState(false);
  const [activityPageError, setActivityPageError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setError(null);
    try {
      const dashboard = await authApi.dashboard(accessToken);
      const lowStockItems = dashboard.lowStockItems
        ?? (await authApi.inventory(accessToken)).items.filter((item) => item.status === 'low-stock');
      setData(dashboard);
      onLowStockChange(lowStockItems);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, onLowStockChange]);

  const loadActivities = useCallback(async (page: number) => {
    setActivityPageLoading(true);
    setActivityPageError(null);
    try {
      setActivityPage(await authApi.activities(accessToken, page));
    } catch (loadError) {
      setActivityPageError(
        loadError instanceof Error ? loadError.message : 'Unable to load activity history.',
      );
    } finally {
      setActivityPageLoading(false);
    }
  }, [accessToken]);

  useEffect(() => {
    const timeout = setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => clearTimeout(timeout);
  }, [loadDashboard]);

  const summary = data?.summary;
  const total = summary
    ? summary.inStockItems + summary.lowStockItems + summary.outOfStockItems
    : 0;
  const movementMaximum = Math.max(
    1,
    ...(data?.dailyMovements ?? []).map((day) => day.incoming + day.outgoing),
  );
  const hasMovements = (data?.dailyMovements ?? []).some(
    (day) => day.incoming + day.outgoing > 0,
  );
  const today = new Date();
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long' }).format(today);
  const calendarDate = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(today);

  return (
    <View style={styles.page}>
      <View style={[styles.headingRow, isNarrow && styles.headingRowNarrow]}>
        <View style={styles.headingCopy}>
          <Text style={styles.overline}>YOUR DAILY INVENTORY OVERVIEW</Text>
          <Text
            accessibilityLabel={`${weekday}, ${calendarDate}`}
            style={[styles.dateTitle, isNarrow && styles.dateTitleNarrow]}
          >
            <Text style={[styles.dateWeekday, isNarrow && styles.dateWeekdayNarrow]}>
              {weekday}
            </Text>
            {`, ${calendarDate}`}
          </Text>
          <Text style={styles.subtitle}>
            Here&apos;s what your inventory looks like today, {userName}.
          </Text>
        </View>
        <View style={[styles.headingActions, isNarrow && styles.headingActionsNarrow]}>
          <Pressable
            accessibilityRole="button"
            disabled={loading}
            onPress={() => void loadDashboard()}
            style={({ pressed }) => [styles.refreshButton, pressed && styles.pressed]}
          >
            {loading
              ? <LoadingAnimation size={18} />
              : (
                <View style={styles.refreshContent}>
                  <RefreshCw size={13} color={palette.paper} strokeWidth={1.9} />
                  <Text style={styles.refreshText}>Refresh</Text>
                </View>
              )}
          </Pressable>
        </View>
      </View>

      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {!data && loading ? (
        <View style={styles.loading}>
          <LoadingAnimation label="Loading dashboard" size={40} />
        </View>
      ) : null}

      {summary ? (
        <>
          <View style={styles.metrics}>
            <Metric basis={metricBasis} label="Stock value" value={currency.format(summary.stockValue)} hint="Current value at cost" accent="orange" icon={CircleDollarSign} />
            <Metric basis={metricBasis} label="Total items" value={String(summary.totalItems)} hint={`${summary.newItemsThisWeek} added this week`} accent="yellow" icon={Boxes} />
            <Metric basis={metricBasis} label="Stock movements today" value={String(summary.movementsToday)} hint={`${summary.stockInsToday} in · ${summary.stockOutsToday} out`} accent="neutral" icon={ArrowLeftRight} />
            <Metric basis={metricBasis} label="In stock" value={String(summary.inStockItems)} hint={`${total ? Math.round((summary.inStockItems / total) * 100) : 0}% of tracked items`} accent="warning" icon={BadgeCheck} />
          </View>

          <View style={styles.movementCard}>
            <View pointerEvents="none" style={styles.movementOrb} />
            <View pointerEvents="none" style={styles.movementSheen} />
            <View style={[styles.activityHeader, isNarrow && styles.activityHeaderNarrow]}>
              <View>
                <Text style={styles.cardTitle}>Stock movement</Text>
                <Text style={styles.cardHint}>Incoming and outgoing movements · last 7 days</Text>
              </View>
              <View style={styles.legend}>
                <LegendItem label="In" color={palette.burntYellow} />
                <LegendItem label="Out" color={palette.pumpkinOrange} />
              </View>
            </View>
            <View style={styles.chart}>
              {data.dailyMovements.map((day) => {
                const totalForDay = day.incoming + day.outgoing;
                const height = totalForDay === 0
                  ? 0
                  : Math.max(5, (totalForDay / movementMaximum) * 92);
                const incomingHeight = totalForDay === 0 ? 0 : (day.incoming / totalForDay) * height;
                const outgoingHeight = height - incomingHeight;
                return (
                  <View key={day.date} style={styles.chartDay}>
                    <Text numberOfLines={1} style={styles.chartCount}>{totalForDay || ''}</Text>
                    <View style={styles.barTrack}>
                      {outgoingHeight > 0 ? <View style={[styles.barOutgoing, { height: outgoingHeight }]} /> : null}
                      {incomingHeight > 0 ? <View style={[styles.barIncoming, { height: incomingHeight }]} /> : null}
                    </View>
                    <Text numberOfLines={1} style={styles.chartLabel}>{day.label}</Text>
                  </View>
                );
              })}
            </View>
            {!hasMovements ? <Text style={styles.chartEmpty}>No stock movements recorded this week.</Text> : null}
          </View>

          <View style={styles.contentGrid}>
            <View style={[styles.statusCard, isNarrow && styles.statusCardNarrow]}>
              <View style={styles.sectionTitle}>
                <Activity size={16} color={palette.dirtyOrange} strokeWidth={1.9} />
                <Text style={styles.cardTitle}>Inventory health</Text>
              </View>
              <Text style={styles.cardHint}>Stock levels compared with minimum thresholds.</Text>
              <StatusRow label="In stock" value={summary.inStockItems} total={total} background={palette.statusInBackground} color={palette.statusInText} />
              <StatusRow label="Low stock" value={summary.lowStockItems} total={total} background={palette.statusLowBackground} color={palette.statusLowText} />
              <StatusRow label="Out of stock" value={summary.outOfStockItems} total={total} background={palette.statusOutBackground} color={palette.statusOutText} />
            </View>
            <View style={[styles.activityCard, isNarrow && styles.activityCardNarrow]}>
              <View style={[styles.activityHeader, isNarrow && styles.activityHeaderWrap]}>
                <View>
                  <View style={styles.sectionTitle}>
                    <Activity size={16} color={palette.dirtyOrange} strokeWidth={1.9} />
                    <Text style={styles.cardTitle}>Recent activity</Text>
                  </View>
                  <Text style={styles.cardHint}>Latest sign-ins and inventory changes.</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setActivityModalVisible(true);
                    void loadActivities(1);
                  }}
                  style={({ pressed }) => [styles.viewAllButton, pressed && styles.pressed]}
                >
                  <List size={13} color={palette.dirtyOrange} strokeWidth={1.9} />
                  <Text style={styles.viewAllText}>View all</Text>
                </Pressable>
              </View>
              {data.activities.length ? (
                data.activities.slice(0, 2).map((activity) => (
                  <ActivityRow key={activity.id} activity={activity} compactTime={isNarrow} />
                ))
              ) : (
                <Text style={styles.emptyText}>No activity recorded yet.</Text>
              )}
              {data.activityTotal > data.activities.length ? (
                <Text style={styles.activityCount}>
                  Showing {data.activities.length} of {data.activityTotal} events
                </Text>
              ) : null}
            </View>
          </View>
        </>
      ) : !loading && !error ? (
        <Text style={styles.emptyText}>Dashboard data is not available.</Text>
      ) : null}

      <Modal
        animationType="fade"
        onRequestClose={() => setActivityModalVisible(false)}
        transparent
        visible={activityModalVisible}
      >
        <View style={styles.activityModalBackdrop}>
          <View style={styles.activityModal}>
            <View style={styles.activityModalHeader}>
              <View>
                <Text style={styles.activityModalTitle}>Activity history</Text>
                <Text style={styles.activityModalHint}>
                  {activityPage ? `${activityPage.total} events, grouped by day` : 'Recent account activity'}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close activity history"
                onPress={() => setActivityModalVisible(false)}
                style={styles.closeActivityButton}
              >
                <X size={18} color={palette.muted} strokeWidth={1.9} />
              </Pressable>
            </View>

            {activityPageError ? (
              <Text accessibilityRole="alert" style={styles.error}>{activityPageError}</Text>
            ) : null}
            {activityPageLoading ? (
              <View style={styles.activityModalLoading}>
                <LoadingAnimation label="Loading activity" size={34} />
              </View>
            ) : activityPage?.activities.length ? (
              <ScrollView
                style={styles.activityModalScroll}
                contentContainerStyle={styles.activityModalContent}
              >
                {groupActivitiesByDay(activityPage.activities).map((group) => (
                  <View key={group.key} style={styles.activityDayGroup}>
                    <Text style={styles.activityDayHeading}>{group.label}</Text>
                    {group.activities.map((activity) => (
                      <ActivityRow key={activity.id} activity={activity} compactTime />
                    ))}
                  </View>
                ))}
              </ScrollView>
            ) : activityPageError ? null : (
              <Text style={styles.emptyText}>No activity recorded yet.</Text>
            )}

            <View style={styles.activityPagination}>
              <Pressable
                accessibilityRole="button"
                disabled={!activityPage || activityPage.page <= 1 || activityPageLoading}
                onPress={() => activityPage && void loadActivities(activityPage.page - 1)}
                style={({ pressed }) => [
                  styles.paginationButton,
                  (!activityPage || activityPage.page <= 1 || activityPageLoading) && styles.paginationDisabled,
                  pressed && styles.pressed,
                ]}
              >
                <ChevronLeft size={15} color={palette.ink} strokeWidth={1.9} />
                <Text style={styles.paginationText}>Previous</Text>
              </Pressable>
              <Text style={styles.paginationStatus}>
                Page {activityPage?.page ?? 1} of {Math.max(activityPage?.totalPages ?? 0, 1)}
              </Text>
              <Pressable
                accessibilityRole="button"
                disabled={!activityPage || activityPage.page >= activityPage.totalPages || activityPageLoading}
                onPress={() => activityPage && void loadActivities(activityPage.page + 1)}
                style={({ pressed }) => [
                  styles.paginationButton,
                  (!activityPage || activityPage.page >= activityPage.totalPages || activityPageLoading) && styles.paginationDisabled,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.paginationText}>Next</Text>
                <ChevronRight size={15} color={palette.ink} strokeWidth={1.9} />
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function groupActivitiesByDay(activities: DashboardActivity[]) {
  const groups = new Map<string, { key: string; label: string; activities: DashboardActivity[] }>();
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const dateKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

  for (const activity of activities) {
    const date = new Date(activity.createdAt);
    const key = Number.isNaN(date.getTime()) ? 'unknown' : dateKey(date);
    if (!groups.has(key)) {
      const label = key === 'unknown'
        ? 'Unknown date'
        : key === dateKey(today)
          ? 'Today'
          : key === dateKey(yesterday)
            ? 'Yesterday'
            : date.toLocaleDateString(undefined, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
              year: 'numeric',
            });
      groups.set(key, { key, label, activities: [] });
    }
    groups.get(key)?.activities.push(activity);
  }
  return [...groups.values()];
}

function LegendItem({ label, color }: { label: string; color: string }) {
  const { palette } = useAppTheme();
  const styles = createStyles(palette);
  return (
    <View style={styles.legendItem}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

function Metric({
  basis,
  label,
  value,
  hint,
  accent,
  icon: Icon,
}: {
  basis: string;
  label: string;
  value: string;
  hint: string;
  accent: 'orange' | 'yellow' | 'warning' | 'neutral';
  icon: LucideIcon;
}) {
  const { palette } = useAppTheme();
  const { width } = useWindowDimensions();
  const styles = createStyles(palette);
  const compactValueStyle = width < 360
    ? styles.metricValueTiny
    : width < 600
      ? styles.metricValueCompact
      : null;
  return (
    <View style={[styles.metricCard, styles[`metricSurface_${accent}`], { flexBasis: basis }]}>
      <View
        pointerEvents="none"
        style={[styles.metricOrb, styles[`metricOrb_${accent}`]]}
      />
      <View pointerEvents="none" style={styles.metricSheen} />
      <View style={styles.metricTop}>
        <Text style={styles.metricLabel}>{label}</Text>
        <View style={[styles.metricIcon, styles[`accent_${accent}`]]}>
          <Icon size={19} color={accent === 'yellow' ? palette.statusInText : '#fff'} strokeWidth={2} />
        </View>
      </View>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.65}
        style={[styles.metricValue, compactValueStyle]}
      >
        {value}
      </Text>
      <Text numberOfLines={1} style={styles.metricHint}>{hint}</Text>
    </View>
  );
}

function StatusRow({
  label,
  value,
  total,
  background,
  color,
}: {
  label: string;
  value: number;
  total: number;
  background: string;
  color: string;
}) {
  const { palette } = useAppTheme();
  const styles = createStyles(palette);
  const ratio = total ? value / total : 0;
  return (
    <View style={styles.statusRow}>
      <View style={styles.statusLabelRow}>
        <View style={[styles.statusDot, { backgroundColor: color }]} />
        <Text style={styles.statusLabel}>{label}</Text>
        <Text style={styles.statusValue}>{value}</Text>
      </View>
      <View style={styles.progressTrack}>
        <View
          style={[
            styles.progressFill,
            { width: `${ratio * 100}%`, backgroundColor: color },
            !value && { backgroundColor: background },
          ]}
        />
      </View>
    </View>
  );
}

function ActivityRow({
  activity,
  compactTime = false,
}: {
  activity: DashboardActivity;
  compactTime?: boolean;
}) {
  const { palette } = useAppTheme();
  const styles = createStyles(palette);
  const description = describeActivity(activity);
  return (
    <View style={styles.activityRow}>
      <View style={[styles.activityIcon, { backgroundColor: activityColor(activity, palette).background }]}>
        {activityIcon(activity.type, activityColor(activity, palette).text)}
      </View>
      <View style={styles.activityCopy}>
        <Text style={styles.activityTitle}>
          <Text style={styles.actorName}>{activity.actorName}</Text>
          {' '}{description}
        </Text>
        {activity.itemName ? <Text numberOfLines={1} style={styles.activityItem}>{activity.itemName}</Text> : null}
      </View>
      <Text style={styles.activityTime}>{formatTime(activity.createdAt, compactTime)}</Text>
    </View>
  );
}

function describeActivity(activity: DashboardActivity) {
  switch (activity.type) {
    case 'login':
      return 'signed in';
    case 'user_created':
      return `added ${activity.targetName ?? 'a team member'}`;
    case 'inventory_created':
      return 'added an inventory item';
    case 'inventory_updated':
      return 'updated an inventory item';
    case 'stock_in':
      return `added ${formatQuantity(activity.quantity)} ${activity.unit ?? ''} to stock`;
    case 'stock_out':
      return `removed ${formatQuantity(activity.quantity)} ${activity.unit ?? ''} from stock`;
  }
}

function activityIcon(type: DashboardActivity['type'], color: string) {
  const props = { size: 15, color, strokeWidth: 2 };
  if (type === 'login') return <LogIn {...props} />;
  if (type === 'user_created') return <UserPlus {...props} />;
  if (type === 'inventory_created') return <PackagePlus {...props} />;
  if (type === 'stock_in') return <ArrowDownToLine {...props} />;
  if (type === 'stock_out') return <ArrowUpFromLine {...props} />;
  return <Pencil {...props} />;
}

function activityColor(activity: DashboardActivity, palette: ThemeColors) {
  if (activity.type === 'stock_out') {
    return { background: palette.statusOutBackground, text: palette.statusOutText };
  }
  if (activity.type === 'login') {
    return { background: palette.yellowSoft, text: palette.statusInText };
  }
  return { background: palette.orangeSoft, text: palette.dirtyOrange };
}

function formatQuantity(quantity: number | null) {
  return quantity === null ? '' : quantity.toLocaleString(undefined, { maximumFractionDigits: 3 });
}

function formatTime(value: string, compact = false) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Unknown time';
  if (compact) return date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function createStyles(palette: ThemeColors) {
  return StyleSheet.create({
    page: { width: '100%', minWidth: 0, gap: 22 },
    headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
    headingRowNarrow: { flexDirection: 'column', alignItems: 'stretch' },
    headingCopy: { flex: 1 },
    headingActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    headingActionsNarrow: { justifyContent: 'flex-end' },
    overline: { color: palette.dirtyOrange, fontSize: 9, letterSpacing: 1.8, fontFamily: fontFamilies.semiBold, marginBottom: 8 },
    dateTitle: { color: palette.ink, fontSize: 27, letterSpacing: -0.8, fontFamily: fontFamilies.semiBold },
    dateTitleNarrow: { fontSize: 22, letterSpacing: -0.5 },
    dateWeekday: { fontSize: 31, fontFamily: fontFamilies.bold },
    dateWeekdayNarrow: { fontSize: 25 },
    subtitle: { color: palette.muted, fontSize: 13, fontFamily: fontFamilies.regular, marginTop: 7 },
    refreshButton: { minHeight: 48, minWidth: 108, paddingHorizontal: 16, justifyContent: 'center', alignItems: 'center', borderRadius: 17, borderWidth: 1, borderColor: palette.ink, backgroundColor: palette.ink, shadowColor: palette.ink, shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 5 }, elevation: 3 },
    refreshContent: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    refreshText: { color: palette.paper, fontSize: 13, fontFamily: fontFamilies.semiBold },
    pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
    error: { color: palette.danger, fontSize: 13, fontFamily: fontFamilies.medium },
    loading: { minHeight: 150, justifyContent: 'center', alignItems: 'center', gap: 10 },
    hint: { color: palette.muted, fontSize: 12, fontFamily: fontFamilies.regular },
    metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
    metricCard: { position: 'relative', flexGrow: 1, minWidth: 0, minHeight: 152, overflow: 'hidden', padding: 21, borderRadius: 25, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.glassSurface, shadowColor: palette.ink, shadowOpacity: 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 5 },
    metricSurface_orange: { borderBottomWidth: 3, borderBottomColor: palette.pumpkinOrange },
    metricSurface_yellow: { borderBottomWidth: 3, borderBottomColor: palette.burntYellow },
    metricSurface_warning: { borderBottomWidth: 3, borderBottomColor: palette.statusOutText },
    metricSurface_neutral: { borderBottomWidth: 3, borderBottomColor: palette.ink },
    metricOrb: { position: 'absolute', top: 10, right: 10, width: 58, height: 58, borderRadius: 29, borderWidth: 1, borderColor: palette.glassEdge, opacity: 0.42 },
    metricOrb_orange: { backgroundColor: palette.orangeSoft },
    metricOrb_yellow: { backgroundColor: palette.yellowSoft },
    metricOrb_warning: { backgroundColor: palette.dangerSoft },
    metricOrb_neutral: { backgroundColor: palette.surfaceSubtle },
    metricSheen: { position: 'absolute', top: 1, left: 18, right: 18, height: 1, borderRadius: 1, backgroundColor: palette.glassHighlight },
    metricTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 34 },
    metricIcon: { width: 37, height: 37, flexShrink: 0, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
    accent_orange: { backgroundColor: palette.pumpkinOrange },
    accent_yellow: { backgroundColor: palette.burntYellow },
    accent_warning: { backgroundColor: palette.statusLowText },
    accent_neutral: { backgroundColor: palette.muted },
    metricLabel: { flex: 1, minWidth: 0, color: palette.muted, fontSize: 12, fontFamily: fontFamilies.medium },
    metricValue: { color: palette.ink, fontSize: 30, letterSpacing: -0.8, fontFamily: fontFamilies.bold, marginTop: 15 },
    metricValueCompact: { fontSize: 21, letterSpacing: -0.5 },
    metricValueTiny: { fontSize: 18, letterSpacing: -0.4 },
    metricHint: { color: palette.muted, fontSize: 11, fontFamily: fontFamilies.regular, marginTop: 5 },
    contentGrid: { width: '100%', minWidth: 0, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: 15 },
    statusCard: { flexGrow: 1, flexBasis: 280, minWidth: 0, padding: 22, borderRadius: 26, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.glassSurface, shadowColor: palette.ink, shadowOpacity: 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 5 },
    statusCardNarrow: { width: '100%', flexGrow: 1, flexBasis: '100%' },
    activityCard: { flexGrow: 2, flexBasis: 460, minWidth: 0, padding: 22, borderRadius: 26, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.glassSurface, shadowColor: palette.ink, shadowOpacity: 0.12, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 5 },
    activityCardNarrow: { width: '100%', minWidth: 0, flexGrow: 1, flexBasis: '100%' },
    viewAllButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14, borderRadius: 15, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surfaceSubtle },
    viewAllText: { color: palette.dirtyOrange, fontSize: 12, fontFamily: fontFamilies.semiBold },
    movementCard: { width: '100%', minWidth: 0, position: 'relative', overflow: 'hidden', padding: 23, borderRadius: 28, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.glassSurface, shadowColor: palette.ink, shadowOpacity: 0.12, shadowRadius: 25, shadowOffset: { width: 0, height: 10 }, elevation: 5 },
    movementOrb: { position: 'absolute', top: -100, right: -30, width: 240, height: 190, borderRadius: 120, backgroundColor: palette.glassTint, transform: [{ rotate: '-22deg' }] },
    movementSheen: { position: 'absolute', top: 1, left: 22, right: 22, height: 1, borderRadius: 1, backgroundColor: palette.glassHighlight },
    activityHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 7 },
    activityHeaderNarrow: { flexDirection: 'column', alignItems: 'flex-start' },
    activityHeaderWrap: { flexWrap: 'wrap', alignItems: 'flex-start' },
    sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    cardTitle: { color: palette.ink, fontSize: 17, letterSpacing: -0.3, fontFamily: fontFamilies.semiBold },
    cardHint: { color: palette.muted, fontSize: 12, fontFamily: fontFamilies.regular, marginTop: 4 },
    legend: { flexDirection: 'row', gap: 13 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    legendDot: { width: 7, height: 7, borderRadius: 4 },
    legendText: { color: palette.muted, fontSize: 11, fontFamily: fontFamilies.medium },
    chart: { width: '100%', minWidth: 0, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-end', minHeight: 142, marginTop: 12 },
    chartDay: { flex: 1, minWidth: 0, height: 138, justifyContent: 'flex-end', alignItems: 'center', gap: 7 },
    chartCount: { maxWidth: '100%', color: palette.muted, fontSize: 10, fontFamily: fontFamilies.medium },
    barTrack: { width: 24, height: 102, justifyContent: 'flex-end', overflow: 'hidden', borderRadius: 12, backgroundColor: palette.paper },
    barIncoming: { width: '100%', backgroundColor: palette.burntYellow, borderTopLeftRadius: 12, borderTopRightRadius: 12 },
    barOutgoing: { width: '100%', backgroundColor: palette.pumpkinOrange },
    chartLabel: { maxWidth: '100%', color: palette.muted, fontSize: 11, fontFamily: fontFamilies.medium },
    chartEmpty: { color: palette.muted, fontSize: 11, textAlign: 'center', fontFamily: fontFamilies.regular },
    statusRow: { marginTop: 20 },
    statusLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 },
    statusDot: { width: 8, height: 8, borderRadius: 4 },
    statusLabel: { flex: 1, color: palette.ink, fontSize: 12, fontFamily: fontFamilies.medium },
    statusValue: { color: palette.muted, fontSize: 12, fontFamily: fontFamilies.semiBold },
    progressTrack: { height: 9, overflow: 'hidden', borderRadius: 99, backgroundColor: palette.surfaceSubtle },
    progressFill: { height: '100%', borderRadius: 8 },
    activityCount: { color: palette.muted, fontSize: 11, fontFamily: fontFamilies.medium },
    activityRow: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: palette.line },
    activityIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
    activityCopy: { flex: 1, minWidth: 0, paddingVertical: 8 },
    activityTitle: { color: palette.muted, fontSize: 13, lineHeight: 20, fontFamily: fontFamilies.regular },
    actorName: { color: palette.ink, fontFamily: fontFamilies.semiBold },
    activityItem: { color: palette.dirtyOrange, fontSize: 12, fontFamily: fontFamilies.medium, marginTop: 2 },
    activityTime: { color: palette.muted, fontSize: 11, fontFamily: fontFamilies.regular, textAlign: 'right' },
    emptyText: { color: palette.muted, fontSize: 13, fontFamily: fontFamilies.regular, paddingVertical: 20 },
    activityModalBackdrop: { flex: 1, justifyContent: 'center', padding: 18, backgroundColor: palette.overlay },
    activityModal: { width: '100%', maxWidth: 640, maxHeight: '85%', alignSelf: 'center', padding: 23, borderRadius: 28, borderWidth: 1, borderColor: palette.glassEdge, backgroundColor: palette.glassSurface, shadowColor: palette.ink, shadowOpacity: 0.2, shadowRadius: 40, shadowOffset: { width: 0, height: 18 }, elevation: 16 },
    activityModalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: palette.line },
    activityModalTitle: { color: palette.ink, fontSize: 20, fontFamily: fontFamilies.bold },
    activityModalHint: { color: palette.muted, fontSize: 12, fontFamily: fontFamilies.regular, marginTop: 4 },
    closeActivityButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: palette.surfaceSubtle },
    activityModalScroll: { flexShrink: 1 },
    activityModalContent: { paddingBottom: 8 },
    activityModalLoading: { minHeight: 220, justifyContent: 'center', alignItems: 'center' },
    activityDayGroup: { marginTop: 12 },
    activityDayHeading: { color: palette.dirtyOrange, fontSize: 12, fontFamily: fontFamilies.semiBold, marginBottom: 4 },
    activityPagination: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingTop: 13, borderTopWidth: 1, borderTopColor: palette.line },
    paginationButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 11, borderRadius: 9, borderWidth: 1, borderColor: palette.line },
    paginationDisabled: { opacity: 0.4 },
    paginationText: { color: palette.ink, fontSize: 11, fontFamily: fontFamilies.medium },
    paginationStatus: { color: palette.muted, fontSize: 11, fontFamily: fontFamilies.medium },
  });
}
