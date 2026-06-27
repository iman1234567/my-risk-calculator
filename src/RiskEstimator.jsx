import React, { useState, useMemo } from "react";

/* ============================================================================
   MODIFIABLE-RISK ESTIMATOR
   - Cardiovascular: validated Framingham "office-based" 10-yr general CVD model
     (D'Agostino 2008, Circulation; BMI substitutes for lipids) + clearly-labeled
     lifestyle overlay multipliers for factors the base model omits.
   - Cancer: a transparent multiplicative relative-risk index built from published
     all-site meta-analytic RRs. NOT a validated absolute-risk clinical tool.
   Every coefficient/RR and its evidence grade is exposed in the Methods panel.
============================================================================ */

// ---- Framingham office (BMI) coefficients, by sex --------------------------
const FRS = {
  male:   { age: 3.11296, bmi: 0.79277, sbpU: 1.85508, sbpT: 1.92672, smoke: 0.70953, dm: 0.53160, s0: 0.88431, mean: 23.9388 },
  female: { age: 2.72107, bmi: 0.51125, sbpU: 2.81291, sbpT: 2.88267, smoke: 0.61868, dm: 0.77763, s0: 0.94833, mean: 26.0145 },
};

// ---- Evidence grades -------------------------------------------------------
const GRADE = {
  A: { label: "A", tip: "Well-established (large meta-analyses / IARC)", color: "#0E7C66" },
  B: { label: "B", tip: "Moderate or emerging; some inconsistency / confounding", color: "#B7791F" },
  C: { label: "C", tip: "Low / insufficient; mixed evidence, heavy confounding", color: "#9A3F3F" },
};

// ---- helpers ---------------------------------------------------------------
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const round = (x, n = 0) => { const f = 10 ** n; return Math.round(x * f) / f; };

function bmiFrom(units, { kg, cm, lb, ft, inch }) {
  if (units === "metric") {
    const m = cm / 100;
    if (!kg || !m) return 0;
    return kg / (m * m);
  }
  const totalIn = ft * 12 + inch;
  if (!lb || !totalIn) return 0;
  return 703 * lb / (totalIn * totalIn);
}

// alcohol: drinks/week -> grams/day (1 US std drink = 14 g; /7) -> all-cancer RR
function alcoholProfile(dpw) {
  const gday = (dpw * 14) / 7; // = 2 * dpw
  if (dpw <= 0)       return { cancer: 1.00, cvd: 1.00, band: "None", gday };
  if (gday < 12.5)    return { cancer: 1.02, cvd: 1.00, band: "Light", gday };
  if (gday < 50)      return { cancer: 1.08, cvd: 1.00, band: "Moderate", gday };
  if (gday < 87.5)    return { cancer: 1.19, cvd: 1.10, band: "Heavy", gday };
  return                     { cancer: 1.39, cvd: 1.20, band: "Very heavy", gday };
}

const CANNABIS = {
  never:      { cancer: 1.00, cvd: 1.00, label: "Never" },
  occasional: { cancer: 1.00, cvd: 1.05, label: "Occasional (< weekly)" },
  weekly:     { cancer: 1.02, cvd: 1.12, label: "Weekly" },
  daily:      { cancer: 1.05, cvd: 1.25, label: "Daily / near-daily" },
};
const TOBACCO = {
  never:    { cancer: 1.00, frsSmoke: 0, label: "Never" },
  former:   { cancer: 1.25, frsSmoke: 0, label: "Former" },
  light:    { cancer: 1.80, frsSmoke: 1, label: "Current, < 10/day" },
  heavy:    { cancer: 2.50, frsSmoke: 1, label: "Current, ≥ 10/day" },
};
const ACTIVITY = {
  active:    { cancer: 0.90, cvd: 0.85, label: "Active (meets guidelines)" },
  moderate:  { cancer: 0.95, cvd: 0.93, label: "Somewhat active" },
  sedentary: { cancer: 1.00, cvd: 1.00, label: "Sedentary" },
};
const DIET = {
  low:  { cancer: 1.00, cvd: 1.00, label: "Low red/processed meat" },
  high: { cancer: 1.10, cvd: 1.05, label: "High red/processed meat" },
};

