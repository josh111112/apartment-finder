import { useMemo, useState } from "react";
import type { HistoricalListing } from "../../types/apartment.js";
import {
  formatCurrency,
  formatMoveInDate,
  formatPropertyType,
  historicalData,
} from "../data/listings.js";
import { SearchIcon, SlidersIcon } from "./Icons.js";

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

const PROPERTY_TYPES = [
  { key: "all", label: "All" },
  { key: "house", label: "House" },
  { key: "condo", label: "Condo" },
  { key: "duplex", label: "Duplex" },
  { key: "townhome", label: "Townhome" },
] as const;

const BED_OPTIONS = [
  { key: "any", label: "Any beds" },
  { key: "1", label: "1 BR" },
  { key: "2", label: "2 BR" },
  { key: "3", label: "3 BR" },
  { key: "4+", label: "4+ BR" },
] as const;

const AREA_OPTIONS = [
  { key: "all", label: "Both sides of river" },
  { key: "west", label: "Westside (49504)" },
  { key: "east", label: "Eastside (49503 & 49506)" },
  { key: "49503", label: "49503 — Heritage Hill / Downtown" },
  { key: "49506", label: "49506 — East Hills / Eastown" },
] as const;

const BUDGET_OPTIONS = [
  { key: "any", label: "Any budget" },
  { key: "1500", label: "Up to $1,500" },
  { key: "1800", label: "Up to $1,800" },
  { key: "2000", label: "Up to $2,000" },
  { key: "2400", label: "Up to $2,400" },
  { key: "2800", label: "Up to $2,800" },
  { key: "3200", label: "Up to $3,200" },
] as const;

const BATH_OPTIONS = [
  { key: "any", label: "Any baths" },
  { key: "1", label: "1+ ba" },
  { key: "1.5", label: "1.5+ ba" },
  { key: "2", label: "2+ ba" },
] as const;

const SQFT_OPTIONS = [
  { key: "any", label: "Any size" },
  { key: "800", label: "800+ sqft" },
  { key: "1000", label: "1,000+ sqft" },
  { key: "1400", label: "1,400+ sqft" },
  { key: "1800", label: "1,800+ sqft" },
] as const;

const SORT_OPTIONS = [
  { key: "date-desc", label: "Listed: Newest" },
  { key: "date-asc", label: "Listed: Oldest" },
  { key: "price-asc", label: "Price: Low to High" },
  { key: "price-desc", label: "Price: High to Low" },
  { key: "dom-asc", label: "Fastest Rented (DOM)" },
  { key: "sqft-desc", label: "Size: Largest" },
] as const;

