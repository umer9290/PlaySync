import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { apiRequest } from '../api';
import { useAuth } from '../context/AuthContext';
import FacilityArt from '../components/FacilityArt';
import FacilityCard, { FacilityCardSkeleton } from '../components/FacilityCard';
import Icon from '../components/Icon';
import SportIcon from '../components/SportIcon';
import { HOME_SPORTS } from '../sportsData';

const ROLE_HOME = { player: '/search', owner: '/my-facilities', admin: '/admin/facilities' };

const STEPS = [
  {
    icon: 'search',
    title: 'Find a facility',
    text: 'Search by name, area, sport or price. See the map, the photos and the real reviews.',
  },
  {
    icon: 'ticket',
    title: 'Book your slot',
    text: 'Pick a free time slot. It is held for you for 10 minutes while you pay securely online.',
  },
  {
    icon: 'users',
    title: 'Play with others',
    text: 'Short of players? Post your game and let nearby players join with one click.',
  },
];

const PERKS = [
  { icon: 'bolt', title: 'Instant booking', text: 'No phone calls. See free slots and book in seconds.' },
  { icon: 'shield', title: 'Secure payments', text: 'Pay by card with Stripe. Cancel and get refunded.' },
  { icon: 'star', title: 'Real reviews', text: 'Only players who booked can review a facility.' },
  { icon: 'pin', title: 'Near you', text: 'Use your location to see the closest courts first.' },
];

