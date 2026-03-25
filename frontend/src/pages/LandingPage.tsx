import { Link } from 'react-router-dom';
import { Link2, BarChart2, Globe, Shield, Zap, Users } from 'lucide-react';

const features = [
  { icon: Zap, title: 'Lightning Fast', desc: 'Redis-cached redirects under 10ms. Your users never wait.' },
  { icon: BarChart2, title: 'Deep Analytics', desc: 'Track clicks, countries, devices, browsers, and referrers.' },
  { icon: Globe, title: 'Global Reach', desc: 'GeoIP detection shows exactly where your audience is from.' },
  { icon: Shield, title: 'Secure & Reliable', desc: 'JWT auth, rate limiting, and expiring links built in.' },
  { icon: Link2, title: 'Custom Slugs', desc: 'Create branded short links like short.url/my-campaign.' },
  { icon: Users, title: 'Social Login', desc: 'Sign in with Google or Facebook — no friction.' },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-white">
      {/* Nav */}
      <nav className="flex items-center justify-between px-6 py-4 max-w-6xl mx-auto">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
            <Globe size={16} className="text-white" />
          </div>
          <span className="font-bold text-lg">ShortUrl</span>
        </div>
        <div className="flex items-center gap-3">
          <Link to="/login" className="text-sm font-medium text-gray-600 hover:text-gray-900 px-3 py-2">Sign in</Link>
          <Link to="/register" className="btn-primary text-sm">Get started free</Link>
        </div>
      </nav>

      {/* Hero */}
      <section className="text-center px-6 py-20 max-w-4xl mx-auto">
        <div className="inline-flex items-center gap-2 bg-indigo-50 text-indigo-700 text-sm font-medium px-4 py-1.5 rounded-full mb-6">
          <Zap size={14} />
          Sub-10ms redirects with Redis
        </div>
        <h1 className="text-5xl font-bold text-gray-900 mb-6 leading-tight">
          Shorten URLs.<br />
          <span className="text-indigo-600">Understand your audience.</span>
        </h1>
        <p className="text-xl text-gray-500 mb-10 max-w-2xl mx-auto">
          Create short links in seconds and get detailed analytics on every click — device, location, browser, and more.
        </p>
        <div className="flex items-center justify-center gap-4">
          <Link to="/register" className="btn-primary px-8 py-3 text-base">Start for free</Link>
          <Link to="/login" className="btn-secondary px-8 py-3 text-base">Sign in</Link>
        </div>
      </section>

      {/* Features */}
      <section className="bg-gray-50 py-20 px-6">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl font-bold text-center text-gray-900 mb-12">Everything you need</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="card p-6">
                <div className="w-10 h-10 bg-indigo-100 rounded-xl flex items-center justify-center mb-4">
                  <Icon size={20} className="text-indigo-600" />
                </div>
                <h3 className="font-semibold text-gray-900 mb-2">{title}</h3>
                <p className="text-sm text-gray-500">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="py-20 px-6 text-center">
        <h2 className="text-3xl font-bold text-gray-900 mb-4">Ready to get started?</h2>
        <p className="text-gray-500 mb-8">Create your account in 30 seconds. No credit card required.</p>
        <Link to="/register" className="btn-primary px-10 py-3 text-base">Create free account</Link>
      </section>

      <footer className="border-t border-gray-100 py-8 text-center text-sm text-gray-400">
        © {new Date().getFullYear()} ShortUrl. Built with Node.js, PostgreSQL & Redis.
      </footer>
    </div>
  );
}