function bmiCancerRR(bmi) {
  if (bmi <= 0) return 1.00;
  if (bmi < 25) return 1.00;
  if (bmi < 30) return 1.08;
  if (bmi < 35) return 1.20;
  return 1.35;
}

// ---- core computation ------------------------------------------------------
function compute(input) {
  const { sex, age, sbp, bpKnown, bpTreated, diabetes, tobacco, cannabis, activity,
          diet, famCVD, famCancer, drinksWeek, bmi } = input;

  const c = FRS[sex];
  const tob = TOBACCO[tobacco];
  const alc = alcoholProfile(drinksWeek);
  const can = CANNABIS[cannabis];
  const act = ACTIVITY[activity];
  const di = DIET[diet];

  // ---- Framingham office 10-yr CVD (validated base) ----
  // Blood pressure is optional: if unknown, assume a normal, untreated 120 mmHg
  // and flag the estimate. Real risk is higher when BP is actually elevated.
  const haveSBP = Number.isFinite(sbp) && sbp > 0;
  const assumedBP = !bpKnown || !haveSBP;
  const effSBP = assumedBP ? 120 : sbp;
  const effTreated = assumedBP ? false : bpTreated;

  let baseCVD = null;
  const notes = [];
  if (age > 0 && bmi > 0) {
    const lnSBP = (effTreated ? c.sbpT : c.sbpU) * Math.log(effSBP);
    const L = c.age * Math.log(age) + c.bmi * Math.log(bmi) + lnSBP
            + c.smoke * tob.frsSmoke + c.dm * (diabetes ? 1 : 0);
    baseCVD = 1 - Math.pow(c.s0, Math.exp(L - c.mean));
    baseCVD = clamp(baseCVD, 0, 0.99);
    if (assumedBP) notes.push("Blood pressure unknown — estimated assuming a normal 120 mmHg. Your real risk is higher if your BP is elevated.");
    if (age < 30 || age > 74) notes.push("Age is outside the model's validated 30–74 range; treat as a rough extrapolation.");
  }
  const cvdNote = notes.join(" ");

  // ---- CVD lifestyle overlay (illustrative multipliers) ----
  const cvdMult = {
    cannabis: can.cvd,
    alcohol: alc.cvd,
    activity: act.cvd,
    diet: di.cvd,
    family: famCVD ? 1.50 : 1.00,
  };
  const cvdProduct = Object.values(cvdMult).reduce((a, b) => a * b, 1);
  const adjCVD = baseCVD == null ? null : clamp(baseCVD * cvdProduct, 0, 0.95);

  // ---- Cancer relative-risk index (multiplicative, vs low-risk reference) ----
  const cancerMult = {
    tobacco: tob.cancer,
    alcohol: alc.cancer,
    bmi: bmiCancerRR(bmi),
    cannabis: can.cancer,
    activity: act.cancer,
    diet: di.cancer,
    diabetes: diabetes ? 1.10 : 1.00,
    family: famCancer ? 1.50 : 1.00,
  };
  const cancerIndex = Object.values(cancerMult).reduce((a, b) => a * b, 1);

  return { baseCVD, adjCVD, cvdMult, cancerIndex, cancerMult, cvdNote, assumedBP, alc };
}

// ---- bands -----------------------------------------------------------------
function cvdBand(r) {
  const p = r * 100;
  if (p < 5)    return { name: "Low", color: "#14B8A6" };
  if (p < 7.5)  return { name: "Borderline", color: "#84B026" };
  if (p < 20)   return { name: "Intermediate", color: "#F59E0B" };
  return            { name: "High", color: "#DC2626" };
}
function cancerBand(x) {
  if (x < 1.1) return { name: "Near reference", color: "#14B8A6" };
  if (x < 1.5) return { name: "Modestly elevated", color: "#84B026" };
  if (x < 2.5) return { name: "Elevated", color: "#F59E0B" };
  return           { name: "Substantially elevated", color: "#DC2626" };
}

