import { useEffect, useState } from 'react';
import Icon from '../components/Icon';

const PHONES = [
  { slot: 1, label: 'Phone 1', hint: 'Sign in as the CEO' },
  { slot: 2, label: 'Phone 2', hint: 'Sign in as staff' },
  { slot: 3, label: 'Phone 3', hint: 'Sign in as staff' },
];

// A typical phone screen in CSS pixels, so the app shows its phone layout.
const W = 390;
const H = 844;
const GAP = 28;

/**
 * Test page: three phone-sized copies of the app side by side. Each frame is named
 * "fieldtrack-device-N", which gives it its own sign-in (see deviceSlot in lib/supabase.ts).
 */
export default function Devices() {
  const [scale, setScale] = useState(1);
  const [reloads, setReloads] = useState([0, 0, 0]);

  useEffect(() => {
    const fit = () => {
      const byWidth = (window.innerWidth - 64 - GAP * 2) / (W * 3);
      const byHeight = (window.innerHeight - 140) / H;
      setScale(Math.max(0.45, Math.min(1, byWidth, byHeight)));
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  return (
    <div className="devices">
      <header className="devices-head">
        <div>
          <h1>Three-phone test</h1>
          <p>
            Sign in on each phone with a different account. Each phone keeps its own sign-in, so you can watch alerts and
            the live feed reach the other phones as you work.
          </p>
        </div>
        <a href="/" className="btn line sm">
          Back to the app
        </a>
      </header>

      <div className="devices-row">
        {PHONES.map((p, i) => (
          <figure key={p.slot} className="device" style={{ width: W * scale }}>
            <figcaption>
              <b>{p.label}</b>
              <span>{p.hint}</span>
              <button
                type="button"
                className="icon-btn"
                aria-label={`Reload ${p.label}`}
                onClick={() => setReloads((r) => r.map((n, j) => (j === i ? n + 1 : n)))}
              >
                <Icon name="refresh" className="h-4 w-4" />
              </button>
            </figcaption>
            <div className="device-frame" style={{ width: W * scale, height: H * scale }}>
              <iframe
                key={reloads[i]}
                name={`fieldtrack-device-${p.slot}`}
                src="/"
                title={p.label}
                allow="geolocation; camera"
                style={{ width: W, height: H, transform: `scale(${scale})` }}
              />
            </div>
          </figure>
        ))}
      </div>
    </div>
  );
}
