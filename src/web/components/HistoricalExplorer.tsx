import { useMemo, useState } from "react";
import type { HistoricalListing } from "../../types/apartment.js";
import {
  formatCurrency,
  formatMoveInDate,
  formatPropertyType,
  historicalData,
} from "../data/listings.js";

const MONTHS = [
  { key: "all", short: "All Jan–Jul", label: "All Jan–Jul" },
  { key: "01", short: "Jan", label: "January" },
  { key: "02", short: "Feb", label: "February" },
  { key: "03", short: "Mar", label: "March" },
  { key: "04", short: "Apr", label: "April" },
  { key: "05", short: "May", label: "May" },
  { key: "06", short: "Jun", label: "June" },
  { key: "07", short: "Jul", label: "July" },
] as const;

type MonthKey = (typeof MONTHS)[number]["key"];
type YearFilter = "all" | number;
type SideFilter = "all" | "west" | "east";
type TypeFilter = "all" | "duplex" | "townhome" | "house" | "condo";
type BedFilter = "any" | "1" | "2" | "3" | "4+";

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? Math.round((sorted[mid - 1] + sorted[mid]) / 2)
    : sorted[mid];
}

export function HistoricalExplorer() {
  const years = historicalData.targetYears;
  const yearsLabel = years.join(" & ");
  const allHistorical = historicalData.listings;

  const [selectedYear, setSelectedYear] = useState<YearFilter>("all");
  const [activeMonth, setActiveMonth] = useState<MonthKey>("all");
  const [side, setSide] = useState<SideFilter>("all");
  const [propType, setPropType] = useState<TypeFilter>("all");
  const [beds, setBeds] = useState<BedFilter>("any");

  // Filter by year/side/type/beds first so month tab counts reflect active filters
  const baseFiltered = useMemo(() => {
    return allHistorical.filter((item) => {
      if (selectedYear !== "all" && item.listedYear !== selectedYear) return false;
      if (side !== "all" && item.side !== side) return false;
      if (propType !== "all" && item.propertyType !== propType) return false;
      if (beds !== "any" && item.beds !== null) {
        if (beds === "4+" ? item.beds < 4 : item.beds !== Number(beds)) {
          return false;
        }
      }
      return true;
    });
  }, [allHistorical, selectedYear, side, propType, beds]);

  const monthCounts = useMemo(() => {
    const counts: Record<string, number> = { all: baseFiltered.length };
    for (const m of MONTHS) {
      if (m.key !== "all") counts[m.key] = 0;
    }
    for (const item of baseFiltered) {
      const mm = item.listedMonth.slice(5, 7);
      counts[mm] = (counts[mm] ?? 0) + 1;
    }
    return counts;
  }, [baseFiltered]);

  const maxMonthCount = useMemo(() => {
    const vals = MONTHS.filter((m) => m.key !== "all").map(
      (m) => monthCounts[m.key] ?? 0
    );
    return Math.max(1, ...vals);
  }, [monthCounts]);

  const visibleListings: HistoricalListing[] = useMemo(() => {
    if (activeMonth === "all") return baseFiltered;
    return baseFiltered.filter(
      (item) => item.listedMonth.slice(5, 7) === activeMonth
    );
  }, [baseFiltered, activeMonth]);

  const summary = useMemo(() => {
    const prices = visibleListings.map((l) => l.price);
    const doms = visibleListings
      .map((l) => l.daysOnMarket)
      .filter((d): d is number => d !== null);
    const avgDom =
      doms.length > 0
        ? Math.round(doms.reduce((acc, n) => acc + n, 0) / doms.length)
        : null;
    return {
      count: visibleListings.length,
      medianRent: median(prices),
      minRent: prices.length > 0 ? Math.min(...prices) : null,
      maxRent: prices.length > 0 ? Math.max(...prices) : null,
      avgDom,
    };
  }, [visibleListings]);

  const activeMonthLabel =
    MONTHS.find((m) => m.key === activeMonth)?.label ?? "All Jan–Jul";
  const activeYearText =
    selectedYear === "all" ? yearsLabel : String(selectedYear);

  if (allHistorical.length === 0) {
    return (
      <div className="historical-empty">
        <h3 className="historical-empty__title">
          Historical {yearsLabel} data ready for RentCast sync
        </h3>
        <p className="historical-empty__copy">
          Once your free RentCast Developer subscription ($0/mo, 50 queries/mo)
          is activated at{" "}
          <a
            href="https://app.rentcast.io/app/api"
            target="_blank"
            rel="noopener noreferrer"
          >
            app.rentcast.io/app/api
          </a>
          , running <code>npm run fetch:historical</code> pulls all past Jan–Jul{" "}
          {yearsLabel} duplex, townhome, and house openings across 49504, 49503,
          and 49506 (6–9 API calls total).
        </p>

        <div className="month-tabs-strip" role="tablist" aria-label="Historical months">
          {MONTHS.map((m) => (
            <button
              key={m.key}
              type="button"
              role="tab"
              aria-selected={activeMonth === m.key}
              className={`month-tab ${activeMonth === m.key ? "month-tab--active" : ""}`}
              onClick={() => setActiveMonth(m.key)}
            >
              <span>{m.short}</span>
              <span className="month-tab__count tabular-nums">0</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="historical-wrap">
      {/* Year Selector + Month-by-Month Tabs */}
      <div className="filter-group" role="group" aria-label="Historical year">
        <span className="filter-label">Season</span>
        <button
          type="button"
          className={`filter-pill filter-pill--compact ${
            selectedYear === "all" ? "filter-pill--active" : ""
          }`}
          aria-pressed={selectedYear === "all"}
          onClick={() => setSelectedYear("all")}
        >
          {years.length === 2 ? `Both (${yearsLabel})` : `All (${yearsLabel})`}
        </button>
        {years.map((yr) => (
          <button
            key={yr}
            type="button"
            className={`filter-pill filter-pill--compact tabular-nums ${
              selectedYear === yr ? "filter-pill--active" : ""
            }`}
            aria-pressed={selectedYear === yr}
            onClick={() => setSelectedYear(yr)}
          >
            {yr}
          </button>
        ))}
      </div>

      <div
        className="month-tabs-strip"
        role="tablist"
        aria-label={`Past ${activeYearText} rental openings by month`}
      >
        {MONTHS.map((m) => {
          const count = monthCounts[m.key] ?? 0;
          const barPct =
            m.key === "all" ? 100 : Math.round((count / maxMonthCount) * 100);
          return (
            <button
              key={m.key}
              type="button"
              role="tab"
              aria-selected={activeMonth === m.key}
              className={`month-tab ${
                activeMonth === m.key ? "month-tab--active" : ""
              }`}
              onClick={() => setActiveMonth(m.key)}
            >
              <span className="month-tab__label">{m.short}</span>
              <span className="month-tab__count tabular-nums">{count}</span>
              {m.key !== "all" && (
                <span className="month-tab__bar-track" aria-hidden="true">
                  <span
                    className="month-tab__bar-fill"
                    style={{ width: `${barPct}%` }}
                  />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Filters Row */}
      <div className="historical-controls">
        <select
          aria-label="Filter historical side of river"
          className="control-select"
          value={side}
          onChange={(e) => setSide(e.target.value as SideFilter)}
        >
          <option value="all">Both sides of river</option>
          <option value="west">Bridge St / Westside (49504)</option>
          <option value="east">Cherry St / Eastside (49503 &amp; 49506)</option>
        </select>

        <select
          aria-label="Filter historical property type"
          className="control-select"
          value={propType}
          onChange={(e) => setPropType(e.target.value as TypeFilter)}
        >
          <option value="all">All non-complex types</option>
          <option value="duplex">Duplex / Multi-Family</option>
          <option value="townhome">Townhome</option>
          <option value="house">House</option>
          <option value="condo">Condo</option>
        </select>

        <select
          aria-label="Filter historical bedrooms"
          className="control-select"
          value={beds}
          onChange={(e) => setBeds(e.target.value as BedFilter)}
        >
          <option value="any">Any bedrooms</option>
          <option value="1">1 BR</option>
          <option value="2">2 BR</option>
          <option value="3">3 BR</option>
          <option value="4+">4+ BR</option>
        </select>
      </div>

      {/* Month Summary Strip */}
      <div className="historical-summary tabular-nums">
        <div className="historical-stat">
          <span className="historical-stat__label">
            {activeMonthLabel} ({activeYearText})
          </span>
          <span className="historical-stat__value">
            {summary.count} {summary.count === 1 ? "opening" : "openings"}
          </span>
        </div>
        <div className="historical-stat">
          <span className="historical-stat__label">Median Rent</span>
          <span className="historical-stat__value">
            {formatCurrency(summary.medianRent)}/mo
          </span>
        </div>
        <div className="historical-stat">
          <span className="historical-stat__label">Rent Range</span>
          <span className="historical-stat__value">
            {summary.minRent
              ? `${formatCurrency(summary.minRent)} – ${formatCurrency(summary.maxRent)}`
              : "—"}
          </span>
        </div>
        <div className="historical-stat">
          <span className="historical-stat__label">Avg. Days Listed</span>
          <span className="historical-stat__value">
            {summary.avgDom !== null ? `${summary.avgDom} days` : "—"}
          </span>
        </div>
      </div>

      {/* Historical Listing Cards */}
      {visibleListings.length === 0 ? (
        <div className="empty-results">
          <h3 className="empty-results__title">
            No {activeMonthLabel} ({activeYearText}) openings match those filters
          </h3>
          <p className="empty-results__copy">
            Try switching to another month tab, year, or widening your filter.
          </p>
        </div>
      ) : (
        <div className="listings-grid">
          {visibleListings.map((item) => (
            <article key={item.id} className="listing-card">
              <div className="listing-card__top">
                <div className="listing-card__badges">
                  <span className="type-tag">
                    {formatPropertyType(item.propertyType)}
                  </span>
                  <span className="neighborhood-tag tabular-nums">
                    {item.side === "west" ? "Westside" : "Eastside"} ·{" "}
                    {item.zipCode}
                  </span>
                </div>
                <div className="listing-card__price tabular-nums">
                  {formatCurrency(item.price)}
                  <span>/mo</span>
                </div>
              </div>

              <h3 className="listing-card__title">{item.streetLine}</h3>

              <div className="listing-card__specs tabular-nums">
                {item.beds !== null && (
                  <span>
                    {item.beds} {item.beds === 1 ? "bd" : "bds"}
                  </span>
                )}
                {item.baths !== null && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{item.baths} ba</span>
                  </>
                )}
                {item.sqft && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{item.sqft.toLocaleString()} sqft</span>
                  </>
                )}
              </div>

              <div className="historical-timeline tabular-nums">
                <span>Listed {formatMoveInDate(item.listedDate)}</span>
                {item.removedDate && (
                  <span> · Off market {formatMoveInDate(item.removedDate)}</span>
                )}
                {item.daysOnMarket !== null && (
                  <span className="dom-badge">{item.daysOnMarket}d</span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