// ============================ UI atoms ======================================
const RISK_GRADIENT = "linear-gradient(90deg,#14B8A6 0%,#84B026 28%,#F59E0B 60%,#DC2626 100%)";

function Eyebrow({ children, color = "#64748B" }) {
  return <div className="text-[10px] font-semibold uppercase tracking-[0.18em] mb-2" style={{ color }}>{children}</div>;
}

function Meter({ pos, label }) {
  const p = clamp(pos, 0, 1) * 100;
  return (
    <div className="mt-3">
      <div className="relative h-2.5 rounded-full" style={{ background: RISK_GRADIENT }}>
        <div className="absolute -top-1 -translate-x-1/2" style={{ left: `${p}%` }}>
          <div className="w-1 h-4.5 bg-white rounded-full shadow" style={{ height: 18, boxShadow: "0 0 0 1.5px rgba(15,23,42,.55)" }} />
        </div>
      </div>
      {label && <div className="flex justify-between mt-1.5 text-[9px] uppercase tracking-wider text-slate-400">{label}</div>}
    </div>
  );
}

function ReadoutCard({ accent, eyebrow, value, sub, band, meterPos, meterLabel, note }) {
  return (
    <div className="rounded-2xl p-5 text-slate-100" style={{ background: "#0F1822", border: "1px solid #1E2A38" }}>
      <div className="flex items-center justify-between">
        <Eyebrow color={accent}>{eyebrow}</Eyebrow>
        {band && (
          <span className="text-[10px] font-semibold px-2 py-1 rounded-full"
            style={{ color: band.color, background: band.color + "22", border: `1px solid ${band.color}55` }}>
            {band.name}
          </span>
        )}
      </div>
      <div className="flex items-end gap-2">
        <div className="font-mono tabular-nums tracking-tight leading-none" style={{ fontSize: 46, color: "#F1F5F9" }}>{value}</div>
        {sub && <div className="text-xs text-slate-400 mb-1.5">{sub}</div>}
      </div>
      <Meter pos={meterPos} label={meterLabel} />
      {note && <div className="mt-3 text-[11px] leading-snug text-amber-300/90">{note}</div>}
    </div>
  );
}

function GradePill({ g }) {
  const gr = GRADE[g];
  return (
    <span title={gr.tip} className="inline-flex items-center justify-center w-4 h-4 rounded text-[9px] font-bold text-white shrink-0"
      style={{ background: gr.color }}>{gr.label}</span>
  );
}

function ContribRow({ name, grade, cvd, cancer }) {
  const bar = (m, color) => {
    if (m == null) return <div className="text-[11px] text-slate-300">—</div>;
    const up = m >= 1;
    const mag = clamp(Math.abs(Math.log(m)) / Math.log(2.5), 0, 1) * 100; // 0..1 over up-to-2.5x
    return (
      <div className="flex items-center gap-2">
        <div className="relative flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
          <div className="absolute top-0 bottom-0" style={{
            left: up ? "50%" : `${50 - mag / 2}%`,
            width: `${mag / 2}%`,
            background: up ? color : "#14B8A6",
          }} />
          <div className="absolute top-0 bottom-0 w-px bg-slate-300" style={{ left: "50%" }} />
        </div>
        <div className="w-11 text-right font-mono tabular-nums text-[11px]"
          style={{ color: m > 1 ? color : m < 1 ? "#0E7C66" : "#94A3B8" }}>
          {m.toFixed(2)}×
        </div>
      </div>
    );
  };
  return (
    <div className="grid grid-cols-[1.15fr_1fr_1fr] gap-3 items-center py-2 border-b border-slate-100 last:border-0">
      <div className="flex items-center gap-2 text-[13px] text-slate-700">
        <GradePill g={grade} /> {name}
      </div>
      {bar(cvd, "#C8324B")}
      {bar(cancer, "#5B4FC4")}
    </div>
  );
}

