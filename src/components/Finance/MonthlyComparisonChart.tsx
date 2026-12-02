import React from 'react';
import { BarChart3, TrendingDown, TrendingUp } from 'lucide-react';
import { hapticSelection } from '../../services/hapticsService';
import { MonthlyComparisonSummary } from '../../utils/financeCardAndPayablesUtils';

interface MonthlyComparisonChartProps {
  comparison: MonthlyComparisonSummary;
  formatMoney: (amount: number) => string;
  onSelectMonth: (year: number, monthIndex: number) => void;
}

export const MonthlyComparisonChart: React.FC<MonthlyComparisonChartProps> = ({
  comparison,
  formatMoney,
  onSelectMonth,
}) => {
  const { points, expenseDeltaPct, incomeDeltaPct } = comparison;
  const maxVal = Math.max(
    1,
    ...points.map((p) => Math.max(p.income, p.expense))
  );
  const hasAnyData = points.some((p) => p.income > 0 || p.expense > 0);
  const selectedPoint = points[points.length - 1];

  return (
    <section className="bg-white dark:bg-[#191513] border border-[#E5DEC9] dark:border-[#2C2522] rounded-2xl p-4 sm:p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <BarChart3 className="w-4 h-4 text-[#A9442E] dark:text-[#E07A5F] shrink-0" />
          <div className="min-w-0">
            <h3 className="font-display text-base font-semibold text-[#1D1816] dark:text-[#F5EFE6]">
              Comparativo dos Últimos 6 Meses
            </h3>
            <p className="text-[11px] text-[#847870] dark:text-[#AFA69F]">
              Toque em um mês para navegar entre períodos
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-[11px] font-medium text-[#5C534E] dark:text-[#AFA69F] shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#246A49] dark:bg-[#4AA878] inline-block" />
            Receitas
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#B93842] dark:bg-[#E06A72] inline-block" />
            Despesas
          </span>
        </div>
      </div>

      {!hasAnyData ? (
        <div className="py-6 text-center text-xs text-[#847870] dark:text-[#AFA69F]">
          Registre ou importe transações para acompanhar a evolução entre meses.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-6 gap-1.5 sm:gap-2.5 items-end pt-2">
            {points.map((pt) => {
              const incHeightPct =
                pt.income > 0 ? Math.max(8, Math.round((pt.income / maxVal) * 100)) : 0;
              const expHeightPct =
                pt.expense > 0 ? Math.max(8, Math.round((pt.expense / maxVal) * 100)) : 0;

              return (
                <button
                  key={pt.key}
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    onSelectMonth(pt.year, pt.monthIndex);
                  }}
                  title={`${pt.fullLabel}: Receitas ${formatMoney(pt.income)} · Despesas ${formatMoney(pt.expense)}`}
                  className={`pressable group flex flex-col items-center gap-1.5 p-1.5 rounded-xl transition-colors cursor-pointer ${
                    pt.isSelected
                      ? 'bg-[#A9442E]/8 dark:bg-[#E07A5F]/15 ring-1 ring-[#A9442E]/40 dark:ring-[#E07A5F]/45'
                      : 'hover:bg-[#F3EDE2]/70 dark:hover:bg-[#231D1A]'
                  }`}
                >
                  <div className="w-full h-24 sm:h-28 flex items-end justify-center gap-1 sm:gap-1.5 px-1">
                    <div
                      className={`w-2.5 sm:w-3.5 rounded-t-md transition-all duration-300 ${
                        pt.income > 0
                          ? pt.isSelected
                            ? 'bg-[#246A49] dark:bg-[#4AA878]'
                            : 'bg-[#246A49]/75 dark:bg-[#4AA878]/75 group-hover:bg-[#246A49]'
                          : 'bg-[#F3EDE2] dark:bg-[#231D1A]'
                      }`}
                      style={{ height: `${pt.income > 0 ? incHeightPct : 4}%` }}
                    />
                    <div
                      className={`w-2.5 sm:w-3.5 rounded-t-md transition-all duration-300 ${
                        pt.expense > 0
                          ? pt.isSelected
                            ? 'bg-[#B93842] dark:bg-[#E06A72]'
                            : 'bg-[#B93842]/75 dark:bg-[#E06A72]/75 group-hover:bg-[#B93842]'
                          : 'bg-[#F3EDE2] dark:bg-[#231D1A]'
                      }`}
                      style={{ height: `${pt.expense > 0 ? expHeightPct : 4}%` }}
                    />
                  </div>

                  <div className="text-center space-y-0.5 w-full min-w-0">
                    <span
                      className={`block text-[11px] font-semibold truncate ${
                        pt.isSelected
                          ? 'text-[#A9442E] dark:text-[#E07A5F]'
                          : 'text-[#5C534E] dark:text-[#AFA69F]'
                      }`}
                    >
                      {pt.shortLabel}
                    </span>
                    <span
                      className={`block text-[10px] font-mono tabular-nums truncate ${
                        pt.balance >= 0
                          ? 'text-[#246A49] dark:text-[#4AA878]'
                          : 'text-[#B93842] dark:text-[#E06A72]'
                      }`}
                    >
                      {pt.income === 0 && pt.expense === 0
                        ? '—'
                        : `${pt.balance >= 0 ? '+' : ''}${Math.round(pt.balance)}`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Month-over-Month Comparative Strip */}
          {selectedPoint && (
            <div className="pt-2.5 border-t border-[#E5DEC9]/80 dark:border-[#2C2522] flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-3 flex-wrap text-[#5C534E] dark:text-[#AFA69F] font-mono tabular-nums">
                {expenseDeltaPct !== null && (
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      expenseDeltaPct <= 0
                        ? 'text-[#246A49] dark:text-[#4AA878]'
                        : 'text-[#B93842] dark:text-[#E06A72]'
                    }`}
                  >
                    {expenseDeltaPct <= 0 ? (
                      <TrendingDown className="w-3.5 h-3.5" />
                    ) : (
                      <TrendingUp className="w-3.5 h-3.5" />
                    )}
                    Despesas: {expenseDeltaPct > 0 ? '+' : ''}
                    {expenseDeltaPct}% vs. mês ant.
                  </span>
                )}
                {incomeDeltaPct !== null && (
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      incomeDeltaPct >= 0
                        ? 'text-[#246A49] dark:text-[#4AA878]'
                        : 'text-[#B93842] dark:text-[#E06A72]'
                    }`}
                  >
                    Receitas: {incomeDeltaPct > 0 ? '+' : ''}
                    {incomeDeltaPct}% vs. mês ant.
                  </span>
                )}
                {expenseDeltaPct === null && incomeDeltaPct === null && (
                  <span className="text-[#847870] dark:text-[#AFA69F] font-sans">
                    Saldo em {selectedPoint.fullLabel}: {formatMoney(selectedPoint.balance)}
                  </span>
                )}
              </div>

              <span className="font-mono tabular-nums text-[#847870] dark:text-[#AFA69F]">
                Resultado ({selectedPoint.fullLabel}):{' '}
                <strong
                  className={
                    selectedPoint.balance >= 0
                      ? 'text-[#246A49] dark:text-[#4AA878]'
                      : 'text-[#B93842] dark:text-[#E06A72]'
                  }
                >
                  {formatMoney(selectedPoint.balance)}
                </strong>
              </span>
            </div>
          )}
        </>
      )}
    </section>
  );
};
