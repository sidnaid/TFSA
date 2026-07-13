"use client";

import { useState, useMemo, useEffect, useRef } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
 
/* ============================================================
   1. CALCULATION LAYER  (pure, no UI — lib/tfsa.js in Next.js)
   ============================================================ */
 
export const RISK_TIERS = {
  conservative: { label: "Conservative", rate: 0.03, blurb: "Bonds, GICs, cash" },
  medium: { label: "Medium", rate: 0.06, blurb: "Balanced index portfolio" },
  high: { label: "High", rate: 0.09, blurb: "Equity-weighted, higher volatility" },
};
 
export const COMPOUNDS_PER_YEAR = 12;
export const ANNUAL_TFSA_LIMIT = 7000; // 2026 CRA annual contribution limit
 
/**
 * A = P(1 + r/n)^(nt) + PMT * ((1 + r/n)^(nt) - 1) / (r/n)
 */
export function futureValue({ principal, monthly, annualRate, years }) {
  const n = COMPOUNDS_PER_YEAR;
  const i = annualRate / n;
  const periods = n * years;
  if (i === 0) return principal + monthly * periods;
  const growth = Math.pow(1 + i, periods);
  return principal * growth + monthly * ((growth - 1) / i);
}
 
/** Year-by-year series: what you put in vs. what the account earned. */
export function buildProjection({ principal, monthly, annualRate, years }) {
  const series = [];
  for (let y = 0; y <= years; y++) {
    const balance = futureValue({ principal, monthly, annualRate, years: y });
    const contributed = principal + monthly * 12 * y;
    series.push({
      year: y,
      contributed: Math.round(contributed),
      growth: Math.round(balance - contributed),
      balance: Math.round(balance),
    });
  }
  return series;
}
 
const cad = (v, decimals = 0) =>
  new Intl.NumberFormat("en-CA", {
    style: "currency",
    currency: "CAD",
    maximumFractionDigits: decimals,
    minimumFractionDigits: decimals,
  }).format(v);
 
/* ============================================================
   2. PRIMITIVES
   ============================================================ */
 
function useCountUp(value, duration = 650) {
  const [display, setDisplay] = useState(value);
  const from = useRef(value);
  const raf = useRef(null);
 
  useEffect(() => {
    const reduce =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      setDisplay(value);
      from.current = value;
      return;
    }
    const start = performance.now();
    const origin = from.current;
    const delta = value - origin;
 
    const tick = (now) => {
      const t = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(origin + delta * eased);
      if (t < 1) raf.current = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [value, duration]);
 
  return display;
}
 
function Slider({ label, value, min, max, step, onChange, format, hint }) {
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <div className="tfsa-field">
      <div className="tfsa-field-head">
        <label htmlFor={label}>{label}</label>
        <output className="tfsa-field-value">{format(value)}</output>
      </div>
      <input
        id={label}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{ "--fill": `${pct}%` }}
        className="tfsa-range"
      />
      <div className="tfsa-field-foot">
        <span>{format(min)}</span>
        {hint ? <span className="tfsa-hint">{hint}</span> : <span />}
        <span>{format(max)}</span>
      </div>
    </div>
  );
}
 
function RiskSelector({ value, onChange }) {
  const keys = Object.keys(RISK_TIERS);
  const index = keys.indexOf(value);
  return (
    <div className="tfsa-field">
      <div className="tfsa-field-head">
        <label>Risk profile</label>
        <output className="tfsa-field-value">
          {(RISK_TIERS[value].rate * 100).toFixed(0)}% / yr
        </output>
      </div>
      <div className="tfsa-segment" role="radiogroup" aria-label="Risk profile">
        <span
          className="tfsa-segment-thumb"
          style={{ transform: `translateX(${index * 100}%)` }}
          aria-hidden="true"
        />
        {keys.map((k) => (
          <button
            key={k}
            role="radio"
            aria-checked={value === k}
            onClick={() => onChange(k)}
            className={value === k ? "tfsa-seg is-active" : "tfsa-seg"}
          >
            {RISK_TIERS[k].label}
          </button>
        ))}
      </div>
      <div className="tfsa-field-foot">
        <span className="tfsa-hint">{RISK_TIERS[value].blurb}</span>
      </div>
    </div>
  );
}
 
function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  return (
    <div className="tfsa-tip">
      <div className="tfsa-tip-year">Year {label}</div>
      <div className="tfsa-tip-row">
        <span className="tfsa-dot tfsa-dot-blue" />
        Contributed<b>{cad(d.contributed)}</b>
      </div>
      <div className="tfsa-tip-row">
        <span className="tfsa-dot tfsa-dot-violet" />
        Tax-free growth<b>{cad(d.growth)}</b>
      </div>
      <div className="tfsa-tip-total">
        Balance<b>{cad(d.balance)}</b>
      </div>
    </div>
  );
}
 
