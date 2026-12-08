import type { TFunction } from "i18next";

import { formatNumber } from "./format";

/** "↓ 12% vs previous 30 days"; undefined when there is no prior period to compare. */
export function changeLabel(
  t: TFunction<"translation">,
  locale: string,
  percent: number | null,
  days = 30,
) {
  if (percent === null) return undefined;
  return t("dashboard.vsPrevious", {
    direction: percent >= 0 ? "↑" : "↓",
    percent: formatNumber(Math.abs(percent), locale),
    days,
  });
}
