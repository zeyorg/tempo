import React from 'react';
import { Text, View } from 'react-native';
import { Clock3 } from 'lucide-react-native';
import { Button, Screen } from '../components';
import { formatDuration } from '../shared/lib/format';
import type { PersistedActiveRep } from '../shared/lib/activeRepPersistence';
import { COLORS } from '../shared/lib/colors';

export function UnfinishedRepScreen({
  snapshot,
  durationSeconds,
  onReview,
  onDiscard,
}: {
  snapshot: PersistedActiveRep;
  durationSeconds: number;
  onReview: () => void;
  onDiscard: () => void;
}) {
  const goal = snapshot.sessionConfig.goal?.trim() || 'Focus rep';

  return (
    <Screen>
      <View className="pt-16">
        <View>
          <View className="mb-6 h-12 w-12 items-center justify-center rounded-full bg-clay/10">
            <Clock3 size={22} color={COLORS.clay} />
          </View>
          <Text className="text-3xl font-semibold leading-10 text-ink">Unfinished rep found</Text>
          <Text className="mt-3 max-w-sm text-base leading-6 text-ink-mute">
            Tempo kept the last reliable snapshot. Review what was recorded before adding it to your history.
          </Text>

          <View className="mt-8 border-y border-rule py-5">
            <Text className="text-xs font-bold uppercase tracking-wide text-ink-faint">Rep</Text>
            <Text className="mt-2 text-lg font-semibold leading-6 text-ink" numberOfLines={3}>{goal}</Text>
            <Text className="mt-4 text-xs font-bold uppercase tracking-wide text-ink-faint">Recorded time</Text>
            <Text
              accessibilityLabel={`Recorded time ${formatDuration(durationSeconds)}`}
              className="mt-1 text-3xl font-semibold text-ink"
              style={{ fontVariant: ['tabular-nums'] }}
            >
              {formatDuration(durationSeconds)}
            </Text>
          </View>
        </View>

        <View className="mt-10 gap-3">
          <Button onPress={onReview} style={{ backgroundColor: COLORS.ember }}>Review and save</Button>
          <Button variant="danger" onPress={onDiscard} style={{ borderColor: COLORS.rust, borderWidth: 1 }}>Discard</Button>
        </View>
      </View>
    </Screen>
  );
}
