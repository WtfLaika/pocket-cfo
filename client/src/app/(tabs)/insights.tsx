import { FlashList } from "@shopify/flash-list";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { LoadState } from "@/components/load-state";
import { MetricCard } from "@/components/metric-card";
import { ScreenHeader } from "@/components/screen-header";
import { SectionHeader } from "@/components/section-header";
import { topEdges } from "@/constants/theme";
import { changeLabel } from "@/features/finance/change-label";
import { formatShortDate } from "@/features/finance/format";
import { useInsights, useRefresh } from "@/features/finance/queries";
import { useMoneyFormatter } from "@/features/finance/use-money-formatter";
import { translateCategory } from "@/i18n/labels";

const INSIGHT_DAYS = 30;
const TREND_HEIGHT = 110;

export default function InsightsScreen() {
  const { t, i18n } = useTranslation();
  const { formatMoney } = useMoneyFormatter();
  const locale = i18n.resolvedLanguage ?? i18n.language;
  const { data: insights, isError, isPaused, refetch } = useInsights(INSIGHT_DAYS);
  const { refreshing, onRefresh } = useRefresh();
  const trend = insights?.trend ?? [];
  const peak = Math.max(...trend, 0);
  // Bars are scaled to the busiest bucket; a sliver keeps empty buckets visible.
  const barHeight = (spend: number) =>
    peak > 0 ? Math.max(4, Math.round((spend / peak) * TREND_HEIGHT)) : 4;
  const retry = () => void refetch();
  const hasActivity = Boolean(insights?.income || insights?.outflow);
  return (
    <SafeAreaView edges={topEdges} className="flex-1 bg-bg">
      <View className="px-5 pt-3">
        <ScreenHeader
          eyebrow={t("insights.eyebrow")}
          title={t("insights.title")}
          action={
            <View className="rounded-xl border border-dark-border bg-dark-surface px-3 py-2">
              <Text className="font-mono text-[11px] font-bold text-dark-tertiary">
                {t("insights.days30")}
              </Text>
            </View>
          }
        />
      </View>
      {/* Without data there are no figures: zeros would read as real ones. */}
      {insights ? (
        <FlashList
          data={hasActivity ? insights.topCategories : []}
          keyExtractor={(row) => row.category}
          refreshing={refreshing}
          onRefresh={() => void onRefresh()}
          ListEmptyComponent={
            <Text className="px-2 py-8 text-center text-sm text-dark-tertiary">
              {t(hasActivity ? "insights.noSpending" : "insights.noActivity")}
            </Text>
          }
          renderItem={({ item: row, index }) => (
            <View className="flex-row items-center gap-3 rounded-2xl border border-dark-border bg-dark-surface p-4">
              <View
                className={`h-9 w-9 items-center justify-center rounded-xl ${index % 2 === 0 ? "bg-accent-500/15" : "bg-brand-500/15"}`}>
                <Text className="font-mono text-[10px] font-bold text-dark-primary">
                  {translateCategory(t, row.category).slice(0, 2).toUpperCase()}
                </Text>
              </View>
              <Text className="flex-1 text-sm font-semibold text-dark-primary">
                {translateCategory(t, row.category)}
              </Text>
              <Text className="font-mono text-sm font-bold text-dark-primary">
                {formatMoney(row.spent)}
              </Text>
            </View>
          )}
          ItemSeparatorComponent={() => <View className="h-3" />}
          ListHeaderComponent={
            hasActivity ? (
              <View className="gap-6 pb-5 pt-6">
                <View className="flex-row gap-3">
                  <MetricCard
                    label={t("insights.income")}
                    value={formatMoney(insights.income)}
                    detail={changeLabel(
                      t,
                      locale,
                      insights.incomeChangePercent,
                      INSIGHT_DAYS,
                    )}
                    tone="positive"
                  />
                  <MetricCard
                    label={t("insights.outflow")}
                    value={formatMoney(insights.outflow)}
                    detail={changeLabel(
                      t,
                      locale,
                      insights.outflowChangePercent,
                      INSIGHT_DAYS,
                    )}
                  />
                </View>
                <View className="rounded-3xl border border-dark-border bg-dark-surface p-5">
                  <SectionHeader title={t("insights.spendingTrend")} />
                  <FlashList
                    horizontal
                    data={trend}
                    keyExtractor={(_, index) => `trend-${index}`}
                    renderItem={({ item: spend }) => (
                      <View className="h-36 w-5 items-center justify-end">
                        <View
                          className={`w-full rounded-t-lg ${spend === peak && peak > 0 ? "bg-accent-500" : "bg-brand-500/45"}`}
                          style={{ height: barHeight(spend) }}
                        />
                      </View>
                    )}
                    className="h-36"
                    contentContainerClassName="flex-1 items-end justify-between gap-2 pt-5"
                    showsHorizontalScrollIndicator={false}
                  />
                  <View className="mt-3 flex-row justify-between">
                    <Text className="font-mono text-[10px] text-dark-tertiary">
                      {formatShortDate(insights.periodStart, locale).toLocaleUpperCase(locale)}
                    </Text>
                    <Text className="font-mono text-[10px] text-dark-tertiary">
                      {formatShortDate(insights.periodEnd, locale).toLocaleUpperCase(locale)}
                    </Text>
                  </View>
                </View>
                <SectionHeader title={t("insights.topCategories")} />
              </View>
            ) : null
          }
          className="flex-1"
          contentContainerClassName="px-5 pb-8"
          showsVerticalScrollIndicator={false}
        />
      ) : (
        <View className="px-5">
          <LoadState failed={isError || isPaused} onRetry={retry} />
        </View>
      )}
    </SafeAreaView>
  );
}