type MonthKey = (typeof MONTHS)[number]["key"];
type YearFilter = "all" | number;
type AreaFilter = (typeof AREA_OPTIONS)[number]["key"];
type TypeFilter = (typeof PROPERTY_TYPES)[number]["key"];
type BedFilter = (typeof BED_OPTIONS)[number]["key"];
type BudgetFilter = (typeof BUDGET_OPTIONS)[number]["key"];
type BathFilter = (typeof BATH_OPTIONS)[number]["key"];
type SqftFilter = (typeof SQFT_OPTIONS)[number]["key"];
type SortOption = (typeof SORT_OPTIONS)[number]["key"];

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
  const [query, setQuery] = useState("");
  const [area, setArea] = useState<AreaFilter>("all");
  const [propType, setPropType] = useState<TypeFilter>("all");
  const [beds, setBeds] = useState<BedFilter>("any");
  const [maxBudget, setMaxBudget] = useState<BudgetFilter>("any");
  const [minBaths, setMinBaths] = useState<BathFilter>("any");
  const [minSqft, setMinSqft] = useState<SqftFilter>("any");
  const [sortBy, setSortBy] = useState<SortOption>("date-desc");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const activeAdvancedFilterCount =
    (beds !== "any" ? 1 : 0) +
    (area !== "all" ? 1 : 0) +
    (maxBudget !== "any" ? 1 : 0) +
    (minBaths !== "any" ? 1 : 0) +
    (minSqft !== "any" ? 1 : 0);

  const hasAnyFilter =
    selectedYear !== "all" ||
    activeMonth !== "all" ||
    query.trim() !== "" ||
    propType !== "all" ||
    activeAdvancedFilterCount > 0;

  const resetFilters = () => {
    setSelectedYear("all");
    setActiveMonth("all");
    setQuery("");
    setArea("all");
    setPropType("all");
    setBeds("any");
    setMaxBudget("any");
    setMinBaths("any");
    setMinSqft("any");
  };

  // Property type counts reflect selected year so pills stay accurate per season
  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = { all: 0 };
    for (const item of allHistorical) {
      if (selectedYear !== "all" && item.listedYear !== selectedYear) continue;
      counts.all += 1;
      counts[item.propertyType] = (counts[item.propertyType] ?? 0) + 1;
    }
    return counts;
  }, [allHistorical, selectedYear]);

  // Apply all non-month filters first so month tabs & activity bars reflect active filters
  const baseFiltered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const budgetLimit = maxBudget === "any" ? null : Number(maxBudget);
    const bathMin = minBaths === "any" ? null : Number(minBaths);
    const sqftMin = minSqft === "any" ? null : Number(minSqft);

    return allHistorical.filter((item) => {
      if (selectedYear !== "all" && item.listedYear !== selectedYear) return false;
      if (propType !== "all" && item.propertyType !== propType) return false;
      if (area === "west" && item.side !== "west") return false;
      if (area === "east" && item.side !== "east") return false;
      if ((area === "49503" || area === "49506") && item.zipCode !== area) {
        return false;
      }
      if (beds !== "any") {
        if (item.beds === null) return false;
        if (beds === "4+" ? item.beds < 4 : item.beds !== Number(beds)) {
          return false;
        }
      }
      if (budgetLimit !== null && item.price > budgetLimit) return false;
      if (bathMin !== null && (item.baths === null || item.baths < bathMin)) {
        return false;
      }
      if (sqftMin !== null && (item.sqft === null || item.sqft < sqftMin)) {
        return false;
      }
      if (q) {
        const hay = `${item.streetLine} ${item.address} ${item.zipCode} ${item.propertyType} ${item.side}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    allHistorical,
    selectedYear,
    propType,
    area,
    beds,
    maxBudget,
    minBaths,
    minSqft,
    query,
  ]);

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
    const byMonth =
      activeMonth === "all"
        ? baseFiltered
        : baseFiltered.filter(
            (item) => item.listedMonth.slice(5, 7) === activeMonth
          );

    return [...byMonth].sort((a, b) => {
      if (sortBy === "date-desc") {
        return b.listedDate.localeCompare(a.listedDate) || a.price - b.price;
      }
      if (sortBy === "date-asc") {
        return a.listedDate.localeCompare(b.listedDate) || a.price - b.price;
      }
      if (sortBy === "price-asc") {
        return a.price - b.price || b.listedDate.localeCompare(a.listedDate);
      }
      if (sortBy === "price-desc") {
        return b.price - a.price || b.listedDate.localeCompare(a.listedDate);
      }
      if (sortBy === "dom-asc") {
        const da = a.daysOnMarket ?? Number.MAX_SAFE_INTEGER;
        const db = b.daysOnMarket ?? Number.MAX_SAFE_INTEGER;
        return da - db || a.price - b.price;
      }
      if (sortBy === "sqft-desc") {
        return (b.sqft ?? 0) - (a.sqft ?? 0) || a.price - b.price;
      }
      return 0;
    });
  }, [baseFiltered, activeMonth, sortBy]);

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
      {/* Season Selector + Property Type Pills + Mobile Filters Toggle */}
      <div className="historical-top-row">
        <div className="filter-group" role="group" aria-label="Historical season">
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

        <button
          type="button"
          className={`mobile-filters-btn ${
            mobileFiltersOpen || activeAdvancedFilterCount > 0
              ? "mobile-filters-btn--active"
              : ""
          }`}
          aria-expanded={mobileFiltersOpen}
          aria-controls="historical-advanced-filters"
          onClick={() => setMobileFiltersOpen((open) => !open)}
        >
          <SlidersIcon size={15} />
          <span>
            Filters
            {activeAdvancedFilterCount > 0
              ? ` (${activeAdvancedFilterCount})`
              : ""}
          </span>
        </button>
      </div>

      {/* Month-by-Month Tabs with Live Activity Bars */}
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

      {/* Property Type Filter Pills */}
      <div
        className="filter-group filter-group--scroll"
        role="group"
        aria-label="Historical property type"
      >
        <span className="filter-label">Type</span>
        {PROPERTY_TYPES.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`filter-pill ${
              propType === t.key ? "filter-pill--active" : ""
            }`}
            aria-pressed={propType === t.key}
            onClick={() => setPropType(t.key)}
          >
            {t.label}
            <span className="pill-count tabular-nums">
              {typeCounts[t.key] ?? 0}
            </span>
          </button>
        ))}
      </div>

      {/* Search Input */}
      <div className="search-row-mobile">
        <label className="search-field">
          <span className="sr-only">Search street address or ZIP code</span>
          <SearchIcon size={15} />
          <input
            id="historical-search"
            name="historical-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search street, Cherry St, Bridge St, 49504..."
          />
        </label>
      </div>

      {/* Advanced Filters (collapsible on mobile, always visible on desktop) */}
      <div
        id="historical-advanced-filters"
        className={`advanced-filters ${
          mobileFiltersOpen ? "advanced-filters--open" : ""
        }`}
      >
        <div className="controls-row">
          <div className="filter-group" role="group" aria-label="Historical bedrooms">
            {BED_OPTIONS.map((option) => (
              <button
                key={option.key}
                type="button"
                className={`filter-pill filter-pill--compact ${
                  beds === option.key ? "filter-pill--active" : ""
                }`}
                aria-pressed={beds === option.key}
                onClick={() => setBeds(option.key)}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="select-group">
            <select
              aria-label="Filter historical area or ZIP"
              className="control-select"
              value={area}
              onChange={(e) => setArea(e.target.value as AreaFilter)}
            >
              {AREA_OPTIONS.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter historical max rent"
              className="control-select"
              value={maxBudget}
              onChange={(e) => setMaxBudget(e.target.value as BudgetFilter)}
            >
              {BUDGET_OPTIONS.map((b) => (
                <option key={b.key} value={b.key}>
                  {b.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter historical minimum bathrooms"
              className="control-select"
              value={minBaths}
              onChange={(e) => setMinBaths(e.target.value as BathFilter)}
            >
              {BATH_OPTIONS.map((b) => (
                <option key={b.key} value={b.key}>
                  {b.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter historical minimum square footage"
              className="control-select"
              value={minSqft}
              onChange={(e) => setMinSqft(e.target.value as SqftFilter)}
            >
              {SQFT_OPTIONS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort historical listings"
              className="control-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
            >
              {SORT_OPTIONS.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>

            {hasAnyFilter && (
              <button
                type="button"
                className="text-reset-btn"
                onClick={resetFilters}
              >
                Reset filters
              </button>
            )}
          </div>
        </div>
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
            Try switching to another month tab, season, or resetting your active
            filters.
          </p>
          <button type="button" className="primary-cta" onClick={resetFilters}>
            Reset filters
          </button>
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