function GrowthChart({ data }) {
  return (
    <div className="tfsa-chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 4, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="gBlue" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#5B8CFF" stopOpacity={0.5} />
              <stop offset="100%" stopColor="#5B8CFF" stopOpacity={0.04} />
            </linearGradient>
            <linearGradient id="gViolet" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#B36CFF" stopOpacity={0.65} />
              <stop offset="100%" stopColor="#B36CFF" stopOpacity={0.06} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgba(146,166,255,0.08)" vertical={false} />
          <XAxis
            dataKey="year"
            tick={{ fill: "#6F7CA6", fontSize: 11, fontFamily: "ui-monospace, monospace" }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(y) => (y === 0 ? "now" : `${y}y`)}
            minTickGap={18}
          />
          <YAxis
            tick={{ fill: "#6F7CA6", fontSize: 11, fontFamily: "ui-monospace, monospace" }}
            axisLine={false}
            tickLine={false}
            width={56}
            tickFormatter={(v) =>
              v >= 1000000 ? `${(v / 1000000).toFixed(1)}M` : `${Math.round(v / 1000)}k`
            }
          />
          <Tooltip content={<ChartTooltip />} cursor={{ stroke: "rgba(179,108,255,0.35)" }} />
          <Area
            type="monotone"
            dataKey="contributed"
            stackId="1"
            stroke="#5B8CFF"
            strokeWidth={1.5}
            fill="url(#gBlue)"
            isAnimationActive={false}
          />
          <Area
            type="monotone"
            dataKey="growth"
            stackId="1"
            stroke="#B36CFF"
            strokeWidth={2}
            fill="url(#gViolet)"
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
 
/* ============================================================
   3. PAGE  (app/page.jsx in Next.js)
   ============================================================ */
 
export default function TFSACalculator() {
  const [principal, setPrincipal] = useState(10000);
  const [monthly, setMonthly] = useState(500);
  const [years, setYears] = useState(25);
  const [risk, setRisk] = useState("medium");
  const [touched, setTouched] = useState(false);
 
  const track = (setter) => (v) => {
    setTouched(true);
    setter(v);
  };
 
  const rate = RISK_TIERS[risk].rate;
  const data = useMemo(
    () => buildProjection({ principal, monthly, annualRate: rate, years }),
    [principal, monthly, rate, years]
  );
 
  const final = data[data.length - 1];
  const animatedBalance = useCountUp(final.balance);
  const animatedGrowth = useCountUp(final.growth);
  const overLimit = monthly * 12 > ANNUAL_TFSA_LIMIT;
 
  return (
    <main className="tfsa-root">
      <div className="tfsa-aurora" aria-hidden="true" />
 
      <div className="tfsa-shell">
        <header className="tfsa-head">
          <span className="tfsa-eyebrow">Tax-Free Savings Account</span>
          <h1>
            Every dollar it earns
            <br />
            <em>stays yours.</em>
          </h1>
          <p>
            Move the sliders. Watch the violet band — that's growth the CRA never
            touches.
          </p>
        </header>
 
        <section className="tfsa-grid">
          {/* ---------- Controls ---------- */}
          <div className="tfsa-card tfsa-controls">
            <Slider
              label="Initial investment"
              value={principal}
              min={0}
              max={100000}
              step={500}
              onChange={track(setPrincipal)}
              format={(v) => cad(v)}
            />
            <Slider
              label="Monthly contribution"
              value={monthly}
              min={0}
              max={2000}
              step={25}
              onChange={track(setMonthly)}
              format={(v) => cad(v)}
              hint={overLimit ? "Above the $7,000 annual TFSA room" : null}
            />
            <Slider
              label="Duration"
              value={years}
              min={1}
              max={40}
              step={1}
              onChange={track(setYears)}
              format={(v) => `${v} ${v === 1 ? "year" : "years"}`}
            />
            <RiskSelector value={risk} onChange={track(setRisk)} />
          </div>
 
          {/* ---------- Results ---------- */}
          <div className="tfsa-card tfsa-results">
            <div className="tfsa-readout">
              <span className="tfsa-label">Balance in {years} years</span>
              <div className="tfsa-total">{cad(animatedBalance)}</div>
              <div className="tfsa-split">
                <span>
                  <i className="tfsa-dot tfsa-dot-blue" />
                  {cad(final.contributed)} contributed
                </span>
                <span className="tfsa-growth">
                  <i className="tfsa-dot tfsa-dot-violet" />
                  {cad(animatedGrowth)} earned, tax-free
                </span>
              </div>
            </div>
 
            <GrowthChart data={data} />
 
            <dl className="tfsa-assumptions">
              <div>
                <dt>Return</dt>
                <dd>{(rate * 100).toFixed(0)}% annual, {RISK_TIERS[risk].label.toLowerCase()}</dd>
              </div>
              <div>
                <dt>Compounding</dt>
                <dd>Monthly (12×/year)</dd>
              </div>
              <div>
                <dt>Contributions</dt>
                <dd>Start of each month</dd>
              </div>
              <div>
                <dt>Not modelled</dt>
                <dd>Fees, inflation, market swings</dd>
              </div>
            </dl>
 
            <div className={touched ? "tfsa-cta is-open" : "tfsa-cta"}>
              <button className="tfsa-button">Get the detailed report</button>
              <p>
                A projection, not a promise. Returns are illustrative and this isn't
                financial advice.
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
 
/* ============================================================
   4. STYLES  (globals.css / tailwind.config theme in Next.js)
   ============================================================ */
 
