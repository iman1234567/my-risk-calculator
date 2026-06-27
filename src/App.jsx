import RiskEstimator from './RiskEstimator'

// ─── Affiliate products ───────────────────────────────────────────────────────
// Replace each href with your actual Amazon Associates link.
// Format: https://www.amazon.com/dp/ASIN/?tag=healthriskcal-20
const PRODUCTS = [
  {
    icon: "🩺",
    title: "Home Blood Pressure Monitor",
    desc: "Knowing your systolic number is the single biggest unlock for this calculator — and for your actual heart health.",
    cta: "Shop on Amazon",
    href: "https://www.amazon.com/s?k=blood+pressure+monitor+omron&tag=healthriskcal-20",
  },
  {
    icon: "⌚",
    title: "Fitness Tracker",
    desc: "Track daily activity, heart rate, and sleep — the inputs that move your risk score the most over time.",
    cta: "Shop on Amazon",
    href: "https://www.amazon.com/s?k=fitness+tracker+heart+rate&tag=healthriskcal-20",
  },
  {
    icon: "⚖️",
    title: "Smart Scale with BMI",
    desc: "A Wi-Fi scale logs your BMI and body composition automatically so you can watch the risk number drop.",
    cta: "Shop on Amazon",
    href: "https://www.amazon.com/s?k=smart+scale+bmi&tag=healthriskcal-20",
  },
]

function AffiliateSection() {
  return (
    <section style={{ background: "#0F1822" }} className="py-14 px-4">
      <div className="max-w-5xl mx-auto">
        <div className="text-center mb-8">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500 mb-2">
            Know your numbers
          </p>
          <h2 className="text-xl font-bold text-slate-100">
            Tools that pair well with this calculator
          </h2>
          <p className="text-[13px] text-slate-400 mt-1.5">
            As an Amazon Associate we earn from qualifying purchases — at no extra cost to you.
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-4">
          {PRODUCTS.map((p) => (
            <a
              key={p.title}
              href={p.href}
              target="_blank"
              rel="noopener noreferrer"
              className="block rounded-2xl p-5 transition-colors"
              style={{ background: "#1A2535", border: "1px solid #1E2A38" }}
              onMouseEnter={e => e.currentTarget.style.borderColor = "#C8324B55"}
              onMouseLeave={e => e.currentTarget.style.borderColor = "#1E2A38"}
            >
              <div className="text-3xl mb-3">{p.icon}</div>
              <h3 className="text-[14px] font-semibold text-slate-100 mb-1.5">{p.title}</h3>
              <p className="text-[12px] text-slate-400 leading-relaxed mb-4">{p.desc}</p>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#E06A82]">
                {p.cta} →
              </span>
            </a>
          ))}
        </div>
      </div>
    </section>
  )
}

function Footer() {
  return (
    <footer style={{ background: "#080E17", borderTop: "1px solid #1E2A38" }}
      className="px-4 py-10 text-center">
      <div className="max-w-3xl mx-auto space-y-3">
        <p className="text-[12px] text-slate-500 leading-relaxed">
          <strong className="text-slate-400">Medical disclaimer.</strong> This tool is for educational
          purposes only. It does not constitute medical advice, diagnosis, or treatment. Results are
          population-level estimates, not personal predictions. Always consult a qualified healthcare
          provider for clinical risk assessment.
        </p>
        <p className="text-[11px] text-slate-600">
          © {new Date().getFullYear()} HealthRisk Calculator ·{' '}
          <a href="#privacy-policy" className="underline hover:text-slate-400 transition-colors">Privacy Policy</a>
        </p>
      </div>

      {/* ── Privacy Policy ──────────────────────────────────────────────── */}
      <div id="privacy-policy" className="max-w-3xl mx-auto mt-10 text-left">
        <h2 className="text-[13px] font-semibold text-slate-400 mb-3">Privacy Policy</h2>
        <div className="text-[11px] text-slate-600 leading-relaxed space-y-2">
          <p><strong className="text-slate-500">Last updated: {new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</strong></p>
          <p>This website ("HealthRisk Calculator") is operated for educational purposes. All health data you enter is processed
            entirely in your browser and is never transmitted to or stored on any server.</p>
          <p><strong className="text-slate-500">Information collected.</strong> We do not collect personally identifiable information.
            If you contact us by email, we retain only that email correspondence.</p>
          <p><strong className="text-slate-500">Cookies & advertising.</strong> We use Google AdSense to display advertisements.
            Google may use cookies to serve ads based on your prior visits to this or other websites.
            You may opt out via <a href="https://www.google.com/settings/ads" className="underline" target="_blank" rel="noopener noreferrer">Google's Ads Settings</a>.</p>
          <p><strong className="text-slate-500">Affiliate links.</strong> This site participates in the Amazon Services LLC Associates Program.
            As an Amazon Associate we earn from qualifying purchases. Clicking affiliate links may set cookies on your device.</p>
          <p><strong className="text-slate-500">Analytics.</strong> We may use Google Analytics to understand aggregate traffic patterns.
            No individual health inputs are shared with analytics services.</p>
          <p><strong className="text-slate-500">Third-party links.</strong> We are not responsible for the privacy practices of any
            external websites linked from this site.</p>
          <p><strong className="text-slate-500">Contact.</strong> Questions? Email: <span className="text-slate-400">YOUR-EMAIL@example.com</span></p>
        </div>
      </div>
    </footer>
  )
}

export default function App() {
  return (
    <>
      <RiskEstimator />
      <AffiliateSection />
      <Footer />
    </>
  )
}
