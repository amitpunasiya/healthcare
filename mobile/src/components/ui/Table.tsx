import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { FontFamily, FontSize, Palette, Radius, Spacing } from '../../theme/tokens';
import { Skeleton } from './Skeleton';

export interface TableColumn<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
}

export interface TableProps<T> {
  columns: TableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string;
  onRowPress?: (row: T) => void;
  loading?: boolean;
  emptyState?: React.ReactNode;
}

export function Table<T>({
  columns,
  data,
  rowKey,
  onRowPress,
  loading = false,
  emptyState = null,
}: TableProps<T>) {
  if (loading) {
    return (
      <View style={styles.list}>
        {[1, 2, 3].map((idx) => (
          <Skeleton key={idx} height={84} />
        ))}
      </View>
    );
  }

  if (data.length === 0) {
    return <>{emptyState}</>;
  }

  return (
    <View style={styles.list}>
      {data.map((row) => {
        const content = (
          <View style={styles.card}>
            {columns.map((col, idx) => {
              const rendered = col.render(row);
              return (
                <View
                  key={col.key}
                  style={[styles.row, idx === columns.length - 1 && styles.rowLast]}
                >
                  <Text style={styles.label}>{col.header}</Text>
                  <View style={styles.valueWrap}>
                    {typeof rendered === 'string' || typeof rendered === 'number' ? (
                      <Text style={styles.valueText}>{rendered}</Text>
                    ) : (
                      rendered
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        );

        if (onRowPress) {
          return (
            <TouchableOpacity
              key={rowKey(row)}
              accessibilityRole="button"
              activeOpacity={0.85}
              onPress={() => onRowPress(row)}
            >
              {content}
            </TouchableOpacity>
          );
        }

        return <View key={rowKey(row)}>{content}</View>;
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    width: '100%',
    gap: Spacing[3],
  },
  card: {
    backgroundColor: Palette.surface,
    borderWidth: 1,
    borderColor: Palette.border,
    borderRadius: Radius.md,
    padding: Spacing[4],
    gap: Spacing[2],
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing[3],
    paddingBottom: Spacing[2],
    borderBottomWidth: 1,
    borderBottomColor: Palette.surfaceSubtle,
  },
  rowLast: {
    borderBottomWidth: 0,
    paddingBottom: 0,
  },
  label: {
    fontFamily: FontFamily,
    fontSize: FontSize.xs,
    fontWeight: '600',
    color: Palette.textMuted,
    flexShrink: 0,
  },
  valueWrap: {
    flex: 1,
    alignItems: 'flex-end',
  },
  valueText: {
    fontFamily: FontFamily,
    fontSize: FontSize.sm,
    color: Palette.text,
    textAlign: 'right',
  },
});
