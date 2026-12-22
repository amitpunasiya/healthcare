import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export type ProviderKpiSheetType =
  | 'today_bookings'
  | 'today_earnings'
  | 'pending_bookings'
  | 'due_payment';

interface ProviderSummaryGridProps {
  loading: boolean;
  todayBookingsCount: number;
  todayEarningsAmount: number;
  pendingRequestsCount: number;
  duePaymentAmount: number;
  isRestricted?: boolean;
  onSelectCard: (type: ProviderKpiSheetType) => void;
}

export const ProviderSummaryGrid: React.FC<ProviderSummaryGridProps> = ({
  loading,
  todayBookingsCount,
  todayEarningsAmount,
  pendingRequestsCount,
  duePaymentAmount,
  isRestricted,
  onSelectCard,
}) => {
  const cards: Array<{
    type: ProviderKpiSheetType;
    title: string;
    value: string;
    description: string;
    bg: string;
    border: string;
    iconBg: string;
    accentColor: string;
    valueColor: string;
    icon: keyof typeof Ionicons.glyphMap;
  }> = [
    {
      type: 'today_bookings',
      title: "Today's Bookings",
      value: String(todayBookingsCount),
      description: 'Bookings scheduled for today.',
      bg: '#eff6ff',
      border: '#bfdbfe',
      iconBg: '#dbeafe',
      accentColor: '#2563eb',
      valueColor: '#1d4ed8',
      icon: 'calendar-outline',
    },
    {
      type: 'today_earnings',
      title: "Today's Earnings",
      value: `₹${Math.round(todayEarningsAmount || 0).toLocaleString('en-IN')}`,
      description: 'Your earnings today.',
      bg: '#ecfdf5',
      border: '#a7f3d0',
      iconBg: '#d1fae5',
      accentColor: '#059669',
      valueColor: '#047857',
      icon: 'wallet-outline',
    },
    {
      type: 'pending_bookings',
      title: 'Pending Bookings',
      value: String(pendingRequestsCount),
      description: 'Requests waiting for your response.',
      bg: '#fff7ed',
      border: '#fed7aa',
      iconBg: '#ffedd5',
      accentColor: '#ea580c',
      valueColor: '#c2410c',
      icon: 'time-outline',
    },
    {
      type: 'due_payment',
      title: 'Due Payment',
      value: `₹${Math.round(duePaymentAmount || 0).toLocaleString('en-IN')}`,
      description: isRestricted ? 'Overdue platform charges.' : 'Platform charges pending.',
      bg: '#fef2f2',
      border: '#fecaca',
      iconBg: '#fee2e2',
      accentColor: '#dc2626',
      valueColor: '#b91c1c',
      icon: 'alert-circle-outline',
    },
  ];

  if (loading) {
    return (
      <View style={styles.grid}>
        {cards.map((c) => (
          <View
            key={c.type}
            style={[
              styles.card,
              { backgroundColor: c.bg, borderColor: c.border, minHeight: 132 },
            ]}
          >
            <View style={[styles.skeletonBox, { width: 36, height: 36, borderRadius: 10, backgroundColor: c.iconBg }]} />
            <View style={[styles.skeletonBox, { width: 64, height: 24, marginTop: 10, backgroundColor: c.iconBg }]} />
            <View style={[styles.skeletonBox, { width: '80%', height: 12, marginTop: 8, backgroundColor: c.iconBg }]} />
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.grid}>
      {cards.map((card) => (
        <TouchableOpacity
          key={card.type}
          activeOpacity={0.78}
          onPress={() => onSelectCard(card.type)}
          style={[
            styles.card,
            {
              backgroundColor: card.bg,
              borderColor: card.border,
            },
          ]}
        >
          <View style={styles.cardTopRow}>
            <View style={[styles.iconBadge, { backgroundColor: card.iconBg }]}>
              <Ionicons name={card.icon} size={20} color={card.accentColor} />
            </View>
            <Ionicons name="chevron-forward" size={16} color={card.accentColor} />
          </View>

          <Text style={[styles.cardValue, { color: card.valueColor }]} numberOfLines={1}>
            {card.value}
          </Text>

          <Text style={styles.cardTitle} numberOfLines={1}>
            {card.title}
          </Text>

          <Text style={styles.cardDesc} numberOfLines={2}>
            {card.description}
          </Text>
        </TouchableOpacity>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
    marginBottom: 16,
  },
  card: {
    width: '48.5%',
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 13,
    shadowColor: '#0f172a',
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 8,
    elevation: 2,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  iconBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardValue: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  cardTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0f172a',
    marginTop: 3,
  },
  cardDesc: {
    fontSize: 11,
    color: '#475569',
    marginTop: 3,
    lineHeight: 15,
  },
  skeletonBox: {
    borderRadius: 6,
    opacity: 0.7,
  },
});