function Home() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [keyword, setKeyword] = useState('');
  const [sport, setSport] = useState('');
  const [featured, setFeatured] = useState(null);

  const isPlayer = Boolean(user) && user.role === 'player';

  // players see a few real facilities on the home page
  useEffect(() => {
    if (!isPlayer) return;
    apiRequest('/api/search/facilities')
      .then((data) => setFeatured(data.facilities.slice(0, 6)))
      .catch(() => setFeatured([]));
  }, [isPlayer]);

  function handleSearch(e) {
    e.preventDefault();
    const params = new URLSearchParams();
    if (keyword.trim()) params.set('q', keyword.trim());
    if (sport) params.set('sport', sport);
    const query = params.toString();
    navigate('/search' + (query ? '?' + query : ''));
  }

  const dashboard = user ? ROLE_HOME[user.role] || '/' : '/register';

  return (
    <div>
      {/* ---------- hero ---------- */}
      <section className="stadium-bg relative overflow-hidden">
        <div className="stadium-lines absolute inset-0 pointer-events-none" />
        <div className="container-x relative grid lg:grid-cols-[1.1fr_0.9fr] gap-12 items-center py-16 lg:py-24">
          <div>
            <span className="reveal inline-flex items-center gap-2 chip text-brand-hot border-brand/40 bg-brand/10">
              <Icon name="sparkle" className="w-4 h-4" /> Sports booking made simple
            </span>
            <h1 className="reveal reveal-1 text-6xl sm:text-7xl lg:text-8xl font-extrabold italic uppercase leading-[0.92] mt-5">
              Book it.
              <br />
              <span className="text-brand-hot">Play it.</span>
              <br />
              Sync up.
            </h1>
            <p className="reveal reveal-2 text-lg text-soft mt-6 max-w-xl">
              Find and book football, cricket, padel and more at courts near you. Short a few
              players? PlaySync finds them for you.
            </p>

            <form
              onSubmit={handleSearch}
              className="reveal reveal-3 glass rounded-2xl p-2.5 mt-8 grid sm:grid-cols-[1.4fr_1fr_auto] gap-2 max-w-2xl"
            >
              <label className="relative">
                <span className="sr-only">Name or area</span>
                <Icon name="search" className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Facility name or area"
                  className="input pl-11 border-transparent bg-white/[0.06]"
                />
              </label>
              <label className="relative">
                <span className="sr-only">Sport</span>
                <select
                  value={sport}
                  onChange={(e) => setSport(e.target.value)}
                  className="input border-transparent bg-white/[0.06]"
                >
                  <option value="">All sports</option>
                  {HOME_SPORTS.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className="btn btn-primary btn-lg">
                <Icon name="search" className="w-5 h-5" /> Search
              </button>
            </form>

            <div className="reveal reveal-4 flex flex-wrap gap-x-8 gap-y-3 mt-8 text-sm text-soft">
              <span className="flex items-center gap-2"><Icon name="check-circle" className="w-5 h-5 text-brand-hot" /> 10 sports</span>
              <span className="flex items-center gap-2"><Icon name="check-circle" className="w-5 h-5 text-brand-hot" /> Pay securely online</span>
              <span className="flex items-center gap-2"><Icon name="check-circle" className="w-5 h-5 text-brand-hot" /> Find players fast</span>
            </div>
          </div>

          {/* collage of drawn facility pictures */}
          <div className="relative hidden lg:block h-[460px]">
            <div className="absolute right-0 top-0 w-[78%] rotate-3 float-slow">
              <div className="rounded-3xl overflow-hidden border border-white/10 shadow-[0_40px_80px_-30px_rgba(225,29,46,0.55)]">
                <FacilityArt sports={['Football']} seed={0} className="w-full aspect-[16/11]" />
              </div>
            </div>
            <div className="absolute left-0 top-[34%] w-[58%] -rotate-3" style={{ animation: 'float-slow 7s ease-in-out infinite 0.8s' }}>
              <div className="rounded-3xl overflow-hidden border border-white/10 shadow-[0_30px_60px_-30px_#000]">
                <FacilityArt sports={['Tennis']} seed={1} className="w-full aspect-[16/11]" />
              </div>
            </div>
            <div className="absolute right-6 bottom-0 w-[50%] rotate-2" style={{ animation: 'float-slow 8s ease-in-out infinite 1.6s' }}>
              <div className="rounded-3xl overflow-hidden border border-white/10 shadow-[0_30px_60px_-30px_#000]">
                <FacilityArt sports={['Basketball']} seed={2} className="w-full aspect-[16/11]" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ---------- sports ---------- */}
      <section className="container-x py-16">
        <div className="flex items-end justify-between gap-4 mb-8">
          <div>
            <p className="label !mb-2 text-brand-hot">Choose your game</p>
            <h2 className="text-4xl sm:text-5xl font-bold uppercase">Browse by sport</h2>
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
          {HOME_SPORTS.map((s, i) => (
            <Link
              key={s}
              to={'/search?sport=' + encodeURIComponent(s)}
              className="group relative card card-hover overflow-hidden aspect-[4/3] flex items-end"
            >
              <FacilityArt sports={[s]} seed={i} showIcon={false} className="art-zoom absolute inset-0 w-full h-full opacity-80" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
              <div className="relative p-4 flex items-center gap-3 w-full">
                <span className="w-10 h-10 rounded-xl bg-brand/90 grid place-items-center shadow-[0_8px_20px_-6px_#e11d2e] group-hover:scale-110 transition-transform">
                  <SportIcon sport={s} className="w-5 h-5 text-white" />
                </span>
                <span className="font-display text-xl font-bold uppercase tracking-wide">{s}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ---------- popular facilities ---------- */}
      <section className="container-x pb-16">
        <div className="flex items-end justify-between gap-4 mb-8">
          <div>
            <p className="label !mb-2 text-brand-hot">Popular right now</p>
            <h2 className="text-4xl sm:text-5xl font-bold uppercase">Featured facilities</h2>
          </div>
          {isPlayer && (
            <Link to="/search" className="btn btn-ghost btn-sm">
              See all <Icon name="arrow-right" className="w-4 h-4" />
            </Link>
          )}
        </div>

        {isPlayer ? (
          featured === null ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((n) => (
                <FacilityCardSkeleton key={n} />
              ))}
            </div>
          ) : featured.length === 0 ? (
            <div className="card p-10 text-center">
              <p className="text-lg font-semibold">No facilities yet</p>
              <p className="text-muted mt-1">Approved facilities will show up here.</p>
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {featured.map((f) => (
                <FacilityCard key={f.id} facility={f} />
              ))}
            </div>
          )
        ) : (
          <div className="card relative overflow-hidden p-8 sm:p-12 text-center">
            <div className="absolute inset-0 opacity-30">
              <FacilityArt sports={['Cricket']} seed={0} showIcon={false} className="w-full h-full" />
            </div>
            <div className="relative">
              <Icon name="building" className="w-10 h-10 mx-auto text-brand-hot" />
              <h3 className="text-3xl font-bold uppercase mt-3">See courts, photos and live slots</h3>
              <p className="text-soft mt-2 max-w-lg mx-auto">
                Create a free player account to browse every approved facility, check free slots and book in seconds.
              </p>
              <div className="flex flex-wrap justify-center gap-3 mt-6">
                <Link to="/register" className="btn btn-primary btn-lg">
                  Create free account <Icon name="arrow-right" className="w-5 h-5" />
                </Link>
                <Link to="/login" className="btn btn-ghost btn-lg">
                  Log in
                </Link>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ---------- how it works ---------- */}
      <section className="border-y border-line bg-surface/50">
        <div className="container-x py-16">
          <div className="text-center mb-12">
            <p className="label !mb-2 text-brand-hot">Three simple steps</p>
            <h2 className="text-4xl sm:text-5xl font-bold uppercase">How it works</h2>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {STEPS.map((s, i) => (
              <div key={s.title} className="card card-hover p-7 relative">
                <span className="absolute top-5 right-6 font-display text-6xl font-extrabold italic text-white/[0.05]">
                  0{i + 1}
                </span>
                <span className="w-12 h-12 rounded-2xl bg-brand/15 border border-brand/40 grid place-items-center text-brand-hot">
                  <Icon name={s.icon} className="w-6 h-6" />
                </span>
                <h3 className="text-2xl font-bold uppercase mt-5">{s.title}</h3>
                <p className="text-muted mt-2">{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- find players ---------- */}
      <section className="container-x py-16">
        <div className="grid lg:grid-cols-2 gap-10 items-center">
          <div className="relative">
            <div className="rounded-3xl overflow-hidden border border-line shadow-[0_40px_80px_-40px_rgba(225,29,46,0.5)]">
              <FacilityArt sports={['Futsal']} seed={1} showIcon={false} className="w-full aspect-[16/11]" />
            </div>
            <div className="glass rounded-2xl p-4 absolute -bottom-5 right-4 sm:right-8 flex items-center gap-3 max-w-xs">
              <span className="w-11 h-11 rounded-xl bg-brand grid place-items-center">
                <Icon name="users" className="w-6 h-6" />
              </span>
              <div>
                <p className="font-semibold leading-tight">Spots left</p>
                <p className="text-xs text-muted">Join in one click</p>
              </div>
            </div>
          </div>
          <div>
            <p className="label !mb-2 text-brand-hot">Matchmaking</p>
            <h2 className="text-4xl sm:text-5xl font-bold uppercase">Never play short again</h2>
            <p className="text-soft mt-4 text-lg">
              Booked a court but your team is not full? Post a game with the number of players you
              need. Others near you can see it and join with one click.
            </p>
            <ul className="mt-6 grid gap-3">
              {['Post a game from any paid booking', 'Browse open games by sport and distance', 'The host and players get notified instantly'].map((t) => (
                <li key={t} className="flex items-center gap-3 text-soft">
                  <Icon name="check-circle" className="w-5 h-5 text-brand-hot shrink-0" /> {t}
                </li>
              ))}
            </ul>
            <Link to={isPlayer ? '/games' : dashboard} className="btn btn-primary btn-lg mt-8">
              <Icon name="users" className="w-5 h-5" /> {isPlayer ? 'Find players' : 'Get started'}
            </Link>
          </div>
        </div>
      </section>

      {/* ---------- perks ---------- */}
      <section className="container-x pb-16">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {PERKS.map((p) => (
            <div key={p.title} className="card p-6">
              <Icon name={p.icon} className="w-7 h-7 text-brand-hot" />
              <h3 className="text-xl font-bold uppercase mt-3">{p.title}</h3>
              <p className="text-sm text-muted mt-1.5">{p.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ---------- owners ---------- */}
      <section className="container-x pb-20">
        <div className="relative overflow-hidden rounded-3xl border border-brand/40 bg-gradient-to-br from-brand-deep/60 via-[#2a0b10] to-base p-8 sm:p-14">
          <div className="absolute -right-20 -top-20 w-80 h-80 rounded-full bg-brand/30 blur-[100px]" />
          <div className="relative grid md:grid-cols-[1fr_auto] gap-6 items-center">
            <div>
              <h2 className="text-4xl sm:text-5xl font-bold uppercase">Own a court or a ground?</h2>
              <p className="text-soft mt-3 max-w-xl text-lg">
                List your facility on PlaySync, set your slots and get bookings and payments
                without the phone calls.
              </p>
            </div>
            <Link
              to={user && user.role === 'owner' ? '/facilities/new' : '/register'}
              className="btn btn-primary btn-lg"
            >
              <Icon name="plus" className="w-5 h-5" /> List your facility
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export default Home;