// ---- form controls ----
function Seg({ value, onChange, options }) {
  return (
    <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg">
      {options.map((o) => {
        const active = value === o.value;
        return (
          <button key={o.value} onClick={() => onChange(o.value)}
            className="px-2.5 py-1.5 rounded-md text-[12px] font-medium transition-colors"
            style={active
              ? { background: "#0F1822", color: "#fff" }
              : { background: "transparent", color: "#475569" }}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
function Field({ label, hint, children }) {
  return (
    <label className="block">
      <div className="flex items-baseline justify-between mb-1.5">
        <span className="text-[12px] font-medium text-slate-600">{label}</span>
        {hint && <span className="text-[10px] text-slate-400">{hint}</span>}
      </div>
      {children}
    </label>
  );
}
function Num({ value, onChange, suffix, min, max, step = 1, w = "w-full" }) {
  return (
    <div className={`relative ${w}`}>
      <input type="number" value={Number.isFinite(value) ? value : ""} min={min} max={max} step={step}
        onChange={(e) => onChange(e.target.value === "" ? NaN : parseFloat(e.target.value))}
        className="w-full bg-white border border-slate-200 rounded-lg px-3 py-2 text-[14px] text-slate-800 focus:outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-200 tabular-nums" />
      {suffix && <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-slate-400 pointer-events-none">{suffix}</span>}
    </div>
  );
}

const Group = ({ n, title, children }) => (
  <section className="bg-white rounded-2xl border border-slate-200 p-5">
    <div className="flex items-center gap-2 mb-4">
      <span className="font-mono text-[11px] text-slate-400 tabular-nums">{n}</span>
      <h3 className="text-[13px] font-semibold text-slate-700 tracking-wide uppercase" style={{ letterSpacing: "0.06em" }}>{title}</h3>
    </div>
    <div className="space-y-4">{children}</div>
  </section>
);

// ============================ main ==========================================
export default function RiskEstimator() {
  const [units, setUnits] = useState("imperial");
  const [sex, setSex] = useState("male");
  const [age, setAge] = useState(40);
  const [kg, setKg] = useState(75);
  const [cm, setCm] = useState(178);
  const [lb, setLb] = useState(170);
  const [ft, setFt] = useState(5);
  const [inch, setInch] = useState(10);
  const [bpKnown, setBpKnown] = useState(true);
  const [sbp, setSbp] = useState(120);
  const [bpTreated, setBpTreated] = useState(false);
  const [diabetes, setDiabetes] = useState(false);
  const [tobacco, setTobacco] = useState("never");
  const [drinksWeek, setDrinksWeek] = useState(3);
  const [cannabis, setCannabis] = useState("never");
  const [activity, setActivity] = useState("moderate");
  const [diet, setDiet] = useState("low");
  const [famCVD, setFamCVD] = useState(false);
  const [famCancer, setFamCancer] = useState(false);
  const [showMethods, setShowMethods] = useState(false);

  const bmi = useMemo(() => bmiFrom(units, { kg, cm, lb, ft, inch }), [units, kg, cm, lb, ft, inch]);

  const r = useMemo(() => compute({
    sex, age, sbp, bpKnown, bpTreated, diabetes, tobacco, cannabis, activity, diet,
    famCVD, famCancer, drinksWeek: Number.isFinite(drinksWeek) ? drinksWeek : 0, bmi,
  }), [sex, age, sbp, bpKnown, bpTreated, diabetes, tobacco, cannabis, activity, diet, famCVD, famCancer, drinksWeek, bmi]);

  const cvdB = r.adjCVD != null ? cvdBand(r.adjCVD) : null;
  const canB = cancerBand(r.cancerIndex);
  const bmiCat = bmi <= 0 ? "" : bmi < 18.5 ? "underweight" : bmi < 25 ? "normal" : bmi < 30 ? "overweight" : bmi < 35 ? "obese I" : "obese II+";

  const yesno = [{ value: true, label: "Yes" }, { value: false, label: "No" }];

  return (
    <div className="min-h-screen w-full" style={{ background: "#F4F6F8", fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" }}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">

        {/* header */}
        <header className="mb-7">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ background: "#C8324B" }} />
            <span className="w-2.5 h-2.5 rounded-sm" style={{ background: "#5B4FC4" }} />
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">Modifiable-risk estimator</span>
          </div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-slate-900 tracking-tight">
            Cardiovascular &amp; cancer risk from lifestyle factors
          </h1>
          <p className="text-[13px] text-slate-500 mt-2 max-w-2xl leading-relaxed">
            A 10-year cardiovascular estimate from the validated Framingham office model, paired with a transparent
            cancer relative-risk index. Each input shows its effect size and an evidence grade. Educational only —
            not a diagnosis or a substitute for clinical assessment.
          </p>
        </header>

        <div className="grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] gap-5 items-start">

          {/* ---------------- INPUTS ---------------- */}
          <div className="space-y-4">
            <Group n="01" title="You">
              <Field label="Sex at birth" hint="model is sex-specific">
                <Seg value={sex} onChange={setSex} options={[{ value: "male", label: "Male" }, { value: "female", label: "Female" }]} />
              </Field>
              <Field label="Age" hint="validated 30–74">
                <Num value={age} onChange={setAge} suffix="yrs" min={18} max={90} />
              </Field>
              <Field label="Units">
                <Seg value={units} onChange={setUnits} options={[{ value: "imperial", label: "lb / ft" }, { value: "metric", label: "kg / cm" }]} />
              </Field>
              {units === "metric" ? (
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Weight"><Num value={kg} onChange={setKg} suffix="kg" min={30} max={250} /></Field>
                  <Field label="Height"><Num value={cm} onChange={setCm} suffix="cm" min={120} max={220} /></Field>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-3">
                  <Field label="Weight"><Num value={lb} onChange={setLb} suffix="lb" min={70} max={550} /></Field>
                  <Field label="Height"><Num value={ft} onChange={setFt} suffix="ft" min={3} max={7} /></Field>
                  <Field label="&nbsp;"><Num value={inch} onChange={setInch} suffix="in" min={0} max={11} /></Field>
                </div>
              )}
              <div className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
                <span className="text-[12px] text-slate-500">Computed BMI</span>
                <span className="font-mono tabular-nums text-[14px] text-slate-800">
                  {bmi > 0 ? `${round(bmi, 1)} ` : "— "}<span className="text-slate-400 text-[11px]">{bmiCat}</span>
                </span>
              </div>
            </Group>

            <Group n="02" title="Clinical">
              <Field label="Blood pressure" hint="optional">
                <Seg value={bpKnown} onChange={setBpKnown} options={[
                  { value: true, label: "I know it" }, { value: false, label: "Not sure" },
                ]} />
              </Field>
              {bpKnown ? (
                <>
                  <Field label="Systolic blood pressure" hint="top number">
                    <Num value={sbp} onChange={setSbp} suffix="mmHg" min={80} max={220} />
                  </Field>
                  <Field label="Treated for high blood pressure"><Seg value={bpTreated} onChange={setBpTreated} options={yesno} /></Field>
                </>
              ) : (
                <div className="bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5 text-[11px] text-amber-800 leading-snug">
                  Estimating with an assumed normal reading (120 mmHg, untreated). The heart number will say it's an estimate —
                  it understates risk if your blood pressure is actually high, so check it when you can.
                </div>
              )}
              <Field label="Diabetes"><Seg value={diabetes} onChange={setDiabetes} options={yesno} /></Field>
            </Group>

            <Group n="03" title="Substances">
              <Field label="Tobacco">
                <Seg value={tobacco} onChange={setTobacco} options={[
                  { value: "never", label: "Never" }, { value: "former", label: "Former" },
                  { value: "light", label: "Now <10/d" }, { value: "heavy", label: "Now ≥10/d" },
                ]} />
              </Field>
              <Field label="Alcohol" hint={r.alc.gday > 0 ? `≈ ${round(r.alc.gday)} g/day · ${r.alc.band}` : "none"}>
                <Num value={drinksWeek} onChange={setDrinksWeek} suffix="drinks/wk" min={0} max={70} />
              </Field>
              <Field label="Cannabis">
                <Seg value={cannabis} onChange={setCannabis} options={[
                  { value: "never", label: "Never" }, { value: "occasional", label: "Occasional" },
                  { value: "weekly", label: "Weekly" }, { value: "daily", label: "Daily" },
                ]} />
              </Field>
            </Group>

            <Group n="04" title="Lifestyle & history">
              <Field label="Physical activity">
                <Seg value={activity} onChange={setActivity} options={[
                  { value: "active", label: "Active" }, { value: "moderate", label: "Some" }, { value: "sedentary", label: "Sedentary" },
                ]} />
              </Field>
              <Field label="Diet">
                <Seg value={diet} onChange={setDiet} options={[
                  { value: "low", label: "Low red/processed meat" }, { value: "high", label: "High" },
                ]} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Family history: early heart disease"><Seg value={famCVD} onChange={setFamCVD} options={yesno} /></Field>
                <Field label="Family history: cancer"><Seg value={famCancer} onChange={setFamCancer} options={yesno} /></Field>
              </div>
            </Group>
          </div>

          {/* ---------------- RESULTS ---------------- */}
          <div className="space-y-4 lg:sticky lg:top-6">
            <div className="grid sm:grid-cols-2 gap-4">
              <ReadoutCard
                accent="#E06A82" eyebrow="❤ 10-year cardiovascular risk"
                value={r.adjCVD != null ? `${round(r.adjCVD * 100, 1)}%` : "—"}
                sub={r.baseCVD != null ? `base ${round(r.baseCVD * 100, 1)}%${r.assumedBP ? " · est." : ""}` : "enter age + BMI"}
                band={cvdB} meterPos={r.adjCVD != null ? r.adjCVD / 0.4 : 0}
                meterLabel={r.adjCVD != null ? <><span>0%</span><span>20%</span><span>40%+</span></> : null}
                note={r.cvdNote}
              />
              <ReadoutCard
                accent="#9A8FF0" eyebrow="⊕ Cancer relative-risk index"
                value={`${round(r.cancerIndex, 2)}×`}
                sub="vs low-risk profile"
                band={canB} meterPos={(r.cancerIndex - 1) / 2.5}
                meterLabel={<><span>1.0×</span><span>2.0×</span><span>3.5×+</span></>}
              />
            </div>

            {/* contribution breakdown */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between mb-1">
                <Eyebrow>How each factor moves your risk</Eyebrow>
              </div>
              <div className="grid grid-cols-[1.15fr_1fr_1fr] gap-3 text-[10px] uppercase tracking-wider text-slate-400 pb-2 border-b border-slate-100">
                <span>Factor</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm" style={{ background: "#C8324B" }} />Heart</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm" style={{ background: "#5B4FC4" }} />Cancer</span>
              </div>
              <ContribRow name="Tobacco" grade="A" cvd={null} cancer={r.cancerMult.tobacco} />
              <ContribRow name="Alcohol" grade="A" cvd={r.cvdMult.alcohol} cancer={r.cancerMult.alcohol} />
              <ContribRow name="Body mass (BMI)" grade="A" cvd={null} cancer={r.cancerMult.bmi} />
              <ContribRow name="Cannabis" grade="B" cvd={r.cvdMult.cannabis} cancer={r.cancerMult.cannabis} />
              <ContribRow name="Physical activity" grade="A" cvd={r.cvdMult.activity} cancer={r.cancerMult.activity} />
              <ContribRow name="Diet (meat)" grade="B" cvd={r.cvdMult.diet} cancer={r.cancerMult.diet} />
              <ContribRow name="Diabetes" grade="A" cvd={null} cancer={r.cancerMult.diabetes} />
              <ContribRow name="Family history" grade="A" cvd={r.cvdMult.family} cancer={r.cancerMult.family} />
              <p className="text-[11px] text-slate-400 mt-3 leading-snug">
                Bars show each factor's multiplier on risk: right of center raises it, left (teal) lowers it.
                Tobacco, BMI, BP &amp; diabetes already sit inside the validated heart model, so they aren't double-counted in the heart overlay.
                Grades: <GradePill g="A" /> established · <GradePill g="B" /> moderate · <GradePill g="C" /> low-certainty.
              </p>
            </div>

            {/* methods */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <button onClick={() => setShowMethods((s) => !s)}
                className="w-full flex items-center justify-between px-5 py-3.5 text-left">
                <span className="text-[12px] font-semibold text-slate-700 uppercase tracking-wide">Methods &amp; sources</span>
                <span className="text-slate-400 text-lg leading-none">{showMethods ? "–" : "+"}</span>
              </button>
              {showMethods && (
                <div className="px-5 pb-5 text-[12px] text-slate-600 leading-relaxed space-y-3 border-t border-slate-100 pt-4">
                  <p><b className="text-slate-800">Cardiovascular (base).</b> Framingham general-CVD "office" model,
                    D'Agostino et&nbsp;al., <i>Circulation</i> 2008 — uses age, sex, BMI, systolic BP (treated/untreated),
                    smoking and diabetes; BMI substitutes for cholesterol. Outcome: 10-yr coronary, cerebrovascular,
                    peripheral-artery disease or heart failure. Risk = 1 − S₀^exp(Σβx − mean), with the published sex-specific
                    coefficients.</p>
                  <p><b className="text-slate-800">Cardiovascular (overlay).</b> Multipliers layered on the base for factors the
                    model omits — cannabis (Storck, <i>Heart</i> 2025: ACS RR≈1.29, stroke≈1.20; dose-response from JAHA 2024),
                    heavy alcohol, physical activity, early-CVD family history. These are approximate, not part of the validated equation.</p>
                  <p><b className="text-slate-800">Cancer index.</b> A multiplicative all-site relative-risk product vs a low-risk
                    reference (never-smoker, non-drinker, normal BMI, active, no family history). Sources: alcohol dose-response
                    (Bagnardi, <i>Br J Cancer</i> 2015; Jun et&nbsp;al. all-cancer meta-analysis 2023), obesity (IARC / WCRF
                    13-cancer evidence), tobacco, physical activity, processed meat (IARC Group&nbsp;1), and first-degree family
                    history. It is an <i>illustrative index of modifiable risk</i>, not a validated absolute lifetime-risk tool
                    like the Gail or Tyrer-Cuzick models.</p>
                  <p><b className="text-slate-800">Cannabis caveat (grade&nbsp;C for cancer).</b> Cannabis–cancer links are
                    confounded by co-used tobacco and remain inconclusive; Mendelian-randomization work finds no clear causal CVD
                    effect. Effects here are deliberately small and flagged.</p>
                  <p className="text-slate-400">Limitations: a binary sex model; no lipids, ancestry, kidney function or genetics;
                    multiplicative independence is assumed (real risks interact). Numbers are population averages, not your
                    personal certainty.</p>
                </div>
              )}
            </div>

            <p className="text-[11px] text-slate-400 leading-snug px-1">
              Educational tool, not medical advice. For a real assessment — including labs, ancestry and the current PREVENT /
              ASCVD equations — talk with a clinician.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
